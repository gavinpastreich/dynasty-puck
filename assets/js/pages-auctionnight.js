/* Dynasty Puck HQ (staging) - auction night: the moments a manager mustn't miss with the room open. A sound and a buzz of
   its own for each (off until switched on, in the Alerts window), the last ten seconds on the card of a player they have a
   stake in, and a screen that stays on while the clocks are short. Everything here is this device's own: the server's
   alerts for a closed room are in tools/auction-server/alerts.js, the room itself in pages-auctionroom.js.
   What happened is read from the auction's history (AU.log), by the server's clock (AU.now()): once each, nothing older
   than 20 seconds, one sound for all of it after a gap, and one tab of several makes it. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU;
  if (!A || !AU || !AU.h) return;
  var h = AU.h, OLD = 20000, LAST = 10000, GAP = 1300, noop = function () { /* nothing to do */ };
  function mono() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function seen() { return document.visibilityState !== 'hidden'; }
  function here() { return /^#\/auction-/.test(location.hash); }

  // ------------------------------------------------------------------ the five moments, as the Alerts window lists them
  // n: the notes, [pitch in Hz, when it starts, how long], in seconds; b: the buzz, ms on and off. Each has its own shape,
  // so they're told apart without looking: falling, twice the same, one high ping, three quick knocks, a climb
  var KINDS = [
    { k: 'out', t: 'You\'re outbid', n: [[784, 0, 0.2], [523, 0.2, 0.42]], b: [260, 90, 260] },
    { k: 'turn', t: 'Your turn, or you can put a player up again', n: [[659, 0, 0.16], [659, 0.26, 0.34]], b: [90, 90, 380] },
    { k: 'up', t: 'A player on your list or plan goes up', n: [[1175, 0, 0.45]], b: [130] },
    { k: 'go', t: '10 seconds left on a player you lead or bid on', w: 'square', n: [[880, 0, 0.06], [880, 0.15, 0.06], [880, 0.3, 0.06]], b: [60, 60, 60, 60, 60] },
    { k: 'won', t: 'You won a player', n: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.5]], b: [80, 50, 80, 50, 450] }
  ], RANK = ['out', 'go', 'turn', 'won', 'tok', 'up'];   // the one heard when several come together ('tok': a nomination back, which can wait)
  function kind(k) { return KINDS.filter(function (x) { return x.k === k; })[0]; }
  var ON = 'aur_snd', AWAKE = 'aur_awake';
  function on() { var s = U.store.get(ON, null); return s && typeof s === 'object' ? s : {}; }
  function any() { var s = on(); return KINDS.some(function (x) { return s[x.k]; }); }
  function set(k, y) { var s = on(); if (y) s[k] = 1; else delete s[k]; if (!U.store.set(ON, s)) U.toast('This browser isn\'t keeping settings (a private window), so this lasts until the page is closed'); }
  AU.soundsOn = any;

  // ------------------------------------------------------------------ the noise itself
  var Ctx = window.AudioContext || window.webkitAudioContext, ctx = null, shown = mono();
  function playing() { return !!ctx && ctx.state === 'running'; }
  // browsers keep a page silent until it's been tapped (again after a reload, and an iPhone after a lock): asked for here,
  // and again on every tap until it's given
  function ready() {
    if (!Ctx) return Promise.resolve();
    if (!ctx) { try { ctx = new Ctx(); } catch (e) { Ctx = null; return Promise.resolve(); } ctx.onstatechange = pill; }
    if (ctx.state === 'running' || ctx.state === 'closed') return Promise.resolve();
    var p = ctx.resume(); return p && p.then ? p.then(pill, noop) : Promise.resolve();
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (n) { document.addEventListener(n, function () { if (!playing() && any()) ready(); }, { capture: true, passive: true }); });
  function play(x) {
    if (!playing()) return;
    var t0 = ctx.currentTime + 0.03, quiet = x.w === 'square' ? 0.12 : 0.3;
    x.n.forEach(function (n) {
      var o = ctx.createOscillator(), g = ctx.createGain(), a = t0 + n[1], z = a + n[2];
      o.type = x.w || 'triangle'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(quiet, a + 0.012); g.gain.setValueAtTime(quiet, Math.max(a + 0.013, z - 0.1)); g.gain.exponentialRampToValueAtTime(0.0001, z);
      o.connect(g); g.connect(ctx.destination); o.start(a); o.stop(z + 0.02);
    });
  }
  var touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches), ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  function canBuzz() { var a = navigator.userActivation; return !!navigator.vibrate && seen() && !(a && !a.hasBeenActive); }
  function buzz(x) { if (canBuzz()) { try { navigator.vibrate(x.b); } catch (e) { /* not on this phone */ } } }

  // ------------------------------------------------------------------ one noise for one event, whatever the number of tabs
  // Before a tab makes a noise it tells the others what for and waits a moment: the one on the screen with its sound working
  // goes first, and the rest leave it
  var TAB = Math.random().toString(36).slice(2), bc = null, heard = {}, others = {}, claim = null;
  try { bc = new BroadcastChannel('dp-aur-night'); } catch (e) { /* an old browser: each tab for itself */ }
  function better(a, b) { return a.r < b.r || (a.r === b.r && a.tab < b.tab); }
  if (bc) bc.onmessage = function (e) {
    var m = e.data || {}, t = mono(); if (!m.keys || m.tab === TAB) return;
    m.keys.forEach(function (k) {
      if (m.rung) { heard[k] = t; if (claim) delete claim.keys[k]; return; }
      if (heard[k]) { bc.postMessage({ tab: TAB, keys: [k], rung: 1 }); return; }
      if (!others[k] || better(m, others[k])) others[k] = { r: m.r, tab: m.tab, at: t };
      if (claim && claim.keys[k] && better(m, claim)) delete claim.keys[k];
    });
  };
  function forget() { var t = mono(); [heard, others].forEach(function (o) { Object.keys(o).forEach(function (k) { if (t - (o[k].at || o[k]) > 90000) delete o[k]; }); }); }

  var q = [], qT = null, hold = 0, last = -1e9;
  function add(list) {
    var s = on(); list.forEach(function (x) { if (s[x.k] && !heard[x.key] && !q.some(function (y) { return y.key === x.key; })) q.push(x); });
    if (q.length) later();
  }
  function later() { if (!qT && !claim) qT = setTimeout(flush, Math.max(30, hold - mono(), last + GAP - mono())); }
  function flush() {
    qT = null; if (mono() < Math.max(hold, last + GAP) - 5) { later(); return; }
    var id = AU.v && AU.v.id, L = q.filter(function (x) { return !heard[x.key] && x.id === id && AU.now() - x.at <= OLD; }); q = [];
    if (!L.length || !(playing() || canBuzz())) return;
    var c = claim = { r: (playing() ? 0 : 2) + (seen() ? 0 : 1), tab: TAB, keys: {} }, t = mono();
    L.forEach(function (x) { var o = others[x.key]; if (!(o && t - o.at < 3000 && better(o, c))) c.keys[x.key] = x; });
    if (bc) bc.postMessage({ tab: TAB, r: c.r, keys: Object.keys(c.keys) });
    setTimeout(function () {
      claim = null;
      var mine = Object.keys(c.keys); if (q.length) later(); if (!mine.length) return;
      last = mono(); mine.forEach(function (k) { heard[k] = last; }); if (bc) bc.postMessage({ tab: TAB, keys: mine, rung: 1 });
      var rk = function (k) { return RANK.indexOf(/\|tok\d+$/.test(k) ? 'tok' : c.keys[k].k); }, top = kind(c.keys[mine.sort(function (a, b) { return rk(a) - rk(b); })[0]].k);
      play(top); buzz(top);
    }, bc ? 120 : 0);
  }

  // ------------------------------------------------------------------ what happened, from the history
  var st = null;
  function wants(pid) { return !!(AU.want()[pid] || (AU.planHas && AU.planHas(pid)) || (AU.v.my && AU.v.my.maxes[pid])); }
  function lotOf(id) { return AU.v.lots.filter(function (l) { return l.id === id; })[0]; }
  function latest(re) { for (var i = AU.log.length - 1; i >= 0; i--) if (re.test(AU.log[i].k)) return AU.log[i]; return null; }
  function stand(id, v, me) {
    var led = {}; v.lots.forEach(function (l) { if (l.by === me) led[l.id] = 1; });
    return { id: id, s: AU.seq, led: led, live: v.status === 'live', can: v.settings.nomMode === 'turns' && v.status === 'live' && !v.paused && !A.canNominate(AU.state(), me, AU.now()), tok: (v.tok || {})[me] || 0 };
  }
  function look() {
    var v = AU.v, me = AU.me().t; if (!v || !me) { st = null; return; }
    if (AU.seq < (v.seq || 0)) return;   // some of the history is still on its way
    var id = [v.id, v.created, v.rid || 0, me].join('|'), was = st, now = AU.now();
    // the first look, another auction, one put back to a backup: nothing of what came before is news
    if (!was || was.id !== id || AU.seq < was.s) { st = stand(id, v, me); return; }
    st = stand(id, v, me);
    var ev = [], news = [], bid = {}, held = {}, fixed = {}, live = v.status === 'live';
    for (var i = AU.log.length - 1; i >= 0 && AU.log[i].s > was.s; i--) news.unshift(AU.log[i]);
    var say = function (k, key, at) { ev.push({ k: k, key: id + '|' + key, id: v.id, at: at }); };
    news.forEach(function (e) {
      if (!e.l) return;
      if (/^(open|bid|auto|cm)$/.test(e.k) && !e.u) { bid[e.l] = e; if (e.t === me) held[e.l] = 1; }
      if (/^(undo|void|unsold|reopen)$/.test(e.k)) fixed[e.l] = 1;
    });
    Object.keys(bid).forEach(function (l) { var L = lotOf(l); if (live && L && L.by !== me && !fixed[l] && (was.led[l] || held[l])) say('out', 'o' + bid[l].s, bid[l].at); });
    news.forEach(function (e) {
      if (e.k === 'open' && live && e.t !== me && lotOf(e.l) && wants(e.p)) say('up', 'u' + e.s, e.at);
      if (e.k === 'sold' && e.t === me && !fixed[e.l] && v.done.some(function (d) { return d.id === e.l && d.by === me && !d.ret && !d.void; })) say('won', 'w' + e.s, e.at);
    });
    // by turns: from the moment a player can be put up (with a full board that's when one is sold, not when the turn comes)
    var x = latest(/^(turn|sold|resume|void|start)$/);
    if (st.can && !was.can) say('turn', 't' + ((v.turn && v.turn.ends) || (x && x.s)), x ? x.at : now);
    if (v.settings.nomMode === 'tokens' && live && was.live && !was.tok && st.tok) say('turn', 'tok' + AU.log.filter(function (e) { return e.k === 'open' && e.t === me; }).length, news.length ? news[news.length - 1].at : now);
    add(ev.filter(function (e) { return now - e.at <= OLD; }));
  }

  // ------------------------------------------------------------------ the last ten seconds
  // a lot's clock in ms, by the server's time; null while it doesn't run (paused, overnight, not open) or while this page
  // isn't up to date (a phone that just woke up): a countdown to something that may have changed is worse than none
  function running(v, now) { return !!v && v.status === 'live' && !v.paused && AU.current() && !A.asleep(v.settings, now); }
  function inBid(L) { var m = U.qs('.aur-bidm'); return !!m && m.dataset.l === L.id; }   // his bid window is open
  // how the signed-in team stands with him: what the card's line says. '' for no stake in him
  function stake(v, L, me) {
    if (!me) return '';
    if (L.by === me) return 'lead';
    if (h.myTop(L, me) > 0 || h.myMax(v, L, me)) return 'out';
    return inBid(L) ? 'try' : AU.want()[L.pid] ? 'list' : AU.planHas && AU.planHas(L.pid) ? 'plan' : '';
  }
  var SAY = { lead: ['', 'you lead'], out: ['alert', 'you\'re outbid'], 'try': ['gavel', 'you haven\'t bid'], list: ['star', 'on your list'], plan: ['plan', 'in your plan'] };
  function sign(s) { return SAY[s][0] ? ui.icon(SAY[s][0]) : '<b class="aur-gok">✓</b>'; }
  function secs(ms) { var s = Math.floor(ms / 1000); return s < 1 ? 'Closing' : s + (s === 1 ? ' second' : ' seconds') + ' left'; }
  var rang = {}, armT = null, fastT = null, told = {};
  var into = { s: -1, n: -1, me: '', l: {} };   // the lots a team has bid on, worked out once for each new line of the history
  function mineIn(v, L, me) {
    if (into.s !== AU.seq || into.n !== AU.log.length || into.me !== me) { into = { s: AU.seq, n: AU.log.length, me: me, l: {} }; AU.log.forEach(function (e) { if (e.t === me && e.l && !e.u) into.l[e.l] = 1; }); }
    return L.by === me || !!into.l[L.id] || !!(v.my && v.my.maxes[L.pid]);
  }
  // the "10 seconds left" sound: once each time his clock comes down past ten. A clock that never gets back over ten (each
  // bid leaves 8 seconds, say) isn't said again for every bid
  function going() {
    var v = AU.v, me = AU.me().t, now = AU.now(), ev = [];
    if (!me || !v) return;
    if (!running(v, now)) { if (v.paused) rang = {}; return; }
    v.lots.forEach(function (L) {
      var ms = L.ends - now; if (ms > LAST + 500) { delete rang[L.id]; return; }
      if (ms > LAST || rang[L.id]) return;
      rang[L.id] = 1; if (ms > 1000 && mineIn(v, L, me)) ev.push({ k: 'go', key: v.id + '|' + me + '|g' + L.id + ':' + L.ends, id: v.id, at: L.ends - LAST });
    });
    add(ev);
  }
  // a tab in the background gets its timers a minute late, except ones set as news arrives: the next one is set each time
  // the server says something
  function arm() {
    clearTimeout(armT); armT = null; var v = AU.v, me = AU.me().t, now = AU.now(); if (!me || !any() || !v || v.status !== 'live' || v.paused) return;
    var t = Infinity; v.lots.forEach(function (L) { var x = L.ends - LAST; if (x > now && mineIn(v, L, me)) t = Math.min(t, A.wakeAt(v.settings, x)); });
    if (t - now < 36e5) armT = setTimeout(going, t - now + 30);
  }
  function onScreen(c) {
    if (!c || !c.getClientRects().length) return false;
    if (c.classList.contains('aur-big1')) return true;   // (the big buttons: he is the page)
    var r = c.getBoundingClientRect(), box = c.closest('.adr-scroll'), me = U.qs('.aur-me');
    if (box) { var w = box.getBoundingClientRect(); return r.top >= w.top - 60 && r.bottom <= w.bottom + 40; }   // (the draft room's own list)
    var tabs = U.qs('#aur-tabs'), top = me ? me.getBoundingClientRect().bottom : 60, tb = tabs && tabs.getClientRects().length ? tabs.getBoundingClientRect().top : innerHeight;
    return r.top >= top - 60 && r.bottom <= tb + 40;
  }
  // the marks: put on after every draw of the room (which starts the cards over) and five times a second while one is on
  function mark() {
    var v = AU.v, now = AU.now(), me = AU.me().t, on1 = running(v, now), near = false, off = null, live = {};
    if (on1) v.lots.forEach(function (L) {
      var ms = L.ends - now; if (ms < LAST + 1500) near = true; if (ms > LAST) return;
      var s = stake(v, L, me), n = Math.max(0, ms) / LAST; live[L.id] = { s: s, ms: ms, n: n };
      if (s && ms > 0 && (!off || L.ends < off.L.ends)) off = { L: L, s: s, ms: ms };
      if (s && ms > 1000 && !told[L.id]) { told[L.id] = 1; tell(Math.ceil(ms / 1000) + ' seconds left on ' + h.pn(L.pid) + ': ' + SAY[s][1]); }
    });
    Object.keys(told).forEach(function (id) { if (!live[id]) delete told[id]; });
    U.qsa('.aur-lot[data-l], .aur-bidm[data-l], .bd-lot[data-l]').forEach(function (c) {
      var x = live[c.dataset.l], bd = c.classList.contains('bd-lot'), show = x && (x.s || bd), g = U.qs('.aur-go', c);
      c.classList.toggle('going', !!show); ['lead', 'out'].forEach(function (k) { c.classList.toggle('g-' + k, !!show && x.s === k); });
      if (!show) { if (g) g.remove(); return; }
      U.qsa('.aur-clk[data-ends]', c).forEach(function (el) { h.setTxt(el, h.left(x.ms)); });
      if (bd) return;
      if (!g) { g = document.createElement('div'); g.className = 'aur-go'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = '<i></i><span></span>'; (U.qs('.aur-bmw', c) || U.qs('.aur-lh', c) || c).appendChild(g); }   // over a line that says nothing now: his position and closing time, or in the bid form the note on what a max is
      line(g, x, c.classList.contains('aur-big1'));
    });
    // (one's own layout: he can stand in other pieces as well, and their clocks said a second more than his card's)
    U.qsa('.amy [data-l]:not(.aur-lot, .aur-bidm)').forEach(function (c) { var x = live[c.dataset.l]; if (x) U.qsa('.aur-clk[data-ends]', c).forEach(function (el) { h.setTxt(el, h.left(x.ms)); }); });
    away(off);
    if (near && !fastT) fastT = setInterval(function () { going(); mark(); }, 200); else if (!near && fastT) { clearInterval(fastT); fastT = null; }
  }
  function line(g, x, big) {
    var t = sign(x.s) + (big ? ' <b>' + SAY[x.s][1].charAt(0).toUpperCase() + SAY[x.s][1].slice(1) + '</b>' : ' <b>' + secs(x.ms) + '</b>: ' + SAY[x.s][1]);   // (the big buttons' clock is large enough)
    if (g._t !== t) { g._t = t; g.lastChild.innerHTML = t; }
    g.firstChild.style.transform = 'scaleX(' + (Math.max(0, x.ms) / LAST).toFixed(3) + ')';
  }
  // his card isn't on the screen (another part of the room, another auction page, scrolled away): one line at the foot
  // of the screen, over the page so that nothing moves, and a tap goes to him
  function own() { return U.qs('.amy') && DP.myRoom; }   // (a layout from "Build your room" is on the screen: pages-auctionmine.js)
  function away(x) {
    var box = U.qs('#aur-goaway'); if (!box) return;
    var hide = !x || onScreen(U.qs('.aur-lot[data-l="' + x.L.id + '"]')) || U.qsa('.aur-bidm').some(function (m) { return m.dataset.l === x.L.id; }) || !!U.qs('#aur-bd') || (!!own() && own().sees(x.L.id));
    if (hide) { if (box.firstChild) box.textContent = ''; return; }
    if (!box.firstChild) box.innerHTML = '<button type="button" class="aur-goa"></button>';
    var b = box.firstChild, t = sign(x.s) + ' <span><b>' + esc(h.pn(x.L.pid)) + '</b>: ' + secs(x.ms) + ', ' + SAY[x.s][1] + '</span> <u>Show</u>';
    b.className = 'aur-goa g-' + x.s; b.dataset.l = x.L.id; if (b._t !== t) { b._t = t; b.innerHTML = t; }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.aur-goa'); if (!b) return;
    // (no card for him with the players on the screen: left out by a filter. On another part of the room, on a phone, that's known once they're drawn)
    var id = b.dataset.l, sel = '.aur-lot[data-l="' + id + '"]', c = U.qs(sel), n = 0, go = function () { if (own() && own().go(id)) return; var x = U.qs(sel); if (x && x.getClientRects().length) { x.scrollIntoView({ block: 'center' }); mark(); } else if (++n < 30) { if (!x && n === 6) AU.reveal(); setTimeout(go, 60); } };
    if (own()) { go(); return; }
    if (AU.bigShow && AU.bigShow(id)) { if (location.hash.indexOf('#/auction-room') !== 0) location.hash = '#/auction-room'; return; }
    if (!c && U.qs('.aur[data-sec=bids]')) AU.reveal();
    if (!(c && c.getClientRects().length) && location.hash !== '#/auction-room') location.hash = '#/auction-room';
    go();
  });
  AU.nightMark = mark;
  // for a screen reader: said once, not every second
  function tell(t) { var n = U.qs('#aur-gosay'); if (n) n.textContent = t; }

  // ------------------------------------------------------------------ the screen stays on while the clocks are short
  // (30 minutes or less for a new player: a day-long auction never holds it), through a pause of up to 10 minutes
  var lock = null, locking = false, lockNo = -1e9;
  function short(v) { return v.settings.openSecs <= 1800; }
  AU.shortClocks = short;
  function wantLock() {
    var v = AU.v, now = AU.now();
    return !!navigator.wakeLock && seen() && here() && !!v && v.status === 'live' && short(v) && !(v.paused && now - v.paused.at > 6e5) && !A.asleep(v.settings, now) && U.store.get(AWAKE, true) !== false;
  }
  function awake() {
    var w = wantLock();
    if (w && !lock && !locking && mono() - lockNo > 30000) {
      locking = true;
      navigator.wakeLock.request('screen').then(function (l) {
        locking = false; if (!wantLock()) { l.release(); return; }
        lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; });   // (the browser lets go of it when the page is hidden)
      }, function () { locking = false; lockNo = mono(); });   // not now (a phone saving its battery): asked again in half a minute
    } else if (!w && lock) { var l0 = lock; lock = null; l0.release(); }
  }

  // ------------------------------------------------------------------ "Tap to turn sound on"
  // only while a sound is on, the auction runs and the browser still wants a tap. It floats, so its going away moves nothing
  function pill() {
    var v = AU.v, n = U.qs('#aur-snd'), y = !!Ctx && any() && !playing() && seen() && here() && !!v && v.status === 'live' && !!AU.me().t && mono() - shown > 900;
    if (!y) { if (n) n.remove(); return; }
    if (n) return;
    n = document.createElement('button'); n.type = 'button'; n.id = 'aur-snd'; n.className = 'btn sm'; n.innerHTML = ui.icon('speaker') + ' Tap to turn sound on';
    n.addEventListener('click', function () { ready(); }); document.body.appendChild(n);
  }

  // ------------------------------------------------------------------ in step with the room
  var beatM = mono(), lastUp = false;
  function tick() {
    var m = mono(); if (seen() && m - beatM > 5000) hold = Math.max(hold, m + 1500); beatM = m;   // (a laptop that slept with the page up)
    var up = AU.current(); if (up && !lastUp) hold = Math.max(hold, m + 1500); lastUp = up;   // back in touch: what was missed comes at once
    going(); mark(); awake(); pill(); if (Math.random() < 0.05) forget();
  }
  setInterval(tick, 1000);
  // (news that comes before the page calls itself up to date is what it missed)
  AU.on(function () { if (!AU.current()) hold = Math.max(hold, mono() + 1500); look(); going(); arm(); awake(); });
  AU.pulse = function () { going(); arm(); };
  document.addEventListener('visibilitychange', function () { if (seen()) { shown = beatM = mono(); hold = Math.max(hold, shown + 1500); if (any()) ready(); } awake(); pill(); mark(); });
  window.addEventListener('hashchange', function () { setTimeout(function () { awake(); pill(); mark(); }, 0); });
  if (any()) ready();

  // ------------------------------------------------------------------ the switches, in the Alerts window
  AU.nightHtml = function () {
    var s = on(), all = KINDS.every(function (x) { return s[x.k]; });
    var how = !Ctx ? 'This browser can\'t play sounds.' : ios ? 'Each has its own sound. An iPhone or iPad can\'t buzz from a web page, and on silent you hear nothing.' : touch && navigator.vibrate ? 'Each has its own sound and buzz. Turn the volume down for the buzz alone.' : 'Each has its own sound' + (touch ? '' : ', also with this tab in the background') + '.';
    return '<h3 class="aur-alh">Sounds while the room is open</h3><p class="small muted">' + how + '</p>' +
      (Ctx || navigator.vibrate ? '<ul class="aur-snl">' + KINDS.map(function (x) { return '<li><label class="aur-alk"><input type="checkbox" data-snd="' + x.k + '"' + (s[x.k] ? ' checked' : '') + '> ' + esc(x.t) + '</label><button type="button" class="btn sm ghost" data-sndtry="' + x.k + '" aria-label="Try it: ' + esc(x.t) + '">Try it</button></li>'; }).join('') + '</ul>' +
        '<p class="controls"><button type="button" class="btn sm" data-sndall="' + (all ? 0 : 1) + '">' + (all ? 'Turn all off' : 'Turn all on') + '</button></p>' : '') +
      (navigator.wakeLock ? '<label class="aur-alk"><input type="checkbox" data-awake="1"' + (U.store.get(AWAKE, true) !== false ? ' checked' : '') + '> <span>Keep the screen on while bidding is fast' + (lock ? ' <span class="faint">(on now)</span>' : '') + '</span></label>'
        : touch ? '<p class="small muted">This browser can\'t keep the screen on: give the phone a longer auto-lock for the evening.</p>' : '') +
      '<h3 class="aur-alh">Bidding on this device</h3><label class="aur-alk"><input type="checkbox" data-askbid="1"' + (U.store.get('aur_ask', false) ? ' checked' : '') + '> <span>Always ask before a bid <span class="faint">(a max bid goes in without asking)</span></span></label>';
  };
  AU.nightBind = function (box) {
    var draw = function (f) { box.innerHTML = AU.nightHtml(); var x = f && U.qs(f, box); if (x) x.focus(); }; draw();
    var hear = function (k) { ready().then(function () { play(kind(k)); }); buzz(kind(k)); };
    box.addEventListener('change', function (e) {
      var d = e.target.dataset;
      if (d.snd) { set(d.snd, e.target.checked); if (e.target.checked) hear(d.snd); draw('[data-snd="' + d.snd + '"]'); arm(); AU.redraw(); }
      if (d.askbid) U.store.set('aur_ask', e.target.checked);
      if (d.awake) { U.store.set(AWAKE, e.target.checked); lockNo = -1e9; awake(); }
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.sndtry) hear(b.dataset.sndtry);
      if (b.dataset.sndall) { var y = b.dataset.sndall === '1'; KINDS.forEach(function (x) { set(x.k, y); }); if (y) hear('out'); draw('[data-sndall]'); arm(); AU.redraw(); }
    });
  };
})();
