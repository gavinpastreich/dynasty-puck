/* Dynasty Puck HQ (staging) - the Auction room's planning pages: the contract calls each team makes before it opens
   (keep or let go), the commissioner's checks before the start and HQ's changes brought in again, and the live market.
   The room itself, the connection and the drawing helpers (AU.h) are in pages-auctionroom.js; the rules in auction-core.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU;
  if (!A || !AU || !AU.h) return;
  var h = AU.h, fm = A.fmtM;
  var KINDS = { rfa: 'RFA deal up', elc: 'Entry-level deal up', grad: 'Graduated prospect' };
  // A prospect past the games line has graduated. Before the season is over the calls also have those on their way to it (hqSetup in pages-auctionroom.js):
  // for them the page says how far they are, not that they have graduated (22 of 65 calls on December 25, 2026)
  function onWay(c) { var p = c.kind === 'grad' && DP.E && DP.E.byId[c.id]; return p && p.ct === 'MNR' && p.gradThr > (p.cgp || 0) ? { g: p.cgp || 0, of: p.gradThr } : null; }
  function kindTxt(c) { var w = onWay(c); return w ? 'Prospect, ' + w.g + ' of ' + w.of + ' NHL games so far' : KINDS[c.kind]; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function call(pid) { return ((AU.v && AU.v.calls) || []).filter(function (c) { return c.id === pid; })[0]; }
  // whether a team can still make its own calls: '' or why not
  function shut(v) {
    if (v.status !== 'setup') return 'Closed when the auction opened';
    if (v.settings.callsWho === 'cm') return 'The commissioner enters them';
    if (v.settings.callsBy && AU.now() >= v.settings.callsBy) return 'Closed ' + h.clockZ(v.settings.callsBy);
    return '';
  }
  // ------------------------------------------------------------------ the Offseason Planner and this auction
  // the auction next summer's planner is about, when this device is signed in to it as team t: not a practice room or a test
  function real(t) { var v = AU.v; return v && AU.conn && AU.conn.mode === 'server' && !v.settings.test && v.settings.firstSeason === DP.E.YEARS[1] && AU.me().t === t ? v : null; }
  // the calls it has already made there: {player: years, 0 = let go}
  DP.roomCalls = function (t) { var v = real(t), o = {}; ((v && v.calls) || []).forEach(function (c) { if (c.t === t && c.pick != null && c.pick >= 0) o[c.id] = c.pick; }); return o; };
  // where it stands for that team: { status, left: calls to make, open: whether it can still make them, by, at: when it opens }
  DP.roomNow = function (t) {
    var v = real(t); if (!v) return null;
    return { status: v.status, left: (v.calls || []).filter(function (c) { return c.t === t && c.pick == null; }).length, open: !shut(v), by: A.callsEnd(v.settings) ? h.when(v.settings.callsBy) : '', at: v.settings.startAt ? h.when(v.settings.startAt) : '' };
  };
  // the calls picked in the Offseason Planner on this device that aren't made here yet: [{c, y}]. A suggestion only: nothing
  // is sent until the manager taps
  function ideas(v, me) {
    if (!DP.planOf || v.settings.firstSeason !== DP.E.YEARS[1] || !DP.E.rosters[me]) return [];
    var P = DP.planOf(me);
    return v.calls.filter(function (c) { return c.t === me && c.pick == null && P[c.id]; }).map(function (c) { var e = P[c.id]; return { c: c, y: e.elc !== undefined ? e.elc : e.dec ? e.dec[1] : undefined }; })
      .filter(function (x) { return x.y === 0 || (x.y > 0 && A.callPrice(x.c, x.y) !== undefined); });
  }

  function meta(c) { return [c.pos, c.nhl, c.age ? 'age ' + c.age : ''].filter(Boolean).map(esc).join(' · '); }
  function what(c, y) { return y === 0 ? 'Let go' : y === -1 ? 'Didn\'t graduate' : y + ' yr' + (y === 1 ? '' : 's') + ' ' + fm(A.callPrice(c, y)); }
  function badgeOf(c) {
    if (c.pick == null) return '<span class="badge warn">to make</span>';
    var t = c.pick > 0 ? 'Kept ' + h.years(c.pick) + ', ' + fm(c.a) : c.pick < 0 ? 'Stays at $0' : 'Let go';
    return '<span class="badge ' + (c.pick === 0 ? '' : 'good') + '">' + t + '</span>' + (c.by === 'd' ? ' <span class="faint small" title="Nobody made this call by the start">not called</span>' : c.by === 'c' && AU.conn.mode !== 'practice' ? ' <span class="faint small">by the commissioner</span>' : '');
  }
  // the default call: what stands if nobody makes it (setup: AU.hqSetup). defTxt: by this auction's rule
  function projTxt(c) { return c.proj ? 'keep, ' + what(c, c.proj) : 'let go'; }
  function defY(v, c) { return v.settings.callsDef === 'pool' ? 0 : c.proj; }   // ("the default for the rest" kept players the league's rule lets go)
  function defTxt(v, c) { return v.settings.callsDef === 'pool' ? 'let go' : projTxt(c); }

  // ================================================================== Contract calls
  DP.pages['auction-calls'] = {
    title: 'Contract calls',
    render: function (el, hsh) {
      h.ensureStarted();
      var f = { team: hsh.q.team || '', show: hsh.q.show || 'all', n: 15 };
      el.innerHTML = h.pageHead('✍️ Contract calls', 'Before the auction opens, every player whose entry-level or RFA deal is up, and every graduated prospect, is kept for a number of years or let go. Cap space, open spots and the player pool follow each call.') +
        '<div id="aur-cxm"></div><div id="aur-cxs"></div><div id="aur-cxc"></div><div id="aur-cxl"></div>';
      function draw() {
        h.paint(U.qs('#aur-bar', el), h.barHtml());
        var v = AU.v, S = AU.state(), me = AU.me().t, box = { s: U.qs('#aur-cxs', el), m: U.qs('#aur-cxm', el), c: U.qs('#aur-cxc', el), l: U.qs('#aur-cxl', el) };
        if (!v || !S) {   // signed out: the calls can be picked before there is an auction to sign in to
          Object.keys(box).forEach(function (k) { h.paint(box[k], ''); });
          if (DP.planOf) h.paint(box.s, '<p class="small">Not signed in yet? Try your calls on HQ\'s Offseason Planner: it shows the cap space each choice leaves, and they are filled in here once you sign in on this device.</p>');
          return;
        }
        var all = v.calls || [], left = all.filter(function (c) { return c.pick == null; }), nobody = all.filter(function (c) { return c.by === 'd'; }), no = shut(v);
        if (!all.length) {
          h.paint(box.s, '<div class="card"><p style="margin:0"><b>Nothing to do here in this auction.</b> <span class="muted">Contract calls are for the summer: before the real auction opens, each team keeps or lets go its players whose deal is up. ' + (v.settings.test ? 'This test skips them' : 'This one was set up without them') + ' and counts each at the default call, as on <a href="#/auction-teams">Teams & cap</a>.</span></p></div>');
          [box.m, box.c, box.l].forEach(function (b) { h.paint(b, ''); }); return;
        }
        h.paint(box.s, '<div class="card"><p style="margin:0"><b>' + (all.length - left.length - nobody.length) + ' of ' + all.length + (me ? ' made around the league.' : ' made.') + '</b> ' + (nobody.length ? '<b class="warn">' + plural(nobody.length, 'call') + ' nobody made:</b> ' + (v.settings.callsDef === 'pool' ? 'the player was let go' : 'the default call was used') + ' (tagged "not called" below). ' : '') +
          (v.status !== 'setup' ? 'Calls closed when the auction opened.' : v.settings.callsWho === 'cm' ? 'The commissioner enters them.' : no ? esc(no) + '.' : 'Teams can make and change them until ' + (A.callsEnd(v.settings) ? '<b>' + esc(h.when(v.settings.callsBy)) + '</b>' : 'the auction opens') + '.' + h.calBtn(A.callsEnd(v.settings))) +
          (v.status === 'setup' && left.length ? ' One nobody makes ' + (v.settings.callsDef === 'pool' ? 'lets him go' : 'goes by the default, which each line below names') + '.' : '') + (v.asof ? ' <span class="faint">Rosters as of ' + esc(day(v.asof)) + '.</span>' : '') + '</p></div>');
        h.paint(box.m, me ? mineHtml(S, v, me, no) : '');
        h.paint(box.c, AU.isCm() ? cmHtml(v, left) : '');
        if (!U.qs('#aur-cxf', box.l)) box.l.innerHTML = '<div class="card"><h2>Around the league</h2><div id="aur-cxt"></div><div class="controls" id="aur-cxf"><label>Team <select id="aur-cft"><option value="">Every team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === f.team ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label><label>Show <select id="aur-cfs">' + [['all', 'Every call'], ['todo', 'Still to make'], ['kept', 'Kept'], ['gone', 'Let go'], ['none', 'Nobody made it']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === f.show ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div><div id="aur-cxr"></div></div>';
        h.paint(U.qs('#aur-cxt', el), teamsHtml(S, v, f.team)); h.paint(U.qs('#aur-cxr', el), listHtml(v, f));
      }
      draw(); h.live(el, draw);
      el.addEventListener('change', function (e) {
        f.n = 15; if (e.target.id === 'aur-cft') { f.team = e.target.value; draw(); }
        if (e.target.id === 'aur-cfs') { f.show = e.target.value; draw(); }
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        var d = b.dataset, v = AU.v;
        if (d.call) {
          var c = call(d.call), y = d.y === '' ? null : +d.y; if (!c) return;
          if (c.pick === y) return;
          h.act({ type: 'call', pid: c.id, y: y }, y === null ? 'Call on ' + c.n + ' taken back' : y ? c.n + ' kept: ' + what(c, y) : c.n + ' is let go, into the auction pool', b).then(function (r) { var x = h.T(c.t); if (r.ok && x && c.t === AU.me().t && AU.v.status === 'setup') U.say('You go in with ' + fm(x.money) + (A.capsOn(AU.state()) ? ' of cap space' : '') + ' and ' + plural(x.spotsLeft, 'open spot')); }); return;
        }
        if (d.cteam != null) { f.team = f.team === d.cteam ? '' : d.cteam; U.qs('#aur-cft', el).value = f.team; draw(); return; }
        if (d.cx === 'more') { f.n = 999; draw(); return; }
        if (d.centry) { entryModal(d.centry); return; }
        if (d.cx === 'rest') restOf(v, AU.me().t, b);
        else if (d.cx === 'ideas') { var I = ideas(v, AU.me().t); if (I.length) ui.ask('Make ' + (I.length === 1 ? 'this call' : 'these ' + I.length + ' calls') + ' from your Offseason Planner?\n\n' + I.map(function (x) { return x.c.n + ': ' + what(x.c, x.y); }).join('\n') + '\n\nYou can still change each one until the calls close.', I.length === 1 ? 'Make it' : 'Make them').then(function (y) { if (y) makeAll(I, b); }); }
        else if (d.cx === 'restall') { var L = v.calls.filter(function (c) { return c.pick == null; }); ui.ask('Enter the default call for the ' + L.length + ' not made yet' + (v.settings.callsDef === 'pool' ? ': all of them let go' : '') + '? Each can still be changed until the auction opens.', 'Enter them').then(function (y) { if (y) send({ type: 'cm.calls', picks: L.map(function (c) { return { pid: c.id, y: defY(v, c) }; }) }, plural(L.length, 'call') + ' entered', b); }); }
        else if (d.cx === 'copy') { var rows = A.callSheet(AU.state()); U.copy(A.toTsv(rows), (rows.length - 1) + ' calls copied: paste them into cell A1 of an empty sheet tab'); }
        else if (d.cx === 'csv') U.download('contract-calls.csv', A.toCsv(A.callSheet(AU.state())), 'text/csv');
        else if (d.cx === 'paste') pasteModal();
        else if (d.cx === 'deadline') deadlineModal();
        else if (d.cx === 'close') { ui.ask('Close the teams\' contract calls now? You can still enter and change them, or open them again.', 'Close them').then(function (y) { if (y) h.act({ type: 'cm.settings', patch: { callsBy: Math.floor(AU.now()) } }, 'Closed: only you can change calls now', b); }); }
        else if (d.cx === 'open') h.act({ type: 'cm.settings', patch: { callsBy: 0, callsWho: 'teams' } }, 'Open to every team until the auction starts', b);
        else if (d.cx === 'start') AU.startNow(b, function () { location.hash = '#/auction-room'; });   // (where the players are)
      });
    }
  };
  function day(iso) { var d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); }
  // the default call for each one the team hasn't made, one after another
  function restOf(v, me, b) {
    var L = v.calls.filter(function (c) { return c.t === me && c.pick == null; });
    if (L.length) ui.ask('Use the default call for these?\n\n' + L.map(function (c) { return c.n + ': ' + defTxt(v, c); }).join('\n') + '\n\nYou can still change each one.', 'Use them').then(function (y) { if (y) makeAll(L.map(function (c) { return { c: c, y: defY(v, c) }; }), b); });
  }
  // one after another ([{c, y}])
  function makeAll(L, b) {
    b.disabled = true;
    L.reduce(function (p, x) { return p.then(function (ok) { return ok ? AU.act({ type: 'call', pid: x.c.id, y: x.y }).then(function (r) { if (!r.ok) U.toast(r.err, 6000); return r.ok; }) : false; }); }, Promise.resolve(true)).then(function (ok) { b.disabled = false; if (ok) U.toast(plural(L.length, 'call') + ' made'); });
  }
  function mineHtml(S, v, me, no) {
    var L = v.calls.filter(function (c) { return c.t === me; }), x = h.T(me), todo = L.filter(function (c) { return c.pick == null; });
    var o = '<div class="card"><h2>Your calls</h2>';
    if (!L.length) return o + '<p class="muted" style="margin:0">No player of yours has a deal up or has graduated.</p></div>';
    var nx = A.capsOn(S) ? A.seasonRoom(S, me, 1) : null, cap = A.capFor(S, me, '');
    var dflt = L.filter(function (c) { return c.by === 'd'; }), late = todo.length && no;
    o += '<p>' + (dflt.length ? '<b class="warn">You didn\'t make ' + (dflt.length === L.length ? (L.length === 1 ? 'it' : 'any of them') : dflt.length + ' of ' + L.length) + ':</b> ' + (v.settings.callsDef === 'pool' ? 'each of those players was let go' : 'the default was used for each') + ' (' + dflt.map(function (c) { return esc(c.n) + ' ' + (c.pick > 0 ? 'kept ' + h.years(c.pick) : 'let go'); }).join(', ') + ').' :
      late ? '<b class="warn">' + todo.length + ' not made.</b> When the auction opens, ' + (v.settings.callsDef === 'pool' ? 'those players are let go.' : 'the default is used for each.') : todo.length ? '<b>' + todo.length + ' to make.</b> ' + (v.settings.callsDef === 'pool' ? 'Whoever is left when the auction opens is let go. Until then the money counts each at the default.' : 'Until you do, each counts at the default.') : '<b class="good">✓ All made.</b>') + ' As it stands you ' + (v.status === 'setup' ? 'go in with' : 'have') + ' <b>' + fm(x.money) + '</b> of ' + esc(v.settings.firstSeason) + ' cap space' + (nx != null ? ' (' + fm(nx) + ' in ' + esc(A.season(S, 1)) + ')' : '') + ', <b>' + plural(x.spotsLeft, 'open spot') + '</b>' + (v.status === 'done' ? '' : ' and can bid up to <b>' + fm(Math.max(0, cap)) + '</b> on one player') + '.</p>';
    var sw = v.status === 'done' ? '' : h.stuck(x);
    if (sw && (v.status === 'setup' || x.money < 0 || x.spotsLeft < 0 || h.fullIn(x))) o += '<p class="callout bad"><b>With these calls you can\'t bid on or nominate anyone:</b> ' + esc(sw) + '. ' + (no ? 'Ask the commissioner for a change' : h.fullIn(x) ? 'Let someone go' : 'Let someone go or pick a cheaper term') + ', or clear room with a trade or a drop.' + (h.fullIn(x) ? ' <button type="button" class="btn sm" data-spot="' + esc(me) + '">Who could go?</button>' : '') + '</p>';
    if (no && v.status === 'setup') o += '<p class="callout small">' + esc(no) + (v.settings.callsWho === 'cm' ? ': tell them yours.' : '. Ask the commissioner for a change.') + '</p>';
    var I = no ? [] : ideas(v, me), idea = {}; I.forEach(function (x) { idea[x.c.id] = x.y; });
    if (I.length) o += '<div class="callout pl-step"><span><b>From your Offseason Planner on this device:</b> ' + I.map(function (x) { return esc(x.c.n) + ', ' + what(x.c, x.y).replace(/^L/, 'l'); }).join('; ') + '. Nothing is sent until you tap.</span><button type="button" class="btn sm primary" data-cx="ideas">' + (I.length === 1 ? 'Make this call' : 'Make these ' + I.length + ' calls') + '</button></div>';
    o += '<div class="aur-calls">' + L.map(function (c) {
      var ys = [0].concat(c.opts.map(function (z) { return z[0]; }));
      return '<div class="aur-call' + (c.pick == null ? ' todo' : '') + '"><div class="aur-lh"><div class="aur-pn">' + h.pl(c.id, c.n, true) + ' <span class="faint small">' + meta(c) + '</span><br><span class="small muted">' + kindTxt(c) + (c.sal ? ' (makes ' + fm(c.sal) + ' now)' : '') + '<br>' + esc(AU.lineSeason()) + ': ' + esc(AU.lineTxt(c.id)) + '</span></div><div>' + badgeOf(c) + '</div></div>' +
        '<div class="aur-opts" role="group" aria-label="Your call on ' + esc(c.n) + '">' + ys.map(function (y) { return '<button type="button" class="btn sm' + (c.pick === y ? ' on' : idea[c.id] === y ? ' idea' : '') + '" data-call="' + esc(c.id) + '" data-y="' + y + '" aria-pressed="' + (c.pick === y) + '" aria-label="' + esc(what(c, y) + ': ' + c.n) + '"' + (no ? ' disabled' : '') + '>' + what(c, y) + '</button>'; }).join('') + '</div>' +
        '<div class="small muted">' + (c.id in idea ? 'Your planner: <b>' + what(c, idea[c.id]) + '</b>. ' : '') + 'If you don\'t choose: ' + defTxt(v, c) + '.' + (onWay(c) ? ' Still under ' + onWay(c).of + ' when the season ends, he stays at $0 and there is no call to make.' : '') + (c.kind === 'elc' && A.callPrice(c, 1) !== undefined ? ' Kept for 1 year, he is a UFA after it, whatever his age.' : '') + (c.htd === me && v.settings.htdPct ? ' ' + ui.icon('home') + ' Let him go and you still have his hometown discount (' + v.settings.htdPct + '% off if you win him back).' : '') +
        (c.pick != null && !no ? ' <button type="button" class="linkbtn" data-call="' + esc(c.id) + '" data-y="">Take the call back</button>' : '') + '</div></div>';
    }).join('') + '</div>';
    if (todo.length > 1 && !no) o += '<p class="controls"><button type="button" class="btn sm" data-cx="rest">Use the default for the ' + todo.length + ' left</button></p>';
    if (AU.conn && AU.conn.mode === 'practice' && v.status === 'setup') o += '<p class="controls"><button type="button" class="btn primary" data-cx="start">Open the practice auction</button></p>';
    return o + '</div>';
  }
  function cmHtml(v, left) {
    if (AU.conn.mode === 'practice') return '';
    var set = v.settings, closed = set.callsBy && AU.now() >= set.callsBy, pre = v.status === 'setup';
    return '<div class="card"><h2>Commissioner</h2>' + (pre ? '<p class="small muted">Teams make their own calls here, or you collect them (a shared Google Sheet, messages) and enter them: tap a player below for one, or paste the whole sheet.</p>' : '<p class="small muted">The auction is open. A call can still be corrected below, if the player isn\'t up or sold and the team has the room.</p>') +
      '<div class="controls"><button type="button" class="btn sm" data-cx="copy">' + ui.icon('copy') + ' Copy for Google Sheets</button><button type="button" class="btn sm" data-cx="paste">' + ui.icon('inbox') + ' Paste from a sheet</button><button type="button" class="btn sm ghost" data-cx="csv">' + ui.icon('download') + ' CSV</button>' + (pre && left.length ? '<button type="button" class="btn sm ghost" data-cx="restall">The default for the ' + left.length + ' left</button>' : '') + '</div>' +
      (pre ? '<p class="small" style="margin:10px 0 0">' + (set.callsWho === 'cm' ? 'Only you can enter calls.' : closed ? 'Closed to teams since ' + esc(h.clockZ(set.callsBy)) + '.' : 'Open to teams until ' + (A.callsEnd(set) ? esc(h.when(set.callsBy)) : 'the auction opens') + '.') + ' ' +
        (set.callsWho === 'cm' || closed ? '<button type="button" class="btn sm" data-cx="open">Open them to every team</button>' : '<button type="button" class="btn sm" data-cx="deadline">Set a deadline</button> <button type="button" class="btn sm ghost" data-cx="close">Close them now</button>') + '</p>' : '') + '</div>';
  }
  function teamsHtml(S, v, on) {
    var by = {}; v.calls.forEach(function (c) { (by[c.t] = by[c.t] || []).push(c); });
    return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Made</th><th class="num no-ph">Kept</th><th class="num fxc-ph">Salary kept</th><th class="num no-ph">Let go</th><th class="num">' + (A.capsOn(S) ? 'Cap space' : 'Budget') + '</th><th class="num">Open spots</th></tr></thead><tbody>' + v.teams.map(function (x) {
      var L = by[x.t] || [], got = L.filter(function (c) { return c.pick != null; }), made = got.filter(function (c) { return c.by !== 'd'; }), kept = got.filter(function (c) { return c.pick > 0; });
      return '<tr class="' + (x.t === AU.me().t ? 'mine' : '') + '"><td><button type="button" class="linkbtn" data-cteam="' + esc(x.t) + '" aria-pressed="' + (on === x.t) + '">' + h.chip(x.t, on === x.t) + '</button></td><td class="num' + (made.length < L.length ? ' warn' : '') + '">' + (L.length ? made.length + '/' + L.length : '–') + '</td><td class="num no-ph">' + kept.length + '</td><td class="num fxc-ph">' + fm(kept.reduce(function (s, c) { return s + c.a; }, 0)) + '</td><td class="num no-ph">' + got.filter(function (c) { return c.pick === 0; }).length + '</td><td class="num' + (x.money < 0 ? ' bad' : '') + '">' + fm(x.money) + '</td><td class="num' + (x.spotsLeft < 0 ? ' bad' : '') + '">' + x.spotsLeft + '</td></tr>';
    }).join('') + '</tbody></table></div>' + (v.status === 'setup' ? '<p class="small muted">Calls not made yet count at the default in each team\'s space and spots.</p>' : '');
  }
  function listHtml(v, f) {
    var L = v.calls.filter(function (c) { return (!f.team || c.t === f.team) && (f.show === 'all' || (f.show === 'none' ? c.by === 'd' : f.show === 'todo' ? c.pick == null : f.show === 'kept' ? c.pick != null && c.pick !== 0 : c.pick === 0)); }), cm = AU.isCm();
    if (!L.length) return '<p class="muted small">None.</p>';
    return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th class="no-ph">Team</th><th class="fxc-ph">Why</th><th>Call</th>' + (cm ? '<th><span class="sr-only">Actions</span></th>' : '') + '</tr></thead><tbody>' + L.slice(0, f.n).map(function (c) {
      return '<tr><td>' + h.pl(c.id, c.n) + ' <span class="faint small">' + meta(c) + '</span><span class="ph-only small">' + h.chip(c.t) + '</span></td><td class="no-ph">' + h.chip(c.t) + '</td><td class="small fxc-ph">' + kindTxt(c) + '</td><td>' + badgeOf(c) + (c.pick == null ? '<br><span class="faint small">if not made: ' + defTxt(v, c) + '</span>' : '') + '</td>' + (cm ? '<td><button type="button" class="btn sm" data-centry="' + esc(c.id) + '" aria-label="Enter the call on ' + esc(c.n) + '">' + (c.pick == null ? 'Enter' : 'Change') + '</button></td>' : '') + '</tr>';
    }).join('') + '</tbody></table></div>' + (L.length > f.n ? '<p><button type="button" class="btn sm ghost" data-cx="more">Show all ' + L.length + '</button></p>' : '');
  }
  // sends the commissioner's call or calls; "anyway" is asked when a team would go over
  function send(a, ok, btn) {
    return h.act(a, ok, btn, true).then(function (r) {
      if (r.ok || !/anyway/.test(r.err || '')) return r;
      return ui.ask('Do it anyway? ' + r.err.replace(/: tick "anyway" to do it/, ''), 'Do it anyway', { careful: 'anyway' }).then(function (y) { if (!y) return r; a.force = true; return h.act(a, ok, btn); });
    });
  }
  function entryModal(pid) {
    var c = call(pid), v = AU.v; if (!c) return;
    var ys = c.opts.map(function (z) { return z[0]; }), cur = c.pick == null ? '' : String(c.pick);
    ui.modal('<h2>' + esc(c.n) + ': ' + esc(U.poss(h.tname(c.t))) + ' call</h2><p class="small muted">' + kindTxt(c) + (c.sal ? ', makes ' + fm(c.sal) + ' now' : '') + '. If nobody makes it: ' + defTxt(v, c) + '. It goes in the history as entered by the commissioner.</p><form id="aur-ce" class="aur-form"><label>Call <select id="aur-cey">' +
      (v.status === 'setup' ? '<option value="">Not made yet</option>' : '') + '<option value="0">Let go, into the pool</option>' + (c.kind === 'grad' ? '<option value="-1">Didn\'t graduate after all: stays at $0</option>' : '') + [1, 2, 3, 4, 5, 6].map(function (y) { return '<option value="' + y + '">' + (ys.indexOf(y) >= 0 ? 'Keep, ' + what(c, y) : 'Keep, ' + h.years(y) + ' (no league price: type it)') + '</option>'; }).join('') +
      '</select></label><label id="aur-cel">Salary ($M; the league\'s price unless you change it) <input type="text" inputmode="decimal" id="aur-cea"></label><p><button class="btn primary" id="aur-ceok">Save</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var sy = U.qs('#aur-cey'), ia = U.qs('#aur-cea'); sy.value = cur;
    var upd = function (keep) { var y = +sy.value; U.qs('#aur-cel').hidden = !(y > 0); if (!keep) { var p = A.callPrice(c, y); ia.value = p === undefined ? '' : h.inM(p); } };
    if (c.pick > 0) ia.value = h.inM(c.a); upd(c.pick > 0); sy.addEventListener('change', function () { upd(false); });
    U.qs('#aur-ce').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = { type: 'cm.call', pid: pid, y: sy.value === '' ? null : +sy.value };
      if (a.y > 0) { var s = h.parseM(ia.value); if (!(s >= 0)) { U.toast('Type the salary in $M'); return; } a.a = s; }
      var b = U.qs('#aur-ceok'); send(a, 'Saved', b).then(function (r) { if (r.ok) h.shut(b); });
    });
  }
  function deadlineModal() {
    var cur = AU.v.settings.callsBy || (AU.v.settings.startAt ? AU.v.settings.startAt - 864e5 : 0);
    ui.modal('<h2>When teams\' contract calls close</h2><p class="small muted">Your own time zone. Each manager sees it in theirs. Teams with calls left and alerts on are reminded a day before.</p><form id="aur-cd0" class="aur-form"><label>Close at <input type="datetime-local" id="aur-cdt" value="' + AU.dtl(cur) + '"></label><p class="controls"><button class="btn primary" id="aur-cdk">Save</button>' + (AU.v.settings.callsBy ? '<button type="button" class="btn ghost" id="aur-cdx">No deadline (until the auction opens)</button>' : '') + '<button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var b = U.qs('#aur-cdk'), go = function (ms) { h.act({ type: 'cm.settings', patch: { callsBy: ms } }, 'Saved', b).then(function (r) { if (r.ok) h.shut(b); }); };
    if (U.qs('#aur-cdx')) U.qs('#aur-cdx').addEventListener('click', function () { go(0); });
    U.qs('#aur-cd0').addEventListener('submit', function (e) { e.preventDefault(); var t = new Date(U.qs('#aur-cdt').value).getTime(); if (!(t > AU.now())) { U.toast('Pick a time that hasn\'t passed'); return; } go(t); });
  }
  // decisions from a shared sheet: read, shown for a check (with the years asked where the paste can't say), then entered
  function pasteModal() {
    ui.modal('<h2>Paste calls from a sheet</h2><p class="small muted">Copy the rows in Google Sheets or Excel, headings included, and paste them here. It reads the league sheet\'s "Offseason Action" tab (Player, Decision: Resign or Drop), a sheet with a Resign and a Drop box to tick, or the copy this page makes (with a Years column). Nothing is entered until you check it.</p>' +
      '<form id="aur-px" class="aur-form"><label>The rows <textarea id="aur-pxt" rows="7" spellcheck="false" placeholder="Player	Decision	Years"></textarea></label><p><button class="btn primary">Read them</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form><div id="aur-pxr"></div>');
    var out = U.qs('#aur-pxr');
    U.qs('#aur-px').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = A.readCalls(AU.state(), U.qs('#aur-pxt').value), diff = r.picks.filter(function (p) { var c = call(p.pid); return c.pick !== p.y || (p.y > 0 && c.a !== (p.a != null ? p.a : A.callPrice(c, p.y))); }), same = r.picks.length - diff.length;
      var need = r.need.filter(function (n) { return /how many years/.test(n.why); }), odd = r.need.filter(function (n) { return !/how many years/.test(n.why); });
      if (!diff.length && !need.length) { out.innerHTML = '<p class="callout warn">' + (same ? 'Read ' + plural(same, 'decision') + ', all already entered.' : odd.length ? 'Nothing here can be entered as it is:' : 'No decisions found. Copy the heading row too, and check there\'s a Decision column, or a Resign and a Drop column with boxes ticked.') + '</p>' + tail(r, odd); return; }
      out.innerHTML = '<h3 class="aur-h3">Check, then enter</h3><div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th>Team</th><th>The sheet says</th><th>Read as</th></tr></thead><tbody>' +
        need.map(function (n) { var c = call(n.pid); return '<tr><td><b>' + esc(c.n) + '</b></td><td>' + h.chip(c.t) + '</td><td class="small">' + esc(n.x || '') + '</td><td><label class="small warn">Kept, but for how long? <select data-need="' + esc(c.id) + '"><option value="">Pick the years</option>' + c.opts.map(function (z) { return '<option value="' + z[0] + '"' + (c.pick === z[0] ? ' selected' : '') + '>' + what(c, z[0]) + '</option>'; }).join('') + '</select></label></td></tr>'; }).join('') +
        diff.map(function (p) { var c = call(p.pid); return '<tr><td><b>' + esc(c.n) + '</b></td><td>' + h.chip(c.t) + '</td><td class="small">' + esc(p.x || '') + '</td><td>' + (p.y > 0 ? 'Keep, ' + h.years(p.y) + ' at ' + fm(p.a != null ? p.a : A.callPrice(c, p.y)) + (p.a != null ? ' <span class="warn small">(the league\'s price is ' + (p.rule === undefined ? 'not set for that length' : fm(p.rule)) + ')</span>' : '') : p.y < 0 ? 'Didn\'t graduate' : 'Let go') + (c.pick != null ? ' <span class="faint small">was ' + esc(c.pick > 0 ? h.years(c.pick) + ' at ' + fm(c.a) : 'let go') + '</span>' : '') + '</td></tr>'; }).join('') +
        '</tbody></table></div>' + tail(r, odd, same) + '<p><button type="button" class="btn primary" id="aur-pxok">Enter them</button></p>';
      U.qs('#aur-pxok').addEventListener('click', function () {
        var picks = diff.map(function (p) { var x = { pid: p.pid, y: p.y }; if (p.a != null) x.a = p.a; return x; }), wait = 0;
        U.qsa('[data-need]', out).forEach(function (s) { if (s.value) picks.push({ pid: s.dataset.need, y: +s.value }); else wait++; });
        if (!picks.length) { U.toast('Pick the years first'); return; }
        var b = U.qs('#aur-pxok'), enter = function () { send({ type: 'cm.calls', picks: picks }, plural(picks.length, 'call') + ' entered', b).then(function (x) { if (x.ok) h.shut(b); }); };
        if (wait) ui.ask('Enter the other ' + picks.length + '? ' + plural(wait, 'player') + ' still ' + (wait === 1 ? 'needs' : 'need') + ' years and will be left as they are.', 'Enter them').then(function (y) { if (y) enter(); }); else enter();
      });
    });
    function tail(r, odd, same) {
      var x = r.prices;
      return (x ? '<p class="callout warn small"><b>The sheet\'s prices aren\'t this auction\'s</b> for ' + plural(x.n, 'player') + ': ' + esc(x.ex.n) + ' for ' + h.years(x.ex.y) + ' is ' + fm(x.ex.there) + ' on the sheet and ' + fm(x.ex.here) + ' here. This auction\'s prices are the ones entered. If the sheet is right, change the prices in the league settings first, then use "Bring in HQ\'s changes".</p>' : '') + (odd.length ? '<p class="small warn">' + odd.map(function (n) { return esc(n.n) + ': ' + esc(n.why); }).join('<br>') + '</p>' : '') + (r.miss.length ? '<p class="small warn">No contract call here for: ' + r.miss.slice(0, 20).map(esc).join(', ') + '</p>' : '') +
        '<p class="small muted">' + [same ? plural(same, 'decision') + ' already entered' : '', r.blank ? plural(r.blank, 'player') + ' without a decision yet' : ''].filter(Boolean).join(', ') + '</p>';
    }
  }

  // ================================================================== the market: what they went for, money left, who's left
  // only what happened and what is known: prices paid, money, spots and real stats. No estimate of ours, and nobody called a bargain or
  // the best (the owner, December 24, 2026: nothing that sways what people spend)
  var POS = ['F', 'D', 'G'], PNAME = { F: 'Forwards', D: 'Defense', G: 'Goalies' }, START = { F: 12, D: 6, G: 2 };
  // everything on the page, from the view and the pool (no state of its own)
  function market(S, v) {
    var P = AU.pool, m = { sold: [], pos: {}, teams: {} };
    POS.forEach(function (k) { m.pos[k] = { n: 0, paid: 0, top: null, left: 0, up: 0 }; });
    v.teams.forEach(function (x) { m.teams[x.t] = { F: 0, D: 0, G: 0 }; });
    A.results(S).forEach(function (r) {
      var k = A.sheetPos(r.pos) || 'F', x = m.pos[k]; m.sold.push(r); x.n++; x.paid += r.bid; if (!x.top || r.bid > x.top.bid) x.top = r;
      if (m.teams[r.now]) m.teams[r.now][k]++;
    });
    // on the roster next season: the cap sheet's players paid then, the calls kept, the players won
    v.teams.forEach(function (x) { ((x.cap || {}).sheet || []).forEach(function (r) { var k = A.sheetPos(r.pos); if (k && r.c[0] > 0 && !call(r.id)) m.teams[x.t][k]++; }); });
    (v.calls || []).forEach(function (c) { var k = A.sheetPos(c.pos), y = c.pick == null ? c.proj : c.pick; if (k && y > 0 && m.teams[c.to || c.t]) m.teams[c.to || c.t][k]++; });
    v.lots.forEach(function (L) { var k = A.sheetPos((P[L.pid] || {}).pos); if (k) m.pos[k].up++; });
    m.left = Object.keys(P).map(function (id) { return P[id]; }).filter(function (p) { return A.available(S, p.id); });
    m.left.forEach(function (p) { var k = A.sheetPos(p.pos); if (k) m.pos[k].left++; });
    m.paid = m.sold.reduce(function (s, r) { return s + r.bid; }, 0);
    m.money = v.teams.reduce(function (s, x) { return s + (x.spotsLeft > 0 ? Math.max(0, x.money) : 0); }, 0);
    m.spots = v.teams.reduce(function (s, x) { return s + Math.max(0, x.spotsLeft); }, 0);
    return m;
  }
  DP.pages['auction-market'] = {
    title: 'Auction market',
    render: function (el, hsh) {
      h.ensureStarted();
      var n0 = U.vw() <= 600 ? 6 : 15, f = { pos: hsh.q.pos || '', by: 'p', n: n0 };
      el.innerHTML = h.pageHead('💹 Market', 'What players went for, how much money and how many spots are left, and who is still in the pool. It follows every sale.') + '<div id="aur-mk"></div>';
      function draw() {
        h.paint(U.qs('#aur-bar', el), h.barHtml());
        var v = AU.v, S = AU.state(), box = U.qs('#aur-mk', el), me = AU.me().t;
        if (!v || !S) { h.paint(box, ''); return; }
        var m = market(S, v), caps = A.capsOn(S), o = '', n = m.sold.length;
        o += '<div class="card"><div class="stats" style="margin-bottom:0">' +
          tile('Sold', n + '', n ? 'for ' + fm(m.paid) + ' in winning bids' : 'nobody yet') +
          tile('Average price', n ? fm(Math.round(m.paid / n)) : '–', n ? 'of the ' + plural(n, 'winning bid') : 'nobody sold yet') +
          tile(caps ? 'Cap space left' : 'Money left', fm(m.money), 'for ' + plural(m.spots, 'open spot') + ', league-wide' + (v.teams.some(function (x) { return x.spotsLeft < 1 && x.money > 0; }) ? '; teams that are full don\'t count' : '')) +
          tile('Still in the pool', m.left.length + '', 'and ' + plural(v.lots.length, 'player') + ' up now') + '</div></div>';
        var st = f.pos === 'G' ? AU.GSTATS : AU.STATS; if (!st.some(function (x) { return x[0] === f.by; })) f.by = 'p';
        var L = AU.byStat(m.left.filter(function (p) { return !f.pos || A.sheetPos(p.pos) === f.pos; }), f.by, f.pos === 'G');
        o += '<div class="card"><h2>Still in the pool</h2><div class="controls"><span role="group" aria-label="Position">' + [['', 'All']].concat(POS.map(function (k) { return [k, PNAME[k]]; })).map(function (x) { return '<button type="button" class="chip' + (f.pos === x[0] ? ' on' : '') + '" data-mp="' + x[0] + '" aria-pressed="' + (f.pos === x[0]) + '">' + x[1] + '</button> '; }).join('') + '</span><label>Sort by <select id="aur-mby">' + st.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === f.by ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label></div>' +
          (L.length ? '<div class="tbl-wrap aur-bestw"><table class="t aur-best"><thead><tr><th>Player</th><th class="no-ph">' + esc(AU.lineSeason()) + '</th>' + (me ? '<th class="num fxc-ph" title="The most you can bid on him now">You can bid</th><th><span class="sr-only">Actions</span></th>' : '') + '</tr></thead><tbody>' + L.slice(0, f.n).map(function (p) {
            var mine = me ? Math.max(0, A.capFor(S, me, p.id)) : 0, ln = esc(AU.lineTxt(p.id, f.by));
            return '<tr><td>' + (me ? h.star(p.id, p.n) : '') + h.pl(p.id, p.n) + ' <span class="faint small no-ph">' + h.pline(p.id) + '</span><span class="small ph-only aur-bp"><span class="faint">' + [p.pos, p.nhl, p.age ? p.age + 'y' : ''].filter(Boolean).map(esc).join(' · ') + '</span>' + h.htdTag(p, me, 'tag') + '<br>' + ln + '</span><span class="small muted no-ph">' + h.htdTag(p, me, true) + '</span></td><td class="no-ph small">' + ln + '</td>' + (me ? '<td class="num fxc-ph">' + fm(mine) + '</td><td class="aur-mb">' + (v.status !== 'done' ? '<button type="button" class="btn sm" data-pre="' + esc(p.id) + '" aria-label="' + (v.my && v.my.maxes[p.id] ? 'Max ' + fm(v.my.maxes[p.id]) : 'Set max') + ' for ' + esc(p.n) + '">' + (v.my && v.my.maxes[p.id] ? '<span class="m">Max</span> <span class="w">' + fm(v.my.maxes[p.id]) + '</span>' : '<span class="m">Set</span> <span class="w">max</span>') + '</button> ' + h.queueBtn(p.id) + (AU.planBtn ? ' ' + AU.planBtn(p.id) : '') : '') + '</td>' : '') + '</tr>';
          }).join('') + '</tbody></table></div>' + (L.length > f.n ? '<p><button type="button" class="btn sm ghost" data-mmore="1">Show more</button></p>' : '') + (v.settings.htdPct ? '<p class="small faint ph-only">A badge, or a green ' + ui.icon('home') + ' for you: that team pays ' + v.settings.htdPct + '% less (hometown discount).</p>' : '') : '<p class="muted small">None left.</p>') + '</div>';
        o += '<div class="card"><h2>Sold by position</h2><div class="tbl-wrap" tabindex="0" role="region" aria-label="Prices by position"><table class="t"><thead><tr><th>Position</th><th class="num">Sold</th><th class="num">Average</th><th class="num">Highest</th><th class="num">Up now</th><th class="num">In the pool</th></tr></thead><tbody>' + POS.map(function (k) {
          var x = m.pos[k]; return '<tr><td><b>' + PNAME[k] + '</b></td><td class="num">' + x.n + '</td><td class="num">' + (x.n ? fm(Math.round(x.paid / x.n)) : '–') + '</td><td class="num">' + (x.top ? fm(x.top.bid) : '–') + '</td><td class="num">' + x.up + '</td><td class="num">' + x.left + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
        o += '<div class="card"><h2>What each team still needs</h2><p class="small muted">Signed for ' + esc(v.settings.firstSeason) + ' (contracts, contract calls and players won; $0 prospects not counted) against a starting lineup of 12 F, 6 D and 2 G. ' + U.hue('Red') + ': short of starters.</p><div class="tbl-wrap" tabindex="0" role="region" aria-label="What each team still needs"><table class="t"><thead><tr><th>Team</th><th class="num no-ph">' + (caps ? 'Cap space' : 'Money left') + '</th><th class="num">Spots</th><th class="num" title="The most it can bid on one player now">Can bid</th><th class="num no-ph" title="What it has left, shared out over its open spots">Per spot</th><th class="num">F</th><th class="num">D</th><th class="num">G</th></tr></thead><tbody>' + v.teams.slice().sort(function (a, b) { return b.money - a.money; }).map(function (x) {
          var r = m.teams[x.t], none = !(x.cap && x.cap.sheet) && !n;
          return '<tr class="' + (x.t === me ? 'mine' : '') + '"><td>' + h.chip(x.t) + '</td><td class="num no-ph">' + fm(x.money) + '</td><td class="num">' + x.spotsLeft + '</td><td class="num">' + fm(Math.max(0, x.maxNow)) + '</td><td class="num no-ph">' + (x.spotsLeft > 0 ? fm(Math.max(0, Math.round(x.money / x.spotsLeft))) : '–') + '</td>' + POS.map(function (k) { return '<td class="num' + (!none && r[k] < START[k] ? ' bad' : '') + '">' + (none ? '–' : r[k]) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';
        if (n >= 4) o += '<div class="card"><h2>Highest winning bids</h2><ul class="aur-rules small">' + m.sold.slice().sort(function (a, b) { return b.bid - a.bid || a.i - b.i; }).slice(0, 10).map(function (r) { return '<li>' + h.pl(r.pid, r.n) + ' to ' + h.chip(r.t) + ' for ' + fm(r.bid) + ', ' + h.years(r.term) + '</li>'; }).join('') + '</ul><p class="small u-mb0"><a href="#/auction-results">Every sale</a></p></div>';
        h.paint(box, o);
      }
      draw(); h.live(el, draw);
      el.addEventListener('change', function (e) { if (e.target.id === 'aur-mby') { f.by = e.target.value; f.n = n0; draw(); } });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        if (b.dataset.mp != null) { f.pos = b.dataset.mp; f.n = n0; draw(); return; }
        if (b.dataset.mmore) { f.n += 25; draw(); return; }
        if (b.dataset.want) { AU.wantToggle(b.dataset.want); draw(); return; }
        if (b.dataset.pre) { h.maxModal(b.dataset.pre); return; }
        h.queueClick(b);
      });
    }
  };
  function tile(l, val, sub) { return '<div class="stat"><div class="l">' + l + '</div><div class="v">' + val + '</div><div class="d">' + sub + '</div></div>'; }

  // ================================================================== a player's card: where he stands here, then who he is and what he did
  // the auction's own card, not HQ's: no value, projection or price of ours, and no way to them (the owner, December 24, 2026). His seasons
  // are the NHL's numbers, his contract is the league's
  function season(p, x) {
    var L = DP.lineCats[p.G ? 'G' : 'F'], o = []; if (!x || !x[0]) return '';
    // (P: everybody's points. The league's category is points by defensemen, 0 on a forward's line)
    L.forEach(function (l, i) { var y = x[i]; if (l === 'Pt-D') { l = 'P'; y = x[L.indexOf('G')] + x[L.indexOf('A')]; } o.push([l, DP.catFmt(l, y)]); }); return DP.quickCells(o);
  }
  AU.playerHtml = function (p) {
    var E = DP.E, me = p.gm ? U.teamChip(p.gm, { b: 1 }) + ' ' + ui.pill(p.ct) + (p.ct === 'MNR' ? '' : ' <b>' + U.sal(p.sal26) + '</b>') : '<span class="badge info">On no team</span>', yrs = (p.cy || []).map(function (x) { return typeof x === 'number'; }).lastIndexOf(true);
    var o = '<div class="phead">' + DP.headshot(p, 72) + '<div><h2>' + esc(p.n) + ' ' + ui.pos(p) + '</h2><div class="muted small">' + esc(p.nt || p.t || 'No NHL team') + (p.age ? ' · age ' + Math.floor(U.ageNow(p)) : '') + (p.cgp ? ' · ' + plural(p.cgp, 'NHL game') : '') + '</div></div></div>' +
      '<p class="small">' + me + (p.gm && p.ct !== 'MNR' && yrs >= 0 ? ' through ' + DP.sy(yrs) : '') + '</p>' + DP.injLine(p);
    [[p.ytd, 0, ' so far'], [p.s25, -1, '']].forEach(function (x) { var s = season(p, x[0]); o += '<h3 class="lab">' + DP.sy(x[1]) + (s && x[1] === 0 && !E.seasonOver() ? x[2] : '') + '</h3>' + (s || '<p class="small muted">No NHL games.</p>'); });
    return o;
  };
  AU.card = function (pid) {
    var who = DP.E && DP.E.byId[pid]; ui.modal(who ? AU.playerHtml(who) : '<h2>' + esc(h.pn(pid)) + '</h2>');
    var body = U.qs('#modal-body'); if (!body || !AU.v) return;
    var box = document.createElement('div'); box.className = 'callout aur-pcard'; body.insertBefore(box, body.firstChild); var was = '', moved = 0;
    function draw() {
      var v = AU.v, S = AU.state(); if (!v || !S || !U.qs('#modal-bg').classList.contains('open')) return;
      var me = AU.me().t, L = A.openLot(S, pid), hid = L && AU.isHid(v, L, me), p = AU.pool[pid], c = call(pid), d = v.done.filter(function (x) { return x.pid === pid && !x.ret && !x.void; }).pop(), t = '', b = '';
      // (the price that changes under a finger holds the button back a moment, as on the room's own cards: quickBid)
      var sig = L ? L.id + ':' + A.nextBid(S, L) + ':' + L.by : ''; if (L && was && was !== sig) moved = Date.now(); was = sig;   // (the price on the button changed: a tap on it waits a second. The cards behind this window moving doesn't matter here)
      if (L) t = '<b>Up for bids:</b> ' + fm(L.bid) + ', ' + (L.by === me ? '<b class="good">you lead</b>' : h.chip(L.by) + ' leads') + ' · ' + h.clk(L.ends, v.paused || v.status !== 'live', A.asleep(v.settings, AU.now()) && A.wakeAt(v.settings, AU.now())) + (me ? ' · the most you can bid: ' + fm(Math.max(0, A.capFor(S, me, pid))) : '');
      else if (d) t = '<b>Sold</b> to ' + h.chip(d.by) + ' for ' + fm(d.bid) + ', ' + h.years(d.term) + (d.htd ? ' (pays ' + fm(d.pay) + ')' : '') + (d.to ? '. Now with ' + h.chip(d.to) + ', in a trade' : '');
      else if (c && c.pick !== 0) t = '<b>' + kindTxt(c) + ':</b> ' + h.chip(c.t) + ' ' + badgeOf(c) + (c.pick == null ? ' If not made: ' + defTxt(v, c) : '');
      else if (p && !p.out) t = '<b>In the pool.</b>' + (p.htd ? ' ' + ui.icon('home') + ' ' + h.chip(p.htd) + ' has his hometown discount' : '');
      else t = 'Not in this auction\'s pool.';
      if (me && p && !p.out && !d && v.status !== 'done') {
        var mx = v.my && v.my.maxes[pid];
        if (L && mx) mx = h.myMax(v, L, me);   // a plain bid, not a max (as on his lot)
        b = (L && L.by !== me && v.status === 'live' && !h.shutTxt(v, AU.now()) && A.capFor(S, me, pid) >= A.nextBid(S, L) ? '<button type="button" class="btn sm primary" data-cbid="' + A.nextBid(S, L) + '" data-lot="' + esc(L.id) + '">Bid ' + fm(A.nextBid(S, L)) + '</button> ' : '') +
          '<button type="button" class="btn sm" data-pre="' + esc(pid) + '">' + (mx ? 'Your max ' + fm(mx) : 'Set max') + '</button> ' + (L ? '' : h.queueBtn(pid)) + (AU.planBtn ? ' ' + AU.planBtn(pid) + ' ' : '') + h.star(pid, h.pn(pid));
      }
      h.paint(box, '<div>' + t + '</div>' + (L && AU.planLine ? AU.planLine(S, L) : '') + (b ? '<div class="controls">' + b + '</div>' : '') + (hid || (L && v.status === 'live' && AU.canHide(v, L, me)) ? '<p class="small aur-hidp">' + (hid ? 'Hidden from your list of players up. ' : '') + '<button type="button" class="linkbtn" data-hide="' + (hid ? 0 : 1) + '">' + (hid ? 'Stop hiding him' : 'Hide him from my list of players up') + '</button></p>' : ''));
    }
    draw(); h.live(box, draw);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.dataset.want) { AU.wantToggle(b.dataset.want); draw(); }
      else if (b.dataset.hide) { var on = b.dataset.hide === '1'; AU.hideToggle(pid, on); if (on) { ui.closeModal(); U.toast(h.pn(pid) + ' is hidden, and no more alerts about him. The end of the list shows him again', 5000); } else draw(); }
      else if (b.dataset.gpadd) { AU.planToggle(b.dataset.gpadd); draw(); }
      else if (b.dataset.cbid) h.quickBid(b.dataset.lot, +b.dataset.cbid, b, 1000 - Math.abs(Date.now() - moved));
      else if (b.dataset.pre) h.maxModal(b.dataset.pre);
      else h.queueClick(b);
    });
  };

  // ================================================================== the board: the whole auction on one screen (a TV, a laptop)
  DP.pages['auction-board'] = {
    title: 'Auction board',
    render: function (el, hsh) {
      h.ensureStarted();
      // (alone: in the window of its own the room opens for a second screen, the board fills it, with nothing of the site around it)
      var alone = !!(hsh && hsh.q && hsh.q.alone);
      el.innerHTML = h.pageHead('📺 Board', 'The whole auction on one screen, for a TV or a second monitor. It updates by itself. The commissioner can make a view-only link for it.') +
        (alone ? '' : '<p class="controls"><button type="button" class="btn sm" id="aur-fs">Full screen</button></p>') + '<div id="aur-bds">' + (alone ? '<button type="button" class="btn sm bd-fs" id="aur-fs">Full screen</button>' : '') + '<div id="aur-bd" class="aur-board"></div></div>';
      var bd = U.qs('#aur-bd', el), full = U.qs('#aur-bds', el), off = U.qs('#aur-off', el), lock = null;
      // filling a screen, everything on it is shown at once: every size on the board goes by its width, so where the browser's letters
      // make it too tall it is drawn a little narrower
      function fit() {
        bd.style.maxWidth = ''; if (full.clientWidth < 960 || !(document.fullscreenElement === full || alone && document.body.classList.contains('bdalone'))) return;
        for (var k = 1, i = 0, over; i < 4 && k > 0.7 && (over = full.scrollHeight - full.clientHeight) > 0; i++) { k = Math.max(0.7, k * (1 - (over + 2) / bd.offsetHeight)); bd.style.maxWidth = (k * 100).toFixed(1) + '%'; }
      }
      function draw() { fill(); fit(); }
      function fill() {
        h.paint(U.qs('#aur-bar', el), h.barHtml());
        var v = AU.v, S = AU.state(); if (alone) { document.body.classList.toggle('bdalone', !!(v && S)); if (v) document.title = 'Board · ' + v.settings.name; } if (!v || !S) { h.paint(bd, ''); return; }
        if (v.status === 'done' && A.results(S).length) { h.paint(bd, (document.fullscreenElement === full ? h.annHtml(v) : '') + over(v, S)); return; }
        var now = AU.now(), night = v.status === 'live' && A.asleep(v.settings, now), lots = AU.order(v), cur = v.settings.nomMode === 'turns' && v.status === 'live' && v.turn ? v.order[v.turn.i] : null;
        var st = v.status === 'setup' ? 'Not open yet' + (v.settings.startAt ? ': opens ' + h.when(v.settings.startAt) : '') : v.status === 'done' ? 'Over' : v.paused ? 'Paused' + (!v.paused.auto && h.pauseWhy(v) ? ': ' + h.pauseWhy(v) : '') : night ? 'Overnight: clocks stopped until ' + h.clockZ(A.wakeAt(v.settings, now)) : v.last ? 'Last players: nobody new goes up' + (v.last.end ? '' : ' for now') : 'Open' + (v.lastAt ? '. Last players ' + h.atTxt(v.lastAt.at) : '');
        var o = '<div class="bd-top"><b>' + esc(v.settings.name) + '</b><span class="bd-st' + (v.status === 'live' && (v.paused || v.last) ? ' warn' : '') + '">' + esc(st) + '</span>' + (cur ? '<span>On the clock: ' + h.chip(cur, true) + (v.turn.ends ? ' ' + h.clk(v.turn.ends, v.paused) : '') + '</span>' : '') + '<span class="bd-n">' + v.lots.length + ' up · ' + A.results(S).length + ' sold</span></div><div class="bd-main"><div class="bd-lots" data-n="' + (lots.length > 24 ? 25 : Math.min(lots.length, 13)) + '">';
        // one or two up, as on a live night: his picture, his season and how the bidding went, as large as the screen allows
        var big = function (L, p) {
          var who = DP.E && DP.E.byId && DP.E.byId[L.pid], b = AU.log.filter(function (e) { return e.l === L.id && !e.u && e.a != null && e.t && /^(open|bid|auto|cm)$/.test(e.k); }), n = lots.length === 1 ? 7 : 4;
          return '<div class="bd-x">' + (who ? '<div class="bd-face">' + DP.headshot(who, lots.length === 1 ? 220 : 130) + '</div>' : '') + '<div class="bd-how">' + '<p>' + esc(AU.lineSeason()) + ': <b>' + esc(AU.lineTxt(L.pid)) + '</b>' + (p.htd && v.settings.htdPct ? '<br>' + h.chip(p.htd) + ' would pay ' + v.settings.htdPct + '% less' : '') + '</p>' +
            '<ol>' + b.slice(-n).reverse().map(function (e, i) { return '<li' + (i ? '' : ' class="on"') + '>' + h.chip(e.t) + '<b>' + fm(e.a) + '</b></li>'; }).join('') + '</ol>' + (b.length > n ? '<p class="faint">' + (b.length - n) + ' more before these</p>' : '') + '</div></div>';
        };
        o += lots.slice(0, 48).map(function (L) {
          var p = AU.pool[L.pid] || { n: L.pid };
          return '<div class="bd-lot" data-l="' + esc(L.id) + '" style="--tc:' + esc((h.T(L.by) || {}).color || '#666') + '"><div class="bd-p"><b>' + esc(p.n) + '</b><span>' + h.pline(L.pid) + '</span></div><div class="bd-b"><span class="bd-a">' + fm(L.bid) + '</span><span class="bd-c">' + h.clk(L.ends, v.paused || v.status !== 'live', night && A.wakeAt(v.settings, now)) + '</span></div><div class="bd-l">' + h.chip(L.by) + '<span class="faint">' + h.years(A.term(S, L.bid)) + '</span></div>' + (lots.length < 3 ? big(L, p) : '') + '</div>';
        }).join('') + (lots.length > 48 ? '<div class="bd-more">and ' + (lots.length - 48) + ' more</div>' : '') + (v.status === 'setup' && AU.conn && AU.conn.mode === 'server' && h.qrOf(h.signLink(AU.conn.url)) ? '<div class="bd-join"><div>' + h.qrOf(h.signLink(AU.conn.url)) + '</div><p><b>Join on your phone</b>Point its camera here, pick your team and type its password.</p></div>' : '') + (lots.length ? '' : '<div class="bd-more">' + (v.status === 'live' ? 'Nobody up right now' : v.status === 'done' ? 'The auction is over: nobody was sold' : 'Players show here once the auction opens') + '</div>') + '</div>';
        var sold = A.results(S).slice(-8).reverse(), next = cur ? v.order.slice(v.turn.i + 1).concat(v.order.slice(0, v.turn.i)).filter(function (t) { return A.canTurn(S, t); }).slice(0, 4) : [];
        o += '<div class="bd-side">' + (next.length ? '<h2>Next to nominate</h2><p class="bd-next">' + next.map(function (t) { return h.chip(t); }).join('') + '</p>' : '') + '<h2>Last sold</h2>' + (sold.length ? '<ul>' + sold.map(function (r) { return '<li>' + h.badge(r.t) + ' <b>' + esc(r.n) + '</b><span>' + fm(r.bid) + ' · ' + h.years(r.term) + '</span></li>'; }).join('') + '</ul>' : '<p class="muted">Nobody yet.</p>') +
          '<h2>' + (A.capsOn(S) ? 'Cap space' : 'Money left') + '</h2><table><thead><tr><th>Team</th><th>Left</th>' + (v.status === 'done' ? '' : '<th>Can bid</th>') + '<th>Spots</th></tr></thead><tbody>' + v.teams.slice().sort(function (a, b) { return b.money - a.money; }).map(function (x) { return '<tr' + (x.t === cur ? ' class="on"' : '') + '><td>' + h.chip(x.t) + '</td><td>' + fm(x.money) + (v.status === 'done' ? '' : '</td><td>' + fm(Math.max(0, x.maxNow))) + '</td><td>' + Math.max(0, x.spotsLeft) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
        h.paint(bd, (document.fullscreenElement === full ? h.annHtml(v) : '') + o); if (AU.nightMark) AU.nightMark();
      }
      // the auction is over: the biggest sales, and what every team won and has left. On a TV a team's line holds about 120 letters
      // of names, the dearest first; the rest are counted (a phone lists them all)
      function over(v, S) {
        var R = A.results(S), top = R.slice().sort(function (a, b) { return b.bid - a.bid || a.i - b.i; }), caps = A.capsOn(S), last = function (n) { return n.split(' ').slice(1).join(' ') || n; };
        var card = function (x) {
          var L = top.filter(function (r) { return r.t === x.t; }), room = 120, more = 0;
          var names = L.map(function (r) { var len = last(r.n).length + A.fmtM(r.pay).length + 3, no = more || room < len + (L.length > 1 ? 11 : 0); if (no) more++; else room -= len; return '<span class="nw' + (no ? ' x' : '') + '">' + esc(last(r.n)) + ' <b>' + fm(r.pay) + '</b></span>'; }).join(' ');
          return '<li><div class="bd-t">' + h.chip(x.t) + '<span class="nw">' + (L.length ? L.length + ' won · ' : '') + '<b class="' + (x.money < 0 ? 'bad' : '') + '">' + fm(x.money) + '</b> left</span></div><p>' + (names || '<span class="faint">Nobody</span>') + (more ? ' <span class="nw m">and ' + more + ' more</span>' : '') + '</p></li>';
        };
        return '<div class="bd-top"><b>' + esc(v.settings.name) + '</b><span class="bd-st">Over</span><span class="bd-n">' + R.length + ' sold · ' + fm(R.reduce(function (s, r) { return s + r.pay; }, 0)) + ' a year</span></div><div class="bd-over"><section><h2>Biggest sales</h2><ol>' +
          top.slice(0, 7).map(function (r) { var who = DP.E && DP.E.byId && DP.E.byId[r.pid]; return '<li>' + (who ? '<div class="bd-face">' + DP.headshot(who, 92) + '</div>' : '') + '<div><b>' + esc(r.n) + '</b>' + h.chip(r.t) + '</div><div class="bd-a">' + fm(r.bid) + '<span>' + h.years(r.term) + (r.pay !== r.bid ? ', pays ' + fm(r.pay) : '') + '</span></div></li>'; }).join('') + '</ol></section>' +
          '<section><h2>Every team <span>' + (caps ? 'cap space left, ' + esc(v.settings.firstSeason) : 'money left') + '</span></h2><ul>' + v.teams.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(card).join('') + '</ul></section></div>';
      }
      if (alone) full.insertBefore(off, bd);
      draw(); h.live(el, draw);
      window.addEventListener('resize', function rs() { if (!document.contains(bd)) window.removeEventListener('resize', rs); else fit(); });
      // the screen stays on while the board fills it (where the browser can)
      function awake() { if (document.fullscreenElement === full && navigator.wakeLock && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }, function () { /* not allowed: the TV's own setting decides */ }); else if (document.fullscreenElement !== full && lock) { lock.release(); lock = null; } }
      U.qs('#aur-fs', el).addEventListener('click', function () { if (full.requestFullscreen) full.requestFullscreen().then(awake, function () { U.toast('This browser won\'t go full screen from here: use its own full screen'); }); else U.toast('This browser has no full screen for pages'); });
      // (what the page says over itself comes along: a TV that lost its connection went on counting down old prices)
      full.addEventListener('fullscreenchange', function () { if (alone || document.fullscreenElement === full) full.insertBefore(off, bd); else U.qs('.page-head', el).after(off); draw(); awake(); });
    }
  };

  // ================================================================== the commissioner's checks before the start
  // who has signed in, and who hears of things with the room closed: asked of the server every 10 seconds while the list is on the
  // screen (nothing in the auction moves when somebody signs in, so no news of it comes by itself)
  var who = null, whoAt = 0, whoT = 0;
  function whoIn() {
    var c = AU.conn; if (!c || c.mode !== 'server') return null;
    if (Date.now() - whoAt > 9000) {
      whoAt = Date.now(); clearTimeout(whoT); whoT = setTimeout(function () { if (U.qs('[data-who]')) whoIn(); }, 10000);
      h.api('GET', '/api/devices').then(function (j) { AU.sawDevices(c, j); });
    }
    return who && who.c === c ? who : null;
  }
  // the list and "Who's signed in" (AU.devList, pages-auctionroom.js) stand on the same page and say how many: each one's answer goes to both,
  // or one of them said "1 of 14" beside the other's "3 of 14" for up to 10 seconds
  AU.sawDevices = function (c, j) {
    if (!j.ok || AU.conn !== c) return; var d = {}, by = (j.alerts || {}).by || {}; j.devices.forEach(function (x) { if (x.t) d[x.t] = 1; }); var was = JSON.stringify(who && [who.d, who.al]); who = { c: c, d: d, al: j.alerts && (j.alerts.web || j.alerts.mail) ? by : null }; if (JSON.stringify([who.d, who.al]) !== was) { if (AU.devList) AU.devList(j); h.emit(); }
  };
  // the message for the group: when it opens, where to sign in, and what is still to do, by team
  function remindText() {
    var v = AU.v, s = v.settings, w = whoIn(), z = function (ms) { return U.tie(new Intl.DateTimeFormat([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(ms))); };
    var not = w ? v.teams.filter(function (x) { return !w.d[x.t]; }) : [], open = v.calls && s.callsWho !== 'cm' && !(s.callsBy && AU.now() >= s.callsBy), todo = {};
    if (open) v.calls.forEach(function (c) { if (c.pick == null) todo[c.t] = (todo[c.t] || 0) + 1; });
    var due = v.teams.filter(function (x) { return todo[x.t]; }), full = v.teams.filter(function (x) { return x.spotsLeft < 1; });
    return s.name + (s.startAt ? ' opens ' + z(s.startAt) : ' opens soon') + '.' + (v.lastAt && v.lastAt.at > Math.max(AU.now(), s.startAt) ? ' Last players ' + z(v.lastAt.at) + ': nobody new goes up after that.' : '') + '\nSign in once on your phone or computer, with the password I sent you: ' + h.signLink(AU.conn.url) +
      (not.length ? '\nNot signed in yet: ' + not.map(function (x) { return x.name; }).join(', ') : '') +
      (due.length ? '\nContract calls still to make' + (A.callsEnd(s) ? ', by ' + z(s.callsBy) : '') + ': ' + due.map(function (x) { return x.name + ' (' + todo[x.t] + ')'; }).join(', ') : '') +
      (full.length ? '\nNo open roster spot yet, so no nominating or bidding until somebody goes: ' + full.map(function (x) { return x.name; }).join(', ') : '') + '\n';
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-remindcopy]')) U.copy(remindText(), 'Copied: paste it in the group chat'); });
  // ---- a team whose contracts alone fill its roster (settled here, not by the league: docs/AUCTION_DECISIONS.md 24): it can't nominate
  // or bid until it has a spot. Who could go, for the team before the auction opens and for the commissioner: the contract calls it
  // can let go (free), then its other contracts, the least dead cap first
  function spotWho(x) {
    var v = AU.v, S = AU.state(), R = DP.E.RULES, pct = R.deadCapPct, types = R.deadCapContracts || ['BID', 'ELC1', 'RFA1'], off = {};
    var calls = (v.calls || []).filter(function (c) { off[c.id] = 1; return (c.to || c.t) === x.t && c.pick !== 0 && (c.pick != null || c.proj > 0); });
    var drops = A.tradable(S, x.t).filter(function (r) { return !r.w && r.sp && !off[r.p]; }).map(function (r) {
      var row = x.cap.sheet.filter(function (z) { return z.id === r.p; })[0] || {}, n = types.indexOf(row.ct) >= 0 ? pct : 0, dead = r.c.map(function (c) { return Math.round(c * n); });
      return { id: r.p, n: r.n, pos: r.pos, frees: r.a - (dead[0] || 0), dead: dead, sum: dead.reduce(function (a, b) { return a + b; }, 0) };
    }).sort(function (a, b) { return a.sum - b.sum || b.frees - a.frees || (a.n < b.n ? -1 : 1); });
    return { calls: calls, drops: drops };
  }
  AU.spotWho = spotWho;
  function deadSay(S, d) {
    var on = d.map(function (a, k) { return { a: a, k: k }; }).filter(function (z) { return z.a > 0; }); if (!on.length) return 'none';
    var one = on.every(function (z) { return z.a === on[0].a; }), last = on[on.length - 1];
    return one ? fm(on[0].a) + (on.length === 1 ? ' in ' + A.season(S, on[0].k) : ' a season to ' + A.season(S, last.k)) : on.map(function (z) { return fm(z.a) + ' in ' + A.season(S, z.k); }).join(', ');
  }
  AU.spotHtml = function (t) {
    var v = AU.v, S = AU.state(), x = h.T(t), mine = t === AU.me().t, need = 1 - x.spots, W = spotWho(x), s0 = v.settings.firstSeason, live = v.status !== 'setup', who = mine ? 'You' : 'They', o;
    o = '<h2>' + (mine ? 'Room for a player' : 'Room for a player: ' + esc(x.name)) + '</h2><p>' + (need > 0 ? '<b>' + (need === 1 ? 'One player has' : need + ' players have') + ' to go</b> before ' + (mine ? 'you' : esc(x.name)) + ' can bid on anyone: the contracts for ' + esc(s0) + (need === 1 ? ' fill the roster' : ' are ' + (need - 1) + ' over the roster limit') + '. Players in the minors at $0 don\'t count.' : 'There is ' + plural(x.spots, 'open spot') + ' now.') + '</p>';
    if (W.calls.length && !live) o += '<h3 class="aur-h3">Free: let one go in Contract calls</h3><p class="small">' + W.calls.map(function (c) { return h.pl(c.id, c.n) + ' (' + (c.pick != null ? 'kept' : 'as it stands') + ': ' + h.years(c.pick != null ? c.pick : c.proj) + ')'; }).join(', ') + '. No dead cap. <a href="#/auction-calls" data-shut="1">Contract calls</a></p>';
    o += '<h3 class="aur-h3">Free: a trade</h3><p class="small">For picks or a prospect at $0, no contract comes back and nothing stays on the cap.</p>';
    if (W.drops.length) o += '<h3 class="aur-h3">Or a drop</h3><div class="tbl-wrap"><table class="t" id="aur-spt"><thead><tr><th>Player</th><th class="num">Frees in ' + esc(s0) + '</th><th>Dead cap</th></tr></thead><tbody>' + W.drops.map(function (d) {
      return '<tr><td>' + h.pl(d.id, d.n) + ' <span class="faint small">' + esc(d.pos) + '</span></td><td class="num">' + fm(d.frees) + '</td><td>' + deadSay(S, d.dead) + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="small muted">The least dead cap first. A drop leaves ' + Math.round(DP.E.RULES.deadCapPct * 100) + '% of the salary on the cap for each season left; what it frees is after that.</p>';
    return o + '<p class="small">' + (live ? 'It\'s open already, so the commissioner enters the change here: the cap sheet, the open spot and, after a drop, the player in the pool.' : who + ' make the trade or the drop on Fantrax. It gets here with <b>Bring in HQ\'s changes</b> on the Commissioner page, the day after at the latest.') + '</p><p class="controls"><button type="button" class="btn" onclick="DP.ui.closeModal()">Close</button></p>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-spot]'); if (b && AU.v && AU.state() && h.T(b.dataset.spot)) ui.modal(AU.spotHtml(b.dataset.spot));
    if (e.target.closest && e.target.closest('[data-shut]')) ui.closeModal();
  });
  AU.beforeHtml = function () {
    var v = AU.v, S = AU.state(); if (!v || v.status !== 'setup') return '';
    var left = (v.calls || []).filter(function (c) { return c.pick == null; }), over = v.teams.filter(function (x) { return x.money < 0; }), full = v.teams.filter(function (x) { return x.spotsLeft < 1; }), rows = [];
    var hd = U.fxDate && U.fxDate(), hq = hd && !isNaN(hd) ? hd.toISOString().slice(0, 10) : '';
    var names = function (L) { return L.map(function (x) { return esc(x.name); }).join(', '); };
    var li = function (ok, t) { rows.push('<li><span class="' + (ok ? 'good' : 'warn') + '" aria-hidden="true">' + ui.icon(ok ? 'check' : 'alert') + '</span> ' + t + '</li>'); };
    var w = whoIn(), out = w ? v.teams.filter(function (x) { return !w.d[x.t]; }) : [], quiet = w && w.al ? v.teams.filter(function (x) { return w.d[x.t] && !w.al[x.t]; }) : [];
    if (w) li(!out.length || !!v.settings.test, (out.length ? (v.teams.length - out.length) + ' of ' + v.teams.length + ' teams have signed in' + (v.settings.test && out.length < v.teams.length && v.teams.length - out.length < 7 ? ': ' + names(v.teams.filter(function (x) { return w.d[x.t]; })) : '') + '.' + (v.settings.test ? ' The computer plays the others.' : ' Not yet: ' + names(out)) : 'Every team has signed in') +
      (quiet.length ? (out.length && v.settings.test ? '' : '.') + ' <span class="muted">No alerts on yet for when the room is closed: ' + names(quiet) + '.</span>' : '') + (v.settings.test ? '' : ' <button type="button" class="btn sm" data-remindcopy="1">Copy a reminder for the group</button>') + '<span data-who="1"></span>');
    if (v.calls) li(!left.length, left.length ? plural(left.length, 'contract call') + ' not made yet. <a href="#/auction-calls?show=todo&at=aur-cxl">See them</a>' : 'Every contract call is made');
    // (a sign-in link puts the room into that device's menu; somebody's other computer, or a phone they never opened it on, has none)
    if (w && !v.settings.test) { var shown = (DP.meta || {}).auctionRoom === 'menu'; li(shown, shown ? 'The room is in everybody\'s menu on the site' : 'The room isn\'t in everybody\'s menu yet, only on devices that have opened a link to it. To show it to all: <b>auctionRoom</b> in config/league.json, set to <b>menu</b>. The site follows about ten minutes later.'); }
    li(!over.length, over.length ? 'Over the cap, so ' + (over.length === 1 ? 'it' : 'they') + ' can\'t bid on anyone: ' + over.map(function (x) { return esc(x.name) + ' (' + fm(-x.money) + ')'; }).join(', ') : 'Every team is under the cap');
    li(!full.length, full.length ? (full.length === 1 ? 'One team has no open spot, so it' : full.length + ' teams have no open spot, so they') + ' can\'t nominate or bid until somebody goes: ' + full.map(function (x) { return '<button type="button" class="linkbtn" data-spot="' + esc(x.t) + '">' + esc(x.name) + '</button>' + (x.spotsLeft < 0 ? ' (' + -x.spotsLeft + ' over the limit)' : ''); }).join(', ') + '. Nobody has to wait for ' + (full.length === 1 ? 'it' : 'them') + '.' : 'Every team has an open spot');
    if (AU.noMax(v.settings)) li(false, 'Every new high bid adds ' + esc(A.secsTxt(v.settings.extSecs)) + ' to the clock, with no limit. ' + esc(AU.noMaxTxt(v.settings)) + ' <button type="button" class="btn sm" data-cm="clocks">Set a limit</button>');
    if (v.asof) li(!hq || hq <= v.asof, 'Rosters and contracts as of <b>' + esc(day(v.asof)) + '</b>' + (hq > v.asof ? '; HQ has newer ones (' + esc(day(hq)) + ')' : ', the newest HQ has') + '. <button type="button" class="btn sm' + (hq > v.asof ? '' : ' ghost') + '" data-cm="sync">' + 'Bring in HQ\'s changes' + '</button>');
    li(true, 'Bid rules: ' + esc(AU.h.rulesLine(v.settings, true)) + '. <button type="button" class="btn sm" data-cm="rules">Change them</button>');
    li(true, Object.keys(AU.pool).filter(function (p) { return A.available(S, p); }).length + ' players in the pool, for ' + v.teams.reduce(function (s, x) { return s + Math.max(0, x.spotsLeft); }, 0) + ' open spots');
    return '<h3 class="aur-h3">Before you start</h3><ul class="aur-pre small">' + rows.join('') + '</ul>';
  };
  // what differs between HQ's rosters now and the auction's: shown before cm.sync brings them in
  function syncDiff(v, hq) {
    var out = [], on = {}, was = {}, nm = function (t) { return esc(h.tname(t)); }, callN = {}, callO = {}, big = function (L) { return L.slice(0, 12).join(', ') + (L.length > 12 ? ' and ' + (L.length - 12) + ' more' : ''); };
    (hq.calls || []).forEach(function (c) { callN[c.id] = c; }); (v.calls || []).forEach(function (c) { callO[c.id] = c; });
    hq.teams.forEach(function (x) { x.cap.sheet.forEach(function (r) { on[r.id] = { t: x.t, n: r.n, c: r.c }; }); });
    v.teams.forEach(function (x) { ((x.cap || {}).sheet || []).forEach(function (r) { was[r.id] = { t: x.t, n: r.n, c: r.c }; }); });
    var moved = [], gone = [], added = [], paid = [];
    Object.keys(on).forEach(function (id) {
      if (callN[id] || callO[id]) return;
      var a = on[id], b = was[id];
      if (!b) added.push('<b>' + esc(a.n) + '</b> (' + nm(a.t) + ')'); else if (b.t !== a.t) moved.push('<b>' + esc(a.n) + '</b> ' + nm(b.t) + ' → ' + nm(a.t)); else if ((a.c[0] || 0) !== (b.c[0] || 0)) paid.push('<b>' + esc(a.n) + '</b> ' + fm(b.c[0] || 0) + ' → ' + fm(a.c[0] || 0));
    });
    Object.keys(was).forEach(function (id) { if (!on[id] && !callN[id] && !callO[id]) gone.push('<b>' + esc(was[id].n) + '</b> (' + nm(was[id].t) + ')'); });
    if (moved.length) out.push('Traded: ' + big(moved)); if (added.length) out.push('New on a cap sheet: ' + big(added)); if (gone.length) out.push('Off a cap sheet: ' + big(gone)); if (paid.length) out.push('Salary changed: ' + big(paid));
    var cs = [];
    Object.keys(callN).forEach(function (id) { var a = callN[id], b = callO[id]; if (!b) cs.push('<b>' + esc(a.n) + '</b> (' + nm(a.t) + ') is new'); else if (a.t !== b.t) cs.push('<b>' + esc(a.n) + '</b> is now ' + nm(a.t) + '\'s'); });
    Object.keys(callO).forEach(function (id) { if (!callN[id]) cs.push('<b>' + esc(callO[id].n) + '</b> has none any more'); });
    if (cs.length) out.push('Contract calls: ' + big(cs));
    var P = {}, ins = [], outs = []; hq.pool.forEach(function (p) { P[p.id] = 1; if (!AU.pool[p.id] && !callO[p.id]) ins.push('<b>' + esc(p.n) + '</b>'); });
    Object.keys(AU.pool).forEach(function (id) { var p = AU.pool[id]; if (!P[id] && !p.hand && !callN[id] && !callO[id]) outs.push('<b>' + esc(p.n) + '</b>'); });
    if (ins.length) out.push('Into the pool: ' + big(ins)); if (outs.length) out.push('Out of the pool: ' + big(outs));
    if (JSON.stringify(hq.settings.caps) !== JSON.stringify(v.settings.caps) && (v.settings.caps || []).length) out.push('HQ\'s caps differ: ' + hq.settings.caps.map(fm).join(', ') + ' (the auction has ' + v.settings.caps.map(fm).join(', ') + ')');
    return out;
  }
  // each team's budget and open spots before and after, as the engine will work them out
  function syncTeams(v, a) {
    var r = A.syncPreview(AU.state(), a, AU.now()); if (r.err) return { n: 0, html: '<p class="callout bad">' + esc(r.err) + '</p>' };
    var ch = r.teams.filter(function (x) { return x.b0 !== x.b1 || x.s0 !== x.s1; }), held = r.teams.filter(function (x) { return x.own && x.b0 === x.b1; }), moved = ch.some(function (x) { return x.own && x.b0 !== x.b1; });
    var sg = function (n) { return (n > 0 ? '+' : '-') + fm(Math.abs(n)); };
    var html = ch.length ? '<div class="tbl-wrap"><table class="t" id="aur-syt"><thead><tr><th>Team</th><th>Budget now</th><th>After</th><th>Open spots</th></tr></thead><tbody>' + ch.map(function (x) {
      return '<tr data-t="' + esc(x.t) + '"><td>' + esc(h.tname(x.t)) + (x.own && x.b0 !== x.b1 ? '<br><span class="small warn">Set by hand, and it moves: HQ\'s ' + fm(x.b1 - x.own) + ' with your ' + sg(x.own) + '</span>' : '') + '</td><td>' + fm(x.b0) + '</td><td>' + (x.b0 === x.b1 ? 'same' : '<b>' + fm(x.b1) + '</b>') + '</td><td>' + (x.s0 === x.s1 ? x.s0 : x.s0 + ' → <b>' + x.s1 + '</b>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<p>No team\'s budget or open spots change.</p>';
    if (moved) html += '<p class="small">A budget you set by hand is kept as a difference from HQ\'s number, so it moves when HQ\'s does. To hold the exact amount, set the team\'s budget again after this.</p>';
    var bad = r.teams.filter(function (x) { return x.over || x.full; });
    if (bad.length) html += '<p class="small warn">After this, over the cap or the roster limit: ' + bad.map(function (x) { return esc(h.tname(x.t)) + ' (' + [x.over ? fm(x.over) + ' over the cap' : '', x.full ? plural(x.full, 'player') + ' over the limit' : ''].filter(Boolean).join(', ') + ')'; }).join(', ') + '.</p>';
    if (r.again.length) html += '<p class="small warn">Contract calls that have to be made again: <b>' + r.again.map(esc).join(', ') + '</b> (his team or his price has changed).</p>';
    if (held.length) html += '<p class="small">Set by hand and staying as they are: ' + held.map(function (x) { return esc(h.tname(x.t)) + ' ' + fm(x.b1); }).join(', ') + '.</p>';
    return { n: ch.length, html: html };
  }
  AU.syncModal = function () {
    var v = AU.v; if (!v) return;
    ui.modal('<h2>Bring in HQ\'s changes</h2><div id="aur-sy"><p class="muted">Comparing…</p></div>');
    setTimeout(function () {
      var box = U.qs('#aur-sy'); if (!box) return;
      var hq = AU.hqSetup(), all = Object.keys(AU.pool).length > 1.5 * hq.pool.length;
      if (hq.settings.firstSeason !== v.settings.firstSeason) {   // HQ is on another season's books: nothing it has fits this auction
        box.innerHTML = '<div class="callout bad"><b>Not the same season.</b> This auction is for ' + esc(v.settings.firstSeason) + ', and HQ\'s next season is now ' + esc(hq.settings.firstSeason) + ', so its contracts and cap don\'t fit. Change a team or a player by hand from the Commissioner page instead.</div><p class="controls"><button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Close</button></p>';
        return;
      }
      if (all) hq = AU.hqSetup({ all: true });   // the auction was set up with every unowned NHL player
      var act = function () {
        var a = { type: 'cm.sync', asof: hq.asof, pool: hq.pool, calls: v.calls ? hq.calls : [], teams: hq.teams.map(function (x) { return { t: x.t, spots: x.spots, cap: x.cap }; }) };
        if (U.qs('#aur-syc') && U.qs('#aur-syc').checked) a.caps = hq.settings.caps;
        return a;
      };
      var d = syncDiff(v, hq), tm = syncTeams(v, act()), capsD = JSON.stringify(hq.settings.caps) !== JSON.stringify(v.settings.caps) && (v.settings.caps || []).length;
      box.innerHTML = '<p>Rosters, contracts and the player pool as HQ has them now (<b>' + esc(hq.asof ? day(hq.asof) : 'date unknown') + '</b>; the auction has ' + esc(v.asof ? day(v.asof) : 'an unknown date') + ').</p>' + (d.length ? '<ul class="aur-rules">' + d.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : tm.n ? '' : '<p class="callout good">Nothing differs: the auction already has HQ\'s rosters.</p>') +
        '<h3 class="aur-h3">Budgets and open spots</h3><div id="aur-sytm">' + tm.html + '</div>' +
        '<p class="small muted">Kept: every contract call already made (one on a player who changed teams is to be made again), your own changes to a team\'s cap sheet, budget or spots (as a difference from HQ\'s numbers), players you added or took out, and everyone\'s max bids.</p>' + (capsD ? '<label class="small"><input type="checkbox" id="aur-syc"> Use HQ\'s caps too: every budget moves with the first one' + (hq.settings.caps[0] !== v.settings.caps[0] ? ' (' + fm(v.settings.caps[0]) + ' → ' + fm(hq.settings.caps[0]) + ')' : '') + '. Left unticked, the auction keeps its own.</label>' : '') +
        '<p class="controls"><button type="button" class="btn primary" id="aur-syk">Bring them in</button><button type="button" class="btn ghost" onclick="DP.ui.closeModal()">' + (d.length || tm.n ? 'Cancel' : 'Close') + '</button></p>';
      if (U.qs('#aur-syc')) U.qs('#aur-syc').addEventListener('change', function () { U.qs('#aur-sytm').innerHTML = syncTeams(v, act()).html; });
      U.qs('#aur-syk').addEventListener('click', function () {
        var b = this; h.act(act(), 'HQ\'s rosters are in: see the last line of the history for what changed', b).then(function (r) { if (r.ok) h.shut(b); });
      });
    }, 30);
  };
})();
