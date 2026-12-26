/* Dynasty Puck HQ (staging) - trying the Auction room with people: a test auction is marked as one on every page, the computer
   plays the teams nobody has signed in to, a checklist says what's worth trying, anyone can report a problem from where it
   happened, and the commissioner reads the reports and starts the test over with one tap.
   The room is in pages-auctionroom.js, the server's part in tools/auction-server/server.js ("test auction"). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU;
  if (!A || !AU || !AU.h) return;
  var h = AU.h, KEY = 'aur_tried';

  // ---------------------------------------------------------------- things to try
  // t: what to do, w: what should happen, done(v, me): seen happening on this device (anything can be ticked by hand too)
  // (what the computer did for the team before anybody signed in to it isn't tried yet)
  var bots = function (e) { var b = AU.conn && AU.conn.bot; return !!(b && e.at > b.since && e.at <= b.to); };
  var logged = function (me, f) { return AU.log.some(function (e) { return e.t === me && !e.cm && !bots(e) && f(e); }); };
  var TRY = [
    { k: 'nom', t: 'Put a player up for bids', w: 'He appears for everyone within a second or two.', done: function (v, me) { return logged(me, function (e) { return e.k === 'open'; }); } },
    { k: 'max', t: 'Set a private max on a player', w: 'The room bids for you, one step at a time, up to your max. Nobody else sees it.', done: function (v) { var m = v.my && v.my.maxes; return !!m && v.lots.some(function (l) { return m[l.pid] > l.bid; }); } },
    { k: 'back', t: 'Get outbid, then bid again', w: 'You\'re told you were outbid, and the clock gets more time.', done: function (v, me) {
      var mine = {}, out = {};   // (out: when. Your max that answers in the same moment kept you in the lead)
      return AU.log.some(function (e) { if (!e.l || !/^(open|bid|auto|cm)$/.test(e.k)) return false; if (e.t === me) { if (bots(e)) return false; if (out[e.l] && out[e.l] !== e.at) return true; out[e.l] = 0; mine[e.l] = 1; } else if (mine[e.l]) out[e.l] = out[e.l] || e.at; return false; });
    } },
    { k: 'over', t: 'Try to bid more than you can afford', w: 'The room says no, and why.' },
    { k: 'queue', t: 'Line up two players in your nomination queue', w: 'They go up by themselves when you can nominate.', done: function (v) { return !!(v.my && v.my.nq && (v.my.nq.items || []).length > 1); } },
    { k: 'star', t: 'Put a ★ on a player you want', w: 'He\'s on "★ My list", and you\'re told when he goes up.', done: function () { return Object.keys(AU.want() || {}).length > 0; } },
    { k: 'alert', t: 'Turn on Alerts (the bell) and send yourself a test', w: 'It arrives with the room closed.', srv: 1, done: function () { var a = AU.al; return !!(a && ((a.web && a.web.on) || (a.mail && a.mail.ok))); } },
    { k: 'sound', t: 'Turn on the sounds (the bell), then lead a player into his last 10 seconds', w: 'You hear it, and his card counts down.', done: function () { return !!(AU.soundsOn && AU.soundsOn()); } },
    { k: 'sleep', t: 'Lock your phone for two minutes, then come back', w: 'The room catches up by itself and says what you missed.', srv: 1 },   // (a practice auction waits instead)
    { k: 'net', t: 'Switch from Wi-Fi to mobile data and bid', w: 'The bid counts once.', srv: 1 },
    { k: 'win', t: 'Win a player, then look at your cap', w: 'Teams & cap shows his salary, his years and what you have left.', done: function (v, me) { return v.done.some(function (d) { return d.by === me && !d.ret && !d.void && !AU.byBot(d); }); } },
    { k: 'chat', t: 'Say something in the chat', w: 'Everyone sees it.', done: function (v, me) { return logged(me, function (e) { return e.k === 'chat'; }); } }
  ];
  var CM = [
    { k: 'c-pause', t: 'Pause, then resume', w: 'Every clock stops for everyone and picks up where it was.', done: function () { return AU.log.some(function (e) { return e.k === 'resume'; }); } },
    { k: 'c-clock', t: 'Change the clocks while players are up', w: 'Every device shows the new clocks at once.', done: function () { return AU.log.some(function (e) { return e.k === 'set' && /clock|high bid/.test(e.x || ''); }); } },
    { k: 'c-undo', t: 'Undo a bid', w: 'The price and leader go back to what they were, and the history says so.', done: function () { return AU.log.some(function (e) { return e.k === 'undo'; }); } },
    { k: 'c-last', t: 'At the end, press "Last players"', w: 'Nobody new goes up, and the auction ends by itself once the ones who are up are sold. You can set a time for it too.', done: function () { return AU.log.some(function (e) { return e.k === 'last' && !e.off; }); } },
    { k: 'c-pw', t: 'Give a team a new password', w: 'Its old sign-in ends and the new one works.', srv: 1, done: function () { return AU.log.some(function (e) { return e.k === 'note' && /a new password/.test(e.x || ''); }); } },
    { k: 'c-res', t: 'Open Results and copy the rows for the contract sheet', w: 'Every sale, with salary and years.' }
  ];
  // of: the test the ticks are from (its id and when it began). The same test started over: the list starts again too
  var tried = function () {
    var d = U.store.get(KEY, {}) || {}, v = AU.v, of = v && v.created ? v.id + '|' + v.created : '';
    if (of && d.of !== of) { d = String(d.of || '').split('|')[0] === v.id ? {} : d; d.of = of; U.store.set(KEY, d); }
    return d;
  };
  function mark(k, on) { var d = tried(); if (!!d[k] === on) return; if (on) d[k] = 1; else d[k] = 0; U.store.set(KEY, d); }
  function lists(v) {
    var srv = AU.conn && AU.conn.mode === 'server', me = AU.me(), ok = function (x) { return srv || !x.srv; };
    return { me: me.t ? TRY.filter(ok) : [], cm: me.c && srv ? CM.filter(ok) : [] };
  }
  // nothing tried yet, on a phone: the card starts above the players (below them nobody found it on the test evening)
  AU.tryFirst = function (v) { var L = lists(v), d = tried(); return U.vw() <= 860 && !L.me.concat(L.cm).some(function (x) { return d[x.k]; }); };
  // the card on the room's page, in a test or a practice auction
  AU.tryHtml = function (v) {
    var srv = AU.conn && AU.conn.mode === 'server'; if (AU.watching() || (srv && !v.settings.test)) return '';
    var L = lists(v), me = AU.me().t, d = tried(), all = L.me.concat(L.cm);
    if (!all.length) return '';
    // (a box unticked by hand stays unticked: 0, not missing)
    if (v.status !== 'setup') all.forEach(function (x) { if (d[x.k] === undefined && x.done && x.done(v, me)) { mark(x.k, true); d[x.k] = 1; } });
    var n = all.filter(function (x) { return d[x.k]; }).length, left = n < all.length;
    var row = function (x) { return '<li><label><input type="checkbox" data-try="' + x.k + '"' + (d[x.k] ? ' checked' : '') + '> <span' + (d[x.k] ? ' class="muted"' : '') + '><b>' + esc(x.t) + '.</b> <span class="small muted">' + esc(x.w) + '</span></span></label></li>'; };
    // (one line above the players, also on a tablet turned on its side since; open where it stands beside them)
    return '<details class="card aur-try"' + (U.store.get('aur_tryopen', left && U.vw() > 860 && !U.qs('.aur-main #aur-try, .adr-notes #aur-try')) ? ' open' : '') + '><summary>' + ui.icon('flask') + ' <b>Things to try</b> <span class="muted small">' + (left ? n + ' of ' + all.length + ' done' : 'all done, thank you') + '</span></summary>' + (srv ? '' : '<p class="aur-first"><a class="btn sm" href="#/auction-room?show=1">' + ui.icon('pointer') + 'Show me around</a> <span class="small muted">goes through the room with you, and the clocks wait.</span></p>') + '<ul>' + L.me.map(row).join('') + '</ul>' +
      (L.cm.length ? '<p class="small muted">For the commissioner:</p><ul>' + L.cm.map(row).join('') + '</ul>' : '') +
      '<p class="small muted">Most tick themselves when it happens.' + (srv ? ' Anything odd or annoying: <button type="button" class="btn sm" data-report="1">Report a problem</button>' : '') + '</p></details>';
  };
  // refused for money: the "try to overbid" item (the room refuses some bids before sending them, and says so under the box)
  var act0 = AU.act;
  AU.act = function (a) { return act0(a).then(function (r) { if (r && !r.ok && /^(bid|max|nominate)$/.test(a.type) && /most (you|this team) can bid|afford|cap space|budget/i.test(r.err || '')) mark('over', true); return r; }); };
  document.addEventListener('input', function (e) { var f = e.target.closest && e.target.closest('#aur-bmf'); if (f) setTimeout(function () { var b = U.qs('.aur-hint .bad, .aur-hint .warn', f); if (b && /most you can/i.test(b.textContent)) mark('over', true); }, 50); });
  var hid = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { hid = Date.now(); return; }
    if (hid && Date.now() - hid > 90000 && AU.conn && AU.conn.mode === 'server' && /^#\/auction-/.test(location.hash)) mark('sleep', true);
    hid = 0;
  });
  document.addEventListener('change', function (e) { var k = e.target.dataset && e.target.dataset.try; if (k) { mark(k, e.target.checked); AU.redraw(); } });   // (the count too, not at the next bid)
  // (only what somebody chose: a card drawn open sends the same event as one that was opened)
  document.addEventListener('click', function (e) { var s = e.target.closest && e.target.closest('.aur-try > summary'); if (s) U.store.set('aur_tryopen', !s.parentNode.open); }, true);

  // ---------------------------------------------------------------- the bar on every page
  function listNames(ts) { return ts.map(h.tname).join(', '); }
  AU.testBar = function (v) {
    if (!v.settings.test) return '';
    var b = v.bots || [], n = v.teams.length - b.length;
    return ' <span class="aur-test">' + ui.icon('flask') + ' Nothing counts.' +
      (v.settings.bots ? '<span class="aur-wide"> ' + (n ? n + ' of ' + v.teams.length + ' teams signed in' : 'Nobody has signed in as a team yet') + (b.length ? '; <span title="' + esc(listNames(b)) + '">the computer plays ' + (!n ? 'all ' + b.length : b.length === 1 ? 'the other one' : 'the other ' + b.length) + '</span>' : '') + '.</span>' : '') + '</span>';
  };

  // ---------------------------------------------------------------- report a problem
  function reportModal(who) {   // who: the player it's about, when it was opened from his bids. His name is there already
    ui.modal('<h2>Report a problem</h2><p class="small muted">It goes to the commissioner, with the page you\'re on and the time. Say what you did, what you expected and what happened.</p>' +
      '<form id="aur-bugf" class="aur-form"><label>What went wrong? <textarea id="aur-bugt" rows="5" maxlength="2000" required></textarea></label><p class="controls"><button class="btn primary">Send</button><button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form><div id="aur-rmine"></div>');
    // what this team reported before, and whether the commissioner has ticked it off
    var mine = U.qs('#aur-rmine');
    AU.api('GET', '/api/my-reports').then(function (j) {
      if (!j.ok || !j.reports.length || !document.body.contains(mine)) return;
      mine.innerHTML = '<h3 class="aur-h3">What you reported</h3><ul class="aur-adm aur-reps">' + j.reports.map(function (r) { return '<li><div class="small">' + (r.done ? '<b class="good">' + ui.icon('check') + ' Seen by the commissioner</b>' : '<b>Sent</b>') + ' <span class="faint">' + esc(h.when(r.at)) + '</span><div class="aur-rept">' + esc(r.text.length > 160 ? r.text.slice(0, 150) + '…' : r.text) + '</div></div></li>'; }).join('') + '</ul>';
    });
    var f = U.qs('#aur-bugf'), page = location.hash.slice(0, 80), was = { live: AU.live, err: AU.err };
    var ta = U.qs('#aur-bugt'), pre = who ? who + ': ' : ''; ta.value = pre; ta.focus(); ta.setSelectionRange(pre.length, pre.length);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var b = U.qs('button', f), t = ta.value.trim(); if (!t) return;
      if (t === pre.trim()) { U.toast('Say what went wrong with ' + who); ta.focus(); return; }
      b.disabled = true;
      AU.api('POST', '/api/report', { text: t, page: page, live: was.live, err: (was.err || '') + (AU.missed ? ' [parts missing: ' + AU.missed + ']' : ''), size: window.innerWidth + 'x' + window.innerHeight }).then(function (j) {
        b.disabled = false; if (!j.ok) { U.toast(j.err || 'It didn\'t send: try again', 6000); return; }
        h.shut(f); U.toast('Sent to the commissioner. Thank you');
      });
    });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-report]'); if (b) { e.preventDefault(); reportModal(b.dataset.rp); } });

  // ---------------------------------------------------------------- the commissioner's two cards
  AU.testCard = function (v) {
    if (!v.settings.test || AU.conn.mode !== 'server') return '';
    var b = v.bots || [];
    return '<div class="card"><h2>This test</h2><p class="small">' + (v.settings.bots ? (b.length ? 'The computer plays <b>' + esc(listNames(b)) + '</b> until someone signs in.' : 'Every team is signed in: the computer plays none.') : 'Only people play: a team nobody signs in to does nothing.') + '</p>' +
      '<div class="controls"><button type="button" class="btn sm" data-test="bots">' + (v.settings.bots ? 'Stop the computer\'s teams' : 'Let the computer play the empty teams') + '</button><button type="button" class="btn sm" data-test="reset">↺ Start the test over</button></div>' +
      '<p class="small muted">Starting over puts every player and every budget back' + (v.calls ? ', takes back the contract calls' : '') + ' and empties "Things to try" and the problems you ticked off. The settings, the passwords and everyone\'s sign-in stay. The real auction isn\'t this one started over: it\'s set up new, with new passwords.</p></div>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-test]'); if (!b || !AU.v) return;
    if (b.dataset.test === 'bots') h.act({ type: 'cm.settings', patch: { bots: !AU.v.settings.bots } }, AU.v.settings.bots ? 'The computer\'s teams have stopped' : 'The computer plays the empty teams', b);
    else if (b.dataset.test === 'reset') DP.ui.ask('Start the test over? Every ' + (AU.v.calls ? 'contract call, ' : '') + 'bid and sale so far is put aside (a backup is kept).', 'Start over', { careful: true }).then(function (y) {
      if (!y) return;
      b.disabled = true;
      AU.api('POST', '/api/test-reset', {}).then(function (j) { b.disabled = false; U.toast(j.ok ? 'Started over. Press Start when everyone is ready' : j.http ? j.err || 'That didn\'t work' : 'No answer from the auction server, so it may have started over already. This page shows it if it has', 6000); if (j.ok) { AU.start(); window.scrollTo(0, 0); } });   // (Start is at the top)
    });
  });
  var REP = { n: -1, l: [], url: '' };
  var PG = { recap: 'Results, How it went', room: 'Auction room', plan: 'My plan', calls: 'Contract calls', market: 'Market', board: 'Board', log: 'Results, Every bid', results: 'Results', teams: 'Teams & cap', rules: 'Rules', admin: 'Commissioner', setup: 'Practice & sign in' };
  function pageName(x) { var m = /^#?\/?(auction-)?([\w-]*)/.exec(x || ''); return (m && m[1] && PG[m[2]]) || (m && m[2]) || ''; }
  function phone(ua) { return /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'computer'; }
  AU.reportsCard = function (v, redraw) {
    if (AU.conn.mode !== 'server') return '';
    REP.draw = redraw;
    var n = v.reports || 0, all = v.rep ? v.rep[0] : n, key = AU.conn.url + '|' + n + '|' + (v.rep || '');
    if (REP.key !== key) { REP.key = key; if (all) AU.api('GET', '/api/reports').then(function (j) { if (j.ok) { REP.l = j.reports; redraw(); } }); else REP.l = []; }
    // ticked off ("Done"): out of the count and into a folded list, never thrown away
    var item = function (r) { return '<li><div><b>' + esc(r.t ? h.tname(r.t) : 'Commissioner') + '</b> <span class="faint small">' + esc(h.when(r.at)) + ' · ' + esc(pageName(r.page)) + ' · ' + esc(phone(r.ua || '')) + (r.live && r.live !== 'live' ? ' · connection: ' + esc(r.live) : '') + '</span><div class="aur-rept">' + esc(r.text) + '</div></div>' + (v.rep ? '<div class="controls"><button type="button" class="btn sm' + (r.done ? ' ghost' : '') + '" data-repdone="' + esc(r.at) + '" data-to="' + (r.done ? '' : 1) + '">' + (r.done ? 'Back on the list' : ui.icon('check') + ' Done') + '</button></div>' : '') + '</li>'; };
    var todo = REP.l.filter(function (r) { return !r.done; }), done = REP.l.filter(function (r) { return r.done; });
    return '<div class="card"><h2>Problems reported' + (n ? ' <span class="faint">(' + n + ')</span>' : '') + '</h2>' + (!all ? '<p class="small muted">None yet. Managers send them with <b>Report</b>, at the top of every auction page.</p>'
      : (n ? '<ul class="aur-adm aur-reps">' + todo.slice(0, 30).map(item).join('') + '</ul>' : '<p class="small muted">Nothing left to look at.</p>') +
        (done.length ? '<details class="aur-repd"><summary>Done (' + done.length + ')</summary><ul class="aur-adm aur-reps">' + done.slice(0, 50).map(item).join('') + '</ul></details>' : '') +
        '<div class="controls"><button type="button" class="btn sm" data-reps="copy">Copy all</button></div>') + refused(redraw) + '</div>';
  };
  // "I bid in time": the bids and nominations the server got and turned down, with its own clock to the second and what it
  // answered. Nothing here means the bid never reached the server
  var REF = { l: null, err: '' }, refDraw = null;
  function refused(redraw) {
    refDraw = redraw;
    var t = h.clockS;
    // turned down because his clock had run out: when that was, next to when the bid got here
    var shut = function (r) {
      if (!/^(The bidding on him has closed|Time is up on this player)$/.test(r.err || '')) return '';
      var s = AU.log.filter(function (e) { return e.k === 'sold' && !e.cm && e.p === r.pid && e.at <= r.at + 1500; }).pop(); if (!s) return '';
      var n = Math.round((r.at - s.at) / 1000);
      return '<br><b>His clock ran out at ' + esc(t(s.at)) + '</b>' + (n < 1 ? ', less than a second before' : n < 120 ? ', ' + n + ' second' + (n === 1 ? '' : 's') + ' before' : '');
    };
    return '<h3 class="aur-h3">"I bid in time"</h3><p class="small muted">Look up the bids and nominations the server got but turned down: when, to the second, and why, the commissioner\'s for a team too. One that isn\'t here or under Results, Every bid never reached it. (Turned-down maxes aren\'t listed: a max is private.)</p>' +
      (REF.err ? '<p class="small bad">' + esc(REF.err) + '</p>' : !REF.l ? '' : !REF.l.length ? '<p class="small">None so far.</p>' : '<div class="tbl-wrap aur-refw" tabindex="0" role="region" aria-label="Refused bids"><table class="t" id="aur-ref"><thead><tr><th>Time (' + esc(h.zone()) + ')</th><th>Team</th><th>Player</th><th class="num">Bid</th><th>What it was told</th></tr></thead><tbody>' + REF.l.map(function (r) {
        return '<tr><td class="nw" title="' + esc(h.when(r.at)) + '">' + esc(t(r.at)) + '</td><td>' + h.chip(r.t) + '</td><td>' + esc(r.pid && AU.pool[r.pid] ? h.pn(r.pid) : '–') + (r.type === 'nominate' ? ' <span class="faint small">(nomination)</span>' : '') + (r.cm ? ' <span class="faint small">(by the commissioner)</span>' : '') + '</td><td class="num">' + (r.amt ? A.fmtM(r.amt) : '–') + '</td><td class="small">' + esc(r.err) + shut(r) + '</td></tr>';
      }).join('') + '</tbody></table></div>') +
      '<div class="controls" style="margin-top:8px"><button type="button" class="btn sm" data-refused="1">' + (REF.l ? 'Look again' : 'Show refused bids') + '</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-refused]'); if (!b) return; b.disabled = true;
    AU.api('GET', '/api/refused').then(function (j) { REF.err = j.ok ? '' : j.err || 'That didn\'t work'; if (j.ok) REF.l = j.refused; b.disabled = false; if (refDraw) refDraw(); });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-repdone]'); if (!b) return; b.disabled = true;
    var at = +b.dataset.repdone, to = !!b.dataset.to, was = String(AU.v && AU.v.rep);
    AU.api('POST', '/api/report-done', { at: at, done: to }).then(function (j) {
      b.disabled = false; if (!j.ok) { U.toast(j.err || 'That didn\'t work: try again', 6000); return; }
      // the live line brings it by itself; where a free address holds that back for seconds, the list doesn't wait for it
      var r = REP.l.filter(function (x) { return x.at === at; })[0]; if (!r || !AU.v || String(AU.v.rep) !== was) return;
      r.done = to ? 1 : 0; AU.v.reports = Math.max(0, (AU.v.reports || 0) + (to ? -1 : 1)); if (REP.draw) REP.draw();
    });
  });
  document.addEventListener('click', function (e) {
    if (!(e.target.closest && e.target.closest('[data-reps]'))) return;
    U.copy(REP.l.map(function (r) { return new Date(r.at).toISOString() + ' | ' + (r.t ? h.tname(r.t) : 'Commissioner') + ' | ' + r.page + ' | ' + r.live + (r.err ? ' (' + r.err + ')' : '') + ' | ' + r.size + ' | ' + r.ua + (r.done ? ' | done' : '') + '\n' + r.text; }).join('\n\n'), 'Copied ' + REP.l.length + ' report' + (REP.l.length === 1 ? '' : 's'));
  });
})();
