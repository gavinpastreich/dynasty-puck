/* Dynasty Puck HQ - the draft room's bell (pages-draftroom.js): how a team hears that it's on the clock.
     with the room open     a sound, on this device, off until it's switched on (dr_sound)
     with it closed         a notification on this device or an email, sent by the draft's server (tools/auction-server/draft-alerts.js says
                            what and when). Notifications are the browser's own: assets/push-sw.js, under a scope of its own, assets/drpush/,
                            so it never meets the auction's or the offline copy's
   The commissioner has the second for something else, a team that doesn't answer and a trade two teams agreed on: alone in the box of who is signed in without a team, and
   behind a button for who is signed in as both (the server keeps the two apart, one browser can have both).
   DP.draftBell = { ring, box, note, nope, load, sound, reached, n }. Tests: tools/test/draftroom_check.js, check_draft_alerts.js (what is sent) */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPD, SK = 'dr_sound', NO = 'dr_alno', SCOPE = 'assets/drpush/';
  var room = function () { return DP.draftRoom.now(); };

  // ------------------------------------------------------------------ the sound: three rising notes, on this device's own say-so
  var Ctx = window.AudioContext || window.webkitAudioContext, ctx = null, rang = '';
  function on() { return !!U.store.get(SK, false); }
  function awake() { return !!ctx && ctx.state === 'running'; }
  // a browser keeps a page silent until it has been pressed once (again after a reload)
  function wake() {
    if (!Ctx) return Promise.resolve(); if (!ctx) { try { ctx = new Ctx(); } catch (e) { Ctx = null; return Promise.resolve(); } }
    var p = ctx.state === 'running' || ctx.state === 'closed' ? null : ctx.resume(); return (p || Promise.resolve()).then(function () { setTimeout(DP.draftRoom.draw, 500); }, function () { /* not yet */ });   // (later: the line about it goes, and nothing may move under a finger)
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (n) { document.addEventListener(n, function () { if (on() && !awake() && room()) wake(); }, { capture: true, passive: true }); });
  function play() {
    if (awake()) [[660, 0], [880, 0.16], [1175, 0.32]].forEach(function (n, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + 0.03 + n[1], z = a + (i === 2 ? 0.5 : 0.18);
      o.type = 'triangle'; o.frequency.value = n[0]; g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(0.3, a + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, z); o.connect(g); g.connect(ctx.destination); o.start(a); o.stop(z + 0.02);
    });
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([180, 90, 180]); } catch (e) { /* not on this device */ }
    bell.n++;
  }
  // my turn (key: which one). In two tabs of one browser the first to say so makes the noise, the others leave it
  function ring(key) {
    if (!on() || rang === key) return; rang = key;
    setTimeout(function () { if (U.store.get('dr_rang', '') === key) return; if (!awake()) return; U.store.set('dr_rang', key); play(); }, document.hidden ? 60 + Math.random() * 120 : 0);
  }

  // ------------------------------------------------------------------ with the room closed: the server's messages
  var can = function () { return window.isSecureContext && 'serviceWorker' in navigator && typeof window.PushManager !== 'undefined' && typeof window.Notification !== 'undefined'; };
  var b64 = function (a) { return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var bytes = function (x) { var s = atob(String(x).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, function (c) { return c.charCodeAt(0); }); };
  function helper() { return navigator.serviceWorker.getRegistration(SCOPE).then(function (r) { return r && r.scope.indexOf('/' + SCOPE) > 0 ? r : null; }); }
  function sub() { return helper().then(function (r) { return r ? r.pushManager.getSubscription() : null; }); }
  function running() {   // the helper registered and running (subscribing needs that)
    return navigator.serviceWorker.register('assets/push-sw.js', { scope: SCOPE }).then(function (r) {
      if (r.active) return r; var w = r.installing || r.waiting; if (!w) throw new Error('The notification helper didn\'t start');
      return new Promise(function (yes, no) { w.addEventListener('statechange', function () { if (w.state === 'activated') yes(r); else if (w.state === 'redundant') no(new Error('The notification helper didn\'t install')); }); });
    });
  }
  // (some browsers' Notification.permission says "denied" for a site that was never asked)
  function allowed() { if (!window.Notification) return Promise.resolve('denied'); try { return navigator.permissions.query({ name: 'notifications' }).then(function (x) { return x.state === 'prompt' ? 'default' : x.state; }, function () { return Notification.permission; }); } catch (e) { return Promise.resolve(Notification.permission); } }
  function device() { var u = navigator.userAgent || ''; return (/iPhone|iPad/.test(u) ? 'iPhone or iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Computer'); }
  // what my team has set, asked for once a sign-in
  function load() { var r = room(); if (!r || r.mode !== 'server' || !(r.me.t || r.me.c) || r.al !== undefined) return; r.al = null; r.call('GET', '/api/alerts').then(function (j) { if (j.ok && j.web) { r.al = j; DP.draftRoom.draw(); } }); }
  function reached(r) { return !!(r.al && (r.al.web.on || r.al.mail.ok)); }
  // the line in the room: to a team that hears nothing with the page closed, once it can; or to a page whose sound is still asleep
  function note() {
    var r = room(), v = r && r.v, c = r && !r.me.t && r.me.c; if (!v || !(r.me.t || c && (A.tellSecs(v) || A.offerOk(v))) || v.status === 'done') return '';
    if (!c && on() && Ctx && !awake() && v.status === 'live') return '<div class="callout drr-note">' + ui.icon('bell') + '<span>Press anywhere on this page once, so it can play its sound when it\'s your turn.</span></div>';
    if (r.mode !== 'server' || !r.al || reached(r) || !(r.al.web.avail || r.al.mail.avail) || U.store.get(NO, '') === v.id + '.' + v.created) return '';
    return '<div class="callout drr-note">' + ui.icon('bell') + '<span><b>Get told when ' + (!c ? 'it\'s your turn' : A.tellSecs(v) ? 'a team doesn\'t answer' : 'a trade waits for you') + ',</b> even with this page closed.</span><button type="button" class="btn sm primary" data-dr="bell">Set it up</button><button type="button" class="btn sm ghost" data-dr="nobell">Not now</button></div>';
  }
  function nope() { var v = room().v; U.store.set(NO, v.id + '.' + v.created); DP.draftRoom.draw(); }

  // ------------------------------------------------------------------ the box
  function hhmm(m) { return (Math.floor(m / 60) % 12 || 12) + ':' + ('0' + m % 60).slice(-2) + (m < 720 ? ' AM' : ' PM'); }
  function zone(z) { return String(z || '').split('/').pop().replace(/_/g, ' '); }
  // star: the commissioner's own; both: signed in as a team and as the commissioner
  function box(asCm) {
    var r = room(), both = !!(r.mode === 'server' && r.me.t && r.me.c), star = r.mode === 'server' && !!r.me.c && (asCm === true || !r.me.t), secs = A.tellSecs(r.v), deal = A.offerOk(r.v), srv = r.mode === 'server' && (r.me.t || star), here = ''; try { here = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* an old browser */ } here = here || 'America/New_York';
    var st = { v: null, sub: null, perm: 'default', busy: 0, msg: '', cls: '' }, m = ui.modal('<h2>' + ui.icon('bell') + ' ' + (!star ? 'When it\'s your turn' : secs || !deal ? 'When a team doesn\'t answer' : 'When a trade waits for you') + '</h2><div id="dr-bell"></div>'), el = U.qs('#dr-bell', m);
    var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, home = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    var say = function (t, bad) { st.msg = t; st.cls = bad ? 'bad' : 'good'; var x = U.qs('#dr-bmsg', el); if (x) { x.textContent = t; x.className = 'small ' + st.cls; } };
    var btn = function (k, l, c) { return '<button type="button" class="btn sm ' + (c || '') + '" data-b="' + k + '">' + l + '</button>'; }, tick = function (k, on1, l, sub1) { return '<label class="tog drr-tick"><input type="checkbox" data-k="' + k + '"' + (on1 ? ' checked' : '') + '><span>' + l + (sub1 ? '<span class="drr-bio">' + sub1 + '</span>' : '') + '</span></label>'; };
    function web(v) {
      var h = '<h3>A notification on this device</h3>';
      if (!v.web.avail) return h + '<p class="small muted">This draft\'s server doesn\'t send any.</p>';
      if (v.web.on && st.sub) return h + '<p class="good">✓ On</p><div class="controls">' + btn('test', 'Send a test') + btn('off', 'Turn off', 'ghost') + '</div>';
      if (ios && !home) return h + '<p class="small">On an iPhone or iPad this works from the home screen: in Safari tap <b>Share</b>, then <b>Add to Home Screen</b>. Open the site from there, sign in to the draft and come back here.' + (v.mail.avail ? ' Email works without that.' : '') + '</p>';
      if (!can()) return h + '<p class="small muted">This browser can\'t get any' + (window.isSecureContext ? '' : ' here (the page isn\'t on https)') + '.</p>';
      if (st.perm === 'denied') return h + '<p class="small warn">They are blocked for this site in this browser\'s settings. Allow them there, then reload.</p>';
      return h + '<p class="small">Nothing to install. Do it on each phone or computer you want it on.</p><div class="controls">' + btn('on', 'Turn on for this device', 'primary') + '</div>';
    }
    function mail(v) {
      var h = '<h3>By email</h3>';
      if (!v.mail.avail) return h + '<p class="small muted">This draft\'s server doesn\'t send email.</p>';
      if (v.mail.ok) return h + '<p class="good">✓ To ' + esc(v.mail.to) + '</p><div class="controls">' + btn('mtest', 'Send a test') + btn('moff', 'Stop', 'ghost') + '</div>';
      if (v.mail.wait) return h + '<form class="drr-form" data-f="code"><label>The six-digit code sent to ' + esc(v.mail.to) + '<input type="text" id="dr-bcode" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></label><div class="controls"><button class="btn sm primary">Turn on</button>' + btn('moff', 'Another address', 'ghost') + '</div></form>';
      return h + '<form class="drr-form" data-f="mail"><label>Email address<input type="email" id="dr-bmail" autocomplete="email"></label><button class="btn sm">Send me a code</button></form>';
    }
    function quiet(q) {
      var pick = function (k, l) { return '<label>' + l + ' <select data-q="' + k + '">' + Array.from({ length: 48 }, function (_, i) { return i * 30; }).concat(q[k] % 30 ? [q[k]] : []).sort(function (a, b) { return a - b; }).map(function (x) { return '<option value="' + x + '"' + (x === q[k] ? ' selected' : '') + '>' + hhmm(x) + '</option>'; }).join('') + '</select></label>'; };
      return tick('quiet', q.on, 'Nothing at night', q.on ? 'What still matters comes when the night ends' : '') + (q.on ? '<div class="controls">' + pick('from', 'From') + pick('to', 'to') + '<span class="small muted">' + esc(zone(q.tz)) + ' time</span>' + (zone(q.tz) !== zone(here) ? btn('zone', 'Use ' + esc(zone(here)) + ' time', 'ghost') : '') + '</div>' : '');
    }
    function draw() {
      var v = st.v, h = star ? '<p>' + (secs ? 'One message to you, the commissioner, for each team that is still up after ' + A.secsTxt(secs) + '. Pauses don\'t count.' : 'This draft is set never to say so. Choose after how many hours under More, Time per pick and rules.') + (deal ? ' And one when two teams have agreed on a trade that waits for you.' : '') + '</p>' : '<section><h3>With this page open</h3>' + tick('sound', on(), 'A sound', Ctx ? 'On this device only. Pressing it plays it once' : 'This browser can\'t play one') + '</section>', had = U.qsa('#dr-bmail, #dr-bcode', el).map(function (i) { return [i.id, i.value]; });
      if (star && !secs && !deal) { /* nothing to set */ } else if (!srv) h += '<p class="small muted">' + (r.mode === 'practice' ? 'A practice draft runs on this device only: nothing comes once it\'s closed.' : 'Messages with this page closed go to teams: you are signed in without one.') + '</p>';
      else if (!v) h += '<p class="muted">Asking the draft\'s server…</p>'; else if (!v.ok) h += '<p class="bad">' + esc(v.err) + '</p>';
      else {
        h += '<section>' + web(v) + '</section><section>' + mail(v) + '</section>';
        // (it said what the server can't do twice, and not what one can do instead)
        if (!v.web.avail && !v.mail.avail) h += '<p>So nothing reaches you with this page closed. ' + (star ? 'Look in from time to time: a team that is still up stands at the top of the room.' : 'Keep it open when your turn comes near' + (r.v.settings.ahead ? ', or let your queue pick for you: "Pick from my queue when I\'m on the clock", under the queue' : '') + '.') + '</p>';
        if (v.web.avail || v.mail.avail) h += '<section>' + (star && Object.keys(v.names).length < 2 ? '' : '<h3>What to send ' + (star ? 'you' : esc(DP.draftRoom.name(r.me.t))) + '</h3>' + Object.keys(v.names).map(function (k) { return tick('k:' + k, v.kinds[k], esc(v.names[k])); }).join('')) + quiet(v.quiet) + '</section>';
        if (both && !star && (secs || deal)) h += '<section><h3>As the commissioner</h3><p class="small">Hear of ' + [secs ? 'a team that is still up after ' + A.secsTxt(secs) : '', deal ? 'a trade that waits for you' : ''].filter(Boolean).join(', and of ') + '.</p><div class="controls">' + btn('cm', 'Set it up') + '</div></section>';
      }
      h += '<p id="dr-bmsg" role="status" class="small ' + st.cls + '">' + esc(st.msg) + '</p><div class="controls u-mb0">' + btn('close', 'Done') + '</div>';
      DP.keepFocus(el, function () { el.innerHTML = '<div class="drr-bell">' + h + '</div>'; had.forEach(function (x) { var i = U.qs('#' + x[0], el); if (i) i.value = x[1]; }); });
    }
    function keep(j) { st.v = j; if (j.ok && !(star && r.me.t)) r.al = j; }   // (the bell and the line in the room speak of the team's)
    function post(b, done) { st.busy = 1; if (star) b.cm = 1; return r.call('POST', '/api/alerts', b).then(function (j) { st.busy = 0; if (j.ok && j.web) { keep(j); if (el.isConnected) { say(done || j.msg || 'Saved'); draw(); } DP.draftRoom.draw(); } else if (j.http) { if (el.isConnected) draw(); say(j.err || 'That didn\'t work', 1); } else return again(b); return !!j.ok; }); }
    // (no answer: it may be saved all the same. The tick went back, and a team took its messages for on that were off)
    function again(b) {
      st.busy = 1; say('No answer yet. Asking how it stands…', 1);
      return new Promise(function (go) { setTimeout(go, 1500); }).then(function () { return r.call('GET', '/api/alerts' + (star ? '?cm=1' : '')); }).then(function (n) {
        st.busy = 0; if (n.ok && n.web) { keep(n); DP.draftRoom.draw(); } var on2 = !!(b.sub && n.ok && n.web && n.web.on); if (!el.isConnected) return on2; draw();
        if (n.ok) say('No answer came to that. This is how it stands now'); else say(n.http ? n.err : 'No answer from the draft\'s server, so it isn\'t sure that was saved. Open this again when you\'re connected', 1); return on2;
      });
    }
    function turnOn() {
      st.busy = 1; say('Asking the browser…');
      Notification.requestPermission().then(function (p) { st.perm = p; if (p !== 'granted') throw new Error(p === 'denied' ? 'The browser blocked them for this site' : 'The browser didn\'t allow them'); return running(); }).then(function (g) {
        return g.pushManager.getSubscription().then(function (old) {   // one made with another server's key can't be used
          var k = old && old.options && old.options.applicationServerKey; return old && k && b64(new Uint8Array(k)) !== st.v.web.key ? old.unsubscribe().then(function () { return null; }) : old;
        }).then(function (old) { return old || g.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(st.v.web.key) }); });
      }).then(function (s) { st.sub = s; return post({ sub: s.toJSON(), dev: device() }, 'On. Send a test to be sure').then(function (ok) { if (!ok && !st.v.web.also) { st.sub = null; return s.unsubscribe().catch(function () { /* gone */ }); } }); })
        .catch(function (e) { st.busy = 0; draw(); say(e && e.message || 'That didn\'t work', 1); });
    }
    el.addEventListener('click', function (e) {
      var k = e.target.closest('[data-b]'); if (!k || st.busy) return; k = k.dataset.b;
      // (an address or a code typed and "Done": it closed, nothing was set up and nothing said so)
      var f = k === 'close' && U.qs('[data-f]', el), i = f && U.qs('input', f); if (i && i.value.trim()) { U.qs('button:not([type])', f).click(); return; }
      if (k === 'close') ui.closeModal(); else if (k === 'cm') { ui.closeModal(); box(true); } else if (k === 'on') turnOn(); else if (k === 'test') { say('Sending…'); post({ test: 'web' }, 'Sent: it shows up on this device in a few seconds'); } else if (k === 'mtest') { say('Sending…'); post({ test: 'mail' }); } else if (k === 'moff') post({ email: '' }); else if (k === 'zone') post({ quiet: { tz: here } });
      else if (k === 'off' && st.v.web.also) post({ off: 'web' }, 'Off for this');   // (this browser's address goes on for the other one)
      else if (k === 'off') sub().then(function (s) { return s && s.unsubscribe(); }).catch(function () { /* gone already */ }).then(function () { st.sub = null; post({ off: 'web' }, 'Off for this device'); });
    });
    el.addEventListener('change', function (e) {
      var t = e.target, k = t.dataset.k, q = {};
      if (k === 'sound') { U.store.set(SK, t.checked); if (t.checked) wake().then(function () { play(); }); DP.draftRoom.draw(); return; }
      if (k === 'quiet') { q.on = t.checked; if (!st.v.quiet.tz) q.tz = here; post({ quiet: q }); } else if (k) { q[k.slice(2)] = t.checked; post({ kinds: q }); } else if (t.dataset.q) { q[t.dataset.q] = +t.value; post({ quiet: q }).then(function (ok) { if (!ok) { var x = st.msg; draw(); say(x, 1); } }); }
    });
    el.addEventListener('submit', function (e) { e.preventDefault(); if (st.busy) return; if (e.target.dataset.f === 'mail') { say('Sending a code…'); post({ email: U.qs('#dr-bmail', el).value }); } else post({ code: U.qs('#dr-bcode', el).value }); });
    draw(); if (srv) Promise.all([r.call('GET', '/api/alerts' + (star ? '?cm=1' : '')), can() ? sub().catch(function () { return null; }) : null, allowed()]).then(function (a) { keep(a[0]); st.sub = a[1]; st.perm = a[2]; if (el.isConnected) draw(); });
  }
  var bell = DP.draftBell = { ring: ring, box: box, note: note, nope: nope, load: load, sound: on, reached: reached, n: 0 };   // n: how often it rang (for the test)
})();
