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
  var AU = DP.AU = { conn: U.store.get(CK, null), v: null, pool: {}, pv: -1, log: [], seq: 0, off: 0, live: 'off', err: '', S: null, heard: null, notes: [] };
  var subs = [], gen = 0, beatT = null, practT = null, saveT = null;
  AU.now = function () { return pNow() + AU.off; };
  // how long ago something was, by this device's time of day and by the page's own clock, whichever says longer: the page's
  // clock stands still while a phone sleeps, and the time of day moves when somebody sets the phone's clock
  function mono() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function mark() { return { w: Date.now(), m: mono() }; }
  function ago(k) { return k ? Math.max(mono() - k.m, Date.now() - k.w) : Infinity; }
  // the server's clock against this device's (whose own may be an hour out). A message takes a while to get here, so the
  // server is at least as far on as it says; and when it answers a question it wasn't further on than that when the question
  // left. Only an answer can put the clock back: a stream's message may have been held up on the way
  var offNew = true, lastW = 0, lastM = 0;
  function serverSays(now, asked) {
    clockMoved();
    if (!now) return;   // (an answer with no news in it, a refusal say, doesn't make the page up to date)
    AU.heard = mark();
    var o = now - Date.now();
    if (asked && offNew) { AU.off = o; offNew = false; } else if (o > AU.off) AU.off = o; else if (asked && AU.off > now - asked.w) AU.off = now - asked.w;
  }
  // this device's clock against the page's own. Put back: the server's time didn't move. Ahead: the device slept, or its
  // clock was put forward; only the server's next answer can tell. Returns how long since the last look
  function clockMoved() {
    var w = Date.now(), m = mono(), dw = lastM ? w - lastW : 0, dm = lastM ? m - lastM : 0; lastW = w; lastM = m;
    if (dw - dm < -1500) AU.off -= dw - dm; else if (dw - dm > 5000) { offNew = true; askedAt = null; }
    return Math.max(dw, dm);
  }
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
  // on another page of the site while the auction runs on short clocks: a way back, with what's waiting there (the first
  // evening's players tapped "Players" in the menu and found nothing that said the auction was still going)
  function backBtn() {
    var b = U.qs('#aur-back'), v = AU.v, c = AU.conn, me = AU.me().t;
    var on = !!(v && c && c.mode === 'server' && c.token && v.status === 'live' && AU.shortClocks && AU.shortClocks(v) && !/^#\/auction-/.test(location.hash));
    if (!on) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('a'); b.id = 'aur-back'; b.className = 'btn'; b.href = '#/auction-room'; document.body.appendChild(b); }
    var out = me ? v.lots.filter(function (l) { return l.by !== me && myTop(l, me) > 0; }).length : 0, turn = me && v.settings.nomMode === 'turns' && v.turn && v.order[v.turn.i] === me;
    var t = 'Back to the auction' + (v.paused ? ' (paused)' : turn ? ': your turn to nominate' : out ? ': outbid on ' + out : v.lots.length ? ' (' + v.lots.length + ' up)' : '');
    if (b.dataset.t !== t) { b.dataset.t = t; b.innerHTML = ui.icon('gavel') + ' ' + esc(t); b.classList.toggle('primary', !v.paused && (turn || out > 0)); }
  }
  // what the menu shows of the room (DP.MENU_WHEN in app.js): in an auction or not, signed in or not, the commissioner's page, and the contract
  // calls until they're closed. Nothing changes while the room is still loading
  function menuNow() {
    var c = AU.conn, v = AU.v, on = c && c.mode === 'server' && c.token && c.me, j = door.j;
    if (c && !v && (c.mode === 'practice' ? AU.P : c.token)) return;
    var s = { in: v ? 1 : 0, on: on && (on.t || on.c) ? 1 : 0, cm: v && (AU.isCm() || AU.me().r) ? 1 : 0, calls: v ? ((v.calls || []).length && (v.status === 'setup' || v.calls.some(function (x) { return x.pick == null; })) ? 1 : 0) : j && j.setup && j.status !== 'setup' ? 0 : 1 };
    if (JSON.stringify(s) === JSON.stringify(U.store.get('aur_menu', null))) return;
    U.store.set('aur_menu', s); if (DP.menuDraw && DP._navCur) DP.menuDraw();
  }
  AU.on(menuNow);
  AU.on(backBtn); window.addEventListener('hashchange', function () { setTimeout(backBtn, 0); });
  AU.watching = function () { var m = AU.me(); return !!(AU.conn && AU.conn.mode === 'server' && AU.conn.token && !m.t && !m.c); };
  // a test: the computer led him, or won him, with a bid it made for this team before somebody signed in here
  AU.byBot = function (x) { var b = AU.conn && AU.conn.bot; return !!(b && x.leadAt > b.since && x.leadAt <= b.to); };
  // false: this browser keeps nothing (private browsing, site data blocked), so the sign-in lasts until the page closes
  function saveConn() {
    if (!AU.conn) { U.store.del(CK); return true; }
    if (AU.conn && AU.conn.mode === 'server' && AU.conn.token) U.store.set('aur_in', AU.conn.url);   // aur_in: the server this device last signed in to
    return U.store.set(CK, AU.conn) && !!U.store.get(CK, null);
  }
  function keepConn() { if (!saveConn()) AU.note('This browser isn\'t keeping your sign-in (private browsing, or site data is blocked): you\'ll have to sign in again if you reload or close this page. For the auction, use a normal window.'); }
  // another tab of this browser signed in (or out): this one follows, rather than staying signed out until a reload
  // (another team, or out of a practice auction: an open bid window, or a question, was the one before's, and its button would bid for this one)
  var lastFor = null;
  function whose(c) { return c.mode + ' ' + (c.url || '') + ' ' + ((c.me || {}).t || ''); }
  AU.on(function () { if (AU.v && AU.conn) lastFor = whose(AU.conn); });
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key.slice(-CK.length) !== CK) return;
    var c = U.store.get(CK, null), was = AU.conn;
    if (c && c.mode === 'server' && c.token && (!was || was.token !== c.token || was.url !== c.url)) signedAs(c);
  });
  function signedAs(c) {
    var other = lastFor !== null && lastFor !== whose(c), q = U.qs('dialog.ask');
    if (other) { AU.notes = []; unsure = []; }   // (what became of the last team's max bid isn't for this one)
    AU.conn = c; AU.err = ''; AU.v = null; AU.start();
    if (other) { if (q) q.close('no'); if (U.qs('#modal-bg.open')) ui.closeModal(); U.toast('In another tab this browser ' + (c.me && (c.me.t || c.me.c) ? 'signed in as ' + (c.me.t ? U.teamName(c.me.t) : 'the commissioner') : 'opened a view-only link') + ': this one follows', 9000); }
  }
  // the practice room beside a sign-in: the sign-in is set aside (was) and comes back with a tap, no password
  function toPractice(t) {
    var c = AU.conn, was = !c ? null : c.mode === 'practice' ? c.was : c.token ? c : null;
    AU.conn = { mode: 'practice', me: { t: t, c: true } }; if (was) AU.conn.was = was;
    saveConn(); AU.v = null; AU.start();
  }
  function offPractice() {
    var c = AU.conn; if (!c || !c.was) return false;
    if (saveT) flushPractice(); runNot();
    AU.conn = c.was; saveConn(); AU.v = null; AU.start(); return true;
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-auback]') && offPractice()) location.hash = '#/auction-room'; });
  function cleanUrl(u) {
    u = String(u || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = (/^(localhost|127\.|\[::1\]|\d+\.\d+\.\d+\.\d+)/.test(u) ? 'http://' : 'https://') + u;
    return u;
  }
  AU.cleanUrl = cleanUrl;
  // a test night's address (tools/auction-server/test-night.js): a free one, and another one every time the test is started
  function nightUrl(u) { return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(u || ''); }

  // the big parts of the auction that hardly ever change (A.fromServer): HAVE is what this page keeps of the last answer. It
  // tells the server, which leaves those out. One that was left out and isn't here as the server means it: nothing of that
  // answer is used and all of it is asked for, and after the third time this page only asks for whole ones
  var HAVE = null, missed = 0;
  function whole() { return missed > 2; }
  function missing() { missed++; HAVE = null; AU.missed = missed; if (whole() && AU.es && AU.es._box) dropStream(gen, true); }   // (the stream that is open goes too: it was asked for with parts left out)
  function api(method, path, body, url, token, ms) {
    var c = AU.conn || {}, base = url || c.url, tok = token === undefined ? c.token : token, h = {};
    if (!base) return Promise.resolve({ ok: false, http: 0, err: 'No auction server address yet' });
    if (tok) h.Authorization = 'Bearer ' + tok;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    var ctl = window.AbortController ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, ms || 20000) : null, hello = path === '/api/hello', asked = mark();
    var box = !url && !whole() && /^\/api\/(state|since|act)$/.test(path) ? { has: HAVE } : null;
    if (box && body) body = Object.assign({ have: A.haveTxt(HAVE) }, body);
    return fetch(base + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.text().then(function (t) { return { r: r, t: t }; }); })   // (an answer cut off part way is no answer)
      .then(function (x) {
        clearTimeout(tm);
        var j = null; try { j = A.fromServer(x.t, box); } catch (e) { /* not from the auction server */ }
        // the auction server always says ok or not. Anything else came from something in between (a proxy's error page while
        // the server restarts, a Wi-Fi sign-in page): the move may or may not have got through, so it counts as no answer
        if (!j || typeof j !== 'object' || (typeof j.ok !== 'boolean' && !(x.r.ok && path === '/api/export'))) return { ok: false, http: 0, gate: x.r.status, err: hello ? 'That address answers, but it isn\'t an auction server' : 'The auction server isn\'t answering right now (' + (x.r.ok ? 'another page answered instead' : 'error ' + x.r.status) + ')' };
        j.http = x.r.status;
        if (box && box.miss) { missing(); j.miss = 1; } else if (box && j.view && j.left && AU.conn === c) HAVE = box.has;
        if (!url && AU.conn === c) serverSays((j.view && j.view.now) || j.now, asked);
        if (x.r.status === 401 && tok && !url && AU.conn && AU.conn.token === tok) signedOut(j.err);
        return j;
      }).catch(function () {
        clearTimeout(tm);
        var mixed = location.protocol === 'https:' && /^http:/.test(base) && !/^http:\/\/(localhost|127\.)/.test(base);
        return { ok: false, http: 0, err: mixed ? 'This page is on https, so the browser blocks an http:// server. The auction server needs an https address' : 'Can\'t reach the auction server' + (nightUrl(base) ? '. Look for a newer link in the group chat (this kind of address is a new one each time the room is started), or check your connection' : ' at ' + base + '. Check your connection (or the address)') };
      });
  }
  AU.api = api;
  // a request that's safe to send again (it carries a one-off id the server remembers): when the network drops it (a
  // phone moving from Wi-Fi to cell, a laptop waking up) it goes again by itself, twice, before the error shows
  function rid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12); }
  // (only as the team that made it: with another tab signed in for another team meanwhile, one team's bid counted as the other's)
  function resend(method, path, body, url, token, waits, ms) {
    waits = waits || [1000, 3000]; var tok = (AU.conn || {}).token;
    return api(method, path, body, url, token, ms).then(function (j) {
      if (j.http !== 0 || !waits.length) return j;
      return new Promise(function (ok) { setTimeout(ok, waits[0]); }).then(function () { return token === undefined && (AU.conn || {}).token !== tok ? j : resend(method, path, body, url, token, waits.slice(1), ms); });
    });
  }
  function signedOut(why) {
    if (!AU.conn) return;
    // (another tab signed in anew while this one slept: it goes on with that sign-in, and doesn't write over it)
    var c = U.store.get(CK, null); if (c && c.mode === 'server' && c.token && AU.conn.token && c.token !== AU.conn.token) { signedAs(c); return; }   // (its bid window closes here too: the server's "not signed in" can come before the browser says that the other tab has signed in)
    // (nor over a practice auction in another tab, nor over nothing: that tab signed out, and may be signing in this very moment. What it had
    // just kept was wiped: this tab stayed out, with its old bid window open, and that one was signed out at its next reload)
    AU.conn.token = null; AU.conn.me = null; if (c && c.mode === 'server' && c.token) saveConn();
    stop(); AU.v = null; AU.live = 'out'; AU.err = why || 'Your sign-in ended';
    emit();
  }

  // a new copy of the auction from the server. Returns 'reset' when it's a different auction (set up again, or a
  // backup restored): the log and pool are then fetched again from the start. 'late': it's from before that, and nothing of it is used
  // stretch: how many there have been on this page. What was asked for in an earlier one (the history, the list of players) isn't this one's
  // gotAt, asked: when this page took over the copy it shows, and when it asked for this one. Asked for since, it is the newer one whatever the two clocks say
  // (the server's folder put on another computer, whose clock is behind: every copy from there looked late)
  var stretch = 0, gotAt = 0;
  function setView(v, log, live, asked) {
    if (!v) return '';
    // the same auction: set up at the same moment, and not taken back to a backup since (rid)
    var pv = AU.v, same = !!pv && v.id === pv.id && v.created === pv.created && (v.rid || 0) === (pv.rid || 0);
    // an older copy of this auction that arrived late (your own move's reply after the live stream had moved on, with
    // 14 people bidding at once): keep any log lines it brings, ignore the rest. A copy the server made later but with a
    // lower version is a server that went back (its folder put back to an older one): a reset, like a log gone backwards
    // (found by the 14-browser test: the late reply wiped the page)
    // (a team's own changes nobody else is told of, a max bid or its queue, move its own number, my.n, not v)
    var older = same && (v.v < pv.v || (v.v === pv.v && v.my && pv.my && v.my.n < pv.my.n));
    var since = asked && asked >= gotAt; if (older && !since && !(v.now > pv.now)) { if (log) addLog(log); return ''; }
    // (another stretch of it, with a lower version and made earlier: from before a backup was put back, or a test started over, and long on its
    // way. It brought the old board back on this page, and with a bad line it stayed there for up to a minute)
    if (pv && !same && !since && v.v < pv.v && v.now <= pv.now) return 'late';
    if (older) same = false;
    var reset = !!pv && (!same || v.seq < AU.seq);
    if (reset) { stretch++; AU.log = []; AU.seq = 0; AU.pv = -1; AU.pool = {}; }
    AU.v = v; gotAt = Date.now();
    if (wantHeld) { var wh = wantHeld, wg = gen; wantHeld = null; wantN = wh.wn || 0; setTimeout(function () { if (wg === gen) wantFrom(wh); }, 0); }   // (once this view is all in)
    if (v.wn > wantN) { var w0 = wantN; wantN = v.wn; if (!wantBusy && (w0 || AU.alTok === AU.conn.token)) AU.alertsLoad(); }   // the ★ list changed on another of the team's devices
    else wantAgain();
    if (log && !reset) addLog(log);
    if (live && pv && !reset) alerts(pv, v, log || []);
    // a test started over: the players you led and won are gone from one moment to the next, and nothing said why
    if (live && reset && v.settings.test && v.id === pv.id && v.created > pv.created && (v.rid || 0) === (pv.rid || 0) && !(v.me && v.me.c)) told(OVER, /^#\/auction-/.test(location.hash));
    // ... and that line stays until it's tapped away: not into the real auction, set up after the test on the same server
    if (!v.settings.test) AU.notes = AU.notes.filter(function (t) { return t !== OVER; });
    return reset ? 'reset' : 'ok';
  }
  var OVER = 'The commissioner started the test over. Every player is back, and so is everyone\'s money.';
  function addLog(list, all) {
    if (!all && list.length && list[0].s > AU.seq + 1) return;   // lines missing before these: catchUp gets them all, in order
    list.forEach(function (e) {
      if (e.s <= AU.seq) return;
      AU.seq = e.s;
      // (the commissioner took a message off, or put one back: the one that's here already changes)
      if (e.k === 'msg') { for (var i = AU.log.length - 1; e.now && i >= 0 && AU.log[i].s >= e.now.s; i--) if (AU.log[i].s === e.now.s) AU.log[i] = e.now; return; }
      AU.log.push(e);
      if (e.us) A.markUndone(AU.log, e);
    });
  }
  function loadPool(my) {
    var n = stretch; return api('GET', '/api/pool').then(function (j) { if (my === gen && n !== stretch) return loadPool(my); if (my === gen && j.ok) { AU.pool = j.pool || {}; AU.pv = j.pv; } return j.ok; });
  }
  function catchUp(my) {
    var n = stretch; return api('GET', '/api/log?after=' + AU.seq).then(function (j) {
      if (my === gen && n !== stretch) return AU.seq < AU.v.seq ? catchUp(my) : true;   // (lines of the old history stood between the new one's, and the new ones with those numbers never came)
      if (my !== gen || !j.ok) return false;
      addLog(j.log || [], true);
      return j.more && j.log && j.log.length ? catchUp(my) : true;
    });
  }
  function refresh(my) {
    // (a page that has no names yet waits for them too: for a moment, a long one on a slow phone, the room showed every
    // player's number instead of his name)
    var asked = Date.now(); return Promise.all([api('GET', '/api/state'), AU.pv === -1 ? loadPool(my) : true]).then(function (r) {
      var j = r[0]; if (my !== gen) return false;
      // (after a reset the page has no names and no history yet: asked for again in seconds, not with the next change, hours away in a slow auction)
      if (!j.ok) { AU.err = j.err || 'The server didn\'t answer'; if (AU.v && (AU.pv !== AU.v.pv || AU.seq < AU.v.seq)) lack = mark(); return false; }
      setView(j.view, null, false, asked);
      return fill(my, AU.v).then(function () { return my === gen; });
    });
  }
  // the pool and the history lines a copy of the auction needs, if this page doesn't have them yet
  // (one that didn't come is asked for again: until the next change, hours in a slow auction, the room stood there without a
  // new player's name, or without the lines in between)
  var lack = null;
  function fill(my, v) {
    var steps = []; lack = null;
    if (AU.pv !== v.pv) steps.push(loadPool(my));
    if (AU.seq < v.seq) steps.push(catchUp(my));
    return Promise.all(steps).then(function (r) { if (my === gen) { if (!r.every(Boolean)) lack = mark(); emit(); } return r; });
  }
  // news from the server, on the live stream or in answer to "anything new?"
  var looking = 0;
  function take(my, d) {
    var w = setView(d.view, d.log, true); if (w === 'reset') return refresh(my);
    // (late, or so it looks: the server is asked how it stands now, once at a time)
    if (w !== 'ok') { if (looking) return Promise.resolve(); looking = 1; return refresh(my).then(function (r) { looking = 0; emit(); return r; }); }
    emit();
    if (d.more || AU.pv !== d.view.pv || AU.seq < d.view.seq) return fill(my, d.view);
    return Promise.resolve();
  }

  // ---- staying connected. The live stream brings every change at once. Some hosts and proxies never let a stream through
  // (they hold it back until it ends), so while no stream has shown it works the page asks "anything new?" every few seconds
  // (a one-line answer when nothing is), and tries a stream again every couple of minutes. One look a second (beat) keeps
  // all of it, whatever happened in between: a phone asleep, a network changed, a server restarted
  var FIRST = 8000, EVERY = 3500;   // ms: to a stream's first message; between two questions
  function HIDDEN() { return AU.soundsOn && AU.soundsOn() ? 6000 : 20000; }   // in a tab in the background: sooner when it's to make a sound
  var asking = 0, askN = 0, askedAt = null, fails = 0, opening = 0, esAt = null, esBad = 0;
  function quiet(es) { return es._hb && ago(es._last) > 2.5 * es._hb; }   // two heartbeats missed: dead, whatever the browser says
  // one heartbeat missed: the page asks the server itself, and calls itself live only as long as that isn't left unanswered
  function silent(es) { return !!es && !!es._hb && ago(es._last) > 1.4 * es._hb; }
  function doubt() { return silent(AU.es) && !!asking && ago(askedAt) > 1500; }
  function streamOk() { var es = AU.es; return !!es && es.readyState !== 2 && es._ok && !es._late && !quiet(es) && (!es._trial || !es._hb || es._beats > 1); }
  function ask(my, full) {
    if (my !== gen || asking) return;
    var id = asking = ++askN, v = AU.v, ms = [8000, 15000, 25000][Math.min(fails, 2)]; askedAt = mark();
    var news = function () { return api('POST', '/api/since', { tag: v.tag || '', seq: AU.seq }, undefined, undefined, ms); };
    (full || !v || AU.oldSrv ? refresh(my) : news().then(function (j) { return j.miss && my === gen ? news() : j; }).then(function (j) {   // (the second time nothing can be left out)
      if (my !== gen) return false;
      if (j.http === 404) { AU.oldSrv = true; return refresh(my); }   // a server from before this question
      if (!j.ok) { AU.err = j.err || 'The server didn\'t answer'; return false; }
      if (j.view) take(my, j);
      return true;
    })).then(function (ok) {
      if (my !== gen || (asking !== id && !ok)) return;   // (another question went out since, when the page woke up)
      if (asking === id) asking = 0;
      if (ok) { fails = 0; AU.err = ''; openStream(my); settleMoves(); if (AU.woke && !AU.since) emit(); } else fails++;   // (back from sleep: what happened meanwhile, drawSince)
      label();
      // (a browser slows a hidden tab's clocks to one look a minute, except one set as an answer comes in)
      if (ok && document.visibilityState === 'hidden') setTimeout(function () { beat(my); }, HIDDEN());
    });
  }
  // one live stream per room at a time: the room asks for one after each answer, and a ticket can be on its way already
  // (the dress rehearsal, 15 browsers behind Caddy, found a room with two open after a server restart)
  function openStream(my) {
    if (!window.EventSource || my !== gen || opening === my || (AU.es && AU.es.readyState !== 2)) return;
    if (esAt && ago(esAt) < (esBad > 1 ? Math.min(300000, 60000 * esBad) : 1500)) return;
    opening = my; esAt = mark();
    api('POST', '/api/ticket', {}).then(function (j) {
      if (opening === my) opening = 0;
      if (my !== gen || !j.ok || (AU.es && AU.es.readyState !== 2)) return;
      var es = new EventSource(AU.conn.url + '/api/events?ticket=' + encodeURIComponent(j.ticket) + '&seq=' + AU.seq + (whole() ? '' : '&have=' + encodeURIComponent(A.haveTxt(HAVE))));
      AU.es = es; es._box = whole() ? null : { has: HAVE };
      // _last: when it last said anything, a change or the server's heartbeat. _hb: how often this server sends those,
      // said in its first message (an older one doesn't, and its quiet stream is fine). _trial: the streams before it brought
      // nothing, so the page goes on asking until this one has kept up for two heartbeats
      es._born = es._last = mark(); es._hb = 0; es._beats = 0; es._ok = false; es._trial = esBad > 0;
      es.addEventListener('hb', function (ev) { if (AU.es !== es) return; es._hb = es._hb || 10000; onTime(es, +ev.data); if (!es._late && ++es._beats > 1) esBad = 0; label(); if (AU.pulse) AU.pulse(); });
      es.addEventListener('s', function (ev) {
        if (my !== gen || AU.es !== es) { es.close(); return; }
        var d; try { d = A.fromServer(ev.data, es._box); } catch (e) { return; }
        if (es._box && es._box.miss) { missing(); dropStream(my, true); asking = opening = 0; ask(my); return; }
        if (es._box && d.left) HAVE = es._box.has;
        es._ok = true; if (d.hb) es._hb = d.hb;
        onTime(es, d.view && d.view.now);
        take(my, d); label();
      });
      es.onerror = function () { es.close(); if (AU.es === es) dropStream(my); };
    });
  }
  // something came on the stream. One that brings old news (held up on the way, then let through in a bunch) isn't live:
  // the page asks for itself until it's on time again
  function onTime(es, now) {
    clockMoved(); es._last = mark();
    es._late = !!now && !offNew && now - Date.now() < AU.off - 4000;
    if (es._late) askedAt = askedAt && ago(askedAt) > EVERY ? null : askedAt; else serverSays(now);
  }
  // a stream that ended, or that died without a word (a proxy or a phone network dropped it: the browser still calls it
  // open). Two in a row that brought nothing, or went quiet within a minute: streams don't get through here
  function dropStream(my, slept) {
    var es = AU.es; AU.es = null; if (!es) return;
    es.close();
    if (es._ok && ago(es._born) > 60000) esBad = 0; else if (!slept && (!es._ok || quiet(es))) esBad++;
    esAt = mark();
    if (my === gen) { askedAt = null; label(); }
  }
  function beat(my) {
    if (my !== gen) return;
    var still = clockMoved(), es = AU.es;
    // (after 10 s without a look the page itself stood still: no fault of the stream's)
    if (es && (es.readyState === 2 || (es._ok ? quiet(es) : ago(es._last) > FIRST))) dropStream(my, still > 10000);
    if (!AU.es && !fails && ago(AU.heard) < 12000) openStream(my);
    if (lack && AU.v && ago(lack) > 3000) fill(my, AU.v);
    if (ago(askedAt) >= (streamOk() ? (silent(AU.es) ? EVERY : 60000) : document.visibilityState === 'hidden' ? HIDDEN() : fails ? Math.min(8000, 1000 * Math.pow(2, fails)) : EVERY)) ask(my);
    label();
  }
  // whether what this page shows is how things stand: false from the moment a phone wakes up until the server has answered
  AU.current = function () { return AU.live === 'practice' || ((AU.live === 'live' || AU.live === 'polling') && ago(AU.heard) < (document.visibilityState === 'hidden' ? 30000 : 12000)); };
  AU.redraw = function () { emit(); };
  // what the page says about its connection: live, checking every few seconds, or not up to date (and since when)
  function label() {
    if (!AU.conn || AU.conn.mode !== 'server' || !AU.conn.token) { drawOff(); return; }
    var was = AU.live, e0 = AU.err, slow = document.visibilityState === 'hidden' ? 30000 : 12000;
    AU.live = doubt() ? 'reconnecting' : streamOk() ? 'live' : !AU.heard ? (fails ? 'down' : 'connecting') : !fails && ago(AU.heard) < slow ? 'polling' : fails > 1 ? 'down' : 'reconnecting';
    if (AU.live === 'live' || AU.live === 'polling') AU.err = '';
    drawOff();
    if (AU.live !== was || AU.err !== e0) emit();
  }
  // over the page, wherever it's scrolled to, while it isn't up to date
  function drawOff() {
    var el = U.qs('#aur-off'); if (!el) return;
    var c = AU.conn, off = !!(c && c.mode === 'server' && c.token && AU.v && AU.live !== 'live' && AU.live !== 'polling' && AU.live !== 'connecting' && ago(AU.heard) > 6000);
    if (off) {
      if (!el.firstChild) el.innerHTML = '<b>Not up to date.</b> <span class="aur-off1"></span> <span class="aur-off2" aria-hidden="true"></span>';
      var t = (AU.heard ? 'Nothing from the auction server since ' + fmt('ts', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(AU.heard.w)) : 'No answer from the auction server yet') + ': newer bids aren\'t shown. Trying again by itself.' + (c.test && nightUrl(c.url) && !(ago(AU.heard) < 45000) ? ' If it lasts, look for a newer link in the group chat: a test that was started again has a new address.' : ''), x = U.qs('.aur-off1', el);
      if (x.textContent !== t) x.textContent = t;
      U.qs('.aur-off2', el).textContent = AU.heard ? '(' + left(ago(AU.heard)) + ' ago)' : '';
    }
    if (el.hidden === off) el.hidden = !off;
  }
  function stop() {
    gen++;
    if (AU.es) { AU.es.close(); AU.es = null; }
    clearInterval(beatT); clearInterval(practT); beatT = practT = null; asking = opening = 0;
  }
  AU.start = function () {
    stop();
    var c = AU.conn, my = gen;
    fails = 0; esBad = 0; esAt = null; offNew = true; lastM = 0; AU.heard = null; AU.oldSrv = false; wantN = 0; wantHeld = null; HAVE = null;
    if (!c) { AU.v = null; AU.live = 'off'; emit(); return; }
    if (c.mode === 'practice') { practiceStart(); return; }
    if (!c.token) { AU.v = null; AU.live = 'out'; emit(); return; }
    AU.live = 'connecting'; emit();
    ask(my, true);
    beatT = setInterval(function () { beat(my); }, 1000);
  };
  // the page is back (a phone unlocked, a tab opened again, the network back): ask at once
  function wake() {
    if (!AU.conn || AU.conn.mode !== 'server' || !AU.conn.token || !beatT) return;
    if (AU.es && ago(AU.es._last) > 12000) dropStream(gen, true);
    asking = opening = 0; askedAt = null; fails = Math.min(fails, 1); beat(gen);
  }
  window.addEventListener('offline', function () { if (!beatT) return; if (AU.es) dropStream(gen, true); fails = Math.max(fails, 1); label(); });
  // what this device has seen of the auction: marked when the page is hidden (the phone locked, the tab closed), so the
  // room can say what happened since when it's back (manager usability test: coming back after hours said nothing)
  function seenKey(v) { return 'aur_seen_' + v.id + '_' + (v.me && v.me.t || ''); }
  // (glance: the mark stays where it was)
  AU.seenSet = function (glance) {
    var v = AU.v;
    if (v && v.id && AU.seq && !(glance && U.store.get(seenKey(v), null))) U.store.set(seenKey(v), { s: AU.seq, at: AU.now(), k: stretchOf(v) });
    AU.since = undefined;
  };
  // (a backup put back since, or a test started over: the history's lines were numbered from there again, so the mark is where it stood by the clock)
  function stretchOf(v) { return v.created + '.' + (v.rid || 0); }
  AU.seenGet = function (v) {
    var x = U.store.get(seenKey(v), null); if (!x || !x.k || x.k === stretchOf(v)) return x;
    return { s: AU.log.reduce(function (n, e) { return e.at <= x.at ? Math.max(n, e.s) : n; }, 0), at: x.at };
  };
  AU.lotMoved = {}; AU.lotHold = {};   // when a card last changed under a thumb, and for how long a tap on it is held back
  document.addEventListener('visibilitychange', function () {
    // (a glance of a few seconds at "Since you were last here", then off to another app, isn't reading it: it's there again)
    // (put together anew when it's back, with what happened meanwhile)
    if (document.visibilityState === 'hidden') { AU.seenSet(!!(AU.since && AU.since.shown && Date.now() - AU.since.shown < 15000)); return; }
    if (document.visibilityState !== 'visible' || !AU.conn || AU.conn.mode !== 'server' || !AU.conn.token) return;
    AU.woke = Date.now(); wake();
    if (document.title.charAt(0) === '•') document.title = document.title.replace(/^• /, '');
  });
  window.addEventListener('online', wake); window.addEventListener('pageshow', function (e) { if (e.persisted) wake(); }); document.addEventListener('resume', wake);

  // a move: {type, ...}. Resolves {ok, err}
  var ownMax = {};   // {player: until when a change to his max can be this device's own move}: any other came from the team's other device
  AU.act = function (a) {
    var pid = (/^(max|bid|nominate)$/.test(a.type) || (a.type === 'cm.max' && a.team === AU.me().t)) && (a.pid || (lotOf(a.lot) || {}).pid); if (!pid) return act1(a);
    ownMax[pid] = Infinity;
    return act1(a).then(function (r) { ownMax[pid] = r.ok ? 0 : Date.now() + 6e4; return r; });   // (with an answer it's on the page already; with none it can still count)
  };
  // Two moves of this page that set the same thing (the max on one player, a tick, a setting) go one after the other: each says what it is to be, so
  // one that was lost and sent again came in after the newer one and stood in its place: a max of $9M that had been taken off since. A bid,
  // a message and a pass wait for nothing (a bid too late or too low is refused)
  var going = {};
  function about(a) {
    var t = a.type; if (/^(bid|chat|pass)$/.test(t)) return '';
    if (/^(max|nominate|cm\.max)$/.test(t)) return 'max ' + (a.team || AU.me().t) + ' ' + a.pid;
    return (/^cm\.(pause|resume)$/.test(t) ? 'cm.pause' : /^cm\.last/.test(t) ? 'cm.last' : t) + ' ' + (a.pid || a.lot || a.team || a.s || '');
  }
  function inTurn(k, tok, go) {
    if (!k) return go();
    // (the one before got no answer at all: it is crossed out first, or it could still turn up later)
    var next = function (was) { return (AU.conn || {}).token !== tok ? { ok: false, http: 0, not: 1 } : was && was.mid && was.http === 0 ? api('POST', '/api/moved', { mid: was.mid }).then(function () { return next(); }) : go(); };
    var p = going[k] ? going[k].then(next) : go(), q = going[k] = p.catch(function () { /* the next one goes all the same */ });
    q.then(function (j) { if (going[k] === q && !(j && j.mid && j.http === 0)) delete going[k]; }); return p;
  }
  function act1(a) {
    var c = AU.conn;
    if (!c) return Promise.resolve({ ok: false, err: 'Sign in first' });
    if (c.mode === 'practice') {
      runHere(); var P = AU.P; if (!P) return Promise.resolve({ ok: false, err: 'Start the practice room first' });
      var r = A.apply(P, { at: pNow(), by: { t: c.me.t, c: 1 }, a: a }); practiceSeen();
      if (r.ok) { savePractice(); syncPractice(); emit(); }
      return Promise.resolve(r);
    }
    var id = rid(), what = moveWords(a), my = gen, slow = setTimeout(function () { U.toast('Still sending your ' + what + ': the connection is weak. No need to tap again', 12000); }, 4000);
    return inTurn(about(a), c.token, function () { return resend('POST', '/api/act', { a: a, mid: id }, undefined, undefined, [1000, 2000, 4000], 10000).then(function (j) { j.mid = id; return j; }); }).then(function (j) {
      clearTimeout(slow); if (j.not) return { ok: false, err: 'Your ' + what + ' wasn\'t sent: this page is signed in as somebody else now' };
      // your own move's answer can be the first to say that someone outbid you elsewhere (a manager's move only: a
      // commissioner's own changes aren't news to them)
      var w = j.view && my === gen ? setView(j.view, null, !/^cm\./.test(a.type)) : '';
      // (the backup came after the move and before its answer: whether it still counts is the server's to say)
      if (w === 'late') { unsure.push({ id: id, what: what, tok: c.token, pid: '' }); settleMoves(); return { ok: false, err: 'The auction was put back, or started over, while your ' + what + ' was on its way. This page says here whether it counts as soon as it knows' }; }
      if (j.view && my === gen) { if (w === 'reset') refresh(my); else if (AU.seq < j.view.seq && !streamOk()) catchUp(my).then(emit); emit(); } else if (j.miss && my === gen) { asking = 0; ask(my); }
      // no answer at all: this page can't know if it counted. The server is asked once it's back (settleMoves)
      if (j.http === 0) { unsure.push({ id: id, what: what, tok: c.token, pid: /^(bid|max|nominate)$/.test(a.type) ? a.pid || (lotOf(a.lot) || {}).pid : '', amt: a.amt }); askedAt = null; j.err = 'No answer from the auction server yet, so it isn\'t sure your ' + what + ' got through. This page says so here as soon as it knows'; }
      return { ok: !!j.ok, err: j.err };
    });
  }
  // the moves that got no answer: asked about by their id once the server is back. One it never got is crossed out there, so
  // it can't arrive late and count after all
  var unsure = [], settling = false;
  function settleMoves() {
    var c = AU.conn, x = unsure[0]; if (!x || settling || !c || !c.token) return;
    settling = true;
    api('POST', '/api/moved', { mid: x.id }).then(function (j) {
      settling = false;
      if (j.http === 0) return;   // still not back: asked again after the next answer
      unsure.shift();
      var W = x.what.charAt(0).toUpperCase() + x.what.slice(1);
      AU.note(!j.ok || x.tok !== c.token ? 'Your ' + x.what + ' got no answer. Check whether it shows in the room before you make it again.' : !j.known ? W + ': it never reached the server, so it didn\'t count. ' + (leadNow(x) || 'Make it again if you still want it.') : j.done ? W + ': it did get through, and counted.' : W + ': it didn\'t count. ' + (j.err || '') + '.');
      settleMoves();
    });
  }
  // (the team's other device was bidding meanwhile: "make it again" is no advice when he's yours already)
  function leadNow(x) {
    var v = AU.v, me = AU.me().t, L = x.pid && v && v.lots.filter(function (l) { return l.pid === x.pid; })[0];
    return !L || L.by !== me ? '' : 'Your team leads on him now at ' + fm(L.bid) + ((v.my || {}).maxes && v.my.maxes[x.pid] > L.bid ? ', with a max of ' + fm(v.my.maxes[x.pid]) : '') + '.';
  }
  function moveWords(a) {
    var L = a.lot && AU.v && AU.v.lots.filter(function (l) { return l.id === a.lot; })[0], pid = a.pid || (L && L.pid), on = pid ? ' on ' + pn(pid) : '';
    return a.type === 'bid' ? 'bid of ' + fm(a.amt) + on : a.type === 'max' ? (a.amt ? 'max bid of ' + fm(a.amt) : 'max bid change') + on : a.type === 'cm.max' ? 'max for ' + tname(a.team) + on : a.type === 'nominate' ? 'nomination of ' + pn(pid) : a.type === 'chat' ? 'message' : a.type === 'pass' ? 'pass' : a.type === 'call' ? 'contract call' + on : a.type === 'queue' ? 'queue change' : 'change';
  }
  // something to read before it goes away (a toast is missed on a phone in a pocket): at the top of every auction page until OK
  function told(text, quiet) { AU.notes.push(text); if (AU.notes.length > 5) AU.notes.shift(); if (!quiet) U.toast(text, 9000); }
  AU.note = function (text) { told(text); emit(); };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-aunote]'); if (b) { AU.notes.splice(+b.dataset.aunote, 1); emit(); } });

  // ------------------------------------------------------------------ ⭐ my list: players a team wants to hear about
  // Private to the team, like its max bids. Kept on this device (per auction and team) and, with a server, on the server
  // too, so it follows the team to its other devices and the server can say when one is put up with the room closed.
  var wantKey = function () { var v = AU.v, me = AU.me().t; return v && v.id && me ? 'aur_want_' + v.id + '_' + me : ''; };
  AU.want = function () { var k = wantKey(); return k ? U.store.get(k, {}) || {} : {}; };
  AU.wantSet = function (list) { var k = wantKey(); if (k) U.store.set(k, list); };
  // the server's list (the team's, whichever device changed it); not over a star of this device's still on its way there
  // wantN: the newest list this device was told of; wantGot: the one it has. One that couldn't be fetched is asked for again with the next news
  // wantHeld: a list that came before the auction itself did (which says whose list it is): put down with the first view (setView). It was
  // dropped, and a star set on the team's other device stayed off here until the next one changed
  var wantN = 0, wantGot = 0, wantBusy = 0, wantTry = 0, wantHeld = null, wantAt = 0;
  // a star or a "hide him" on its way to the server, in this device's memory until there's an answer: a phone locked, or the page left, right after
  // the tap may never have sent it, and there may be no network. The next look at the list sends it again, up to a day later. {want: {pid: [on or off, when]}, hide: the same}
  function waiting(k) { var x = U.store.get(k.replace('_want_', '_sent_'), null) || {}; return { want: x.want || {}, hide: x.hide || {} }; }
  function waitPut(k, x) { k = k.replace('_want_', '_sent_'); if (Object.keys(x.want).length || Object.keys(x.hide).length) U.store.set(k, x); else U.store.del(k); }
  // (no answer to that either: again with the next news, or 16 seconds later)
  function wantAgain() { var k = wantKey(); if (!k || wantBusy || wantHeld || Date.now() - wantAt < 15000 || !U.store.get(k.replace('_want_', '_sent_'), null)) return; wantAt = Date.now(); AU.alertsLoad().then(function (j) { if (!j) setTimeout(wantAgain, 16000); }); }
  // o: {want: {pid: on}} or {hide: ...}, one of the two (the server takes one at a time). cb(its answer or null, what came, true with no answer): not when
  // another team signed in on this device meanwhile. again: sent once more, from the time it was tapped
  // (everything this page sets about its alerts goes one after the other: a ★ put on and taken off at once stood there again when the first came in last)
  var alLine = Promise.resolve();
  function alPost(b) {
    var tok = (AU.conn || {}).token;
    return alLine = alLine.then(function () { return (AU.conn || {}).token === tok ? api('POST', '/api/alerts', b) : { ok: false, http: 0, err: 'Not signed in' }; });
  }
  function wantSend(o, cb, again) {
    var k = wantKey(), n = o.want ? 'want' : 'hide', w = waiting(k), was = {}, at = Date.now();
    Object.keys(o[n]).forEach(function (p) { if (!again) { w[n][p] = [o[n][p], at]; if (n === 'want' && o[n][p]) delete w.hide[p]; } was[p] = w[n][p][1]; });
    if (!again) waitPut(k, w); wantBusy++;
    return alPost(o).then(function (j) {
      var no = !(j.ok || (j.http && j.http < 500 && j.http !== 429 && j.http !== 401)); wantBusy--;
      if (no) setTimeout(wantAgain, 16000);
      else { w = waiting(k); Object.keys(was).forEach(function (p) { if (w[n][p] && w[n][p][1] === was[p]) delete w[n][p]; }); waitPut(k, w); wantAt = 0; }
      if (wantKey() === k) cb(j.ok && j[n] ? j : null, j, no);
    });
  }
  function wantFrom(j) {
    if (!j || !Array.isArray(j.want) || wantBusy) return;
    var k = wantKey(); if (!k) { wantHeld = j; return; }
    var w = waiting(k), day = Date.now() - 864e5, n, o = {};
    ['want', 'hide'].forEach(function (x) { Object.keys(w[x]).forEach(function (p) { if (!(w[x][p][1] > day)) delete w[x][p]; }); }); waitPut(k, w);
    n = Object.keys(w.want).length ? 'want' : Object.keys(w.hide).length ? 'hide' : '';
    if (n) { o[n] = {}; Object.keys(w[n]).forEach(function (p) { o[n][p] = w[n][p][0]; }); wantSend(o, function (r, x, no) { if (!no) wantFrom(r || j); }, true); return; }   // (the other of the two then, and the list last)
    if (j.wn < wantN && wantTry++ < 2) { AU.alertsLoad(); return; }   // (changed again since this answer was written)
    wantTry = 0; wantGot = wantN = j.wn || wantN; AU.wantSet(j.want.reduce(function (m, x) { m[x] = 1; return m; }, {})); if (j.hide) hideSet(j.hide); if (AU.al && j.tell) AU.al.tell = j.tell; emit();
  }
  // the bell on one player (auction-big.js): {pid: {up, out, hour}}, or {pid: null} without it. Its answer has the ★ list too, which he is on with it
  AU.tellSend = function (o) {
    var tok = AU.conn.token; return alPost({ tell: o }).then(function (j) {
      if (j && j.ok && AU.conn && AU.conn.token === tok) { AU.al = j; wantFrom(j); emit(); } return j;
    });
  };
  function wantLate(j) { if (j.http !== 401) U.toast((j.err || 'Couldn\'t reach the auction server') + '. Your list is kept on this device and sent when the server answers', 5000); }
  AU.wantToggle = function (pid) {
    var w = AU.want(), on = !w[pid];
    if (on) w[pid] = 1; else delete w[pid];
    var h = AU.hides(), hid = on && h[pid]; if (hid) { delete h[pid]; hideSet(h); AU.lotSig = null; }   // (a ★ on somebody hidden: after him again)
    AU.wantSet(w); emit();
    var c = AU.conn;
    if (c && c.mode === 'server' && c.token && AU.me().t) {
      var o = {}; o[pid] = on;
      wantSend({ want: o }, function (r, j, no) {
        if (r) { if (AU.al) AU.al.want = r.want; wantFrom(r); return; }
        if (no) { wantLate(j); return; }
        // not saved: put the star back the way it was (the server's list is the team's, and comes back at the next sign-in)
        var w2 = AU.want(); if (on) delete w2[pid]; else w2[pid] = 1; AU.wantSet(w2); if (hid) { h = AU.hides(); h[pid] = hid; hideSet(h); AU.lotSig = null; } emit();
        U.toast(((j && j.err) || 'Couldn\'t reach the auction server') + ': your list wasn\'t changed', 5000);
        if (!wantBusy && wantN > wantGot) AU.alertsLoad();   // (changed on another device meanwhile)
      });
    }
    return on;
  };
  var star = function (pid, n) {
    var on = !!AU.want()[pid];
    return '<button type="button" class="aur-star" data-want="' + esc(pid) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'On my list: ' : 'Add to my list: ') + esc(n || pn(pid)) + '" title="' + (on ? 'On your list (tap to take him off)' : 'Add to your list: see him under My team and get told when he\'s put up') + '">' + (on ? '★' : '☆') + '</button>';
  };

  // ---- "Hide him": players up that a team doesn't want in its list. Private and kept the way the ★ list is ({pid: when}).
  // Never one it leads, has a max on or was outbid on in the last 24 hours, and a bid on him since brings him back
  var hideKey = function () { var k = wantKey(); return k && k.replace('_want_', '_hide_'); };
  AU.hides = function () { var k = hideKey(); return k ? U.store.get(k, {}) || {} : {}; };
  function hideSet(h) { var k = hideKey(); if (k) U.store.set(k, h); }
  // the list without the hidden ones: who the room says something about
  function wantTold() { var w = AU.want(), h = AU.hides(), o = {}; Object.keys(w).forEach(function (p) { if (!h[p]) o[p] = 1; }); return o; }
  // when this team's last bid on him was, and when it was passed (0: it wasn't)
  function lastBid(L, me) { return bidsOf(me)[L.id] || { at: 0, lost: 0 }; }
  AU.canHide = function (v, L, me) { return !!me && L.by !== me && !myMax(v, L, me) && !(AU.now() - lastBid(L, me).lost < 864e5); };
  AU.isHid = function (v, L, me) { var t = me && AU.hides()[L.pid]; return !!t && AU.canHide(v, L, me) && lastBid(L, me).at < t; };
  AU.hideToggle = function (pid, on) {
    var h = AU.hides(), was = h[pid]; if (on) h[pid] = AU.now(); else delete h[pid];
    hideSet(h); AU.lotSig = null; emit();
    var c = AU.conn; if (!(c && c.mode === 'server' && c.token && AU.me().t)) return;
    var o = {}; o[pid] = on;
    wantSend({ hide: o }, function (r, j, no) {
      if (r) { wantFrom(r); return; }
      if (no) { wantLate(j); return; }
      var h2 = AU.hides(); if (was) h2[pid] = was; else delete h2[pid]; hideSet(h2); AU.lotSig = null; emit();
      U.toast(((j && j.err) || 'Couldn\'t reach the auction server') + ': your list wasn\'t changed', 5000);
    });
  };

  // ------------------------------------------------------------------ 📋 the nomination queue: players a team wants put up
  // Kept with the auction (AU.v.my.nq), so it follows the team to every device and the room puts them up with nobody there.
  // The whole list is sent each time: changes go one after another, each built on the last one sent, so two quick taps
  // don't undo each other. was: the list as this device had it, so a change made on the team's other one meanwhile stays
  var qSent = null, qChain = Promise.resolve();
  AU.queue = function () { var v = AU.v; return (qSent && qSent.tok === (AU.conn || {}).token ? qSent : null) || (v && v.my && v.my.nq) || { on: '', items: [] }; };
  AU.queueSet = function (items, on, ok, btn) {
    var q0 = AU.queue(), was = { on: q0.on, items: q0.items }, tok = (AU.conn || {}).token, mine = qSent = { on: on, items: items, tok: tok };   // (tok: whose. On its way still when another team signs in on this device, it isn't that team's)
    qChain = qChain.then(function () { return (AU.conn || {}).token !== tok ? { ok: false } : act({ type: 'queue', items: items, on: on, was: was }, ok, btn); }).then(function (r) { if (qSent === mine) { qSent = null; emit(); } return r; });
    emit();
    return qChain;
  };
  function queueToggle(pid, btn) {
    var q = AU.queue(), has = q.items.some(function (i) { return i.pid === pid; }), v = AU.v, S = AU.state(), me = AU.me().t;
    if (has) { AU.queueSet(q.items.filter(function (i) { return i.pid !== pid; }), q.on, pn(pid) + ' is out of your queue', btn); return; }
    var add = function (on) {
      var its = AU.queue().items.concat([{ pid: pid }]);
      AU.queueSet(its, on, function () { return A.openLot(AU.state(), pid) ? null : pn(pid) + ' is number ' + its.length + ' in your queue' + (on ? '' : ' (a list only: the room doesn\'t put him up)'); }, btn);
    };
    // it would go up within a second: said first
    var now = function (on) { return on === 'now' && v.status === 'live' && !v.paused && !A.canNominate(S, me, AU.now()); };
    if (q.items.length || q.on) {
      if (now(q.on)) upNow(pid, v.settings.minBid, function () { add(q.on); }); else add(q.on);
      return;
    }
    // the first one: how the queue should work, asked once
    var turns = v.settings.nomMode === 'turns';
    ui.modal('<h2>Your nomination queue</h2><p>Players you want put up, in your order. The room can put them up for you, even with the room closed on every device. Only you see the list.</p><div class="controls aur-stack">' +
      '<button type="button" class="btn primary" data-qm="now">Put them up as soon as ' + (turns ? 'my turn comes' : 'I can nominate') + '</button>' +
      (turns ? '<button type="button" class="btn" data-qm="late">Only if my turn is about to run out</button>' : '') +
      '<button type="button" class="btn" data-qm="">Just keep the list: I\'ll nominate myself</button></div><p class="small muted">Each opens at the minimum bid (' + fm(v.settings.minBid) + ') unless you type another, and any max bid you set on him goes in with him. Change this any time under the queue.</p>');
    U.qsa('[data-qm]').forEach(function (b) { b.addEventListener('click', function () {
      var on = b.dataset.qm;
      var ok = function () { ui.closeModal(); add(on); };
      if (now(on)) upNow(pid, v.settings.minBid, ok); else ok();
    }); });
  }
  // "＋ Queue" and "✓ Queue 2" in three pieces: on a phone the Market stacks them in two short lines (.aur-mb in app.css)
  function togText(on, word, n) { return '<span class="m">' + (on ? '✓' : '＋') + '</span> <span class="w">' + word + '</span>' + (on ? ' <span class="k">' + n + '</span>' : ''); }
  function queueBtn(pid) {
    var i = -1; AU.queue().items.forEach(function (x, k) { if (x.pid === pid) i = k; });
    return '<button type="button" class="btn sm' + (i >= 0 ? ' on' : '') + '" data-q="' + esc(pid) + '" aria-pressed="' + (i >= 0) + '" aria-label="Queue ' + (i >= 0 ? (i + 1) + ': ' : '') + esc(pn(pid)) + '" title="' + (i >= 0 ? 'In your nomination queue (tap to take him out)' : 'Add to your nomination queue') + '">' + togText(i >= 0, 'Queue', i + 1) + '</button>';
  }
  function queueHtml(S, v, me) {
    var q = AU.queue(), set = v.settings, turns = set.nomMode === 'turns', its = q.items, now = AU.now(), why = cantNom(S, me, now);
    if (v.status === 'done') return '';
    var h = '<h2>Nomination queue</h2><p class="small muted">Players to put up, in your order. Only you see it.</p>';
    if (!its.length) return h + '<p class="small muted">Empty. Tap <b>＋ Queue</b> by a player above, or on your ★ list.</p>';
    var opts = [['', 'Off: just keep the list'], ['now', turns ? 'As soon as my turn comes' : 'As soon as I can nominate']].concat(turns ? [['late', 'Only if my turn is about to run out']] : q.on === 'late' ? [['late', 'Only if my turn runs out (there are no turns now)']] : []);
    h += '<label class="small aur-qon">Put them up for me <select id="aur-qon">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (q.on === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
    var gone = its.filter(function (it) { return !A.available(S, it.pid); }), show = its.filter(function (it) { return gone.indexOf(it) < 0; });
    var next = null, rows = show.map(function (it, i) {
      var p = AU.pool[it.pid] || { n: pn(it.pid) }, amt = it.amt || set.minBid, cap = A.capFor(S, me, it.pid), st = '', ok = true;
      if (amt > cap) { st = '<span class="warn">opens over the most you can bid (' + fm(Math.max(0, cap)) + '): passed over for now</span>'; ok = false; }
      if (ok && !next) next = p;
      var mx = v.my && v.my.maxes[it.pid];
      return '<li><span class="aur-pn">' + pl(it.pid, p.n) + ' <span class="faint small">' + pline(it.pid) + '</span><br><span class="small">' + (st || '<button type="button" class="linkbtn" data-qamt="' + esc(it.pid) + '" aria-label="Opening bid on ' + esc(p.n) + ': ' + fm(amt) + ', change it">opens at ' + fm(amt) + '</button>' + (mx ? ' · <span class="good">your max ' + fm(mx) + '</span>' : ' · <button type="button" class="linkbtn" data-pre="' + esc(it.pid) + '">set a max</button>')) + '</span></span>' +
        '<span class="aur-ob"><button type="button" class="btn sm ghost" data-qmv="-1" data-ap="' + esc(it.pid) + '" aria-label="Move ' + esc(p.n) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm ghost" data-qmv="1" data-ap="' + esc(it.pid) + '" aria-label="Move ' + esc(p.n) + ' down"' + (i < show.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="btn sm ghost" data-q="' + esc(it.pid) + '" aria-label="Take ' + esc(p.n) + ' out of the queue">✕</button></span></li>';
    }).join('');
    var say = '', nm = next ? '<b>' + esc(next.n) + '</b>' : '';
    if (v.last) say = 'Nobody new goes up: the commissioner called the last players. Your list stays.';
    else if (!q.on) say = 'Off: nobody goes up until you nominate him yourself.';
    else if (q.on === 'late' && !turns) say = 'Nobody goes up from here: you chose “only if my turn is about to run out”, and nominations aren\'t by turns' + (v.status === 'setup' ? '' : ' any more') + '. Pick “As soon as I can nominate” above, or nominate him yourself.';
    else if (!next) say = show.length ? 'Nobody here can go up right now.' : 'Everyone you lined up has gone up. Add more players above.';
    else if (v.status === 'setup') say = 'When the auction opens' + (turns ? ' and your turn comes' + (q.on === 'late' ? ' and is about to run out' : '') + ': ' + nm + '.' : ', the first ' + (set.nomPerTeam > 1 ? set.nomPerTeam + ' go up' : 'one goes up') + ', starting with ' + nm + '.');
    else if (v.paused) say = 'The auction is paused. Next: ' + nm + '.';
    else if (turns) say = 'Next: ' + nm + (q.on === 'late' ? ', if your turn is about to run out.' : ', when your turn comes.');
    else say = 'Next: ' + nm + (why ? ', as soon as you can nominate again' + ((v.tok[me] || 0) > 0 ? ' (' + esc(why.charAt(0).toLowerCase() + why.slice(1)) + ')' : '') + '.' : ', in a moment.');
    if (v.lastAt && q.on && next && !v.paused) say += ' Nobody new goes up after ' + esc(clockZ(v.lastAt.at)) + '.';
    return h + '<p class="small ' + (q.on === 'late' && !turns ? 'warn' : q.on && next ? 'good' : 'muted') + '" id="aur-qs">' + say + '</p><ol class="aur-pl aur-ql">' + rows + '</ol>' + (gone.length ? '<p class="small muted">Already up or sold: ' + gone.map(function (it) { return esc(pn(it.pid)); }).join(', ') + '. <button type="button" class="linkbtn" data-act="qtidy">Take ' + (gone.length > 1 ? 'them' : 'him') + ' off the list</button></p>' : '') + (show.length > 1 ? '<p><button type="button" class="btn sm ghost" data-act="qclear">Clear the queue</button></p>' : '');
  }
  // the queue's own buttons, wherever it's drawn
  function queueClick(b) {
    var d = b.dataset, q = AU.queue(), its = q.items.slice();
    if (d.q) { queueToggle(d.q, b); return true; }
    if (d.qmv) {
      var i = -1; its.forEach(function (x, k) { if (x.pid === d.ap) i = k; });
      // past the ones already up or sold, which aren't shown
      var j = i + (+d.qmv); while (its[j] && !A.available(AU.state(), its[j].pid)) j += +d.qmv;
      if (i < 0 || j < 0 || j >= its.length) return true;
      var x = its[i]; its[i] = its[j]; its[j] = x; AU.queueSet(its, q.on, null, null); return true;
    }
    if (d.act === 'qclear') { sure('Clear your nomination queue?', 'Clear it', function () { AU.queueSet([], '', 'Queue cleared', b); }); return true; }
    if (d.qamt) {
      var it = its.filter(function (y) { return y.pid === d.qamt; })[0]; if (!it) return true;
      sure('Opening bid for ' + pn(d.qamt), 'Save', function (t) {
        var a = parseM(t); if (!(a > 0)) { U.toast('Type an opening bid in $M, like 1.5'); return; }
        sureBid(d.qamt, a, 'Open the bidding at', function () {
          var q1 = AU.queue();   // (as it is by now)
          AU.queueSet(q1.items.map(function (y) { return y.pid === d.qamt ? (a === AU.v.settings.minBid ? { pid: y.pid } : { pid: y.pid, amt: a }) : y; }), q1.on, pn(d.qamt) + ' opens at ' + fm(a), null);
        });
      }, { input: inM(it.amt || AU.v.settings.minBid), label: 'Opening bid ($M)', num: true });
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ alerts: outbid, won, your turn
  AU.notify = function () { try { return U.store.get('aur_notify', false) && window.Notification && Notification.permission === 'granted'; } catch (e) { return false; } };
  // what the commissioner announced (the server writes notes of its own in the same place: a new password, a restore)
  function announced(log) { return log.filter(function (e) { return e.k === 'note' && (e.cm || e.t) && !e.u && !/^(The commissioner gave .+ a new password|The commissioner password was changed|The commissioner (made a|turned the) view-only link|Restored from a backup \(|The auction server's clock (jumped|went) )/.test(e.x || ''); }); }
  function cmMax(v, pid) { return !!(v.my && v.my.mc && v.my.mc.indexOf(pid) >= 0); }   // (a max of this team that the commissioner entered for it)
  // two people run one team, or one has the room open twice: a max set or cleared on the other device is said here once, quietly
  // (no sound, no notification). Not a plain bid (the card says it), nor one that went with a sale or the commissioner's undo
  function maxNews(pv, v, did) {
    var a = (pv.my || {}).maxes || {}, b = (v.my || {}).maxes || {}, up = function (w, pid) { return w.lots.filter(function (l) { return l.pid === pid; })[0]; };
    if (!pv.my || !v.my || pv.my.t !== v.my.t) return [];
    return Object.keys(Object.assign({}, a, b)).filter(function (pid) {
      if (a[pid] === b[pid] || Date.now() < (ownMax[pid] || 0)) return false;
      var L = up(v, pid), o = up(pv, pid), p = AU.pool[pid];
      if (!p || p.out || (o && !L) || did[(L || o || {}).id]) return false;
      // (put up and sold while this phone was asleep: the sale took it)
      if (v.done.some(function (d) { return d.pid === pid && !pv.done.some(function (z) { return z.id === d.id && z.soldAt === d.soldAt; }); })) return false;
      return !L || (b[pid] || a[pid]) > L.bid;
    }).map(function (pid) { return b[pid] && cmMax(v, pid) ? 'The commissioner set a max for your team on ' + pn(pid) + ': ' + fm(b[pid]) : 'Your team\'s max on ' + pn(pid) + (b[pid] ? ' is now ' + fm(b[pid]) + ', set' : ' was cleared') + ' on another device' + (b[pid] ? '' : ', or by the commissioner'); });
  }
  function alerts(pv, v, log) {
    var me = v.me && v.me.t; if (pv.id !== v.id) return;
    var said = v.me && v.me.c ? [] : announced(log.filter(function (e) { return e.s > pv.seq; })).map(function (e) { return 'Commissioner: ' + myTime(e.x); });
    var rn = function (x) { return x.rep ? x.rep[0] : x.reports || 0; };   // (all of them: one put back on the list isn't a new one)
    if (v.me && v.me.c && rn(v) > rn(pv)) said.push('A manager reported a problem: it\'s ' + (/^#\/auction-admin/.test(location.hash) ? 'under Problems reported on this page' : 'on the Commissioner page'));
    if (!me) { if (said.length) U.toast(said[said.length - 1], 9000); sayBids(pv, v); return; }
    var msgs = said, lead = {}, up1 = {}, did = {}, up0 = {}, wonBy = {}, S1 = null, mxs = (v.my || {}).maxes || {}, mxs0 = (pv.my || {}).maxes || {}, took = [];
    // what the commissioner did since the last look, by lot: an undone bid or a sale taken back isn't "Outbid"
    log.forEach(function (e) { if (e.s > pv.seq && e.l && /^(undo|void|unsold|reopen)$/.test(e.k)) did[e.l] = e; });
    pv.lots.forEach(function (l) { up0[l.id] = 1; if (l.by === me) lead[l.id] = l.bid; });
    pv.done.forEach(function (d) { if (!d.ret && !d.void) wonBy[d.id] = d.by; });
    v.lots.forEach(function (l) {
      up1[l.id] = 1;
      var by = fm(l.bid) + ', ' + (l.by === me ? 'you lead' : tname(l.by) + ' leads');
      // (a sale put back up: everybody hears it, not only the team that had won him: one of them asked for it, and his clock is short)
      if (did[l.id] && did[l.id].k === 'reopen' && !up0[l.id] && !(wonBy[l.id] === me)) msgs.push('The commissioner put ' + pn(l.pid) + ' back up for bids: ' + by + (v.paused || l.ends <= AU.now() ? '' : ', ' + left(l.ends - AU.now()) + ' left'));
      if (did[l.id] && did[l.id].k === 'undo' && (lead[l.id] || l.by === me)) msgs.push('The commissioner undid the last bid on ' + pn(l.pid) + ': now ' + by);
      else if (lead[l.id] && l.by !== me && l.bid > lead[l.id]) {
        var held = mxs[l.pid] > l.bid ? A.maxHeld(S1 = S1 || A.fromView(v, AU.pool), me, l, mxs[l.pid]) : '';
        msgs.push('Outbid on ' + pn(l.pid) + ': ' + fm(l.bid) + ', ' + tname(l.by) + (held ? '. Your max of ' + fm(mxs[l.pid]) + ' stopped: ' + held : ''));
      }
      // a max that waited for money has it now (you were outbid on somebody else, or a sale was taken back): a lead nobody tapped for
      var o = pv.lots.filter(function (z) { return z.id === l.id; })[0];
      if (o && o.by !== me && l.by === me && !did[l.id] && mxs[l.pid] > 0 && mxs[l.pid] === mxs0[l.pid] && !(Date.now() < (ownMax[l.pid] || 0)) &&
        !log.some(function (e) { return e.s > pv.seq && e.l === l.id && e.t === me && /^(bid|cm)$/.test(e.k); })) took.push('Your max on ' + pn(l.pid) + ' took the lead: ' + fm(l.bid));
    });
    msgs.push.apply(msgs, took);
    pv.lots.forEach(function (l) { if (lead[l.id] && !up1[l.id] && did[l.id] && did[l.id].k === 'void') msgs.push('The commissioner took ' + pn(l.pid) + ' down: your bid is gone'); });
    pv.done.forEach(function (d) {
      var x = did[d.id]; if (d.by !== me || d.ret || d.void || !x || (x.k !== 'unsold' && x.k !== 'reopen')) return;
      var now = v.done.filter(function (z) { return z.pid === d.pid && !z.ret && !z.void; }).pop();
      msgs.push('The commissioner ' + (x.k === 'reopen' ? 'put ' + pn(d.pid) + ' back up for bids: he isn\'t yours yet' : now ? 'corrected the sale of ' + pn(d.pid) + ': ' + tname(now.by) + ', ' + fm(now.bid) : 'took back the sale of ' + pn(d.pid) + ': he\'s in the pool again'));
    });
    log.forEach(function (e) { if (e.s > pv.seq && (e.t === me || e.t2 === me) && (e.k === 'trade' || e.k === 'untrade')) msgs.push('The commissioner ' + (e.k === 'trade' ? 'entered your trade: ' : 'took back your trade: ') + e.x); });
    var had = {}; pv.done.forEach(function (d) { had[d.id + ':' + d.soldAt] = 1; });
    v.done.forEach(function (d) { if (!had[d.id + ':' + d.soldAt] && d.by === me && !d.ret && !d.void && !pv.done.some(function (z) { return z.pid === d.pid && z.by === me && !z.ret && !z.void; })) msgs.push('You won ' + pn(d.pid) + ' for ' + fm(d.bid) + ' (' + d.term + ' yr' + (d.term > 1 ? 's' : '') + ')' + (AU.byBot(d) ? ', with the bid the computer made before you signed in' : '')); });
    // one you were after went to another team: his card is gone the same second, and nothing said for how much
    v.done.forEach(function (d) {
      if (had[d.id + ':' + d.soldAt] || d.by === me || d.ret || d.void || pv.done.some(function (z) { return z.pid === d.pid && !z.ret && !z.void; })) return;
      if (myTop(d, me) || (pv.my && pv.my.maxes[d.pid]) || wantTold()[d.pid]) msgs.push(pn(d.pid) + ' went to ' + tname(d.by) + ' for ' + fm(d.bid));
    });
    var was = pv.turn && pv.order[pv.turn.i] === me, is = v.turn && v.order[v.turn.i] === me;
    if (is && !was && v.status === 'live') msgs.push('Your turn to nominate');
    if (was && !is && v.status === 'live' && log.some(function (e) { return e.s > pv.seq && e.k === 'miss' && e.t === me; })) msgs.push('Your time to nominate ran out: the turn went on to the next team');
    // (with nobody up it's over the next second, and that is said instead)
    if (v.last && (!pv.last || pv.last.end !== v.last.end) && v.status === 'live' && pv.status === 'live' && (v.lots.length || !v.last.end)) msgs.push((!pv.last && log.some(function (e) { return e.s > pv.seq && e.k === 'last' && e.auto; }) ? 'Last players' : 'The commissioner called the last players') + ': nobody new goes up' + (v.last.end ? ', and the auction ends when the ones who are up are sold' : ' for now'));
    if (!v.last && pv.last && v.status === 'live') msgs.push('Teams can put players up again');
    // a time set for them: when it's set, moved or taken back, and once more about 15 minutes before
    var la = v.status !== 'done' && !v.last && v.lastAt, la0 = pv.status !== 'done' && !pv.last && pv.lastAt;
    if (la && (!la0 || la0.at !== la.at)) msgs.push('Last players ' + atTxt(la.at) + ', your time: nobody new goes up after that' + (la0 ? ' (it was ' + clock(la0.at) + ')' : ''));
    else if (la && la0.end !== la.end) msgs.push('When the last players are sold, the auction ' + (la.end ? 'is over' : 'stays open'));
    else if (la && log.some(function (e) { return e.s > pv.seq && e.k === 'lastat' && e.soon; })) msgs.push('In ' + plural(Math.max(1, Math.round((la.at - AU.now()) / 6e4)), 'minute') + ', ' + atTxt(la.at) + ', nobody new goes up any more: the last players');
    if (la0 && !v.lastAt && !v.last && v.status !== 'done') msgs.push('There\'s no set time for the last players any more');
    if (!v.last && v.settings.nomMode === 'tokens' && v.status === 'live' && pv.status === 'live' && !(pv.tok || {})[me] && (v.tok || {})[me] > 0) msgs.push('You can put a player up again');
    var w = wantTold(), up = {}; pv.lots.forEach(function (l) { up[l.id] = 1; });
    v.lots.forEach(function (l) { if (!up[l.id] && w[l.pid] && l.nomBy !== me && !(did[l.id] && did[l.id].k === 'reopen')) msgs.push('From your list, ' + pn(l.pid) + ' is up: ' + fm(l.bid) + ' (' + tname(l.by) + ')'); });
    var nq = (pv.my && pv.my.nq && pv.my.nq.items) || [];
    v.lots.forEach(function (l) { if (!up[l.id] && l.nomBy === me && nq.some(function (i) { return i.pid === l.pid; }) && !(v.my && v.my.nq && v.my.nq.items.some(function (i) { return i.pid === l.pid; }))) msgs.push('From your queue, ' + pn(l.pid) + ' is up at ' + fm(l.bid)); });
    if (pv.settings.nomMode === 'turns' && v.settings.nomMode === 'tokens' && v.my && v.my.nq && v.my.nq.on === 'late' && v.my.nq.items.length) msgs.push('There are no more turns, so your queue puts nobody up: choose again under Nomination queue');
    var ck = ['openSecs', 'extSecs', 'extMode', 'extMax'].filter(function (k) { return pv.settings[k] !== v.settings[k]; });
    if (ck.length) msgs.push('The commissioner changed the clocks: ' + clocksTxt(v.settings));
    // (a stop of a few seconds: paused and running again before this page heard of either)
    if (!v.paused) log.forEach(function (e) { if (e.s > pv.seq && e.k === 'pause' && /the clocks stood still meanwhile$/.test(e.x || '')) msgs.push(e.x); });
    if (v.paused && !pv.paused && !v.paused.away) msgs.push('Auction paused' + (pauseWhy(v) ? ': ' + pauseWhy(v) : ''));
    if (!v.paused && pv.paused && !pv.paused.away && v.status === 'live') msgs.push('The auction is running again');   // (ended during a pause: that is said below)
    if (v.status === 'live' && pv.status === 'setup') msgs.push('The auction is open');
    if (v.status === 'done' && pv.status === 'live') msgs.unshift('The auction is over: every sale is on Results');   // (first: a message shows two, and the last sale and the commissioner's closing words can come with it)
    if (v.status === 'live' && pv.status === 'done') msgs.push('The commissioner reopened the auction');
    sayBids(pv, v);
    var all = msgs.concat(maxNews(pv, v, did));
    if (all.length) U.toast(all.slice(0, 2).map(function (m) { return all.length > 1 ? String(m).replace(/\.$/, '') : m; }).join('. ') + (all.length > 2 ? '. And ' + (all.length - 2) + ' more' : ''), /Your max /.test(all.slice(0, 2).join()) ? 9000 : 6000);
    if (document.hidden && msgs.length) {
      if (document.title.charAt(0) !== '•') document.title = '• ' + document.title;
      if (AU.notify() && !U.store.get('aur_push', false)) msgs.slice(0, 3).forEach(function (m) { try { new Notification('Auction room', { body: m, tag: 'aur-' + m.slice(0, 30) }); } catch (e) { /* not on this phone */ } });
    }
  }

  // ------------------------------------------------------------------ the practice room: the same rules, in this browser, against bots
  function practiceStart() {
    takeP(); var P = AU.P || U.store.get(PK, null);
    if (P && P.fmt !== A.FORMAT) P = null;
    AU.P = P; AU.live = 'practice'; AU.err = ''; hidP = outP() ? Date.now() : 0; stood = 0;
    if (!P) { AU.v = null; emit(); return; }
    if (!elsewhere()) practiceAway(15000); syncPractice(); emit();
    practT = setInterval(practiceTick, 500);
  }
  function syncPractice() {
    var P = AU.P, me = AU.conn.me, v = A.view(P, me.t);
    v.now = pNow(); v.me = { t: me.t, c: true }; if (v.paused && P.paused.away) v.paused.away = 1;
    var pv = AU.v; AU.v = v; if (AU.pv !== v.pv || !pv || pv.id !== v.id) AU.pool = A.poolFor(P); AU.pv = v.pv; AU.log = A.shownLog(P.log); AU.seq = P.seq; AU.off = 0;
    if (pv && pv.id === v.id) alerts(pv, v, AU.log.slice(-40));
  }
  function savePractice() {
    clearTimeout(saveT); if (Date.now() - U.store.get(ALSO, 0) < 3000) { flushPractice(); return; }
    saveT = setTimeout(flushPractice, 800);
  }
  // writes the practice auction now: after a pause, and whenever the page is hidden, closed or reloaded
  // (a bot's move a moment before a reload was lost when the only save was the timer)
  function flushPractice() {
    clearTimeout(saveT); saveT = null; if (newP || elsewhere()) return;
    if (AU.P && AU.conn && AU.conn.mode === 'practice' && !U.store.set(PK, AU.P)) U.toast('This browser is out of room: the practice room won\'t be kept after you close it');
  }
  // the same practice auction in a second tab: one that nobody looks at takes over what the other one has saved, once somebody comes back to it.
  // (it went on from its own, older one and wrote that over the newer: bids and players won in the other tab were gone)
  var newP = 0;
  window.addEventListener('storage', function (e) {
    if (!/(^|_)aur_practice$/.test(e.key || '') || !e.newValue || !AU.P) return; var away = outP() || !AU.conn || AU.conn.mode !== 'practice';
    if (away || elsewhere()) newP = 1; if (!away && takeP()) { syncPractice(); emit(); }
  });
  // Two windows side by side, both in sight: one runs the auction (its clocks, the computer's teams) and says so every second (RUN); the other
  // shows what that one saves, at once while somebody follows (ALSO). A move made in the other one, or the first one shut or out of sight, and
  // it's the other one's to run. (Each ran a copy of its own and saved it over the other's: a player won in one was gone after a reload)
  var RUN = 'aur_run', ALSO = 'aur_also', win = rid();
  function elsewhere() {
    var x = U.store.get(RUN, null), at = Date.now(); if (!x || x.w === win || !(Math.abs(at - x.at) < 3000)) return false;
    if (Math.abs(at - U.store.get(ALSO, 0)) > 1000) U.store.set(ALSO, at); return true;
  }
  function runHere() {
    if (elsewhere()) newP = 1; takeP();
    var x = U.store.get(RUN, null), at = Date.now(); if (!x || x.w !== win || Math.abs(at - x.at) > 1000) U.store.set(RUN, { w: win, at: at });
  }
  function runNot() { if ((U.store.get(RUN, null) || {}).w === win) U.store.del(RUN); }
  function takeP() {
    if (!newP) return false; newP = 0; var x = U.store.get(PK, null); if (!x || x.fmt !== A.FORMAT) return false;
    if (AU.P && AU.P.created !== x.created && x.you && AU.conn && AU.conn.mode === 'practice') AU.conn.me = { t: x.you, c: true };
    AU.P = x; AU.botMem = {}; if (stood) stood = Date.now(); return true;
  }
  // Nobody there, nothing happens: closed, another app or tab in front, a computer asleep. It pauses as of the moment it was last
  // seen (P.seen), so no clock and no bot has moved meanwhile, and one button goes on. (A tester put his phone away for ten
  // minutes and came back to half an auction played without him.) ms: how long is more than a moment
  var hidP = 0;   // since when nobody looks: the page out of sight, or another page of the site open
  function practiceAway(ms) {
    var P = AU.P, l = P && P.log[P.log.length - 1], at = P ? Math.max(P.seen || 0, l ? l.at : 0) : 0;
    if (!P || P.status !== 'live' || P.paused || !at || Date.now() - at < ms) return false;
    if (!A.apply(P, { at: at, by: { t: null, c: 1 }, a: { type: 'cm.pause', why: 'nobody was here', auto: 1 } }).ok) return false;
    P.paused.away = 1; savePractice(); return true;
  }
  function practiceSeen() { if (AU.P && !hidP) AU.P.seen = pNow(); }
  // "Show me around the auction room" (auction-tour.js) talks over a practice auction whose time stands still while somebody reads: no clock
  // runs down, the computer's teams wait, and a bid counts as always (a pause locks the buttons and takes the money line away). Let go, every
  // clock goes on from where it stood, with minSecs at least, by the pause the engine has. The page closed, reloaded or left meanwhile:
  // "Paused while you were away" as of then, as ever
  var stood = 0;
  function pNow() { return stood && AU.conn && AU.conn.mode === 'practice' ? stood : Date.now(); }
  AU.hold = function (on, minSecs) {
    var P = AU.P, by = { t: null, c: 1 }, h0 = stood; if (!P || !AU.conn || AU.conn.mode !== 'practice') { stood = 0; return false; }
    if (on) { if (!stood) { runHere(); P = AU.P; practiceTick(); stood = Date.now(); practiceSeen(); } return P.status === 'live' && !P.paused; }
    stood = 0; if (!h0 || outP() || elsewhere() || P.status !== 'live' || P.paused) return false;
    if (A.apply(P, { at: h0, by: by, a: { type: 'cm.pause', why: 'the clocks waited for the tour', auto: 1 } }).ok) A.apply(P, { at: Date.now(), by: by, a: { type: 'cm.resume', minSecs: minSecs || 0 } });
    practiceSeen(); savePractice(); syncPractice(); emit(); return true;
  };
  // ... and a team does what the tour is about to talk about: one of the computer's bids more
  AU.put = function (t, a) { runHere(); var P = AU.P, r = !P || !AU.conn || AU.conn.mode !== 'practice' ? { ok: false } : A.apply(P, { at: pNow(), by: { t: t }, a: a }); if (r.ok) { savePractice(); syncPractice(); emit(); } return r; };
  AU.toPractice = toPractice; AU.offPractice = offPractice;
  window.addEventListener('pagehide', function () { if (AU.conn && AU.conn.mode === 'practice') { practiceSeen(); flushPractice(); runNot(); } });
  // (another page of the site is somewhere else too: a few minutes on Players were a few minutes of auction)
  function outP() { return document.visibilityState === 'hidden' || !/^#\/auction-/.test(location.hash); }
  function lookP() {
    if (!AU.conn || AU.conn.mode !== 'practice') { hidP = 0; return; }
    if (outP()) { if (!hidP) { practiceSeen(); hidP = Date.now(); flushPractice(); runNot(); } return; }
    var other = takeP(); if (other) AU.v = null;   // (as opened anew: no toast for what the other tab has said already)
    if (!stood && !elsewhere() && practiceAway(4000) || other) { syncPractice(); emit(); }
    hidP = 0;
  }
  document.addEventListener('visibilitychange', lookP); window.addEventListener('hashchange', lookP);
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-goon]'); if (b && AU.v && AU.v.paused) act({ type: 'cm.resume', minSecs: 20 }, null, b); });
  // the practice auction once your roster is full or everybody is sold: another one of the same kind (two open spots were gone after two minutes, and nothing there said how to go on)
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-again]'); if (b && AU.P && AU.P.o !== null) sure('Start a new practice auction? The one you have now is thrown away.', 'Start a new one', function () { try { AU.practice(AU.P.you || AU.conn.me.t, AU.P.o || { each: 3, openSecs: 300, ahead: 270 }); if (AU.P.status === 'setup') location.hash = '#/auction-calls'; } catch (x) { U.toast('Couldn\'t start it: ' + x.message, 6000); } }); });
  function practiceTick() {
    var P = AU.P; if (!P) return; if (elsewhere()) { practiceSeen(); return; } if (!hidP) runHere(); P = AU.P; if (stood) return;
    // (out of sight nothing moves, a slowed page's clock included; in sight, a gap is a computer that slept)
    if (practiceAway(hidP ? 4000 : 30000)) { syncPractice(); emit(); return; }
    if (hidP) return;
    practiceSeen();
    var now = Date.now(), ch = A.tick(P, now);
    var me = AU.conn.me.t, bm = AU.botMem || (AU.botMem = {});
    ch = A.botStep(P, now, P.teams.map(function (x) { return x.t; }).filter(function (t) { return t !== me; }), bm, function (t, a) { return A.apply(P, { at: now, by: { t: t }, a: a }).ok; }) || ch;
    if (ch) { savePractice(); syncPractice(); emit(); }
  }
  AU.practice = function (myTeam, opts) {
    opts = opts || {};
    // opts.from: the commissioner's own setup, before it is made ("Try it as a manager"): its rules, with short clocks
    var s = opts.from || hqSetup({ all: opts.all }), S0 = s.settings; delete s.lastAt;
    S0.name = 'Practice auction';
    S0.openSecs = opts.openSecs || 120; S0.extSecs = opts.extSecs || 30; S0.sleep.on = false;
    if (opts.from) { S0.extMax = 0; S0.extMode = 'least'; S0.startAt = 0; S0.callsBy = 0; S0.callsWho = 'teams'; S0.nomSecs = S0.nomSecs ? 60 : 0; S0.test = false; S0.bots = false; } else S0.nomPerTeam = opts.each || 2;   // (two each, not the slow auction's three: 28 clocks of two minutes are plenty to watch)
    s.id = 'practice-' + Date.now().toString(36);
    // opts.ahead: it began that many seconds ago and the computer's teams have played since: a room with players up, for whoever comes to look at a layout
    var began = Date.now() - 1000 * (opts.ahead || 0), P = A.create(s, began), t0 = myTeam || s.teams[0].t;
    if (opts.calls && A.callsOpen(P).some(function (c) { return c.t === t0; })) {
      // your calls are yours to make; the bots' are the default ones. You open it from Contract calls
      var bp = A.callsOpen(P).filter(function (c) { return c.t !== t0; }).map(function (c) { return { pid: c.id, y: c.proj }; });
      if (bp.length) A.apply(P, { at: Date.now(), by: { t: null, c: 1 }, a: { type: 'cm.calls', picks: bp } });
    } else {   // every call the default one, so the room doesn't open with a warning about calls nobody was asked to make
      var all = A.callsOpen(P).map(function (c) { return { pid: c.id, y: c.proj }; });
      if (all.length) A.apply(P, { at: began, by: { t: null, c: 1 }, a: { type: 'cm.calls', picks: all } });
      A.apply(P, { at: began, by: { t: null, c: 1 }, a: { type: 'cm.start', force: 1 } });
      var them = P.teams.map(function (x) { return x.t; }).filter(function (t) { return t !== t0; }), mem = {};
      // (left alone they answer each other's bids first and put up a player now and then: here they are asked for players as well, so the board fills)
      for (var at = began, put = function (t, a) { return A.apply(P, { at: at, by: { t: t }, a: a }).ok; }; at < Date.now(); at += 500) {
        A.tick(P, at); A.botStep(P, at, them, mem, put); if (Math.random() < 0.35) A.botStep(P, at, them, {}, function (t, a) { return a.type === 'nominate' && put(t, a); });
      }
    }
    P.seen = Date.now();
    P.n0 = nomKey(P.settings);   // how players go up, as it starts (cautHtml)
    P.you = t0;   // whom you play, for "Go back to the practice auction"
    P.o = opts.from ? null : { all: opts.all, calls: opts.calls, each: opts.each, openSecs: opts.openSecs, extSecs: opts.extSecs, ahead: opts.ahead };   // for another one like it (null: the commissioner's own rules, tried from the setup; none: from before December 25, 2026)
    runHere(); newP = 0; AU.P = P; U.store.set(PK, P); toPractice(t0);
  };

  // ------------------------------------------------------------------ an auction set up from HQ's data
  // budgets: each team's 2027-28 cap space after the contracts it already has, dead cap and traded cap (the same number
  // as the Offseason Planner and War Room); open spots: the roster limit minus next season's signed players (MNR
  // players don't count); the pool: players coming off contracts as UFAs plus unowned NHL players; v is HQ's price estimate,
  // which only the computer's teams and the recap after the end use (A.poolFor)
  // HQ's data moved on to a season that hasn't started (the summer's config change, made before the auction): what this page
  // builds would be a year late, so the setup and "Bring in HQ's changes" stop and say so
  AU.hqAhead = function () { var y = +String(DP.E.YEARS[0]).slice(0, 4), d = DP.E.now(); return d.getTime() < Date.UTC(y, 9, 1) ? DP.E.YEARS[0] : ''; };
  AU.aheadText = function (y) { return 'HQ has already moved on to ' + y + ', and an auction built from it now would be for ' + DP.E.YEARS[1] + '. Set the ' + y + ' auction up before that move: undo the change that moved the site on (the season settings in config/league.json and any code that went with them), let it rebuild, then set it up here.'; };
  function hqSetup(o) {
    o = o || {};
    var E = DP.E, rosterMax = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23;
    // o.paths: {player: {cost, status}} by season in place of HQ's projection, for My plan before there is an auction (a
    // manager's own calls from the Offseason Planner: DP.planPaths). The real setup never gets any
    var path = function (p) { return (o.paths && o.paths[p.id]) || { cost: p.yCost, status: p.yStatus }; }, cst = function (p) { return path(p).cost; }, sta = function (p) { return path(p).status; };
    var set = A.defaults();
    set.firstSeason = E.YEARS[1];
    if (E.RULES.minSalary) { set.minBid = Math.round(E.RULES.minSalary * 100); set.minSalary = Math.round(E.htdPrice(E.RULES.minSalary) * 100); }   // (as the 2026 sheet: two $0.9M deals)
    if (E.RULES.htdPct != null) set.htdPct = Math.round(E.RULES.htdPct * 100);
    try { var bd = E.bandsFor(+String(E.YEARS[1]).slice(0, 4)); if (bd && bd.length) set.bands = bd.map(function (b) { return [Math.round(b[0] * 100), b[1] == null ? null : Math.round(b[1] * 100), b[2]]; }); } catch (e) { /* defaults */ }
    // the cap for each season from the auction's first (config capByYear: the NHL's cap, projected for later years)
    var NS = Math.min(6, E.YEARS.length - 1), c100 = function (x) { return Math.round(+((x || 0) * 100).toFixed(4)); };   // ($9.075M is $9.08M, as the sheet rounds: 9.075 * 100 is a hair under 907.5)
    set.caps = []; for (var k = 0; k < NS; k++) set.caps.push(c100(E.capY(1 + k)));
    var teams = DP.meta.gms.map(function (g) {
      var t = g.code, ros = E.rosters[t] || [], n = ros.filter(function (p) { return cst(p) && typeof cst(p)[1] === 'number' && sta(p)[1] !== 'MNR'; }).length;
      // the cap sheet going in: every contract for each season (signed, or HQ's projection of an ELC/RFA call not made
      // yet), dead cap, and cap moved by trades, as on the Offseason Planner
      var dead = [], com = [], adj = [], sheet = [];
      for (var k = 0; k < NS; k++) {
        var y = 1 + k, dd = 0;
        E.penaltiesOf(t).forEach(function (d) { dd += d.amt[y] || 0; });
        dead.push(c100(dd)); adj.push(c100(E.capOf(t, y) - E.capY(y)));
        com.push(c100(dd) + ros.reduce(function (a, p) { var x = cst(p); return a + (x && typeof x[y] === 'number' ? c100(x[y]) : 0); }, 0));
      }
      // every player who costs something in a season the sheet covers, so the rows add up to the totals: a prospect at $0
      // in the minors next season still shows, with HQ's projected ELC in the seasons after (marked as a projection)
      ros.forEach(function (p) {
        var pc = cst(p), ps = sta(p); if (!pc) return;
        var c = [], est = -1;   // (est: the first season that isn't signed: HQ's projection from there on)
        for (var k = 0; k < NS; k++) { var y = 1 + k, x = pc[y]; c.push(typeof x === 'number' ? c100(x) : null); if (typeof x === 'number' && x > 0 && ps[y] !== 'contract' && ps[y] !== 'MNR' && est < 0) est = k; }
        if (!c.some(function (x) { return x > 0; })) return;
        var row = { id: String(p.id), n: String(p.n).slice(0, 60), pos: String(p.pos || '').slice(0, 12), ct: String(ps[1] === 'contract' ? p.ct || '' : ps[1] || '').slice(0, 20), c: c };
        if (est >= 0) { row.est = 1; row.ek = est; }
        sheet.push(row);
      });
      sheet.sort(function (a, b) { return (b.c[0] || 0) - (a.c[0] || 0); });
      var cap = { com: com, adj: adj, dead: dead, sheet: sheet.slice(0, 120) };
      return { t: t, name: String(g.name || t).slice(0, 60), abbr: U.teamAbbr(t), color: /^#[0-9a-fA-F]{6}$/.test(U.teamColor(t)) ? U.teamColor(t) : '#555555',
        budget: set.caps[0] + adj[0] - com[0], spots: rosterMax - n, cap: cap };
    });
    // the pool: players whose rights end entering the auction's season (still on a roster, or already let go), everybody a team dropped
    // this season (whatever he's worth: somebody had him) and the other unowned players HQ values; the hometown team is HQ's (E.htdTeam: on its roster from the trade deadline until he
    // became a free agent)
    if (o.noPool) return { id: 'dp-' + set.firstSeason, settings: set, teams: teams, pool: [] };   // (for pages that only show the rules)
    // each player's hometown team once (E.htdInfo reads the season's moves and trades; asked twice per player it was
    // most of a second on a phone-speed CPU)
    var htdM = {}, htdTeam = function (p) { return p.id in htdM ? htdM[p.id] : (htdM[p.id] = E.htdTeam(p)); };
    // (who was dropped: Fantrax's moves say it, and the dead cap for a drop from before they begin. That has a name only: not one two players share)
    var cut = {}; (DP.league.moves || []).forEach(function (m) { if (m.type === 'drop') cut[m.id] = 1; });
    (DP.league.penalties || []).forEach(function (d) { var L = E.P.filter(function (p) { return p.n === d.n; }); if (L.length === 1) cut[L[0].id] = 1; });
    var pool = E.P.filter(function (p) {
      if (p.gm) return sta(p) && sta(p)[1] === 'UFA';
      return cut[p.id] || (p.r && (o.all || E.auctionValue(p, 1) > 1 || !!htdTeam(p)));
    }).map(function (p) {
      var ap = E.auctionPrice(p, 1), x = { id: String(p.id), n: String(p.n).slice(0, 60), pos: String(p.pos || '').slice(0, 12), nhl: String(p.nt || p.t || '').slice(0, 12) };
      if (typeof p.age === 'number') x.age = Math.floor(U.ageNow(p));   // as his card says it
      if (ap) x.v = Math.round(ap.mid * 100);
      var h = htdTeam(p); if (h) x.htd = h;
      if (p.gm) x.from = p.gm; else if (h) x.from = h;
      return x;
    }).sort(function (a, b) { return (b.v || 0) - (a.v || 0); });
    // the contract calls going in: a player whose RFA deal or ELC is up entering the auction's season, and a prospect past
    // the games line (or projected past it by the season's end), with the league's prices. What the cap sheets above carry
    // for him is HQ's projected call until his team makes it
    var calls = [];
    DP.meta.gms.forEach(function (g) {
      (E.rosters[g.code] || []).forEach(function (p) {
        var c = null, d = p.ct === 'MNR' ? null : E.nextDecision(p);
        if (d && d.y === 1 && d.opts && d.opts.length) c = { kind: d.kind === 'elcUp' ? 'elc' : 'rfa', opts: d.opts.map(function (x) { return [x.L, c100(x.price)]; }), proj: d.model ? d.model.L : 0 };
        else if (p.ct === 'MNR' && E.gradYear(p) === 0) c = { kind: 'grad', opts: [[1, c100(E.RULES.elcSalary || 1.5)], [2, c100(E.RULES.elcSalary || 1.5)]], proj: p.yStatus && p.yStatus[1] === 'UFA' ? 0 : E.RULES.elcYears || 2 };
        if (!c) return;
        var ap = E.auctionPrice(p, 1), h = htdTeam(p), bc = [], pc = cst(p);
        for (var k = 0; k < NS; k++) bc.push(pc && typeof pc[1 + k] === 'number' ? c100(pc[1 + k]) : 0);
        c.id = String(p.id); c.t = g.code; c.n = String(p.n).slice(0, 60); c.pos = String(p.pos || '').slice(0, 12); c.nhl = String(p.nt || p.t || '').slice(0, 12);
        if (typeof p.age === 'number') c.age = Math.floor(U.ageNow(p));
        if (ap) c.v = Math.round(ap.mid * 100);
        if (h) c.htd = h;
        c.sal = p.ct === 'MNR' ? 0 : c100(p.cy && typeof p.cy[0] === 'number' ? p.cy[0] : p.sal26 || 0);
        c.base = { c: bc, sp: pc && typeof pc[1] === 'number' && sta(p)[1] !== 'MNR' ? 1 : 0 };
        calls.push(c);
      });
    });
    calls.sort(function (a, b) { return (b.v || 0) - (a.v || 0) || (a.n < b.n ? -1 : 1); });
    var fd = U.fxDate && U.fxDate(), out = { id: 'dp-' + set.firstSeason, settings: set, teams: teams, pool: pool, calls: calls };
    if (fd && !isNaN(fd)) out.asof = fd.toISOString().slice(0, 10);   // the day of the Fantrax rosters behind all of it
    return out;
  }
  AU.hqSetup = hqSetup;

  // ================================================================== drawing helpers
  function T(t) { var v = AU.v; if (!v) return null; for (var i = 0; i < v.teams.length; i++) if (v.teams[i].t === t) return v.teams[i]; return null; }
  function tname(t) { var x = T(t); return x ? x.name : t || 'the commissioner'; }
  function badge(t) { var x = T(t); return U.roomBadge(x, 'sm') || (x ? '<span class="tbadge sm" style="--tc:' + esc(x.color) + '" aria-hidden="true">' + esc(x.abbr) + '</span>' : ''); }
  function tm(t) { return t ? ' data-tm="' + esc(t) + '"' : ''; }   // a team's name in the room: on a wide screen a click shows its roster (pages-auctiondraft.js)
  function chip(t, b) {
    var x = T(t); if (!x) return '<span class="muted">' + (t ? esc(t) : 'Commissioner') + '</span>';
    return '<span class="teamchip"' + tm(t) + '>' + badge(t) + '<span class="tn">' + (b ? '<b>' + esc(x.name) + '</b>' : esc(x.name)) + '</span></span>';
  }
  function pn(pid) {
    var p = AU.pool[pid]; if (p) return p.n;
    var c = ((AU.v && AU.v.calls) || []).filter(function (x) { return x.id === pid; })[0];   // kept in a contract call: not in the pool
    return c ? c.n : AU.pv === -1 ? '…' : pid;   // (his number says nothing to anybody)
  }
  // his name, opening the auction's player card (AU.card) where HQ knows him. A button, not a link: HQ's own page about him has values and prices
  function plink(p, n) { return '<button type="button" class="plink" data-pid="' + esc(p.id) + '">' + esc(n || p.n) + '</button>'; }
  // head: the name of a player up for bids is a heading, so a screen reader can go from one to the next
  function pl(pid, n, head) { var r = head ? ' role="heading" aria-level="3"' : ''; n = n || pn(pid); return DP.E && DP.E.byId[pid] ? '<b class="aur-pl1"' + r + '>' + plink(DP.E.byId[pid], n) + '</b>' : '<b' + r + '>' + esc(n) + '</b>'; }
  // one piece: it goes on a line of its own when it doesn't fit beside the name, never half on each
  function pline(pid) { var p = AU.pool[pid] || {}; return '<span class="aur-pos">' + [p.pos, p.nhl, p.age ? 'age ' + p.age : ''].filter(Boolean).map(esc).join(' · ') + '</span>'; }
  // a name as it's looked for: accents, dots and either kind of apostrophe aside ("jt miller", and "O’Reilly" as an iPhone types it)
  var NKEY = {};
  function nameKey(n) { return NKEY[n] || (NKEY[n] = DP.jumpNorm(n)); }
  function parseM(s) {
    s = String(s == null ? '' : s).replace(/[\s$\u00a0\u202f']/g, '').toLowerCase();
    var k = /k$/.test(s); s = s.replace(/(k|m|mil|mill|million)$/, '');
    // separators only where they belong, so a slip ("5..5", "5,,5") is refused, never read as $55M: thousands as
    // 5,500,000 or 5.500.000, and a decimal comma as phones set to French or most European languages type it ("1,5" is
    // $1.5M; "5,500" reads the same either way)
    if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
    else if (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, '');   // ("0,900" is $0.9M)
    else if (/^\d*,\d+$/.test(s)) s = s.replace(',', '.');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    var x = parseFloat(s);
    // amounts are in $M; a number no bid could be in $M was typed in dollars or thousands: 5500000, 5,500,000 and
    // 5500k are all $5.5M (the hint under the box shows how it was read)
    if (k || (x >= 1000 && x < 1e5)) x /= 1000; else if (x >= 1e5) x /= 1e6;
    return Math.round(x * 100);
  }
  function inM(c) { return (c / 100).toFixed(c % 10 ? 2 : 1); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function left(ms) {
    if (ms <= 0) return 'closing…';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + pad(m) + 'm' : m ? m + 'm ' + pad(x) + 's' : x + 's';
  }
  // the date formats, made once: toLocaleTimeString() builds a new formatter every time, and the room formats a time for
  // every lot and feed row on every bid (on a phone-speed CPU that was a third of the room's work: the full-size soak,
  // tools/test/auction_soak.js)
  var FMT = {};
  function fmt(k, o) { if (!FMT[k]) { var f = new Intl.DateTimeFormat([], o); FMT[k] = { format: function (d) { return U.tie(f.format(d)); }, formatToParts: function (d) { return f.formatToParts(d); } }; } return FMT[k]; }
  function day(ms) { return fmt('when', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms)); }
  // the reader's own time zone, in letters ("CST"). It stands wherever a time does in a sentence, and once over a list of times: "How it went" says the league's
  var ZONE = {};
  function zone(ms) { var d = new Date(ms || AU.now()), k = Math.floor(d / 36e5); if (ZONE[k] === undefined) ZONE[k] = (fmt('z', { hour: 'numeric', timeZoneName: 'short' }).formatToParts(d).filter(function (p) { return p.type === 'timeZoneName'; })[0] || { value: '' }).value; return ZONE[k]; }
  function when(ms) { return day(ms) + '\u00a0' + zone(ms); }
  // a time of day, with the day when it isn't today (a slow auction's lots close days out: "Fri 9:00 PM", not "9:00 PM").
  // Kept by the minute and today's date, so a repaint doesn't work the same times out again
  var CLOCK = {}, CLOCKN = 0;
  function clock(ms) {
    var d = new Date(ms), n = new Date(AU.now()), key = Math.floor(ms / 60000) + '|' + n.getFullYear() + '-' + n.getMonth() + '-' + n.getDate();
    if (CLOCK[key] !== undefined) return CLOCK[key];
    if (++CLOCKN > 3000) { CLOCK = {}; CLOCKN = 1; }
    var t = fmt('t', { hour: 'numeric', minute: '2-digit' }).format(d);
    var days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    var out = !days ? t : days === 1 ? 'tomorrow ' + t : days === -1 ? 'yesterday ' + t : Math.abs(days) < 7 ? fmt('wd', { weekday: 'short' }).format(d) + ' ' + t : day(ms);
    return (CLOCK[key] = out);
  }
  function clockZ(ms) { return clock(ms) + '\u00a0' + zone(ms); }
  // from when to when: "Mon, Jul 26, 11:07 PM to Tue, Jul 27, 9:30 AM", and only the time at the end when it is the same day
  function fromTo(a, b) { return day(a) + ' to ' + (new Date(a).toDateString() === new Date(b).toDateString() ? fmt('t', { hour: 'numeric', minute: '2-digit' }).format(new Date(b)) : day(b)); }
  // the same inside a sentence: "at 10:00 PM", "tomorrow at 10:00 PM", "on Fri at 10:00 PM"
  function atTxt(ms) {
    var c = clock(ms), t = fmt('t', { hour: 'numeric', minute: '2-digit' }).format(new Date(ms)), day = c.slice(-t.length) === t ? c.slice(0, -t.length).trim().replace(/,$/, '') : '';
    return (!day ? 'at ' + c : (/^(tomorrow|yesterday)$/.test(day) ? '' : 'on ') + day + ' at ' + t) + '\u00a0' + zone(ms);
  }
  // the same to the second, for the bid histories: "I bid before his clock ran out" is settled by seconds
  function clockS(ms) {
    var t = fmt('ts', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(ms)), d = clock(ms), hm = fmt('t', { hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
    return d === hm ? t : d.slice(-hm.length) === hm ? d.slice(0, -hm.length) + t : fmt('ds', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(ms)) + ', ' + t;
  }
  function ampm(t) { return esc(t).replace(/\S+\s[AP]M(\s\S+)?$/, '<span class="nw">$&</span>'); }   // a time that wraps after its day, not before its AM
  function tzName(tz) { return String(tz || '').replace(/^.*\//, '').replace(/_/g, ' '); }
  function years(n) { return n + ' yr' + (n === 1 ? '' : 's'); }
  // a clock that counts down on its own (the 1-second ticker below updates every .aur-clk on the page)
  function clk(ends, paused, wake) {
    if (paused) return '<span class="aur-clk paused">paused</span>';
    // overnight: stopped (as the banner says) until it wakes, then it counts down again on its own
    if (wake) return '<span class="aur-clk paused" data-wake="' + wake + '" data-e="' + ends + '">stopped</span>';
    return '<span class="aur-clk' + clkCls(ends - AU.now()) + '" data-ends="' + ends + '">' + left(ends - AU.now()) + '</span>';
  }
  // amber when a third of a new lot's clock is left (at most an hour), red for the last ninth (at most 5 minutes): with
  // fixed limits every clock of a 3-minute test was red from the start
  function clkCls(ms) { var o = AU.v && AU.v.settings ? AU.v.settings.openSecs * 1000 : 864e5; return ms < Math.min(300e3, o / 9) ? ' now' : ms < Math.min(3600e3, o / 3) ? ' soon' : ''; }
  // for a screen reader (U.say): what a look at the room tells everybody else. The bids on a player you're after, or on
  // everybody while at most three are up; and a minute and ten seconds before one of those clocks runs out, for a clock that
  // ran past the mark (not one that a bid has just set to ten seconds)
  function follows(v, l) { var me = v.me && v.me.t; return v.lots.length <= 3 || (me && (l.by === me || myTop(l, me) > 0 || (v.my && v.my.maxes[l.pid]) || wantTold()[l.pid])); }
  function sayBids(pv, v) {
    if (!U.qs('#aur-bar') || pv.status !== 'live') return;
    var me = v.me && v.me.t, was = {}, L = []; pv.lots.forEach(function (l) { was[l.id] = l; });
    v.lots.forEach(function (l) {
      var o = was[l.id]; if (o && me && o.by === me && l.by === me && l.bid > o.bid && (v.my.maxes[l.pid] || 0) >= l.bid) { L.push('Your max held ' + pn(l.pid) + ': ' + fm(l.bid) + ', you lead'); return; }
      if (!follows(v, l) || l.by === me || (o && (o.by === me || l.bid <= o.bid))) return;   // (outbid, and your own bids, are said by their messages)
      if (!o && wantTold()[l.pid]) return;
      L.push(pn(l.pid) + (o ? ': ' : ' is up: ') + fm(l.bid) + ', ' + tname(l.by));
    });
    if (v.lots.length <= 3) v.done.forEach(function (d) { if (d.by !== me && was[d.id] && !d.ret && !d.void && !(myTop(d, me) || (pv.my && pv.my.maxes[d.pid]) || wantTold()[d.pid])) L.push(pn(d.pid) + ' went to ' + tname(d.by) + ' for ' + fm(d.bid)); });
    // whose turn it is, when it goes on (your own is a message)
    var S = v.settings, at = function (w) { return w.settings.nomMode === 'turns' && w.status === 'live' && !w.last && w.turn ? w.order[w.turn.i] : ''; }, t = at(v);
    L = L.slice(0, 3); if (t && t !== at(pv) && t !== me) L.push((S.maxLots && v.lots.length >= S.maxLots ? 'Next to nominate: ' : 'On the clock to nominate: ') + tname(t));
    if (L.length) U.say(L.join('. '));
  }
  // for a screen reader: what the line at the top shows and no message says. (Not the line itself: it is drawn again with every bid, and a pause was heard twice)
  var STSAY = null;
  function saySt(now) {
    var v = AU.v, was = STSAY, me = (v && v.me) || {}; if (!U.qs('#aur-bar')) { STSAY = null; return; }
    var s = STSAY = { id: v ? v.id : '', out: AU.live === 'out', net: !!v && v.net > A.NET, disk: !!v && !!v.disk, night: !!v && v.status === 'live' && !v.paused && !!A.asleep(v.settings, now),
      stop: !!v && !!v.paused && !v.paused.away && !me.t && (!me.c || !!v.paused.auto), over: !!v && v.status === 'done' && !me.t && !me.c };   // (a team hears of a pause and the end in its messages, and the commissioner pressed it)
    if (!was) return;
    if (s.out && !was.out) U.say((AU.err || 'Your sign-in ended') + '. Sign in again');
    if (!s.id || s.id !== was.id) return;
    if (s.net && !was.net) U.say('There\'s a newer version of this page. Reload it to go on');
    if (s.disk !== was.disk) U.say(s.disk ? 'The auction server can\'t save right now: bids don\'t count until it can' : 'The auction server saves again: bids count');
    if (s.night !== was.night && !v.paused && v.status === 'live') U.say(s.night ? 'Overnight pause: clocks are stopped until ' + clockZ(A.wakeAt(v.settings, now)) + (v.settings.sleepBids ? '. Bids still count' : ', and bidding is closed until then') : 'The overnight pause is over: the clocks run again');
    if (s.stop && !was.stop) U.say('Auction paused' + (pauseWhy(v) ? ': ' + pauseWhy(v) : '')); else if (was.stop && !v.paused && v.status === 'live') U.say('The auction is running again');
    if (s.over && !was.over) U.say('The auction is over');
  }
  var CKSAY = 0;
  function sayClocks(now) {
    var v = AU.v, was = CKSAY; CKSAY = now;
    if (!v || !was || now - was > 5000 || v.status !== 'live' || v.paused || !U.qs('#aur-bar') || (A.asleep(v.settings, now) && !v.settings.sleepBids)) return;
    v.lots.forEach(function (l) {
      [60, 10].forEach(function (s) {
        var at = l.ends - s * 1000; if (!(was < at && now >= at) || s * 1000 > v.settings.openSecs * 500 || !follows(v, l)) return;
        U.say((s === 60 ? 'One minute' : 'Ten seconds') + ' left on ' + pn(l.pid) + ': ' + fm(l.bid) + ', ' + (v.me && l.by === v.me.t ? 'you lead' : tname(l.by) + ' leads'));
      });
    });
  }
  // a clock's words, only when they changed ("23h 12m" stands for a minute), and in the text that is there: a new one in its place counts as a change to the page
  function setTxt(el, t) { var n = el.firstChild; if (n && n.nodeType === 3 && !n.nextSibling) { if (n.data !== t) n.data = t; } else el.textContent = t; }
  setInterval(function () {
    var now = AU.now();
    sayClocks(now); saySt(now);
    U.qsa('.aur-clk[data-wake]').forEach(function (el) { if (now >= +el.getAttribute('data-wake')) { el.setAttribute('data-ends', el.getAttribute('data-e')); el.removeAttribute('data-wake'); el.classList.remove('paused'); } });
    U.qsa('.aur-clk[data-ends]').forEach(function (el) {
      var ms = +el.getAttribute('data-ends') - now;
      setTxt(el, left(ms));
      var k = clkCls(ms); el.classList.toggle('soon', k === ' soon'); el.classList.toggle('now', k === ' now');
    });
  }, 1000);
  // the pool by name, sorted once for each version of the pool rather than on every bid (the
  // practice room adds a player to the same pool object, so its version number counts too)
  var POOLS = { of: null, pv: null, list: [] };
  // what a search box in the pool finds: part of a name, an NHL team, or a position said any way people say it ("goalie" found
  // nobody, and "d" or "g" also every name with that letter in it)
  var POSW = { g: 'goalies goaltenders goaltending netminders', d: 'defensemen defenseman defence defencemen defenceman', f: 'forwards' };
  function matches(p, q) {
    var x = String(q || '').trim().toLowerCase(), pos = String(p.pos || '').toLowerCase(), nm = DP.jumpNorm(x); if (!x) return true;
    if (POSW[x]) return pos === x || (x === 'f' && !/^[gd]$/.test(pos));
    if ((nm && nameKey(p.n).indexOf(nm) >= 0) || (p.nhl || '').toLowerCase() === x || pos === x || A.sheetPos(p.pos).toLowerCase() === x) return true;
    if (nm.length > 2 && [p.htd, p.from].some(function (t) { return t && teamKey(t).indexOf(nm) >= 0; })) return true;   // the team that had him ("Worcester" found nobody)
    return x.length > 2 && POSW[pos] !== undefined && POSW[pos].split(' ').some(function (w) { return w.indexOf(x) === 0; });
  }
  var TEAMK = {};
  function teamKey(t) { var n = tname(t); return TEAMK[n] || (TEAMK[n] = DP.jumpNorm(n)); }
  function poolAll() {
    if (POOLS.of !== AU.pool || POOLS.pv !== AU.pv) POOLS = { of: AU.pool, pv: AU.pv, list: Object.keys(AU.pool).map(function (pid) { return AU.pool[pid]; }).sort(function (a, b) { return a.n.localeCompare(b.n); }) };
    return POOLS.list;
  }
  // a region that redraws on every change: what's typed in its boxes (data-keep) and the focus stay put. When nothing in
  // it changed (the running clocks aside: the 1-second ticker keeps those) it's left as it is and only the hints under
  // typed amounts are worked out again: repainting every region on every bid was most of a phone's work in a busy room
  // (the full-size soak). A region something else emptied or replaced is painted again
  // what's been scrolled inside a region (a wide table on a phone, the history beside the room) is put back after it's drawn
  // again: sideways where it was, down on the row that was at its top, whatever came in above it
  var SCR = [];
  document.addEventListener('scroll', function (e) { var n = e.target; if (n.nodeType === 1 && SCR.indexOf(n) < 0) { SCR = SCR.filter(function (x) { return x.isConnected; }); SCR.push(n); } }, { capture: true, passive: true });
  function scrolledIn(box) {
    var L = SCR.filter(function (n) { return n !== box && n.isConnected && box.contains(n) && (n.scrollLeft || n.scrollTop); }).map(function (n) {
      var sel = n.tagName + (n.classList[0] ? '.' + n.classList[0] : ''), y = n.scrollTop, row = y ? [].filter.call(n.children, function (c) { return c.offsetTop - n.children[0].offsetTop + c.offsetHeight > y; })[0] : null;
      return { sel: sel, i: U.qsa(sel, box).indexOf(n), x: n.scrollLeft, y: y, row: row && row.outerHTML, by: row ? y - (row.offsetTop - n.children[0].offsetTop) : 0 };
    });
    return function () {
      L.forEach(function (o) {
        var n = U.qsa(o.sel, box)[o.i], row = n && o.row && [].filter.call(n.children, function (c) { return c.outerHTML === o.row; })[0];
        if (n) { n.scrollLeft = o.x; n.scrollTop = row ? row.offsetTop - n.children[0].offsetTop + o.by : o.y; }
      });
    };
  }
  var CLK_TXT = /(<span class="aur-clk[^"]*"[^>]*>)[^<]*/g;
  // A press takes a tenth of a second or more, and a button that is drawn anew in it loses the click. So the region under the finger (or the
  // mouse) waits until the press is over; everything else goes on, and what came in meanwhile is drawn right after it
  var press = null, held = false;
  document.addEventListener('pointerdown', function (e) { var b = e.target.closest && e.target.closest('button, a, summary, label, [data-l], [data-tm]'); press = b ? { el: b, t: Date.now() } : null; }, true);
  document.addEventListener('click', function () { press = null; }, true);   // (what the click itself changes is drawn as ever)
  ['pointerup', 'pointercancel'].forEach(function (t) { document.addEventListener(t, function () { setTimeout(function () { press = null; if (held) { held = false; emit(); } }, 60); }, true); });   // (a finger's click comes a moment after it)
  // A list of choices (a select) that is open closes when it is drawn anew: Position over the players up, Market's "Sort by" and the team in How it went
  // did at every bid that came in. Its region waits as well, until something is picked or the list is shut again. Browsers that can't tell whether it is
  // open: for 15 seconds after the tap on it
  var tapped = 0, tells = false;
  document.addEventListener('pointerdown', function (e) { var s = e.target; if (s.tagName === 'SELECT') { tapped = Date.now(); setTimeout(function () { if (isOpen(s)) tells = true; }, 400); } }, true);
  ['change', 'focusout'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.target.tagName === 'SELECT') { tapped = 0; press = null; } }, true); });   // (Safari's own list of choices can keep the end of the press to itself)
  function isOpen(s) { try { return s.matches(':open'); } catch (e) { return false; } }
  function listOpen(box) {
    var s = document.activeElement; if (!s || s.tagName !== 'SELECT' || !box.contains(s) || !(isOpen(s) || !tells && Date.now() - tapped < 15000)) return false;
    held = true; return true;
  }
  AU.listOpen = listOpen;   // (auction-roster.js)
  setInterval(function () { if (held && !(press && Date.now() - press.t < 1500) && !listOpen(document.body)) { held = false; emit(); } }, 500);
  function paint(box, html, put1) {   // put1: puts it in, where that is less than the whole of it (paintRows)
    if (!box) return;
    var pk = html.indexOf('aur-clk') >= 0 ? html.replace(CLK_TXT, '$1') : html;
    if (box._pk === pk && box._pf === box.firstChild && box._pn === box.childNodes.length) return;
    if (press && Date.now() - press.t < 1500 && press.el.isConnected && box.contains(press.el)) { held = true; return false; }
    if (listOpen(box)) return false;
    var keep = {}, put = scrolledIn(box), a = document.activeElement, r = a && a !== document.body && box.contains(a) ? a.getBoundingClientRect() : null, off = r && (r.top < 0 || r.bottom > window.innerHeight), at = [];
    U.qsa('[data-keep]', box).forEach(function (i) { if (i.value && i.value !== i.defaultValue) keep[i.getAttribute('data-keep')] = i.value; });
    var folds = U.qsa('details', box).map(function (d, i) { return box._pd && d.open !== box._pd[i] ? d.open : null; });   // what the reader opened or closed
    DP.keepFocus(box, function () {
      if (put1) put1(); else box.innerHTML = html;
      var D = U.qsa('details', box); box._pd = D.map(function (d) { return d.open; }); if (D.length === folds.length) D.forEach(function (d, i) { if (folds[i] !== null) d.open = folds[i]; });
      U.qsa('[data-keep]', box).forEach(function (i) { var k = i.getAttribute('data-keep'); if (keep[k] != null) { if (i.value !== keep[k]) i.value = keep[k]; unsaved(i); } });
      put(); if (off) for (var p = box; p; p = p.parentElement) at.push([p, p.scrollTop]);
    });
    // (the button pressed last had been scrolled away from: keeping the focus on it doesn't bring the page back to it)
    at.forEach(function (x) { if (x[0].scrollTop !== x[1]) x[0].scrollTop = x[1]; });
    box._pk = pk; box._pf = box.firstChild; box._pn = box.childNodes.length;
    if (box.id === 'aur-bar') box.classList.toggle('aur-shut', !!U.qs('.aur-door', box));   // (what comes after it is hidden: app.css)
  }
  // a region that is one long list (the players up, the latest activity). A bid changes a row or two of it, and only those are
  // made again: laying out all twenty cards at every bid was most of a phone's work in a busy room, and a button that is
  // replaced under a thumb loses the tap. rows: [[key, html]], one element each; pre ends with the list's own tag (sel finds
  // it), post begins with its end
  function paintRows(box, sel, pre, rows, post) {
    if (!box) return;
    var bare = function (x) { return x.indexOf('aur-clk') >= 0 ? x.replace(CLK_TXT, '$1') : x; }, was = box._pr, all = function () { return pre + rows.map(function (x) { return x[1]; }).join('') + post; };
    var now = { pre: bare(pre), post: bare(post), rows: rows.map(function (x) { return [x[0], bare(x[1])]; }) }, L = was && was.list, seen = {};
    // (two rows with one key: drawn whole)
    now.one = !rows.some(function (x) { return seen[x[0]] || !(seen[x[0]] = 1); });
    var same = !!L && was.one && now.one && box.contains(L) && box._pf === box.firstChild && box._pn === box.childNodes.length && was.pre === now.pre && was.post === now.post && L.children.length === was.rows.length;
    if (paint(box, all(), same && function () {
      var old = {}, use = {}, t = document.createElement(L.tagName); was.rows.forEach(function (r, i) { old[r[0]] = { h: r[1], el: L.children[i] }; });
      var made = rows.filter(function (x, i) { var o = old[x[0]]; return !o || o.h !== now.rows[i][1]; });
      t.innerHTML = made.map(function (x) { return x[1]; }).join(''); if (t.children.length !== made.length) { box.innerHTML = all(); return; }
      made.map(function (x, i) { return [x[0], t.children[i]]; }).forEach(function (x) { use[x[0]] = x[1]; });
      rows.forEach(function (x) { var k = x[0], o = old[k]; if (!use[k]) use[k] = o.el; else if (o) L.replaceChild(use[k], o.el); delete old[k]; });
      Object.keys(old).forEach(function (k) { L.removeChild(old[k].el); });
      var at = L.firstElementChild;
      rows.forEach(function (x) {
        var e = use[x[0]];
        // (the one here belongs further down: it goes in again when its turn comes, and the rest needn't move)
        if (at && at !== e && at.nextElementSibling === e) { var down = at; at = e; L.removeChild(down); }
        if (at === e) at = e.nextElementSibling; else L.insertBefore(e, at);
      });
    }) === false) return;
    now.list = U.qs(sel, box); box._pr = now;
  }
  // what a bid would mean for your team, under the box as you type: years, what you'd pay, the cap space it leaves this
  // season and any later season it would put you over
  // what a typed amount buys, or that it can't be read (a slip like "5..5" says so instead of showing nothing). kind
  // 'max': it can be over what the team can bid now, and waits there
  function noRead(txt) { return '<span class="bad">' + ui.icon('alert') + ' Can\'t read "' + esc(String(txt).trim().slice(0, 20)) + '": type it in $M, like 5.5</span>'; }
  function typedHint(S, t, pid, txt, kind) { var x = String(txt || '').trim(), a = parseM(x); return !x ? '' : a >= 0 ? bidHint(S, t, pid, a, kind) : noRead(x); }
  // the most you can bid on him, and why it's that number
  function capText(S, t, pid) {
    var ci = A.capInfo(S, t, pid), L = A.openLot(S, pid), r = A.room(S, t, L && L.by === t ? L : null), set = S.settings, n = r ? r.spotsLeft - 1 : 0;
    if (!r) return '';
    if (r.spotsLeft < 1) return 'Your roster is full' + (r.leads ? ', counting the players you lead' : '') + ': you can\'t bid on him';
    var why = fm(Math.max(0, r.money)) + ' left' + (set.reserve && n > 0 ? ', and ' + fm(set.minBid) + ' of it is kept for ' + (n === 1 ? 'your other open spot' : 'each of your ' + n + ' other open spots') : '') + (set.reserve && r.low ? ', and ' + A.lowTxt(r.low, 'you', set.minBid) : '') + (A.htdTeam(S, pid) === t && set.htdPct ? '; you\'d pay ' + set.htdPct + '% less than you bid' : '');
    if (ci.cap < set.minBid) return 'You can\'t bid on him: ' + why;
    return 'The most you can bid on him is ' + fm(ci.cap) + ' (' + (ci.why === 'max' ? 'the top bid on one player' : ci.why === 'future' ? 'more would run into a later season\'s cap' : why) + ')';
  }
  function bidHint(S, t, pid, amt, kind) {
    if (!S || !t || !(amt > 0)) return '';
    var set = S.settings, term = A.term(S, amt), pay = A.payFor(S, t, pid, amt), ci = A.capInfo(S, t, pid), L = A.openLot(S, pid);
    var bad = '<br><span class="bad">' + ui.icon('alert') + ' ', wrn = '<br><span class="warn">' + ui.icon('alert') + ' ';
    var r = A.room(S, t, L && L.by === t ? L : null), h = 'At ' + fm(amt) + ': ' + years(term) + ' through ' + esc(A.thru(S, term)) + (pay !== amt ? ', you pay ' + fm(pay) + ' (hometown discount)' : '');
    if (L && L.by !== t && amt < A.nextBid(S, L)) return h + bad + 'The next bid is at least ' + fm(A.nextBid(S, L)) + '</span>';
    if (!L && amt < set.minBid) return h + bad + 'The minimum bid is ' + fm(set.minBid) + '</span>';
    if (amt % (set.unit || 1)) return h + bad + 'Bids go in whole steps of ' + fm(set.unit) + ' (e.g. ' + fm(amt - amt % set.unit) + ' or ' + fm(amt - amt % set.unit + set.unit) + ')</span>';
    if (amt > ci.cap) return kind === 'max' && ci.cap >= set.minBid && !(set.maxBid && amt > set.maxBid) ? h + wrn + esc(capText(S, t, pid)) + '. A max over that stops there until you have more room.</span>' : h + bad + esc(capText(S, t, pid)) + '.</span>';
    h += '<br>' + (A.capsOn(S) ? esc(set.firstSeason) + ' cap space left after it: ' : 'Money left after it: ') + '<b>' + fm(r.money - pay) + '</b>' + (set.reserve && r.spotsLeft > 1 ? ' <span class="faint">(' + (r.spotsLeft - 1) + ' more spot' + (r.spotsLeft === 2 ? '' : 's') + ' to fill at ' + fm(set.minBid) + '+)</span>' : '');
    A.futureShort(S, t, pid, amt).forEach(function (x) { h += (set.futureCap === 'block' ? bad : wrn) + esc(x.season) + ': ' + fm(x.over) + ' over the cap with this deal (' + fm(Math.max(0, x.room)) + ' of room)</span>'; });
    if (AU.planHint) h += AU.planHint(pid, amt);
    return h;
  }
  // the players up, in the order every page shows them: ending soonest first. With live clocks (a bid leaves a minute or
  // less) every bid would shuffle them under the thumbs, and half an eager manager's taps were held back for it (dress
  // rehearsal, Dec 23, 2026): there each stays where he went up, and a new one goes to the end
  AU.still = function (v) { var s = v.settings; return s.openSecs <= 1800 && s.extSecs <= 60; };
  AU.order = function (v) { return AU.still(v) ? v.lots.slice() : v.lots.slice().sort(function (a, b) { return a.ends - b.ends || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }); };
  // a long list of players up (over six): one position only, and another order (AU.order's, the highest bid first, or forwards,
  // defensemen, goalies). Kept on this device; with six or fewer everybody shows, in the usual order
  var UPF = 'aur_upf', upf = U.store.get(UPF, null) || {}, POSN = { F: 'forwards', D: 'defensemen', G: 'goalies' };   // {p: 'D', o: 'bid' | 'pos'}
  function upSet(k, x) { upf[k] = x; U.store.set(UPF, upf); AU.lotSig = null; }
  var upq = null;   // what a phone's room looks for among the players up (null: the box is shut)
  function upPos(L) { return A.sheetPos((AU.pool[L.pid] || {}).pos); }
  function upSort(lots, o) { var k = { F: 1, D: 2, G: 3 }, at = lots.slice(); return !o ? lots : lots.sort(function (a, b) { return (o === 'bid' ? b.bid - a.bid : (k[upPos(a)] || 4) - (k[upPos(b)] || 4)) || at.indexOf(a) - at.indexOf(b); }); }
  // (what else leaves players out besides the filter: the position, on a phone and on a wide screen, and the name typed in either one's search)
  AU.findOff = function () { var q = U.qs('#adr-q'); if (q) q.value = ''; upq = null; AU.deskPos = ''; upSet('p', ''); };
  AU.reveal = function () { AU.filter = 'all'; AU.hidOpen = true; AU.findOff(); AU.redraw(); };   // (a line elsewhere goes to one player's card: nothing leaves him out)
  function lotOf(id, pid) { return AU.v ? AU.v.lots.filter(function (l) { return l.id === id && (!pid || l.pid === pid); })[0] : null; }   // pid: only if it's still him (after a restore the numbers begin again)
  // phones and small tablets: the room shows one part at a time (the bar at the bottom), and a card has one row of buttons
  var MQ = window.matchMedia ? window.matchMedia('(max-width: 860px)') : { matches: false };
  function narrow() { return MQ.matches; }
  // keep a page drawn while the auction changes; stops when the page is left
  // a page that follows the auction: redrawn after each change, but no more often than this device keeps up with. A change
  // after a quiet spell, or on a device that draws the page within a frame (16 ms), draws at once; otherwise changes that
  // come close together (a burst of bids on a live night) wait and get one redraw, at least 0.1 s and twice the last
  // draw's time after the one before, so a slow phone spends at most about half its time on the room (the full-size soak,
  // tools/test/auction_soak.js: a phone at a quarter of a laptop's speed redrew on every bid and stalled for up to 2 s)
  function soon(fn) { if (document.visibilityState === 'hidden') fn(); else requestAnimationFrame(fn); }   // in the next frame (a page out of sight has none)
  function live(el, draw) {
    var t = null, last = 0, cost = 0;
    function run() {
      t = null; if (!document.body.contains(el)) return; var t0 = Date.now(); draw(); last = Date.now(); cost = last - t0;
      // (and what the browser then does to lay it out and show it)
      soon(function () { var f0 = Date.now(); setTimeout(function () { last = Date.now(); cost += last - f0; }, 0); });
    }
    AU.on(function () {
      if (!document.body.contains(el)) { clearTimeout(t); return false; }
      if (t) return;
      var wait = cost < 16 ? 0 : last + Math.max(100, 2 * cost) - Date.now();
      if (wait <= 0) run(); else t = setTimeout(run, wait);
    });
  }
  // a long page read further down stays where it is while fn draws it: lines that come in above (the newest first, another player up) pushed
  // it on at every bid. By the first heading or line in sight (sel), so what comes in under a heading that is in sight still shows there. Beside each
  // other, the column the mouse is over
  var mouseX = -1; document.addEventListener('pointermove', function (e) { mouseX = e.clientX; }, { passive: true });
  function inPlace(el, sel, fn) {
    var key = function (x) { var b = x.tagName === 'LI' && x.closest('.aur-adm') && U.qs('b', x); return x.tagName + (b || x).textContent.replace(x.tagName === 'LI' ? '' : /[\d.,$%]+/g, ''); };
    var L = window.scrollY > 40 ? U.qsa(sel, el).filter(function (x) { var t = x.getBoundingClientRect(); return t.height && t.top >= 0 && t.top < window.innerHeight; }) : [];
    var a = L.filter(function (x) { var t = x.getBoundingClientRect(); return t.left <= mouseX && t.right >= mouseX; })[0] || L[0], k = a && key(a), y = a && a.getBoundingClientRect().top;
    fn(); if (!a) return;
    var b = a.isConnected ? a : U.qsa(sel, el).filter(function (x) { return key(x) === k; })[0], d = b ? b.getBoundingClientRect().top - y : 0; if (Math.abs(d) > 1) window.scrollBy(0, d);
  }
  // ok: the message when it goes through, or a function that writes it from the room as it is right after
  // (asks: whoever sends it asks "Do it anyway?" when the rules want that, so the same words don't come up behind the question as well)
  function act(a, ok, btn, asks) {
    // (a button that can't be pressed loses the keyboard: with the answer it gets it back, or the one that stands in its place now, or the first of its card)
    var mark = btn && btn === document.activeElement ? DP.focusMark(document.body) : null, card = mark && !mark.bid && btn.closest('[id]');   // (after a bid never the first button around it: that one can be another player's)
    // (a dialog that closes hands the keyboard back itself: looking for another "Save" on the page went to the first team's, and the page slid away from the sale just corrected)
    var dlg = btn && btn.closest('#modal-bg');
    var back = function () {
      if (!mark || (document.activeElement && document.activeElement !== document.body) || U.qs('dialog.ask')) return;
      if (btn.isConnected && !btn.disabled && btn.getClientRects().length) btn.focus({ preventScroll: true }); else if (!dlg) DP.focusBack(mark, document.body);
      var c = card && document.getElementById(card.id), x = c && document.activeElement === document.body && !U.qs('#modal-bg.open') && U.qsa('button:not([disabled]), a[href]', c).filter(function (z) { return z.getClientRects().length; })[0]; if (x) x.focus({ preventScroll: true });
    };
    if (btn) btn.disabled = true;
    // a commissioner's own moves aren't told to them as news (act1), but what one does to the team they also have is: a bid entered for another team, a bid taken back
    var me = /^cm\./.test(a.type) && AU.v && AU.me().t, led = me ? AU.v.lots.filter(function (l) { return l.by === me; }) : [];
    return AU.act(a).then(function (r) {
      if (btn && document.body.contains(btn)) btn.disabled = false;
      if (mark) { setTimeout(back, 0); setTimeout(back, 350); }   // (the page may draw itself again in between)
      var late = !r.ok && AU.me().t ? lateTxt(a, r.err) : '';
      if (r.ok) { var m = typeof ok === 'function' ? ok() : ok, off = led.filter(function (l) { var x = lotOf(l.id); return x && x.by !== me; }).map(function (l) { return pn(l.pid); });
        if (off.length) m = (m ? m + '. ' : '') + 'Your own team doesn\'t lead on ' + off.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' any more';
        if (m) U.toast(m, /^Outbid|still leads|can't bid yet|any more$/.test(m) ? 7000 : 2600); } else if (!asks || a.force || !/anyway/.test(r.err || '')) U.toast(late || (AU.me().t && /^(bid|max|nominate)$/.test(a.type) ? toYou(r.err || '') || 'That didn\'t go through' : myTime(r.err) || 'That didn\'t go through'), late ? 9000 : 6000);
      return r;
    });
  }
  // closes the dialog a move was made in (btn: its button) once the answer is there, not one opened since: on a slow connection
  // the answer to a max closed the next player's form, with what was typed in it
  function shut(btn) { if (document.body.contains(btn)) ui.closeModal(); }
  // a dialog follows the auction while it's open
  function follow(form, fn) { AU.on(function () { if (!document.body.contains(form) || !U.qs('#modal-bg').classList.contains('open')) return false; if (AU.v) fn(); }); }
  // a bid that lost the race with the clock: his card is gone by the time the answer comes, so it says who it was about, why
  // it doesn't count and who has him ("The bidding on him has closed", over other players' cards, told nobody that)
  function lateTxt(a, err) {
    if (!/^(bid|max)$/.test(a.type) || !/^(The bidding on him has closed|Time is up on this player)$/.test(err || '')) return '';
    var S = AU.state(), pid = a.pid, d = S && pid && A.sale(S, pid); if (!pid || (!d && !/^Time/.test(err))) return '';
    return 'Too late: your ' + (a.type === 'bid' ? fm(a.amt) + ' bid' : 'max') + ' on ' + pn(pid) + ' got there after his clock ran out, so it doesn\'t count' + (d && d.by && d.by !== AU.me().t ? '. ' + tname(d.by) + ' has him for ' + fm(d.bid) : '');
  }
  // the rules say "this team" (the commissioner bids for teams too); to the team itself that's "you"
  function toYou(t) { return myTime(t).replace('Time is up on this player', 'Too late: his time ran out before your bid got there').replace('the most this team can bid', 'the most you can bid').replace('what this team can bid', 'what you can bid').replace('counting the players it leads', 'counting the players you lead').replace('(it has ', '(you have ').replace(' left and keeps ', ' left and keep ').replace(/\bits (\d+ other|other open spot)/g, 'your $1')
    .replace('in case it\'s outbid on a hometown player it leads', 'in case you\'re outbid on a hometown player you lead').replace(/\(it is (\S+) over its cap already/, '(you\'re $1 over your cap already'); }
  // why a team can't put up or bid on anyone going in: no open spot, or over the cap ('' if it can)
  function stuck(x) {
    var set = AU.v.settings, o = [];
    if (x.spotsLeft < 0) o.push(plural(-x.spotsLeft, 'player') + ' over the roster limit'); else if (fullIn(x)) o.push('at the roster limit, with no open spot');
    if (x.money < 0) o.push(fm(-x.money) + ' over ' + (A.capsOn(AU.state()) ? 'the ' + set.firstSeason + ' cap' : 'its budget'));
    return o.length ? o.join(' and ') : x.spotsLeft > 0 && x.money < set.minBid ? 'only ' + fm(x.money) + ' of ' + (A.capsOn(AU.state()) ? 'cap space' : 'budget') + ', under the ' + fm(set.minBid) + ' minimum bid' : '';
  }
  // no spot even before it has won or leads anybody: its contracts for the season fill the roster (not a team that bought itself full)
  function fullIn(x) { return x.spots < 1 && x.spotsLeft < 1; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  // a big amount far over what he stands at (a typo like 55 for 5.5) asks first; the years are in the question. '' when it's fine
  function farOver(pid, amt, by) {   // (by: a team somebody else bids for. What stands in one's own plan isn't asked about there)
    var S = AU.state(), L = S && A.openLot(S, pid), base = L ? L.bid : S ? S.settings.minBid : 0, me = AU.me().t;
    if (!S || amt < Math.max(1000, 3 * base)) return '';
    return 'That is ' + (L ? (amt / base).toFixed(1) + '× the current bid (' + fm(base) + ')' : me ? Math.round(100 * A.payFor(S, me, pid, amt) / Math.max(1, A.team(S, me).budget - A.room(S, me).paid)) + '% of the money you have' : 'a lot') + ', a ' + A.term(S, amt) + '-year deal through ' + A.thru(S, A.term(S, amt)) + '.' + (AU.planToo && !by ? AU.planToo(pid, amt) : '');
  }
  // asks (the site's own question, ui.ask), and goes on with what was typed, or true, when the answer is yes
  function sure(msg, ok, go, o) { return ui.ask(msg, ok, o).then(function (x) { if (x !== null) go(x); }); }
  var WHY = { input: '', label: 'Reason, for the history (you can leave it empty)', opt: true };
  function upNow(pid, amt, go, ok) { var m = AU.v.my && AU.v.my.maxes[pid]; return sure('Put ' + pn(pid) + ' up now? You can nominate, so he goes up straight away at ' + fm(amt) + (m > amt ? ', and the room bids for you up to your max of ' + fm(m) : '') + '.', ok || 'Put him up', go); }
  // "Always ask before a bid": a switch of this device's, off until it's on (pages-auctionnight.js, in the Alerts window). A max doesn't ask
  function askTxt(pid, amt) { var S = AU.state(), t = S && A.term(S, amt); return S && U.store.get('aur_ask', false) ? 'At that price it\'s ' + plural(t, 'year') + ', through ' + A.thru(S, t) + '.' : ''; }
  function sureBid(pid, amt, what, go, by) { var w = farOver(pid, amt, by) || (what === 'Bid' ? askTxt(pid, amt) : ''); if (!w) return go(); sure((what || 'Bid') + ' ' + fm(amt) + ' on ' + pn(pid) + (by ? ' for ' + tname(by) : '') + '?\n\n' + w, 'Yes, ' + fm(amt), go, { careful: true }); }
  // more than you can bid: said straight away (it asked "4.5× the current bid, sure?" first, then said no)
  function tooMuch(pid, amt) { var S = AU.state(), me = AU.me().t; if (!S || !me || amt <= A.capFor(S, me, pid)) return false; U.toast(capText(S, me, pid), 7000); return true; }
  // a bid well past the one that takes the lead (8 typed at $1.0M): it puts the price there at once, where a max would
  // only go as high as it takes. Asked with both on offer (usability test, Dec 22, 2026)
  function isJump(S, L, me, amt) { var nx = A.nextBid(S, L); return L.by !== me && amt >= 2 * nx && amt >= nx + 200 && amt <= A.capFor(S, me, L.pid); }
  function jumpModal(S, L, amt) {
    var nx = A.nextBid(S, L), p = AU.pool[L.pid] || {}, t = A.term(S, amt), plan = AU.planToo ? AU.planToo(L.pid, amt) : '';
    ui.modal('<h2>' + fm(amt) + ' on ' + esc(p.n || 'him') + '?</h2><p>' + fm(nx) + ' takes the lead now.' + (plan ? '<span class="warn">' + esc(plan) + '</span>' : '') + '</p>' +
      '<ul class="aur-rules"><li><b>A max of ' + fm(amt) + '</b> bids for you one step at a time, only as high as it takes to lead. Only you see it.</li><li><b>A bid of ' + fm(amt) + '</b> makes that the price right away, even if nobody else wants him: ' + (t === 8 || t === 11 ? 'an ' : 'a ') + t + '-year deal through ' + esc(A.thru(S, t)) + '.</li></ul>' +
      '<p class="controls"><button type="button" class="btn primary" id="aur-jm">Set a max of ' + fm(amt) + '</button><button type="button" class="btn" id="aur-jb">Bid ' + fm(amt) + ' now</button><button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p>');
    var go = function (a, ok, b) { act(a, afterBid(L.id, ok), b).then(function (r) { if (r.ok) shut(b); }); };
    U.qs('#aur-jm').addEventListener('click', function () { go({ type: 'max', pid: L.pid, amt: amt }, 'Max bid set: ' + fm(amt), this); });
    U.qs('#aur-jb').addEventListener('click', function () { go({ type: 'bid', lot: L.id, pid: L.pid, amt: amt }, 'Bid in: ' + fm(amt), this); });
  }
  // right after a bid or a max on an open lot: lead, or say who's still ahead (their max was as high, or set first)
  // (by: the team the commissioner bid for)
  function afterBid(lot, what, by) {
    return function () {
      var me = by || AU.me().t, L = AU.v && AU.v.lots.filter(function (l) { return l.id === lot; })[0];
      if (!L || by) { if (!L || L.by === me) return what + (L && /^Max/.test(what) ? '. It leads at ' + fm(L.bid) : ''); } else if (L.by === me) return what + (/^Max/.test(what) ? '. You lead at ' + fm(L.bid) : '. You lead');
      var S = AU.state(), ci = S ? A.capInfo(S, me, L.pid) : { cap: 1e9 };
      if (/^Max/.test(what) && ci.cap < A.nextBid(S, L)) return what + '. It can\'t bid yet' + (by ? ': ' + tname(by) + ' has no room for it now. It bids once there is, while he\'s up' : '. ' + capText(S, me, L.pid) + '. It bids for you once you have room, while he\'s up');
      return (by || /^Max/.test(what) ? what + ', but ' : 'Outbid at once: ') + tname(L.by) + ' still leads at ' + fm(L.bid) + '. Their private max is higher, or as high and set first';
    };
  }
  // a tap is for what was on the screen as the finger set off: how long one on this card is still held back, in ms
  function heldFor(lid) { return (AU.lotHold[lid] || 1500) - Math.abs(Date.now() - (AU.lotMoved[lid] || 0)); }
  // a bid in one tap: the next step on a card, and the big buttons' larger ones. Held back when the card has only just
  // changed, then the same limits and questions as a typed bid. held: from a window of his own, how long that one still holds it back
  var tapped = {};
  function quickBid(lid, amt, btn, held) {
    var S = AU.state(), L = lotOf(lid), me = AU.me().t; if (!S || !L || !me) return;
    // two quick taps are one bid on one player: the second one, on somebody else, is asked for again
    var t0 = Date.now(), twice = tapped.lot && tapped.lot !== lid && t0 - tapped.at < 600; tapped = { lot: lid, at: t0 };
    if (twice) { setTimeout(function () { U.toast('Two taps very close together, on two players. Tap again to bid on ' + pn(L.pid), 4000); }, 500); return; }   // (after the answer to the first one)
    if ((held === undefined ? heldFor(lid) : held) > 0) { U.toast((held !== undefined || AU.lotHold[lid] === 1000 ? 'The bid on ' + pn(L.pid) + ' just changed: ' + fm(L.bid) + ', ' + (L.by === me ? 'you lead' : tname(L.by) + ' leads') + '. Tap' : 'The card just changed (another player moved there). Check who it is, and tap') + ' again if you still want to', 4000); return; }
    if (tooMuch(L.pid, amt)) return;
    if (isJump(S, L, me, amt)) { jumpModal(S, L, amt); return; }
    sureBid(L.pid, amt, 'Bid', function () { act({ type: 'bid', lot: lid, pid: L.pid, amt: amt }, afterBid(lid, 'Bid in: ' + fm(amt)), btn); });
  }
  function clearKeep(el, k, sent) {   // sent: only if that's still what it says (the next message may be half typed)
    U.qsa('[data-keep="' + k + '"]', el).forEach(function (i) {
      if (sent !== undefined && i.value !== sent) return;
      i.value = ''; i.defaultValue = '';
    });
  }
  // (in the boxes a phone types in, the buttons stand right under the fields, clear of the keyboard and still while what an amount means is written under them)
  // a phone's bid box, opened from a card: any amount, as a private max or as a bid right now, with what it would mean for
  // the team as it's typed, the price and the clock running above it. A wild amount is asked about in place, once
  // On a wide screen it is a card's larger view, for somebody without a team too: his line last season, what the deal would be, every bid, and
  // the commissioner's buttons for him
  function maxStop(mx, cap, next) { return mx <= cap ? '' : cap >= next ? 'bids up to your limit, ' + fm(cap) + ' now' : cap >= AU.v.settings.minBid ? 'it can\'t go higher: your limit is ' + fm(cap) + ' now' : 'it can\'t go higher now'; }   // a max over what the team can bid: where it stops
  function bidModal(lid) {
    var me = AU.me().t; if (!lotOf(lid) || (!me && narrow())) return;
    AU.tapped = lid; if (U.qs('.nr.iffy')) AU.redraw();   // ("What if I win him" follows the player somebody opens: auction-roster.js)
    ui.modal(bidHtml(lid)); var drawM = bidWire(U.qs('#modal-body .aur-bidm'), lid), form = U.qs('#modal-body #aur-bmf');
    if (me) U.qs('#aur-bma', form).focus();
    follow(form, drawM);
  }
  // the same form as a part of the room that stays open (pages-auctionmine.js): fills box, gives back what draws it again
  AU.bidBox = function (box, lid) { box.innerHTML = bidHtml(lid); return bidWire(box.firstChild, lid, true); };
  function bidHtml(lid) {
    var pid = lotOf(lid).pid, me = AU.me().t, big = !narrow();
    return '<div class="aur-bidm" data-l="' + esc(lid) + '"><h2>' + esc(pn(pid)) + '</h2>' + (big ? '<p class="small muted aur-bmp">' + (me ? '<span id="aur-bms"></span>' : '') + pline(pid) + '<br>' + esc(AU.lineSeason()) + ': ' + esc(AU.lineTxt(pid)) + (DP.E.byId[pid] ? ' · ' + plink(DP.E.byId[pid], 'Player card') : '') + '</p>' : '') + '<div id="aur-bmt"></div><form id="aur-bmf" class="aur-form"' + (me ? '' : ' hidden') + '><label>Your amount, in $M <input type="text" inputmode="decimal" id="aur-bma" autocomplete="off"></label>' +
      '<div class="aur-bmb"><button class="btn primary" id="aur-bmx"></button><button type="button" class="btn" id="aur-bmn"></button></div><div class="small aur-hint" id="aur-bmh" aria-live="polite"></div><p class="small muted aur-bmw">A <b>max</b> bids for you, one step at a time, only as high as it takes to lead. Only you see it.</p><button type="button" class="btn ghost" id="aur-bmo" hidden></button></form>' + (big ? '<div id="aur-bmi" class="small"></div>' : me ? '<p id="aur-bml"></p>' : '') + '</div>';
  }
  function bidWire(root, lid, stays) {
    var pid = lotOf(lid).pid, p = AU.pool[pid] || {}, me = AU.me().t, big = !narrow(), asked = '';
    if (big && AU.isCm()) adminEvents(root);
    var q = function (x) { return U.qs('#aur-bm' + x, root); }, form = q('f'), inp = q('a'), done = function () { if (stays) { inp.value = ''; drawM(); } else shut(form); };
    var drawM = function () {
      var v = AU.v, S = AU.state(), L = lotOf(lid, pid); if (!v || !S) return;
      if (!L) { var d = A.sale(S, pid); paint(q('t'), '<p>' + (d ? d.by === me ? '<b class="good">You won him</b> for ' + fm(d.bid) + '.' : 'Sold to ' + chip(d.by) + ' for ' + fm(d.bid) + '.' : 'He isn\'t up for bids any more.') + '</p>'); form.hidden = true; if (big) paint(q('i'), stays ? '' : bidsHtml(lid)); if (me) paint(q(big ? 's' : 'l'), ''); return; }   // (the bell too: "Tell me" about somebody who is sold)
      if (big) paint(q('i'), dealHtml(S, v, L) + (stays ? '' : bidsHtml(lid))); if (me) { if (big) paint(q('s'), star(pid, p.n) + DP.bigOne.bell(pid, p.n, { small: true })); else paint(q('l'), DP.bigOne.bell(pid, p.n, { cls: 'sm' })); }
      if (!me) { paint(q('t'), '<p><b class="aur-bid">' + fm(L.bid) + '</b> ' + chip(L.by) + ' <span class="aur-bmc">' + clk(L.ends, v.paused, A.asleep(v.settings, AU.now()) && A.wakeAt(v.settings, AU.now())) + '</span></p>'); return; }
      var lead = L.by === me, nx = A.nextBid(S, L), mx = myMax(v, L, me), no = shutTxt(v, AU.now()), amt = parseM(inp.value), typed = !!inp.value.trim(), ok = amt > 0 && !(amt % (v.settings.unit || 1)) && !no;
      paint(q('t'), '<p><b class="aur-bid">' + fm(L.bid) + '</b> ' + (lead ? '<b class="good">✓ You lead</b>' : chip(L.by)) + ' <span class="aur-bmc">' + clk(L.ends, v.paused, A.asleep(v.settings, AU.now()) && A.wakeAt(v.settings, AU.now())) + '</span></p>' + (AU.planLine ? AU.planLine(S, L) : ''));
      var mine = (mx ? '<b class="' + (lead || mx > L.bid ? A.maxHeld(S, me, L, mx) ? 'warn' : 'good' : 'bad') + '">Your max ' + (lead || mx > L.bid ? 'is ' + fm(mx) + (A.maxHeld(S, me, L, mx) ? ', waiting' : lead && maxStop(mx, A.capFor(S, me, pid), nx) ? ' (' + maxStop(mx, A.capFor(S, me, pid), nx) + ')' : '') : 'of ' + fm(mx) + ' was topped') + '.</b> ' + (cmMax(v, pid) ? 'The commissioner set it for your team. ' : '') : '');
      var say = no ? '<span class="warn">' + esc(no) + '</span> ' + mine : asked && asked.amt === amt ? '<span class="warn">' + ui.icon('alert') + ' ' + esc(asked.say) + ' Tap again if you mean it' + (asked.kind === 'bid' ? ': only the commissioner can take a bid back' : '') + '.</span>' : typed ? typedHint(S, me, pid, inp.value, lead || amt >= nx ? 'max' : '') : mine + (lead ? '' : 'The next bid is ' + fm(nx) + '. ') + esc(capText(S, me, pid)) + '.';
      if (q('h')._s !== say) { q('h')._s = say; q('h').innerHTML = say; }
      q('x').textContent = (mx ? 'Change my max' : 'Set my max') + (ok ? ' to ' + fm(amt) : ''); q('x').disabled = !ok || amt < (lead ? L.bid : nx) || !!(v.settings.maxBid && amt > v.settings.maxBid) || A.capFor(S, me, pid) < v.settings.minBid;
      q('n').hidden = lead; q('n').textContent = 'Bid ' + (ok ? fm(amt) + ' ' : 'it ') + 'now'; q('n').disabled = !ok || amt < nx || amt > A.capFor(S, me, pid);
      q('o').hidden = !mx; q('o').textContent = 'Take my max of ' + fm(mx || 0) + ' off';
    };
    var send = function (kind, btn) {
      var amt = parseM(inp.value), S = AU.state(), L = lotOf(lid, pid); if (!L || !S) return;
      var w = kind === 'bid' && isJump(S, L, me, amt) ? fm(A.nextBid(S, L)) + ' takes the lead now. A bid of ' + fm(amt) + ' makes that his price right away, a ' + A.term(S, amt) + '-year deal, even if nobody else wants him.' + (AU.planToo ? AU.planToo(pid, amt) : '') : farOver(pid, amt) || (kind === 'bid' ? askTxt(pid, amt) : '');
      if (w && !(asked && asked.amt === amt && asked.kind === kind)) { asked = { amt: amt, kind: kind, say: w, at: Date.now() }; drawM(); return; }
      if (w && Date.now() - asked.at < 500) return;   // (the second tap of a double tap, or Enter held down, isn't "I mean it": ui.ask does the same)
      act(kind === 'bid' ? { type: 'bid', lot: lid, pid: pid, amt: amt } : { type: 'max', pid: pid, amt: amt }, afterBid(lid, (kind === 'bid' ? 'Bid in: ' : 'Max bid set: ') + fm(amt)), btn).then(function (r) { if (r.ok) done(); else if (document.body.contains(form)) drawM(); });
    };
    inp.addEventListener('input', function () { asked = ''; drawM(); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.repeat) e.preventDefault(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); if (!q('x').disabled) send('max', q('x')); });
    q('n').addEventListener('click', function () { send('bid', this); });
    q('o').addEventListener('click', function () { act({ type: 'max', pid: pid, amt: 0 }, 'Max bid cleared' + (lotOf(lid) && lotOf(lid).by === me ? ': you still lead at ' + fm(lotOf(lid).bid) : ''), this).then(function (r) { if (r.ok) done(); }); });
    // (the star is the room's own button: this window is outside of it)
    if (big && !stays) root.addEventListener('click', function (e) { var w = e.target.closest('[data-want]'); if (w) AU.wantToggle(w.dataset.want); });
    drawM(); return drawM;
  }
  // what the price stands for: the years, what the leader pays, when it closes, whose hometown discount; and for the commissioner the four
  // things done most to a player who is up
  function dealHtml(S, v, L) {
    var t = A.term(S, L.bid), pay = A.payFor(S, L.by, L.pid, L.bid), id = esc(L.id), ap = '" data-ap="' + esc(L.pid) + '"';
    return '<p>At ' + fm(L.bid) + ': <b>' + years(t) + '</b>, through ' + esc(A.thru(S, t)) + (pay !== L.bid ? ', and ' + esc(tname(L.by)) + ' pays ' + fm(pay) : '') + '. ' + (v.paused ? '' : 'Closes ' + ampm(clockZ(L.ends)) + '. ') + htdTag(AU.pool[L.pid] || {}, AU.me().t) + '</p>' +
      (AU.isCm() ? '<p class="controls aur-noprint"><button type="button" class="btn sm" data-undo="' + id + ap + (L.undo ? '' : ' disabled') + '>Undo last bid</button><button type="button" class="btn sm" data-bidfor="' + id + '"' + (v.paused ? ' disabled' : '') + '>Bid for a team</button><button type="button" class="btn sm" data-clockl="' + id + ap + '>Clock</button><button type="button" class="btn sm ghost" data-void="' + id + ap + '>Take down</button></p>' : '');
  }
  function bidsHtml(lid) {
    var L = AU.log.filter(function (e) { return e.l === lid && e.a != null && /^(open|bid|auto|cm|sold|reopen)$/.test(e.k); }).reverse(); if (!L.length) return '';
    return '<h3>Every bid <span class="faint small">times in ' + esc(zone(L[0].at)) + '</span></h3><ol class="aur-bmhl" tabindex="0" aria-label="Every bid on him, newest first">' + L.map(function (e) { return '<li' + (e.u ? ' class="aur-undone"' : '') + '><b class="num">' + fm(e.a) + '</b> ' + chip(e.t) + ' <span class="faint">' + esc(kindOf(e)) + (e.u ? ' (undone)' : '') + ', ' + ampm(clock(e.at)) + '</span></li>'; }).join('') + '</ol>';
  }
  // a bid is kept as a max at that amount (it never bids by itself); "your max" is only a max set above your own bids
  // a bid that stands: one the commissioner undid isn't "my bid", and nobody outbid it
  function isBid(e) { return !e.u && /^(open|bid|auto|cm)$/.test(e.k); }
  // a team's own bids, player up by player up: { top: its highest, at: when the last one was (a max's too), lost: when that was
  // passed, n: how many }. The whole history is gone through once for each new line of it, not a few times for every card
  var BIDS = { log: null, n: 0, s: 0, of: {} };
  function bidsOf(me) {
    if (BIDS.log !== AU.log || BIDS.n !== AU.log.length || BIDS.s !== AU.seq) BIDS = { log: AU.log, n: AU.log.length, s: AU.seq, of: {} };
    if (!BIDS.of[me]) {
      var m = BIDS.of[me] = {};
      AU.log.forEach(function (e) {
        if (!e.l || !isBid(e)) return; var o = m[e.l]; if (!o) { if (e.t !== me) return; o = m[e.l] = { top: 0, at: 0, lost: 0, n: 0 }; }
        if (e.t !== me) { if (!o.lost) o.lost = e.at; return; }
        o.at = e.at; o.lost = 0; o.n++; if (e.k !== 'auto') o.top = Math.max(o.top, e.a);
      });
    }
    return BIDS.of[me];
  }
  function myTop(L, me) { return (bidsOf(me)[L.id] || { top: 0 }).top; }
  function myMax(v, L, me) { var m = (v.my && v.my.maxes[L.pid]) || 0; return m > myTop(L, me) ? m : 0; }
  // why no bid counts right now ('' when they do)
  function shutTxt(v, now) { return v.paused ? v.paused.away ? 'Paused while you were away: press Go on' : 'Paused: nobody can bid until the commissioner resumes' : v.status === 'live' && A.asleep(v.settings, now) && !v.settings.sleepBids ? 'Overnight: bidding opens again at ' + clockZ(A.wakeAt(v.settings, now)) : ''; }
  // the quick guide (tools/guide/build_auction_guide.py): three pages for the managers, one for auction day
  var GUIDE = 'assets/Auction-Quick-Guide.pdf';
  function guideLink(words) { return '<a href="' + GUIDE + '" target="_blank" rel="noopener">' + words + '</a>'; }
  function ensureStarted() { if (AU.conn && !AU.started) { AU.started = true; AU.start(); } }

  // signed out: what this is, the way in, and when the next auction opens, if the server this device knows says so. The
  // page's own controls stay hidden behind it (app.css: #aur-bar.aur-shut), they'd do nothing
  var door = { url: '', at: 0, j: null };
  // what each page holds, and from when: a link to the Market said the same as a link to the Board
  var DOOR = {
    room: ['Bid on free agents against the rest of the league', 'Live, from any phone or computer. Everyone sees every bid the moment it\'s made.'],
    calls: ['Keep your player or let him go', 'Your players whose entry-level or RFA deal is up, and your graduated prospects. You decide here, before the auction opens. A player you let go is in it.'],
    market: ['Who\'s left, and what players go for', 'The players in the auction and their season, as soon as you sign in. Once it\'s running: what players went for, and who can still pay.'],
    board: ['The auction on a TV', 'Every player up, with his price and clock in big type, for a room full of people. It starts when the auction opens.'],
    log: ['Every bid, as it was made', 'Who bid what and when, every sale, and every fix by the commissioner. It fills up from the first bid on.'],
    results: ['Who won each player, and for how much', 'Every sale with its salary and years, from the first one on. When the auction is over, the whole list is here to download.'],
    recap: ['The story of the auction', 'The biggest fight, the highest bids and a card for every team. It starts with the first sale and is complete when the auction is over.'],
    teams: ['Every team\'s money and open spots', 'Your cap season by season, then what every other team can still spend. It\'s here as soon as you sign in, and moves with every bid.'],
    rules: ['The rules, as planned today', 'The clocks, the bid steps, the contract years and the hometown discount, below. The commissioner can still change them: once you\'re signed in, you see the ones in force.'],
    admin: ['For the commissioner', 'Start and pause the auction, fix a bid or a sale, make a team a new password. It takes the commissioner\'s password.']
  };
  // the dates still ahead, for the manager's own calendar: when the auction opens, and when contract calls close
  // (from: the server's own first answer, { url, name }, where nobody is signed in yet)
  function calBtn(at, from) { var c = AU.conn; return !from && c && c.mode === 'practice' || !(at > AU.now()) ? '' : ' <button type="button" class="btn sm ghost aur-cal" data-cal="' + (from ? esc(JSON.stringify({ url: from.url, s: { name: from.name, startAt: at } })) : '') + '">' + ui.icon('calendar') + 'Add to calendar</button>'; }
  function calModal(from) {
    var v = from ? null : AU.v, url = from ? from.url : AU.conn && AU.conn.url, s = from ? from.s : v && v.settings, now = AU.now(); if (!s || !url) return;
    var t = function (ms) { return new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''); }, page = location.href.split('#')[0] + '#/auction-';
    var row = function (at, mins, what, more, pg) {
      return at > now ? '<p><b>' + esc(what) + '</b><br>' + esc(when(at)) + ', your time<br><a class="btn sm" target="_blank" rel="noopener" href="' + esc('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(s.name + ': ' + what.toLowerCase()) +
        '&dates=' + t(at) + '/' + t(at + mins * 6e4) + '&details=' + encodeURIComponent(more + ' ' + page + pg)) + '">Google Calendar</a></p>' : '';
    };
    var both = (s.callsWho !== 'cm' && v && (v.calls || []).length ? row(A.callsEnd(s), 15, 'Contract calls close', 'Last chance to keep a player or let him go.', 'calls') : '') + row(s.startAt, 60, 'The auction opens', 'Sign in with your team\'s password.', 'room');
    if (!both) return;
    ui.modal('<h2>Put it in your calendar</h2>' + both + '<p><a class="btn sm" target="_blank" rel="noopener" href="' + esc(url + '/api/dates.ics') + '">Apple, Outlook and others (a calendar file)</a></p>' +
      '<p class="small muted">The file reminds you a day and an hour before. If the commissioner moves a time, add it again: your calendar doesn\'t change by itself.</p>');
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-cal]'); if (b) calModal(b.dataset.cal ? JSON.parse(b.dataset.cal) : null); });
  var SHOWME = '<a class="btn ghost" href="#/auction-room?show=1">' + ui.icon('pointer') + 'Show me around</a>', SHOWCM = SHOWME.replace('auction-room', 'auction-admin');   // (the tours: auction-tour.js, auction-tour-admin.js)
  function doorHtml() {
    var c = AU.conn, url = (c && c.url) || U.store.get('aur_url', '') || '', j = door.url === url ? door.j : null, prac = !!c && c.mode === 'practice';
    if (url && !prac && (door.url !== url || Date.now() - door.at > 60000)) {
      door = { url: url, at: Date.now(), j: j };
      api('GET', '/api/hello', undefined, url, null).then(function (r) { if (r.ok && r.server === 'dynasty-puck-auction' && door.url === url) { door.j = r; emit(); } });
    }
    var nx = !j || !j.setup ? '' : j.status === 'live' ? '<b>' + esc(j.name) + '</b> is open now.' : j.status === 'done' ? esc(j.name) + ' is over.' :
      j.startAt ? '<b>' + esc(j.name) + '</b> opens ' + esc(when(j.startAt)) + ', your time.' + calBtn(j.startAt, { url: url, name: j.name }) : '<b>' + esc(j.name) + '</b> isn\'t open yet: you can sign in now and look around.';
    var here = DOOR[(/^#\/auction-(\w+)/.exec(location.hash) || [])[1]] || DOOR.room;
    return '<section class="card aur-door">' + ui.icon('gavel') + '<h2>' + (prac ? 'No practice auction yet' : here[0]) + '</h2>' +
      (AU.err && !prac ? '<p class="warn"><b>' + esc(AU.err.replace(/\.$/, '')) + '.</b>' + (/sign in again|ask the commissioner/i.test(AU.err) ? '' : ' Sign in again to go on.') + '</p>' : '<p>' + here[1] + '</p>') + (nx && !prac ? '<p class="aur-next">' + nx + '</p>' : '') +
      '<div class="aur-doorb">' + (prac && c.was ? '<button type="button" class="btn" data-auback="1">Back to the auction</button>' : prac ? '' : '<a class="btn primary" href="#/auction-setup">Sign in</a>') + '<a class="btn' + (prac ? ' primary' : ' ghost') + '" href="#/auction-setup?practice=1">' + (prac ? 'Start one' : 'Try the practice room') + '</a>' + (here === DOOR.admin ? SHOWCM : SHOWME) + '</div>' +
      '<p class="small muted">The practice room runs on this device only: the computer bids against you and nothing counts.' + (here === DOOR.room ? ' Do you run the auction? <a href="#/auction-admin?show=1">Show the commissioner around</a>.' : '') + '</p></section>';
  }

  // the bar at the top of every auction page: connection, the auction's state, your team's numbers
  function theyAre(n) { return n === 1 ? 'the one who\'s up is sold' : 'the ' + n + ' who are up are sold'; }
  // the commissioner called the last players: [what it is, what it means], or null
  function lastTxt(v) {
    if (v.status !== 'live' || !v.last) return null;
    var n = v.lots.length, they = theyAre(n);
    return v.last.end ? ['Last players.', 'Nobody new goes up' + (n ? ', and the auction ends when ' + they : '') + '.'] : ['No new players for now.', n ? 'Bidding goes on until ' + they + '.' : 'Nobody is up. The commissioner says what\'s next.'];
  }
  // ... or set a time for it: [what it is, what it means, whether it's near or gone by], or null
  function lastAtTxt(v) {
    if (!v.lastAt || v.last || v.status === 'done') return null;
    var t = v.lastAt.at, togo = t - AU.now(), end = v.lastAt.end;
    if (v.status === 'setup' && (togo <= 0 || (v.settings.startAt && t <= v.settings.startAt))) return ['Last players:', 'the time set for them, ' + when(t) + ' your time, ' + (togo <= 0 ? 'has gone by' : 'comes before the auction opens') + ', so it won\'t count.', 1];
    if (v.paused && togo <= 0) return ['Last players once the auction is resumed.', 'The time set for them, ' + clock(t) + ' your time, went by in the pause. From then on nobody new goes up' + (end ? v.lots.length ? ', and the auction ends when ' + theyAre(v.lots.length) : ', and as nobody is up, the auction is over' : '') + '.', 1];
    return ['Last players ' + atTxt(t) + ',', 'your time.', togo < 9e5 ? 1 : 0, 'Nobody new goes up after that' + (end ? ', and the auction ends when the ones who are up are sold' : '; the ones who are up run on') + '.'];
  }
  function lastAtHtml(v) { var x = lastAtTxt(v); return x ? '<div class="callout' + (x[2] ? ' warn' : '') + ' aur-last">' + ui.icon('flag') + ' <b>' + esc(x[0]) + '</b> ' + esc(x[1]) + (x[3] ? ' <span' + (x[2] ? '' : ' class="aur-wide"') + '>' + esc(x[3]) + '</span>' : '') + '</div>' : ''; }
  // turn-by-turn nominations: who's on the clock, who's next and how far off you are (in the room, and in every other page's bar)
  function turnHtml(v, S, me, room) {
    if (v.settings.nomMode !== 'turns' || v.status !== 'live' || v.last) return '';
    var cur = v.turn && v.order[v.turn.i], n = v.order.length, next = [], full = v.settings.maxLots && v.lots.length >= v.settings.maxLots;
    if (!cur) return room ? '<div class="callout aur-turn">Nobody can nominate right now: every team is out of open spots or cap space, counting the players it leads. Turns go on as soon as a team has room again.</div>' : '';
    for (var k = 1; k < n; k++) { var t = v.order[(v.turn.i + k) % n]; if (A.canTurn(S, t)) next.push(t); }
    var my = me ? next.indexOf(me) : -1;
    return '<div class="callout' + (cur === me ? ' good' : '') + ' aur-turn">' + (cur === me ? '<b>Your turn to nominate' + (full ? '</b> as soon as a player is sold. ' : '.</b> ') : 'On the clock to nominate: ' + chip(cur, true) + ' ') + (v.turn.ends ? clk(v.turn.ends, v.paused) + ' left' : '') + (cur === me && room && v.turn.ends && !v.paused ? '. <span class="small">After that it goes to the next team.</span>' : '') + (cur === me && room ? ' <a class="btn sm' + (full ? '' : ' primary') + ' aur-nar" data-sec="nom" href="#/auction-room?s=nom">' + (full ? 'Line one up' : 'Pick a player') + '</a> <button class="btn sm" data-act="pass">Pass</button>' : '') +
      (full && cur !== me ? ' <span class="small">' + (v.settings.maxLots === 1 ? 'One player at a time: the turn starts when this one is sold.' : 'Only ' + v.settings.maxLots + ' players can be up at a time: the turn starts when one is sold.') + '</span>' : '') +
      (next.length ? ' <span class="small muted">' + (my === 0 ? '<b>You\'re next.</b>' : 'Next: ' + esc(next.slice(0, 2).map(tname).join(', then ')) + (my > 0 ? '. <b>You\'re up in ' + (my + 1) + ' turns.</b>' : '.')) + '</span>' : '') + '</div>';
  }
  // the end of the auction: players sold, none up, and no team can open a bid any more
  // the last player of the pool is up or sold: nobody can put anybody up, whatever nominations are left
  function poolOut(v, S) { return v.status === 'live' && !poolAll().some(function (p) { return A.available(S, p.id); }); }
  var POOLOUT = 'Nobody is left to put up: every player in the pool is up or sold';
  function cantNom(S, me, now) { return poolOut(AU.v, S) ? POOLOUT : A.canNominate(S, me, now); }
  function noRoom(v, S) { return v.status === 'live' && !v.lots.length && v.done.length > 0 && !v.teams.some(function (x) { return A.canTurn(S, x.t); }); }
  // why it's paused, unless it's only "Paused by the commissioner", which the pages say anyway
  // the server's and the rules' own notes give times in UTC ("2027-07-05 01:10 to 01:14 UTC", "2027-07-05T01:10:00.000Z"):
  // said in the viewer's time
  function myTime(t) {
    return String(t || '').replace(/(\d{4}-\d\d-\d\d)T(\d\d:\d\d):\d\d(?:\.\d+)?Z/g, '$1 $2 UTC').replace(/(\d{4}-\d\d-\d\d) (\d\d:\d\d)(?: to (\d{4}-\d\d-\d\d )?(\d\d:\d\d))? UTC/g, function (x, d, a, d2, b) {
      var from = Date.parse(d + 'T' + a + ':00Z'), to = b ? Date.parse((d2 || d).trim() + 'T' + b + ':00Z') : 0; if (isNaN(from)) return x;
      if (d2 || !b) { /* the server says which day (since 2026-12-26) */ } else if (to < from && !/went back/.test(t)) to += 864e5; else if (to > from && /went back/.test(t)) to -= 864e5;
      return (b ? fromTo(from, to) : day(from)) + ', your time';
    }).replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d\d \w{3} \d{4} \d\d:\d\d:\d\d GMT/g, function (x) { return when(Date.parse(x)) + ', your time'; });
  }
  function pauseWhy(v) { var w = myTime(v.paused && v.paused.why).trim(); return /^paused by the commissioner\.?$/i.test(w) ? '' : w; }
  function barHtml() { var P = barParts(); return P.bar + P.top + P.me + P.low; }
  // the top of every auction page in its parts: bar (the connection, the auction's name, its buttons), top (what comes before the money line),
  // me (that line: what you can bid, spots, who you lead), low (what comes after it). The wide room puts them in places of their own
  function barParts() {
    var c = AU.conn, v = AU.v, S = AU.state(), now = AU.now(), me = AU.me(), h = '', P = { bar: '', top: '', me: '', low: '' }, part = function (k) { P[k] += h; h = ''; };
    if (!c || (c.mode === 'server' && !c.token)) { h = /^#\/auction-setup/.test(location.hash) && !AU.err ? '' : doorHtml(); part('bar'); return P; }   // (that page is where the door would send you)
    var dot = { live: ['good', 'Live'], polling: ['good', 'Connected (checking every few seconds)'], connecting: ['warn', 'Connecting…'], reconnecting: ['warn', 'Reconnecting… bids are safe'], down: ['bad', AU.v && /^Can't reach the auction server/.test(AU.err) ? 'No connection' : AU.err || 'Can\'t reach the server'], practice: ['info', 'Practice room: only on this device, against the computer'], out: ['bad', 'Signed out'] }[AU.live] || ['warn', AU.live];
    h += '<div class="aur-bar"><span class="aur-dot ' + dot[0] + '" aria-hidden="true"></span><span class="aur-bt"><span class="aur-conn">' + esc(dot[1]) + '</span> ';
    if (v) {
      h += '<span class="aur-st"><b>' + esc(v.settings.name) + '</b> ';
      if (v.status === 'setup') h += '<b>Not open yet</b>' + (v.settings.startAt ? ': opens <span class="nw">' + esc(when(v.settings.startAt)) + '</span>' + calBtn(v.settings.startAt) : '');
      else if (v.status === 'done') h += '<b>Over</b>';
      else if (v.paused) h += '<b class="bad">Paused</b>';
      else h += '<span class="good aur-wide">Open</span>';
      h += '</span>' + (AU.testBar ? AU.testBar(v) : '');
    }
    h += '</span>';
    if (c.was) h += '<button type="button" class="btn sm aur-noprint" data-auback="1">Back to the auction</button>';
    if (v && !AU.watching()) h += '<button type="button" class="btn sm ghost aur-noprint" data-alerts="1" title="Alerts">' + ui.icon('bell') + '<span class="aur-wide">Alerts</span><span class="sr-only aur-nar">Alerts</span></button>';
    if (v && c.mode === 'server' && !AU.watching()) h += '<button type="button" class="btn sm ghost aur-noprint" data-report="1"><span>Report<span class="aur-wide"> a problem</span></span></button>';
    h += '</div>'; part('bar');
    AU.notes.forEach(function (t, i) { h += '<div class="callout aur-note">' + esc(t) + ' <button type="button" class="btn sm" data-aunote="' + i + '">OK</button></div>'; });
    if (v && v.net > A.NET) h += '<div class="callout warn"><b>There\'s a newer version of this page.</b> Reload it to go on: this copy may not show or send everything right. <button type="button" class="btn sm" onclick="location.reload()">Reload</button></div>';
    if (v) h += pwNote();
    if (v) h += annHtml(v);
    if (!v) { if (AU.live === 'practice') { P.bar = ''; h = doorHtml(); } part('top'); return P; }
    // the server can't write its records (a full or failing disk): nothing counts until it can, and it says so
    if (v.disk) h += '<div class="callout bad"><b>The auction server can\'t save right now</b> (since ' + esc(clockZ(v.disk.since)) + '). Bids and other moves don\'t count until it can, and nobody is sold; this goes away when it\'s back. ' + (me.c ? 'Most often the disk is full: free some space on the computer the server runs on, and it goes on by itself.' : 'Tell the commissioner.') + '</div>';
    if (v.paused) {
      // an outage (or a spell the disk took nothing): the times in the viewer's own time zone (the server's note, kept
      // in the history, says UTC)
      var dk = /disk/.test(v.paused.why || '');
      var pw = v.paused.back ? (dk ? 'The auction server couldn\'t save to its disk for ' : 'The auction server was down for ') + left(v.paused.back - v.paused.at) + ' (' + fromTo(v.paused.at, v.paused.back) + '\u00a0' + zone(v.paused.back) + ', your time). Clocks stopped when it ' + (dk ? 'began' : 'went down') + '; the commissioner resumes the auction.' : pauseWhy(v);
      var rb = /^Restored from a backup/.test(pw) && bkAt(pw);   // not the file's name: what it means for the reader
      if (v.paused.away) h += '';   // (its own line, below)
      else if (rb) h += '<div class="callout warn aur-pz"><b>The auction was put back to how it stood ' + esc(when(rb)) + '.</b> Bids, max bids, nominations and sales after that don\'t count: check the players you lead and your max bids. Clocks are stopped; nothing closes until the commissioner resumes it.</div>';
      else h += '<div class="callout warn aur-pz"><b>' + (v.paused.auto ? 'Paused automatically.' : 'Paused by the commissioner.') + '</b> ' + esc(pw + (!pw || /[.!?]$/.test(pw) ? '' : '.')) + (/clock/i.test(pw) ? '' : ' Clocks are stopped, and nobody can bid until it resumes.') + (me.c && !/^#\/auction-admin/.test(location.hash) ? ' <span class="nw"><b>Resume</b> is on the <a href="#/auction-admin">Commissioner</a> page.</span>' : '') + '</div>';
    }
    var set = v.settings, lp = me.c && /^#\/auction-admin/.test(location.hash) ? null : lastTxt(v);   // (the commissioner's page has it beside its buttons)
    if (lp) h += '<div class="callout warn aur-last">' + ui.icon('flag') + ' <b>' + lp[0] + '</b> ' + lp[1] + '</div>';
    else if (!(me.c && /^#\/auction-admin/.test(location.hash))) h += lastAtHtml(v);
    if (v.status === 'live' && A.asleep(set, now)) h += '<div class="callout">' + ui.icon('moon') + ' <b>Overnight pause.</b> Clocks are stopped until ' + esc(A.hhmm(set.sleep.to)) + ' ' + esc(tzName(set.sleep.tz)) + ' time (' + esc(clock(A.wakeAt(set, now))) + ' your time). ' + (set.sleepBids ? 'Bids still count; nothing closes overnight.' : 'Bidding is closed until then.') + '</div>';
    // the commissioner's own page on a phone is long: Pause (or Resume) stays at the top of the screen, where the money line is elsewhere
    // the practice room, back from somewhere else: that line says so, with one button, in place of the money (nobody can bid)
    part('top');
    if (v.paused && v.paused.away) { h = '<div class="aur-me aur-awayl" role="status"><span><b>Paused while you were away.</b> <span class="aur-wide">Nobody bid meanwhile, and every clock stands where you left it.</span></span><button type="button" class="btn primary" data-goon="1">Go on</button></div>'; part('me'); return P; }
    var cml = me.c && v.status === 'live' && narrow() && /^#\/auction-admin/.test(location.hash);
    if (cml) h += '<div class="aur-me aur-cml"><span>' + (v.paused ? '<b class="bad">Paused</b>' : '<b class="good">Open</b>') + ' · ' + v.lots.length + ' up · ' + v.done.filter(function (d) { return !d.ret && !d.void; }).length + ' sold</span><button type="button" class="btn ghost aur-up" data-cjump="top" aria-label="Back to the top of the page">↑ Top</button>' + (v.paused ? '<button type="button" class="btn primary" data-cm="resume">▶ Resume</button>' : '<button type="button" class="btn" data-cm="pause">Pause</button>') + '</div>';
    if (me.t && S) {
      var r = A.room(S, me.t), cap = A.capFor(S, me.t, ''), why = cantNom(S, me.t, now), capsOn = A.capsOn(S) && T(me.t) && T(me.t).cap;
      var over = capsOn ? A.futureOver(S, me.t) : [];
      // what every bid turns on, in one line that stays on screen: the most you can bid, the spots, the players you lead.
      // The rest (cap space by season, nominations) beside it on a wide screen, under My team on a phone
      var full = r.spotsLeft < 1, over0 = v.status === 'done', nWon = v.done.filter(function (d) { return d.by === me.t && !d.ret && !d.void; }).length;
      if (!cml) h += '<div class="aur-me">' + (c.mode === 'server' ? '<a class="aur-wide" href="#/auction-setup" title="Your sign-in: password, other devices, sign out">' + chip(me.t, true) + '</a>' : chip(me.t, true)) +
        (over0 ? '<span><span class="faint">Won</span> <b>' + nWon + '</b></span><span><span class="faint">Open spots</span> <b>' + Math.max(0, r.spotsLeft) + '</b></span><span class="aur-nar"><span class="faint">Left</span> <b>' + fm(r.money) + '</b></span>'
          : full ? '<span class="warn"><b>Roster full:</b> you can\'t bid</span>'
          : (narrow() ? '<a href="#/auction-room?s=team"' : '<span') + ' title="On a player you don\'t lead now. On one you lead, or one with your hometown discount, it can be more: his own card says so."><span class="faint">Can bid up to</span> <b>' + fm(Math.max(0, cap)) + '</b></' + (narrow() ? 'a' : 'span') + '><span><span class="faint"><span class="aur-wide">Open spots</span><span class="aur-nar">Spots</span></span> <b>' + r.spotsLeft + '</b></span>') +
        (c.mode === 'practice' && AU.P && AU.P.o !== null && (over0 || full && !r.leads) && v.status !== 'setup' ? '<button type="button" class="btn sm aur-again" data-again="1">Start a new one</button>' : '') +
        (over0 ? '' : '<a href="#/auction-room?show=lead"><span class="faint">Leading</span> <b' + (r.leads ? ' class="good"' : '') + '>' + r.leads + '</b><span class="aur-wide">' + (r.leads ? ' (' + fm(r.lead) + ')' : '') + '</span></a>') +
        // (the cap space opens your cap sheet, season by season)
        '<span class="aur-wide aur-more">' + moneyBits(S, v, me.t).map(function (x, i) { var y = '<span class="faint">' + x[0] + '</span> ' + x[1]; return capsOn && !i ? '<a href="#/auction-teams?team=' + encodeURIComponent(me.t) + '" title="Your cap, season by season">' + y + '</a>' : '<span>' + y + '</span>'; }).join('') + '</span>' +
        (!why && v.status === 'live' ? '<a class="btn sm primary aur-wide" href="#/auction-room?nom=1">Nominate</a>' : '') + '</div>';
      part('me');
      if (v.status === 'setup' && v.calls) {
        var todo = v.calls.filter(function (c) { return c.t === me.t && c.pick == null; }), shutC = set.callsWho === 'cm' || (set.callsBy && now >= set.callsBy);
        if (todo.length && !shutC && location.hash.indexOf('#/auction-calls') !== 0) h += '<div class="callout warn">' + ui.icon('pen') + ' <b>' + todo.length + ' contract call' + (todo.length === 1 ? '' : 's') + ' to make</b>' + (A.callsEnd(set) ? ' by ' + esc(clockZ(set.callsBy)) : ' before the auction opens') + ': ' + todo.slice(0, 4).map(function (c) { return esc(c.n); }).join(', ') + (todo.length > 4 ? ' and ' + (todo.length - 4) + ' more' : '') + '. <a href="#/auction-calls">Keep or let go</a></div>';
      }
      var st = T(me.t), sw = v.status === 'done' || (v.status === 'live' && !(st.money < 0 || st.spotsLeft < 0 || fullIn(st))) ? '' : stuck(st);
      if (sw) h += '<div class="callout bad"><b>' + (v.status === 'setup' ? 'As it stands you won\'t be able to bid on anyone' : 'You can\'t bid or nominate') + ':</b> you\'re ' + esc(sw.replace(/^only/, 'left with only').replace('its budget', 'your budget')) + '. ' +
        (v.status === 'setup' ? (v.calls && v.calls.some(function (c) { return c.t === me.t; }) ? '<a href="#/auction-calls">Let someone go or pick a cheaper term</a>, or make' : 'Make') + ' room with a trade or a drop before the auction opens.' : fullIn(st) ? 'Once somebody is off your roster (a trade or a drop), the commissioner opens the spot here.' + (set.nomMode === 'tokens' ? ' Your nominations wait for you.' : ' Until then your turn is skipped.') : 'Ask the commissioner: a contract call or your cap sheet can still be changed.') +
        (fullIn(st) && AU.spotHtml ? ' <button type="button" class="btn sm" data-spot="' + esc(me.t) + '">Who could go?</button>' : '') + '</div>';
      // calls the team never made: said once the calls are closed, until it's been read
      var nc = v.calls ? v.calls.filter(function (c) { return c.t === me.t && (c.by === 'd' || (v.status === 'setup' && c.pick == null && shutCalls(v, now))); }) : [];
      if (nc.length && v.status !== 'done' && !U.store.get('aur_nocall_' + v.id + '_' + me.t + v.status, false)) h += (narrow() || /^#\/auction-room/.test(location.hash)) && v.status === 'live' && !/^#\/auction-calls/.test(location.hash) ? '<div class="callout warn aur-1l"><span><b>' + plural(nc.length, 'contract call') + ' you didn\'t make.</b> <a href="#/auction-calls">See them</a></span> <button type="button" class="btn sm" data-nocall="' + esc(v.id + '_' + me.t + v.status) + '">Got it</button></div>' : '<div class="callout warn"><b>' + plural(nc.length, 'contract call') + ' you didn\'t make' + (v.status === 'setup' ? ' in time' : '') + ':</b> ' + nc.map(function (c) { var y = c.pick != null ? c.pick : set.callsDef === 'pool' ? 0 : c.proj; return esc(c.n) + ' (' + (y > 0 ? 'kept, ' + years(y) : 'let go, into the pool') + ')'; }).join(', ') +
        '. ' + (v.status === 'setup' ? 'That is what happens when the auction opens, unless the commissioner enters something else for you.' : 'The default was used for each; the commissioner can still correct one.') + ' <button type="button" class="btn sm" data-nocall="' + esc(v.id + '_' + me.t + v.status) + '">Got it</button></div>';
      if (over.length && !(sw && v.status === 'setup')) h += '<div class="callout warn"><b>Over the cap in ' + over.map(function (k) { return esc(A.season(S, k)); }).join(', ') + '</b> with the players you\'ve won and lead. ' + (set.futureCap === 'block' ? 'The room won\'t take bids that add to it.' : 'You\'ll have to clear room before then (trades, drops) or stop adding multi-year deals.') + ' <a href="#/auction-teams?team=' + encodeURIComponent(me.t) + '">See your cap</a>.</div>';
    } else if (AU.watching()) h += '<div class="small muted aur-who">' + ui.icon('eye') + ' You\'re watching with a view-only link. Managers: <a href="#/auction-setup">sign in as your team</a> to take part.</div>';
    else if (me.c && !/^#\/auction-setup/.test(location.hash)) h += '<div class="small muted aur-who">Signed in as the commissioner, without a team.' + (/^#\/auction-admin/.test(location.hash) ? '' : ' <a href="#/auction-admin">Commissioner tools</a>.') + ' To bid for your own team as well, <a href="#/auction-setup">sign in as your team</a> and unlock the tools there.</div>';
    if (S && !/^#\/auction-(room|board)/.test(location.hash)) h += turnHtml(v, S, me.t, false);
    part('low'); return P;
  }
  // your money, season by season, and the nominations you have: [label, value]
  function moneyBits(S, v, t) {
    var r = A.room(S, t), set = v.settings, capsOn = A.capsOn(S) && T(t) && T(t).cap, nx = capsOn ? A.seasonRoom(S, t, 1) : null, out = [];
    out.push([(capsOn ? esc(set.firstSeason) + ' cap space' : 'Money left'), '<b' + (r.money < 0 ? ' class="bad"' : '') + '>' + fm(r.money) + '</b>']);
    if (nx != null) out.push([esc(A.season(S, 1)) + '<span class="aur-nar"> cap space</span>', '<b' + (nx < 0 ? ' class="bad"' : '') + '>' + fm(nx) + '</b>']);
    if (set.nomMode === 'tokens' && v.status !== 'done') out.push(['Nominations', r.spotsLeft < 1 ? '<b>0</b> <span class="faint">while you have no open spots</span>' : v.status === 'setup' ? '<b>' + set.nomPerTeam + '</b> <span class="faint">at the start</span>' : '<b>' + (v.tok[t] || 0) + '</b>']);
    return out;
  }
  // can the hometown discount take a player under the minimum bid in this auction (then the difference is kept: A.room's low)
  function lowOn(set) { return A.payFor({ settings: set, pool: { x: { htd: 'x' } } }, 'x', 'x', set.minBid) < set.minBid; }
  // why the most you can bid is less than the money you have
  function keptTxt(S, v, t) {
    var r = A.room(S, t), set = v.settings, n = r.spotsLeft - 1, ci = A.capInfo(S, t, ''); if (v.status === 'done' || !set.reserve || (n < 1 && !r.low) || ci.why !== 'money' || ci.cap < set.minBid) return '';
    return '<p class="small muted">You can bid up to <b>' + fm(ci.cap) + '</b>: ' + (n < 1 ? '' : fm(set.minBid) + ' is kept back for ' + (n === 1 ? 'your other open spot' : 'each of your other ' + n + ' open spots')) + (r.low ? (n < 1 ? '' : ', and ') + A.lowTxt(r.low, 'you', set.minBid).replace(' in case ', n < 1 ? ' is kept back in case ' : ' in case ') : '') + (r.leads ? '. The players you lead count as bought' : '') + '.</p>';
  }
  // the bar at the bottom of every auction page on a phone (in place of the site's own): the room's parts, one tap apart
  function tabsHtml() {
    var v = AU.v, S = AU.state(), c = AU.conn, me = AU.me(); if (!c || !v || !S || (c.mode === 'server' && !c.token)) return '';
    var room = /^#\/auction-room/.test(location.hash), cur = room ? AU.sec || 'bids' : /^#\/auction-teams/.test(location.hash) ? 'team' : /^#\/auction-admin/.test(location.hash) ? 'cm' : '';
    var turn = v.settings.nomMode === 'turns' && v.status === 'live' && v.turn && v.order[v.turn.i] === me.t, can = me.t && v.status === 'live' && !cantNom(S, me.t, AU.now());
    var tab = function (k, ic, n, name, href, say) { return '<a href="' + (href || '#/auction-room?s=' + k) + '"' + (href ? '' : ' data-sec="' + k + '"') + ' class="aur-t' + (cur === k ? ' on" aria-current="page"' : '"') + '><span class="i" aria-hidden="true">' + ui.icon(ic) + '</span>' + name + (n ? '<b class="aur-tn"' + (say ? ' aria-label="' + say + '"' : '') + '>' + n + '</b>' : '') + '</a>'; };
    return tab('bids', 'gavel', v.lots.length, 'Players') + (me.t ? tab('nom', 'useradd', turn && can ? '!' : can && v.settings.nomMode === 'tokens' ? v.tok[me.t] || '' : '', 'Nominate', '', turn ? 'your turn' : 'you have') + tab('team', 'jersey', '', 'My team') : me.c ? tab('cm', 'guard', '', 'Commissioner', '#/auction-admin') : '') +
      tab('chat', 'mail', chatNew(v, cur), 'Chat', '', 'new') + '<button type="button" data-act="menu" aria-expanded="false"><span class="i" aria-hidden="true">' + ui.icon('menu') + '</span>More</button>';
  }
  // messages since the chat was last on this device's screen (on a phone it's behind its own button)
  function chatNew(v, cur) {
    var k = 'aur_chat_' + v.id, seen = U.store.get(k, null), onScreen = /^#\/auction-room/.test(location.hash) && (narrow() ? cur === 'chat' : !AU.chatOn || AU.chatOn()) && document.visibilityState !== 'hidden';
    var t = AU.me().t, n = 0; for (var i = AU.log.length - 1; i >= 0 && !(AU.log[i].s <= seen); i--) { var e = AU.log[i]; if (e.k === 'note' || (e.k === 'chat' && e.t !== t && !e.rm)) n++; }
    if (seen == null || seen > AU.seq || onScreen) { if ((seen == null || seen > AU.seq || n) && AU.seq) U.store.set(k, AU.seq); return ''; }   // (kept when there's something in it: not with each bid)
    return n || '';
  }
  function drawTabs() { var n = U.qs('#aur-tabs'); if (n) paint(n, tabsHtml()); }
  AU.on(drawTabs);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-alerts]')) notifySetup(e.target.closest('[data-alerts]').dataset.alerts); });
  function shutCalls(v, now) { var set = v.settings; return set.callsWho === 'cm' || !!(set.callsBy && now >= set.callsBy); }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-nocall]'); if (b) { U.store.set('aur_nocall_' + b.dataset.nocall, true); b.closest('.callout').remove(); } });
  // an announcement stays at the top of every auction page until it's been read (it was one line in the chat, far down on a phone)
  function annKey(v) { return 'aur_ann_' + v.id; }
  function annHtml(v) {
    if (v.me && v.me.c) return '';
    // (over once, everything up to its last word was said for then, also when a sale goes back up: "That's the auction: 5 players sold" came up on every page as it opened again)
    var seen = U.store.get(annKey(v), 0), end = AU.log.filter(function (e) { return e.k === 'end'; }).pop();
    // (a TV has nobody to press Got it: there each shows for ten minutes)
    if (end) seen = Math.max(seen, end.at); if (/^#\/auction-board/.test(location.hash)) seen = Math.max(seen, AU.now() - 6e5);
    var L = announced(AU.log).filter(function (e) { return e.at > seen; }).slice(-3);
    return L.length ? '<div class="callout info aur-ann">' + ui.icon('speaker') + ' <b>From the commissioner:</b> ' + L.map(function (e) { return esc(myTime(e.x)) + ' <span class="faint small">' + esc(clockZ(e.at)) + '</span>'; }).join('<br>') + ' <button type="button" class="btn sm" data-annok="' + L[L.length - 1].at + '">Got it</button></div>' : '';
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-annok]'); if (b && AU.v) { U.store.set(annKey(AU.v), +b.dataset.annok); b.closest('.callout').remove(); emit(); } });
  function pageHead(title, sub) { return '<div class="page-head"><h1>' + title + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div><div id="aur-off" class="aur-off" role="status" hidden></div><div id="aur-bar"></div><div id="aur-goaway"></div><div id="aur-gosay" class="sr-only" role="status"></div><nav id="aur-tabs" class="tabbar aur-tabs" aria-label="The auction">' + tabsHtml() + '</nav>'; }

  // ================================================================== the room, in blocks
  // Every part of the room is a block: AU.BLOCKS.name(box) fills that one box and gives back draw(c), called at every change with
  // c = { v, S, me, now }. Which block stands where is a layout's business: the phone's is AU.PHONE below, the others are the table
  // AU.LAYOUTS in pages-auctiondraft.js
  var BLOCKS = AU.BLOCKS = {};
  // what a page of the room draws with: null while there is no auction to show
  AU.ctx = function () { var v = AU.v, S = AU.state(); return v && S ? { v: v, S: S, me: AU.me().t, now: AU.now() } : null; };
  // this team's alert settings, once a sign-in (for the "turn on alerts" note)
  AU.alertsOnce = function (done) { var tk = AU.conn && AU.conn.mode === 'server' ? AU.conn.token : ''; if (tk && AU.alTok !== tk) { AU.alTok = tk; AU.alertsLoad().then(done); } };
  // which players up a filter leaves. out: bid on or with a max, and not leading; soon: AU.soonMs left; none: no bid of this team
  AU.FILT = {
    all: function () { return true; }, mine: function (L, c) { return !!(bidsOf(c.me)[L.id] || (c.v.my && c.v.my.maxes[L.pid])); }, lead: function (L, c) { return L.by === c.me; }, list: function (L) { return !!AU.want()[L.pid]; },
    out: function (L, c) { return L.by !== c.me && (myTop(L, c.me) > 0 || !!(c.v.my && c.v.my.maxes[L.pid])); }, none: function (L, c) { return L.by !== c.me && !AU.FILT.mine(L, c); }, soon: function (L, c) { return A.awakeBetween(c.v.settings, c.v.paused ? c.v.paused.at : c.now, L.ends) < AU.soonMs(c.v); }
  };
  AU.soonMs = function (v) { return Math.min(108e5, v.settings.openSecs * 1000 / 4); };   // (3 hours of a day's clock)
  // why there is nobody to show: before the start, after the end, everybody sold, nobody up
  function nobodyUp(c) {
    var v = c.v, S = c.S, me = c.me;
    return v.status === 'setup' ? 'Nobody is up yet: the auction opens ' + (v.settings.startAt ? esc(when(v.settings.startAt)) + ', your time' : 'when the commissioner starts it') + '.' + (me ? ' Get ready: ' + (AU.planLine ? '<a href="#/auction-plan">My plan</a> holds the players you want and your prices, and under ' : 'under ') + '<a href="#/auction-room?nom=1">Nominate</a> you can set max bids now.' : '') : v.status === 'done' ? 'The auction is over. <a href="#/auction-results">Results</a> has every sale and contract, <a href="#/auction-teams">Teams &amp; cap</a> what each team has left.' : noRoom(v, S) ? 'No players are up, and every team is out of open spots or cap space. The commissioner ends the auction when nothing is left to fix.' : poolOut(v, S) ? 'No players are up, and nobody is left in the pool. The commissioner ends the auction when nothing is left to fix.' : 'No players are up right now.' + (me && !cantNom(S, me, c.now) ? ' <a href="#/auction-room?nom=1">Put one up</a>.' : '');
  }
  // the one-tap bid buttons that would be held back look it, so nobody has to guess when a tap counts
  var fadeT = null;
  function fade(el) {
    clearTimeout(fadeT); var next = 0;
    U.qsa('[data-quick]', el).forEach(function (b) { var w = heldFor(b.dataset.quick); b.classList.toggle('aur-wait', w > 0); if (w > 0) next = next ? Math.min(next, w) : w; });
    if (next) fadeT = setTimeout(function () { fade(el); }, next + 15);
  }
  // a tap lands on the player it was aimed at: a card that just moved (a bid re-sorted the players, one above it closed) or whose price
  // just changed takes no quick bid for a moment (manager usability test: a rival's bid slid another player's card under a thumb, and
  // the tap bid on him). rows: [[lot, where it stands]]
  function guard(S, rows) {
    var sig = {}, tnow = Date.now();
    rows.forEach(function (r) {
      var L = r[0], x = sig[L.id] = r[1] + ':' + A.nextBid(S, L) + ':' + L.by, was = AU.lotSig && AU.lotSig[L.id]; if (!AU.lotSig || was === x) return;
      AU.lotMoved[L.id] = tnow; AU.lotHold[L.id] = was && was.split(':')[0] === x.split(':')[0] ? 1000 : 1500;   // (only the price: read faster than which player it is)
    });
    AU.lotSig = sig;
  }

  BLOCKS.since = function (box) {
    // since you were last here: your lots, your hometown players, the chat. Worked out once the room has caught up, over
    // what happened between the last time this device saw it and then (what comes after shows live)
    // the first thing somebody joining a test late saw was "Leading 1" and "You won ... for $5.5M", having done nothing
    function botNote(v, me) {
      var b = AU.conn && AU.conn.bot; if (!me || !b || b.seen) return '';
      var one = function (x) { return '<b>' + esc(pn(x.pid)) + '</b> (' + fm(x.bid) + ')'; }, mine = function (x) { return x.by === me && AU.byBot(x) && !x.ret && !x.void; };
      var up = v.lots.filter(mine), won = v.done.filter(mine), n = up.length + won.length; if (!n) return '';
      return '<div class="callout aur-since"><b>The computer played your team until you signed in</b><p class="small">' + (won.length ? 'It won ' + won.map(one).join(', ') + '. ' : '') + (up.length ? 'It leads the bidding on ' + up.map(one).join(', ') + '. ' : '') + (n === 1 ? 'That counts as yours in this test. Don\'t want him?' : 'Those count as yours in this test. Don\'t want one?') + ' Ask the commissioner in the chat to take ' + (n === 1 ? 'him' : 'them') + ' back.</p><div class="controls"><button type="button" class="btn sm" data-act="botseen">Got it</button></div></div>';
    }
    return function (c) {
      var S = c.S, v = c.v, me = c.me, bn = botNote(v, me);
      var up = AU.live === 'live' || AU.live === 'polling';
      if (!me || !v.id || (AU.since && AU.since.off && AU.since.id === seenKey(v))) { paint(box, bn); return; }
      if (!AU.since || AU.since.id !== seenKey(v)) {
        // (a page left open: not while it's hidden, nor before the server has answered since it's back. The first drawing in between
        // took what the page knew then for all there was, so after a sleep the box never came; only a reload brought it)
        if (!up || AU.seq < (v.seq || 0) || document.visibilityState === 'hidden' || (AU.woke && !(AU.heard && AU.heard.w >= AU.woke))) { paint(box, bn); return; }
        var seen = AU.seenGet(v);
        if (AU.woke && seen && AU.now() - seen.at < 60000) { AU.since = { off: 1, id: seenKey(v) }; paint(box, bn); return; }   // (gone for a moment: the message on the screen says it)
        AU.since = { id: seenKey(v), s: seen ? seen.s : null, at: seen ? seen.at : 0, to: AU.seq };
        if (!seen) { AU.seenSet(); AU.since = { off: 1, id: seenKey(v) }; }   // the first visit on this device: nothing to catch up on
      }
      var sc = AU.since; if (sc.off || sc.s == null || sc.to <= sc.s) { paint(box, bn); return; }
      var mineL = {}, mineB = {}; AU.log.forEach(function (e) { if (e.t === me && e.l) { mineL[e.l] = 1; if (isBid(e)) mineB[e.l] = 1; } });
      var maxes = v.my ? v.my.maxes : {}, es = AU.log.filter(function (e) { return e.s > sc.s && e.s <= sc.to && !e.u; });
      var last = {}; es.forEach(function (e) { if (e.k === 'sold') last[e.l] = e; });   // (put back up and sold again: the second sale)
      var sales = es.filter(function (e) { return last[e.l] === e && v.done.some(function (d) { return d.id === e.l && !d.ret && !d.void; }); }), won = sales.filter(function (e) { return e.t === me; });
      var gone = (v.my && v.my.gone) || [], lost = sales.filter(function (e) { return e.t !== me && (mineL[e.l] || gone.indexOf(e.l) >= 0); });   // (gone: it had a max on him, set on any device)
      var outbid = v.lots.filter(function (L) { return (mineB[L.id] || maxes[L.pid]) && L.by !== me && es.some(function (e) { return e.l === L.id && e.t && e.t !== me && /^(bid|auto|cm|open)$/.test(e.k); }); });
      var opened = es.filter(function (e) { return e.k === 'open'; }), home = opened.filter(function (e) { return (AU.pool[e.p] || {}).htd === me && A.openLot(S, e.p); });
      var want = wantTold(), wup = opened.filter(function (e) { return want[e.p] && e.t !== me && A.openLot(S, e.p) && (AU.pool[e.p] || {}).htd !== me; });
      lost = lost.concat(sales.filter(function (e) { return e.t !== me && want[e.p] && lost.indexOf(e) < 0; }));
      var chats = es.filter(function (e) { return (e.k === 'chat' && e.t !== me && !e.rm) || e.k === 'note'; }).length;
      var ownUp = opened.filter(function (e) { return e.t === me; }), li = [], nm = function (pid) { return pl(pid); };   // (each name opens his card)
      var fix = es.filter(function (e) { return (e.k === 'undo' && (mineL[e.l] || maxes[e.p])) || ((e.k === 'unsold' || e.k === 'reopen') && e.t === me) || (e.k === 'void' && mineL[e.l]); });
      var ck = es.filter(function (e) { return e.k === 'set' && (e.ch || []).some(function (c) { return /^(openSecs|extSecs|extMode|extMax|sleep|sleepBids|nomSecs)$/.test(c[0]); }); });
      // what it cost or won you first, then what changed around it
      if (won.length) li.push('<span class="good">You won ' + won.map(function (e) { return nm(e.p) + ' (' + fm(e.a) + ')'; }).join(', ') + '</span>');
      if (outbid.length) li.push('<span class="bad">Outbid on ' + outbid.map(function (L) { return nm(L.pid) + ' (' + fm(L.bid) + ', ' + esc(tname(L.by)) + ')'; }).join(', ') + '</span>');
      if (lost.length) li.push('Went to other teams: ' + lost.map(function (e) { return nm(e.p) + ' (' + esc(tname(e.t)) + ', ' + fm(e.a) + ')'; }).join(', '));
      if (ownUp.length) li.push('Put up for your team, from your queue or another device: ' + ownUp.map(function (e) { return nm(e.p); }).join(', '));
      var cmm = v.lots.filter(function (L) { return cmMax(v, L.pid) && es.some(function (e) { return e.l === L.id; }); });   // (one entered for a manager who couldn't get in)
      if (cmm.length) li.push('The commissioner set a max for your team: ' + cmm.map(function (L) { return nm(L.pid) + ' (' + fm(maxes[L.pid]) + ')'; }).join(', ') + '. You can change it or take it off');
      if (ck.length) li.push('<span class="warn">The commissioner changed the clocks:</span> now ' + esc(clocksTxt(v.settings)) + (ck.some(function (e) { return e.ch.some(function (c) { return /^sleep/.test(c[0]); }); }) ? '; overnight pause ' + (v.settings.sleep.on ? esc(A.hhmm(v.settings.sleep.from)) + ' to ' + esc(A.hhmm(v.settings.sleep.to)) : 'off') : ''));
      if (fix.length) li.push('The commissioner ' + fix.map(function (e) { return (e.k === 'undo' ? 'undid the last bid on ' : e.k === 'void' ? 'took down ' : e.k === 'reopen' ? 'put back up for bids ' : e.fix ? 'corrected the sale of ' : 'took back the sale of ') + nm(e.p); }).join(', '));
      es.forEach(function (e) { if ((e.t === me || e.t2 === me) && (e.k === 'trade' || e.k === 'untrade')) li.push('The commissioner ' + (e.k === 'trade' ? 'entered your trade: ' : 'took back your trade: ') + esc(e.x)); });
      if (wup.length) li.push('From your list, up for bids: ' + wup.map(function (e) { return nm(e.p); }).join(', '));
      if (home.length) li.push('Up for bids with your hometown discount: ' + home.map(function (e) { return nm(e.p); }).join(', '));
      if (opened.length) li.push(opened.length + ' player' + (opened.length === 1 ? '' : 's') + ' put up');
      if (chats) li.push(chats + ' message' + (chats === 1 ? '' : 's') + ' in the chat');
      if (li.length && !sc.shown) sc.shown = Date.now();
      paint(box, bn + (li.length ? '<div class="callout aur-since"><b>Since you were last here</b> <span class="faint small">(' + esc(clockZ(sc.at)) + ')</span><ul class="small">' + li.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul><div class="controls">' + (outbid.length ? '<button type="button" class="btn sm" data-filter="' + (narrow() ? 'mine' : 'out') + '">Show my bids</button>' : '') + '<button type="button" class="btn sm" data-act="seen">Got it</button></div></div>' : ''));
    };
  };
  // alerts with the room closed: a note until this device or the team's email gets them (or "Not now")
  BLOCKS.alerts = function (box) {
    return function (c) {
      var v = c.v, me = c.me, al = AU.al, alOff = me && U.store.get('aur_alhint_' + v.id + '_' + me, false);
      // with short clocks the sounds matter more: there it asks until one of them is on
      var fast = !!AU.shortClocks && AU.shortClocks(v), alNo = al && (al.web.avail || al.mail.avail) && !al.web.on && !al.mail.ok;
      paint(box, me && (fast ? !AU.soundsOn() : alNo) && !alOff && v.status !== 'done'
        ? '<div class="callout aur-alnote">' + ui.icon('bell') + '<span>' + (fast ? '<b>Hear it when you\'re outbid</b>' + (narrow() && v.status === 'live' ? '' : ', when it\'s your turn and in the last 10 seconds.') : '<b>Get told when you\'re outbid,</b> even with the room closed.') + '</span><button type="button" class="btn sm" data-alerts="' + (fast ? 1 : 'closed') + '">' + (fast ? 'Choose sounds' : 'Turn on alerts') + '</button><button type="button" class="btn sm ghost" data-act="alhintoff">Not now</button></div>' : '');
    };
  };
  // turn-by-turn nominations: who's on the clock (and My plan's one line: pages-auctiongame.js)
  BLOCKS.turn = function (box) { return function (c) { paint(box, turnHtml(c.v, c.S, c.me, true) + (AU.planStrip ? AU.planStrip() : '')); }; };

  // ---- who can be put up, by what he did on the ice: no price of ours anywhere here (the owner, December 24: nothing that sways what
  // people spend). [key, words, where it is in a skater's line, in a goalie's, 1 = the lowest first]
  var STATS = [['p', 'Points (goalies: wins)', 1, 1], ['g', 'Goals', 2], ['a', 'Assists', 3], ['sog', 'Shots', 5], ['stp', 'Special-teams points', 6], ['hit', 'Hits', 7], ['blk', 'Blocks', 8], ['tk', 'Takeaways', 9], ['pim', 'Penalty minutes', 4], ['gp', 'Games', 0, 0], ['age', 'Youngest'], ['n', 'Name']];
  var GSTATS = [['p', 'Wins', 1, 1], ['gaa', 'Goals against', 2, 2, 1], ['sv', 'Save %', 3, 3], ['sho', 'Shutouts', 4, 4], ['gp', 'Games', 0, 0], ['age', 'Youngest'], ['n', 'Name']];
  // his line for the season just played (HQ's own season, or the one before it once HQ has moved on to the auction's)
  function lastLine(pid) {
    var p = DP.E && DP.E.byId[pid]; if (!p) return null;
    var moved = AU.v && AU.v.settings.firstSeason === DP.E.YEARS[0], x = moved ? p.s25 : p.ytd; if (!x || !x[0]) return null;
    // (HQ's own line has the league's category there, points by defensemen: a forward's is 0. Here it's everybody's points)
    if (A.sheetPos(p.pos) !== 'G') { x = x.slice(); x[1] = x[2] + x[3]; } return x;
  }
  AU.lastLine = lastLine; AU.byStat = byStat; AU.STATS = STATS; AU.GSTATS = GSTATS;
  AU.lineSeason = function () { return DP.sy(AU.v && AU.v.settings.firstSeason === DP.E.YEARS[0] ? -1 : 0); };
  function sv3(x) { return x == null ? '–' : x.toFixed(3).replace(/^0/, ''); }
  // "55 P · 24 G · 62 GP", "31 W · 2.71 GAA · .908 · 55 GP"; key: the one it's sorted by comes first
  AU.lineTxt = function (pid, key) {
    var x = lastLine(pid), pos = A.sheetPos((AU.pool[pid] || {}).pos || (DP.E.byId[pid] || {}).pos), q; if (!x) return 'no NHL games in ' + AU.lineSeason();
    if (pos === 'G') return x[1] + ' W · ' + (x[2] == null ? '–' : x[2].toFixed(2)) + ' GAA · ' + sv3(x[3]) + (key === 'sho' ? ' · ' + x[4] + ' SHO' : '') + ' · ' + x[0] + ' GP';
    q = STATS.filter(function (s) { return s[0] === key && s[2] > 3; })[0];
    return (q ? x[q[2]] + ' ' + { sog: 'SOG', stp: 'STP', hit: 'Hit', blk: 'Blk', tk: 'Tk', pim: 'PIM' }[key] + ' · ' : '') + x[1] + ' P · ' + x[2] + ' G' + (q ? '' : ' · ' + x[3] + ' A') + ' · ' + x[0] + ' GP';
  };
  // the free players in the order asked for; one with no games last season (or a goalie in a skater's column) goes last, by name
  function byStat(list, key, goalies) {
    var st = (goalies ? GSTATS : STATS).filter(function (s) { return s[0] === key; })[0] || STATS[0], val = {};
    list.forEach(function (p) {
      var x = st[0] === 'n' ? null : st[0] === 'age' ? [p.age] : lastLine(p.id), i = st[0] === 'age' ? 0 : A.sheetPos(p.pos) === 'G' ? st[3] : st[2];
      val[p.id] = x && i != null && x[i] != null ? x[i] : null;
    });
    var up = st[4] || st[0] === 'age' ? 1 : -1;
    return list.slice().sort(function (a, b) { var x = val[a.id], y = val[b.id]; return (x == null) - (y == null) || (x == null ? 0 : up * (x - y)) || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0); });
  }
  // a player in the draft room's column: two lines, one button. The other buttons come up beside it under the mouse and with the
  // keyboard's focus (.adr-nx in app.css); on a touch screen they always stand under him
  function nomRow(p, me, mx, why, o) {
    var nom = why ? '' : '<button class="btn sm" data-nom="' + esc(p.id) + '" aria-label="Nominate ' + esc(p.n) + '">Nominate</button>', q = queueBtn(p.id),
      max = '<button class="btn sm" data-pre="' + esc(p.id) + '" aria-label="' + (mx ? 'Max' : 'Set max') + ' for ' + esc(p.n) + '" title="A max bid that goes in as soon as he\'s nominated">' + (mx ? 'Max' : 'Set max') + '</button>';
    return '<li><span class="aur-pn">' + (me ? star(p.id, p.n) : '') + pl(p.id, p.n) + ' <span class="faint small aur-pos">' + [p.pos, p.nhl, p.age].filter(Boolean).map(esc).join(' · ') + '</span>' + htdTag(p, me, 'tag') + '</span>' +
      '<span class="adr-nb"><span class="small muted">' + esc(AU.lineTxt(p.id, o).replace(/ · /g, ' ').replace(/(\d) (?=[A-Z])/g, '$1\u00a0')) + (mx ? ' <span class="good nw">max ' + fm(mx) + '</span>' : '') + '</span>' +
      (me ? '<span class="aur-pb"><span class="adr-nx">' + (nom ? q : '') + max + '</span>' + (nom || q) + '</span>' : '') + '</span></li>';
  }
  // the same on a phone: two lines, and the buttons under them
  function nomLi(p, me, mx, why, o) {
    return '<li><span class="aur-pn">' + (me ? star(p.id, p.n) : '') + pl(p.id, p.n) + ' <span class="faint small">' + pline(p.id) + '</span>' +
      '<br><span class="small muted">' + esc(AU.lineTxt(p.id, o)) + (mx ? ' · <span class="good">your max ' + fm(mx) + '</span>' : '') + htdTag(p, me) + '</span></span>' +
      (!me ? '' : '<span class="aur-pb">' + (!why ? '<button class="btn sm" data-nom="' + esc(p.id) + '" aria-label="Nominate ' + esc(p.n) + '">Nominate</button>' : '') + '<button class="btn sm" data-pre="' + esc(p.id) + '" aria-label="' + (mx ? 'Max' : 'Set max') + ' for ' + esc(p.n) + '" title="A max bid that goes in as soon as he\'s nominated">' + (mx ? 'Max' : 'Set max') + '</button>' + queueBtn(p.id) + '</span>') + '</li>';
  }
  // a phone's search found nobody who is up: who it was sold to, or the row he has under Nominate
  function notUp(c, q) {
    var v = c.v, S = c.S, me = c.me, max = 5, fit = poolAll().filter(function (p) { return matches(p, q); }), why = me ? A.canNominate(S, me, c.now) : '',
      sold = fit.filter(function (p) { return A.sale(S, p.id); }), free = byStat(fit.filter(function (p) { return A.available(S, p.id); }), 'p'), more = Math.max(0, sold.length - max) + Math.max(0, free.length - max);
    if (!sold.length && !free.length) return '<div class="card muted">Nobody in the pool fits that either.</div>';
    return '<div class="card aur-notup">' + (free.length ? '<h3 class="aur-h3">Not put up yet</h3>' + (why ? '<p class="small muted">' + esc(why) + '.</p>' : '') + '<ul class="aur-pl">' + free.slice(0, max).map(function (p) { return nomLi(p, me, v.my && v.my.maxes[p.id], why, 'p'); }).join('') + '</ul>' : '') +
      (sold.length ? '<h3 class="aur-h3">Sold</h3><ul class="aur-pl">' + sold.slice(0, max).map(function (p) { var d = A.sale(S, p.id); return '<li><span class="aur-pn">' + pl(p.id, p.n) + ' <span class="faint small">' + pline(p.id) + '</span><br><span class="small muted">to ' + esc(d.by === me ? 'you' : tname(d.by)) + ' for ' + fm(d.bid) + (d.to ? ', now with ' + esc(d.to === me ? 'you' : tname(d.to)) : '') + '</span></span></li>'; }).join('') + '</ul>' : '') +
      (more ? '<p class="small faint">' + more + ' more. Type more of the name to narrow it down.</p>' : '') + '</div>';
  }
  BLOCKS.nominate = function (box) {
    var q = '', nom0 = U.vw() <= 600 ? 5 : narrow() ? 10 : 25, nomN = nom0, nomP = '', ord = U.store.get('aur_nomo', '') || 'p', found = 0, foundT = 0;   // found: the players a search leaves, said once the typing stops
    function draw(c) {
      var v = c.v, S = c.S, me = c.me, now = c.now;
      var why = me ? A.canNominate(S, me, now) : AU.me().c ? 'You\'re the commissioner, without a team: the tools put a player up for one' : 'Sign in as your team to put players up';
      if (!me && narrow()) { paint(box, '<h2>Nominate</h2><p class="muted small">' + why + '.</p>'); return; }
      // before the start: when, in this phone's own time (the rules engine says it in UTC)
      if (me && why && v.status === 'setup') why = v.settings.startAt ? 'Nominations open when the auction does: ' + clock(v.settings.startAt) + ' your time' : 'Nominations open when the commissioner starts the auction';
      if (v.status === 'done') { paint(box, '<h2>Nominate</h2><p class="small muted">The auction is over.</p>'); return; }
      if (poolOut(v, S)) { paint(box, '<h2>Nominate</h2><p class="small muted">' + POOLOUT + '.</p>'); return; }
      // (Yours: off your own roster, or with your hometown discount. No button once none of them is left)
      var free = poolAll().filter(function (p) { return A.available(S, p.id); }), isYours = function (p) { return !!me && (p.from === me || p.htd === me); }, yours = free.some(isYours);
      if (nomP === 'Y' && !yours) nomP = '';
      var ql = q.trim().toLowerCase(), fit = !ql ? free : free.filter(function (p) { return matches(p, ql); }), G = nomP === 'G', opts = G ? GSTATS : STATS, o = opts.some(function (s) { return s[0] === ord; }) ? ord : 'p';
      var list = byStat(fit.filter(function (p) { return !nomP || (nomP === 'Y' ? isYours(p) : A.sheetPos(p.pos) === nomP); }), o, G);
      found = list.length;
      // (the boxes are made once: a new one closes an iPhone's keyboard; what's around them is drawn)
      if (!U.qs('#aur-q', box)) box.innerHTML = '<h2>Nominate</h2><div id="aur-nomw"></div><input type="search" id="aur-q" placeholder="Name, team or position" aria-label="Find a player to nominate" autocomplete="off">' +
        '<div class="aur-nomf" role="group" aria-label="Which players, and in what order"><span id="aur-nomb"></span><span id="aur-nomo"></span></div><div id="aur-nomp"></div>';
      var qi = U.qs('#aur-q', box); if (qi.value !== q) qi.value = q;
      paint(U.qs('#aur-nomw', box), why ? '<p class="small ' + (me && v.status === 'live' ? 'warn' : 'muted') + '">' + esc(why) + '.</p>' : '<p class="small good">You can put a player up now' + (v.settings.nomMode === 'tokens' ? ' (' + (v.tok[me] || 0) + ' left' + (v.fs && (v.paused ? v.paused.at : now) - v.fs >= 36e5 ? ', free for ' + freeFor(v, v.fs) : '') + ')' : '') + '.</p>');
      paint(U.qs('#aur-nomb', box), [['F', 'Forwards'], ['D', 'Defensemen'], ['G', 'Goalies']].concat(yours ? [['Y', 'Free agents from your own team']] : []).map(function (x) { return '<button type="button" class="btn sm' + (nomP === x[0] ? ' on' : '') + '" data-nomp="' + x[0] + '" aria-pressed="' + (nomP === x[0]) + '" title="' + x[1] + ' only" aria-label="' + (x[0] === 'Y' ? 'Yours: free agents from your own team only' : x[1] + ' only') + '">' + (x[0] === 'Y' ? 'Yours' : x[0]) + '</button>'; }).join(''));
      paint(U.qs('#aur-nomo', box), '<select data-nomo="1" aria-label="Order of the list, by ' + esc(AU.lineSeason()) + ' numbers">' + opts.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === o ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>');
      paint(U.qs('#aur-nomp', box), '<ul class="aur-pl">' + list.slice(0, nomN).map(function (p) {
          var mx = v.my && v.my.maxes[p.id];
          return (narrow() ? nomLi : nomRow)(p, me, mx, why, o);
        }).join('') + '</ul>' + (list.length > nomN ? '<p class="small faint"><button type="button" class="btn sm ghost" data-act="nommore">Show more</button> ' + (list.length - nomN) + ' more, or type to narrow</p>' : !list.length ? '<p class="small muted">No available player matches' + (fit.length ? ' with these filters. <button type="button" class="linkbtn" data-act="nomall">Show the ' + (fit.length === 1 ? 'one' : fit.length) + ' without them</button>' : '.') + '</p>' : '') +
        '<p class="small faint aur-nomn">Numbers: ' + esc(AU.lineSeason()) + ', NHL.' + (!narrow() && v.settings.htdPct ? ' A badge, or a green ' + ui.icon('home') + ' for you: that team pays ' + v.settings.htdPct + '% less (hometown discount).' : '') + '</p>');
    }
    var again = function () { var c = AU.ctx(); if (c) draw(c); };
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
      if (d.act === 'nommore') { nomN += 25; again(); }
      else if (d.nomp || d.act === 'nomall') { nomP = d.act === 'nomall' || nomP === d.nomp ? '' : d.nomp; nomN = nom0; again(); }
    });
    box.addEventListener('change', function (e) { if (e.target.dataset.nomo) { ord = e.target.value; U.store.set('aur_nomo', ord); nomN = nom0; again(); } });
    box.addEventListener('input', function (e) { if (e.target.id !== 'aur-q') return; q = e.target.value; nomN = nom0; again(); clearTimeout(foundT); foundT = setTimeout(function () { if (q && box.isConnected) U.say(found ? plural(found, 'player') + ' found' : 'No available player matches'); }, 900); });
    AU.nomDone = function () { if (q && box.isConnected) { q = ''; nomN = nom0; again(); } };
    return draw;
  };
  BLOCKS.queue = function (box) { return function (c) { var h = c.me ? queueHtml(c.S, c.v, c.me) : ''; paint(box, h); box.hidden = !h; }; };
  // ---- this team on a phone: money, won, trades, its list and its waiting maxes. With list, only those last two (a wide screen has the
  // rest on the roster's side)
  function mineBlock(box, list) {
    // on a phone the roster next season stands between the money and the rest: a picture of its spots (auction-roster.js), which keeps itself up to date
    var P = null, SHUT = 'aur_nr_shut';
    function parts() {
      if (P && P[0].parentNode === box) return P; box.innerHTML = '<div></div><details class="aur-ros"' + (U.store.get(SHUT, 0) ? '' : ' open') + '><summary>Roster next season</summary><div></div></details><div></div>'; P = [].slice.call(box.children);
      P[1].addEventListener('toggle', function () { U.store.set(SHUT, P[1].open ? 0 : 1); }); P.nr = DP.nextRoster.mount(P[1].lastChild, AU.nrOpts({ key: 'phone', slim: function (mine) { return mine; } })); return P;
    }
    return function (c) {
      var S = c.S, v = c.v, me = c.me, top = '';
      if (!me) { P = null; paint(box, ''); box.hidden = true; return; }
      box.hidden = false;
      var won = v.done.filter(function (d) { return A.holder(d) === me && !d.ret && !d.void; }), maxes = v.my ? v.my.maxes : {};
      var pre = Object.keys(maxes).filter(function (pid) { return !A.openLot(S, pid) && !A.sale(S, pid); });
      var h = list ? '' : '<h2>My team</h2><ul class="aur-nums aur-nar">' + moneyBits(S, v, me).map(function (x) { return '<li><span class="muted">' + x[0] + '</span> <span>' + x[1] + '</span></li>'; }).join('') + '</ul>' + keptTxt(S, v, me) + (A.capsOn(S) && T(me).cap ? '<p class="aur-nar"><a class="btn" href="#/auction-teams?team=' + encodeURIComponent(me) + '">My cap, season by season</a>' + (AU.planLine ? ' <a class="btn" href="#/auction-plan">My plan</a>' : '') + '</p>' : ''); if (!list) { top = h; h = ''; } h += list ? '' : (won.length ? '<h3 class="aur-h3">Won</h3><div class="tbl-wrap"><table class="t aur-tt"><tbody>' + won.map(function (d) {
        return '<tr><td><b>' + esc(pn(d.pid)) + '</b>' + (d.to ? ' <span class="faint small">in a trade</span>' : '') + '</td><td class="num">' + fm(d.pay) + '</td><td class="num">' + years(d.term) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="small muted">No players won yet.</p>');
      // the trades the commissioner entered for this team: who came and who went (they were only on the cap sheet)
      var tr = A.tradesOn(S).filter(function (x) { return x.t.indexOf(me) >= 0; }).reverse();
      if (tr.length && !list) h += '<h3 class="aur-h3">Trades</h3><ul class="aur-pl" id="aur-mytr">' + tr.map(function (x) {
        var i = x.t.indexOf(me), got = A.tradeSide(S, x, 1 - i), gave = A.tradeSide(S, x, i);
        return '<li><span class="aur-pn">With <b>' + esc(tname(x.t[1 - i])) + '</b> <span class="faint small">' + esc(when(x.at)) + '</span><br><span class="small">' + [got ? 'You got <b>' + esc(got) + '</b>' : '', gave ? 'You gave <b>' + esc(gave) + '</b>' : '', x.note ? 'Also: ' + esc(x.note) : ''].filter(Boolean).join('<br>') + '</span></span></li>';
      }).join('') + '</ul>';
      // ★ my list: up now first (with the price and who leads), then not put up yet, then sold (to whom, for what), each by name
      var w = AU.want(), wl = Object.keys(w).filter(function (pid) { return S.pool[pid]; });
      var wr = function (pid) { return A.openLot(S, pid) ? 0 : A.sale(S, pid) ? 2 : 1; };
      wl.sort(function (a, b) { return wr(a) - wr(b) || (pn(a) < pn(b) ? -1 : 1); });
      h += '<h3 class="aur-h3">★ My list</h3>' + (wl.length ? '<ul class="aur-pl aur-want">' + wl.map(function (pid) {
        var L = A.openLot(S, pid), d = A.sale(S, pid), st;
        if (L) st = (L.by === me ? '<span class="good">up: ' + fm(L.bid) + ', you lead</span>' : '<span>up: ' + fm(L.bid) + ', ' + esc(tname(L.by)) + '</span>') + ' <span class="faint">· closes ' + esc(clockZ(L.ends)) + '</span>';
        else if (d) st = '<span class="faint">sold to ' + esc(d.by === me ? 'you' : tname(d.by)) + ', ' + fm(d.bid) + (d.to ? ', now with ' + esc(d.to === me ? 'you' : tname(d.to)) : '') + '</span>';
        else st = '<span class="muted">not put up yet' + (maxes[pid] ? ' · <span class="good">your max ' + fm(maxes[pid]) + '</span>' : '') + '</span>';
        return '<li' + (d ? ' class="faint"' : '') + '><span class="aur-pn">' + star(pid) + pl(pid) + (d ? '' : ' ' + DP.bigOne.bell(pid, pn(pid), { small: true })) + '<br><span class="small">' + st + '</span></span>' +
          (!L && !d && v.status !== 'done' ? '<span class="aur-pb">' + (!A.canNominate(S, me, AU.now()) ? '<button class="btn sm" data-nom="' + esc(pid) + '" aria-label="Nominate ' + esc(pn(pid)) + '">Nominate</button>' : '') + queueBtn(pid) + '</span>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="small muted">Tap ☆ by a player (in Nominate, or on his card) to follow him here' + (AU.conn && AU.conn.mode === 'server' ? ' and get told when he\'s put up' : '') + '.</p>');
      var rm = A.room(S, me);
      if (pre.length) {
        h += '<h3 class="aur-h3">Max bids waiting for a nomination</h3><ul class="aur-pl">' + pre.map(function (pid) {
          return '<li><span class="aur-pn">' + esc(pn(pid)) + ' <span class="num">' + fm(maxes[pid]) + '</span></span><span class="aur-pb"><button class="btn sm" data-pre="' + esc(pid) + '">Change</button></span></li>';
        }).join('') + '</ul>';
        // if every one of them won at its max: each max is checked against the room when it bids, so ones past the
        // money just stop bidding (the first ones put up get it)
        if (pre.length > 1 && rm) {
          var mx = pre.reduce(function (sum, pid) { return sum + A.payFor(S, me, pid, maxes[pid]); }, 0), mOver = mx > rm.money || pre.length > rm.spotsLeft;
          h += '<p class="small ' + (mOver ? 'warn' : 'muted') + '" id="aur-mcost">All ' + pre.length + ' at their max: ' + fm(mx) + ' of the ' + fm(Math.max(0, rm.money)) + ' you have left' + (mx > rm.money ? ' (' + fm(mx - rm.money) + ' over)' : '') +
            (pre.length > rm.spotsLeft ? ', and more players than your ' + rm.spotsLeft + ' open spots' : '') + (mOver ? '. A max only bids what you can afford when he\'s up, so the first ones put up take the money.' : '.') + '</p>';
        }
      }
      if (!list && AU.conn && AU.conn.mode === 'server') h += '<p class="small muted aur-acc">Signed in as ' + esc(tname(me)) + (AU.isCm() ? ', with the commissioner tools' : '') + '. <a href="#/auction-setup">Password, other devices or sign out</a>' + (AU.isCm() ? '' : '. Running the auction? <a href="#/auction-admin">Commissioner page</a>') + '</p>';   // (that page is out of the menu once you're in)
      if (list) { paint(box, h); return; } parts(); paint(P[0], top); P.nr(S); paint(P[2], h);
    };
  }
  BLOCKS.mine = function (box) { return mineBlock(box, false); };
  BLOCKS.list = function (box) { return mineBlock(box, true); };
  // ---- the last sales, what happened, the chat. n: how many lines
  BLOCKS.sold = function (box, n) {
    return function (c) {
      var sold = c.v.done.filter(function (d) { return !d.ret && !d.void; }).slice(-(n || 8)).reverse();
      paint(box, sold.length ? '<h2 class="aur-h">Just sold</h2><div class="card"><ul class="aur-sold">' + sold.map(function (d) {
        return '<li>' + badge(d.by) + '<b>' + esc(pn(d.pid)) + '</b> <span class="faint"' + tm(d.by) + '>' + esc(tname(d.by)) + '</span> <span class="num">' + fm(d.bid) + (d.htd ? ' → pays ' + fm(d.pay) : '') + ' · ' + years(d.term) + '</span></li>';
      }).join('') + '</ul><a href="#/auction-results" class="small">Everybody sold so far</a></div>' : '');
    };
  };
  var CHATBOX = '<form class="aur-chat" data-form="chat"><input type="text" data-keep="chat" maxlength="500" placeholder="Message to everyone" aria-label="Chat message"><button class="btn sm">Send</button></form>';
  // the message being typed, for this auction and this team: the room is laid out anew when a phone is turned or a window is made wider
  var draft = {};
  function drafter() { return AU.v.id + ' ' + (AU.me().t || ''); }
  // which: '' both in one list (a phone), 'act' without the messages, 'chat' only them and the commissioner's
  function feedBlock(box, which, n) {
    return function (c) {
      var rows = [], i, e; for (i = AU.log.length - 1; i >= 0 && rows.length < n; i--) { e = AU.log[i]; if (!which || (which === 'chat') === (e.k === 'chat' || e.k === 'note')) rows.push(e); }
      // (the box you type in is made once and never drawn again: a new one closes an iPhone's keyboard, and drops a letter with
      // an accent half typed. The same in Nominate)
      if (!U.qs('.aur-feedp', box)) {
        box.innerHTML = '<h2>' + (which === 'act' ? 'Activity' : which ? 'Chat' : 'Activity & chat') + ' <span class="faint small aur-tz">times in ' + esc(zone()) + '</span></h2>' + (which !== 'act' && (c.me || AU.me().c) ? CHATBOX : '') + '<div class="aur-feedp"' + (which === 'chat' ? '' : ' id="aur-feedp"') + '></div>';
        var ci = U.qs('[data-keep=chat]', box); if (ci) { ci.addEventListener('input', function () { draft = { of: drafter(), x: ci.value }; }); if (draft.x && draft.of === drafter()) ci.value = draft.x; }
      }
      // (it scrolls, so a keyboard can reach it)
      paintRows(U.qs('.aur-feedp', box), 'ol', '<ol class="aur-feed"' + (which === 'chat' ? '' : ' id="aur-feedl"') + ' tabindex="0" aria-label="' + (which === 'chat' ? 'Messages' : 'Latest activity') + ', newest first">', rows.map(function (e) { return [e.s, feedRow(e, false, true)]; }), '</ol>' + (which === 'chat' ? rows.length ? '' : '<p class="small muted">No messages yet.</p>' : '<a href="#/auction-log" class="small">Every bid</a>'));
    };
  }
  BLOCKS.feed = function (box) { return feedBlock(box, '', 60); };
  BLOCKS.activity = function (box) { return feedBlock(box, 'act', 150); };
  BLOCKS.chat = function (box) { return feedBlock(box, 'chat', 150); };

  // what the room's buttons and boxes do, in whatever layout they stand. R: { draw: the whole room again, filter: which players to show }
  function roomEvents(el, R) {
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button, a'); if (!b || !el.contains(b)) return;
      var d = b.dataset, v = AU.v;
      if (d.act === 'hid') { AU.hidOpen = !AU.hidOpen; AU.lotSig = null; R.draw(); return; }
      if (d.unhide) { AU.hideToggle(d.unhide, false); return; }
      if (d.upp) { upSet('p', upf.p === d.upp ? '' : d.upp); R.draw(); return; }
      if (d.upo) { upSet('o', upf.o === 'bid' ? 'pos' : upf.o === 'pos' ? '' : 'bid'); R.draw(); return; }
      if (d.filter) { R.filter(d.filter, b); return; }
      if (d.bidm) { bidModal(d.bidm); return; }
      if (d.quick) { quickBid(d.quick, +d.amt, b); return; }
      if (d.act === 'botseen') { AU.conn.bot.seen = 1; saveConn(); R.draw(); return; }
      if (d.act === 'seen') { AU.seenSet(); AU.since = { off: 1, id: v && seenKey(v) }; R.draw(); return; }
      if (d.nom) { nominateModal(d.nom); return; }
      if (queueClick(b)) return;
      if (d.pre) { maxModal(d.pre); return; }
      if (d.want) { var on = AU.wantToggle(d.want); U.toast(on ? '★ ' + pn(d.want) + ' is on your list (under ' + (narrow() ? 'My team' : 'Queue & list') + ')' : pn(d.want) + ' is off your list', 3000); return; }
      if (d.hist) { lotHistory(d.hist); return; }
      if (d.act === 'qtidy') { var qs0 = AU.state(), q0 = AU.queue(); AU.queueSet(q0.items.filter(function (i) { return A.available(qs0, i.pid); }), q0.on, null, b); return; }
      if (d.act === 'pass') { sure('Pass your turn to nominate?', 'Pass', function () { act({ type: 'pass' }, 'Passed', b); }); return; }
      if (d.act === 'alhintoff') { var mt = AU.me().t; if (v && mt) U.store.set('aur_alhint_' + v.id + '_' + mt, true); R.draw(); return; }
      if (v && d.act === 'nomhelp') { e.preventDefault(); var qi = U.qs('#aur-q', el); if (qi) qi.focus(); }
    });
    el.addEventListener('change', function (e) {
      if (e.target.id !== 'aur-qon') return;
      var on = e.target.value, S = AU.state(), v = AU.v, me = AU.me().t, q = AU.queue(), first = q.items.filter(function (i) { return A.available(S, i.pid); })[0];
      var set = function () { AU.queueSet(AU.queue().items, on, on ? 'The room puts them up for you, in this order' : 'Off: the queue is just a list'); };
      if (on === 'now' && first && v.status === 'live' && !v.paused && !A.canNominate(S, me, AU.now())) { e.target.value = q.on; upNow(first.pid, first.amt || v.settings.minBid, set, 'Turn the queue on'); } else set();
    });
    el.addEventListener('submit', function (e) {
      var f = e.target, d = f.dataset; if (!d.form) return; e.preventDefault();
      if (d.form === 'chat') {
        var ci = U.qs('input', f), said = ci.value, txt = said.trim(); if (!txt) return;
        act({ type: 'chat', text: txt }, null, U.qs('button', f)).then(function (r) { if (r.ok) { if (draft.x === said) draft = {}; clearKeep(document, 'chat', said); } });
      }
    });
  }

  // ---- the room on a phone or a small tablet: one part at a time, picked in the bar at its foot
  AU.PHONE = [['since', 'since'], ['turn', 'turn'], ['alhint', 'alerts'], ['done', 'sold'], ['nom', 'nominate'], ['queue', 'queue'], ['mine', 'mine'], ['feed', 'feed']];   // [where: #aur-…, which block]
  function phoneRoom(el, hsh) {
    if (/^(all|mine|list|lead)$/.test(hsh.q.show || '')) { AU.filter = hsh.q.show; if (upf.p) upSet('p', ''); }
    // a plain link to the room is to the players; the part shown is in the address, so Back and a reload come back to it
    AU.sec = hsh.q.nom ? 'nom' : /^(bids|nom|team|chat)$/.test(hsh.q.s || '') ? hsh.q.s : 'bids';
    el.innerHTML = pageHead('🔨 Auction room') +
      '<div class="aur" data-sec="' + (AU.sec || 'bids') + '"><div class="aur-main"><div id="aur-since"></div><div id="aur-turn"></div><div id="aur-alhint"></div><div id="aur-filter"></div><div id="aur-find" hidden><input type="search" id="aur-upq" placeholder="Name, team or position" aria-label="Find a player who is up" autocomplete="off" enterkeyhint="search"><button type="button" class="btn sm ghost" data-act="findx" aria-label="Close the search">✕</button><p class="small muted"></p></div><div id="aur-lots"></div><div id="aur-done"></div><p class="aur-tv aur-noprint"><a class="btn sm ghost" href="#/auction-board">' + ui.icon('screen') + ' Board for a second screen</a></p></div>' +
      '<aside class="aur-side"><div class="card" id="aur-nom"></div><div class="card" id="aur-queue"></div><div class="card" id="aur-mine"></div><div class="card" id="aur-feed"></div><div id="aur-try"></div></aside></div>';
    AU.lotSig = null; upq = null; var tryAt = null, B = {}, fbx = U.qs('#aur-find', el), fin = U.qs('#aur-upq', el), foundT = 0; /* (the box is made once: a new one shuts the phone's keyboard) */ AU.PHONE.forEach(function (x) { B[x[0]] = BLOCKS[x[1]](U.qs('#aur-' + x[0], el)); });
    if (AU.filter && !/^(all|mine|list|lead)$/.test(AU.filter)) AU.filter = 'all';   // (a wide screen has more of them)
    function draw() {
      paint(U.qs('#aur-bar', el), barHtml());
      var c = AU.ctx(), cards = U.qsa('.aur-side .card', el);
      if (!c) { ['#aur-turn', '#aur-filter', '#aur-lots', '#aur-done', '#aur-nom', '#aur-queue', '#aur-mine', '#aur-feed', '#aur-since', '#aur-alhint', '#aur-try'].forEach(function (s) { U.qs(s, el).innerHTML = ''; }); cards.forEach(function (x) { x.hidden = true; }); fbx.hidden = true; return; }
      var v = c.v, S = c.S, me = c.me, now = c.now;
      cards.forEach(function (x) { x.hidden = false; }); U.qs('.aur-tv', el).hidden = false;
      B.turn(c);
      // the lots
      // (a search is among everybody who is up: the buttons above it, and who is hidden, wait until it's over)
      var big = bigOn() && v.status === 'live', find = !big && v.status !== 'done' && (v.lots.length > 6 || upq !== null), ql = find && upq ? upq.trim().toLowerCase() : '';
      var f = me && !ql ? AU.filter || 'all' : 'all', isIn = function (k) { return function (L) { return AU.FILT[k](L, c); }; };
      var lots = AU.order(v).filter(isIn(f)), many = !!me && v.lots.length > 6, pos = many && !ql && POSN[upf.p] ? upf.p : '', inAll, hid = {}, away;
      if (ql) lots = lots.filter(function (L) { return matches(AU.pool[L.pid] || { n: L.pid }, ql); });
      else lots.forEach(function (L) { if (AU.isHid(v, L, me)) hid[L.id] = 1; });
      inAll = lots.filter(function (L) { return !hid[L.id]; }).length;
      if (pos) lots = lots.filter(function (L) { return upPos(L) === pos; });
      if (many) lots = upSort(lots, upf.o);
      away = lots.filter(function (L) { return hid[L.id]; }); lots = lots.filter(function (L) { return !hid[L.id]; });
      U.qs('.aur', el).classList.toggle('aur-isbig', big);
      var fb = U.qs('#aur-filter', el), fk = fb._pk;
      paint(fb, v.status === 'done' || big ? '' : '<div class="aur-filter"><h2 class="aur-h">Up for bids <span class="faint">(' + v.lots.length + ')</span></h2>' + (me && v.lots.length ? ui.moreRow('<div class="aur-chips" role="group" aria-label="Which players to show">' + (find ? '<button type="button" class="btn sm aur-findb' + (upq !== null ? ' on' : '') + '" data-act="find" aria-expanded="' + (upq !== null) + '" aria-label="Find a player who is up" title="Find a player who is up">' + ui.icon('search') + '</button>' : '') + (v.status === 'live' ? '<button type="button" class="btn sm aur-bigin" data-act="big">' + ui.icon('gavel') + ' Big buttons</button>' : '') + ['all', 'mine', 'lead', 'list'].map(function (k) {
        var n = v.lots.filter(isIn(k)).length, on = f === k, no = k === 'mine' ? v.lots.filter(function (L) { return AU.FILT.mine(L, c) && !AU.FILT.lead(L, c); }).length : 0;
        return '<button type="button" class="btn sm' + (on ? ' on' : '') + '" data-filter="' + k + '" aria-pressed="' + on + '">' + { all: 'All', mine: 'My bids', lead: 'Leading', list: 'My list' }[k] + (n && k !== 'all' ? ' <span class="faint">' + n + '</span>' : '') + (no ? ' <span class="bad">' + no + ' outbid</span>' : '') + '</button>';
      }).join('') + (many ? Object.keys(POSN).map(function (k) { return '<button type="button" class="btn sm' + (pos === k ? ' on' : '') + '" data-upp="' + k + '" aria-pressed="' + (pos === k) + '" aria-label="Only ' + POSN[k] + '">' + k + '</button>'; }).join('') +
        '<button type="button" class="btn sm" data-upo="1" title="Tap for another order">' + ui.icon('updown') + ' ' + ({ bid: 'Highest bid first', pos: 'By position' }[upf.o] || (AU.still(v) ? 'As put up' : 'Ending soonest')) + '</button>' : '') + '</div>', 'pj aur-chr') : '') +
        (pos ? '<p class="small muted aur-upl">Only ' + POSN[pos] + ': ' + lots.length + ' of ' + inAll + '. <button type="button" class="linkbtn" data-upp="' + pos + '">Show every position</button></p>' : '') + '</div>');
      fbx.hidden = !(find && (upq !== null || !me)); U.qs('.btn', fbx).hidden = !me && !upq;   // (without a team there is no row of buttons to open it from: it's always there)
      if (fin.value !== (upq || '')) fin.value = upq || '';
      paint(U.qs('p', fbx), !ql ? '' : lots.length ? lots.length + ' of ' + v.lots.length + ' who are up' : '<b>Nobody who\'s up</b> fits "' + esc(upq.trim()) + '"');
      var fresh = fb._pk !== fk && U.qs('.aur-chips', fb), bl = big ? bigLot(S, v, me) : null;
      guard(S, (big ? bl ? [bl] : [] : AU.hidOpen ? lots.concat(away) : lots).map(function (L, i) { return [L, big ? 'b' : i]; }));
      B.since(c); B.alhint(c);
      var lh = '', list = null, post = '';
      if (!sees('bids')) lh = '';
      else if (bl) lh += bigHtml(S, v, bl, me, now);
      else if (!v.lots.length) lh += (big ? '<p class="aur-bigt"><button type="button" class="btn sm" data-act="big">Full room</button></p>' : '') + '<div class="card muted">' + nobodyUp(c) + '</div>';
      else if (ql && !lots.length) lh += notUp(c, ql);
      else if (!lots.length) lh += away.length && !(pos && inAll) ? '<div class="card muted">Everybody here is hidden.</div>' : pos && inAll ? '<div class="card muted">No ' + POSN[pos] + ' here right now.</div>' : '<div class="card muted">' + { mine: 'You haven\'t bid on anyone who\'s up now.', lead: 'You aren\'t leading on anyone right now.', list: 'Nobody on your list is up. Tap ☆ by a player to put him on it.' }[f] + ' <button class="btn sm" data-filter="all">Show all</button></div>';
      else list = lots.map(function (L) { return [L.id, lotCard(S, v, L, me, now, !!ql && AU.isHid(v, L, me))]; });
      if (away.length && !bl && sees('bids')) post = '<p class="aur-hidn"><button type="button" class="linkbtn" data-act="hid" aria-expanded="' + !!AU.hidOpen + '">' + away.length + ' hidden, ' + (AU.hidOpen ? 'put away' : 'show') + '</button></p>' +
        (AU.hidOpen ? '<div class="aur-lots">' + away.map(function (L) { return lotCard(S, v, L, me, now, true); }).join('') + '</div>' : '');
      if (list) paintRows(U.qs('#aur-lots', el), '.aur-lots', '<div class="aur-lots">', list, '</div>' + post); else if (sees('bids')) paint(U.qs('#aur-lots', el), lh + post);
      if (sees('bids')) B.done(c);
      if (sees('nom')) { B.nom(c); B.queue(c); }
      if (sees('team')) B.mine(c);
      if (sees('chat')) B.feed(c);
      if (AU.tryHtml) { var tb = U.qs('#aur-try', el); if (tryAt === null) { tryAt = AU.tryFirst(v); if (tryAt) U.qs('.aur-main', el).insertBefore(tb, U.qs('#aur-filter', el)); } paint(tb, AU.tryHtml(v)); }   // (its place is chosen once, so nothing jumps under a thumb)
      fade(el);
      // what has to look where things stand on the screen: in the page's next frame, laid out once, not in the middle of the drawing.
      // The last ten seconds' marks (pages-auctionnight.js) on the cards just drawn, and the arrow while there are more buttons to the side
      soon(function () { if (AU.nightMark) AU.nightMark(); if (fresh && document.contains(fresh)) DP.rowFade(fresh); });
    }
    // it shows one part of the room at a time (the bar at its foot): the others are drawn when they're opened, not at every bid
    function sees(k) { return (AU.sec || 'bids') === k; }
    // the part it shows, each where you left it
    var secY = {};
    function section(k) {
      var box = U.qs('.aur', el), was = AU.sec || 'bids'; if (was === k) { window.scrollTo(0, 0); return; }
      secY[was] = window.scrollY; AU.sec = k; box.dataset.sec = k; draw(); try { history.replaceState(U.entry(), '', '#/auction-room' + (k === 'bids' ? '' : '?s=' + k)); } catch (e) { /* (Safari: a hundred in ten seconds) */ } drawTabs(); window.scrollTo(0, secY[k] || 0);
    }
    AU.alertsOnce(function () { if (document.contains(el)) draw(); });
    draw(); live(el, draw);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button, a'); if (!b || !el.contains(b)) return; var d = b.dataset;
      if (d.sec) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); section(d.sec); }
      else if (d.bigl) { AU.bigLid = d.bigl; AU.lotSig = null; draw(); }
      else if (d.act === 'big') { bigSet(!bigOn()); draw(); window.scrollTo(0, 0); }
      else if (d.act === 'find' || d.act === 'findx') { upq = d.act === 'find' && upq === null ? '' : null; AU.lotSig = null; draw(); if (upq === '') fin.focus(); }
      else if ((d.filter || d.upp) && upq) { if (d.upp) upSet('p', ''); upq = null; }   // (one of the buttons above it ends the search)
    });
    fin.addEventListener('input', function () {
      upq = fin.value; AU.lotSig = null; draw(); clearTimeout(foundT);
      foundT = setTimeout(function () { var p = U.qs('p', fbx); if (upq && fbx.isConnected && !fbx.hidden) U.say(p.textContent); }, 900);
    });
    fin.addEventListener('keydown', function (e) { if (e.key === 'Enter') fin.blur(); });   // (the list is there already: the keyboard goes away)
    roomEvents(el, { draw: draw, filter: function (k, b) { var far = b.closest('.aur-since'); AU.filter = k; if (upf.p && far) upSet('p', ''); AU.lotSig = null; draw(); if (far) U.qs('#aur-filter', el).scrollIntoView({ block: 'start' }); } });
    if (hsh.q.nom) setTimeout(function () { var qi = U.qs('#aur-q', el); if (qi) { qi.focus(); qi.scrollIntoView({ block: 'center' }); } }, 50);
  }
  // an alert about one player was tapped (?lot=, from the auction server's alerts.js): the room, with his card open on it. With thirty players up he had to be
  // looked for. Only once the room is up to date, and not when that takes so long that a thumb is on something else by then. The address forgets it: a reload
  // or Back doesn't open him again, and the next alert about him does
  function fromAlert(el, id) {
    var t0 = Date.now(); try { history.replaceState(U.entry(), '', '#/auction-room'); } catch (e) { /* (Safari: a hundred in ten seconds) */ }
    var go = function () {
      if (!document.contains(el) || Date.now() - t0 > 8000) return false;
      if (!AU.v || !AU.me().t || !AU.current()) return;
      var L = lotOf(id) || AU.v.done.filter(function (d) { return d.id === id; }).pop(); if (L && !U.qs('#modal-bg.open')) AU.card(L.pid);
      return false;
    };
    setTimeout(function () { if (go() === undefined) AU.on(go); }, 0);
  }
  // the tour's code comes with its first start, like the site's own tour (pages-tour.js)
  DP.showRoom = function (k, admin) {   // admin: the commissioner's
    var late = setTimeout(function () { U.toast('One moment: the tour is on its way', 4000); }, 600);
    DP.loadPart('show', function (ok) { clearTimeout(late); if (!ok || !DP.auctionTour) U.toast('The tour couldn\'t be loaded. Check your connection and try again.', 5000); else if (location.hash.indexOf('#/auction-' + (admin ? 'admin' : 'room')) === 0) DP.auctionTour(k, admin); });
  };
  // ... started by its link, ?show=1, which the address then forgets
  function tourLink(hsh, admin) {
    if (!hsh || hsh.q.show !== '1') return;
    delete hsh.q.show; try { history.replaceState(history.state, '', location.hash.replace(/([?&])show=1&?/, '$1').replace(/[?&]$/, '')); } catch (e) { /* it opens all the same */ } setTimeout(function () { DP.showRoom(0, admin); }, 0);
  }
  DP.pages['auction-room'] = {
    title: 'Auction room',
    render: function (el, hsh) {
      tourLink(hsh);
      ensureStarted(); (narrow() ? phoneRoom : AU.wideRoom)(el, hsh); if (hsh.q.lot) fromAlert(el, hsh.q.lot);
      // a phone turned on its side, a window made narrow: the other room
      if (MQ.addEventListener) { var mq = function () { MQ.removeEventListener('change', mq); if (document.contains(el)) DP.render(); }; MQ.addEventListener('change', mq); }
    }
  };
  // who pays less for him: '' for nobody
  function htdTag(p, me, short) {
    var pc = AU.v.settings.htdPct, mine = p.htd === me; if (!p.htd || !pc) return '';
    // short: in a table, where a phone has room for the team's badge, not its name (.aur-best in app.css)
    // 'tag': in the draft room's column, where a player has two lines: that team's badge, a green house for your own
    if (short === 'tag') return ' <span class="aur-htd tag' + (mine ? ' good' : '') + '" title="' + esc(mine ? 'Hometown discount: you\'d pay ' + pc + '% less' : 'Hometown discount: ' + tname(p.htd) + ' would pay ' + pc + '% less') + '">' + (mine ? ui.icon('home') : badge(p.htd)) + '<span class="sr-only"> ' + (mine ? 'you' : '') + ' ' + pc + '% off</span></span>';
    var x = short ? (mine ? pc + '% off for you' : badge(p.htd) + '<span class="hn">' + esc(tname(p.htd)) + ': </span>' + pc + '% off') : (mine ? 'Hometown discount: you\'d pay ' : esc(tname(p.htd)) + ' would pay ') + pc + '% less';
    return ' <span class="aur-htd' + (mine ? ' good' : '') + '"' + (short ? ' title="Hometown discount"' : '') + '>' + ui.icon('home') + ' ' + x + '</span>';
  }
  // your max on a card: green while it can bid (or leads), amber while it waits for money or a spot, red once somebody went over it
  var HELD = ' Your max bids again by itself once it can, while he\'s up.';
  // (over what the team can bid on him, cap: it says where it stops. "Your max: $60.0M" stood there with $15.0M to spend. A trade can put
  // the limit under the bid that leads, too: next, the lowest one that would top it, is then out of reach)
  function maxLine(mx, on, held, cap, next, by) {
    var stop = maxStop(mx, cap, next);
    return '<span class="' + (held ? 'warn' : on ? 'good' : 'bad') + '">Your max: <b>' + fm(mx) + '</b>' + (held ? ', waiting' : on ? stop && ' <span class="warn">(' + stop + ')</span>' : ' was topped') + '</span>' + (by ? ' <span class="faint">set by the commissioner</span>' : '');
  }
  function lotCard(S, v, L, me, now, hid) {
    var set = v.settings, p = AU.pool[L.pid] || { n: L.pid }, lead = L.by === me, term = A.term(S, L.bid), mx = me ? myMax(v, L, me) : 0;
    var htd = p.htd, pay = A.payFor(S, L.by, L.pid, L.bid), next = A.nextBid(S, L), cap = me ? A.capFor(S, me, L.pid) : 0, closed = !v.paused && L.ends <= now;   // (paused, his time stands still however long it lasts)
    // overnight: the clock is stopped until morning, and with bids closed overnight so are the Bid buttons
    var night = v.status === 'live' && A.asleep(set, now), shut = shutTxt(v, now), out = !!me && !lead && (!!mx || myTop(L, me) > 0), can = !lead && !shut && cap >= next;
    // an orange Bid button is on the players you're after: outbid on him, he's on your plan (and not past the price you
    // stop at) or your list. A full roster has none (the line at the top says why)
    var plan = me && AU.planLine ? AU.planLine(S, L) : '', want = plan.indexOf('aur-gpc bad') < 0 && (out || !!plan || !!(me && AU.want()[L.pid])), full = !!me && !lead && A.room(S, me).spotsLeft < 1;
    // the edge says only how you stand: green you lead, red you've been outbid (it was the leading team's color, and a
    // green team looked like yours)
    var held = !shut && v.status === 'live' ? A.maxHeld(S, me, L, mx) : '', maxTxt = mx ? maxLine(mx, lead || mx > L.bid, held, cap, next, cmMax(v, L.pid)) : '';
    var slim = window.innerWidth <= 380;   // (short words on a small phone, so "You lead" fits beside the bid: a card that grew by a line when you took the lead moved all the ones under it)
    var h = '<div class="aur-lot' + (lead ? ' lead' : out ? ' out' : '') + '" data-l="' + esc(L.id) + '">';
    h += '<div class="aur-lh"><div class="aur-pn">' + (me ? star(L.pid, p.n) : '') + pl(L.pid, p.n, true) + ' <span class="faint small aur-pline">' + pline(L.pid) + '</span></div>' +
      '<div class="aur-clkw">' + (closed ? '<span class="aur-clk now">closing…</span>' : clk(L.ends, v.paused || v.status !== 'live', night && A.wakeAt(set, now))) + '<div class="faint small">' + (v.paused ? (L.ends > v.paused.at ? left(A.awakeBetween(set, v.paused.at, L.ends)) + ' to go' : '') : 'closes ' + ampm(clockZ(L.ends))) + '</div></div></div>';
    h += '<div class="aur-lb"><div><div class="aur-bid">' + fm(L.bid) + (lead ? ' <span class="badge good">✓ You lead</span>' : out ? ' <span class="badge bad">Outbid</span>' : '') + '</div><div class="small">' + (lead && mx ? maxTxt : chip(L.by)) + '</div></div>' +
      '<div class="small aur-terms">' + years(term) + ', <span class="nw">' + (slim ? 'to ' : 'through ') + esc(A.thru(S, term)) + '</span>' + (htd && htd === L.by && pay !== L.bid ? '<br>pays ' + fm(pay) : '') + '</div></div>' + plan;
    if (me && v.status === 'live' && !closed) {
      var no = lead || can || shut || (full && !mx) ? '' : capText(S, me, L.pid);   // (paused or overnight: said once, at the top)
      h += '<div class="aur-act">';
      if (!lead && !full) h += '<button class="btn ' + (want ? 'primary ' : '') + 'aur-quick" data-quick="' + esc(L.id) + '" data-amt="' + next + '"' + (can ? '' : ' disabled title="' + esc(shut || no) + '"') + ' aria-label="Bid ' + fm(next) + ' on ' + esc(p.n) + '">Bid ' + fm(next) + '</button>';
      h += '<button type="button" class="btn aur-other" data-bidm="' + esc(L.id) + '"' + (shut ? ' disabled' : '') + ' aria-label="' + (mx ? 'Change my max' : lead || full ? 'Set a max' : 'Max or other bid') + ' on ' + esc(p.n) + '">' + (mx ? 'Change my max' : lead || full ? 'Set a max' : 'Max or other bid') + '</button>';
      h += '</div>';
      var say = (mx && !lead ? '<div>' + maxTxt + '</div>' : '') + (no ? '<div class="warn">' + esc(no) + '.' + (held ? HELD : '') + '</div>' : '');
      if (say) h += '<div class="small aur-meta">' + say + '</div>';
    }
    h += '<div class="small faint aur-foot"><button type="button" class="linkbtn" data-hist="' + esc(L.id) + '" title="Every bid on him, in order" aria-label="' + plural(L.n, 'bid') + ' on ' + esc(p.n) + '">' + plural(L.n, 'bid') + '</button>' + (hid ? '<button type="button" class="linkbtn" data-unhide="' + esc(L.pid) + '">Stop hiding him</button>' : '') + htdTag(p, me) + '</div>';
    return h + '</div>';
  }
  // ---- a number box that has something in it (a clock, a price, a budget): the first tap takes hold of all of it, so what's
  // typed replaces it, and the next tap puts the cursor where it lands. (A tester typed 5 into "2" and set the clock to 25
  // minutes; 5 over 4.0 made a sale of $4.05M.) One place for every box on the auction's pages and in their windows.
  // A page that redraws itself gives the focus back without a tap: that never selects, or half a number would be typed over
  var numB = { el: null, k: '', used: 0, tap: 0, out: 0 };   // used: 1 tapped once, 2 typed in or tapped again
  function isNum(x) { return !!x && x.matches && x.matches('input[inputmode="decimal"], input[type="number"]') && !x.readOnly && /^#\/auction-/.test(location.hash); }
  function numAll(x) { if (document.activeElement !== x || !x.value) return; try { if (x.type === 'text') x.setSelectionRange(0, x.value.length); else x.select(); } catch (e) { /* a box that can't: as before */ } }
  function numKey(x) { return x.id || x.dataset.keep || (x.form ? x.form.id + '/' + x.name : ''); }
  document.addEventListener('pointerdown', function () { numB.tap = Date.now(); }, true);
  document.addEventListener('focusin', function (e) {
    var x = e.target; if (!isNum(x)) return;
    var by = Date.now() - numB.tap < 1000, k = numKey(x); numB.tap = 0;
    var again = !by && k && numB.k === k && (!numB.out || Date.now() - numB.out < 300);   // (drawn again under the cursor)
    numB.el = x; numB.k = k; numB.out = 0; if (!again) numB.used = 0; if (by) numAll(x);
  });
  document.addEventListener('focusout', function (e) { if (e.target === numB.el) numB.out = Date.now(); });
  document.addEventListener('input', function (e) { if (e.target === numB.el) numB.used = 2; }, true);
  document.addEventListener('click', function (e) {
    var x = e.target; if (!isNum(x)) return; numB.tap = 0;
    if (numB.el !== x) { numB.el = x; numB.k = numKey(x); numB.used = 0; }
    var part = x.type === 'text' && x.selectionStart !== x.selectionEnd;   // (dragged over a part of it)
    if (numB.used || (part && x.selectionEnd - x.selectionStart < x.value.length)) { numB.used = 2; return; }
    numB.used = 1; numAll(x); setTimeout(function () { if (numB.el === x && numB.used === 1) numAll(x); }, 60);   // (an iPhone puts the cursor after the tap)
  });
  // (a second tap, or a key, before that: the cursor stays where it was put)
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.target === numB.el && numB.used) numB.used = 2; }, true); });
  // ---- the big buttons, for a phone in one hand while the auction runs: one player at a time, with his price, who leads,
  // the seconds and one large button at the thumb. The choice is kept on this device. Its buttons are the cards' own
  // (data-quick, data-bidm), so every limit, question and refusal is the same
  function bigOn() { return narrow() && !!AU.me().t && U.store.get('aur_big', false) === true; }
  function bigSet(on) { U.store.set('aur_big', !!on); AU.bigLid = ''; AU.lotSig = null; }
  AU.bigShow = function (lid) { if (!bigOn() || !lotOf(lid)) return false; AU.bigLid = lid; AU.lotSig = null; AU.redraw(); return true; };   // (the "10 seconds left" line's Show)
  // the player it shows: the one picked, until he's sold; then the one that matters most (outbid, then the plan and the
  // list), and of those the next to close
  function seen(v, me, id) { var a = AU.order(v), b = a.filter(function (l) { return l.id === id || !AU.isHid(v, l, me); }); return b.length ? b : a; }   // (all of them hidden: then all of them)
  function bigLot(S, v, me) {
    var L = AU.bigLid && lotOf(AU.bigLid); if (L) return L;
    var want = AU.want(), rank = function (l) { return l.by === me ? 3 : myTop(l, me) || myMax(v, l, me) ? 0 : want[l.pid] || (AU.planLine && AU.planLine(S, l)) ? 1 : 2; };
    L = seen(v, me).map(function (l) { return [rank(l), l]; }).sort(function (a, b) { return a[0] - b[0] || a[1].ends - b[1].ends; })[0];
    AU.bigLid = L ? L[1].id : ''; return L ? L[1] : null;
  }
  function bigHtml(S, v, L, me, now) {
    var set = v.settings, p = AU.pool[L.pid] || { n: L.pid }, lead = L.by === me, mx = myMax(v, L, me), nx = A.nextBid(S, L), cap = A.capFor(S, me, L.pid), closed = !v.paused && L.ends <= now, un = set.unit || 1;
    var night = A.asleep(set, now), shut = shutTxt(v, now), out = !lead && (!!mx || myTop(L, me) > 0), can = !lead && !shut && !closed && cap >= nx, wake = night && A.wakeAt(set, now), held = shut || closed ? '' : A.maxHeld(S, me, L, mx);
    var h = '<div class="aur-big"><div class="aur-bigt"><div class="aur-bigc" role="group" aria-label="Players up">' + (v.lots.length > 1 ? seen(v, me, L.id).map(function (l) {
      var o = l.by !== me && (myTop(l, me) || myMax(v, l, me)), n = pn(l.pid).split(' ');
      return '<button type="button" class="btn sm' + (l.id === L.id ? ' on' : '') + '" data-bigl="' + esc(l.id) + '" aria-pressed="' + (l.id === L.id) + '"><b>' + esc(n.slice(1).join(' ') || n[0]) + '</b><span class="' + (l.by === me ? 'good' : o ? 'bad' : 'muted') + '">' + fm(l.bid) + ' · ' + clk(l.ends, v.paused, wake) + '</span></button>';
    }).join('') : '') + '</div><button type="button" class="btn sm ghost" data-act="big">Full room</button></div>';
    h += '<div class="aur-lot aur-big1' + (lead ? ' lead' : out ? ' out' : '') + '" data-l="' + esc(L.id) + '"><div class="aur-lh"><div class="aur-pn"><b role="heading" aria-level="3">' + esc(p.n) + '</b> <span class="faint small aur-pline">' + pline(L.pid) + '</span></div><div class="aur-clkw">' + (closed ? '<span class="aur-clk now">closing…</span>' : clk(L.ends, v.paused, wake)) + '</div></div>';
    h += '<div class="aur-bigp"><span class="aur-bid">' + fm(L.bid) + '</span> <span>' + (lead ? '<span class="badge good">✓ You lead</span>' : (out ? '<span class="badge bad">Outbid</span> ' : '') + chip(L.by)) + '</span></div><p class="small muted">' + years(A.term(S, L.bid)) + ' at this price' + htdTag(p, me) + (mx ? '<br>' + maxLine(mx, lead || mx > L.bid, held, cap, nx, cmMax(v, L.pid)) : '') + '</p>' + (AU.planLine ? AU.planLine(S, L) : '');
    var no = lead || can ? '' : shut || (closed ? '' : capText(S, me, L.pid)), up = function (d) {
      var a = Math.max(L.bid, nx > L.bid + d - 1 ? nx : 0) + d; if (a % un) a += un - a % un;
      return '<button type="button" class="btn" data-quick="' + esc(L.id) + '" data-amt="' + a + '"' + (can && a <= cap ? '' : ' disabled') + ' aria-label="Bid ' + fm(a) + ' on ' + esc(p.n) + '">+' + d / 100 + '<b>' + fm(a) + '</b></button>';
    };
    var bids = AU.log.filter(function (e) { return e.l === L.id && !e.u && e.a != null && e.t; }).slice(-9, -1).reverse();
    h += '<ol class="aur-bigl" aria-label="The bids before this one">' + bids.map(function (e) { return '<li>' + chip(e.t) + '<b>' + fm(e.a) + '</b></li>'; }).join('') + '</ol>';
    h += '<div class="aur-bigz">' + (no ? '<div class="small warn">' + esc(no) + '.' + (held ? HELD : '') + '</div>' : '') +
      (lead ? '<button type="button" class="btn aur-bigb" disabled>✓ You lead at ' + fm(L.bid) + '</button>' : '<button type="button" class="btn primary aur-bigb" data-quick="' + esc(L.id) + '" data-amt="' + nx + '"' + (can ? '' : ' disabled') + '>Bid ' + fm(nx) + '</button>') +
      '<div class="aur-bigs">' + up(50) + up(100) + '<button type="button" class="btn" data-bidm="' + esc(L.id) + '"' + (shut || closed ? ' disabled' : '') + '>' + (mx ? 'Change<b>my max</b>' : 'Max or<b>other</b>') + '</button></div></div>';
    return h + '</div></div>';
  }
  var KIND = { open: 'put him up', bid: 'bid', auto: 'bid (max)', cm: 'bid (entered by the commissioner)', sold: 'won', unsold: 'sale given back', reopen: 'put back up', undo: 'leads again: the commissioner undid the last bid', void: 'taken down by the commissioner' };
  function kindOf(e) { return e.k === 'auto' && e.cm ? 'bid (max, entered by the commissioner)' : KIND[e.k] || e.k; }
  function feedRow(e, sec, btn) {   // sec: the time to the second (Results, Every bid; the room's own list keeps it short). btn: with the commissioner's button on a message
    var who = e.t ? badge(e.t) + '<b' + tm(e.t) + '>' + esc(tname(e.t)) + '</b> ' : e.cm ? '<b>Commissioner</b> ' : '';
    var u = e.u ? ' undone' : '', t = '<span class="faint small">' + esc(sec === true ? clockS(e.at) : clock(e.at)) + '</span> ', x = '';
    switch (e.k) {
      case 'chat': x = (e.rm ? '<span class="faint">' + esc(e.x) + '</span>' : who + '<span class="aur-msg">' + esc(e.x) + '</span>') + (btn ? msgBtn(e) : ''); break;
      case 'note': x = ui.icon('speaker') + ' <b>Commissioner:</b> ' + esc(myTime(e.x)); break;
      case 'open': x = who + 'nominated <b>' + esc(pn(e.p)) + '</b> at ' + fm(e.a); break;
      case 'bid': case 'auto': case 'cm': x = who + 'bid ' + fm(e.a) + ' on <b>' + esc(pn(e.p)) + '</b>' + (e.k === 'auto' ? ' <span class="faint small">(max bid' + (e.cm ? ', entered by the commissioner' : '') + ')</span>' : e.k === 'cm' ? ' <span class="faint small">(by the commissioner)</span>' : ''); break;
      case 'sold': x = ui.icon('gavel') + ' ' + who + 'won <b>' + esc(pn(e.p)) + '</b> for ' + fm(e.a) + ' · ' + years(e.term) + (e.pay !== e.a ? ' (pays ' + fm(e.pay) + ')' : '') + (e.cm ? ' <span class="faint small">' + esc(e.x || '') + '</span>' : ''); break;
      case 'turn': x = who + 'is on the clock to nominate'; break;
      case 'miss': x = who + 'ran out of time to nominate'; break;
      case 'pass': x = who + 'passed'; break;
      case 'start': x = ui.icon('flag') + ' The auction ' + esc(e.x !== 'opened on schedule' ? 'started' : 'opened' + (AU.v && e.at - AU.v.settings.startAt > 9e4 && AU.v.settings.startAt ? ', later than the ' + clock(AU.v.settings.startAt) + ' set for it: its server was off then' : '')); break;
      case 'pause': x = e.x === 'nobody was here' ? 'Paused while you were away' : /^Restored from a backup/.test(e.x || '') && bkAt(e.x) ? ui.icon('history') + ' The auction was put back to how it stood ' + esc(when(bkAt(e.x))) + ' (a backup), and paused' : (e.cm ? 'Commissioner paused the auction' : 'Paused') + (e.x && e.x !== 'Paused by the commissioner' ? ': ' + esc(myTime(e.x)) : ''); break;
      case 'resume': x = 'Resumed'; break;
      case 'last': x = ui.icon('flag') + (e.off ? ' Teams can put players up again' : e.end ? ' Last players: nobody new goes up, and the auction ends when the ones who are up are sold' : ' No new players for now: the ones who are up run on'); break;
      case 'lastat': x = ui.icon('flag') + (e.past ? ' The time set for the last players, ' + esc(clock(e.to)) + ', had gone by when the auction opened: it\'s off' : e.off ? ' No set time for the last players any more' : e.soon ? ' Last players ' + esc(atTxt(e.to)) + ': nobody new goes up after that' : ' Commissioner set the last players for ' + esc(clock(e.to)) + (e.was && e.was !== e.to ? ' (it was ' + esc(clock(e.was)) + ')' : '') + ': nobody new goes up after that' + (e.end ? '' : ', and the auction stays open')); break;
      case 'end': x = ui.icon('flag') + ' The auction is over' + (e.x ? ': ' + esc(e.x) : ''); break;
      case 'undo': x = ui.icon('history') + ' Commissioner undid the last bid on <b>' + esc(pn(e.p)) + '</b>' + (/: /.test(e.x || '') ? ': ' + esc(e.x.slice(e.x.indexOf(': ') + 2)) : ''); break;
      case 'void': x = ui.icon('cross') + ' Commissioner took <b>' + esc(pn(e.p)) + '</b> down' + (e.x ? ': ' + esc(e.x) : ''); break;
      case 'unsold': x = ui.icon('history') + ' Commissioner ' + (e.fix ? 'corrected' : 'gave back') + ' the sale of <b>' + esc(pn(e.p)) + '</b>' + (e.x && !e.fix ? ': ' + esc(e.x) : ''); break;
      case 'reopen': x = ui.icon('up') + ' <b>' + esc(pn(e.p)) + '</b> is back up at ' + fm(e.a); break;
      case 'clock': x = ui.icon('clock') + ' Commissioner set the clock on <b>' + esc(pn(e.p)) + '</b>' + (/^\d+ s left$/.test(e.x || '') ? ' to ' + (+e.x.split(' ')[0] ? A.secsTxt(+e.x.split(' ')[0]) : '0 sec') : ''); break;
      case 'team': x = ui.icon('pen') + ' ' + who + esc(e.x || ''); break;
      case 'set': x = ui.icon('sliders') + ' Commissioner changed the settings: ' + esc(myTime(e.x)); break;
      case 'order': x = ui.icon('list') + ' Nomination order: ' + esc(e.x || ''); break;
      case 'pool': x = ui.icon('list') + ' Player pool: ' + esc(e.x || ''); break;
      case 'call': x = ui.icon('pen') + ' ' + (e.cm ? '<b>Commissioner</b> for ' : e.d ? 'Not called: ' : '') + (e.t ? badge(e.t) + '<b>' + esc(tname(e.t)) + '</b> ' : '') + (e.y == null ? 'took back the call on <b>' + esc(e.n || pn(e.p)) + '</b>' : '· <b>' + esc(e.n || pn(e.p)) + '</b> ' + esc(e.x || '')); break;
      case 'trade': x = ui.icon('swap') + ' <b>Trade:</b> ' + esc(e.x || ''); break;
      case 'untrade': x = ui.icon('history') + ' Commissioner took back a trade: ' + esc(e.x || ''); break;
      case 'sync': x = ui.icon('refresh') + ' HQ\'s rosters and contracts brought in again: ' + esc(e.x || ''); break;
      case 'setup': x = 'Auction set up: ' + esc(e.x || ''); break;
      default: x = esc(e.k) + (e.x ? ': ' + esc(e.x) : '');
    }
    return '<li class="k-' + esc(e.k) + u + '">' + t + x + (e.u ? ' <span class="badge">undone</span>' : '') + '</li>';
  }
  // the commissioner's button on a message in the chat, wherever one is shown: take it off, or put it back
  function msgBtn(e) {
    if (!AU.isCm()) return '';
    return ' <button type="button" class="linkbtn small aur-moff" data-msg="' + e.s + '" data-at="' + e.at + '"' + (e.rm ? ' data-back="1">Put it back' : ' aria-label="' + esc('Take off the message ' + (e.t ? 'from ' + tname(e.t) : 'from the commissioner') + ', ' + clock(e.at)) + '">Take off') + '</button>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button[data-msg]'); if (!b || !AU.v) return;
    var s = +b.dataset.msg, at = +b.dataset.at, e = AU.log.filter(function (x) { return x.s === s && x.at === at; })[0]; if (!e) return;
    if (b.dataset.back) { act({ type: 'cm.msg', s: s, at: at, off: 0 }, 'The message is back in the chat', b); return; }
    sure('Take this message off the chat?\n\n' + (e.t ? tname(e.t) : 'Commissioner') + ': ' + (e.x.length > 160 ? e.x.slice(0, 160) + '…' : e.x) + '\n\nIt goes from every page, open ones too. In its place everybody sees "The commissioner took a message off", without the name. You can put it back.', 'Take it off', function () { act({ type: 'cm.msg', s: s, at: at, off: 1 }, 'Taken off the chat', b); });
  });
  // the clocks in one line: "24h 00m for a new player, and a new high bid adds 2h 00m (up to 24h 00m)"
  function clocksTxt(set) {
    var t = A.secsTxt;
    return t(set.openSecs) + ' for a new player' + (!set.extSecs ? ', and a new high bid adds nothing' : set.extMode === 'add' ? ', and a new high bid adds ' + t(set.extSecs) + (set.extMax ? ' (never more than ' + t(set.extMax) + ' left)' : ', with no limit') : ', and a new high bid leaves at least ' + t(set.extSecs));
  }
  // brings a part of the page to just under the line that stays at the top (one row or two of it), not behind it
  // (the commissioner's line on a phone has "↑ Top" once the buttons to each part are out of sight)
  var isDn = false;
  document.addEventListener('scroll', function () { var y = window.scrollY > 500; if (y !== isDn) { isDn = y; document.documentElement.classList.toggle('aur-dn', y); } }, { passive: true });
  function toView(x) {
    var m = U.qs('#aur-bar .aur-me'), cs = m && getComputedStyle(m), j = jumpRow();
    if (j) x.style.scrollMarginTop = '';   // (app.css: under that row)
    else if (cs && cs.position === 'sticky') x.style.scrollMarginTop = Math.ceil(m.offsetHeight + parseFloat(cs.top) + 8) + 'px';
    x.scrollIntoView({ behavior: U.glide(), block: 'start' });
  }
  // the Commissioner page on a laptop: its buttons to each part stay in sight too, right under the line that stays at the top (one row or two of
  // it, or the one that says the server is out of reach). app.css has the places: --aur-jy is where they stand, --aur-jb where they end
  function jumpRow() {
    var j = U.qs('.aur-jrow'), box = j && j.parentNode; if (!j || getComputedStyle(j).position !== 'sticky') return null;
    var y = 0; U.qsa('.aur-off, #aur-bar .aur-me').forEach(function (m) { var c = getComputedStyle(m); if (c.position === 'sticky' && m.offsetHeight) y = Math.max(y, m.offsetHeight + parseFloat(c.top)); });
    if (y) box.style.setProperty('--aur-jy', Math.ceil(y) + 'px'); else box.style.removeProperty('--aur-jy');
    box.style.setProperty('--aur-jb', Math.ceil(parseFloat(getComputedStyle(j).top) + j.offsetHeight) + 'px'); return j;
  }
  window.addEventListener('resize', jumpRow);
  function lotHistory(lid, kept) {   // kept: { S, log } of a finished auction the site holds (pages-auctionrecap.js)
    var v = kept ? kept.S : AU.v, L = v && (v.lots.filter(function (x) { return x.id === lid; })[0] || v.done.filter(function (x) { return x.id === lid; }).slice(-1)[0]);
    var rows = (kept ? kept.log : AU.log).filter(function (e) { return e.l === lid; });
    var tell = !kept && v.lots.indexOf(L) >= 0 && AU.me().t && AU.conn && AU.conn.mode === 'server';   // (the Rules page says the same: Report)
    ui.modal('<h2>' + esc(!L ? lid : kept ? (v.pool[L.pid] || { n: lid }).n : pn(L.pid)) + ': bid history</h2><p class="small muted">Every bid in order' + (rows.length ? ', the times in ' + esc(zone(rows[0].at)) : '') + '. "Max" bids were made for a team by its private max. Undone bids are struck out.' + (!kept && v.lots.indexOf(L) >= 0 && AU.me().t ? ' A wrong bid can only be taken back by the commissioner' + (tell ? ': press Report at once.' : '.') : '') + '</p><div class="tbl-wrap"><table class="t aur-hist"><thead><tr><th>Time</th><th>Team</th><th class="num">Bid</th><th><span class="sr-only">What happened</span></th></tr></thead><tbody>' +
      rows.map(function (e) { return '<tr class="' + (e.u ? 'aur-undone' : '') + '"><td class="small">' + ampm(clockS(e.at)) + '</td><td>' + (!e.t ? 'Commissioner' : kept ? esc((A.team(v, e.t) || { name: e.t }).name) : chip(e.t)) + '</td><td class="num">' + (e.a != null ? fm(e.a) : '') + '</td><td class="small">' + esc(kindOf(e)) + (e.u ? ' (undone)' : '') + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="controls"><button class="btn" onclick="DP.ui.closeModal()">Close</button>' + (tell ? '<button type="button" class="btn ghost" data-report="1" data-rp="' + esc(pn(L.pid)) + '">Report</button>' : '') + '</p>');
  }
  // a window with your max already in its box, open while the max is changed on the team's other device: the box follows, and
  // with something typed in it the number stays and what the max is now is said (Save put the old one back, unseen)
  function maxOf(pid) { var v = AU.v, L = v && v.lots.filter(function (l) { return l.pid === pid; })[0]; return !v || !v.my ? 0 : L ? myMax(v, L, AU.me().t) : v.my.maxes[pid] || 0; }
  function maxFollows(box, pid, cur, set) {
    var f = function () {
      var now = maxOf(pid); if (now === cur || ownMax[pid] === Infinity || A.sale(AU.state(), pid)) return;   // (this window's own Save on its way; a max that went with his sale: the page says he's sold)
      var same = box.value.trim() === (cur ? inM(cur) : ''); cur = now; if (set) set(now);
      if (same) box.value = now ? inM(now) : '';
      f.say = 'Your team\'s max on him was ' + (now ? 'changed to ' + fm(now) : 'cleared') + ' while this was open.';
    };
    f.say = ''; return f;
  }
  // a line that is read out: written only when it says something else (these windows look again at every bid in the room)
  function sayLine(el, h) { if (el._s !== h) { el._s = h; el.innerHTML = h; } }
  function nominateModal(pid) {
    var v = AU.v, S = AU.state(), me = AU.me().t, p = AU.pool[pid]; if (!v || !p || !me) return;
    var set = v.settings, cur = maxOf(pid);   // (a max set before he's up: shown, or it would bid on unseen)
    ui.modal('<h2>Nominate ' + esc(p.n) + '</h2><p class="small muted">' + pline(pid) + '<br>' + esc(AU.lineSeason()) + ': ' + esc(AU.lineTxt(pid)) + (p.htd ? '<br>' + htdTag(p, me) : '') + '</p>' +
      '<form id="aur-nomf" class="aur-form"><div class="aur-nb2"><label>Opening bid ($M) <input type="text" inputmode="decimal" id="aur-nb" value="' + inM(set.minBid) + '"></label>' +
      '<label>Your max ($M, optional) <input type="text" inputmode="decimal" id="aur-nm" value="' + (cur ? inM(cur) : '') + '"></label></div>' +
      '<p><button class="btn primary" id="aur-nok">Put him up</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p>' +
      '<p class="small" id="aur-nt" aria-live="polite"></p><p class="small muted">You can bid up to <span id="aur-ncap"></span>. Nobody else sees your max. The clock starts at ' + esc(A.secsTxt(set.openSecs)) + '.' + (set.nomMode === 'turns' && v.turn && v.turn.ends && v.order[v.turn.i] === me ? ' <b>Your turn: ' + clk(v.turn.ends, v.paused) + ' left.</b>' : '') + '</p></form>');
    var nb = U.qs('#aur-nb'), nm = U.qs('#aur-nm'), nt = U.qs('#aur-nt'), nok = U.qs('#aur-nok');
    var fol = maxFollows(nm, pid, cur, function (x) { cur = x; });
    function upd() { S = AU.state(); if (!S) return; fol(); var cp = Math.max(0, A.capFor(S, me, pid)), py = A.payFor(S, me, pid, cp); U.qs('#aur-ncap').textContent = fm(cp) + (cp && py !== cp ? ' on him (you\'d pay ' + fm(py) + ', after your ' + set.htdPct + '% discount)' : ''); sayLine(nt, (fol.say ? '<span class="warn">' + esc(fol.say) + '</span> ' : '') + (nm.value.trim() && !(parseM(nm.value) === 0) ? typedHint(S, me, pid, nm.value, 'max') : typedHint(S, me, pid, nb.value))); }
    nm.addEventListener('input', upd);
    nb.addEventListener('input', upd); upd(); if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) nb.select(); follow(nok.form, upd);   // (on a phone the lowest bid is in it already: no keyboard until it's tapped)
    U.qs('#aur-nomf').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = parseM(nb.value), m = nm.value.trim() ? parseM(nm.value) : null;
      if (!(a > 0)) { U.toast('Type an opening bid in $M'); return; }
      if (m !== null && !(m >= 0)) { U.toast('Type the max in $M, or leave it empty'); return; }
      var x = { type: 'nominate', pid: pid, amt: a }; if (m && !(m === cur && m < a)) x.max = m; else if (cur) x.max = a;   // the one set before, emptied or under the opening bid: no max
      sureBid(pid, Math.max(a, m || 0), m > a ? 'Put him up with a max of' : 'Open the bidding at', function () { act(x, p.n + ' is up at ' + fm(a) + (x.max > a ? ', with your max of ' + fm(x.max) + ' behind it' : ''), nok).then(function (r) { if (r.ok) { shut(nok); if (AU.nomDone) AU.nomDone(pid); } }); });
    });
  }
  function maxModal(pid) {
    var v = AU.v, p = AU.pool[pid], me = AU.me().t; if (!v || !p || !me) return;
    var cur = maxOf(pid);
    ui.modal('<h2>Max bid on ' + esc(p.n) + '</h2><form id="aur-mxf" class="aur-form"><label>Max ($M; 0 clears it) <input type="text" inputmode="decimal" id="aur-mx" value="' + (cur ? inM(cur) : '') + '"></label>' +
      '<p><button class="btn primary" id="aur-mxok">Save max</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p><p class="small" id="aur-mxh" aria-live="polite"></p></form>' +
      '<p class="small muted">The most you\'d pay. Nobody else sees it. When he\'s up, the room bids for you, one step at a time, only as high as it takes to lead, up to this number. Of two equal maxes, the one set first wins.' + (A.openLot(AU.state(), pid) ? '' : ' He isn\'t up yet: your max goes in the moment anyone nominates him.') + '</p>');
    var mi = U.qs('#aur-mx'), mh = U.qs('#aur-mxh'), ok = U.qs('#aur-mxok');
    var fol = maxFollows(mi, pid, cur), upd = function () { fol(); sayLine(mh, (fol.say ? '<span class="warn">' + esc(fol.say) + '</span> ' : '') + typedHint(AU.state(), me, pid, mi.value, 'max')); };
    mi.addEventListener('input', upd); upd(); mi.focus(); follow(ok.form, upd);
    U.qs('#aur-mxf').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = parseM(mi.value || '0'); if (!(m >= 0)) { U.toast('Type the max in $M'); return; }
      var L = A.openLot(AU.state(), pid);   // (up already: whether it leads, as the bid window says it)
      var save = function () { act({ type: 'max', pid: pid, amt: m }, m && L ? afterBid(L.id, 'Max saved: ' + fm(m)) : m ? 'Max saved: ' + fm(m) + ' (only you can see it)' : 'Max cleared', ok).then(function (r) { if (r.ok) shut(ok); }); };
      if (m) sureBid(pid, m, 'Set a max of', save); else save();
    });
  }
  // ------------------------------------------------------------------ 🔔 Alerts: with the room closed, from the server
  // Notifications on this device (Web Push: assets/push-sw.js under a scope of its own, assets/aupush/, so it never
  // meets the league server's or the offline copy's), email with a code, what to send, and the in-page pop-ups.
  // The server sends them (tools/auction-server/alerts.js); a practice room only has the in-page ones.
  var AP_SW = 'assets/push-sw.js', AP_SCOPE = 'assets/aupush/';
  var apCan = function () { return window.isSecureContext && 'serviceWorker' in navigator && typeof window.PushManager !== 'undefined' && typeof window.Notification !== 'undefined'; };
  var apB64 = function (u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var apU8 = function (b64) { var s = atob(String(b64).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(b64).length + 3) % 4)), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  var apReg = function () { return navigator.serviceWorker.getRegistration(AP_SCOPE).then(function (r) { return r && r.scope.indexOf('/' + AP_SCOPE) > 0 ? r : null; }); };
  var apSub = function () { return apReg().then(function (r) { return r ? r.pushManager.getSubscription() : null; }); };
  function apActive() {   // the helper registered and running (subscribing needs an active worker)
    return navigator.serviceWorker.register(AP_SW, { scope: AP_SCOPE }).then(function (reg) {
      if (reg.active) return reg;
      return new Promise(function (res, rej) {
        var w = reg.installing || reg.waiting; if (!w) return rej(new Error('the notification helper didn\'t start'));
        w.addEventListener('statechange', function () { if (w.state === 'activated') res(reg); else if (w.state === 'redundant') rej(new Error('the notification helper didn\'t install')); });
      });
    });
  }
  // blocked or not: the Permissions API where there is one (some browsers' Notification.permission says "denied" for a
  // site that was never asked)
  var apPerm = function () { try { return navigator.permissions.query({ name: 'notifications' }).then(function (x) { return x.state === 'prompt' ? 'default' : x.state; }, function () { return Notification.permission; }); } catch (e) { return Promise.resolve(window.Notification ? Notification.permission : 'denied'); } };
  var apDev = function () { var u = navigator.userAgent || ''; return (/iPhone|iPad/.test(u) ? 'iPhone or iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Computer') + ', ' + (/Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'browser'); };
  // the team's alert settings, kept for the room's "turn on alerts" note (fetched once a sign-in)
  AU.alertsLoad = function () {
    var c = AU.conn; if (!c || c.mode !== 'server' || !c.token || !AU.me().t) { AU.al = null; return Promise.resolve(null); }
    var tok = c.token; return api('GET', '/api/alerts').then(function (j) {
      if (!AU.conn || AU.conn.token !== tok) return AU.al;   // (another team signed in on this device meanwhile: that one's list isn't this)
      AU.al = j && j.ok ? j : null; if (!AU.al) wantN = wantGot;
      // the server's list is the team's (made on any of its devices); this device's copy follows it
      wantFrom(AU.al);
      return AU.al;
    });
  };
  AU.alertsOpen = notifySetup;
  // at: 'closed' from "Turn on alerts": the window opens at what comes with the room closed. On a phone that was two and a half screens under the sounds,
  // and a manager who switched those on thought it was done
  function notifySetup(at) {
    var srv = AU.conn && AU.conn.mode === 'server' && AU.me().t, tok0 = (AU.conn || {}).token;
    // this device's sounds first (they need no server), then what the server sends with the room closed
    ui.modal('<h2>' + ui.icon('bell') + ' Alerts</h2><div id="aur-alnow"></div><div id="aur-al"><p class="muted">' + (srv ? 'Asking the auction server…' : '') + '</p></div>');
    var box = U.qs('#aur-al'); if (!box) return;
    if (AU.nightBind && AU.me().t) AU.nightBind(U.qs('#aur-alnow'));
    var st = { v: null, local: null, perm: window.Notification ? Notification.permission : 'denied', busy: false };
    var say = function (t, cls) { var m = U.qs('#aur-almsg', box); if (m) { m.className = 'small ' + (cls || ''); m.textContent = t; } };
    var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var home = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    var iv = ios && /(?:OS |Version\/)(\d+)[_.](\d+)/.exec(ua), early = !!iv && +iv[1] + iv[2] / 100 < 16.04;   // (before iOS 16.4 the home screen doesn't help either)
    function pageBit() {
      return '<h3 class="aur-alh">When you\'re in another tab</h3>' + (window.Notification ? '<label class="aur-alk"><input type="checkbox" data-alp="1"' + (AU.notify() ? ' checked' : '') + '> Pop up a notification' + (st.v && st.v.ok && st.v.web.avail ? ' (not needed on a device with the ones above on)' : '') + '</label>'
        : '<p class="small muted">This browser can\'t show notifications. The room shows a message at the bottom of the screen, and a dot in the tab title.</p>');
    }
    // quiet hours: half hours from a list (a phone's own time picker takes three more taps); the zone is the one they were set in
    var here = ''; try { here = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* an old browser: the league's zone */ }
    here = here || (AU.v && AU.v.settings.sleep || {}).tz || 'America/New_York';
    // who that is right now
    function nightTxt(q) {
      var v = AU.v, L = v && v.status === 'live' && !v.paused && q.tz ? v.lots.filter(function (l) { return l.ends > AU.now() && A.asleep({ sleep: q }, l.ends); }).sort(function (a, b) { return a.ends - b.ends; }) : [];
      return L.length ? ' <b>Without another bid, ' + L.slice(0, 3).map(function (l) { return esc(pn(l.pid)); }).join(', ') + (L.length > 3 ? ' and ' + (L.length - 3) + ' more' : '') + (L.length > 1 ? ' go' : ' goes') + ' in these hours.</b>' : '';
    }
    function quietBit(q) {
      if (!q) return '';
      var sel = function (k, l) { var o = []; for (var m = 0; m < 1440; m += 30) o.push(m); if (o.indexOf(q[k]) < 0) o.push(q[k]); o.sort(function (a, b) { return a - b; });
        return '<label>' + l + ' <select data-alq="' + k + '">' + o.map(function (m) { return '<option value="' + m + '"' + (m === q[k] ? ' selected' : '') + '>' + A.hhmm(m) + '</option>'; }).join('') + '</select></label>'; };
      return '<h3 class="aur-alh">Quiet hours</h3><label class="aur-alk"><input type="checkbox" data-alq="on"' + (q.on ? ' checked' : '') + '> Send nothing at night, not even when you\'re outbid</label>' +
        (q.on ? '<p class="controls">' + sel('from', 'From') + sel('to', 'to') + '<span class="small muted">' + esc(tzName(q.tz)) + ' time</span>' + (tzName(q.tz) !== tzName(here) ? '<button type="button" class="btn sm ghost" data-al="qtz">Use ' + esc(tzName(here)) + ' time</button>' : '') + '</p>' +
          '<p class="small muted">What still matters comes as one message when they end. For a player whose clock can run out in them, set a max bid first: you\'d hear about a bid over yours too late.' + nightTxt(q) + '</p>' : '');
    }
    // the bells on single players: what is chosen there goes before the ticks above
    function bellsBit(o) {
      var L = Object.keys(o || {}).filter(function (p) { return !A.sale(AU.state(), p); });
      return '<p class="small muted">' + ui.icon('bell') + (L.length ? ' Your bells on one player: ' + L.map(function (p) { return DP.bigOne.link(p, pn(p)); }).join(', ') + '. For him, what you chose there goes before the ticks above.' : ' After one player in particular? Press the bell by his name in his bid window.') + '</p>';
    }
    var gapTxt = function (ms) { var m = Math.round((ms || 6e5) / 6e4); return m >= 2 ? m + ' minutes' : m === 1 ? 'minute' : 'few seconds'; };
    var t0 = Date.now(), goTo = function () {   // (once, and not under a thumb already on its way: the server's answer can take a while)
      var x = U.qs('.aur-alh', box), bg = U.qs('#modal-bg'); if (at !== 'closed' || !st.v || !x) return; at = '';
      if (Date.now() - t0 < 2500 && bg.scrollTop < 5) { x.tabIndex = -1; x.focus({ preventScroll: true }); x.scrollIntoView({ block: 'start' }); }   // (the keyboard too: a dialog without it gives it to its ✕, at the top)
    };
    function draw() {
      var v = st.v, h = '';
      if (!srv) h += '<p class="small muted">' + (AU.conn && AU.conn.mode === 'practice' ? 'A practice room runs on this device only: nothing reaches you once it\'s closed.' : 'Sign in as your team to get alerts with the room closed.') + '</p>';
      else if (!v || !v.ok) h += '<p class="bad">' + esc((v && v.err) || 'Couldn\'t reach the auction server') + '</p>';
      else if (!v.web.avail && !v.mail.avail) h += '<h3 class="aur-alh">With the room closed or the phone locked</h3><p class="small muted">This auction server doesn\'t send notifications or emails: keep the room open to know when you\'re outbid.' + (AU.isCm() ? ' To turn them on: docs/AUCTION_ROOM.md, "Alerts".' : '') + '</p>';
      else {
        var on = v.web.on && !!st.local;
        h += '<h3 class="aur-alh">With the room closed or the phone locked</h3><p class="small muted">Outbid, a player you won, your turn, your hometown players put up, the auction pausing: what ' + esc(tname(AU.me().t)) + ' needs to know. Pick below.</p>';
        h += '<h3 class="aur-alh">Notifications on this device</h3>';
        if (!v.web.avail) h += '<p class="small muted">This auction server doesn\'t send notifications. Email works below.</p>';
        else if (!apCan()) h += early ? '<p class="small">An iPhone or iPad can do this from iOS 16.4 on, and this one has ' + iv[1] + '.' + iv[2] + '. If it can be updated: Settings, General, Software Update.' + (v.mail.avail ? ' Email below works on any phone.' : ' Until then, keep the room open during the auction.') + '</p>'
          : ios && !home ? '<p class="small">On an iPhone or iPad they come to the site saved to the home screen: in Safari tap <b>Share</b>, then <b>Add to Home Screen</b>, open it from there, sign in, and come back here. Or use email below.</p>'
          : '<p class="small muted">This browser can\'t get notifications' + (window.isSecureContext ? '' : ' (the page isn\'t on https)') + '. Email below works anywhere.</p>';
        else if (on) h += '<p class="good small">✓ On for this device.</p><p class="controls"><button type="button" class="btn sm" data-al="wtest">Send a test</button><button type="button" class="btn sm ghost" data-al="woff">Turn off on this device</button></p>';
        else if (st.perm === 'denied') h += '<p class="warn small">Notifications are blocked for this site in this browser\'s settings. Allow them there (site settings, Notifications), then reload.</p>';
        else h += '<p class="small">The browser\'s own notifications, no app to install. Turn them on on each phone or computer you use.</p><p><button type="button" class="btn primary" data-al="won">Turn on for this device</button></p>';
        if (v.web.avail && v.web.n > (on ? 1 : 0)) h += '<p class="small faint">On for ' + v.web.n + ' device' + (v.web.n === 1 ? '' : 's') + ' of your team' + (on ? ', this one included' : '') + '.</p>';
        h += '<h3 class="aur-alh">By email</h3>';
        if (!v.mail.avail) h += '<p class="small muted">This auction server doesn\'t send email' + (AU.isCm() ? ' (it needs a mail account: docs/AUCTION_ROOM.md, "Alerts")' : '') + '.</p>';
        else if (v.mail.ok) h += '<p class="good small">✓ To <b>' + esc(v.mail.to) + '</b>: what happened, at most one email every ' + gapTxt(v.mail.gap) + ' (an outbid that\'s fixed by then is left out).</p><p class="controls"><button type="button" class="btn sm" data-al="mtest">Send a test</button><button type="button" class="btn sm ghost" data-al="moff">Stop email alerts</button></p>';
        else if (v.mail.wait) h += '<form class="aur-form" data-alf="code"><p class="small">A six-digit code went to <b>' + esc(v.mail.to) + '</b>.</p><label>Code <input type="text" id="aur-alc" inputmode="numeric" autocomplete="one-time-code" maxlength="7" spellcheck="false"></label><p class="controls"><button class="btn primary">Turn on</button><button type="button" class="btn ghost" data-al="moff">Use another address</button></p></form>';
        else h += '<form class="aur-form" data-alf="mail"><label>Email address <input type="email" id="aur-alm" autocomplete="email" spellcheck="false"></label><p><button class="btn">Send me a code</button></p></form>';
        h += '<h3 class="aur-alh">What to send</h3><p class="small muted">All of these are on until you switch one off.</p>' + Object.keys(v.names).map(function (k) { return '<label class="aur-alk"><input type="checkbox" data-alk="' + esc(k) + '"' + (v.kinds[k] ? ' checked' : '') + '> ' + esc(v.names[k]) + '</label>'; }).join('') + bellsBit(v.tell) + quietBit(v.quiet);
      }
      h += pageBit() + '<p id="aur-almsg" role="status" class="small"></p><p><button type="button" class="btn" data-al="close">Done</button></p>';
      // (an address or a code half typed is still there after a tick under "What to send")
      var had = U.qsa('#aur-alm, #aur-alc', box).map(function (i) { return [i.id, i.value]; });
      DP.keepFocus(box, function () { box.innerHTML = h; had.forEach(function (x) { var i = U.qs('#' + x[0], box); if (i) i.value = x[1]; }); }); goTo();
    }
    var post = function (b, okMsg) {
      return alPost(b).then(function (j) {
        if ((AU.conn || {}).token !== tok0) return j;   // (another team is signed in here now: these aren't its alerts)
        if (j && j.ok && j.web) { st.v = j; AU.al = j; draw(); emit(); say(j.msg || okMsg || 'Saved', 'good'); return j; }
        if (j && j.http) { say(j.err || 'That didn\'t work', 'bad'); return j; }
        // (no answer: it may be saved all the same. The tick went back, and a team took its outbid alerts for on that were off)
        say('No answer yet. Asking how it stands…');
        return resend('GET', '/api/alerts', undefined, undefined, undefined, [1000, 3000]).then(function (n) {
          if ((AU.conn || {}).token !== tok0) return j;
          if (n.ok && n.web) { st.v = n; AU.al = n; draw(); emit(); say('No answer came to that. This is how your alerts stand now'); }
          else say(n.http ? n.err : 'No answer from the auction server, so it isn\'t sure that was saved. Open this window again when you\'re connected', 'bad');
          return j;
        });
      });
    };
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-al]'); if (!b || st.busy) return;
      var k = b.dataset.al;
      if (k === 'close') { ui.closeModal(); return; }
      if (k === 'won') {
        st.busy = true; b.disabled = true; say('Asking the browser…');
        Notification.requestPermission().then(function (p) {
          st.perm = p;
          if (p !== 'granted') throw new Error(p === 'denied' ? 'Not allowed: the browser blocked notifications for this site' : 'Not turned on: the browser didn\'t allow notifications');
          return apActive();
        }).then(function (reg) {
          return reg.pushManager.getSubscription().then(function (old) {   // one made with another server's key can't be used
            var kk = old && old.options && old.options.applicationServerKey;
            if (old && kk && apB64(new Uint8Array(kk)) !== st.v.web.key) return old.unsubscribe().then(function () { return null; });
            return old;
          }).then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: apU8(st.v.web.key) }); });
        }).then(function (sub) {
          st.local = sub;
          return post({ sub: sub.toJSON(), dev: apDev() }).then(function (j) {
            if (!j || !j.ok) { st.local = null; try { sub.unsubscribe(); } catch (er) { /* gone */ } return; }
            U.store.set('aur_push', true); U.toast('Notifications on for this device: send a test');
          });
        }).catch(function (er) { say((er && er.message ? er.message : 'Couldn\'t turn them on'), 'bad'); b.disabled = false; })
          .then(function () { st.busy = false; });
        return;
      }
      if (k === 'woff') {
        st.busy = true;
        apSub().then(function (x) { return x ? x.unsubscribe() : null; }).catch(function () { /* gone already */ }).then(function () {
          st.local = null; U.store.set('aur_push', false); return post({ off: 'web' });
        }).then(function () { st.busy = false; });
        return;
      }
      if (k === 'wtest') { say('Sending…'); post({ test: 'web' }, 'Sent: it should show up on this device in a few seconds'); return; }
      if (k === 'mtest') { say('Sending…'); post({ test: 'mail' }); return; }
      if (k === 'moff') { post({ email: '' }); return; }
      if (k === 'qtz') { post({ quiet: { tz: here } }); return; }
    });
    box.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.alq) {
        var q = {}, qk = t.dataset.alq; q[qk] = qk === 'on' ? t.checked : +t.value; if (!st.v.quiet.tz) q.tz = here;
        // both ends the same is no night at all: the other end keeps the hours there were between them (8 AM to 4 PM for somebody who works nights)
        if (qk !== 'on' && +t.value === +st.v.quiet[qk === 'from' ? 'to' : 'from']) { var ln = ((+st.v.quiet.to - +st.v.quiet.from + 1440) % 1440) || 480; q[qk === 'from' ? 'to' : 'from'] = (+t.value + (qk === 'from' ? ln : 1440 - ln)) % 1440; }
        post({ quiet: q }).then(function (j) { if (!j || !j.ok) { var m = U.qs('#aur-almsg', box).textContent; draw(); say(m, 'bad'); } }); return;
      }
      if (t.dataset.alk) { var o = {}, on = t.checked; o[t.dataset.alk] = on; post({ kinds: o }).then(function (j) { if (!j || !j.ok) t.checked = !on; }); return; }
      if (t.dataset.alp) {
        if (!t.checked) { U.store.set('aur_notify', false); say('Pop-ups off on this device'); return; }
        Notification.requestPermission().then(function (p) {
          if (p === 'granted') { U.store.set('aur_notify', true); say('Pop-ups on while the room is open on this device', 'good'); }
          else { t.checked = false; say('The browser said no to notifications. You can allow them in its site settings.', 'bad'); }
        });
      }
    });
    box.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      if (f.dataset.alf === 'mail') { say('Sending a code…'); post({ email: U.qs('#aur-alm', f).value }); }
      if (f.dataset.alf === 'code') post({ code: U.qs('#aur-alc', f).value });
    });
    if (!srv) { draw(); return; }
    Promise.all([api('GET', '/api/alerts'), apCan() ? apSub().catch(function () { return null; }) : null, apCan() ? apPerm() : 'denied']).then(function (r) {
      st.v = r[0]; st.local = r[1]; st.perm = r[2]; if (r[0] && r[0].ok) AU.al = r[0];
      // the server forgot this device (signed out, the push service said it's gone): the local subscription is stale
      if (st.local && st.v && st.v.ok && !st.v.web.on) U.store.set('aur_push', false);
      draw();
      var m = U.qs('#aur-alm', box); if (m && !('ontouchstart' in window)) m.focus();
    });
  }

  // ================================================================== History: every bid, every sale
  DP.pages['auction-log'] = {
    title: 'Auction bid history',
    render: function (el, hsh) {
      ensureStarted();
      var f = { team: hsh.q.team || '', q: '', kind: /^(all|sales|calls|cm|chat)$/.test(hsh.q.show || '') ? hsh.q.show : 'bids', n: 300 };   // ?show=cm: the commissioner's changes
      el.innerHTML = pageHead(DP.pageHead('auction-log'), 'Every bid, sale and commissioner change, in order, for everyone to see. Max bids show when they bid, never before.') + '<div id="aur-res"></div><div class="card"><div class="controls" id="aur-lf" style="margin-top:0"></div><div id="aur-lt"></div></div>';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var v = AU.v;
        if (!v) { U.qs('#aur-res', el).innerHTML = ''; U.qs('#aur-lt', el).innerHTML = ''; return; }
        var sold = v.done.filter(function (d) { return !d.ret && !d.void; });
        var tot = sold.reduce(function (s, d) { return s + d.pay; }, 0);
        paint(U.qs('#aur-res', el), '<div class="card"><p style="margin:0">' + sold.length + ' sold for ' + fm(tot) + (v.status === 'done' ? ' in salary.' : ' in salary so far.') + '</p><div class="controls" style="margin-top:8px"><button class="btn sm" data-dl="history">' + ui.icon('download') + ' Full history CSV</button></div></div>');
        if (!U.qs('#aur-lf', el).innerHTML) {
          U.qs('#aur-lf', el).innerHTML = '<label>Team <select id="aur-ft"><option value="">Every team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === f.team ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
            '<label>Show <select id="aur-fk"><option value="bids">Bids & sales</option><option value="all">Everything</option><option value="sales">Sales only</option>' + (v.calls ? '<option value="calls">Contract calls</option>' : '') + '<option value="cm">Commissioner changes</option><option value="chat">Chat</option></select></label>' +
            '<input type="search" id="aur-fq" placeholder="Player" aria-label="Filter by player">';
          var fk = U.qs('#aur-fk', el); fk.value = f.kind; if (!fk.value) fk.value = f.kind = 'bids';
        }
        var BIDS = { open: 1, bid: 1, auto: 1, cm: 1, sold: 1, unsold: 1, reopen: 1, undo: 1, void: 1, trade: 1, untrade: 1 }, ql = DP.jumpNorm(f.q);
        var rows = AU.log.filter(function (e) {
          if (f.team && e.t !== f.team && e.t2 !== f.team) return false;
          if (ql && !(e.p && nameKey(e.n || pn(e.p)).indexOf(ql) >= 0) && !(e.t2 && nameKey(e.x || '').indexOf(ql) >= 0)) return false;
          if (f.kind === 'bids') return BIDS[e.k];
          if (f.kind === 'sales') return e.k === 'sold' || e.k === 'unsold';
          if (f.kind === 'calls') return e.k === 'call';
          if (f.kind === 'cm') return e.cm || e.rm;
          if (f.kind === 'chat') return e.k === 'chat' || e.k === 'note';
          return true;
        }).reverse();
        // the commissioner's changes that aren't bids (rosters brought in again, settings, the order) are in their own view: say so
        var hid = f.kind === 'bids' && !ql ? AU.log.filter(function (e) { return (e.cm || e.rm) && !BIDS[e.k] && e.k !== 'call' && (!f.team || e.t === f.team); }).length : 0;   // (contract calls: the list has a view for them)
        paint(U.qs('#aur-lt', el), '<p class="small muted">' + (rows.length === 1 ? '1 entry' : rows.length + ' entries, newest first') + (rows.length ? ', the times in ' + esc(zone(rows[0].at)) : '') + '.' + (hid ? ' ' + plural(hid, 'commissioner change') + (hid === 1 ? ' isn\'t' : ' aren\'t') + ' in this view (rosters, settings, order). <button type="button" class="btn sm" data-kind="cm">Show commissioner changes</button>' : '') + '</p><ol class="aur-feed aur-feed-l">' + rows.slice(0, f.n).map(function (e) { return feedRow(e, true, true); }).join('') + '</ol>' + (rows.length > f.n ? '<p class="tbl-more"><button class="btn sm" data-more="1">Show ' + Math.min(500, rows.length - f.n) + ' more</button></p>' : ''));
      }
      draw(); live(el, function () { inPlace(el, '#aur-lt p, #aur-lt li', draw); });
      el.addEventListener('change', function (e) { if (e.target.id === 'aur-ft') { f.team = e.target.value; f.n = 300; draw(); } if (e.target.id === 'aur-fk') { f.kind = e.target.value; f.n = 300; draw(); } });
      el.addEventListener('input', function (e) { if (e.target.id === 'aur-fq') { f.q = e.target.value; f.n = 300; draw(); } });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.more) { f.n += 500; draw(); }
        if (b.dataset.kind) { f.kind = b.dataset.kind; f.n = 300; var fk = U.qs('#aur-fk', el); fk.value = f.kind; draw(); fk.focus(); }
        if (b.dataset.hist) lotHistory(b.dataset.hist);
        if (b.dataset.dl) download(b.dataset.dl);
      });
    }
  };
  // what the league's sheet writes the season after a deal. A player won here goes back to the auction, whatever his age,
  // as the sheet has all 15 under-27 players won in 2026 (settings.wonRfa: an RFA instead). One kept on an RFA deal is an
  // RFA again if he's under the RFA age (27) on June 30 as it ends, else 'UFA | BID' (HQ's birth date; blank for a player
  // HQ doesn't have)
  function afterDeal(S, r) {
    var E = DP.E, hp = E && E.byId && E.byId[r.pid];
    var endY = +String(S.settings.firstSeason).slice(0, 4) + r.term;
    if (r.kind === 'grad') return 'RFA';                                   // his ELC ends: a decision again
    if (r.kind === 'elc' && r.ct === 'ELC1') return 'UFA | BID';           // the 1-year ELC extension ends in free agency
    if (!r.kind && !S.settings.wonRfa) return 'UFA | BID';
    if (!hp || !E.ageJune30) return '';
    return E.ageJune30(hp, endY - E.Y0) < ((E.RULES && E.RULES.rfaAge) || 27) ? 'RFA' : 'UFA | BID';
  }
  // the sheet's season columns: 8 of them, from the one picked on the Results page. A season's sheet starts with the season
  // before (the 2026-27 one with 2025-26), so the new one, for the auction's first season, does too
  function sheetOpts(S) {
    var y0 = +String(S.settings.firstSeason).slice(0, 4), f0 = +(U.store.get('aur_sheet0', '') || y0 - 1);
    if (!(f0 <= y0 && f0 >= y0 - 4)) f0 = y0 - 1;
    return { from: f0 + '-' + String(f0 + 1).slice(2), to: (f0 + 7) + '-' + String(f0 + 8).slice(2), after: function (r) { return afterDeal(S, r); } };
  }
  // both copies, one under the other: the contracts kept, then the players won
  AU.sheetCopy = function (S) { var o = sheetOpts(S); return A.toTsv(A.callRows(S, o).slice(1)) + A.toTsv(A.contractRows(S, o).slice(1)); };
  function download(kind) {
    var S = AU.state(); if (!S) return;
    var nm = String(S.settings.name || 'auction').replace(/[^\w-]+/g, '-').toLowerCase();
    U.download(nm + '-' + (kind === 'sheet' ? 'contract-sheet-rows' : kind) + '.csv', kind === 'results' ? A.resultsCsv(S) : kind === 'sheet' ? A.toCsv(A.contractRows(S, sheetOpts(S))) : A.historyCsv(S), 'text/csv');
  }
  // ================================================================== Results: who won each player, for how much and how long
  DP.pages['auction-results'] = {
    title: 'Auction results',
    render: function (el, hsh) {
      ensureStarted();
      var f = { team: hsh.q.team || '', sort: 'sale' }, eu = { open: {}, left: false };
      el.innerHTML = pageHead(DP.pageHead('auction-results'), 'Who won each player, the winning bid, what he pays after a hometown discount, and his contract years. Download it, or copy the rows straight into the league\'s contract sheet.') +
        '<div class="card aur-noprint"><div class="controls" id="aur-rf"></div><div class="controls"><button class="btn sm ghost" data-act="toexp">' + ui.icon('download') + ' Downloads and the sheet copy</button><button class="btn sm ghost" data-pr="1">' + ui.icon('print') + ' Print</button><span id="aur-r2e"></span></div></div>' +
        '<div id="aur-rpr"></div><div id="aur-rs"></div><div id="aur-ent" class="aur-noprint"></div><div id="aur-nsheet" class="aur-noprint"></div>' +
        '<div class="card aur-noprint" id="aur-exp"><h2>Downloads</h2><div class="controls" id="aur-r0w"></div><div class="controls" style="margin-top:8px"><button class="btn sm" data-dl="results">' + ui.icon('download') + ' Results CSV</button><button class="btn sm" data-dl="sheet">' + ui.icon('download') + ' Contract sheet rows (CSV)</button><button class="btn sm" data-cp="sheet">' + ui.icon('copy') + ' Copy for Google Sheets</button>' + '<span id="aur-kdl"></span>' + '<button class="btn sm" data-pr="1">' + ui.icon('print') + ' Print</button></div><p class="small muted" style="margin:6px 0 0">The contract-sheet rows use the league sheet\'s own columns, with GM the team he\'s with now, after any trade here (Player, Team, Position, GM, Age, Salary, Contract, Contract Signed, Term Length, Offseason Action Required, then eight seasons in $M, with what he is the season after the deal: UFA | BID for a player won here' + (AU.v && AU.v.settings.wonRfa ? ' (RFA when he\'s under 27 on June 30 as it ends)' : '') + ').<b> The first season column has to be the same as your sheet\'s,</b> or every salary lands a year off. The copy leaves out the header so it pastes under the sheet\'s last row.</p></div>';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var v = AU.v, S = AU.state(), box = U.qs('#aur-rs', el);
        if (!v || !S) { box.innerHTML = '<p class="muted">Sign in to an auction, or start a practice one, to see results.</p>'; U.qs('#aur-kdl', el).innerHTML = ''; return; }
        if (!U.qs('#aur-rf', el).innerHTML) {
          U.qs('#aur-rf', el).innerHTML = '<label>Team <select id="aur-rt"><option value="">Every team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === f.team ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
            '<label>Order <select id="aur-ro"><option value="sale">Order sold</option><option value="pay">Highest salary first</option><option value="team">By team</option></select></label>';
          U.qs('#aur-r0w', el).innerHTML = (function () { var y0 = +String(v.settings.firstSeason).slice(0, 4), cur = sheetOpts(S).from, o = ''; for (var y = y0 - 4; y <= y0; y++) { var k = y + '-' + String(y + 1).slice(2); o += '<option value="' + y + '"' + (k === cur ? ' selected' : '') + '>' + k + (y === y0 - 1 ? ' (the new ' + (y0 + '-' + String(y0 + 1).slice(2)) + ' sheet)' : y === y0 - 2 ? ' (the ' + (y0 - 1) + '-' + String(y0).slice(2) + ' sheet)' : '') + '</option>'; } return '<label>Contract sheet\'s first season column <select id="aur-r0">' + o + '</select></label>'; })();
        }
        paint(U.qs('#aur-rpr', el), AU.conn.mode === 'practice' ? '<div class="callout warn"><b>A practice auction: these sales are made up.</b> Fantrax and the contract sheet stay as they are. Everything below is how it looks after a real one.</div>' : '');
        paint(U.qs('#aur-kdl', el), (v.calls || []).some(function (c) { return c.pick > 0; }) ? '<button class="btn sm" data-cpk="1" title="Players kept in a contract call: these rows replace the ones the sheet has for them now">' + ui.icon('copy') + ' Copy the kept contracts</button>' : '');
        var set0 = v.settings, all = A.results(S), rows = all.filter(function (r) { return !f.team || r.t === f.team || r.now === f.team; }), nowT = function (r) { return r.now !== r.t ? '<span class="small muted aur-now">then traded to ' + esc(tname(r.now)) + '</span>' : ''; };
        if (f.sort === 'pay') rows = rows.slice().sort(function (a, b) { return b.pay - a.pay || a.i - b.i; });
        else if (f.sort === 'team') rows = rows.slice().sort(function (a, b) { return a.team < b.team ? -1 : a.team > b.team ? 1 : b.pay - a.pay; });
        var sum = function (rs, k) { return rs.reduce(function (s, r) { return s + r[k]; }, 0); };
        var htd = all.filter(function (r) { return r.htd; });
        var h = '<div class="card"><h2>' + esc(v.settings.name) + ' <span class="faint">' + (v.status === 'done' ? '(final)' : v.status === 'setup' ? '(not open yet)' : '(so far: the auction is still open)') + '</span></h2>' +
          '<p>' + plural(all.length, 'player') + ' sold for ' + fm(sum(all, 'pay')) + ' in salary' + (htd.length ? ' (' + htd.length + ' with a hometown discount, ' + fm(sum(htd, 'bid') - sum(htd, 'pay')) + ' off)' : '') + '. Contracts start in ' + esc(v.settings.firstSeason) + '.</p>';
        if (!rows.length) h += '<p class="muted">' + (all.length ? 'Nothing sold to this team yet.' : 'Nothing sold yet.') + '</p>';
        else h += '<div class="tbl-wrap"><table class="t aur-res"><thead><tr><th class="num fxc-ph">#</th><th>Player<span class="aur-rpt"> and team</span></th><th>Team</th><th class="num">Bid</th><th class="num">Pays</th><th class="num">Years</th><th class="fxc-ph">Seasons</th><th class="fxc-ph">Then</th><th class="fxc-ph">Nominated by</th><th class="num fxc-ph">Bids</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr><td class="num fxc-ph">' + r.i + '</td><td>' + pl(r.pid, r.n) + ' <span class="faint small aur-rpl">' + pline(r.pid) + '</span><span class="small muted aur-rpt">' + esc(tname(r.t)) + ' ' + nowT(r) + '</span></td><td>' + chip(r.t) + nowT(r) + '</td><td class="num">' + fm(r.bid) + '</td>' +
              '<td class="num">' + fm(r.pay) + (r.htd ? ' <span title="Hometown discount">' + ui.icon('home') + '</span>' : '') + '</td><td class="num">' + r.term + '</td><td class="small fxc-ph">' + '<span class="nw">' + esc(r.first) + (r.term > 1 ? ' to</span> <span class="nw">' + esc(r.last) : '') + '</span>' + '</td><td class="small fxc-ph">' + (esc(afterDeal(S, r).replace(' | BID', '')) || '<span class="faint">?</span>') + '</td><td class="small fxc-ph">' + esc(r.nomBy) + '</td><td class="num fxc-ph"><button class="linkbtn" data-hist="' + esc(r.id) + '" aria-label="Bids on ' + esc(r.n) + '">' + r.bids + '</button></td></tr>';
          }).join('') + '</tbody></table></div>';
        h += '</div>';
        // the contracts kept before it opened: they go on the sheet too, in place of each player's old row
        var kept = (v.calls || []).filter(function (c) { return c.pick > 0 && (!f.team || c.t === f.team || c.to === f.team); }).sort(function (a, b) { return b.a - a.a; });
        if (v.calls) h += '<div class="card"><h2>Kept before the auction <span class="faint">(' + kept.length + ')</span></h2>' + (v.status === 'setup' ? '<p class="small muted">Contract calls can still change until the auction opens.</p>' : '') + (kept.length ? '<details data-prt="1"><summary>' + kept.length + ' contracts, ' + fm(kept.reduce(function (s, c) { return s + c.a; }, 0)) + ' for ' + esc(v.settings.firstSeason) + '</summary><div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th>Team</th><th class="num">Pays</th><th class="num">Years</th><th>Contract</th><th class="fxc-ph">Then</th></tr></thead><tbody>' +
          kept.map(function (c) { var ct = A.callCt(c); return '<tr><td>' + pl(c.id, c.n) + ' <span class="faint small">' + esc([c.pos, c.nhl].filter(Boolean).join(' · ')) + '</span></td><td>' + chip(c.t) + (c.to ? '<span class="small muted aur-now">then traded to ' + esc(tname(c.to)) + '</span>' : '') + '</td><td class="num">' + fm(c.a) + '</td><td class="num">' + c.pick + '</td><td class="small">' + ct + '</td><td class="small fxc-ph">' + (esc(afterDeal(S, { pid: c.id, term: c.pick, kind: c.kind, ct: ct }).replace(' | BID', '')) || '<span class="faint">?</span>') + '</td></tr>'; }).join('') + '</tbody></table></div></details>' : '<p class="muted small">Nobody kept yet.</p>') + '</div>';
        // each team's haul, and (with the cap) where it leaves them
        var caps = A.capsOn(S), by = {};
        all.forEach(function (r) { (by[r.t] = by[r.t] || []).push(r); });
        h += '<div class="card"><h2>By team</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Players</th><th class="num">Salary won</th><th class="num fxc-ph">Biggest</th><th class="num">' + (caps ? esc(v.settings.firstSeason) + ' cap space left' : 'Money left') + '</th>' + (caps && (S.settings.caps || []).length > 1 ? '<th class="num">' + esc(A.season(S, 1)) + ' room</th>' : '') + '<th class="num">Open spots left</th></tr></thead><tbody>' +
          v.teams.map(function (x) {
            var w = by[x.t] || [], top = w.slice().sort(function (a, b) { return b.pay - a.pay; })[0], rm = A.room(S, x.t), nx = caps && (S.settings.caps || []).length > 1 ? A.seasonRoom(S, x.t, 1) : null;
            return '<tr' + (f.team === x.t ? ' class="hl"' : '') + '><td>' + chip(x.t) + '</td><td class="num">' + w.length + '</td><td class="num">' + fm(sum(w, 'pay')) + '</td><td class="num small fxc-ph">' + (top ? esc(top.n) + ' ' + fm(top.pay) : '<span class="faint">none</span>') + '</td>' +
              '<td class="num' + (rm.money < 0 ? ' bad' : '') + '">' + fm(rm.money) + '</td>' + (caps && (S.settings.caps || []).length > 1 ? '<td class="num' + (nx != null && nx < 0 ? ' bad' : '') + '">' + (nx == null ? '<span class="faint">no cap</span>' : fm(nx)) + '</td>' : '') + '<td class="num">' + rm.spotsLeft + '</td></tr>';
          }).join('') + '<tr class="aur-res-tot"><td>League</td><td class="num">' + all.length + '</td><td class="num">' + fm(sum(all, 'pay')) + '</td><td class="fxc-ph"></td><td></td>' + (caps && (S.settings.caps || []).length > 1 ? '<td></td>' : '') + '<td></td></tr></tbody></table></div>' +
          (caps ? '<p class="small muted">' + (A.tradesOn(S).length ? 'Players and salary are what each team won. What it has left counts the trades made since. ' : '') + 'Cap space left counts what each team leads right now too. The next season\'s room counts every contract won for its years, on top of what the team already had on the books.</p>' : '') + '</div>';
        paint(box, h);
        var eh = v.status === 'setup' ? '' : entryHtml(S, v, f.team, eu);
        paint(U.qs('#aur-ent', el), (set0.test && v.status !== 'setup' && (eh || AU.isCm()) ? '<div class="callout warn"><b>This is a test: nothing here has to go anywhere.</b> Entering it on Fantrax, the contract sheet and keeping the auction are for the real one. Look at them if you like, and leave Fantrax and the sheet alone.</div>' : '') + eh);
        paint(U.qs('#aur-nsheet', el), AU.nextSheetCard ? AU.nextSheetCard(v) + AU.recordCard(v) : '');   // (pages-auctionrecap.js)
        paint(U.qs('#aur-r2e', el), eh ? '<button class="btn sm ghost" data-act="toent">Enter on Fantrax</button>' : '');
      }
      draw(); live(el, draw);
      el.addEventListener('change', function (e) { if (e.target.id === 'aur-rt') { f.team = e.target.value; draw(); } if (e.target.id === 'aur-ro') { f.sort = e.target.value; draw(); } if (e.target.id === 'aur-r0') U.store.set('aur_sheet0', e.target.value);
        // (not saved: the tick goes back. The page has nothing new to draw then, and a player nobody entered stayed ticked)
        var tk = e.target, on = tk.checked; if (tk.dataset.ent) act({ type: 'cm.entered', pids: [tk.dataset.ent], sigs: [tk.dataset.sig], on: on ? 1 : 0 }, null).then(function (r) { if (!r.ok) tk.checked = !on; }); });
      el.addEventListener('toggle', function (e) { var d = e.target; if (d.dataset && d.dataset.entt) eu.open[d.dataset.entt] = d.open; }, true);   // (toggle doesn't bubble)
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.hist) lotHistory(b.dataset.hist);
        if (b.dataset.dl) download(b.dataset.dl);
        if (b.dataset.cp) { var S = AU.state(); if (!S) return; var rs = A.contractRows(S, sheetOpts(S)).slice(1); if (!rs.length) { U.toast('Nothing sold yet'); return; } U.copy(A.toTsv(rs), rs.length + ' rows copied: paste them under the contract sheet\'s last row'); }
        if (b.dataset.cpk) { var S1 = AU.state(), kr = S1 ? A.callRows(S1, sheetOpts(S1)).slice(1) : []; if (kr.length) U.copy(A.toTsv(kr), kr.length + ' rows copied: they replace these players\' rows on the contract sheet'); }
        if (b.dataset.pr) DP.printPage();
        if (b.dataset.act === 'toent') toView(U.qs('#aur-ent', el));
        if (b.dataset.act === 'entleft') { eu.left = !eu.left; draw(); }
        if (b.dataset.act === 'entcopy') {
          var S2 = AU.state(), er = S2 ? A.entries(S2).filter(function (x) { return !f.team || x.t === f.team; }).sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : b.sal - a.sal; }) : [];
          var tr = S2 ? A.tradeEntries(S2).filter(function (x) { return !f.team || x.t.indexOf(f.team) >= 0; }) : [];
          if (er.length) U.copy(A.toTsv([['Player', 'Fantasy team', 'Salary', 'Contract', 'Years']].concat(er.map(function (x) { return [x.n, tname(x.t), x.sal * 10000, x.ct, x.y]; }), tr.length ? [[''], ['Then the trades']] : [], tr.map(function (x) { return [x.x]; }))), er.length + ' contracts' + (tr.length ? ' and ' + plural(tr.length, 'trade') : '') + ' copied');
        }
        if (b.dataset.enta) act({ type: 'cm.entered', pids: b.dataset.enta.split(','), sigs: b.dataset.sigs.split(','), on: 1 }, 'Ticked', b);
        if (b.dataset.act === 'toexp') { var x = U.qs('#aur-exp', el); if (x) toView(x); }
      });
    }
  };

  // the checklist for typing the results into Fantrax (its API can't be written to): every contract won or kept, by team,
  // ticked off by the commissioner, and checked against Fantrax's own rosters once HQ reads the new season's league
  function entryHtml(S, v, team, eu) {
    var E = DP.E, L = A.entries(S), cm = AU.isCm(), fd = U.fxDate(), hq = DP.meta ? DP.meta.season : '', live = AU.conn.mode !== 'practice' && !!(E && fd && hq && String(hq) >= String(v.settings.firstSeason));
    if (!L.length || (!cm && v.status !== 'done')) return '';
    var won = {}, has = function (pid) { var p = E && E.byId[pid]; return p && p.gm ? { t: p.gm, sal: Math.round((p.sal || 0) / 10000), ct: p.ct || '' } : null; };
    L.forEach(function (x) {
      won[x.pid] = x.t;
      if (!live || !E.byId[x.pid] || fd.getTime() < x.at) { x.st = x.ok ? 'tick' : 'wait'; return; }
      x.df = A.entryDiff(x, has(x.pid), tname); x.st = x.df ? 'bad' : 'good';
    });
    // on a Fantrax roster without a contract from here: a deal that ended or a player let go, still to be taken off
    // (only from rosters read after the last sale: older ones still hold everybody's old deals)
    var last = L.reduce(function (m, x) { return Math.max(m, x.at); }, 0), off = !live || fd.getTime() < last ? [] : Object.keys(AU.pool).filter(function (pid) { var h = has(pid); return h && !won[pid] && h.ct !== 'MNR' && T(h.t); }).map(function (pid) { var h = has(pid); return { pid: pid, t: h.t, sal: h.sal, ct: h.ct }; });
    var TR = A.tradeEntries(S).filter(function (x) { return !team || x.t.indexOf(team) >= 0; }), trd = TR.filter(function (x) { return x.ok; }).length;
    var mine = function (x) { return !team || x.t === team; }, A1 = L.filter(mine), O1 = off.filter(mine), dn = function (x) { return x.st === 'good' || x.st === 'tick'; }, won9 = A1.filter(function (x) { return x.why === 'won'; }), kept9 = A1.filter(function (x) { return x.why === 'kept'; }), bad = A1.filter(function (x) { return x.st === 'bad'; });
    var pr = AU.conn.mode === 'practice';   // (an example: nothing to type anywhere)
    var o = '<div class="card"><h2>Enter on Fantrax <span class="faint">(' + (pr ? 'an example' : won9.filter(dn).length + ' of ' + won9.length + (kept9.length ? ' bought, ' + kept9.filter(dn).length + ' of ' + kept9.length + ' kept' : ' done')) + ')</span></h2><p class="small">' + (pr ? '<b>Leave Fantrax as it is: these sales are made up.</b> After a real auction each contract is typed in there by hand, and ticked off on this list. ' : '') +
      (pr || v.status === 'done' ? '' : '<b class="warn">The auction is still open: more can be added.</b> ') + (pr ? '' : 'Fantrax has no way to take these in as a file, so each contract is typed in there by hand.' + (cm ? ' Tick each one as you go: the ticks show on all your devices, and a sale corrected later comes back unticked.' : '')) + '</p>';
    if (kept9.length) o += '<p class="small">' + (won9.length ? '<b>' + won9.length + ' bought here</b> and <b>' : '<b>') + kept9.length + ' kept in a contract call</b>. The kept ones are on Fantrax already, but on their old deal: it was up, so each has a new salary and contract to enter.</p>';
    o += pr ? '<p class="small muted">Later it checks itself too: the right team, salary and contract for each player on Fantrax.</p>' : live ? '<p class="small"><b>Checked against Fantrax\'s rosters from ' + esc(U.fxText()) + '.</b> ✓ = there with the right team, salary and contract. Fantrax doesn\'t show the years here, so check those as you type them. Anything else says what Fantrax has; a player traded since the auction shows his new team.' + (bad.length ? ' <b class="warn">' + plural(bad.length, 'contract') + ' to enter or check.</b>' : A1.some(function (x) { return x.st === 'wait'; }) ? '' : ' <b class="good">Every team, salary and contract matches.</b>') + '</p>' :
      '<p class="small muted">HQ still reads Fantrax\'s ' + esc(hq || 'old') + ' league. Once it reads the ' + esc(v.settings.firstSeason) + ' one' + (cm ? ' (the "New season checklist" in docs/COMMISSIONER.md)' : '') + ', this list also checks itself: right team, salary and contract for each player.</p>';
    o += '<div class="controls"><button type="button" class="btn sm' + (eu.left ? ' primary' : '') + '" data-act="entleft" aria-pressed="' + eu.left + '">Only what\'s left</button><button type="button" class="btn sm" data-act="entcopy">' + ui.icon('copy') + ' Copy the list</button></div>';
    v.teams.forEach(function (x) {
      var R = A1.filter(function (r) { return r.t === x.t; }).sort(function (a, b) { return (a.why === 'kept') - (b.why === 'kept') || b.sal - a.sal; }), F = O1.filter(function (r) { return r.t === x.t; }).sort(function (a, b) { return b.sal - a.sal; }); if (!R.length && !F.length) return;
      var d = R.filter(dn).length, wb = R.filter(function (r) { return r.st === 'bad'; }).length, show = eu.left ? R.filter(function (r) { return !dn(r); }) : R, un = R.filter(function (r) { return !dn(r); }).map(function (r) { return r.pid; });
      if (eu.left && !show.length && !F.length) return;
      o += '<details class="aur-ent" data-entt="' + esc(x.t) + '"' + (eu.open[x.t] || (team && eu.open[x.t] !== false) ? ' open' : '') + '><summary>' + chip(x.t) + ' <span class="' + (d === R.length && !F.length ? 'good' : 'muted') + '">' + (d === R.length ? '✓ ' : '') + d + ' of ' + R.length + '</span>' + (wb ? ' <span class="warn">· ' + wb + ' to enter or check</span>' : '') + (F.length ? ' <span class="warn">· ' + F.length + ' to take off</span>' : '') + '</summary>';
      if (show.length) o += '<div class="tbl-wrap"><table class="t' + (cm ? ' aur-entt' : '') + '"><thead><tr>' + (cm ? '<th>Entered</th>' : '') + '<th>Player</th><th class="num">Salary</th><th>Contract</th><th class="num">Years</th>' + (live ? '<th>On Fantrax</th>' : '') + '</tr></thead><tbody>' + show.map(function (r) {
        return '<tr>' + (cm ? '<td><label class="aur-tk"><input type="checkbox" data-ent="' + esc(r.pid) + '" data-sig="' + esc(r.sig) + '"' + (r.ok ? ' checked' : '') + ' aria-label="' + esc(r.n) + ' entered on Fantrax"></label></td>' : '') + '<td>' + pl(r.pid, r.n) + (r.why === 'kept' ? ' <span class="faint small">kept, new deal</span>' : '') + '</td><td class="num">' + fm(r.sal) + '</td><td>' + r.ct + '</td><td class="num">' + r.y + '</td>' + (!live ? '' : '<td class="small">' +
          (r.st === 'good' ? '<span class="good">✓</span>' : r.st === 'bad' ? '<span class="warn">' + esc(r.df) + '</span>' : '<span class="faint">' + (E.byId[r.pid] ? 'sold after these rosters' : 'HQ doesn\'t have this player: check by hand') + '</span>') + '</td>') + '</tr>';
      }).join('') + '</tbody></table></div>';
      if (cm && un.length > 1 && !live) o += '<p><button type="button" class="btn sm ghost" data-enta="' + esc(un.join(',')) + '" data-sigs="' + esc(R.filter(function (r) { return !dn(r); }).map(function (r) { return r.sig; }).join(',')) + '">Tick all ' + un.length + ' for ' + esc(x.name) + '</button></p>';
      if (F.length) o += '<p class="small"><b>Still on this roster, not won or kept here:</b> ' + F.map(function (r) { return pl(r.pid) + ' (' + fm(r.sal) + ', ' + esc(r.ct || 'no contract') + ')'; }).join(', ') + '. Take them off, unless the team picked one up after the auction.</p>';
      o += '</details>';
    });
    if (TR.length && !(eu.left && trd === TR.length)) o += '<h3 class="aur-h3">Then the trades <span class="' + (trd === TR.length ? 'good' : 'muted') + '">' + (trd === TR.length ? '✓ ' : '') + trd + ' of ' + TR.length + '</span></h3><p class="small muted">Enter these after the contracts above, which are with the team that won or kept each player.</p><ul class="aur-adm aur-tre">' + TR.filter(function (x) { return !eu.left || !x.ok; }).map(function (x) {
      return '<li>' + (cm ? '<label class="aur-tk"><input type="checkbox" data-ent="' + esc(x.pid) + '" data-sig="' + esc(x.sig) + '"' + (x.ok ? ' checked' : '') + '> <span>' + esc(x.x) + '</span></label>' : esc(x.x)) + '</li>';
    }).join('') + '</ul>';
    return o + '</div>';
  }

  // ================================================================== Teams: budgets, spots, who has what
  // the order of its table: the heading tapped last, kept on this device ('-' before it: the other way round). Until then the most money left comes first
  var TSORT = { name: function (x) { return x.name.toLowerCase(); }, max: function (x) { return Math.max(0, x.maxNow); }, money: function (x) { return x.money; }, spots: function (x) { return x.spotsLeft; } };
  function tsort() { var s = String(U.store.get('aur_tsort', '') || ''), k = s.replace('-', ''); return TSORT[k] ? { k: k, back: s[0] === '-' } : { k: 'money', back: false }; }
  function byTeam(list) {
    var o = tsort(), f = TSORT[o.k], up = (o.k === 'name') !== o.back ? 1 : -1;
    return list.slice().sort(function (a, b) { var x = f(a), y = f(b); return x < y ? -up : x > y ? up : TSORT.name(a) < TSORT.name(b) ? -1 : 1; });
  }
  function thSort(k, words, cls) {
    var o = tsort(), on = o.k === k, down = (k === 'name') === o.back;
    return '<th' + (cls ? ' class="' + cls + '"' : '') + ' aria-sort="' + (!on ? 'none' : down ? 'descending' : 'ascending') + '"><button type="button" class="aur-ths" data-tsort="' + k + '">' + words + (on ? '<span aria-hidden="true">\u00a0' + (down ? '▾' : '▴') + '</span>' : '') + '</button></th>';
  }
  DP.pages['auction-teams'] = {
    title: 'Auction teams',
    render: function (el, hsh) {
      ensureStarted();
      var open = hsh.q.team || AU.me().t || '';
      el.innerHTML = pageHead('🧾 Teams & cap', 'Your cap season by season, then every team\'s money and roster spots, live.') + '<div id="aur-tp"></div><div id="aur-tt"></div>';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var v = AU.v, S = AU.state(); if (!v) { U.qs('#aur-tt', el).innerHTML = ''; U.qs('#aur-tp', el).innerHTML = ''; return; }
        var me = AU.me().t, set = v.settings, capsOn = A.capsOn(S), s1 = capsOn && set.caps.length > 1 ? A.season(S, 1) : '';
        paint(U.qs('#aur-tt', el), '<div class="card"><h2>Every team</h2><p class="small muted">Tap a team for its cap sheet, or a heading to sort by it. "Can bid up to" is on one player: the money left' + (set.reserve ? ', less ' + fm(set.minBid) + ' for each other open spot' + (lowOn(set) ? ' (and the ' + fm(set.minBid - A.payFor({ settings: set, pool: { x: { htd: 'x' } } }, 'x', 'x', set.minBid)) + ' saved on a hometown player it leads at the minimum, until he\'s won)' : '') : '') + '.' + (capsOn ? ' "Going in" is the ' + esc(set.firstSeason) + ' cap space before the auction' + (A.tradesOn(S).length ? ', with the trades made since' : '') + '.' : '') + '</p>' +
          '<div class="tbl-wrap"><table class="t aur-tsr"><thead><tr>' + thSort('name', 'Team') + thSort('max', 'Can bid up to', 'num') + thSort('money', 'Left now', 'num') + thSort('spots', 'Open spots', 'num') + '<th class="num">Won</th><th class="num">Leading</th><th class="num">Going in</th>' + (s1 ? '<th class="num">' + esc(s1) + ' left</th>' : '') + (set.nomMode === 'tokens' ? '<th class="num">Nominations</th>' : '') + '</tr></thead><tbody>' +
          byTeam(v.teams).map(function (x) {
            var nr = s1 ? A.seasonRoom(S, x.t, 1) : null;
            return '<tr class="' + (x.t === me ? 'mine' : '') + '"><td><button class="linkbtn" data-team="' + esc(x.t) + '">' + chip(x.t, x.t === open) + '</button></td><td class="num"><b>' + fm(Math.max(0, x.maxNow)) + '</b></td><td class="num">' + under(x.money, capsOn ? 'over the cap' : 'over budget') + '</td><td class="num">' + x.spotsLeft + '</td><td class="num">' + x.won + (x.paid ? ' · ' + fm(x.paid) : '') + '</td><td class="num">' + x.leads + (x.leads ? ' · ' + fm(x.lead) : '') + '</td><td class="num">' + fm(x.budget) + '</td>' +
              (s1 ? '<td class="num">' + (nr == null ? '–' : under(nr, 'over the cap')) + '</td>' : '') + (set.nomMode === 'tokens' ? '<td class="num">' + (v.tok[x.t] || 0) + '</td>' : '') + '</tr>';
          }).join('') + '</tbody></table></div></div>');
        paint(U.qs('#aur-tp', el), open && T(open) ? teamPanel(S, v, open) : '');
      }
      draw(); live(el, draw);
      // "My cap": straight to that team's sheet when messages at the top (contract calls, a pause) push it off the screen
      if (hsh.q.team) setTimeout(function () { var c = U.qs('#aur-tp .card', el); if (c && el.isConnected && c.getBoundingClientRect().top > window.innerHeight / 3) c.scrollIntoView({ block: 'start' }); }, 60);
      el.addEventListener('click', function (e) {
        var s = e.target.closest('[data-tsort]'), o = tsort(); if (s) { U.store.set('aur_tsort', (o.k === s.dataset.tsort && !o.back ? '-' : '') + s.dataset.tsort); draw(); return; }
        var b = e.target.closest('[data-team]'); if (b) { open = b.dataset.team; draw(); var tp = U.qs('#aur-tp .card', el); if (tp) tp.scrollIntoView({ block: 'start' }); }
      });
    }
  };
  // an amount under zero: red, and what that means in words under it (what: "over the cap")
  function under(m, what) { return m < 0 ? '<span class="bad">' + fm(m) + '<br><span class="small nw">' + what + '</span></span>' : fm(m); }
  // one team: its cap by season (cap, contracts on the books, won here, leading, room), the contracts behind it, and
  // what it has won and leads in the auction
  var booksOpen = false;   // the page draws itself again on every bid: the contracts stay open once opened
  document.addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('aur-sheet') && e.target.isConnected) booksOpen = e.target.open; }, true);
  // the part of "Contracts" that isn't signed yet: players whose ELC or next deal isn't signed (marked in the list below the table).
  // None for a season whose total the commissioner typed: what is in that number isn't known
  function projRow(cap, seasons) {
    var R = cap.sheet || [], any = 0, sum = function (L, k) { return L.reduce(function (a, r) { return a + (r.c[k] || 0); }, 0); }, est = R.filter(function (r) { return r.est; });
    if (est.some(function (r) { return r.ek == null; })) return '';   // (an auction set up before the sheet said from which season)
    var c = seasons.map(function (k) { var p = sum(R, k) + ((cap.dead || [])[k] || 0) === (cap.com[k] || 0) ? sum(est.filter(function (r) { return r.ek <= k; }), k) : 0; if (p) any = 1; return '<td class="num">' + (p ? fm(p) : '–') + '</td>'; }).join('');
    return any ? '<tr class="aur-proj small muted"><td>of it not signed yet</td>' + c + '</tr>' : '';
  }
  function teamPanel(S, v, t) {
    var x = T(t), set = v.settings, capsOn = A.capsOn(S) && x.cap, won = v.done.filter(function (d) { return A.holder(d) === t && !d.ret && !d.void; }), leads = v.lots.filter(function (l) { return l.by === t; }), away = v.done.filter(function (d) { return d.by === t && d.to && !d.ret && !d.void; });
    var h = '<div class="card"><h2>' + chip(t, true) + '</h2>', books = '';
    if (capsOn) {
      var n = Math.min(set.caps.length, 6), seasons = []; for (var k = 0; k < n; k++) seasons.push(k);
      var sumBy = function (arr, k) { return arr.reduce(function (a, d) { return a + (d.term > k ? d.pay : 0); }, 0); };
      var leadBy = function (k) { return leads.reduce(function (a, l) { return a + (A.term(S, l.bid) > k ? A.payFor(S, t, l.pid, l.bid) : 0); }, 0); };
      h += '<h3 class="aur-h3">Cap by season</h3><div class="tbl-wrap"><table class="t aur-capt"><thead><tr><th><span class="sr-only">Season</span></th>' + seasons.map(function (k) { return '<th class="num">' + esc(A.season(S, k)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        '<tr><td>Cap</td>' + seasons.map(function (k) { return '<td class="num">' + fm(set.caps[k]) + '</td>'; }).join('') + '</tr>' +
        (x.cap.adj.some(function (a) { return a; }) ? '<tr><td>Traded cap &amp; adjustments</td>' + seasons.map(function (k) { var a = x.cap.adj[k] || 0; return '<td class="num">' + (a ? (a > 0 ? '+' : '-') + fm(Math.abs(a)) : '–') + '</td>'; }).join('') + '</tr>' : '') +
        '<tr><td>Contracts' + (x.cap.dead && x.cap.dead.some(function (a) { return a; }) ? ' and dead cap' : '') + '</td>' + seasons.map(function (k) { return '<td class="num">-' + fm(x.cap.com[k] || 0) + '</td>'; }).join('') + '</tr>' + projRow(x.cap, seasons) +
        '<tr><td>' + (away.length || won.some(function (d) { return d.to; }) ? 'From the auction' : 'Won here') + '</td>' + seasons.map(function (k) { var w = sumBy(won, k); return '<td class="num">' + (w ? '-' + fm(w) : '–') + '</td>'; }).join('') + '</tr>' +
        '<tr><td>Leading now</td>' + seasons.map(function (k) { var l = leadBy(k); return '<td class="num">' + (l ? '-' + fm(l) : '–') + '</td>'; }).join('') + '</tr>' +
        '<tr class="aur-room"><td><b>Room left</b></td>' + seasons.map(function (k) { return '<td class="num"><b>' + under(A.seasonRoom(S, t, k), 'over the cap') + '</b></td>'; }).join('') + '</tr>' +
        '</tbody></table></div><p class="small muted">The caps are the auction\'s settings (set up from the league\'s: the NHL cap; the ones past next season aren\'t announced yet). ' +
        (set.caps.length < 2 ? '' : set.futureCap === 'block' ? 'A bid that would put the team over a later season\'s cap is refused.' : set.futureCap === 'warn' ? 'A bid that would put the team over a later season\'s cap is allowed, with a warning.' : '') + '</p>';
      if (x.cap.sheet && x.cap.sheet.length) {
        books = '<details class="aur-sheet"' + (booksOpen ? ' open' : '') + '><summary>Contracts on the books (' + x.cap.sheet.length + ')</summary><div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th>Contract</th>' + seasons.map(function (k) { return '<th class="num">' + esc(A.season(S, k)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          x.cap.sheet.map(function (r) { return '<tr><td>' + esc(r.n) + ' <span class="faint small">' + esc(r.pos || '') + '</span></td><td class="small">' + esc(r.ct || '') + (r.est ? ' <span class="badge" title="An ELC or RFA decision not made yet, at the default call\'s cost">~ not signed</span>' : '') + '</td>' + seasons.map(function (k) { var c = r.c[k]; return '<td class="num">' + (c == null ? '' : c ? (r.ek <= k ? '~' : '') + fm(c) : '$0') + '</td>'; }).join('') + '</tr>'; }).join('') +
          (x.cap.dead && x.cap.dead.some(function (a) { return a; }) ? '<tr><td>Dead cap</td><td></td>' + seasons.map(function (k) { return '<td class="num">' + (x.cap.dead[k] ? fm(x.cap.dead[k]) : '') + '</td>'; }).join('') + '</tr>' : '') +
          // the rows add up to "Contracts on the books" above, unless the commissioner has corrected the total since
          '<tr class="aur-room"><td><b>Total</b></td><td></td>' + seasons.map(function (k) {
            var sum = x.cap.sheet.reduce(function (a, r) { return a + (r.c[k] || 0); }, 0) + ((x.cap.dead || [])[k] || 0), com = x.cap.com[k] || 0;
            return '<td class="num"><b>' + fm(sum) + '</b>' + (sum !== com ? '<br><span class="faint small" title="The commissioner corrected this season\'s total on the cap sheet; the room counts the corrected number">counted: ' + fm(com) + '</span>' : '') + '</td>';
          }).join('') + '</tr>' +
          '</tbody></table></div><p class="small muted">From HQ\'s contract data when the auction was set up. "~": not signed yet, an ELC or RFA decision at the default call\'s cost; the commissioner can correct any team\'s numbers.</p></details>';
      }
    }
    h += '<h3 class="aur-h3">Won</h3>' + (won.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th class="num">Bid</th><th class="num">Pays</th><th class="num">Years</th><th class="no-ph">Through</th></tr></thead><tbody>' + won.map(function (d) { return '<tr><td><b>' + esc(pn(d.pid)) + '</b> <span class="faint small">' + pline(d.pid) + (d.to ? ' · won by ' + esc(tname(d.by)) + ', then a trade' : '') + '</span></td><td class="num">' + fm(d.bid) + '</td><td class="num">' + fm(d.pay) + '</td><td class="num">' + d.term + '</td><td class="no-ph">' + esc(A.thru(S, d.term)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted small">Nobody yet.</p>') +
      (away.length ? '<p class="small muted">Won and traded since: ' + away.map(function (d) { return esc(pn(d.pid)) + ' (now with ' + esc(tname(d.to)) + ')'; }).join(', ') + '.</p>' : '') +
      '<h3 class="aur-h3">Leading now</h3>' + (leads.length ? '<ul class="aur-sold">' + leads.map(function (l) { return '<li><b>' + esc(pn(l.pid)) + '</b> ' + fm(l.bid) + ' · ' + years(A.term(S, l.bid)) + ' · ' + clk(l.ends, v.paused) + ' left</li>'; }).join('') + '</ul>' : '<p class="muted small">Nobody right now.</p>');
    return h + books + '</div>';
  }

  // ================================================================== Rules: in plain words, from the auction's own settings
  DP.pages['auction-rules'] = {
    title: 'Auction rules',
    render: function (el) {
      ensureStarted();
      el.innerHTML = pageHead('📖 How the auction works', '<span id="aur-rl0"></span>') + '<div id="aur-rl"></div>';
      var plan = null;   // (signed out: the league's own defaults, below the door)
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        paint(U.qs('#aur-rl0', el), AU.v ? 'The rules below come from this auction\'s settings, so they\'re always the ones in force.' : 'Bidding, budgets, nominations and contracts, in plain words.');
        var set = AU.v ? AU.v.settings : (plan = plan || hqSetup({ noPool: 1 }).settings), S = AU.state(), sl = set.sleep, noNom = A.noNoms(set);
        var h = '<p class="small">' + guideLink('The quick guide with pictures (PDF)') + (set.test ? ' is written for the real auction. This is a test: its clocks and nominations are the ones below.' : ': two pages for managers, one for the commissioner.') + ' New to it? <a href="#/auction-room?show=1">Show me around</a>: a tour of the room that lets you try things as you go, on a practice auction.</p><div class="grid g2"><div class="card"><h2>Bidding</h2><ul class="aur-rules">' +
          '<li>A nomination opens a player at the nominator\'s opening bid (at least <b>' + fm(set.minBid) + '</b>). The nominator leads.</li>' +
          '<li>Each bid is at least <b>' + fm(set.step) + '</b> over the current one' + (set.stepTiers || []).map(function (r) { return ', from ' + fm(r[0]) + ' at least <b>' + fm(r[1]) + '</b>'; }).join('') + '. You can\'t outbid yourself.</li>' +
          (AU.conn && AU.conn.mode === 'practice' ? '' : '<li><b>A wrong bid?</b> Tap <b>Report</b> at the top at once and say so: only the commissioner can take a bid back.</li>') +
          ((set.unit || 1) > 1 ? '<li>Bids are in whole steps of <b>' + fm(set.unit) + '</b> (e.g. ' + fm(set.minBid + set.unit) + ', not ' + fm(set.minBid + set.unit + 1) + ').</li>' : '') +
          (set.maxBid ? '<li>Nobody can bid more than <b>' + fm(set.maxBid) + '</b> on one player.</li>' : '') +
          '<li><b>Max bids</b> are private. Set one and the room bids for you, one step at a time, only as high as it takes to lead, up to your max. If two maxes are equal, the one set first wins. A max set before a player is nominated goes in the moment he is. ' +
            (set.outbid === 'same' ? 'Outbid on one player, with a max on another too and money for only one of them, your team answers where it was just outbid.' : 'With maxes on two players and money for only one, the one whose clock ends first gets it.') + ' The other max waits, and bids by itself if there\'s money again while he\'s up.</li>' +
          '<li>A player is sold when his clock runs out. The clock starts at <b>' + A.secsTxt(set.openSecs) + '</b>' + (!set.extSecs ? '; a new high bid adds nothing' : set.extMode === 'add' ? '; every new high bid adds <b>' + A.secsTxt(set.extSecs) + '</b> to it' + (set.extMax ? ' (never more than ' + A.secsTxt(set.extMax) + ' left)' : ', with no limit') : '; any new high bid leaves at least <b>' + A.secsTxt(set.extSecs) + '</b> on it') + '. ' + (set.lockRules ? 'If the commissioner has to change the clocks while it runs,' : 'The commissioner can change the clocks while it runs:') + ' everyone\'s room follows at once, and players already up keep the time they have.</li>' +
          (sl.on ? '<li><b>Overnight pause:</b> clocks stop from ' + esc(A.hhmm(sl.from)) + ' to ' + esc(A.hhmm(sl.to)) + ' ' + esc(tzName(sl.tz)) + ' time. ' + (set.sleepBids ? 'Bids still count overnight; nothing closes until morning.' : 'Nobody can bid or put a player up then, and nothing closes until morning.') + '</li>' : '') +
          '</ul></div><div class="card"><h2>Budgets and spots</h2><ul class="aur-rules">' +
          (A.capsOn(S || { settings: set }) ? '<li>Each team\'s budget is its <b>cap space for ' + esc(set.firstSeason) + '</b>: the ' + fm(set.caps[0]) + ' cap, plus or minus traded cap, minus the contracts already on its books and dead cap. Players won and players you lead both count against it. <a href="#/auction-teams">Every team\'s cap sheet</a>.</li>' +
            '<li>Later seasons: a multi-year deal counts against each season it runs. ' + (set.caps.length < 2 ? 'This auction has no cap for them, so no bid is checked against one.' : set.futureCap === 'block' ? 'A bid that would put a team over a later season\'s cap is <b>refused</b>.' : set.futureCap === 'warn' ? 'The room <b>warns</b> you when a bid would put you over a later season\'s cap (it still counts: clear room before then).' : 'The room doesn\'t check a bid against them.') + '</li>'
            : '<li>Each team has a budget for ' + esc(set.firstSeason) + ', set by the commissioner. Players won and players you lead both count against it.</li>') +
          (set.reserve ? '<li><b>Can bid up to</b> is the most you can bid on one player. It keeps ' + fm(set.minBid) + ' for each of your other open spots, so you can always fill your roster.' + (lowOn(set) ? ' While you lead a hometown player who\'d cost you less than ' + fm(set.minBid) + ', the difference stays kept too, until he\'s won: outbid on him, you need all of it for that spot again.' : '') + '</li>' : '<li><b>Can bid up to</b> is the most you can bid on one player. Nothing is kept for your other open spots, so watch what you leave yourself.</li>') +
          '<li>A team with no open spots left (counting the players it leads) can\'t nominate or bid.</li>' +
          '<li><b>Trades</b> between teams go on while it runs. Tell the commissioner, who enters them here: contracts, players won and cap space move at once. A player won here stays on the results under the team that won him.</li>' +
          (set.htdPct ? '<li><b>Hometown discount:</b> the team that had a player on its roster continuously from the trade deadline until he became a free agent pays ' + (100 - set.htdPct) + '% of its winning bid (' + (set.minSalary > set.minBid * (100 - set.htdPct) / 100 ? 'never under ' + fm(set.minSalary) + (set.minSalary > set.minBid ? '; a smaller bid is paid as it is' : '') : 'a ' + fm(set.minBid) + ' win costs ' + fm(Math.round(set.minBid * (100 - set.htdPct) / 100))) + '). The bid itself still sets the years. Marked ' + ui.icon('home') + '.</li>' : '') +
          '</ul></div><div class="card"><h2>Nominations</h2><ul class="aur-rules">' +
          (noNom ? '<li>The <b>commissioner</b> puts the players up: teams have no nominations.</li>' : set.nomMode === 'tokens' ? '<li>Each team starts with <b>' + set.nomPerTeam + '</b> nomination' + (set.nomPerTeam === 1 ? '' : 's') + '. One comes back to the <b>' + (set.tokenTo === 'winner' ? 'winner' : 'nominator') + '</b> when a player is sold.' + (set.tokenTo === 'winner' ? ' If no player is up and a team with an open spot has none left, it gets one.' : '') + (set.remind ? ' The commissioner can send a reminder to teams that haven\'t used one; you can switch that off under Alerts.' : '') + '</li>' : '<li>Teams nominate in turn, in this order: ' + AU.v.order.map(function (t) { return esc(tname(t)); }).join(', ') + '.' + (set.nomSecs ? ' A team has <b>' + A.secsTxt(set.nomSecs) + '</b> to nominate before its turn passes.' : '') + ' You can pass. If every team lets its turn go by and no player is up, the auction pauses.</li>') +
          (set.maxLots ? '<li>' + (set.maxLots === 1 ? '<b>One player</b> is up at a time' : 'At most <b>' + set.maxLots + '</b> players are up at once') + '.</li>' : '') +
          (noNom ? '' : '<li><b>Nomination queue:</b> list players in your own order and the room puts them up for you' + (set.nomMode === 'turns' ? ', when your turn comes' + (set.nomSecs ? ' or only if it\'s about to run out' : '') : ' as soon as you can nominate') + ', with the room closed too. Private, like max bids.</li>') +
          '</ul></div>' + (!AU.v || AU.v.calls ? '<div class="card"><h2>Contract calls before it opens</h2><ul class="aur-rules"><li>Each player whose entry-level or RFA deal is up, and each graduated prospect, is <b>kept</b> (for how many years, at the league\'s price) or <b>let go</b>. A player let go is in the auction pool' + (set.htdPct ? ', with his team\'s hometown discount if it held him from the trade deadline on' : '') + '.</li>' +
            '<li>' + (set.callsWho === 'cm' ? 'The commissioner enters every team\'s calls.' : 'Each team makes its own on <a href="#/auction-calls">Contract calls</a>, and can change them until ' + (A.callsEnd(set) ? '<b>' + esc(when(set.callsBy)) + '</b>' : 'the auction opens') + '. Everyone sees them as they\'re made.') + '</li>' +
            '<li>A call nobody made by the start: ' + (set.callsDef === 'pool' ? 'he is <b>let go</b>.' : 'the <b>default call</b> stands: each one says what it is under Contract calls.') + '</li></ul></div>' : '') + '<div class="card"><h2>Contract length</h2><p class="small muted">The winning bid sets the years:</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Winning bid</th><th class="num">Years</th><th>Through</th></tr></thead><tbody>' +
          (set.minBid < set.bands[0][0] ? '<tr><td>Under ' + fm(set.bands[0][0]) + '</td><td class="num">1</td><td>' + esc(A.thru(S || { settings: set }, 1)) + '</td></tr>' : '') +
          set.bands.map(function (b, i) { var nx = set.bands[i + 1]; return '<tr><td>' + fm(b[0]) + (nx ? ' to under ' + fm(nx[0]) : ' and up') + '</td><td class="num">' + b[2] + '</td><td>' + esc(A.thru(S || { settings: set }, b[2])) + '</td></tr>'; }).join('') +
          '</tbody></table></div><p class="small muted">When it ends he ' + (set.wonRfa ? 'is an RFA if he\'s under 27 on June 30, else a free agent again.' : 'goes back to the auction, whatever his age.') + '</p></div><div class="card"><h2>The commissioner</h2><ul class="aur-rules">' + (set.lockRules ? '<li><b>The rules are locked</b> once the auction starts: a change after that is marked in the history as made after the start.</li>' : '') + '<li>Can pause and resume (clocks keep their time), change ' + (set.lockRules ? 'a setting (see above)' : 'any setting') + ', enter a trade between two teams, edit budgets, cap sheets and spots, undo a bid, take a player down, give a sale back, enter a sale by hand, bid for a team (once, or up to a max) or nominate for it, take a chat message off, and set a clock.</li><li>Every change is in the public history with the reason given. Only a max entered for a team isn\'t, until it bids: that team alone sees it.</li><li>The server saves every move as it happens and keeps backups; if it goes down, the auction pauses itself and nothing closes while it was out.</li>' + (AU.conn && AU.conn.mode === 'server' && AU.me().t && !AU.isCm() ? '<li>Running the auction? The <a href="#/auction-admin">Commissioner page</a> opens with the commissioner\'s password.</li>' : '') + '</ul></div>' +
          '<div class="card"><h2>What only you see</h2><ul class="aur-rules">' + (AU.planLine ? '<li><b><a href="#/auction-plan">My plan</a>:</b> the players you want in order, with a target price and the price you stop at. Each one\'s card in the room shows both, in amber or red once the bidding passes them. It stays on your device.</li>' : '') +
          '<li><b>My list:</b> tap ☆ by a player to follow him under My team.</li><li><b>Alerts</b> (the bell): sounds when you\'re outbid, ' + (set.nomMode === 'turns' ? 'when it\'s your turn ' : '') + 'and in the last 10 seconds, and notifications or emails with the room closed.</li>' +
          '<li><b>The last 10 seconds</b> of a player you lead or were outbid on: a ring around his card, ' + U.hue('green or red') + '. If he isn\'t on your screen, a line at the bottom takes you to him.</li><li>With clocks of 30 minutes or less, your screen stays on while the room is open (most phones).</li></ul></div>' +
          '<div class="card"><h2>Why not CouchManagers</h2><ul class="aur-rules"><li>Budgets, open spots' + (set.htdPct ? ', the hometown discount' : '') + ' and contract years are the league\'s own, worked out for you.</li><li>Max bids, ' + (sl.on ? 'an overnight pause, ' : '') + 'a nomination queue and the commissioner\'s fixes are all there.</li><li>Results download straight into the contract sheet format.</li><li>It\'s ours: no ads, and the history stays with the league.</li></ul></div></div>';
        paint(U.qs('#aur-rl', el), h);
      }
      draw(); live(el, draw);
    }
  };

  // ================================================================== Commissioner tools
  DP.pages['auction-admin'] = {
    title: 'Auction commissioner',
    render: function (el, hsh) {
      tourLink(hsh, true); ensureStarted();
      el.innerHTML = pageHead('🧑‍⚖️ Commissioner', 'Run the auction: start, pause, fix mistakes, change settings, manage teams, passwords and backups. Every change is logged for the league to see.') + '<div id="aur-cm"></div>';
      var formsDrawn = false, mode0 = '';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var box = U.qs('#aur-cm', el), v = AU.v, c = AU.conn, sb = U.qs('.page-head .btn', el);
        if (!!sb !== !!(v && c && AU.isCm())) { if (sb) sb.remove(); else U.qs('.page-head h1', el).insertAdjacentHTML('afterend', SHOWCM.replace('btn', 'btn sm')); }
        if (!v || !c) { AU.cmNext = !c || !c.token && c.mode === 'server'; box.innerHTML = ''; formsDrawn = false; return; }   // (signed out: after signing in it comes back here)
        if (!AU.isCm()) {
          if (formsDrawn || !U.qs('#aur-elev', box)) { formsDrawn = false; box.innerHTML = '<div class="card"><h2>Commissioner sign-in</h2><p class="small muted">You\'re signed in as ' + esc(tname(AU.me().t)) + '. The commissioner password unlocks these tools on this device.</p><form id="aur-elev" class="aur-form"><label>Commissioner password <input type="password" id="aur-cpw" autocomplete="current-password" autocapitalize="characters" spellcheck="false"></label><label class="aur-alk"><input type="checkbox" id="aur-cshow"> Show it</label><p><button class="btn primary">Unlock</button></p></form></div>'; }
          return;
        }
        if (formsDrawn !== c.mode) { box.innerHTML = adminHtml(); formsDrawn = c.mode; mode0 = ''; fillSettings(); }   // (from a real auction to practice, or back: the other one's cards and rules)
        jumpRow();
        var rj = U.qs('[data-cjump=aur-crep]', box), rn = v.reports || 0; if (rj) { rj.textContent = 'Reports' + (rn ? ' (' + rn + ')' : ''); rj.classList.toggle('ghost', !rn); }
        paint(U.qs('#aur-cs', box), controlsHtml()); paint(U.qs('#aur-csaid', box), saidHtml());
        freeDraw(box);
        paint(U.qs('#aur-cpre', box), DP.AU.beforeHtml ? DP.AU.beforeHtml() : '');
        followSettings();
        paint(U.qs('#aur-cl', box), lotsAdminHtml());
        if (AU.testCard) { paint(U.qs('#aur-ctest', box), AU.testCard(v)); paint(U.qs('#aur-crep', box), AU.reportsCard(v, draw)); }
        paint(U.qs('#aur-ct', box), teamsAdminHtml()); if (AU.tradeDraw) AU.tradeDraw(U.qs('#aur-trd', box));
        paint(U.qs('#aur-cd', box), salesAdminHtml()); assignLimits();
        var pq = U.qs('#aur-pq', box); if (pq && pq.value.trim()) poolSearch(pq);   // (the new pool comes after the answer to the button that changed it)
        paint(U.qs('#aur-co', box), orderHtml());
        paint(U.qs('#aur-setl', box), esc(rulesLine(v.settings)));
        var trn = v.settings.nomMode === 'turns'; paint(U.qs('#aur-col', box), trn ? 'teams put players up in this order' : 'not used: every team puts players up when it likes');
        if (trn && mode0 !== 'turns' && mode0) U.qs('#aur-cod', box).open = true;   // switched to turns: the order matters now
        mode0 = v.settings.nomMode;
      }
      draw(); live(el, function () { inPlace(el, 'h2, h3, .aur-adm li', draw); }); adminEvents(el);
    }
  };
  // what the tools' buttons and forms do, on that page and in the room's own drawer of them (pages-auctiondraft.js)
  function adminEvents(el) {
    el.addEventListener('input', function (e) { if (e.target.closest('#aur-cdq')) { saleQ = e.target.value; paint(U.qs('#aur-cd', el), salesAdminHtml()); } });
    el.addEventListener('submit', function (e) {
      var f = e.target, id = f.id; e.preventDefault();
      if (id === 'aur-elev') {
        api('POST', '/api/elevate', { password: U.qs('#aur-cpw', f).value }).then(function (j) {
          if (!j.ok) { U.toast(j.err || 'That didn\'t work', 5000); return; }
          AU.conn.me = j.me; saveConn(); AU.start();
        });
      } else if (id === 'aur-set') saveSettings(f);
      else if (id === 'aur-note') { var ni = U.qs('input', f), said = ni.value; if (said.trim()) act({ type: 'chat', text: said.trim(), note: true }, 'Announced: it\'s at the top of everyone\'s page', U.qs('button', f)).then(function (r) { if (r.ok && ni.value === said) ni.value = ''; }); }
      else if (id === 'aur-assign') {
        var pid = U.qs('[name=pid]', f).value, tm = U.qs('[name=team]', f).value, amt = parseM(U.qs('[name=amt]', f).value);
        if (!pid || !tm || !(amt > 0)) { U.toast('Pick a player and a team, and type the price'); return; }
        var mode = U.qs('[name=mode]', f).value;
        var enter = function () {
          (mode === 'sell' ? act({ type: 'cm.assign', pid: pid, team: tm, amt: amt, force: U.qs('[name=force]', f).checked, why: U.qs('[name=why]', f).value }, 'Sale entered: ' + pn(pid) + ', ' + tname(tm) + ', ' + fm(amt), U.qs('button', f))
            : act({ type: 'cm.nominate', team: tm, pid: pid, amt: amt }, 'Nominated for ' + tname(tm), U.qs('button', f))).then(function (r) {
            // empty for the next one (what is to be done stays: a list of sales from outside goes in one after the other)
            if (!r.ok || U.qs('[name=pid]', f).value !== pid) return;
            f.reset(); U.qs('[name=mode]', f).value = mode; U.qs('[name=pid]', f).innerHTML = '<option value="">Pick a player above</option>'; assignLimits();
          });
        };
        // (more than the team can bid is turned down anyway: said at once, not after "are you sure?")
        var S2 = AU.state();
        if (mode === 'sell' ? !U.qs('[name=force]', f).checked && S2 && amt > A.capFor(S2, tm, pid) : turnedDown(tm, pid, amt)) enter();
        else if (mode !== 'sell' || !S2) sureBid(pid, amt, 'Open the bidding at', enter);
        // (a sale always asks, like everything else here that every team is told: it's done at once, and the form was easily taken for the one that puts him up)
        else { var fo = farOver(pid, amt), py2 = A.payFor(S2, tm, pid, amt); sure('Sell ' + pn(pid) + ' to ' + tname(tm) + ' for ' + fm(amt) + '? He\'s sold right away, without any bidding' + (py2 !== amt ? ', and it pays ' + fm(py2) + ' (its hometown discount)' : '') + '. Contract: ' + plural(A.term(S2, amt), 'year') + '.' + (fo ? '\n\n' + fo : ''), 'Enter the sale', enter, { careful: !!fo }); }
      }   // aur-pool: Enter in its search box does nothing (its rows have their own buttons)
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      var d = b.dataset, v = AU.v;
      if (d.cjump === 'top') { window.scrollTo({ top: 0, behavior: U.glide() }); return; }
      if (d.cjump) { var jc = U.qs('#' + d.cjump, el), jh = jc && U.qs('h2', jc = jc.closest('.card') || jc); if (jh) { if (d.cjump === 'aur-setd') U.qs('#aur-setd', el).open = true; toView(jc); jh.tabIndex = -1; jh.focus({ preventScroll: true }); } return; }
      if (d.cm === 'start') startNow(b);
      else if (d.cm === 'startat') startAtModal();
      else if (d.cm === 'clocks') clocksModal();
      else if (d.cm === 'sync') AU.syncModal();
      else if (d.cm === 'pause') sure('Pause the auction? Every clock stops until you press Resume.', 'Pause', function (why) { act({ type: 'cm.pause', why: why.trim() || 'Paused by the commissioner' }, 'Paused: clocks stopped', b); }, { input: 'Short break', label: 'Why (everyone sees this)', opt: true });
      else if (d.cm === 'resume') sure((v.lastAt && v.lastAt.at <= AU.now() ? 'The time you set for the last players, ' + clockZ(v.lastAt.at) + ', went by in the pause. When you resume, nobody new goes up' + (v.lastAt.end && !v.lots.length ? ', and as nobody is up, the auction is over at once' : '') + '. To let teams put more players up, cancel and change that time first.\n\n' : '') + 'Resume the auction? Every player who\'s up' + (v.turn && v.settings.nomSecs ? ', and the team on the clock to nominate,' : '') + ' gets at least this long, so nobody loses one while they come back. 0: each clock goes on where it stopped.', 'Resume', function (mins) { minsIn(mins.trim() || 0, function (x) { act({ type: 'cm.resume', minSecs: x }, 'Running again', b); }); }, { input: minsFor(v.settings.extSecs || v.settings.openSecs), label: 'Minutes each has at least', num: true, opt: true });
      else if (d.cm === 'end' && v.lots.length && v.last && v.last.end) U.toast('It ends by itself when ' + (v.lots.length === 1 ? 'the last player is' : 'the last ' + v.lots.length + ' players are') + ' sold. To end it now, press Take down for ' + (v.lots.length === 1 ? 'him' : 'each of them') + ' first', 9000);
      else if (d.cm === 'end' && v.lots.length) lastModal(1);
      else if (d.cm === 'last') lastModal();
      else if (d.cm === 'lastatoff') act({ type: 'cm.lastat', off: 1 }, 'No set time any more: every team is told', b);
      else if (d.cm === 'lastoff') act({ type: 'cm.last', off: 1 }, 'Teams can put players up again: everyone is told', b);
      else if (d.cm === 'laststay' || d.cm === 'lastend') act({ type: 'cm.last', end: d.cm === 'lastend' ? 1 : 0 }, d.cm === 'lastend' ? 'It ends when the last one is sold' : 'It stays open when the last one is sold', b);
      else if (d.cm === 'end') sure('End the auction? Nothing more can be nominated. (You can reopen it.)', 'End it', function () { act({ type: 'cm.end' }, 'The auction is over', b); });
      else if (d.cm === 'reopen') sure('Reopen the auction? Every team is told. ' + (v.last ? 'You can put a sale back up; teams can\'t put new players up until you let them.' : 'Teams can nominate and bid again.'), 'Reopen it', function () { act({ type: 'cm.reopenAuction' }, 'Reopened', b); });
      else if (d.undo) askUndo(d.undo, d.ap, b);
      else if (d.void) sure('Take ' + pn(d.ap) + ' down? He goes back to the pool, without a sale.', 'Take him down', function (w) { act({ type: 'cm.void', lot: d.void, why: w }, 'Taken down', b); }, WHY);
      else if (d.clockl) sure('Set the clock for ' + pn(d.ap) + (v.settings.sleep.on ? '\nThe overnight pause doesn\'t count.' : ''), 'Set it', function (m2) { minsIn(m2, function (x) { act({ type: 'cm.clock', lot: d.clockl, secs: Math.max(10, x) }, function () { var L = lotOf(d.clockl); return 'Clock set' + (L && !AU.v.paused ? ': ' + pn(d.ap) + ' closes ' + clockZ(L.ends) : ''); }, b); }); }, { input: minsNow(v, d.clockl), label: 'New time left, in minutes', num: true }), clockNow(d.clockl);
      else if (d.bidfor) bidForModal(d.bidfor);
      else if (d.fixs) fixSaleModal(d.fixs);
      else if (d.unsell && d.how === 'reopen' && v.status === 'setup') U.toast('The auction isn\'t open yet', 6000);   // (said before the question, not after its answer)
      // (after the end: one question and one move for both, so there's no auction opened again with its sale still made)
      else if (d.unsell && d.how === 'reopen' && v.status === 'done') sure('Put ' + pn(d.ap) + ' back up for bids?\n\nThe auction is over: it opens again, and his sale is taken back.' + reopenTxt(d.unsell) + ' ' + (v.last ? 'Nobody new goes up until you let teams nominate again.' : 'Teams can nominate again too.') + ' Once it\'s put right, end the auction again, and download the contract sheet and the record again if you have them already.' + shortTxt(d.unsell, d.how), 'Reopen and put him up', function () { act({ type: 'cm.unsell', lot: d.unsell, how: 'reopen', open: 1 }, 'The auction is open again, and ' + pn(d.ap) + ' is back up for bids: every team is told', b); }, { careful: !!shortTxt(d.unsell) });
      else if (d.unsell) sure((d.how === 'reopen' ? 'Put ' + pn(d.ap) + ' back up for bids?' + reopenTxt(d.unsell) : 'Give back the sale of ' + pn(d.ap) + '? He goes back to the pool' + (v.status === 'live' && !v.paused ? ', and a team (or its queue) can put him up again right away. For a wrong team or price, cancel and use "Correct the sale" instead' : '') + '.') + shortTxt(d.unsell, d.how), d.how === 'reopen' ? 'Put him back up' : 'Give it back', function (w2) { act({ type: 'cm.unsell', lot: d.unsell, how: d.how, why: w2 }, d.how === 'reopen' ? pn(d.ap) + ' is back up for bids: every team is told' : 'Sale given back: ' + pn(d.ap) + ' is in the pool again', b); }, Object.assign({ careful: !!shortTxt(d.unsell) }, WHY));
      else if (d.tsave) saveTeam(d.tsave, b);
      else if (d.tpw) newTeamPassword(d.tpw, b);
      else if (d.tcap) capSheetModal(d.tcap);
      else if (d.turn) act({ type: 'cm.turn', team: d.turn }, 'Turn set', b);
      else if (d.mv) { var o = (ordSent || v.order).slice(), i = o.indexOf(d.t), j = i + (+d.mv); if (j < 0 || j >= o.length) return; o[i] = o[j]; o[j] = d.t; ordSent = o;   // (a second arrow before the answer: it moves on from the order just sent)
        act({ type: 'cm.order', order: o }, null, b).then(function () { if (ordSent === o) ordSent = null; ordFocus(['[data-mv="' + d.mv + '"][data-t="' + d.t + '"]', '[data-mv][data-t="' + d.t + '"]:not([disabled])']); }); }
      else if (d.ord) reorder(d.ord, b);
      else if (d.remind) {
        b.disabled = true;
        api('POST', '/api/remind', {}).then(function (j) {
          if (j && j.ok) { AU.v.free = j.free; U.toast('Reminder sent to ' + (j.teams.length > 3 ? plural(j.teams.length, 'team') : j.teams.map(tname).join(', ')) + (j.miss ? '. ' + plural(j.miss, 'more team') + (j.miss === 1 ? ' has' : ' have') + ' no alerts on, or switched reminders off: write to ' + (j.miss === 1 ? 'it' : 'them') + ' yourself' : ''), j.miss ? 10000 : 7000); } else U.toast((j && j.err) || 'Couldn\'t reach the auction server', 6000);
          b.disabled = false; freeDraw(el);
        });
      } else if (d.srv) serverTool(d.srv, b);
      else if (d.rows) rulesRows(b);
      else if (d.reload) fillSettings();
      else if (d.cm === 'rules') { var sd = U.qs('#aur-setd', el); sd.open = true; toView(sd); U.qs('summary', sd).focus({ preventScroll: true }); }
    });
    el.addEventListener('input', function (e) { if (e.target.id === 'aur-pq' || e.target.id === 'aur-aq') poolSearch(e.target); });
    el.addEventListener('change', function (e) { if (e.target.id === 'aur-cshow') U.qs('#aur-cpw', el).type = e.target.checked ? 'text' : 'password'; });
    el.addEventListener('change', function (e) { var f = e.target.form; if (f && f.id === 'aur-assign' && e.target.name === 'mode') U.qs('button.primary', f).textContent = e.target.value === 'sell' ? 'Enter the sale' : 'Put him up'; });
    el.addEventListener('invalid', openFor, true);
  }
  // a box the browser won't take, inside a folded part: open it, or the button seems to do nothing
  function openFor(e) { var d = e.target.closest('details'); if (d) d.open = true; }
  // the minutes a prompt starts with: what this auction's own clocks give, an hour at most (it was always 60, which turned a
  // quick test's 3-minute clocks into an hour each)
  // minutes typed in a question, in seconds; what can't be read is said and does nothing ("1,5" counted as 1, and a word as 0)
  function minsIn(t, go) {
    var x = durTxt(String(t).trim().replace(/\s*(m|mins?|minutes?)$/i, ''), 60);
    if (x === null) U.toast('Can\'t read "' + String(t).trim().slice(0, 20) + '": type the minutes, like 30 or 1.5', 5000); else go(x);
  }
  // in the Clock box, over the field: how long he has left as things stand, counting on (and a bid moves it while the box is open)
  function clockNow(id) {
    var dg = U.qs('dialog.ask'), lb = dg && U.qs('label', dg); if (!lb) return;
    var p = document.createElement('p'), t = setInterval(tick, 500); p.className = 'aur-ckn'; lb.parentNode.insertBefore(p, lb); tick();
    function tick() {
      if (!dg.isConnected) { clearInterval(t); return; }
      var v = AU.v, L = v && v.lots.filter(function (x) { return x.id === id; })[0], at = v && v.paused ? v.paused.at : AU.now(), s;
      if (!L) s = 'He isn\'t up for bids any more.';
      else if (L.ends <= at) s = 'His time has just run out.';
      else s = 'He has <b>' + left(A.awakeBetween(v.settings, at, L.ends)) + '</b> left now' + (v.paused ? ' (stopped, it\'s paused).' : A.asleep(v.settings, at) ? ' (stopped overnight).' : '.');
      if (p.innerHTML !== s) p.innerHTML = s;
    }
  }
  // the Clock box starts with the minutes he has now, when that's more: with a day a player it said 60 to a commissioner who wanted to give him longer, and
  // "Set it" would have taken eleven hours away
  function minsNow(v, id) { var L = lotOf(id), at = v.paused ? v.paused.at : AU.now(); return String(Math.max(+minsFor(v.settings.openSecs), L ? Math.ceil(A.awakeBetween(v.settings, at, L.ends) / 6e4) : 0)); }
  function minsFor(secs) { return String(Math.max(1, Math.min(60, Math.ceil(secs / 60)))); }
  // the start, with contract calls still to make said first (they follow the league's default)
  // (then: what follows once it is open)
  function startNow(b, then) {
    var v = AU.v, n = ((v && v.calls) || []).filter(function (c) { return c.pick == null; }).length;
    var no = v.teams.map(function (x) { var w = stuck(x); return w ? x.name + ': ' + w : ''; }).filter(Boolean);
    sure('Open the auction now? Nominations and bidding start immediately.' + (v.lastAt && v.lastAt.at > AU.now() ? ' Last players ' + atTxt(v.lastAt.at) + ': nobody new goes up after that.' : '') + (no.length ? '\n\n' + (no.length === 1 ? 'One team' : no.length + ' teams') + ' won\'t be able to bid on anyone:\n' + no.join('\n') + '\nFix it first (their contract calls, a trade, a drop), or ' + (no.length === 1 ? 'it stays' : 'they stay') + ' out until you do. Nobody else has to wait for ' + (no.length === 1 ? 'it' : 'them') + '.' : '') + (n ? '\n\n' + n + ' contract call' + (n === 1 ? ' isn\'t' : 's aren\'t') + ' made yet. If you open now, ' + (v.settings.callsDef === 'pool' ? 'those players are let go, into the pool' : 'the default call stands for each (marked as not made by the team)') + '.' : ''), 'Open it', function () { act(n ? { type: 'cm.start', force: true } : { type: 'cm.start' }, 'The auction is open', b).then(function (r) { if (r.ok && then) then(); }); });
  }
  AU.startNow = startNow;
  // the clocks on their own, from the Auction card: what changes most while it runs
  function clocksModal() {
    var s = Object.assign({}, AU.v.settings);   // (as the window shows them, whatever another device sets while it's open)
    ui.modal('<h2>Clocks</h2><p class="small muted">Everyone\'s room follows at once. Players already up keep the time they have left; the next bid on each uses the new rule.' + (s.lockRules && AU.v.status !== 'setup' ? ' The rules were locked at the start, so the history will say this changed after it.' : '') + '</p><form id="aur-ckf" class="aur-form">' + clockFields(s) +
      (s.nomMode === 'turns' ? durIn('nomT', s.nomSecs, 'Time for each turn to put a player up (0 = no limit)') : '') +
      '<p><button class="btn primary" id="aur-ckok">Save the clocks</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var f = U.qs('#aur-ckf'); extFields(f); if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) f.elements.openH.select();   // (on a laptop just type the new time)
    f.addEventListener('change', function (e) { extFields(f, e); }); f.addEventListener('input', function (e) { extFields(f, e); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = {}, bad = '', now = AU.v.settings, was = {}, rd = function (n, k) { var x = durOf(f, n); if (x == null) bad = bad || 'Check the times: a number like 24, 1.5 or 1:30, and its unit'; p[k] = x; };
      rd('openH', 'openSecs'); rd('extH', 'extSecs'); p.extMode = f.elements.extMode.value;
      p.extMax = p.extMode === 'add' && f.elements.extMax.value.trim() ? durOf(f, 'extMax') : p.extMode === 'add' ? 0 : now.extMax;
      if (p.extMax == null) bad = bad || 'Check the most time a clock can hold';
      if (f.elements.nomT) rd('nomT', 'nomSecs');
      if (bad) { U.toast(bad, 5000); return; }
      // only what was changed in this window: a clock another device set meanwhile isn't put back to what it was when this opened
      Object.keys(p).forEach(function (k) { if (p[k] === s[k] || p[k] === now[k]) delete p[k]; else was[k] = 1; });
      if (!Object.keys(was).length) { ui.closeModal(); U.toast('Nothing changed'); return; }
      var a = { type: 'cm.settings', patch: p }; if (now.lockRules && AU.v.status !== 'setup') a.force = true;
      var ck = U.qs('#aur-ckok'); act(a, 'Clocks saved: every device has them', ck).then(function (r) { if (r.ok) shut(ck); });
    });
  }
  // the end of an evening: with the board always filled again, "End the auction" could never be pressed (test night, Dec 23, 2026).
  // Now, or at a time: the room does the same then, by itself. Before the start, and with nobody up, only a time makes sense
  function lastModal(end) {
    var v = AU.v, n = v.lots.length, set = v.settings, one = n === 1, no = ['by a team', 'from a queue'].concat(set.nomMode === 'turns' ? ['in a turn'] : [], set.test && set.bots ? ['by the computer'] : []), LA = v.lastAt, now = v.status === 'live' && n > 0;
    var t0 = LA && LA.at > AU.now() ? LA.at : Math.ceil((Math.max(AU.now(), v.status === 'setup' ? set.startAt || 0 : 0) + 18e5) / 36e5) * 36e5, zone = ''; try { zone = tzName(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (e) { /* unnamed */ }
    ui.modal('<h2>Last players</h2>' + (end ? '<p><b>' + plural(n, 'player') + (one ? ' is' : ' are') + ' still up</b>, so it can\'t end yet. Call the last players, and it ends once ' + (one ? 'he\'s' : 'they\'re') + ' sold.</p>' : '') +
      '<p' + (end ? ' class="small muted"' : '') + '>From then on nobody new goes up (not ' + no.join(', ').replace(/, ([^,]*)$/, ' or $1') + '). The clocks of the players who are up run on, and bids count as always. Every team is told, and you can take it back.</p>' +
      '<form id="aur-lpf" class="aur-form"><fieldset class="aur-why"><legend>When</legend>' + (now ? '<label><input type="radio" name="when" value="now"' + (LA && !end ? '' : ' checked') + '> <span><b>Now</b>, with ' + plural(n, 'player') + ' up</span></label>' : '') +
      '<label><input type="radio" name="when" value="at"' + (now && !(LA && !end) ? '' : ' checked') + '> <span><b>At a set time</b>, by itself</span></label><div class="aur-lat"><input type="datetime-local" name="to" value="' + dtl(t0) + '" aria-label="Day and time of the last players"> <span class="small muted nw">your time' + (zone ? ' (' + esc(zone) + ')' : '') + '</span><p class="small" id="aur-lpx" role="status"></p></div></fieldset>' +
      '<fieldset class="aur-why"><legend>When the last one is sold</legend><label><input type="radio" name="end" value="1"' + (LA && !LA.end ? '' : ' checked') + '> <span><b>The auction is over</b></span></label><label><input type="radio" name="end" value="0"' + (LA && !LA.end ? ' checked' : '') + '> <span><b>It stays open</b>, with nobody up: to go on another evening, or to look things over first</span></label></fieldset>' +
      (now ? '<p class="small muted">Only a break, with the clocks stopped? Press <b>Pause</b> instead.</p>' : v.status === 'live' ? '<p class="small muted">Nobody is up right now: to stop at once, press <b>End the auction</b> instead.</p>' : '') + '<p class="controls"><button class="btn primary" id="aur-lpok">Call the last players</button>' + (LA ? '<button type="button" class="btn ghost" id="aur-lpoff">Take the time back</button>' : '') + '<button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var f = U.qs('#aur-lpf'), b = U.qs('#aur-lpok'), box = f.elements.to, at = function () { return !now || f.elements.when.value === 'at'; }, ms = function () { return new Date(box.value).getTime(); };
    // the time as it will be, under the box: a slip in the day or in AM and PM shows
    var look = function () {
      var t = ms(), x = U.qs('#aur-lpx', f), k = lastLook(AU.v, t, box.value); if (!x) return;
      U.qs('.aur-lat', f).hidden = !at(); b.textContent = !at() ? 'Call the last players' : LA ? 'Change it' : 'Set this time'; x.className = 'small' + (k.bad ? ' warn' : ''); x.textContent = k.x;
    };
    f.addEventListener('change', look); f.addEventListener('input', look); look();
    if (U.qs('#aur-lpoff')) U.qs('#aur-lpoff').addEventListener('click', function () { var o = this; act({ type: 'cm.lastat', off: 1 }, 'No set time any more: every team is told', o).then(function (r) { if (r.ok) shut(o); }); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var t = ms(), set1 = at(); if (set1 && !(t > AU.now())) { look(); box.focus(); return; }
      act(set1 ? { type: 'cm.lastat', to: t, end: +f.elements.end.value } : { type: 'cm.last', end: +f.elements.end.value }, set1 ? 'Last players ' + atTxt(t) + ': every team is told' : 'Last players called: every team is told', b).then(function (r) { if (r.ok) shut(b); });
    });
  }
  // what an evening needs is at the top (start, pause, the players up), then sales and teams; the rules, the order and the pool
  // are folded or further down. The same order before and after the start: the Start button was 2.5 screens under the rules
  // nominations teams have and haven't used, longest first: closed until it's opened, in a slow auction on a server. The button
  // is there only when the auction is set to have reminders (settings.remind)
  function freeFor(v, at) { var h = Math.floor(((v.paused ? v.paused.at : AU.now()) - at) / 36e5); return h < 1 ? 'less than an hour' : h < 48 ? h + ' h' : Math.floor(h / 24) + ' days'; }
  function freeDraw(box) {
    var v = AU.v, d = U.qs('#aur-cfree', box); if (!d) return;
    var f = v.free || {}, now = AU.now(), l = v.status === 'live' && v.settings.nomMode === 'tokens' && !v.last && v.settings.openSecs >= 7200 ? Object.keys(f).sort(function (a, b) { return f[a].at - f[b].at; }) : [];
    d.hidden = !l.length; if (!l.length) return;
    var due = l.filter(function (t) { return now - f[t].at >= 36e5 && !(now - f[t].nag < 432e5); });
    paint(U.qs('summary', d), 'Nominations not used: ' + plural(l.length, 'team'));
    paint(U.qs('div', d), '<ul class="aur-cfl">' + l.map(function (t) { return '<li>' + chip(t) + ' <span class="small muted">' + plural(f[t].n, 'nomination') + ', free for ' + freeFor(v, f[t].at) + (f[t].nag ? ' · reminded ' + (now - f[t].nag < 6e4 ? 'just now' : left(now - f[t].nag) + ' ago') : '') + '</span></li>'; }).join('') + '</ul>' +
      (!v.settings.remind ? '<p class="small muted">Only you see this list, and no team is reminded. A button for that can be switched on under Bid rules and settings, Nominations.</p>'
        : (due.length && !v.paused ? '<p class="controls"><button type="button" class="btn sm" data-remind="1">' + ui.icon('bell') + ' Remind ' + plural(due.length, 'team') + '</button></p>' : '') +
          '<p class="small muted">A reminder goes to teams with alerts on, after an hour free and at most every 12 hours. Each team can switch it off.</p>'));
  }
  function adminHtml() {
    var c = AU.conn, v = AU.v;
    // (the page is four screens long on a laptop, seven on a phone: one tap to each part of it)
    var to = [['aur-cl', 'Players up'], ['aur-cd', 'Sales'], ['aur-assign', 'Enter a sale']].concat(c.mode === 'server' ? [['aur-crep', 'Reports']] : [], [['aur-ct', 'Teams'], ['aur-setd', 'Bid rules'], ['aur-pool', 'Player pool']], c.mode === 'server' ? [['aur-srv', 'Server']] : []);
    return ui.moreRow('<button type="button" class="btn sm ghost aur-jup" data-cjump="top" aria-label="Back to the top of the page">↑ Top</button><nav class="aur-chips aur-cjump" aria-label="On this page">' + to.map(function (x) { return '<button type="button" class="btn sm ghost" data-cjump="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</nav>', 'pj aur-jrow') +
      '<div class="grid g2 aur-two"><div class="pstack"><div class="card"><h2>Auction</h2><div id="aur-cs"></div><div id="aur-cpre"></div><form id="aur-note" class="aur-chat"><input type="text" maxlength="500" placeholder="Tell every team something" aria-label="Announcement to every team"><button class="btn sm">Announce</button></form><div id="aur-csaid"></div><details id="aur-cfree" hidden><summary class="small"></summary><div></div></details></div>' +
      '<div class="card o3"><h2>Sales</h2><p id="aur-cdq" hidden><input type="search" placeholder="Find a sale by player or team" aria-label="Find a sale by player or team" autocomplete="off" value="' + esc(saleQ) + '"></p><div id="aur-cd"></div></div>' +
      '<div class="card o4"><h2>Enter a sale, or put a player up for a team</h2>' +
      '<form id="aur-assign" class="aur-form"><label>What to do <select name="mode"><option value="sell">Enter a sale (no bidding)</option><option value="nom">Put him up for bids, as this team</option></select></label><input type="search" id="aur-aq" placeholder="Find a player in the pool" aria-label="Find a player" autocomplete="off"><select name="pid" aria-label="Player"><option value="">Pick a player above</option></select>' +
      '<select name="team" aria-label="Team"><option value="">Team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '">' + esc(x.name) + '</option>'; }).join('') + '</select>' +
      '<label>Price or opening bid ($M) <input type="text" name="amt" inputmode="decimal"></label>' +
      '<label><input type="checkbox" name="force"> Even if it\'s more than the team can bid</label><input type="text" name="why" placeholder="Reason, for the history (optional)" aria-label="Reason"><p><button class="btn primary">Enter the sale</button></p></form></div></div><div class="pstack"><div class="card o2"><h2>Players up</h2><div id="aur-cl"></div></div></div></div>' +
      '<div class="grid g2"><div id="aur-ctest"></div><div id="aur-crep"></div></div>' +
      '<div class="card"><h2>Teams</h2>' + (AU.tradeBox ? AU.tradeBox() : '') + '<p class="small muted">Change a budget or open spots (for a penalty, a mistake), then Save. Both are what the team came in with: what it has won or leads still comes off. (To stop a team bidding, set its open spots to 0.)' + (A.capsOn(AU.state()) ? ' The budget is the team\'s cap space for ' + esc(v.settings.firstSeason) + '. <b>Cap sheet</b> has what\'s on its books each season: change that when it drops a player, and give it the open spot here.' : '') + (c.mode === 'server' ? ' <b>New password</b> makes a new one for that team and signs its devices out.' : '') + '</p><div id="aur-ct"></div></div>' +
      '<div class="card" id="aur-setc"><details id="aur-setd"><summary><h2 class="aur-sumh">Bid rules and settings</h2> <span class="small muted" id="aur-setl"></span></summary><form id="aur-set" class="aur-form aur-setf"></form></details></div>' +
      '<div class="card"><details id="aur-cod"' + (v.settings.nomMode === 'turns' ? ' open' : '') + '><summary><h2 class="aur-sumh">Nomination order</h2> <span class="small muted" id="aur-col"></span></summary><div id="aur-co"></div></details></div>' +
      '<div class="card"><h2>Player pool</h2><p class="small muted">Take a player out (retired, signed elsewhere), put one back, add one who\'s missing, or change who gets the hometown discount.</p><form id="aur-pool" class="aur-form"><input type="search" id="aur-pq" placeholder="Find a player (pool or HQ)" aria-label="Find a player" autocomplete="off"><div id="aur-pr"></div></form></div>' +
      (c.mode === 'server' ? '<div class="card"><h2>Server</h2><p class="small muted">Backups are taken on their own about every 10 minutes while anything changes, and before any restore. Restoring puts the auction back to that moment and pauses it.</p><div class="controls"><button class="btn sm" data-srv="signin">Sign-in page</button><button class="btn sm" data-srv="devices">Who\'s signed in</button><button class="btn sm" data-srv="backups">Backups…</button><button class="btn sm" data-srv="backup">Back up now</button><button class="btn sm" data-srv="export">' + ui.icon('download') + ' Download everything (a file for safekeeping)</button><button class="btn sm" data-srv="watch">' + ui.icon('eye') + ' View-only link</button><button class="btn sm" data-srv="cmpw">Change commissioner password</button></div><div id="aur-srv"></div></div>'
        : '<div class="card"><h2>Practice room</h2><p class="small muted">Everything here is on this device only.</p><button class="btn sm danger" data-srv="preset">Throw away this practice auction</button></div>');
  }
  // when it opens by itself, next to the Start button (it was only in the rules form, folded away further down)
  function startAtModal() {
    var cur = AU.v.settings.startAt;
    ui.modal('<h2>When the auction opens</h2><p class="small muted">Your own time zone. Each manager sees it in theirs. It opens by itself then' + (AU.conn.mode === 'server' ? ', with this page closed too' : '') + '.</p><form id="aur-sa" class="aur-form"><label>Open at <input type="datetime-local" id="aur-sat" value="' + dtl(cur) + '"></label><p class="controls"><button class="btn primary" id="aur-sak">Save</button>' + (cur ? '<button type="button" class="btn ghost" id="aur-sax">No set time: I press Start</button>' : '') + '<button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var b = U.qs('#aur-sak'), go = function (t) { act({ type: 'cm.settings', patch: { startAt: t } }, t ? 'It opens ' + when(t) : 'It opens when you press Start', b).then(function (r) { if (r.ok) shut(b); }); };
    if (cur) U.qs('#aur-sax').addEventListener('click', function () { go(0); });
    U.qs('#aur-sa').addEventListener('submit', function (e) { e.preventDefault(); var t = new Date(U.qs('#aur-sat').value).getTime(); if (!(t > AU.now())) { U.toast('Pick a time that hasn\'t passed'); return; } go(t); });
  }
  function controlsHtml() {
    var v = AU.v, S = AU.state(), sold = v.done.filter(function (d) { return !d.ret && !d.void; }).length, h = '<p>';
    h += v.status === 'setup' ? '<b>Not open yet.</b> ' + (v.settings.startAt ? 'Opens on its own ' + esc(when(v.settings.startAt)) + '.' : 'Opens when you start it.') : v.status === 'done' ? '<b>Over.</b> Every sale, the contract sheet and the list for Fantrax are on <a href="#/auction-results">Results</a>.' : v.paused ? '<b class="bad">Paused</b> since ' + esc(when(v.paused.at)) + (pauseWhy(v) ? ': ' + esc(pauseWhy(v).replace(/\.$/, '')) : '') + '.' : '<b class="good">Open.</b>';
    h += ' ' + v.lots.length + ' up · ' + sold + ' sold · ' + Object.keys(AU.pool).filter(function (pid) { return A.available(S, pid); }).length + ' available</p><div class="controls">';
    if (v.status === 'setup') h += '<button class="btn primary" data-cm="start">Start the auction now</button><button class="btn" data-cm="startat">' + (v.settings.startAt ? 'Change the time' : 'Set a start time') + '</button>';
    if (v.status === 'live' && !v.paused) h += '<button class="btn" data-cm="pause">Pause</button>';
    if (v.paused) h += '<button class="btn primary" data-cm="resume">▶ Resume</button>';
    if (v.status !== 'done' && !v.last) h += '<button class="btn" data-cm="last">Last players' + (v.status === 'live' && v.lots.length ? '' : '…') + '</button>';
    if (v.status === 'live') h += '<button class="btn ghost" data-cm="end">End the auction</button>';
    if (v.status === 'done') h += '<a class="btn primary" href="#/auction-results">Results</a><button class="btn ghost" data-cm="reopen">Reopen</button>';
    var lp = lastTxt(v), la = lastAtTxt(v);
    return h + '</div>' + (la ? '<div class="callout' + (la[2] ? ' warn' : '') + '" id="aur-clat"><b>' + esc(la[0]) + '</b> ' + esc(la[1] + (la[3] ? ' ' + la[3] : '')) + '<span class="controls u-mts"><button class="btn sm" data-cm="last">Change the time</button><button class="btn sm ghost" data-cm="lastatoff">Take it back</button></span></div>' : '') + (lp ? '<div class="callout warn" id="aur-clast"><b>' + lp[0] + '</b> ' + (v.lots.length ? lp[1] + ' You can still put a player up for a team below.' : 'Nobody is up: let teams nominate again, put a player up for a team below, or end the auction.') + '<span class="controls u-mts"><button class="btn sm" data-cm="lastoff">Let teams nominate again</button>' + (v.lots.length ? '<button class="btn sm ghost" data-cm="' + (v.last.end ? 'laststay' : 'lastend') + '">' + (v.last.end ? 'Don\'t end it by itself' : 'End it when they\'re sold') + '</button>' : '') + '</span></div>' : '') + (noRoom(v, AU.state()) ? '<p class="callout good">Every team is out of open spots or cap space and no player is up: when nothing is left to fix, <b>End the auction</b>.</p>' : !v.lots.length && !v.last && poolOut(v, AU.state()) ? '<p class="callout good">Nobody is left in the pool and no player is up: when nothing is left to fix, <b>End the auction</b>.</p>' : '') + (v.status === 'done' ? '' : '<p class="small aur-ckl">' + ui.icon('clock') + ' <b>Clocks:</b> ' + esc(clocksTxt(v.settings)) + (v.settings.nomMode === 'turns' && v.settings.nomSecs ? '; ' + esc(A.secsTxt(v.settings.nomSecs)) + ' to nominate' : '') + '.' + (AU.noMax(v.settings) ? ' <span class="warn">' + ui.icon('alert') + ' ' + esc(noMaxTxt(v.settings)) + '</span>' : '') + ' <button type="button" class="btn sm" data-cm="clocks">Change the clocks</button></p>' + (v.last ? '' : cautHtml(v.settings, v.teams.map(function (x) { return { spots: A.room(S, x.t).spotsLeft }; }), Object.keys(AU.pool).filter(function (pid) { return A.available(S, pid); }).length)));
  }
  // what the managers wrote in the last half hour, next to the buttons it's usually about ("can you undo my bid?"): the chat
  // is on the room's page, and the commissioner is on this one
  function saidHtml() {
    var m = AU.log.filter(function (e) { return e.k === 'chat' && (e.t || e.rm) && e.at > AU.now() - 18e5; }).slice(-3).reverse(), n = AU.isCm() && AU.v.reports || 0;
    // (a report from a manager was a message of five seconds: looking away, nothing near the top said there was one)
    var rep = n ? '<p class="callout warn small aur-repn"><b>' + plural(n, 'problem') + ' reported</b> by the managers, not ticked off yet. ' + (U.qs('#aur-crep') ? '<button type="button" class="btn sm" data-cjump="aur-crep">Read ' + (n === 1 ? 'it' : 'them') + '</button>' : '<a href="#/auction-admin">On the Commissioner page</a>') + '</p>' : '';
    if (!m.length) return rep;
    return rep + '<div class="aur-said"><p class="small muted">Latest in the chat (<a href="#/auction-log?show=chat">all of it</a>)</p><ul class="small">' + m.map(function (e) { return '<li>' + (e.rm ? '' : '<b>' + esc(tname(e.t)) + '</b> ') + '<span class="faint">' + esc(clock(e.at)) + '</span><br>' + (e.rm ? '<span class="faint">' + esc(e.x) + '</span>' : esc(e.x || '')) + msgBtn(e) + '</li>'; }).join('') + '</ul></div>';
  }
  function lotsAdminHtml() {
    var v = AU.v; if (!v.lots.length) return '<p class="muted small">Nobody is up right now' + (v.status === 'setup' ? ': the auction isn\'t open yet' : '') + '.</p>';
    return '<ul class="aur-adm">' + AU.order(v).map(function (L) {
      var on = esc(pn(L.pid));
      return '<li><div><b role="heading" aria-level="3">' + on + '</b> ' + fm(L.bid) + ' ' + badge(L.by) + ' ' + esc(tname(L.by)) + ' · ' + clk(L.ends, v.paused, A.asleep(v.settings, AU.now()) && A.wakeAt(v.settings, AU.now())) + (v.paused && L.ends > v.paused.at ? ', ' + left(A.awakeBetween(v.settings, v.paused.at, L.ends)) + ' to go' : '') + '</div><div class="controls">' +
        '<button class="btn sm" data-undo="' + esc(L.id) + '" data-ap="' + esc(L.pid) + '"' + (L.undo ? '' : ' disabled title="No bid to undo"') + ' aria-label="Undo last bid on ' + on + '">Undo last bid</button>' +
        '<button class="btn sm" data-bidfor="' + esc(L.id) + '"' + (v.paused ? ' disabled title="No bids while it\'s paused: resume first"' : '') + ' aria-label="Bid for a team on ' + on + '">Bid for a team</button><button class="btn sm" data-clockl="' + esc(L.id) + '" data-ap="' + esc(L.pid) + '" aria-label="Clock of ' + on + '">Clock</button>' +
        '<button class="btn sm ghost" data-void="' + esc(L.id) + '" data-ap="' + esc(L.pid) + '" aria-label="Take down ' + on + '">Take down</button></div></li>';
    }).join('') + '</ul>';
  }
  // which bid an undo takes back, by team and price: another may have come in since the one the commissioner was asked about.
  // The max bids that answered it in the same moment go with it
  function lastBids(lid) {
    var l = AU.log.filter(function (e) { return e.l === lid && !e.u && /^(bid|auto|cm)$/.test(e.k); }), z = l[l.length - 1]; return z ? l.filter(function (e) { return e.at === z.at; }) : [];
  }
  function undoTxt(lid, pid) {
    var g = lastBids(lid), was = g.length && AU.log.filter(function (e) { return e.l === lid && !e.u && e.at !== g[0].at && e.t && /^(open|bid|auto|cm|reopen)$/.test(e.k); }).pop();
    // (a max over the leader's own is written after it: the bid is the other team's, and the leader's max answered it)
    if (g.length > 1 && was && g[0].k === 'auto' && g[0].t === was.t) g.sort(function (a, b) { return (a.t === was.t) - (b.t === was.t); });
    var one = function (e) { return U.poss(tname(e.t)) + ' ' + fm(e.a) + ' bid'; };
    return 'Undo ' + (g.length ? one(g[0]) : 'the last bid') + ' on ' + pn(pid) + '? ' + (g.length > 1 ? 'The ' + (g.length === 2 ? 'max bid that answered it goes too (' : 'max bids that answered it go too (') + g.slice(1).map(function (e) { return tname(e.t) + ', ' + fm(e.a); }).join('; ') + '). ' : '') + 'The price and leader go back to what they were before it.';
  }
  // (a bid that came in while the reason was typed was undone in place of the one the question named: it asks again)
  function askUndo(lid, pid, b, typed) {
    var top = function () { return lastBids(lid).map(function (e) { return e.s; }).join(); }, was = top(), n = (lotOf(lid) || {}).n;
    sure((typed === undefined ? '' : 'A new bid came in while you were asked. ') + undoTxt(lid, pid), 'Undo it', function (wu) {
      if (top() !== was) askUndo(lid, pid, b, wu); else act({ type: 'cm.undo', lot: lid, n: n, why: wu }, function () { var l = lotOf(lid, pid); return 'Bid undone' + (l ? ': now ' + fm(l.bid) + ', ' + tname(l.by) + ' leads' : ''); }, b);
    }, Object.assign({}, WHY, { input: typed || '' }));
  }
  // what putting a sale back up does: the price, who leads, and the clock (the time a bid leaves, not a whole new one)
  function reopenTxt(id) {
    var v = AU.v, d = v.done.filter(function (x) { return x.id === id && !x.ret && !x.void; })[0], s = v.settings;
    return ' He starts at his winning bid' + (d ? ', ' + fm(d.bid) + ', with ' + tname(d.by) + ' in the lead' : '') + ' and ' + A.secsTxt(s.extSecs || s.openSecs) + ' on his clock. Every team is told.';
  }
  // the team he goes from has spent on others what his sale left it (A.backShort: a hometown player won for less than the minimum bid):
  // it couldn't bid any more, so the question says so before the answer, and what puts it right
  function shortTxt(id, how) {
    var S = AU.state(), x = S && A.backShort(S, id); if (!x) return '';
    return '\n\n' + (how === 'reopen' && x.spots === 1 ? 'If ' + x.name + ' is outbid on him, it will be ' : x.name + ' will then be ') + fm(x.short) + ' short of the ' + fm(x.min) + ' the room keeps for ' + (x.spots === 1 ? 'its open spot' : 'each of its ' + x.spots + ' open spots' + (how === 'reopen' ? ', his included' : '')) +
      ', so it can\'t bid (on a hometown player at most). To put that right, add ' + fm(x.short) + ' to its budget under Teams, or take an open spot away.';
  }
  // a row of the Teams table with something typed in it that isn't saved yet: its Save button stands out
  function unsaved(i) {
    var row = i.closest('.aur-tadm tr'), b = row && U.qs('[data-tsave]', row); if (!b) return;
    b.classList.toggle('primary', U.qsa('input', row).some(function (x) { return x.value !== x.defaultValue && !(x.dataset.tb && parseM(x.value) === parseM(x.defaultValue)); }));   // ("25", saved, comes back as "25.0": the same)
  }
  document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('.aur-tadm')) unsaved(e.target); });
  function teamsAdminHtml() {
    var v = AU.v, tk = v.settings.nomMode === 'tokens' && v.status !== 'setup', srv = AU.conn.mode === 'server';
    return '<div class="tbl-wrap"><table class="t aur-tedit aur-tadm"><thead><tr><th>Team</th><th class="num">Budget $M</th><th class="num">Open spots</th>' + (tk ? '<th class="num">Nominations</th>' : '') + '<th class="num">Money left</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' +
      v.teams.map(function (x) {
        return '<tr><td>' + chip(x.t) + '</td><td class="num" data-l="Budget $M"><input type="text" inputmode="decimal" data-keep="tb-' + esc(x.t) + '" data-tb="' + esc(x.t) + '" value="' + inM(x.budget) + '" aria-label="' + esc(x.name) + ' budget"></td>' +
          '<td class="num" data-l="Open spots"><input type="number" min="-50" max="99" data-keep="ts-' + esc(x.t) + '" data-ts="' + esc(x.t) + '" value="' + x.spots + '" aria-label="' + esc(x.name) + ' open spots"></td>' +
          (tk ? '<td class="num" data-l="Nominations"><input type="number" min="0" max="50" data-keep="tk-' + esc(x.t) + '" data-tk="' + esc(x.t) + '" value="' + (v.tok[x.t] || 0) + '" aria-label="' + esc(x.name) + ' nominations"></td>' : '') +
          '<td class="num aur-tleft">' + under(x.money, A.capsOn(AU.state()) ? 'over the cap' : 'over budget') + '</td><td class="aur-tbtn"><button class="btn sm" data-tsave="' + esc(x.t) + '" aria-label="Save ' + esc(x.name) + '">Save</button>' + (x.cap ? '<button class="btn sm ghost" data-tcap="' + esc(x.t) + '" aria-label="Cap sheet of ' + esc(x.name) + '">Cap sheet</button>' : '') + (srv ? '<button class="btn sm ghost" data-tpw="' + esc(x.t) + '" aria-label="New password for ' + esc(x.name) + '">New password</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  var saleQ = '';   // the last eight, or what a search finds: forty sales with three buttons each were ten screens on a phone
  function salesAdminHtml() {
    var v = AU.v, sold = v.done.filter(function (d) { return !d.ret && !d.void; }).slice().reverse(), all = sold.length, box = U.qs('#aur-cdq'), k = A.plain(saleQ), N = k ? 30 : 8;
    if (box) box.hidden = all <= 8 && !k;   // (what is typed in it still leaves sales out: never out of sight)
    if (!all) return '<p class="muted small">Nothing sold yet.</p>';
    if (k) sold = sold.filter(function (d) { return (A.plain(pn(d.pid)) + '|' + A.plain(tname(d.by))).indexOf(k) >= 0; });
    if (!sold.length) return '<p class="muted small">No sale matches “' + esc(saleQ) + '”.</p>';
    return '<ul class="aur-adm">' + sold.slice(0, N).map(function (d) {
      return '<li><div><b>' + esc(pn(d.pid)) + '</b> ' + badge(d.by) + ' ' + esc(tname(d.by)) + ' <span class="nw">' + fm(d.bid) + (d.htd ? ' → pays ' + fm(d.pay) + '</span> <span class="nw">' : ' ') + '· ' + years(d.term) + '</span>' + (d.to ? '<div class="small muted">Then traded to ' + esc(tname(d.to)) + '. To change the sale, take that trade back first (under Teams).</div></div></li>' : '</div><div class="controls"><button class="btn sm" data-fixs="' + esc(d.id) + '" aria-label="Correct the sale of ' + esc(pn(d.pid)) + '">Correct the sale</button><button class="btn sm" data-unsell="' + esc(d.id) + '" data-how="reopen" data-ap="' + esc(d.pid) + '" aria-label="Back up for bids: ' + esc(pn(d.pid)) + '">Back up for bids</button><button class="btn sm ghost" data-unsell="' + esc(d.id) + '" data-how="pool" data-ap="' + esc(d.pid) + '" aria-label="Back to the pool: ' + esc(pn(d.pid)) + '">Back to the pool</button></div></li>');
    }).join('') + '</ul>' + (sold.length > N ? '<p class="small muted">' + (saleQ ? 'The first ' + N + ' of ' + sold.length + ' that match.' : 'The last ' + N + ' of ' + all + '. Search for an older one.') + '</p>' : '');
  }
  // a team straight to a place, or the whole order at once: one change, one line in the history. A button sends it, not the
  // lists themselves: on a keyboard, every arrow press on a closed list would be a change of its own
  function reorder(how, b) {
    var o = AU.v.order.slice(), said;
    if (how === 'move') {
      var t = U.qs('#aur-ot').value, n = +U.qs('#aur-on').value, i = o.indexOf(t);
      if (i < 0 || !(n >= 1 && n <= o.length)) { U.toast('Pick a team and a place'); return; }
      if (i === n - 1) { U.toast(tname(t) + ' is already number ' + n); return; }
      o.splice(i, 1); o.splice(n - 1, 0, t); said = tname(t) + ' is now number ' + n;
    } else if (how === 'reverse') { o.reverse(); said = 'Order reversed'; }
    else {
      for (var k = o.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), x = o[k]; o[k] = o[j]; o[j] = x; }
      said = 'Order shuffled';
    }
    var send = function () { act({ type: 'cm.order', order: o }, said, b).then(function () { ordFocus(['[data-ord="' + how + '"]']); }); };
    if (how === 'shuffle') sure('Shuffle the whole nomination order at random? The order now is replaced.', 'Shuffle', send); else send();
  }
  // the button pressed is switched off while its change is sent, which drops the keyboard's place: give it back
  var ordSent = null;   // the nomination order on its way to the server
  function ordFocus(sels) {
    var a = document.activeElement, box = U.qs('#aur-co'); if (!box || (a && a !== document.body && !a.disabled)) return;
    for (var i = 0; i < sels.length; i++) { var b = U.qs(sels[i], box); if (b && !b.disabled) { b.focus({ preventScroll: true }); return; } }
  }
  function orderHtml() {
    var v = AU.v, cur = v.turn && v.order[v.turn.i];
    var tools = '<div class="controls aur-ordt"><label>Move <select id="aur-ot" data-keep="ord-t" aria-label="Team to move"><option value="">Pick a team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>to place <select id="aur-on" data-keep="ord-n" aria-label="Place in the nomination order">' + v.order.map(function (t, i) { return '<option value="' + (i + 1) + '">' + (i + 1) + '</option>'; }).join('') + '</select></label><button type="button" class="btn sm" data-ord="move">Move</button>' +
      '<button type="button" class="btn sm ghost" data-ord="reverse">Reverse the order</button><button type="button" class="btn sm ghost" data-ord="shuffle">Shuffle the order</button></div>';
    return '<p class="small muted">' + (v.settings.nomMode === 'turns' ? 'Teams nominate in this order' + (v.status === 'live' ? '. Set whose turn it is with ▶.' : ', starting with the first.') : 'Used only when teams put players up in turns (Bid rules and settings, Nominations).') + '</p>' + tools + '<ol class="aur-order">' + v.order.map(function (t, i) {
      return '<li class="' + (t === cur ? 'on' : '') + '">' + chip(t, t === cur) + '<span class="aur-ob"><button class="btn sm ghost" data-mv="-1" data-t="' + esc(t) + '" aria-label="Move ' + esc(tname(t)) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button class="btn sm ghost" data-mv="1" data-t="' + esc(t) + '" aria-label="Move ' + esc(tname(t)) + ' down"' + (i < v.order.length - 1 ? '' : ' disabled') + '>↓</button>' + (v.settings.nomMode === 'turns' && v.status === 'live' ? '<button class="btn sm ghost" data-turn="' + esc(t) + '" aria-label="Make it ' + esc(U.poss(tname(t))) + ' turn">▶</button>' : '') + '</span></li>';
    }).join('') + '</ol>';
  }
  function saveTeam(t, b) {
    var row = b.closest('tr'), bv = U.qs('[data-tb]', row).value, bud = parseM(bv.replace(/^\s*-/, '')), sv = U.qs('[data-ts]', row).value, sp = +sv, tk = U.qs('[data-tk]', row);
    var x = T(t), a = { type: 'cm.team', team: t }; if (/^\s*-/.test(bv)) bud = -bud;   // (a team over its cap)
    if (!(Math.abs(bud) >= 0)) { U.toast('Type the budget in $M'); return; }
    if (!sv.trim() || (tk && !tk.value.trim())) { U.toast('Type the number of ' + (sv.trim() ? 'nominations' : 'open spots')); return; }   // (an emptied box was read as none)
    if (bud !== x.budget) a.budget = bud;
    if (sp !== x.spots) a.spots = sp;
    if (tk && +tk.value !== (AU.v.tok[t] || 0)) a.tok = +tk.value;
    if (Object.keys(a).length === 2) { U.toast('Nothing changed for ' + x.name); return; }
    var save = function () { act(a, 'Saved', b, true).then(function (r) {
      if (!r.ok && /anyway/.test(r.err || '')) sure('Do it anyway? ' + r.err.replace(/, or do it anyway$|: tick "anyway" to do it$/, '.'), 'Do it anyway', function () { a.force = true; act(a, 'Saved', b); }, { careful: 'anyway' });
      else if (r.ok) U.qsa('input', row).forEach(function (i) { i.defaultValue = i.value; unsaved(i); });
    }); };
    // "set its open spots to 0" when a team drops out: the players it has keep theirs, so what stops it is their number
    var has = x.won + x.leads, set0 = function () {
      var y = T(t), i = U.qs('[data-ts="' + t + '"]'); has = y.won + y.leads; if (i) i.value = has;   // (he may have been sold, or outbid, while it was asked)
      if (has >= y.spots) delete a.spots; else a.spots = has;
      if (Object.keys(a).length > 2) save(); else U.toast(x.name + ' has no open spot left: it can\'t bid');
    };
    if (a.spots == null || sp < 0 || sp >= has || sp > x.spots) save();
    else if (has >= x.spots) set0();
    else sure(x.name + ' has ' + (x.won ? plural(x.won, 'player') + ' from the auction' + (x.leads ? ' and leads ' + x.leads : '') : 'won nobody yet and leads ' + plural(x.leads, 'player')) + '. Stop it bidding? (open spots: ' + has + ')' + (x.leads ? '\n\nIf it\'s outbid on ' + (x.leads === 1 ? 'the one it leads' : 'one it leads') + ', that spot is open again: do this once more then.' : ''), 'Stop it bidding', set0, { careful: true });
  }
  // the commissioner's fix for a team's cap sheet: what it has on the books and its cap adjustments, season by season
  function capSheetModal(t) {
    var S = AU.state(), x = T(t); if (!x || !x.cap) return;
    var caps = S.settings.caps || [], n = Math.max(caps.length, x.cap.com.length, x.cap.adj.length, 1);
    var rows = ''; for (var k = 0; k < n; k++) {
      rows += '<tr><td class="nw">' + esc(A.season(S, k)) + '</td><td class="num">' + (caps[k] ? fm(caps[k]) : '<span class="faint">none</span>') + '</td>' +
        '<td class="num"><input type="text" inputmode="decimal" data-cadj="' + k + '" value="' + inM(x.cap.adj[k] || 0) + '" aria-label="' + esc(A.season(S, k)) + ' traded cap and adjustments"></td>' +
        '<td class="num"><input type="text" inputmode="decimal" data-ccom="' + k + '" value="' + inM(x.cap.com[k] || 0) + '" aria-label="' + esc(A.season(S, k)) + ' contracts on the books"></td></tr>';
    }
    ui.modal('<h2>Cap sheet: ' + esc(x.name) + '</h2><p class="small muted">Contracts on the books include dead cap. Traded cap and adjustments add to that season\'s cap (negative takes it away). The first season\'s cap space is the team\'s budget. A change is logged.</p><p class="small"><a href="#/auction-teams?team=' + encodeURIComponent(t) + '">Contract by contract, on Teams & cap</a></p>' +
      '<form id="aur-capf" class="aur-form"><div class="tbl-wrap"><table class="t aur-tedit aur-capt"><thead><tr><th>Season</th><th class="num">Cap</th><th class="num">Traded cap & adjust&shy;ments $M</th><th class="num">On the books $M</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p><button class="btn primary" id="aur-capok">Save</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    U.qs('#aur-capf').addEventListener('submit', function (e) {
      e.preventDefault();
      // a box nobody changed sends the team's amount of now: a trade entered on another device while this stood open was undone by Save
      var now = (T(t) || {}).cap || x.cap, rd = function (sel, was) { return U.qsa(sel).map(function (i, k) { if (i.value === i.defaultValue) return was[k] || 0; var neg = /^\s*-/.test(i.value), m = parseM(i.value.replace(/^\s*-/, '')); return neg ? -m : m; }); };
      var adj = rd('[data-cadj]', now.adj), com = rd('[data-ccom]', now.com);
      if (adj.concat(com).some(function (m) { return isNaN(m); })) { U.toast('Type each amount in $M'); return; }
      if (com.some(function (m) { return m < 0; })) { U.toast('What a team has on the books can\'t be negative'); return; }
      var a = { type: 'cm.team', team: t, cap: { com: com, adj: adj } }, btn = U.qs('#aur-capok');
      act(a, 'Cap sheet saved', btn, true).then(function (r) {
        if (r.ok) { shut(btn); return; }
        if (/anyway/.test(r.err || '')) sure('Do it anyway? ' + r.err.replace(/, or do it anyway$|: tick "anyway" to do it$/, '.'), 'Do it anyway', function () { a.force = true; act(a, 'Cap sheet saved', btn).then(function (r2) { if (r2.ok) shut(btn); }); }, { careful: 'anyway' });
      });
    });
  }
  function newTeamPassword(t, b) {
    sure('Make a new password for ' + tname(t) + '? Its devices are signed out and the old password stops working.', 'Make a new one', function () { newPassword(t, b); });
  }
  var PWNO = 'No answer from the auction server. The password may be changed already: if the old one is refused now, it is';
  function newPassword(t, b) {
    b.disabled = true;
    api('POST', '/api/team-password', { team: t }).then(function (j) {
      b.disabled = false;
      if (!j.ok) { U.toast(j.http ? j.err || 'That didn\'t work' : 'No answer from the auction server. The new password may be made already, and then the old one doesn\'t work any more: make another one, so that you see it', j.http ? 5000 : 9000); return; }
      var p = pwHere(); if (p) p.rows.forEach(function (r, i) { if (r[2] === t) { r[1] = j.password; delete p.sent[i]; } });
      ui.modal('<h2>New password for ' + esc(tname(t)) + '</h2><p class="aur-pw">' + esc(j.password) + '</p><p class="small muted">Send it to the manager privately. It\'s shown only now' + (p ? '' : '; if it\'s lost, make another') + '.</p><p><button class="btn primary" id="aur-pwc">Copy a message with the link</button> <button class="btn ghost" onclick="DP.ui.closeModal()">Done</button></p>');
      U.qs('#aur-pwc').addEventListener('click', function () { U.copy(pwMsg(AU.v.settings.name, AU.conn.url, t, tname(t), j.password), 'Copied ' + U.poss(tname(t)) + ' sign-in message'); });
    });
  }
  // a sale with the wrong team or price, put right in one move
  function fixSaleModal(id) {
    var v = AU.v, d = v.done.filter(function (x) { return x.id === id && !x.ret && !x.void; })[0]; if (!d) return;
    ui.modal('<h2>Correct the sale of ' + esc(pn(d.pid)) + '</h2><p class="small muted">Now ' + esc(tname(d.by)) + ', ' + fm(d.bid) + ', ' + years(d.term) + '. The years, a hometown discount and both teams\' cap space follow the new price and team. The history keeps the old one.</p><form id="aur-fxf" class="aur-form"><label>Team <select id="aur-fxt">' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === d.by ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') +
      '</select></label><label>Winning bid ($M) <input type="text" inputmode="decimal" id="aur-fxa" value="' + inM(d.bid) + '"></label><label>Reason, for the history (you can leave it empty) <input type="text" id="aur-fxw" maxlength="200"></label><p><button class="btn primary" id="aur-fxk">Save</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    U.qs('#aur-fxf').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = { type: 'cm.fixsale', lot: id, team: U.qs('#aur-fxt').value, amt: parseM(U.qs('#aur-fxa').value), why: U.qs('#aur-fxw').value.trim() }, b = U.qs('#aur-fxk');
      if (!(a.amt > 0)) { U.toast('Type the winning bid in $M'); return; }
      var said = 'Sale corrected: ' + pn(d.pid) + ', ' + tname(a.team) + ', ' + fm(a.amt);
      var go = function () { act(a, said, b, true).then(function (r) {
        if (r.ok) { shut(b); return; }
        if (/anyway/.test(r.err || '')) sure('Do it anyway? ' + r.err.replace(/\. Tick .*$/, '.'), 'Do it anyway', function () { a.force = true; act(a, said, b).then(function (q) { if (q.ok) shut(b); }); }, { careful: 'anyway' });
      }); };
      var sh = a.team !== d.by ? shortTxt(id) : '', on = !sh ? go : function () { sure('Move ' + pn(d.pid) + ' to ' + tname(a.team) + '?' + sh, 'Save it', go, { careful: true }); };
      if (a.amt !== d.bid) sureBid(d.pid, a.amt, 'Enter', on); else on();
    });
  }
  // the commissioner acts for a team: what each can bid (on this player), beside its name in the list
  // by: the team that leads on him, which can't be picked while it does
  function teamLimits(sel, pid, by, max) {   // max: for a max bid, which the team that leads can have too
    var S = AU.state(); if (!sel || !S) return;
    U.qsa('option', sel).forEach(function (o) { var x = o.value && T(o.value), c = x ? A.capFor(S, x.t, pid || '') : 0, ld = x && x.t === by, t = x ? x.name + (ld ? ' · leads' : c >= S.settings.minBid ? ' · up to ' + fm(c) : ' · can\'t bid') : ''; if (x && o.textContent !== t) o.textContent = t; if (x && o.disabled !== (!!ld && !max)) o.disabled = !!ld && !max; });
  }
  // a bid the room turns down whatever the answer: said at once by the room itself, not after "are you sure?"
  function turnedDown(t, pid, amt) { var S = AU.state(), L = S && A.openLot(S, pid); return !!S && (amt > A.capFor(S, t, pid) || amt < (L ? A.nextBid(S, L) : S.settings.minBid) || amt % (S.settings.unit || 1) > 0); }
  // one bid, or a max that bids for the team until it's topped: private like the team's own (auction-core.js, 'cm.max'), so what the team
  // may have set itself can't be shown here, only that this one takes its place
  function bidForModal(lid) {
    var v = AU.v, L = v.lots.filter(function (x) { return x.id === lid; })[0], me = AU.me().t; if (!L) return;
    ui.modal('<h2>Bid for a team: ' + esc(pn(L.pid)) + '</h2><p class="small muted">For a manager who couldn\'t get in. What it bids is in the history, as entered by the commissioner.</p><p id="aur-bfn"></p><form id="aur-bff" class="aur-form"><label>Team <select id="aur-bft"><option value="">Pick the team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
      '<fieldset class="aur-why"><legend>What to enter</legend><label><input type="radio" name="how" value="bid" checked> <span><b>A bid</b>: once, at your number</span></label><label><input type="radio" name="how" value="max"> <span><b>Up to a max</b>: it bids by itself, only as high as it takes to lead</span></label></fieldset>' +
      '<label><span id="aur-bfl">Bid ($M)</span> <input type="text" id="aur-bfa" inputmode="decimal" value="' + inM(A.nextBid(AU.state(), L)) + '"></label><p class="small" id="aur-bfh" aria-live="polite"></p><p><button class="btn primary" id="aur-bfok">Bid</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var bf = U.qs('#aur-bff'), ba = U.qs('#aur-bfa'), sel = U.qs('#aur-bft'), own = false, isMax = function () { return bf.elements.how.value === 'max'; };
    var noRoom = function (t) { return !!t && A.capFor(AU.state(), t, L.pid) < AU.v.settings.minBid; };   // (no money or no open spot: a manager's own window sets no max then either)
    var nowTxt = function () {
      var S = AU.state(), x = lotOf(lid, L.pid), mx = isMax(); if (!S || !AU.v) return;
      paint(U.qs('#aur-bfn'), x ? 'Now <b>' + fm(x.bid) + '</b>, ' + chip(x.by) + ' · ' + clk(x.ends, AU.v.paused, A.asleep(AU.v.settings, AU.now()) && A.wakeAt(AU.v.settings, AU.now())) : '<b>He isn\'t up any more.</b>'); U.qs('#aur-bfok').disabled = !x;
      if (x && !own) ba.value = mx ? '' : inM(A.nextBid(S, x));
      teamLimits(sel, L.pid, x && x.by, mx);
      // (written only when it changes: this runs as the box is left for the button, and a button whose words are replaced under the finger is never pressed)
      sayLine(U.qs('#aur-bfl'), mx ? 'Max ($M)' : 'Bid ($M)'); sayLine(U.qs('#aur-bfok'), mx ? 'Set the max' : 'Bid'); if (mx && x && noRoom(sel.value) && parseM(ba.value)) U.qs('#aur-bfok').disabled = true;
      sayLine(U.qs('#aur-bfh'), mx && x ? maxForTxt(S, x, sel.value, ba.value, me) : '');
    };
    ba.addEventListener('input', function () { own = !!ba.value.trim(); nowTxt(); }); bf.addEventListener('change', nowTxt); nowTxt();
    follow(bf, nowTxt);
    bf.addEventListener('submit', function (e) {
      e.preventDefault();
      // (no team picked for them: with the first one filled in, a tap on Bid was a real bid for the wrong team)
      var bt = sel.value, mx = isMax(); if (!bt) { U.toast('Pick the team first'); sel.focus(); return; }
      var a = parseM(ba.value); if (!(a > 0 || (mx && a === 0))) { U.toast(mx ? 'Type a max in $M (0 takes it off)' : 'Type a bid in $M'); ba.focus(); return; }
      var ld = lotOf(lid, L.pid); if (!mx && ld && ld.by === bt) { U.toast(tname(bt) + ' leads on him already, at ' + fm(ld.bid), 5000); return; }   // (picked before its own bid came in)
      var bk = U.qs('#aur-bfok'), go = function () {
        act({ type: mx ? 'cm.max' : 'cm.bid', team: bt, lot: lid, pid: L.pid, amt: a }, mx && !a ? 'No max for ' + tname(bt) + ' on ' + pn(L.pid) + ' any more' : afterBid(lid, (mx ? 'Max set for ' : 'Bid entered for ') + tname(bt) + ': ' + fm(a), bt), bk).then(function (r) { if (r.ok) shut(bk); });
      };
      if (!a || (mx ? ld && a < (ld.by === bt ? ld.bid : A.nextBid(AU.state(), ld)) : turnedDown(bt, L.pid, a))) go(); else sureBid(L.pid, a, mx ? 'Set a max of' : 'Bid', go, bt);
    });
  }
  // under the number, for a max: where it stops, and who gets to know it (said before it's sent)
  function maxForTxt(S, L, t, txt, me) {
    var a = parseM(txt), n = t ? tname(t) : 'the team', cap = t ? A.capFor(S, t, L.pid) : 0, lo = L.by === t ? L.bid : A.nextBid(S, L), w = '', h = '';
    if (t && String(txt || '').trim()) {
      if (!(a >= 0)) h = noRead(txt);
      else if (!a) return 'This takes ' + esc(U.poss(n)) + ' max on him off, if it has one.' + (L.by === t ? ' It still leads at ' + fm(L.bid) + '.' : '') + ' No other team is told.';
      else {
        if (a < lo) w = L.by === t ? n + ' leads at ' + fm(L.bid) + ': a max can\'t be under that' : 'To count, a max has to be at least ' + fm(lo);
        else if (S.settings.maxBid && a > S.settings.maxBid) w = 'The most anyone can bid on one player is ' + fm(S.settings.maxBid);
        else if (a > cap) w = n + ' can bid up to ' + fm(cap) + ' on him now: the max ' + (cap >= lo ? 'stops there' : 'waits') + ' until it has more room';
        if (cap < S.settings.minBid) w = n + ' can\'t bid on him now: it has no money or no open spot for him';
        h = 'At ' + fm(a) + ': ' + years(A.term(S, a)) + ' through ' + esc(A.thru(S, A.term(S, a))) + '.' + (w ? ' <span class="warn">' + esc(w) + '.</span>' : '');
        if (!w) A.futureShort(S, t, L.pid, a).forEach(function (x) { h += ' <span class="warn">' + esc(x.season) + ': ' + fm(x.over) + ' over the cap with this deal.</span>'; });
      }
      h += '<br>';
    }
    return h + 'No other team is told. ' + (t ? esc(n) : 'The team') + ' sees it when it\'s back, and can change it or take it off. If it has set one itself, this one replaces it (0 just takes it off).' + (me && t !== me ? ' <b>You have a team in this auction too, so you\'ll know this team\'s max.</b>' : '');
  }
  // ---------------- the rules form (the setup page before the auction exists, and the Commissioner page)
  function bandRow(b) { return '<tr><td><input type="text" inputmode="decimal" value="' + (b[0] === '' ? '' : inM(b[0])) + '" aria-label="From $M"></td><td><input type="text" inputmode="decimal" value="' + (b[1] == null || b[1] === '' ? '' : inM(b[1])) + '" placeholder="and up" aria-label="To $M"></td><td><input type="number" min="1" max="15" value="' + esc(b[2]) + '" aria-label="Years"></td><td><button type="button" class="btn sm ghost" data-rows="del" aria-label="Remove this band">✕</button></td></tr>'; }
  function tierRow(r) { return '<tr><td><input type="text" inputmode="decimal" value="' + (r[0] === '' ? '' : inM(r[0])) + '" placeholder="5.0" aria-label="From a bid of $M"></td><td><input type="text" inputmode="decimal" value="' + (r[1] === '' ? '' : inM(r[1])) + '" placeholder="0.25" aria-label="Step $M"></td><td><button type="button" class="btn sm ghost" data-rows="del" aria-label="Remove this row">✕</button></td></tr>'; }
  // the caps the form offers: the auction's own, or HQ's (config capByYear) when it has none yet
  function capsShown(s) {
    if (s.caps && s.caps.length) return s.caps.slice();
    var E = DP.E, out = [], y0 = E && E.YEARS ? E.YEARS.indexOf(s.firstSeason) : -1;
    for (var k = 0; k < 6; k++) out.push(E && y0 >= 0 && E.capY(y0 + k) ? Math.round(E.capY(y0 + k) * 100) : '');
    return out;
  }
  // a length of time as a number and its unit, so 30 seconds for a live night is as easy to type as 24 hours
  var DUR = { h: 3600, m: 60, s: 1 };
  function durUnit(x) { return !x || x % 3600 === 0 ? 'h' : x % 60 === 0 ? 'm' : x < 600 ? 's' : x >= 3600 ? 'h' : 'm'; }
  function durIn(n, secs, label, empty) {
    var u = durUnit(secs);
    return '<label>' + label + ' <span class="aur-dur"><input type="text" name="' + n + '" inputmode="decimal" value="' + (empty && !secs ? '' : +(secs / DUR[u]).toFixed(4)) + '"><select name="' + n + 'U" aria-label="Unit: ' + esc(label.replace(/<[^>]*>/g, '')) + '">' + [['h', 'hours'], ['m', 'minutes'], ['s', 'seconds']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === u ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></span></label>';
  }
  // 1.5, 1,5 or 1:30 (an hour and a half; in minutes, a minute and a half); anything else is refused, not half read
  function durOf(f, n) {
    return durTxt(f.elements[n].value, DUR[f.elements[n + 'U'].value]);
  }
  function durTxt(x, u) {
    x = String(x).trim(); var m = /^(\d+):([0-5]\d)$/.exec(x);
    if (m && u > 1) return +m[1] * u + +m[2] * u / 60;
    return /^(\d+([.,]\d*)?|[.,]\d+)$/.test(x) ? Math.round(parseFloat(x.replace(',', '.')) * u) : null;
  }
  function dtl(ms) { return ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''; }   // for a datetime-local box
  AU.dtl = dtl;
  function clockFields(s) {
    return durIn('openH', s.openSecs, 'A new player is up for') +
      '<label>Each new high bid <select name="extMode"><option value="least"' + (s.extMode !== 'add' ? ' selected' : '') + '>leaves him up at least this long</option><option value="add"' + (s.extMode === 'add' ? ' selected' : '') + '>adds this much time</option></select></label>' +
      durIn('extH', s.extSecs, 'Time a new high bid leaves or adds') + durIn('extMax', s.extMax || 0, 'Never more on the clock than (empty = no limit)', true) + '<p class="small aur-exn" role="status"></p>';
  }
  // the most a clock can hold only means something when bids add time. Without one, a run of bids can keep a player up for
  // days, so choosing "adds" fills in twice the new-lot clock (ev: what was just changed): to change, or to empty on purpose
  function extFields(f, ev) {
    var E0 = f.elements, e = E0.extMax, n = U.qs('.aur-exn', f), by = ev && ev.target && ev.target.name || '', add = E0.extMode.value === 'add'; if (!e) return;
    e.closest('label').hidden = !add;
    // boxes the other choices switch off are put away (what's in them is kept): turns or not, an overnight pause or not
    var show = function (n, on) { if (E0[n]) E0[n].closest('label').hidden = !on; };
    if (E0.nomMode) { var tk = E0.nomMode.value !== 'turns'; show('nomPerTeam', tk); show('tokenTo', tk); show('remind', tk); show('nomT', !tk); }
    if (E0.callsWho) show('callsBy', E0.callsWho.value === 'teams');   // (the commissioner enters them until the start)
    if (E0.htdPct) show('minSalary', +E0.htdPct.value > 0);
    // (no caps: the budgets are typed. No contract calls: nothing to say about them)
    var away = function (c, off) { U.qsa(c, f).forEach(function (x) { x.hidden = off; }); }, sc = U.qs('#aur-scalls', f);
    if (E0.capsOn) away('.aur-caps, .aur-capn', !E0.capsOn.checked); if (sc) away('.aur-calln', !sc.checked);
    if (E0.sleepOn) ['sleepFrom', 'sleepTo', 'tz', 'sleepBids'].forEach(function (n) { show(n, E0.sleepOn.checked); });
    var rs = U.qs('.aur-rsum', f); if (rs) {   // (the setup form's folded rules)
      var rr = readRules(f), cx = rr.err ? {} : A.cleanSettings(rr.p, A.defaults()), la = lastOf(f), lk = la && cx.set ? lastLook({ status: 'setup', settings: cx.set }, la.at, E0.lastAt.value) : null, ln = U.qs('.aur-lastn', f), cu = U.qs('.aur-caut', f);
      rs.textContent = rr.err || timesLine(rr.p, la) + rulesLine(rr.p); rs.classList.toggle('warn', !!rr.err);
      show('lastEnd', la); ln.hidden = !lk; ln.className = 'small aur-lastn' + (lk && lk.bad ? ' warn' : ' muted'); if (lk && ln.textContent !== lk.x) ln.textContent = lk.x;
      if (cu) cu.innerHTML = (lk && lk.bad ? '<p class="callout warn small u-mts"><b>Last players at a set time:</b> ' + esc(lk.x) + '</p>' : '') + (cx.set && f._sp ? cautHtml(cx.set, f._sp.teams, f._sp.pool) : '');
    }
    var o = durOf(f, 'openH') || 0, x = durOf(f, 'extH') || 0;
    if (/^extMax/.test(by)) delete e.dataset.auto;
    if (!add && e.dataset.auto) { e.value = ''; delete e.dataset.auto; }   // "leaves at least" again: the limit filled in goes with it
    if (add && (o || x) && ((by === 'extMode' && !e.value.trim()) || (/^(openH|extH)U?$/.test(by) && e.dataset.auto))) {
      var m = Math.min(60 * 86400, 2 * Math.max(o, x)), u = durUnit(m); e.value = +(m / DUR[u]).toFixed(4); E0.extMaxU.value = u; e.dataset.auto = 1;
    }
    if (!n) return;
    var mx = e.value.trim() ? durOf(f, 'extMax') : 0;
    n.hidden = !add || !x; n.className = 'small aur-exn' + (mx ? ' muted' : ' warn');
    var t = !add || !x ? '' : mx ? 'However many bids come in a row, a clock never holds more than ' + spanTxt(mx) + '.' : mx === null ? 'Check the most a clock can hold: a number like 24, 1.5 or 1:30.' : noMaxTxt({ extSecs: x }) + ' Type a limit above (twice the time a new player gets is a good one).';
    if (n.textContent !== t) n.textContent = t;
  }
  // every bid adds time and nothing says when to stop: the commissioner's warning (an auction that runs this way isn't changed)
  AU.noMax = function (set) { return set.extMode === 'add' && !!set.extSecs && !set.extMax; };
  function spanTxt(x) { var h = Math.floor(x / 3600), m = Math.round((x - h * 3600) / 60); return x >= 172800 ? +(x / 86400).toFixed(1) + ' days' : h && m ? h + ' h ' + m + ' min' : A.secsTxt(x); }
  function noMaxTxt(set) { return 'With no limit, a bidding war can keep a player up for days: ten new high bids in a row add ' + spanTxt(10 * set.extSecs) + ' to his clock.'; }
  AU.noMaxTxt = noMaxTxt;
  // settings that don't go together, in words (A.cautions). teams: [{spots}], pool: how many players there are to sell
  function nomKey(s) { return [s.nomMode, s.nomPerTeam, s.maxLots].join(); }
  function cautHtml(set, teams, pool) {
    var open = teams.reduce(function (n, x) { return n + Math.max(0, x.spots || 0); }, 0);
    // (the practice room's own numbers aren't anybody's choice: 14 teams with two players each and short clocks. Changed there, it says so again)
    var own = AU.P && set === (AU.v || {}).settings && AU.conn.mode === 'practice' && (AU.P.n0 === undefined || AU.P.n0 === nomKey(set));
    return A.cautions(set, teams.length, Math.min(open, pool)).filter(function (x) { return !(own && /^Many players can be up at once/.test(x)); }).map(function (x) { return '<p class="callout warn small u-mts">' + esc(x) + '</p>'; }).join('');
  }
  // the rules in a line, for the folded form
  // the setup form's two times, for the folded form's line: when it opens by itself, and the last players
  function lastOf(f) { var x = f.elements.lastAt; return x && x.value ? { at: new Date(x.value).getTime(), end: +f.elements.lastEnd.value } : null; }
  function timesLine(p, la) { return (p.startAt ? 'opens ' + when(p.startAt) + ' · ' : '') + (la && la.at ? 'last players ' + when(la.at) + ' · ' : ''); }
  // a time for the last players, read back in words, or what's wrong with it: {bad, x}. typed: as it stands in the box
  function lastLook(X, t, typed) {
    var st = X.settings, bad = A.lastAtErr(X, t, AU.now()), early = /isn't open by then/.test(bad);
    return { bad: bad, x: isNaN(t) ? 'Pick a day and a time.' : !(t > AU.now()) ? 'That time has passed.' : early ? 'The auction isn\'t open by then: it opens ' + when(st.startAt) + '.' : bad ? bad + '.' :
      when(t) + ', in ' + left(t - AU.now()) + '.' + (dtl(t) !== typed.slice(0, 16) ? ' (There is no ' + fmt('tu', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(typed.slice(0, 16) + ':00Z')) + ' that day: the clocks go forward.)' : '') + (A.asleep(st, t) ? ' That is in the overnight pause: the players who are up then go on in the morning.' : '') };
  }
  function rulesLine(s, noClocks) {
    return 'bids from ' + fm(s.minBid) + ' in steps of ' + fm(s.step) + ((s.stepTiers || []).length ? ' (' + s.stepTiers.map(function (r) { return fm(r[1]) + ' from ' + fm(r[0]); }).join(', ') + ')' : '') + (noClocks ? '' : ' · ' + clocksTxt(s)) + ' · ' + (s.nomMode === 'turns' ? 'teams put players up in turns' + (s.nomSecs ? ', ' + A.secsTxt(s.nomSecs) + ' each' : '') : A.noNoms(s) ? 'only you put players up' : plural(s.nomPerTeam, 'player') + ' up per team') + (s.maxLots ? ', ' + s.maxLots + ' at once' : '') + ' · ' + (s.sleep.on ? 'clocks stop from ' + A.hhmm(s.sleep.from) + ' to ' + A.hhmm(s.sleep.to) + ' ' + tzName(s.sleep.tz) + ' time' + (s.sleepBids ? '' : ', no bids then') : 'no overnight pause') + (s.lockRules ? ' · locked at the start' : '');
  }
  // o: {locked: the rules were locked and the auction has started, fresh: the setup form}
  function rulesHtml(s, o) {
    o = o || {};
    var sl = s.sleep, Sx = { settings: s }, caps = capsShown(s), on = !!(s.caps && s.caps.length);
    var tm = function (m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
    var dt = dtl(s.startAt);
    var sel = function (n, cur, opts) { return '<select name="' + n + '">' + opts.map(function (x) { return '<option value="' + x[0] + '"' + (cur === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'; };
    return (o.locked ? '<p class="callout warn">' + ui.icon('lock') + ' These rules were locked when the auction started. A change needs <label class="aur-inl"><input type="checkbox" name="force"> change anyway</label>, and the history says the rules changed after the start.</p>' : '') +
      '<p class="controls small"><span class="muted">Fill in the clocks and nominations for</span> <button type="button" class="btn sm ghost" data-rows="slow">a slow auction over days</button><button type="button" class="btn sm ghost" data-rows="live">a live night</button><button type="button" class="btn sm ghost" data-rows="test">a quick test</button></p><p class="callout small aur-filled" role="status" hidden></p>' +
      '<div class="aur-setg">' +
      '<label>Name <input type="text" name="name" maxlength="80" value="' + esc(s.name) + '"></label>' +
      '<label>First season of the new contracts <input type="text" name="firstSeason" value="' + esc(s.firstSeason) + '" placeholder="2027-28"></label>' +
      '<label>Opens by itself at (empty = when you press Start) <input type="datetime-local" name="startAt" value="' + dt + '"></label>' +
      // (only when it's set up: from then on it's the Commissioner page's "Last players", and every change is told)
      (o.fresh ? '<label>Last players at (empty = when you call them): nobody new goes up after that <input type="datetime-local" name="lastAt"></label>' +
        '<label>When the last of them is sold ' + sel('lastEnd', 1, [[1, 'the auction is over'], [0, 'it stays open, with nobody up']]) + '</label>' : '') + '</div>' + (o.fresh ? '<p class="small muted aur-lastn" role="status" hidden></p>' : '') +
      '<h3 class="aur-h3">Bids</h3><div class="aur-setg">' +
      '<label>Minimum bid ($M) <input type="text" name="minBid" inputmode="decimal" value="' + inM(s.minBid) + '"></label>' +
      '<label>Bid step ($M) <input type="text" name="step" inputmode="decimal" value="' + inM(s.step) + '"></label>' +
      '<label>Bids only in units of ($M; 0.01 = any amount) <input type="text" name="unit" inputmode="decimal" value="' + inM(s.unit || 1) + '"></label>' +
      '<label>Most anyone can bid on one player ($M; empty = no limit) <input type="text" name="maxBid" inputmode="decimal" value="' + (s.maxBid ? inM(s.maxBid) : '') + '"></label>' +
      '<label>A team is outbid, has a max on another player too, and money for only one: it bids on ' + sel('outbid', s.outbid || 'clock', [['same', 'the player it was just outbid on'], ['clock', 'the player whose clock ends first']]) + '</label>' +
      '<label><input type="checkbox" name="reserve"' + (s.reserve ? ' checked' : '') + '> A team always keeps the minimum bid back for each of its other open spots</label></div>' +
      '<p class="small muted">Bigger steps for bigger bids (optional): from a bid of this much, the next bid has to be at least this much higher.</p>' +
      '<div class="tbl-wrap"><table class="t aur-rows" data-rowsof="tiers"><thead><tr><th>From a bid of $M</th><th>Step $M</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' + (s.stepTiers || []).map(tierRow).join('') + '</tbody></table></div>' +
      '<p class="controls"><button type="button" class="btn sm ghost" data-rows="tiers">+ Add a bigger step</button></p>' +
      '<h3 class="aur-h3">The cap</h3>' +
      '<label><input type="checkbox" name="capsOn"' + (on ? ' checked' : '') + '> Budgets are cap space: each season\'s cap, plus traded cap, minus the contracts a team already has</label>' +
      '<div class="aur-setg aur-caps">' + caps.map(function (c, k) { return '<label>' + esc(A.season(Sx, k)) + ' cap ($M) <input type="text" name="cap' + k + '" inputmode="decimal" value="' + (c === '' ? '' : inM(c)) + '"></label>'; }).join('') +
      '<label>A bid that puts a team over a later season\'s cap ' + sel('futureCap', s.futureCap || 'warn', [['warn', 'is allowed, with a warning'], ['block', 'is refused'], ['off', 'isn\'t checked']]) + '</label></div>' +
      '<p class="small muted aur-capn">The first season\'s cap space is the budget; a winning bid can\'t go over it. Later seasons count every contract won for its years.</p>' +
      '<h3 class="aur-h3">Clocks</h3><div class="aur-setg">' +
      clockFields(s) +
      '<label><input type="checkbox" name="sleepOn"' + (sl.on ? ' checked' : '') + '> Overnight pause</label>' +
      '<label>Clocks stop at <input type="time" name="sleepFrom" value="' + tm(sl.from) + '"></label>' +
      '<label>and start again at <input type="time" name="sleepTo" value="' + tm(sl.to) + '"></label>' +
      '<label>Time zone <input type="text" name="tz" value="' + esc(sl.tz) + '" placeholder="America/New_York"></label>' +
      '<label><input type="checkbox" name="sleepBids"' + (s.sleepBids ? ' checked' : '') + '> Take bids overnight (clocks still wait)</label></div>' +
      '<h3 class="aur-h3">Nominations</h3><div class="aur-setg">' +
      '<label>Teams put players up ' + sel('nomMode', s.nomMode, [['tokens', 'when they like, a few each'], ['turns', 'in turns, one team at a time']]) + '</label>' +
      '<label>How many each team can have up (0 = only you put players up) <input type="number" name="nomPerTeam" min="0" max="50" value="' + s.nomPerTeam + '"></label>' +
      '<label>When he\'s sold, the next one is put up by ' + sel('tokenTo', s.tokenTo, [['nominator', 'the team that put him up'], ['winner', 'the team that won him']]) + '</label>' +
      '<label>Most players up at once (0 = no limit) <input type="number" name="maxLots" min="0" max="500" value="' + s.maxLots + '"></label>' +
      durIn('nomT', s.nomSecs, 'Time for each turn (0 = no limit)') +
      '<label><input type="checkbox" name="remind"' + (s.remind ? ' checked' : '') + '> Remind teams that haven\'t used a nomination (with clocks of 2 hours or more: you get a button for it; nothing goes out by itself, and each team can switch it off)</label></div>' +
      '<h3 class="aur-h3 aur-calln">Contract calls before it opens</h3><div class="aur-setg aur-calln">' +
      '<label>Keep-or-let-go calls are made by ' + sel('callsWho', s.callsWho, [['teams', 'each team, in the room'], ['cm', 'the commissioner (from a shared sheet, say)']]) + '</label>' +
      '<label>They close at (empty = when the auction opens) <input type="datetime-local" name="callsBy" value="' + dtl(s.callsBy) + '"></label>' +
      '<label>A call nobody made by the start ' + sel('callsDef', s.callsDef, [['proj', 'is the default one'], ['pool', 'lets him go, into the pool']]) + '</label></div>' +
      '<h3 class="aur-h3">Contracts</h3><div class="aur-setg">' +
      '<label>Hometown discount (%) <input type="number" name="htdPct" min="0" max="100" value="' + s.htdPct + '"></label>' +
      '<label>Lowest salary after the discount ($M) <input type="text" name="minSalary" inputmode="decimal" value="' + inM(s.minSalary) + '"></label>' +
      '<label><input type="checkbox" name="wonRfa"' + (s.wonRfa ? ' checked' : '') + '> A player won here who\'s still under 27 when the deal ends is an RFA (off: he goes back to the auction, as every 2026 auction deal on the league\'s sheet does)</label></div>' +
      '<p class="small muted">Contract years by winning bid:</p><div class="tbl-wrap"><table class="t aur-rows" data-rowsof="bands"><thead><tr><th>From $M</th><th>To $M</th><th>Years</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' + s.bands.map(bandRow).join('') + '</tbody></table></div>' +
      '<p class="controls"><button type="button" class="btn sm ghost" data-rows="bands">+ Add a row</button></p>' +
      '<label class="aur-lock"><input type="checkbox" name="lockRules"' + (s.lockRules ? ' checked' : '') + '> Lock these rules when the auction starts (a change after that needs "change anyway", and the history says so)</label>';
  }
  // adds or removes a row of the bigger-steps or bands table
  // the setup form as values: v by field, r = the tables with rows you can add (bid steps, contract bands)
  function formState(f) {
    var o = { v: {}, r: {} };
    U.qsa('[data-rowsof]', f).forEach(function (t) { o.r[t.dataset.rowsof] = U.qsa('tbody tr', t).map(function (tr) { return U.qsa('input, select', tr).map(function (i) { return i.value; }); }); });
    [].forEach.call(f.elements, function (e) {
      var k = e.dataset.sb ? 'sb:' + e.dataset.sb : e.dataset.ss ? 'ss:' + e.dataset.ss : e.name || e.id;
      if (!k || !/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || e.type === 'password' || /^aur-(skey|surl)$/.test(k) || e.closest('[data-rowsof]') || (e.type === 'radio' && !e.checked)) return;
      o.v[k] = e.type === 'checkbox' ? e.checked : e.value;
    });
    return o;
  }
  function formPut(f, d, teams) {
    Object.keys(d.r || {}).forEach(function (k) { var tb = U.qs('[data-rowsof="' + k + '"] tbody', f); if (tb) tb.innerHTML = d.r[k].map(k === 'tiers' ? tierRow : bandRow).join(''); });
    U.qsa('[data-rowsof]', f).forEach(function (t) { var R = (d.r || {})[t.dataset.rowsof]; if (R) U.qsa('tbody tr', t).forEach(function (tr, i) { U.qsa('input, select', tr).forEach(function (e, j) { e.value = R[i][j]; }); }); });
    [].forEach.call(f.elements, function (e) {
      var t = e.dataset.sb ? 'sb:' + e.dataset.sb : e.dataset.ss ? 'ss:' + e.dataset.ss : '', k = t || e.name || e.id;
      if (!k || !(k in d.v) || (t && !teams) || e.closest('[data-rowsof]')) return;
      if (e.type === 'checkbox') e.checked = !!d.v[k]; else if (e.type === 'radio') e.checked = e.value === d.v[k]; else e.value = d.v[k];
    });
  }
  function rulesRows(b) {
    var k = b.dataset.rows, f = b.closest('form');
    if (k === 'del') { var tr = b.closest('tr'); if (tr) tr.remove(); return true; }
    if (k === 'slow' || k === 'live' || k === 'test') {   // a starting point for each kind of auction; nothing is saved until the form is
      var put = function (n, x, u) { f.elements[n].value = x; if (u) f.elements[n + 'U'].value = u; }, lv = k === 'live', tst = k === 'test';
      put('openH', lv ? 60 : tst ? 3 : 24, lv ? 's' : tst ? 'm' : 'h'); put('extH', lv ? 15 : tst ? 45 : 12, lv || tst ? 's' : 'h'); f.elements.extMode.value = 'least'; put('extMax', '', 'h');
      f.elements.sleepOn.checked = !lv && !tst; f.elements.nomMode.value = lv ? 'turns' : 'tokens'; put('maxLots', lv ? 1 : tst ? 8 : 0); put('nomPerTeam', tst ? 1 : A.defaults().nomPerTeam); put('nomT', lv ? 2 : 0, 'm'); extFields(f);
      var fl = U.qs('.aur-filled', f); if (fl && !b.dataset.quiet) { fl.hidden = false; fl.innerHTML = '<b>Filled in below: ' + esc(b.textContent) + '.</b> Nothing changes until you press <b>' + (f.id === 'aur-set' ? 'Save settings' : 'Create the auction') + '</b>, at the bottom.'; }
      if (!b.dataset.quiet) U.toast((lv ? 'A live night: one player at a time, 60 seconds, at least 15 left after a bid, teams nominate in turn' : tst ? 'A quick test: 8 players up at once, 3 minutes each, at least 45 seconds left after a bid' : 'A slow auction: 24 hours a player, at least 12 left after a bid, clocks stop overnight') + '. Change anything you like, then ' + (f.id === 'aur-set' ? 'save' : 'create the auction'), 6000);
      return true;
    }
    var tb = f && U.qs('[data-rowsof="' + k + '"] tbody', f); if (!tb) return false;
    tb.insertAdjacentHTML('beforeend', k === 'tiers' ? tierRow(['', '']) : bandRow(['', '', '']));
    var i = U.qs('tr:last-child input', tb); if (i) i.focus();
    return true;
  }
  // reads the rules form: {p: every setting it holds} or {err}
  function readRules(f) {
    var g = function (n) { return f.elements[n]; }, p = {}, err = '';
    var lab = function (n) { var l = g(n).closest('label'); return l ? l.textContent.trim().replace(/\s+/g, ' ') : n; };
    var money = function (n) { var x = parseM(g(n).value); if (!(x >= 0)) err = err || 'Check "' + lab(n) + '"'; return x; };
    var tmin = function (n) { var m = /^(\d{1,2}):(\d{2})/.exec(g(n).value); return m ? +m[1] * 60 + +m[2] : 0; };
    p.name = g('name').value; p.firstSeason = g('firstSeason').value.trim();
    p.minBid = money('minBid'); p.step = money('step'); p.minSalary = money('minSalary'); p.unit = money('unit');
    p.maxBid = g('maxBid').value.trim() ? money('maxBid') : 0;
    var dur = function (n) { var x = durOf(f, n); if (x == null) err = err || 'Check "' + lab(n).replace(/ ?hoursminutesseconds$/, '') + '"'; return x || 0; };
    p.openSecs = dur('openH'); p.extSecs = dur('extH'); p.nomSecs = dur('nomT');
    p.extMode = g('extMode').value; p.extMax = g('extMax').value.trim() ? dur('extMax') : 0;
    p.callsWho = g('callsWho').value; p.callsDef = g('callsDef').value; p.callsBy = g('callsBy').value ? new Date(g('callsBy').value).getTime() : 0;
    p.sleep = { on: g('sleepOn').checked, from: tmin('sleepFrom'), to: tmin('sleepTo'), tz: g('tz').value.trim() || 'America/New_York' };
    p.sleepBids = g('sleepBids').checked; p.reserve = g('reserve').checked; p.lockRules = g('lockRules').checked; p.remind = g('remind').checked; p.wonRfa = g('wonRfa').checked;
    p.nomMode = g('nomMode').value; p.tokenTo = g('tokenTo').value; p.futureCap = g('futureCap').value; p.outbid = g('outbid').value;
    p.nomPerTeam = +g('nomPerTeam').value; p.maxLots = +g('maxLots').value; p.htdPct = +g('htdPct').value;
    var st = g('startAt').value; p.startAt = st ? new Date(st).getTime() : 0;
    p.bands = U.qsa('[data-rowsof="bands"] tbody tr', f).map(function (tr) { var i = U.qsa('input', tr); return [parseM(i[0].value), i[1].value.trim() ? parseM(i[1].value) : null, +i[2].value]; })
      .filter(function (b, i, all) { return !(isNaN(b[0]) && b[1] === null && !b[2] && all.length > 1); });
    if (p.bands.some(function (b) { return !(b[0] >= 0) || (b[1] !== null && !(b[1] >= 0)); })) err = err || 'Check the contract bands';
    p.stepTiers = U.qsa('[data-rowsof="tiers"] tbody tr', f).map(function (tr) { var i = U.qsa('input', tr); return [i[0].value.trim(), i[1].value.trim()]; })
      .filter(function (r) { return r[0] || r[1]; }).map(function (r) { return [parseM(r[0]), parseM(r[1])]; });
    if (p.stepTiers.some(function (r) { return !(r[0] > 0) || !(r[1] > 0); })) err = err || 'Check the bigger steps: each row needs a bid and a step in $M';
    p.caps = [];
    if (g('capsOn').checked) {
      var ci = U.qsa('.aur-caps input[name^="cap"]', f), vals = ci.map(function (i) { return i.value.trim(); });
      while (vals.length && !vals[vals.length - 1]) vals.pop();
      vals.forEach(function (x, k) { var c = parseM(x); if (!(c > 0)) err = err || 'Check the ' + A.season({ settings: { firstSeason: p.firstSeason || '2027-28' } }, k) + ' cap'; p.caps.push(c); });
      if (!p.caps.length) err = err || 'Type the cap for at least the first season, or untick "Budgets are cap space"';
    }
    if (err) return { err: err };
    return { p: p };
  }
  function setLocked() { return !!(AU.v.settings.lockRules && AU.v.status !== 'setup'); }
  function fillSettings() {
    var f = U.qs('#aur-set'), v = AU.v;
    f.innerHTML = rulesHtml(v.settings, { locked: setLocked() }) +
      '<p class="controls"><button class="btn primary">Save settings</button><button type="button" class="btn ghost" data-reload="1">Reset form</button><span class="small muted">Clocks keep the time they have left when the timing changes.</span></p><div id="aur-setn" role="status"></div>';
    extFields(f); f.onchange = f.oninput = function (e) { extFields(f, e); };
    setBase(f, f);
  }
  // each field's value as the settings have it (rows of bands and steps as one), to tell what was typed here since
  function setVals(f) {
    var o = {};
    [].forEach.call(f.elements, function (x) { if (x.name) o[x.name] = x.type === 'checkbox' ? x.checked : x.value; });
    U.qsa('[data-rowsof]', f).forEach(function (t) { o['rows:' + t.dataset.rowsof] = U.qsa('input', t).map(function (x) { return x.value; }).join('|'); });
    return o;
  }
  function setBase(f, from) { f._base = JSON.stringify(readRules(from).p); f._vals = setVals(from); f._set = JSON.stringify(AU.v.settings); f._lock = setLocked(); }
  // the settings changed on another device (or by the clocks window) with this form open: every field nobody has touched
  // here follows, what was typed here stays (cursor and all), and a line says what changed. Saving only ever sends what was
  // changed here
  function followSettings() {
    var f = U.qs('#aur-set'); if (!f || !f._set || (f._set === JSON.stringify(AU.v.settings) && f._lock === setLocked())) return;
    var now = setVals(f), was = f._vals, mine = Object.keys(now).filter(function (k) { return now[k] !== was[k]; });
    var a = JSON.parse(f._set), ch = Object.keys(AU.v.settings).filter(function (k) { return JSON.stringify(a[k]) !== JSON.stringify(AU.v.settings[k]); });
    if (!mine.length && !f.contains(document.activeElement)) fillSettings();
    else {
      var t = document.createElement('form'); t.innerHTML = rulesHtml(AU.v.settings, { locked: setLocked() });
      var to = setVals(t);
      [].forEach.call(f.elements, function (x) { if (x.name && x.name in to && mine.indexOf(x.name) < 0) { if (x.type === 'checkbox') x.checked = to[x.name]; else if (x.value !== to[x.name]) x.value = to[x.name]; } });
      U.qsa('[data-rowsof]', f).forEach(function (r) { var k = r.dataset.rowsof, n = U.qs('[data-rowsof="' + k + '"]', t); if (n && mine.indexOf('rows:' + k) < 0) r.innerHTML = n.innerHTML; });
      extFields(f); setBase(f, t);
    }
    var note = U.qs('#aur-setn', f);
    if (note && ch.length) note.innerHTML = '<p class="callout small">Just changed: ' + esc(myTime(ch.map(function (k) { return A.setChange(k, a[k], AU.v.settings[k]); }).join('; '))) + '.' + (mine.length ? ' What you typed here is kept; saving sends only that.' : '') + '</p>';
  }
  function saveSettings(f) {
    var s = JSON.parse(f._base || '{}'), r = readRules(f);
    if (r.err) { U.toast(r.err, 5000); return; }
    // only what was changed in this form: another device's change made since it was opened isn't put back
    var patch = {};
    Object.keys(r.p).forEach(function (k) { if (JSON.stringify(r.p[k]) !== JSON.stringify(s[k])) patch[k] = r.p[k]; });
    if (!Object.keys(patch).length) { U.toast('Nothing changed'); return; }
    var fc = f.elements.force, a = { type: 'cm.settings', patch: patch }, btn = U.qs('button.primary', f);
    if (fc && fc.checked) a.force = true;
    var saved = function (res) { if (res.ok && document.contains(f)) fillSettings(); };
    act(a, 'Settings saved', btn, true).then(function (res) {
      if (!res.ok && /change anyway/.test(res.err || '') && !a.force) sure('Change them anyway? ' + res.err.replace(/: tick "change anyway" to.*$/, '.'), 'Change anyway', function () { a.force = true; act(a, 'Settings saved', btn).then(saved); }, { careful: 'anyway' });
      else saved(res);
    });
  }
  // ---------------- pool search (the pool editor and the assign form)
  function assignLimits() { var f = U.qs('#aur-assign'); if (f) teamLimits(U.qs('[name=team]', f), U.qs('[name=pid]', f).value); }
  document.addEventListener('change', function (e) { if (e.target.name === 'pid' && e.target.closest('#aur-assign')) assignLimits(); });
  // after a change to the pool: once more when the new pool is here, a moment after the answer (a player just taken out stood there as "available", with "Take out")
  function poolAgain(inp) {
    poolSearch(inp); if (!AU.v || AU.pv === AU.v.pv) return;
    AU.on(function () { if (!inp.isConnected || !AU.v) return false; if (AU.pv === AU.v.pv) { poolSearch(inp); return false; } });
  }
  function poolSearch(inp) {
    var q = DP.jumpNorm(inp.value), S = AU.state(); if (!S) return;
    var hits = Object.keys(AU.pool).map(function (pid) { return AU.pool[pid]; }).filter(function (p) { return q && nameKey(p.n).indexOf(q) >= 0; }).sort(function (a, b) { return a.n.localeCompare(b.n); }).slice(0, 12);
    if (inp.id === 'aur-aq') {
      var sel = U.qs('#aur-assign [name=pid]');
      sel.innerHTML = hits.length ? hits.map(function (p) { var st = A.available(S, p.id) ? '' : A.sale(S, p.id) ? ' (sold)' : A.openLot(S, p.id) ? ' (up now)' : ' (out of the pool)'; return '<option value="' + esc(p.id) + '">' + esc(p.n + ' · ' + (p.pos || '') + ' ' + (p.nhl || '') + st) + '</option>'; }).join('') : '<option value="">No match</option>';
      assignLimits(); return;
    }
    var box = U.qs('#aur-pr'), E = DP.E, inPool = {};
    hits.forEach(function (p) { inPool[p.id] = 1; });
    var extra = q.length > 2 && E ? E.P.filter(function (p) { return !AU.pool[String(p.id)] && nameKey(p.n).indexOf(q) >= 0; }).slice(0, 6) : [];
    // (what is typed in the boxes of "by hand" stays while the list is drawn again, until the search is another one)
    var kp = ' data-keep="' + esc(q) + '-';
    paint(box, '<ul class="aur-adm">' + hits.map(function (p) {
      var st = A.sale(S, p.id) ? 'sold' : A.openLot(S, p.id) ? 'up now' : p.out ? 'out of the pool' : 'available';
      return '<li><div><b>' + esc(p.n) + '</b> <span class="faint small">' + pline(p.id) + ' · ' + st + '</span></div><div class="controls">' +
        (p.out ? '<button type="button" class="btn sm" data-pool="restore" data-ap="' + esc(p.id) + '">Put back</button>' : st === 'available' ? '<button type="button" class="btn sm ghost" data-pool="remove" data-ap="' + esc(p.id) + '">Take out</button>' : '') +
        '<select data-htd="' + esc(p.id) + '" aria-label="Hometown discount team for ' + esc(p.n) + '"><option value="">No hometown discount</option>' + AU.v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (p.htd === x.t ? ' selected' : '') + '>Hometown discount: ' + esc(x.name) + '</option>'; }).join('') + '</select></div></li>';
    }).join('') + extra.map(function (p) {
      return '<li><div><b>' + esc(p.n) + '</b> <span class="faint small">' + esc([p.pos, p.nt || p.t].filter(Boolean).join(' · ')) + ' · not in the pool' + (p.gm ? ' (on ' + esc(U.teamName(p.gm)) + ')' : '') + '</span></div><div class="controls"><button type="button" class="btn sm" data-pool="add" data-hq="' + esc(String(p.id)) + '">Add to the pool</button></div></li>';
    }).join('') + '</ul>' + (q ? '<p class="small muted">' + (hits.length || extra.length ? 'Not the one you mean?' : 'No match.') + ' Add someone by hand:</p>' : '') +
      (q ? '<div class="controls"><input type="text" id="aur-addn"' + kp + 'n" placeholder="Name" value="' + esc(inp.value.trim()) + '" aria-label="Name"><input type="text" id="aur-addp"' + kp + 'p" placeholder="Pos" style="width:60px" aria-label="Position"><input type="text" id="aur-addt"' + kp + 't" placeholder="NHL team" style="width:104px" aria-label="NHL team"><button type="button" class="btn sm" data-pool="addnew">Add by hand</button></div>' : ''));
    if (!box.dataset.wired) {
      box.dataset.wired = 1;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-pool]'); if (!b) return;
        var k = b.dataset.pool, pid = b.dataset.ap;
        if (k === 'remove') act({ type: 'cm.pool', pid: pid, remove: true }, 'Taken out: ' + pn(pid), b).then(function () { poolAgain(inp); });
        if (k === 'restore') act({ type: 'cm.pool', pid: pid, restore: true }, 'Back in the pool: ' + pn(pid), b).then(function () { poolAgain(inp); });
        if (k === 'add') {
          var hp = DP.E.P.filter(function (p) { return String(p.id) === b.dataset.hq; })[0]; if (!hp) return;
          var ap = DP.E.auctionPrice(hp, 1), x = { id: String(hp.id), n: hp.n, pos: String(hp.pos || '').slice(0, 12), nhl: String(hp.nt || hp.t || '').slice(0, 12) };
          if (typeof hp.age === 'number') x.age = Math.floor(U.ageNow(hp)); if (ap) x.v = Math.round(ap.mid * 100);
          // (his hometown team as the setup has it: added here he went at full price to the team with a right to the discount)
          var ht = DP.E.htdTeam(hp); if (ht && T(ht)) x.htd = ht; if (hp.gm) x.from = hp.gm; else if (x.htd) x.from = ht;
          var put = function () { act({ type: 'cm.pool', add: x }, hp.n + ' added' + (x.htd ? ', hometown discount: ' + tname(ht) : ''), b).then(function () { poolAgain(inp); }); };
          // (somebody's player: he went in with one tap, and his salary and his spot stayed on that team's books without a word)
          // and by how much, season by season: "his salary" alone made whoever took all of it off give the team its dead cap as well (2026-12-26)
          if (!hp.gm || !T(hp.gm)) { put(); return; }
          var Sn = AU.state(), ro = T(hp.gm).cap ? A.tradable(Sn, hp.gm).filter(function (r) { return r.p === x.id; })[0] : null, gone = ro ? AU.spotWho(T(hp.gm)).drops.filter(function (r) { return r.id === x.id; })[0] : null;
          var less = gone ? ro.c.map(function (c, k) { return c ? [fm(c - gone.dead[k]), A.season(Sn, k)] : 0; }).filter(Boolean) : [], one = less.length > 1 && less.every(function (z) { return z[0] === less[0][0]; });
          var by = one ? less[0][0] + ' in each season from ' + less[0][1] + ' to ' + less[less.length - 1][1] : less.map(function (z) { return z[0] + ' in ' + z[1]; }).join(', ');
          sure('Add ' + hp.n + ' to the pool? He\'s on ' + U.poss(tname(hp.gm)) + ' roster, and stays on its books until you change them, under Teams: ' + (by ? 'in its Cap sheet, take ' + by + ' off the books' + (gone.sum ? ' (the rest of his salary stays there as dead cap)' : '') : 'his salary in its Cap sheet') + ', and give it one more open spot.', 'Add him', put);
        }
        if (k === 'addnew') {
          var n = U.qs('#aur-addn').value.trim(), ps = U.qs('#aur-addp').value.trim().slice(0, 12); if (!n) { U.toast('Type a name'); return; }
          if (!ps) { U.toast('Type his position too, like F, D or G'); U.qs('#aur-addp').focus(); return; }
          // (two players can have one name, so it asks: pressed again, he was in the pool twice and could have been sold twice)
          var twin = Object.keys(AU.pool).map(function (x) { return AU.pool[x]; }).filter(function (p) { return nameKey(p.n) === DP.jumpNorm(n); })[0];
          var byHand = function () { act({ type: 'cm.pool', add: { id: 'x' + Date.now().toString(36), n: n, pos: ps, nhl: U.qs('#aur-addt').value.trim().slice(0, 12) } }, n + ' added', b).then(function (r) { if (r.ok) ['#aur-addp', '#aur-addt'].forEach(function (i) { var x = U.qs(i); if (x) x.value = ''; }); poolAgain(inp); }); };
          // (and one on somebody's roster, or one HQ has who isn't in the pool: added by hand as well he could be sold while he's there, and be in twice once
          // he is let go. The line above adds the real one, with his team, his discount and his contract)
          var hqs = !twin && (AU.v.calls || []).filter(function (c) { return nameKey(c.n) === DP.jumpNorm(n); }).map(function (c) { return 'he has a contract call: ' + tname(c.t); })[0] || !twin && DP.E && DP.E.P.filter(function (p) { return !AU.pool[String(p.id)] && nameKey(p.n) === DP.jumpNorm(n); }).map(function (p) { return [p.pos, p.nt || p.t].filter(Boolean).join(', ') + (p.gm ? ', on ' + U.teamName(p.gm) : '') + ': “Add to the pool” on his line adds him'; })[0];
          if (hqs) sure('Add another ' + n + '? HQ has one already (' + hqs + ').', 'Add another one', byHand); else if (twin) sure('Add another ' + n + '? There is one already (' + [twin.pos, twin.nhl].filter(Boolean).join(', ') + (twin.out ? ', out of the pool: “Put back” on his line brings him back' : '') + ').', 'Add another one', byHand); else byHand();
        }
      });
      box.addEventListener('change', function (e) { var s = e.target.closest('[data-htd]'); if (s) act({ type: 'cm.pool', pid: s.dataset.htd, htd: s.value || null }, 'Hometown discount set').then(function (r) { if (!r.ok) s.value = (AU.pool[s.dataset.htd] || {}).htd || ''; }); });
    }
  }
  // "iPhone, Safari" from a browser's own description of itself
  function deviceName(ua) {
    ua = String(ua || ''); if (!ua) return 'Unknown';
    var os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet or TV') : /CrOS/.test(ua) ? 'Chromebook' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux|X11/.test(ua) ? 'Linux' : '';
    var br = /Edg(e|A|iOS)?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
    return [os, br].filter(Boolean).join(', ') || ua.slice(0, 40);
  }
  // ---------------- the server's tools
  // a backup's file name says when it was taken (auction-2027-07-02T23-08-57-733Z-v6-by-commissioner.json)
  function bkAt(f) { var m = /(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z/.exec(f || ''); return m ? Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':' + m[4] + '.' + m[5] + 'Z') : 0; }
  function serverTool(k, b) {
    var box = U.qs('#aur-srv');
    if (k === 'preset') { sure('Throw away this practice auction?', 'Throw it away', function () { U.store.del(PK); AU.P = null; if (offPractice()) { location.hash = '#/auction-room'; return; } AU.v = null; AU.start(); location.hash = '#/auction-setup?practice=1'; }); return; }
    if (k === 'backup') { api('POST', '/api/backup-now', {}).then(function (j) { U.toast(j.ok ? 'Backed up: ' + j.file : j.err, 5000); }); return; }
    if (k === 'export') {
      api('GET', '/api/export').then(function (j) { if (j.http !== 200) { U.toast(j.err || 'That didn\'t work'); return; } delete j.http; U.download('auction-export-' + new Date().toISOString().slice(0, 16).replace(/:/g, '') + '.json', JSON.stringify(j, null, 1), 'application/json'); });
      return;
    }
    if (k === 'backups') {
      api('GET', '/api/backups').then(function (j) {
        if (!j.ok) { U.toast(j.err); return; }
        box.innerHTML = '<p class="small muted">' + plural(j.records, 'line') + ' in the history so far. Newest backup first.' + (j.backups.length ? ' ' + (AU.v.settings.test ? 'Any of them can be put back; one from a real auction puts that auction in this test\'s place.' : j.backups.some(function (b) { return b.test; }) ? '<b>One from a test can\'t be put back into the real auction</b>; any other can.' : 'Any of them can be put back.') : '') + '</p>' + (j.backups.length ? '<ul class="aur-adm">' + j.backups.slice(0, 60).map(function (b) {
          return '<li><div><b>' + esc(when(bkAt(b.file) || b.at)) + '</b> <span class="faint small">' + left(Math.max(6e4, Date.now() - (bkAt(b.file) || b.at))) + ' ago' + esc(/by-commissioner/.test(b.file) ? ' · made with Back up now' : /before-restore/.test(b.file) ? ' · as it was just before a restore' : '') + '</span>' + (b.test ? ' <span class="badge">test</span>' : '') + '</div>' + (b.test && !AU.v.settings.test ? '' : '<div class="controls"><button class="btn sm danger" data-srv="restore" data-file="' + esc(b.file) + '">Restore</button></div>') + '</li>';
        }).join('') + '</ul>' : '<p class="small muted">None yet.</p>');
      });
      return;
    }
    if (k === 'restore') {
      var f = b.dataset.file;
      sure('Put the auction back to ' + (bkAt(f) ? 'how it stood ' + when(bkAt(f)) : f) + '? Everything after it is undone for everyone (it\'s kept in a backup first), and the auction is paused.', 'Put it back', function () {
        api('POST', '/api/restore', { file: f }).then(function (j) { U.toast(j.ok ? 'Restored. The auction is paused: check it, then resume.' : j.http ? j.err : 'No answer from the auction server, so it may be put back already. If it is, this page shows it and the auction is paused', j.http ? 6000 : 9000); if (j.ok) AU.start(); });
      }, { careful: true });
      return;
    }
    if (k === 'signin') {
      var sl = signLink(AU.conn.url);
      box.innerHTML = '<p class="small"><b>Where managers sign in.</b> They pick their team and type its password; the link alone lets nobody in. <b>Board for a second screen</b>, a button in the room, shows the QR code too until the auction opens.</p><p class="small"><label>The link <input type="text" readonly value="' + esc(sl) + '" onclick="this.select()"></label> <button type="button" class="btn sm" id="aur-slc">Copy</button> ' + qrBtn(sl, QRW, 'sm ghost') + '</p>';
      U.qs('#aur-slc').addEventListener('click', function () { U.copy(sl, 'Sign-in link copied'); });
      return;
    }
    var wk = 'aur_wlink_' + AU.v.id, showLink = function (lk) {
      U.qs('#aur-wl').innerHTML = '<p class="small"><label>The link <input type="text" readonly value="' + esc(lk) + '" onclick="this.select()"></label> <button type="button" class="btn sm" id="aur-wlc">Copy</button> ' + qrBtn(lk, 'Point the camera of the phone or tablet that should only watch at it.', 'sm ghost') + ' <span class="muted">This device remembers it; the server and other devices can\'t show it again.</span></p>';
      U.qs('#aur-wlc').addEventListener('click', function () { U.copy(lk, 'View-only link copied'); });
    };
    if (k === 'watch') {
      box.innerHTML = '<p class="small"><b>View-only link:</b> anyone who opens it sees what every team sees (the players up, bids, prices, cap space, the chat) and can\'t bid, nominate or write. For a TV, a co-owner or a friend. Max bids and nomination queues stay private. Making a new one turns the old one off.</p><div class="controls"><button type="button" class="btn sm primary" data-srv="watchnew">Make a link</button><button type="button" class="btn sm ghost" data-srv="watchoff" hidden>Turn it off</button></div><p class="small muted" id="aur-wls"></p><div id="aur-wl"></div>';
      api('GET', '/api/devices').then(function (j) {
        var on = j.ok && j.watch, n = on ? j.devices.filter(function (d) { return d.w; }).length : 0, st = U.qs('#aur-wls'), lk = U.store.get(wk, null); if (!st) return;
        U.qs('[data-srv="watchoff"]', box).hidden = !on;
        st.textContent = on ? 'A link made ' + when(j.watch) + ' is on: ' + plural(n, 'device') + ' signed in with it.' : 'No link is on now.';
        if (on) { var nb = U.qs('[data-srv="watchnew"]', box); nb.textContent = 'Make a new link'; nb.dataset.on = n + 1; if (lk && lk.at === j.watch) showLink(lk.u); }
      });
      return;
    }
    if (k === 'watchnew' || k === 'watchoff') {
      var offW = k === 'watchoff';
      var link = function () { api('POST', '/api/watch-link', offW ? { off: true } : {}).then(function (j) {
        if (!j.ok) { U.toast(j.err, 5000); return; }
 U.store.del(wk);
        if (offW) { b.hidden = true; U.qs('#aur-wls').textContent = 'No link is on now.'; U.qs('#aur-wl').innerHTML = '<p class="small">It\'s off' + (j.signedOut ? ' (' + j.signedOut + ' signed out)' : '') + '.</p>'; return; }
        var lk = location.href.replace(/#.*$/, '') + '#/auction-setup?server=' + encodeURIComponent(AU.conn.url) + '&watch=' + encodeURIComponent(j.key);
        if (j.at) U.store.set(wk, { u: lk, at: j.at });
        U.qs('#aur-wls').textContent = 'A link is on' + (j.signedOut ? '; ' + plural(j.signedOut, 'device') + ' using the old one ' + (j.signedOut === 1 ? 'was' : 'were') + ' signed out.' : '.');
        U.qs('[data-srv="watchoff"]', box).hidden = false; b.textContent = 'Make a new link'; b.dataset.on = 1;
        showLink(lk);
      }); };
      if (offW) sure('Turn the view-only link off? Everyone watching with it is signed out.', 'Turn it off', link);
      else if (b.dataset.on) sure('Make a new link? The one that\'s on now stops working, and ' + (b.dataset.on > 1 ? plural(b.dataset.on - 1, 'device') + ' watching with it (a TV, say) is signed out.' : 'nobody can open it any more.'), 'Make a new link', link);
      else link();
      return;
    }
    if (k === 'devices') {
      // who will hear about things with the room closed (the server's alerts), so the commissioner can nudge the rest
      var alertsLine = function (al) {
        if (!al || (!al.web && !al.mail)) return '<p class="small muted">Alerts with the room closed are off on this server (docs/AUCTION_ROOM.md, "Alerts").</p>';
        var V = AU.v, ts = V && V.teams ? V.teams.map(function (x) { return x.t; }) : Object.keys(al.by || {}), by = al.by || {};
        var on = ts.filter(function (t) { return by[t]; }), off = ts.filter(function (t) { return !by[t]; });
        return '<p class="small">' + ui.icon('bell') + ' <b>Alerts with the room closed</b> (' + [al.web ? 'notifications' : '', al.mail ? 'email' : ''].filter(Boolean).join(' and ') + '): ' + on.length + ' of ' + ts.length + ' teams. ' +
          on.map(function (t) { return chip(t) + ' <span class="faint">' + [by[t].web ? 'notifications' + (by[t].web > 1 ? ' ×' + by[t].web : '') : '', by[t].mail ? 'email' : ''].filter(Boolean).join(', ') + '</span>'; }).join(' · ') +
          (off.length ? '<br><span class="muted">None yet:</span> ' + off.map(function (t) { return chip(t); }).join(' ') : '') +
          // no running counts here: one that ticks up when a player is put up would tell the commissioner who set a max on him
          (al.err ? '<br><span class="faint">Last problem sending' + (al.errAt ? ' (' + new Date(al.errAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ')' : '') + ': ' + esc(al.err) + '</span>' : '') + '</p>';
      };
      var draw = function (j) {
        var inT = {}, ts = (AU.v && AU.v.teams) || []; j.devices.forEach(function (d) { if (d.t) inT[d.t] = 1; });
        var not = ts.filter(function (x) { return !inT[x.t]; });
        box.innerHTML = '<p class="small" id="aur-notin"><b>' + (ts.length - not.length) + ' of ' + ts.length + ' teams have signed in.</b>' + (not.length ? ' Not yet: ' + not.map(function (x) { return chip(x.t); }).join(' ') : '') + '</p>' + alertsLine(j.alerts) + '<div class="tbl-wrap"><table class="t"><thead><tr><th>Who</th><th>Signed in</th><th>Last used</th><th>Device</th></tr></thead><tbody>' + j.devices.map(function (d) { return '<tr><td>' + (d.w ? 'Watching' : d.c && !d.t ? 'Commissioner' : chip(d.t)) + (d.c && d.t ? ' + commissioner' : '') + '</td><td class="small">' + esc(when(d.at)) + '</td><td class="small">' + esc(when(d.used)) + '</td><td class="small faint" title="' + esc(d.ua || '') + '">' + esc(deviceName(d.ua)) + (d.me ? ' (this one)' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
      }, c = AU.conn;
      AU.devList = function (j) { if (box.isConnected && U.qs('#aur-notin', box)) draw(j); };   // (while it is open: "Before you start" asks every 10 seconds)
      api('GET', '/api/devices').then(function (j) { if (!j.ok) { U.toast(j.err); return; } draw(j); if (AU.sawDevices) AU.sawDevices(c, j); });
      return;
    }
    if (k === 'cmpw') {
      ui.modal('<h2>Change the commissioner password</h2><form id="aur-cpf" class="aur-form"><label>Current <input type="password" id="aur-c0" autocomplete="current-password"></label><label>New (8+ characters) <input type="password" id="aur-c1" autocomplete="new-password"></label><p><button class="btn primary">Change</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
      U.qs('#aur-cpf').addEventListener('submit', function (e) {
        e.preventDefault();
        api('POST', '/api/commish-password', { old: U.qs('#aur-c0').value, password: U.qs('#aur-c1').value }).then(function (j) { U.toast(j.ok ? 'Changed. Other commissioner devices were signed out.' : j.http ? j.err : PWNO, j.http ? 5000 : 9000); if (j.ok) ui.closeModal(); });
      });
    }
  }

  // ================================================================== Practice & sign in
  DP.pages['auction-setup'] = {
    title: 'Auction sign-in & setup',
    render: function (el, hsh) {
      ensureStarted();
      // the setup key in the link goes into the form and out of the address: that gets copied, shared and kept in the history
      if (hsh.q.key) { AU.skey = hsh.q.key; history.replaceState(history.state, '', location.href.replace(/([?&])key=[^&]*&?/, '$1').replace(/[?&]$/, '')); }
      var url0 = cleanUrl(hsh.q.server || (AU.conn && AU.conn.url) || U.store.get('aur_url', '') || ''), cmLink = hsh.q.setup || hsh.q.test || hsh.q.key;
      // the group chat's link, opened again on a phone that's signed in already: to the room (it looked signed out)
      if (hsh.q.server && !cmLink && !hsh.q.watch && AU.conn && AU.conn.was && AU.conn.was.me && (AU.conn.was.me.t || AU.conn.was.me.c) && AU.conn.was.url === url0) offPractice();
      if (hsh.q.server && !cmLink && !hsh.q.watch && AU.conn && AU.conn.mode === 'server' && AU.conn.token && !AU.watching() && AU.conn.url === url0) { location.replace('#/auction-room'); return; }
      // a test night started again, at its new address: the server knows this device still, so nobody types a password again. A link can name
      // anybody's server, so the sign-in goes along only from one test to the same test (its room says so), both at these free addresses
      var was = AU.conn, to = url0, going = false, anew = !!(hsh.q.server && !cmLink && !hsh.q.watch && was && was.mode === 'server' && was.test && was.room && !(AU.v && !AU.v.settings.test) && was.url !== url0 && nightUrl(was.url) && nightUrl(url0));
      function goOn() {
        if (!anew || !was.token || AU.watching() || AU.conn !== was || url0 !== to || !hello.ok || !hello.test || hello.room !== was.room) return;
        going = true;
        api('GET', '/api/me', undefined, to, was.token).then(function (j) {
          going = false; if (AU.conn !== was) return;
          if (!j.ok || !j.me) { drawSignIn(); return; }
          AU.conn = Object.assign({}, was, { url: to, me: j.me }); keepConn(); U.store.set('aur_url', to); AU.err = ''; AU.v = null; AU.start();
          U.toast('The test goes on here. You\'re still signed in'); if (el.isConnected) location.replace('#/auction-room');
        });
      }
      // here for the practice auction (its own link: the commissioner's PDF, the door): that card alone, and one line to the rest
      var prac = !!hsh.q.practice && !cmLink && !AU.skey && !hsh.q.server;
      el.innerHTML = pageHead(cmLink ? '🔑 Sign in & set up' : prac ? '🔑 Practice auction' : '🔑 Auction sign-in') + (prac ? '<div class="card" id="aur-pr0"></div><p class="small muted">Not here to practice? <a href="#/auction-setup">Sign in, or set up the real auction</a></p><div hidden><div id="aur-si"></div><div id="aur-new"></div></div>' :
        // the commissioner's own link (from the server's window) opens on the setup form; everyone else signs in first
        (hsh.q.setup || hsh.q.test || AU.skey ? '<div class="card" id="aur-new"></div><div class="grid g2" style="margin-top:12px"><div class="card" id="aur-si"></div><div class="card" id="aur-pr0"></div></div>'
          : '<div class="grid g2"><div class="card" id="aur-si"></div><div class="card" id="aur-pr0"></div></div><div class="card" id="aur-new" style="margin-top:12px"></div>'));
      var hello = null, asking = 0, opened = false, lastIn = U.store.get('aur_in', ''), devs = 0;
      // (on a new device the Commissioner page isn't in the menu until its password was typed there, and nothing said so)
      var cmPage = '<a href="#/auction-admin">Commissioner page</a>', cmNext = AU.cmNext;   // cmNext: that page comes right after signing in (its box ticked, or it was where they wanted to go)
      // what is typed or picked in it stays when it's drawn again: the auction opened, or the number of devices came, and the team, the password and
      // "Show it" were empty again, and "Sign out my other devices" ticked again (only the box with the keyboard was kept). The address has its own button
      function picked(t) {
        if (t.id === 'aur-lcm') cmNext = t.checked;
        else if (t.id === 'aur-lshow') U.qs('#aur-lp', el).type = t.checked ? 'text' : 'password';
        else if (t.id === 'aur-lt') U.qs('#aur-lpn', el).textContent = t.value === '*commish*' ? 'The commissioner\'s password' : 'Its password, from the commissioner';
      }
      // (not into the form of another server: the password typed for the first stood in the other one's, a press away from being sent there)
      var formAt = '';
      function keep1(box, h) {
        var was = formAt !== url0 ? [] : U.qsa('#aur-lf2 [id], #aur-pwf [id]', box).filter(function (x) { return /^(INPUT|SELECT)$/.test(x.tagName); }).map(function (x) { return [x.id, x.type === 'checkbox' ? 'checked' : 'value', x]; });
        formAt = url0; paint(box, h); was.forEach(function (w) { var x = U.qs('#' + w[0], box), v = w[2][w[1]]; if (x && x !== w[2] && x[w[1]] !== v) { x[w[1]] = v; picked(x); } });
      }
      function drawSignIn() {
        var c = AU.conn, box = U.qs('#aur-si', el), h = '<h2>Sign in</h2>', mine = !!(c && c.mode === 'server' && c.token && !AU.watching());
        var moved = mine && url0 && url0 !== c.url;   // signed in to one server, and the link is for another (each test evening has its own address)
        if (AU.watching()) h += '<p class="callout">' + ui.icon('eye') + ' This device is watching <b>' + esc((AU.v && AU.v.settings.name) || c.url) + '</b> with a view-only link: it sees everything and can\'t bid. To take part, sign in as your team here. <span class="controls" style="margin-top:6px"><a class="btn sm" href="#/auction-room">Back to watching</a><button class="btn sm ghost" data-si="out">Stop watching</button></span></p>';
        if (mine && !moved) {
          h += '<p>Signed in to <b>' + esc((AU.v && AU.v.settings.name) || c.url) + '</b> as ' + (c.me && c.me.t ? chip(c.me.t, true) : '<b>Commissioner</b>') + (c.me && c.me.c && c.me.t ? ' (with commissioner tools)' : '') + '.</p><p class="controls"><a class="btn primary" href="#/auction-room">Go to the room</a><button class="btn" data-si="out">Sign out</button><button class="btn ghost" data-si="outall">Sign out everywhere</button></p>';
          if (c.me && c.me.t && !c.me.c) h += '<p class="small muted aur-iscm"><b>Running the auction?</b> The commissioner\'s password opens the ' + cmPage + ' on this device. From then on it\'s in the menu, on your team\'s other devices too.</p>';
          if (c.me && c.me.t && devs) h += '<p class="small muted" id="aur-devs">' + (devs === 1 ? 'This is the only device signed in as your team.' : 'Your team is signed in on <b>' + devs + ' devices</b>, this one included. More than you know of? Change your password: it can sign the others out.') + '</p>';
          if (c.me && c.me.t) h += '<details><summary>Change my password</summary><form id="aur-pwf" class="aur-form"><label>Current password <input type="password" id="aur-p0" autocomplete="current-password"></label><label>New password (6+ characters) <input type="password" id="aur-p1" autocomplete="new-password"></label><label><input type="checkbox" id="aur-p2" checked> Sign out my other devices</label><p><button class="btn">Change</button></p></form></details>';
          if (c.me && c.me.c && !c.me.t) h += '<p class="small muted">Managing a team too? Sign out and sign in as your team, then unlock the commissioner tools with your commissioner password on the <a href="#/auction-admin">Commissioner</a> page: one sign-in does both.</p>';
          h += '<p class="small muted">' + esc(c.url) + '</p>';
          keep1(box, h); return;
        }
        if (c && c.was && !(hsh.q.server && c.was.url !== url0)) {
          var wm = c.was.me || {};
          h += '<p>You\'re in the practice room, and still signed in to the auction' + (wm.t ? ' as ' + chip(wm.t, true) : wm.c ? ' as the commissioner' : ', view only') + '.</p><p class="controls"><button type="button" class="btn primary" data-auback="1">Back to the auction</button></p>';
          paint(box, h); return;
        }
        if (AU.err && AU.live === 'out') h += '<p class="warn">' + esc(AU.err) + '.</p>';
        if (going) { paint(box, h + '<p class="muted">The test has a new address. One moment…</p>'); return; }
        // your team and its password first: the server's address came with the link, and is asked for only without one
        var ok = hello && hello.ok;
        if (ok && !hello.setup) h += '<p class="callout">This server has no auction set up yet. The commissioner sets it up on this page, under <b>Commissioner: set up the auction</b>.</p>';
        else if (ok) h += (anew && hello.test ? '<p class="callout">A test has a new address each time it\'s started. Sign in with the last password you were sent for your team.</p>' : hsh.q.server && lastIn && lastIn !== url0 ? '<p class="callout warn">This link is for a different server than the one this device used before (' + esc(lastIn) + '). Type your password only if the commissioner said the auction moved.' + (moved ? ' You\'re still signed in there: <a href="#/auction-room">go back to that auction</a>.' : '') + '</p>' : '') +
          '<p>' + esc(hello.name) + ' <span class="badge' + (hello.status === 'live' ? ' good' : '') + '">' + esc({ setup: 'not open yet', live: 'open now', done: 'over' }[hello.status] || hello.status) + '</span>' + (hello.status === 'setup' && hello.startAt ? ' <span class="small muted">opens ' + esc(when(hello.startAt)) + ', your time</span>' + calBtn(hello.startAt, { url: url0, name: hello.name }) : '') + '</p>' +
          '<form id="aur-lf2" class="aur-form"><label>Your team <select id="aur-lt"><option value="">Pick your team</option>' + hello.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === (hsh.q.team || DP.state.team) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '<option value="*commish*">Commissioner (no team)</option></select></label><label><span id="aur-lpn">Its password, from the commissioner</span> <input type="password" id="aur-lp" autocomplete="current-password" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" aria-describedby="aur-lerr"></label><label class="aur-alk"><input type="checkbox" id="aur-lshow"> Show it</label><p class="bad" id="aur-lerr" role="alert" hidden></p><p><button class="btn primary">Sign in</button></p></form><p class="small muted">Once on each phone or computer: it stays signed in. New to the room? ' + guideLink('The quick guide (PDF)') + ' shows it with pictures.</p>' +
          '<p class="small muted aur-iscm"><b>Running the auction?</b> Sign in as your own team first. <label class="aur-cmn"><input type="checkbox" id="aur-lcm"> Then open the Commissioner page</label> It asks for the commissioner\'s password. No team of your own: pick <b>Commissioner (no team)</b>.</p>';
        else if (hello) h += '<p class="callout bad">' + esc(hello.err || 'That isn\'t an auction server') + '</p>';
        else if (url0) h += '<p class="muted">Looking for the auction…</p>';
        var addr = '<form id="aur-cf" class="aur-form"><label>Auction server address <input type="url" id="aur-url" value="' + esc(url0) + '" placeholder="https://auction.example.com" autocomplete="url"></label><p><button class="btn">Check</button></p></form>';
        if (!url0 && !hello) h += '<p>Open the link the commissioner sent you: it brings you straight to your team\'s sign-in. Or type the address from it here.</p>' + addr;
        else if (hello) h += '<details class="aur-addr"' + (ok ? '' : ' open') + '><summary class="small">A different address?</summary>' + addr + '</details>';
        keep1(box, h); var nx = U.qs('#aur-lcm', box); if (nx) nx.checked = !!cmNext;
      }
      function drawPractice() {
        var c = AU.conn, P = AU.P || U.store.get(PK, null), h = '<h2>Practice room</h2><p class="small muted">The same rules and screens, on this device, and the computer plays the other ' + (DP.meta.gms.length - 1) + ' teams. Clocks are short (2 minutes, at least 30 seconds after a bid). It waits for you: close it or look at something else, and press <b>Go on</b> when you\'re back. Nothing is shared.</p><p class="aur-first">' + SHOWME + ' <span class="small muted">First time? A few short steps in a practice auction, and you bid in it as you go.</span></p>';
        h += '<form id="aur-pf" class="aur-form"><label>Play as <select id="aur-pt">' + DP.meta.gms.map(function (g) { return '<option value="' + esc(g.code) + '"' + (g.code === ((P && P.you) || DP.state.team || DP.meta.gms[0].code) ? ' selected' : '') + '>' + esc(U.teamName(g.code)) + '</option>'; }).join('') + '</select></label><label><input type="checkbox" id="aur-pcalls"> Make my contract calls first (keep or let go), then open it</label><label><input type="checkbox" id="aur-pall"> Every unowned NHL player in the pool (bigger)</label><p class="controls"><button class="btn' + (hsh.q.practice && !P ? ' primary' : '') + '">' + (P ? 'Start a new practice auction' : 'Start a practice auction') + '</button>' + (P ? (c && c.mode === 'practice' ? '<a class="btn' + (c.was ? '' : ' primary') + '" href="#/auction-room">Back to the practice auction</a>' : '<button type="button" class="btn primary" data-si="resume">Go back to the practice auction</button>') : '') + '</p></form>';
        paint(U.qs('#aur-pr0', el), h);
      }
      function drawNew() {
        var box = U.qs('#aur-new', el);
        if (box.dataset.drawn || prac) return;
        box.dataset.drawn = 1;
        var s = hqSetup();
        var fs0 = s.settings.firstSeason;
        var given = !!(url0 && AU.skey), over = s.teams.filter(function (x) { return x.budget < 0; }).length;
        var chk = function (id, on, t) { return '<label><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> <span>' + t + '</span></label>'; };
        box.innerHTML = '<details' + (hsh.q.setup || hsh.q.test || AU.skey ? ' open' : '') + '><summary><b>Commissioner: set up the auction</b></summary>' +
          (AU.hqAhead() ? '<div class="callout bad"><b>The wrong season.</b> ' + esc(AU.aheadText(AU.hqAhead())) + '</div>' : '') +
          '<p class="small muted">Everything is filled in from HQ: each team\'s ' + esc(fs0) + ' cap space and open spots, the players and the rules. Pick what it\'s for, look at the lines at the bottom, and press Create. It can all still be changed afterwards.</p>' +
          '<form id="aur-sf" class="aur-form"><div class="callout aur-kept" role="status" hidden></div><fieldset class="aur-why"><legend>What is it for?</legend><label><input type="radio" name="why" value="real" checked> <span><b>The real auction</b></span></label><label><input type="radio" name="why" value="test"> <span><b>A test</b> with some or all of the managers: quick clocks, marked as a test on every page, and you can start it over with one tap</span></label><label class="aur-sbots" hidden><input type="checkbox" id="aur-sbots" checked> <span>The computer plays the teams nobody has signed in to, so two or three people are enough</span></label></fieldset>' +
          '<details class="aur-sec" id="aur-ssrv"' + (given ? '' : ' open') + '><summary><b>Server</b> <span class="small muted">' + (given ? 'filled in by the link. The setup key isn\'t kept on this device: after a reload, open the server\'s link again' : 'the address and the setup key are in the server\'s window (if it printed a link, that fills them in)') + '</span></summary><div class="aur-setg"><label>Server address <input type="url" id="aur-surl" value="' + esc(url0) + '" placeholder="https://auction.example.com"></label><label>Setup key (the server shows it when it starts) <input type="text" id="aur-skey" autocomplete="off" spellcheck="false" value="' + esc(AU.skey || '') + '"></label></div></details>' +
          '<div class="aur-setg"><label>Commissioner password (empty = one is made) <input type="password" id="aur-scp" autocomplete="new-password"></label>' +
          '<label>Your own team, if you\'re bidding too <select id="aur-smine"><option value="">None: I only run it</option>' + s.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === DP.state.team ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label></div>' +
          chk('aur-scalls', true, 'Contract calls first: before it opens, each team keeps or lets go its players whose ELC or RFA deal is up and its graduated prospects (' + s.calls.length + ' in all). Off: the default call stands for each') +
          chk('aur-sall', false, 'Put every unowned NHL player in the pool, not only the regulars and those dropped this season') +
          '<p class="small muted" id="aur-spool"></p>' +
          '<details class="aur-sec" id="aur-srules"><summary><b>Bid rules and settings</b> <span class="small muted aur-rsum"></span></summary><div class="aur-form">' + rulesHtml(s.settings, { fresh: 1 }) + '</div></details><div class="aur-caut"></div>' +
          '<details class="aur-sec" id="aur-steams"><summary><b>Teams: cap space and open spots</b> <span class="small ' + (over ? 'warn' : 'muted') + '">' + (over ? plural(over, 'team') + ' over the cap as things stand' : 'every team is under the cap') + '</span></summary><p class="small muted">Cap space is the cap, plus traded cap, minus the contracts a team already has and its dead cap. Open spots are the roster limit minus the players it has signed. A contract call not made yet is in both as its default, until the team makes it.</p><div class="tbl-wrap"><table class="t aur-tedit aur-tset"><thead><tr><th>Team</th><th class="num">On the books ' + esc(fs0) + '</th><th class="num">Traded cap</th><th class="num">Budget $M</th><th class="num">Open spots</th></tr></thead><tbody>' + s.teams.map(function (x) {
            return '<tr><td>' + U.teamChip(x.t) + '</td><td class="num" data-l="On the books">' + fm(x.cap.com[0] || 0) + '</td><td class="num" data-l="Traded cap">' + (x.cap.adj[0] ? (x.cap.adj[0] > 0 ? '+' : '') + fm(x.cap.adj[0]) : '<span class="faint">none</span>') + '</td><td class="num" data-l="Budget $M"><input type="text" inputmode="decimal" data-sb="' + esc(x.t) + '" value="' + inM(x.budget) + '" aria-label="' + esc(x.name) + ' budget"></td><td class="num" data-l="Open spots"><input type="number" min="-50" max="99" data-ss="' + esc(x.t) + '" value="' + x.spots + '" aria-label="' + esc(x.name) + ' open spots"></td></tr>';
          }).join('') + '</tbody></table></div><p class="small muted">With "Budgets are cap space" ticked, a new first-season cap moves every budget with it, and a budget typed here is kept as an adjustment to that team\'s cap. Every contract is on the auction\'s Teams & cap page.</p></details>' +
          '<p class="controls"><button class="btn primary">Create the auction</button><button type="button" class="btn" data-si="formtry" title="A practice room on this device with these rules and short clocks, against the computer">' + ui.icon('eye') + ' Try it as a manager</button><button type="button" class="btn ghost" data-si="setupfile">' + ui.icon('download') + ' Save this setup to a file</button></p>' +
          (s.asof ? '<p class="small muted">Rosters and contracts as of <b>' + esc(U.fxText ? U.fxText() : s.asof) + '</b>. Later trades and drops can be brought in any time before it opens (Commissioner page).</p>' : '') + '</form></details>';
        var cnt = function (pool) { var n = pool || hqSetup({ all: U.qs('#aur-sall', box).checked }).pool; U.qs('#aur-spool', box).textContent = n.length + ' players to bid on: ' + n.filter(function (p) { return p.from; }).length + ' coming off league contracts (' + n.filter(function (p) { return p.htd; }).length + ' with a hometown discount), the rest unowned.'; };
        cnt(U.qs('#aur-sall', box).checked ? null : s.pool); U.qs('#aur-sall', box).addEventListener('change', function () { cnt(); });   // the pool just worked out, first
        // a new first-season cap moves every budget by the same amount (what's typed stays an adjustment)
        var capIn = U.qs('[name="cap0"]', box), capOn = U.qs('[name="capsOn"]', box);
        capIn.dataset.was = capIn.value; var shift = 0;   // how far the budgets have moved with the cap
        var bud = function (x) { var neg = /^\s*-/.test(x), m = parseM(String(x).replace(/^\s*-/, '')); return neg ? -m : m; };
        var moveBudgets = function () {
          var was = parseM(capIn.dataset.was), now = parseM(capIn.value);
          if (capOn.checked && was >= 0 && now > 0 && now !== was) { U.qsa('[data-sb]', box).forEach(function (i) { var m = bud(i.value); if (!isNaN(m)) i.value = inM(m + now - was); }); shift += now - was; }
          if (now > 0) capIn.dataset.was = capIn.value;
        };
        capIn.addEventListener('change', moveBudgets);
        var sf = U.qs('#aur-sf', box); sf._sp = { teams: s.teams, pool: s.pool.length }; sf.addEventListener('invalid', openFor, true); sf.addEventListener('click', function (e) { var b = e.target.closest('[data-rows]'); if (b) rulesRows(b); }); extFields(sf); sf.addEventListener('change', function (e) { if (e.target.name === 'why') setWhy(e.target.value === 'test'); else extFields(sf, e); }); sf.addEventListener('input', function (e) { extFields(sf, e); });
        // a test: quick clocks and its own name filled in (all of it can still be changed), and straight to bidding. What was
        // typed for one kind is there again after a look at the other
        var realName = sf.elements.name.value, SIDE = /^(name|aur-scalls|(openH|extH|extMax|nomT)U?|extMode|sleepOn|nomMode|maxLots|nomPerTeam)$/, side = {}, on = 'real';
        function setWhy(tst) {
          var to = tst ? 'test' : 'real', v = formState(sf).v; if (to === on) return;
          side[on] = { v: {} }; Object.keys(v).forEach(function (k) { if (SIDE.test(k)) side[on].v[k] = v[k]; }); on = to;
          U.qs('.aur-sbots', sf).hidden = !tst; sf.elements.name.value = tst ? 'Test auction' : realName; U.qs('#aur-scalls', sf).checked = !tst;
          var pb = U.qs('[data-rows="' + (tst ? 'test' : 'slow') + '"]', sf); pb.dataset.quiet = 1; rulesRows(pb); delete pb.dataset.quiet;
          if (side[to]) { formPut(sf, side[to]); extFields(sf); }
        }
        if (hsh.q.test) { sf.elements.why.value = 'test'; setWhy(true); }
        // what you change is kept on this device until the auction is made (a tester set the bid time to 6 hours, looked at
        // another page and came back to 12): only what differs from HQ's numbers, never the password or the setup key
        var FK = hsh.q.test ? 'aur_form_t' : 'aur_form', base = formState(sf), said = U.qs('.aur-kept', sf);
        var show = function (n, more) { said.hidden = !n; if (n) said.innerHTML = '<b>Your changes from before are still here</b> (' + plural(n, 'field') + '), kept on this device until you create the auction. ' + (more || '') + (U.qs('#aur-skey', sf).value ? '' : 'Passwords and the setup key are never kept: open the server\'s link again, or copy the key from its window. ') + '<button type="button" class="btn sm ghost" data-si="formnew">Start again from HQ\'s numbers</button>'; };
        var kept = U.store.get(FK, null);
        if (kept && kept.v) {
          var same = kept.at === (s.asof || ''), n0 = Object.keys(kept.v).length + Object.keys(kept.r || {}).length, more = '';
          formPut(sf, kept, same); on = sf.elements.why.value; side = kept.side || {};
          if (same) { shift = kept.shift || 0; if (kept.was) capIn.dataset.was = kept.was; }
          moveBudgets();   // (a cap typed just before leaving hadn't moved them yet)
          // newer rosters: the budgets are HQ's new ones, moved by your cap, and what you typed is the same difference from them
          if (!same) U.qsa('[data-sb], [data-ss]', sf).forEach(function (i) {
            var sb = i.dataset.sb, k = sb ? 'sb:' + sb : 'ss:' + i.dataset.ss; if (!(k in kept.v)) return;
            var old = (kept.b || {})[k], d = old === undefined ? 0 : sb ? bud(kept.v[k]) - bud(old) - (kept.shift || 0) : kept.v[k] - old;
            if (!d) { n0--; return; }   // (moved with the cap, not typed)
            i.value = sb ? inM(bud(i.value) + d) : +i.value + d; more = 'HQ\'s rosters are newer now: budgets and open spots you typed are kept as the same difference from its new numbers. ';
          });
          U.qs('.aur-sbots', sf).hidden = on !== 'test'; extFields(sf); show(n0, more);
          if (kept.v['aur-sall'] !== undefined) cnt();
        }
        var keep = function () {
          var now = formState(sf), d = { at: s.asof || '', v: {}, r: {}, b: {}, side: side, shift: shift, was: capIn.dataset.was }, n = 0;   // (b: what HQ had for a budget or the spots)
          ['v', 'r'].forEach(function (g) { Object.keys(now[g]).forEach(function (k) { if (JSON.stringify(now[g][k]) !== JSON.stringify(base[g][k])) { d[g][k] = now[g][k]; if (/^s[bs]:/.test(k)) d.b[k] = base[g][k]; n++; } }); });
          if (n) U.store.set(FK, d); else U.store.del(FK);
        };
        ['input', 'change', 'click'].forEach(function (e) { sf.addEventListener(e, function (ev) { if (e !== 'click' || ev.target.closest('[data-rows]')) setTimeout(keep, 0); }); });
      }
      function setupFromForm() {
        var box = U.qs('#aur-new', el), f = U.qs('#aur-sf', box), s = hqSetup({ all: U.qs('#aur-sall', box).checked }), bad = '';
        var no = function (id, t) { U.qs(id, box).open = true; U.toast(t, 6000); return null; };   // the folded part it's in opens
        var r = readRules(f); if (r.err) return no('#aur-srules', r.err);
        var cs = A.cleanSettings(r.p, s.settings); if (cs.err) return no('#aur-srules', cs.err);
        s.settings = cs.set; s.settings.test = f.elements.why.value === 'test'; s.settings.bots = s.settings.test && U.qs('#aur-sbots', f).checked; s.id = (s.settings.test ? 'test-' : 'dp-') + s.settings.firstSeason;
        var caps = s.settings.caps;
        s.teams.forEach(function (x) {
          var raw = String(U.qs('[data-sb="' + x.t + '"]', box).value), b = parseM(raw.replace(/^\s*-/, '')), neg = /^\s*-/.test(raw);
          if (!(b >= 0)) bad = bad || U.poss(x.name) + ' budget'; else x.budget = neg ? -b : b;
          var sp = +U.qs('[data-ss="' + x.t + '"]', box).value; if (!(sp >= -50 && sp <= 99)) bad = bad || U.poss(x.name) + ' open spots'; else x.spots = sp;
          // the budget is the cap space: what's typed over the cap sheet's number is an adjustment to the first season's cap
          if (caps.length && x.cap) x.cap.adj[0] = x.budget - caps[0] + (x.cap.com[0] || 0);
        });
        if (bad) return no('#aur-steams', 'Check ' + bad);
        if (!U.qs('#aur-scalls', box).checked) delete s.calls;
        var la = lastOf(f), lk = la && lastLook({ status: 'setup', settings: s.settings }, la.at, f.elements.lastAt.value); if (la && lk.bad) return no('#aur-srules', 'Last players at a set time: ' + lk.x);
        if (la) s.lastAt = la;
        return s;
      }
      function draw() {
        var c = AU.conn; paint(U.qs('#aur-bar', el), c && (c.mode === 'practice' ? AU.v : c.token && !(anew && c === was)) ? barHtml() : ''); drawSignIn(); drawPractice(); drawNew(); already();
        if (opened && url0 && !hello && !asking && !(c && (c.token || c.was))) check(url0);   // signed out with this page open: it said "Looking for the auction…" until a reload
      }
      // the test night's own link, opened again later: the form looked as if nothing had been set up
      function already() {
        var b = U.qs('#aur-new', el), c = AU.conn, v = AU.v, me = AU.me(), here = !!(v && c && c.mode === 'server' && c.url === url0 && (me.t || me.c)), nm = here ? v.settings.name : hello && hello.ok && hello.setup ? hello.name : '';
        if (!hsh.q.test || !nm || !b || U.qs('#aur-already', b)) return;
        U.qs('details', b).open = false;
        b.insertAdjacentHTML('afterbegin', '<div class="callout" id="aur-already"><p><b>' + esc(nm) + '</b> is set up already. ' + (here ? '' : 'Sign in below: your own password is in the file you saved. ') + 'Setting it up again would replace it, with new passwords.</p>' + (here ? '<p><a class="btn primary" href="#/auction-' + (me.c ? 'admin">To the Commissioner page' : 'room">Go to the room') + '</a></p>' : '') + '</div>');
      }
      // a server with nothing on it yet: whoever is here is most likely the commissioner, so the form is open
      function notYet() { var d = U.qs('#aur-new > details', el); if (d && hello && hello.ok && !hello.setup) d.open = true; }
      function check(u) {
        u = cleanUrl(u); if (!u) { U.toast('Type the server address'); return; }
        url0 = u; U.store.set('aur_url', u); asking++;
        api('GET', '/api/hello', undefined, u, null).then(function (j) { asking--; hello = j.ok && j.server === 'dynasty-puck-auction' ? j : { ok: false, err: j.ok ? 'That address answers, but it isn\'t an auction server' : j.err }; if (hello.ok) { door = { url: u, at: Date.now(), j: hello }; menuNow(); } goOn(); drawSignIn(); notYet(); already();
          // ready to type on a computer; on a phone the keyboard would cover the form before anyone has read it
          var t = U.qs('#aur-lt', el), p = U.qs('#aur-lp', el); if (p && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) (t.value ? p : t).focus(); });
      }
      draw(); live(el, draw);
      // newer rosters from HQ after the page opened (live.js): the setup form is worked out again, unless it's been touched
      U.qs('#aur-new', el).addEventListener('input', function () { this.dataset.touched = 1; });
      AU.fresh = function () { var b = U.qs('#aur-new', el); if (!el.isConnected || !b || prac || b.dataset.touched || U.qs('#aur-surl', b) === document.activeElement) return; var op = U.qs('details', b).open, had = U.qs('#aur-already', b); delete b.dataset.drawn; drawNew(); U.qs('details', b).open = op; already(); if (had) U.qs('details', b).open = op; };   // ("set up already" was gone with the old form)
      if (AU.conn && AU.conn.mode === 'server' && AU.conn.token && AU.me().t) api('GET', '/api/me').then(function (j) { devs = +j.devices || 0; if (devs) drawSignIn(); });
      // a link from the commissioner (…#/auction-setup?server=…) checks the server straight away
      // a view-only link (…&watch=…): straight in, unless this device is already signed in as a team or the commissioner
      if (url0 && hsh.q.watch) {
        var mw = AU.me();
        if (AU.conn && AU.conn.token && AU.conn.url === cleanUrl(url0) && (mw.t || mw.c)) { U.toast('You\'re signed in already' + (mw.t ? ' as ' + tname(mw.t) : '')); location.hash = '#/auction-room'; return; }
        // a link can name anybody's server: it doesn't end a team's sign-in here without asking
        var watch = function () { api('POST', '/api/watch', { key: hsh.q.watch }, cleanUrl(url0), null).then(function (j) {
          if (!j.ok) { U.toast(j.err || 'That link didn\'t work', 7000); check(url0); return; }
          AU.conn = { mode: 'server', url: cleanUrl(url0), token: j.token, me: j.me }; keepConn(); AU.err = ''; AU.v = null; AU.start(); location.hash = '#/auction-board';
        }); };
        if (AU.conn && AU.conn.mode === 'server' && AU.conn.token && (mw.t || mw.c)) ui.ask('Open another auction server, view only?\n' + cleanUrl(url0) + '\n\nIt signs this device out of ' + AU.conn.url + (mw.t ? ' (' + tname(mw.t) + ')' : '') + '.', 'Open it', { careful: true, no: 'Stay signed in' }).then(function (y) { if (y) watch(); else if (el.isConnected) location.hash = '#/auction-room'; });
        else watch();
      } else if (url0 && (!(AU.conn && AU.conn.token) || AU.watching() || (hsh.q.server && AU.conn.url !== url0))) check(url0);
      else if (!url0 && !(AU.conn && AU.conn.token) && /^https?:$/.test(location.protocol) && !/\.github\.io$/.test(location.hostname)) api('GET', '/api/hello', undefined, location.origin, null).then(function (j) { if (j.ok && j.server === 'dynasty-puck-auction' && !url0) { url0 = location.origin; hello = j; door = { url: url0, at: Date.now(), j: j }; menuNow(); drawSignIn(); notYet(); var su = U.qs('#aur-surl', el); if (su && !su.value) su.value = url0; } });
      opened = true;
      if (hsh.q.practice && !prac) setTimeout(function () { var pr = U.qs('#aur-pr0', el); if (pr && el.isConnected) pr.scrollIntoView({ block: 'start' }); }, 60);
      el.addEventListener('change', function (e) { picked(e.target); });
      el.addEventListener('submit', function (e) {
        var f = e.target; e.preventDefault();
        if (f.id === 'aur-cf') check(U.qs('#aur-url', f).value);
        else if (f.id === 'aur-lf2') {
          var ts = U.qs('#aur-lt', f), t = ts.value, pw = U.qs('#aur-lp', f).value, btn = U.qs('button', f), tn = ts.options[ts.selectedIndex] ? ts.options[ts.selectedIndex].textContent : t;
          // (said in the form as well: on a phone the message at the foot of the screen is under the keyboard)
          var er = U.qs('#aur-lerr', f), bad = function (m) { er.textContent = m; er.hidden = !m; if (m) er.scrollIntoView({ block: 'nearest' }); };
          if (!t) { bad('Pick your team first'); ts.focus(); return; }
          bad(''); btn.disabled = true;
          resend('POST', '/api/login', { team: t, password: pw }, url0, null).then(function (j) {
            btn.disabled = false;
            if (!j.ok && t !== '*commish*' && /^Wrong password/.test(j.err || '') && /^([a-z0-9]{4}[- ]?){3}[a-z0-9]{4}$/i.test(pw.trim())) { bad(j.err + '. That looks like the commissioner\'s password: it opens “Commissioner (no team)”, the last one in the list. A team has its own, half as long.'); return; }
            if (!j.ok) { bad((j.err || 'That didn\'t work') + (/^Wrong password/.test(j.err || '') && t !== '*commish*' ? '. Check it against the message it came in. Lost it? The commissioner makes you a new one in a few seconds.' : '')); return; }
            var nc = { mode: 'server', url: url0, token: j.token, me: j.me, bot: j.bot, test: j.test, room: j.room };
            if (lastFor !== null && lastFor !== whose(nc)) { AU.notes = []; unsure = []; }   // (as in signedAs)
            AU.conn = nc; keepConn(); AU.err = '';
            U.toast('Signed in' + (j.me.t ? ' as ' + tn : ' as the commissioner'));
            if (j.me.t && !DP.state.team) { DP.state.team = j.me.t; U.store.set('team', j.me.t); if (DP.teamBtn) DP.teamBtn(); }   // (the header said "Pick your team" until a reload)
            AU.v = null; AU.start(); AU.cmNext = false; location.hash = cmNext && j.me.t ? '#/auction-admin' : '#/auction-room';
          });
        } else if (f.id === 'aur-pwf') {
          api('POST', '/api/password', { old: U.qs('#aur-p0', f).value, password: U.qs('#aur-p1', f).value, others: U.qs('#aur-p2', f).checked }).then(function (j) { U.toast(j.ok ? 'Password changed' + (j.signedOut ? ', ' + j.signedOut + ' other device(s) signed out' : '') + (j.mailOff ? '. Email alerts were turned off too: turn them on again under Alerts' : '') : j.http ? j.err : PWNO, j.mailOff || !j.http ? 9000 : 5000); if (j.ok) f.reset(); });
        } else if (f.id === 'aur-pf') {
          var P = AU.P || U.store.get(PK, null);
          var prac = function () { try { AU.practice(U.qs('#aur-pt', f).value, { all: U.qs('#aur-pall', f).checked, calls: U.qs('#aur-pcalls', f).checked }); location.hash = AU.P.status === 'setup' ? '#/auction-calls' : '#/auction-room'; } catch (er) { U.toast('Couldn\'t start it: ' + er.message, 6000); } };
          if (P) sure('Start over? The practice auction you have now is thrown away.', 'Start over', prac); else prac();
        } else if (f.id === 'aur-sf') {
          var s = setupFromForm(); if (!s) return;
          if (AU.hqAhead() && !s.settings.test) { ui.modal('<h2>Not yet</h2><p>' + esc(AU.aheadText(AU.hqAhead())) + '</p>'); return; }
          var u = cleanUrl(U.qs('#aur-surl', f).value), key = U.qs('#aur-skey', f).value.trim(), cp = U.qs('#aur-scp', f).value;
          var toKey = function (i) { U.qs('#aur-ssrv', f).open = true; var kb = U.qs(i, f); kb.focus({ preventScroll: true }); kb.scrollIntoView({ block: 'center' }); };   // (it's at the top of a long form, the button at the bottom)
          if (!u || !key) { toKey(u ? '#aur-skey' : '#aur-surl'); U.toast(u ? 'Type the setup key: the server shows it when it starts' : 'Type the server address and the setup key', 5000); return; }
          if (cp && cp.length < 8) { U.toast('The commissioner password is at least 8 characters'); return; }
          var body = { key: key, setup: s, commishPassword: cp || undefined, mid: rid() }, tok = AU.conn && AU.conn.mode === 'server' && AU.conn.url === u ? AU.conn.token : null;
          var go = function () {
            resend('POST', '/api/setup', body, u, tok).then(function (j) {
              if (j.http === 409 && /START OVER/.test(j.err || '')) {
                sure('Replace the auction on this server? It will be kept in a backup, but everyone\'s sign-in ends and the new one starts from scratch.', 'Replace it', function (typed) {
                  if (typed.trim().toUpperCase() === 'START OVER') { body.confirm = 'START OVER'; go(); } else U.toast('Nothing changed: type START OVER to replace it', 5000);
                }, { input: '', label: 'Type START OVER' });
                return;
              }
              if (!j.ok) { if (/isn't the setup key/.test(j.err || '')) toKey('#aur-skey'); U.toast(j.err || 'That didn\'t work', 6000); return; }
              asMine(j, u, U.qs('#aur-smine', f).value, function (token, me) {
              AU.conn = { mode: 'server', url: u, token: token, me: me, test: j.test, room: j.room }; keepConn(); U.store.set('aur_url', u);
              if (me.t && !DP.state.team) { DP.state.team = me.t; U.store.set('team', me.t); }
              AU.v = null; AU.start();
              U.store.del('aur_form'); U.store.del('aur_form_t');
              AU.skey = ''; if (document.contains(f)) f.closest('details').open = false;   // done with: a second Create would start over
              // (kept in this tab's memory only: passwordsModal)
              AU.pw = { url: u, name: s.settings.name, test: !!s.settings.test, calls: !!(s.calls && s.calls.length), cm: j.commishPassword, rows: s.teams.map(function (x) { return [x.name, j.passwords[x.t], x.t]; }), mine: me.t || '', typed: !!cp, sent: {}, first: true, saved: false };
              window.addEventListener('beforeunload', pwLeave); passwordsModal();
              });
            });
          };
          go();
        }
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-si]'); if (!b) return;
        var k = b.dataset.si;
        if (k === 'out' || k === 'outall') {
          var out = function () { api('POST', '/api/logout', { all: k === 'outall' }).then(function (j) {
            // (a phone was lost, and there is no line: signed out here, nothing could sign that one out any more, and the page said it was)
            if (k === 'outall' && !j.http) { U.toast('No answer from the auction server, so your other devices may still be signed in. Try again when you\'re connected', 9000); return; }
            var u = AU.conn && AU.conn.url; stop(); pwForget(); AU.conn = null; saveConn(); AU.v = null; AU.live = 'off'; AU.err = ''; if (u) { url0 = u; } emit(); U.toast(j && j.mailOff ? 'Signed out everywhere. Email alerts were turned off too: turn them on again under Alerts when you sign back in' : 'Signed out', j && j.mailOff ? 8000 : 3000); }); };
          if (k === 'outall') sure('Sign this team out on every device?', 'Sign out everywhere', out); else out();
        } else if (k === 'resume') {
          var P0 = AU.P || U.store.get(PK, null) || { teams: [] }, as = [P0.you, U.qs('#aur-pt', el).value, (P0.teams[0] || {}).t].filter(function (t) { return P0.teams.some(function (x) { return x.t === t; }); })[0];
          toPractice(as || DP.state.team); location.hash = '#/auction-room';
        }
        else if (k === 'formnew') { U.store.del('aur_form'); U.store.del('aur_form_t'); var nb = U.qs('#aur-new', el); delete nb.dataset.drawn; delete nb.dataset.touched; drawNew(); U.qs('details', nb).open = true; U.toast('Back to HQ\'s numbers'); }
        else if (k === 'formtry') {
          var ts = setupFromForm(); if (!ts) return;
          var tryIt = function () { try { AU.practice(DP.state.team || '', { from: ts }); U.toast('Your rules, with short clocks. What you set up is kept: come back with Back.', 6000); location.hash = AU.P.status === 'setup' ? '#/auction-calls' : '#/auction-room'; } catch (er) { U.toast('Couldn\'t start it: ' + er.message, 6000); } };
          if (AU.P || U.store.get(PK, null)) sure('Start a new practice auction with these rules? The one you have now is thrown away.', 'Start it', tryIt); else tryIt();
        }
        else if (k === 'setupfile') { var s = setupFromForm(); if (s) U.download('auction-setup.json', JSON.stringify(s, null, 1), 'application/json'); }
      });
    }
  };
  // the helpers the other auction pages draw with (pages-auctionplan.js: contract calls, bringing HQ's changes in, the market)
  AU.h = { saleQ: function () { return saleQ; }, plink: plink, barParts: barParts, capText: capText, nobodyUp: nobodyUp, roomEvents: roomEvents, guard: guard, fade: fade, soon: soon, lotOf: lotOf, lotCard: lotCard, bidModal: bidModal, bidsHtml: bidsHtml, bidsOf: bidsOf, turnHtml: turnHtml, cantNom: cantNom, chatNew: chatNew, plural: plural, narrow: narrow, feedRow: feedRow, moneyBits: moneyBits, under: under, tm: tm, POSN: POSN, adminEvents: adminEvents, controlsHtml: controlsHtml, saidHtml: saidHtml, lotsAdminHtml: lotsAdminHtml, salesAdminHtml: salesAdminHtml,
    api: api, emit: emit, calBtn: calBtn, pl: pl, T: T, tname: tname, badge: badge, chip: chip, pn: pn, pline: pline, parseM: parseM, nameKey: nameKey, inM: inM, left: left, setTxt: setTxt, when: when, zone: zone, clockZ: clockZ, clock: clock, atTxt: atTxt, clockS: clockS, years: years, clk: clk, live: live, paint: paint, paintRows: paintRows, act: act, shut: shut, pauseWhy: pauseWhy, annHtml: annHtml, quickBid: quickBid, shutTxt: shutTxt, stuck: stuck, fullIn: fullIn,
    signLink: signLink, qrOf: qrOf, pageHead: pageHead, barHtml: barHtml, ensureStarted: ensureStarted, sheetOpts: sheetOpts, star: star, htdTag: htdTag, togText: togText, myTop: myTop, myMax: myMax, queueBtn: queueBtn, queueClick: queueClick, nominateModal: nominateModal, maxModal: maxModal, sure: sure, poolAll: poolAll, matches: matches, lotHistory: lotHistory, rulesLine: rulesLine };
  // a commissioner who has a team too: signed in as that team with the commissioner's tools, straight from the setup (it took
  // a sign-out, a sign-in as the team and the commissioner's password on another page). Anything in the way: as before
  function asMine(j, u, t, then) {
    if (!t || !j.passwords[t]) { then(j.token, j.me); return; }
    resend('POST', '/api/login', { team: t, password: j.passwords[t] }, u, null).then(function (l) {
      if (!l.ok) { then(j.token, j.me); return; }
      resend('POST', '/api/elevate', { password: j.commishPassword }, u, l.token).then(function (e) {
        if (!e.ok) { then(j.token, j.me); return; }
        api('POST', '/api/logout', {}, u, j.token); then(l.token, e.me);
      });
    });
  }
  // The passwords exist only in this tab, from the moment they're made until it's closed or reloaded. So the box can be closed
  // by accident (a click beside it, Esc, Back) and opened again, and leaving the tab before they're copied or downloaded asks first
  var pwLeave = function (e) { e.preventDefault(); e.returnValue = ''; };
  // sent: which were copied, by row (-1: the commissioner's; typed: they chose it on the form, so they know it)
  // all: every password copied or saved at once. They're safe then, but no team has its message yet, so the rows don't say "Copied"
  function pwSent(ks, all) {
    var p = AU.pw; if (!p) return; ks.forEach(function (k) { if (!all) p.sent[k] = 1; }); if (all) { p.sent[-1] = 1; p.all = 1; }
    U.qsa('[data-pwone]').forEach(function (b) { if (p.sent[b.dataset.pwone]) b.textContent = '✓ Copied'; });
    if (!p.saved && (p.sent[-1] || p.typed) && (p.all || p.rows.every(function (r, i) { return p.sent[i] || r[2] === p.mine; }))) { p.saved = true; window.removeEventListener('beforeunload', pwLeave); emit(); }
  }
  function pwForget() { AU.pw = null; window.removeEventListener('beforeunload', pwLeave); }
  function pwHere() { var p = AU.pw; return p && AU.conn && AU.conn.url === p.url && AU.me().c ? p : null; }
  function pwNote() {
    var p = pwHere(); if (!p) return '';
    if (!p.saved) return '<div class="callout warn aur-noprint"><b>You haven\'t saved ' + (p.rows.every(function (r, i) { return p.sent[i] || r[2] === p.mine; }) ? 'your commissioner password' : 'the passwords') + ' yet.</b> They can\'t be shown again once this page is closed or reloaded. <button type="button" class="btn sm" data-pwshow="1">Show them</button></div>';
    return /^#\/auction-(admin|setup)/.test(location.hash) ? '<p class="small muted">The passwords can be shown again until you close or reload this page. <button type="button" class="btn sm ghost" data-pwshow="1">Show the passwords</button></p>' : '';
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-pwshow]') && pwHere()) passwordsModal(); });
  function signLink(url, t) { return location.href.replace(/#.*$/, '') + '#/auction-setup?server=' + encodeURIComponent(url) + (t ? '&team=' + encodeURIComponent(t) : ''); }
  // a link as a QR code, for a room full of phones: a button that shows and hides it (drawn on this device, once a link)
  var qrs = {};
  function qrOf(url) { return qrs[url] || (qrs[url] = DP.qr ? DP.qr(url) || '' : ''); }
  function qrBtn(url, words, cls) { return qrOf(url) ? '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" aria-expanded="false" data-aqr="' + esc(url) + '" data-aqw="' + esc(words) + '">QR code</button>' : ''; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-aqr]'); if (!b) return;
    var row = b.closest('p, .controls') || b, on = row.nextElementSibling && row.nextElementSibling.classList.contains('aur-qr') ? row.nextElementSibling : null;
    b.setAttribute('aria-expanded', String(!on)); if (on) { on.remove(); return; }
    row.insertAdjacentHTML('afterend', '<div class="aur-qr">' + qrOf(b.dataset.aqr) + '<p class="small muted">' + esc(b.dataset.aqw) + '</p></div>');
    row.nextElementSibling.scrollIntoView({ block: 'nearest' });
  });
  var QRW = 'Point a phone\'s camera at it: it opens the sign-in page. Pick your team, type its password.';
  function pwMsg(name, url, t, team, pw) { return 'Dynasty Puck auction: ' + name + '\nSign in: ' + signLink(url, t) + '\nTeam: ' + team + '\nYour password: ' + pw + '\n'; }
  function passwordsModal() {
    var p = AU.pw, link = signLink(p.url), rows = p.rows, teams = rows.map(function (x, i) { return i; });
    var text = 'Auction: ' + p.name + '\nSign in: ' + link + '\n\n' + rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') + '\n\nCommissioner: ' + p.cm + '\n';
    ui.modal('<h2>' + (p.first ? 'The auction is set up' : 'The passwords') + '</h2><p>' + (p.test ? 'It\'s a test, so one message to the group with every team\'s password is fine.' : 'Send each manager their own password, privately: <b>Copy</b> makes the message (the link, the team and its password).') + ' <b>Save yours too, the commissioner\'s, before you close this page.</b></p>' +
      '<p class="controls">' + (p.test ? '<button class="btn primary" id="aur-pwgc">Copy a message for the group chat</button>' : '') + '<button class="btn' + (p.test ? '' : ' primary') + '" id="aur-pwdl">' + ui.icon('download') + ' Save them all to a file</button><button class="btn" id="aur-pwcp">Copy them all</button><button class="btn' + (p.first ? '' : ' ghost') + '" id="aur-pwdone">' + (p.first ? 'Done: to the Commissioner page' : 'Done') + '</button></p>' +
      '<div class="tbl-wrap"><table class="t aur-pwt"><tbody>' + [[p.mine ? 'Commissioner' : 'Commissioner (you)', p.cm]].concat(rows).map(function (r, i) { var k = i - 1; return '<tr><td>' + (i ? esc(r[0]) + (r[2] === p.mine ? ' <b>(you)</b>' : '') : '<b>' + esc(r[0]) + '</b>') + '</td><td class="aur-pw">' + esc(r[1]) + '</td><td><button class="btn sm ghost" data-pwone="' + k + '" aria-label="Copy ' + esc(i ? U.poss(r[0]) + ' sign-in message' : 'the commissioner\'s password') + '">' + (p.sent[k] ? '✓ Copied' : 'Copy') + '</button></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="small muted">Everyone signs in at <code>' + esc(link) + '</code>. Everyone in one room? <b>Board for a second screen</b>, a button in the room, shows it as a QR code until the auction opens. A team that loses its password gets a new one from you: Commissioner page, Teams.</p>');
    var gc = U.qs('#aur-pwgc'); if (gc) gc.addEventListener('click', function () { U.copy('🧪 Dynasty Puck test auction: nothing counts\nIt\'s the room that would replace CouchManagers. Bid, win players, try to break it.\n\n1. Open this on your phone or computer:\n' + link + '\n2. Pick your team and type its password (they\'re below). You stay signed in.\n3. ' + (p.calls ? 'Before it starts, say which of your players you keep: the "Contract calls" page. ' : '') + 'When it starts, tap Bid on anyone. "Things to try", on the same page, is a short list.\nSomething odd? Tap Report at the top and say what happened.\n\nHow it works, with pictures:\n' + new URL(GUIDE, location.href.replace(/[?#].*$/, '')).href + '\n(It\'s about the real auction in the summer. This test has quicker clocks' + (p.calls ? '' : ' and no contract calls') + '.)\nNever used it? This shows you around, in a practice auction of your own:\n' + location.href.replace(/[?#].*$/, '') + '#/auction-room?show=1\n\nPasswords\n' + rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') + '\n', 'Copied the group message (not the commissioner\'s password)'); pwSent(teams); });
    U.qs('#aur-pwcp').addEventListener('click', function () { U.copy(text, 'Copied every password, the commissioner\'s too: paste it somewhere safe'); pwSent([], true); });
    U.qsa('[data-pwone]').forEach(function (b) { b.addEventListener('click', function () {
      var k = +b.dataset.pwone, r = rows[k];
      if (k < 0) U.copy(p.cm, 'Copied the commissioner\'s password: paste it somewhere safe'); else U.copy(pwMsg(p.name, p.url, r[2], r[0], r[1]), 'Copied ' + U.poss(r[0]) + ' sign-in message');
      pwSent([k]);
    }); });
    U.qs('#aur-pwdl').addEventListener('click', function () { U.download('auction-passwords.txt', text, 'text/plain'); pwSent([], true); });
    U.qs('#aur-pwdone').addEventListener('click', function () {
      if (!p.sent[-1] && !p.typed) sure('Go on without saving your own password? Without it (the commissioner\'s) you can\'t run the auction from another device, or from this one after signing out. You can still show the passwords until you close or reload this page.', 'Go on', onward, { careful: true, no: 'Back to the passwords' }); else onward();
    });
    function onward() {
      var to = p.first; p.first = false; if (!to) { ui.closeModal(); return; }
      // closing the dialog steps the history back: go on once it has (a hash set at once was undone by it)
      var gone = false, go = function () { if (gone) return; gone = true; window.removeEventListener('popstate', go); setTimeout(function () { location.hash = '#/auction-admin'; }, 0); };
      window.addEventListener('popstate', go); ui.closeModal(); setTimeout(go, 400);
    }
  }
})();
