/* Dynasty Puck HQ (staging) - "One player, big": who stands there, and "Tell me about him".
   The same for the real room in a layout of your own (pages-auctionmine.js) and "Build your room" (rooms-build.js):
     DP.bigOne.who(S, L)   L: everybody up, whoever closes next first -> { m: 'next' | 'new' | 'one', lot, pid, sale, wait: true when nobody has put him up yet }
     DP.bigOne.seg(on)     the three buttons (data-big): who closes next, the newest nomination, one player somebody picks. Kept on the device
     DP.bigOne.press(b, o) one of them was pressed. o.S(): the auction, o.stars(): {pid: 1}, o.done(): draws again
     DP.bigOne.bell(pid)   the bell (data-tellme). It works wherever it stands: the click is listened for here
   The messages are the auction server's own alerts (tools/auction-server/alerts.js, `tell`): to the devices and the address a manager turned on there,
   with the team's quiet hours and never two about one thing. In a practice room, and in the builder, nothing is sent, and the bell says so. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc, ui = DP.ui, A = window.DPA, B = DP.bigOne = {}, KEY = 'aur_one';   // (its own name: 'aur_big' is a phone's Big buttons, and a laptop's choice in it made a narrow window open with those)
  var MODES = [['next', 'Closes next', 'Whoever closes next'], ['new', 'Newest', 'The newest nomination'], ['one', 'One player…', 'One player you pick, also somebody nobody has put up yet']];
  B.get = function () { var x = U.store.get(KEY, null) || U.store.get('aur_big', null) || {}; return { m: x.m === 'new' || x.m === 'one' ? x.m : 'next', p: String(x.p || '') }; };
  B.set = function (m, p) { U.store.set(KEY, { m: m, p: p === undefined ? B.get().p : p }); };
  B.who = function (S, L) {
    var x = B.get(), l, d;
    if (x.m === 'one' && S.pool[x.p]) { l = L.filter(function (y) { return y.pid === x.p; })[0]; if (l) return { m: 'one', lot: l, pid: x.p }; d = A.sale(S, x.p); return { m: 'one', lot: null, pid: x.p, sale: d || null, wait: !d }; }
    // (a player from another auction's pool: as if nobody had been picked)
    if (x.m === 'new') l = L.slice().sort(function (a, b) { return b.at - a.at || (a.id < b.id ? 1 : -1); })[0]; else { x.m = 'next'; l = L[0]; }
    return { m: x.m, lot: l || null, pid: l ? l.pid : '' };
  };
  B.word = function (m) { return { next: 'Closes next', new: 'Newest nomination', one: 'The player you picked' }[m]; };
  B.back = function (m) { return { next: 'who closes next', new: 'the newest nomination', one: 'the player you picked' }[m]; };
  // on: which of them it shows ('' when somebody tapped another player for now)
  B.seg = function (on) { css(); return '<div class="big-seg" role="group" aria-label="Who stands here">' + MODES.map(function (x) { return '<button type="button" data-big="' + x[0] + '" data-k="big' + x[0] + '" aria-pressed="' + (on === x[0]) + '" title="' + x[2] + '">' + x[1] + '</button>'; }).join('') + '</div>'; };
  B.press = function (b, o) {
    var m = b.dataset.big; if (m === 'one') { find(o); return; }
    B.set(m); o.done();
  };

  // ------------------------------------------------------------------ the player somebody picks: by name, from the whole pool. Before a name is typed: the ones on
  // the ★ list and whoever is up
  function find(o) {
    var S = o.S(), st = o.stars ? o.stars() : {}, now = B.get(), up = {}; S.lots.forEach(function (l) { up[l.pid] = l; });
    ui.modal('<h2>Which player?</h2><p class="small muted">He stays there until you pick another one, on this device only.</p><input type="search" id="big-q" autocomplete="off" spellcheck="false" aria-label="Find a player" placeholder="Name"><ul class="big-find" id="big-l"></ul><p class="small muted" id="big-n" role="status"></p>');
    var q = U.qs('#big-q'), ul = U.qs('#big-l'), n = U.qs('#big-n'), all = Object.keys(S.pool), by = function (a, b) { return S.pool[a].n < S.pool[b].n ? -1 : 1; };
    var row = function (p) { var l = up[p], d = l ? null : A.sale(S, p), x = S.pool[p]; return '<li><button type="button" data-bigp="' + esc(p) + '"' + (now.m === 'one' && now.p === p ? ' aria-current="true"' : '') + '><b>' + (st[p] ? '<span title="On your list">★</span> ' : '') + esc(x.n) + '</b> <span class="muted small">' + esc([x.pos, x.nhl].filter(Boolean).join(' · ')) + '</span><span class="small big-st">' + (l ? 'up: ' + A.fmtM(l.bid) : d ? 'sold' : 'not up yet') + '</span></button></li>'; };
    function draw() {
      var t = DP.jumpNorm(q.value).trim(), L = t ? all.filter(function (p) { return DP.jumpNorm(S.pool[p].n).indexOf(t) >= 0; }).sort(by) : all.filter(function (p) { return st[p]; }).sort(by).concat(S.lots.map(function (l) { return l.pid; }).filter(function (p) { return !st[p] && S.pool[p]; }).sort(by));
      ul.innerHTML = L.slice(0, 40).map(row).join(''); n.textContent = L.length > 40 ? L.length - 40 + ' more: type more of the name' : L.length ? '' : t ? 'Nobody by that name is in this auction' : 'Type a name';
    }
    q.addEventListener('input', draw); q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = U.qs('button', ul); if (b && q.value.trim()) { e.preventDefault(); b.click(); } } });
    ul.addEventListener('click', function (e) { var b = e.target.closest('[data-bigp]'); if (!b) return; B.set('one', b.dataset.bigp); ui.closeModal(); o.done(); });
    css(); draw(); q.focus();
  }

  // ------------------------------------------------------------------ "Tell me about him"
  function srv() { var AU = DP.AU; return !!(AU && AU.conn && AU.conn.mode === 'server' && AU.conn.token && AU.me().t); }
  B.on = function (pid) { var a = srv() && DP.AU.al; return (a && a.tell && a.tell[pid]) || null; };
  // o.small: the bell alone (in a list), o.cls: a class of its own
  B.bell = function (pid, n, o) {
    css(); o = o || {}; var on = !o.dry && !!B.on(pid), say = 'Tell me about ' + n;
    return '<button type="button" class="' + (o.small ? 'aur-star big-bell' : 'btn big-bell' + (o.cls ? ' ' + o.cls : '')) + (on ? ' on' : '') + '" data-tellme="' + esc(pid) + '"' + (o.dry ? ' data-telld="1"' : '') + ' data-k="tell' + esc(pid) + '" aria-pressed="' + on + '" aria-label="' + esc(say) + '" title="' + esc(say) + '">' + ui.icon('bell') + (o.small ? '' : '<span class="big-bt">' + (on ? ' Bell on' : ' Tell me') + '</span>') + '</button>';
  };
  B.link = function (pid, n) { return '<button type="button" class="linkbtn" data-tellme="' + esc(pid) + '">' + esc(n) + '</button>'; };   // (his name, in the list of bells under Alerts)
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tellme]'); if (b) { e.preventDefault(); tell(b.dataset.tellme, !!b.dataset.telld); } });
  function name(pid) { var S = DP.AU && DP.AU.pool, p = (S && S[pid]) || (DP.E && DP.E.byId[pid]); return p ? p.n : 'him'; }
  var WHAT = [['up', 'he\'s put up for bids'], ['out', 'somebody outbids you on him'], ['hour', 'about an hour is left on him and you don\'t lead']];
  function tell(pid, dry) {
    var AU = DP.AU, n = name(pid), head = '<h2>' + ui.icon('bell') + ' Tell me about ' + esc(n) + '</h2>';
    if (dry || !srv()) {
      ui.modal(head + '<p>Messages only come in the league\'s real auction, once you\'re signed in there as your team. ' + (dry || (AU && AU.conn && AU.conn.mode === 'practice') ? 'This is practice, so nothing is sent.' : 'You aren\'t signed in on this device.') + '</p><p>There, this bell sends you a message, also with the room closed, when:</p><ul class="big-when">' + WHAT.map(function (x) { return '<li>' + x[1] + '</li>'; }).join('') + '</ul><p class="small muted">As a notification on your phone or computer, or by email: whichever you turn on. Each of the three can be switched off.</p><p><button type="button" class="btn primary" data-bigx="1">OK</button></p>');
      U.qs('[data-bigx]').addEventListener('click', function () { ui.closeModal(); }); return;
    }
    ui.modal(head + '<div id="big-t"><p class="muted">Asking the auction server…</p></div><p id="big-m" class="small" role="status"></p>');
    var box = U.qs('#big-t'), msg = U.qs('#big-m'), was = B.on(pid), say = function (t, cls) { msg.className = 'small ' + (cls || ''); msg.textContent = t; };
    var here = function () { return document.contains(box); };
    function draw() {
      var c = B.on(pid), v = AU.v, S = AU.state(), a = AU.al || { web: {}, mail: {} }, up = S && A.openLot(S, pid), d = S && !up && A.sale(S, pid), slow = v && v.settings.openSecs >= 7200, to = [], q = a.quiet || {};
      if (!here()) return;
      if (a.web.n) to.push(a.web.on ? a.web.n === 1 ? 'this device' : 'this device and ' + (a.web.n - 1) + ' more of your team' : a.web.n + (a.web.n === 1 ? ' device' : ' devices') + ' of your team, not this one'); if (a.mail.ok) to.push('email (' + a.mail.to + ')');
      // (one he is past: up already. It stays chosen, in case he's taken down and put up again)
      var h = c ? '<p>You get a message when:</p>' + WHAT.map(function (x) { var no = x[0] === 'hour' && !slow; return '<label class="aur-alk"><input type="checkbox" data-bigw="' + x[0] + '"' + (c[x[0]] && !no ? ' checked' : '') + (no ? ' disabled' : '') + '> ' + x[1] + (no ? ' <span class="muted small">(not with clocks this short)</span>' : x[0] === 'up' && up ? ' <span class="muted small">(he is up now)</span>' : '') + '</label>'; }).join('') : '<p>' + (d ? 'He is sold: nothing more comes about him.' : 'The bell is off. The alerts you have on for every player still count for him.') + '</p>';
      h += to.length ? '<p class="small muted">They go to ' + esc(to.join(' and ')) + '.' + (q.on ? ' In your quiet hours (' + A.hhmm(q.from) + ' to ' + A.hhmm(q.to) + ') nothing is sent; what still matters comes after them.' : '') + (c ? ' He is on your ★ list too.' : '') + '</p>'
        : a.web.avail || a.mail.avail ? '<p class="warn"><b>Nothing can reach you yet.</b> Turn on notifications for this device, or give an email address, once for the whole auction.</p>' : '<p class="warn">This auction server sends no notifications or emails, so nothing comes while the room is closed.</p>';
      h += '<p class="controls">' + (!to.length && (a.web.avail || a.mail.avail) ? '<button type="button" class="btn primary" data-bigt="set">Turn on alerts</button>' : '') + '<button type="button" class="btn' + (to.length ? ' primary' : '') + '" data-bigt="ok">Done</button>' + (c ? '<button type="button" class="btn ghost" data-bigt="off">Turn the bell off</button>' : d ? '' : '<button type="button" class="btn ghost" data-bigt="on">Turn the bell on</button>') + (to.length ? '<button type="button" class="btn ghost" data-bigt="set">Where they go</button>' : '') + '</p>';
      DP.keepFocus(box, function () { box.innerHTML = h; });
    }
    function send(x) {
      var o = {}; o[pid] = x; return AU.tellSend(o).then(function (j) {
        // (no answer: he may have his bell all the same)
        if (j && !j.http) { var al0 = AU.al; return AU.alertsLoad().then(function (n) { if (!n) AU.al = al0; if (here()) { draw(); say(n ? 'No answer came to that. This is how it stands now' : 'No answer from the auction server, so it isn\'t sure that was saved', n ? '' : 'bad'); } }); }
        if (!here()) return; draw(); if (!(j && j.ok)) say(((j && j.err) || 'Couldn\'t reach the auction server') + ': nothing was changed', 'bad'); else say(x ? 'Saved' : 'Off' + (AU.want()[pid] ? '. He stays on your ★ list' : ''), 'good');
      });
    }
    var ALL = { up: true, out: true, hour: true };
    box.addEventListener('change', function (e) { var k = e.target.dataset.bigw, c = B.on(pid); if (!k || !c) return; var x = { up: !!c.up, out: !!c.out, hour: !!c.hour }; x[k] = e.target.checked; send(x.up || x.out || x.hour ? x : null); });
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-bigt]'), k = b && b.dataset.bigt; if (!k) return; if (k === 'ok') ui.closeModal(); else if (k === 'set') AU.alertsOpen('closed'); else send(k === 'on' ? ALL : null); });
    // the first press turns it on, all three; pressed again it only shows what is chosen
    (AU.al ? Promise.resolve(AU.al) : AU.alertsLoad()).then(function (a) {
      if (!here()) return; if (!a) { box.innerHTML = '<p class="bad">Couldn\'t reach the auction server. Try again in a moment.</p>'; return; }
      was = B.on(pid); if (was || A.sale(AU.state(), pid)) draw(); else send(ALL);
    });
  }

  function css() {
    if (document.getElementById('big-css')) return; var s = document.createElement('style'); s.id = 'big-css'; s.textContent =
      '.big-seg{display:inline-flex;max-width:100%;border:1px solid var(--line);border-radius:var(--r-md);overflow:hidden;font-size:12px}.big-seg button{border:0;border-left:1px solid var(--line);background:none;color:var(--ink2);font:inherit;line-height:1.1;padding:1px 8px;min-height:28px;cursor:pointer}.big-seg button:first-child{border-left:0}.big-seg [aria-pressed=true]{background:var(--accent);color:var(--on-accent);font-weight:700}.big-seg button:focus-visible{outline-offset:-3px}@media (pointer:coarse){.big-seg button{min-height:40px}}' +
      '.big-bell.on{color:var(--accent)}.big-bell.on svg{fill:color-mix(in srgb,var(--accent) 35%,transparent)}.aur-star.big-bell svg{width:1em;height:1em;vertical-align:-.1em}' +
      '#big-q{width:100%}.big-find{list-style:none;margin:8px 0 0;padding:0;max-height:min(50vh,420px);overflow:auto}.big-find button{display:flex;align-items:baseline;gap:6px;width:100%;border:0;border-bottom:1px solid var(--line2);background:none;color:inherit;font:inherit;text-align:left;padding:7px 4px;min-height:36px;cursor:pointer}.big-find button:is(:hover,:focus-visible){background:var(--card2)}.big-find [aria-current]{box-shadow:inset 3px 0 0 var(--accent)}.big-st{margin-left:auto;color:var(--muted);white-space:nowrap}.big-when{margin:4px 0 10px;padding-left:1.3em}';
    document.head.appendChild(s);
  }
})();
