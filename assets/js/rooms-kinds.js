/* Dynasty Puck HQ (staging) - the rooms of "Rooms to try" (pages-rooms.js has the auction behind them, the bid box, the things to do and
   the answers). One room = DP.rooms.add({
     k, n      its key (in the address) and its name
     idea, who one sentence each: what is different, and the person it was drawn for
     for       which filters of the gallery it is under (slow, eve, phone, new, tv, cm)
     pic       the little picture: [x, y, width, height, kind 0-3] in a 120 x 72 box (0 player, 1 bar at the side, 2 what stands out, 3 text)
     t         'live' when it opens with the one-evening auction; tasks: only these things to do
     draw(c)   the room as HTML; c is what it draws with (pages-rooms.js). data-bid, data-more, data-put and data-set do the rest
     tick(box, c), after(box, c), on(box, c)   every half second; after each drawing; once })
   They are drafts to compare: what people like goes into the real room (pages-auctionroom.js), and this file goes away. */
(function () {
  'use strict';
  var DP = window.DP, R = DP.rooms, U = DP.U; if (!R) return;
  var esc = U.esc;

  // ------------------------------------------------------------------ pieces several rooms use
  // a player up for bids as a small card
  function card(c, L, o) {
    o = o || {}; var s = c.at(L), ln = o.line ? c.line(L.pid) : '';
    return '<div data-lot="' + L.id + '" class="rm-lot ' + s + (c.soon(L) ? ' soon' : '') + (c.get('sel') === L.id ? ' sel' : '') + '"><div class="rm-top">' + c.clk(L) + (s ? '<span class="rm-st">' + (s === 'lead' ? o.small ? 'Yours' : 'You lead' : 'Outbid') + '</span>' : '') + '</div><div class="rm-n">' + c.nm(L.pid, o.small) + '</div><div class="small muted rm-sub"><span>' + c.sub(L.pid, o.small) + '</span><b class="num">' + c.fm(L.bid) + '</b></div>' + (ln ? '<div class="small muted">' + ln + '</div>' : '') +
      '<div class="rm-by">' + c.who(L.by) + '</div><div class="rm-b">' + c.btn(L, o.small) + c.more(L) + '</div></div>';
  }
  // one line of a list (short: in a narrow column, the names cut to an initial)
  function row(c, L, short) {
    var s = c.at(L); return '<li data-lot="' + L.id + '" class="rm-row ' + s + (c.soon(L) ? ' soon' : '') + (c.get('sel') === L.id ? ' sel' : '') + '">' + c.clk(L) + '<span class="rm-n">' + c.nm(L.pid, short) + (short ? '<br>' : ' ') + '<span class="small muted">' + c.sub(L.pid, short) + '</span>' + (short ? ' <b class="num">' + c.fm(L.bid) + '</b>' : '') + (s === 'out' ? ' <span class="rm-st small">Outbid</span>' : '') + '</span><span class="rm-by">' + c.who(L.by) + (short ? '' : ' <b class="num">' + c.fm(L.bid) + '</b>') + '</span><span class="rm-b">' + c.btn(L, true) + c.more(L) + '</span></li>';
  }
  // players you bid on whom somebody else leads now
  function out(c) { return c.S.lots.filter(function (l) { return c.at(l) === 'out'; }).length; }
  function outby(c, l) { return (c.at(l) === 'out' ? '<b class="bad">Outbid</b> by ' : '') + c.who(l.by); }
  // your money, in one line
  function mine(c) { var m = c.money(c.me); return '<div class="rm-my"><span><b class="num">' + c.fm(m.m) + '</b> left</span><span><b class="num">' + m.s + '</b> open ' + (m.s === 1 ? 'spot' : 'spots') + '</span><span><b class="num">' + c.fm(m.max) + '</b> most on one player</span><span><b class="num">' + m.leads.length + '</b> you lead</span><span' + (out(c) ? ' class="bad"' : '') + '><b class="num">' + out(c) + '</b> outbid</span><span><b class="num">' + c.noms() + '</b> to put up</span></div>'; }
  // a roster as it stands: won, and leading for now
  function roster(c, t) {
    var m = c.money(t), li = function (pid, a, b, x) { return '<li' + (x ? ' class="faint"' : '') + '><span class="rm-pos">' + c.pos(pid) + '</span><span class="u-grow">' + c.nm(pid, true) + '</span><span class="num small">' + c.fm(a) + ' · ' + b + '</span></li>'; };
    return '<div class="rm-big"><span><b class="num">' + c.fm(m.m) + '</b><small>money left</small></span><span><b class="num">' + m.s + '</b><small>open spots</small></span><span><b class="num">' + c.fm(m.max) + '</b><small>most he can bid</small></span></div>'.replace('he can', t === c.me ? 'you can' : 'they can') +
      '<h3>Won <span class="faint small">' + m.won.length + '</span></h3>' + (m.won.length ? '<ul class="rm-ros">' + m.won.map(function (d) { return li(d.pid, d.pay, d.term + 'y'); }).join('') + '</ul>' : '<p class="small muted">Nobody yet.</p>') +
      '<h3>Leading <span class="faint small">' + m.leads.length + '</span></h3>' + (m.leads.length ? '<ul class="rm-ros">' + m.leads.map(function (l) { return li(l.pid, l.bid, '<span data-end="' + l.ends + '">' + c.left(l.ends - c.now()) + '</span>', 1); }).join('') + '</ul>' : '<p class="small muted">Nobody right now.</p>');
  }
  function pick(c, sel) { return '<label class="sr-only" for="rm-team">Whose roster</label><select id="rm-team" data-k="team" data-own="1" data-pick="team">' + c.teams().map(function (t) { return '<option value="' + esc(t) + '"' + (t === sel ? ' selected' : '') + '>' + (t === c.me ? 'You: ' : '') + esc(c.team(t).name) + '</option>'; }).join('') + '</select>'; }
  function onPick(box, c) { box.addEventListener('change', function (e) { var k = e.target.getAttribute('data-pick'); if (k) { c.set(k, e.target.value); c.redraw(); } }); }
  function feed(c, n) { return '<ul class="rm-feed">' + c.feed(n).map(function (x) { return '<li><span class="faint small">' + c.ago(x.at) + '</span> ' + x.html + '</li>'; }).join('') + '</ul>'; }
  // how: 'here' = the roster stands beside it and changes, 'plain' = nothing to press; else a window with that team's roster
  function money(c, n, how) {
    var T = c.teams().map(function (t) { return [t, c.money(t)]; }).sort(function (a, b) { return b[1].m - a[1].m; }).slice(0, n || 99);
    return '<ul class="rm-cash">' + T.map(function (x) { return '<li' + (x[0] === c.me ? ' class="me"' : '') + '>' + (how === 'plain' ? c.who(x[0]) : '<button type="button" class="rm-tb" data-' + (how ? 'set="team=' : 'team="') + esc(x[0]) + '" data-k="t' + esc(x[0]) + '">' + c.who(x[0]) + '</button>') + '<span class="rm-meter"><i style="width:' + Math.max(0, Math.round(100 * x[1].m / x[1].budget)) + '%"></i></span><b class="num">' + c.fm(x[1].m) + '</b><span class="small muted nw">' + x[1].s + '<span class="rm-op"> open</span></span></li>'; }).join('') + '</ul>';
  }
  R.roster = roster;
  // the panel beside a room: any team's roster, and under it everybody's money, the most first
  function side(c) { var t = c.get('team', c.me); return '<h2>Rosters</h2>' + pick(c, t) + roster(c, t) + '<h3>Who has the most money <span class="faint small">and open spots</span></h3>' + money(c, 0, 'here'); }
  // the parts of a room that stand side by side on a laptop: one at a time on a phone, behind a row of buttons that stays in sight.
  // T: [[key, words, a number or 'chat' for the unread ones]], part(): one of them
  function at(c, T) { return c.get('tab', T[0][0]); }
  function tabs(c, T) { var a = at(c, T); return '<div class="rm-tabs" role="group" aria-label="Parts of this room">' + T.map(function (x) { return '<button type="button" class="btn sm' + (x[0] === a ? ' on' : '') + '" aria-pressed="' + (x[0] === a) + '" data-set="tab=' + x[0] + '" data-k="tab' + x[0] + '">' + x[1] + (x[2] === 'chat' ? ' <b data-unread="1"></b>' : x[2] ? ' <b>' + x[2] + '</b>' : '') + '</button>'; }).join('') + '</div>'; }
  function part(c, T, k, tag, cls, html) { return '<' + tag + ' class="rm-in' + (at(c, T) === k ? ' at' : '') + (cls ? ' ' + cls : '') + '" data-in="' + k + '">' + html + '</' + tag + '>'; }
  function chat(c, bare) { return (bare ? '' : '<h2>Chat</h2>') + '<div class="rm-scr" data-scr="chat" data-talk="1" tabindex="0" role="log" aria-label="The chat"><ul class="rm-feed">' + c.feed(30, function (x) { return x.k === 'chat'; }).reverse().map(function (x) { return '<li>' + x.html + ' <span class="faint small nw">' + c.ago(x.at) + '</span></li>'; }).join('') + '</ul></div>' + say('Say something'); }
  function chips(c, key, L) { var now = c.get(key, L[0][0]); return '<div class="rm-chips" role="group">' + L.map(function (x) { return '<button type="button" class="btn sm' + (x[0] === now ? ' primary' : '') + '" aria-pressed="' + (x[0] === now) + '" data-set="' + key + '=' + x[0] + '" data-k="c' + key + x[0] + '">' + x[1] + (x[0] === 'out' && out(c) ? ' <b class="rm-n1">' + out(c) + '</b>' : '') + '</button>'; }).join('') + '</div>'; }
  var FILT = [['', 'All'], ['lead', 'You lead'], ['out', 'Outbid'], ['F', 'F'], ['D', 'D'], ['G', 'G']];
  function filt(c, L) { var f = c.get('show', ''); return !f ? L : L.filter(function (l) { return f === 'lead' || f === 'out' ? c.at(l) === f : c.pos(l.pid) === f; }); }
  var none = function (t) { return '<p class="muted rm-none">' + t + '</p>'; };

  // ------------------------------------------------------------------ 1. the draft room
  R.add({ k: 'draft', n: 'Draft room', idea: 'Everything on one screen, like a fantasy football draft: who puts players up on the left, up to 42 players in the middle by time left, any team\'s roster and money on the right.', who: 'somebody at a laptop for the whole evening', for: ['slow', 'eve'],
    pic: [[2, 2, 18, 68, 1], [98, 2, 20, 68, 1]].concat([0, 1, 2, 3, 4, 5].reduce(function (a, i) { return a.concat([[23 + i * 12.3, 8, 10.5, 13], [23 + i * 12.3, 23, 10.5, 13], [23 + i * 12.3, 38, 10.5, 13]]); }, [])).concat([[23, 2, 72, 4, 2], [23, 54, 35, 16, 3], [60, 54, 35, 16, 3]]),
    on: onPick,
    draw: function (c) {
      var L = filt(c, c.lots()), T = [['up', 'Players', c.S.lots.length], ['chat', 'Chat', 'chat'], ['teams', 'Rosters'], ['put', 'To put up']];
      return mine(c) + tabs(c, T) + '<div class="rm-3">' + part(c, T, 'put', 'aside', 'rm-side', '<h2>To put up</h2><p class="small muted">Each team has ' + c.S.settings.nomPerTeam + ' at a time. One comes back when he\'s sold.</p><p>' + c.put('Put a player up', 'primary') + '</p><ul class="rm-toks">' + c.teams().sort(function (a, b) { return (c.S.tok[b] || 0) - (c.S.tok[a] || 0); }).map(function (x) { var n = Math.max(0, c.S.tok[x] || 0); return '<li>' + c.who(x) + '<b class="num' + (n ? '' : ' faint') + '">' + n + '</b></li>'; }).join('') + '</ul>') +
        '<div class="rm-mid">' + part(c, T, 'up', 'div', '', '<div class="rm-line">' + chips(c, 'show', FILT) + '<button type="button" class="btn sm rm-wide" data-to=".rm-in[data-in=chat]" data-k="tochat">Chat <b data-unread="1"></b></button></div>' + (L.length ? '<div class="rm-six">' + L.map(function (l) { return card(c, l, { small: true }); }).join('') + '</div>' : none('Nobody here right now.'))) +
        part(c, T, 'chat', 'div', 'grid g2 rm-under', '<div class="card">' + chat(c) + '</div><div class="card"><h2>What just happened</h2><div class="rm-scr" data-scr="feed" tabindex="0">' + feed(c, 40) + '</div></div>') + '</div>' +
        part(c, T, 'teams', 'aside', 'rm-side', side(c)) + '</div>';
    } });
  function say(ph) { return '<form class="rm-say" data-say2="1"><label class="sr-only" for="rm-say">' + ph + '</label><input id="rm-say" data-k="say" autocomplete="off" placeholder="' + ph + '"><button class="btn sm" type="submit">Send</button></form>'; }

  // ------------------------------------------------------------------ 2. the list
  R.add({ k: 'list', n: 'Plain list', idea: 'One line per player, whoever closes next on top. The bid is one tap away, and nothing else moves.', who: 'somebody who looks in three times a day during a 24-hour auction', for: ['slow', 'phone'],
    pic: [[8, 4, 104, 5, 2]].concat([0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return [8, 12 + i * 7.3, 104, 5.5]; })),
    draw: function (c) { return mine(c) + listed(c) + '<details class="fine" data-open="cash"><summary>Everybody\'s money</summary>' + money(c) + '</details>'; }, after: keepOpen });
  // everybody who is up, in groups by when they close
  function listed(c) {
    var L = filt(c, c.lots()), n = c.now(), H = c.kind === 'slow' ? [[3600e3, 'In the next hour'], [6 * 3600e3, 'In the next 6 hours'], [1e15, 'Later']] : [[20e3, 'Going now'], [1e15, 'After that']], i = 0;
    return '<div class="rm-line">' + chips(c, 'show', FILT) + c.put() + '</div>' + (L.length ? H.map(function (h) { var P = []; while (i < L.length && L[i].ends - n <= h[0]) P.push(L[i++]); return P.length ? '<h2 class="rm-h">' + h[1] + ' <span class="faint small">' + P.length + '</span></h2><ul class="rm-list">' + P.map(function (l) { return row(c, l); }).join('') + '</ul>' : ''; }).join('') : none('Nobody here right now.'));
  }
  function keepOpen(box, c) { U.qsa('details[data-open]', box).forEach(function (d) { var k = 'o_' + d.getAttribute('data-open'); d.open = !!c.get(k); d.addEventListener('toggle', function () { c.set(k, d.open); }); }); }

  // ------------------------------------------------------------------ 3. what needs me
  R.add({ k: 'inbox', n: 'What needs me', calm: true, idea: 'Only your part of the auction: what happened since you last looked, who outbid you, what you still have to do, and until when you can stay away.', who: 'somebody at work with two minutes and a phone', for: ['slow', 'phone', 'new'],
    pic: [[20, 5, 80, 16, 2], [20, 24, 80, 16, 2], [20, 43, 80, 10], [20, 57, 80, 4, 3], [20, 64, 50, 4, 3]],
    draw: function (c) {
      var L = c.lots(), lost = gone(c), lead = L.filter(function (l) { return l.by === c.me; }), n = c.noms(), todo = lost.length + (n ? 1 : 0), T = [['need', 'For you', todo], ['all', 'Players', L.length], ['chat', 'Chat', 'chat'], ['teams', 'Rosters']];
      return tabs(c, T) + '<div class="rm-2"><div class="rm-mid">' + part(c, T, 'need', 'div', '', since(c) + mine(c) + '<h2 class="rm-h">' + (todo ? c.many(todo, 'thing') + ' for you' : 'Nothing needs you right now') + '</h2>' + back(c, L, lost, lead) +
        todos(c, lost, n) +
        (lead.length ? '<h2 class="rm-h">You lead <span class="faint small">' + lead.length + '</span></h2><ul class="rm-list">' + lead.map(function (l) { return row(c, l); }).join('') + '</ul>' : '')) +
        part(c, T, 'all', 'div', '', listed(c)) + part(c, T, 'chat', 'div', 'card', chat(c)) + '</div>' + part(c, T, 'teams', 'aside', 'rm-side', side(c)) + '</div>';
    },
    on: function (box, c) { onPick(box, c); letgo(box, c); } });
  // whom you were outbid on, but for those you let go
  function gone(c) { var g = c.get('gone', {}); return c.lots().filter(function (l) { return c.at(l) === 'out' && g[l.id] !== l.bid; }); }
  // the cards: who outbid you, and that you can put somebody up
  function todos(c, lost, n) {
    return lost.map(function (l) { return '<div class="rm-need out"><p><b>' + c.nm(l.pid) + '</b> <span class="small muted">' + c.sub(l.pid) + (c.line(l.pid) ? ' · ' + c.line(l.pid) : '') + '</span><br>' + c.who(l.by) + ' outbid you: <b class="num">' + c.fm(l.bid) + '</b>. ' + c.clk(l) + ' left.</p><p class="rm-b">' + c.btn(l) + c.more(l, 'Other amount') + '<button type="button" class="btn sm ghost" data-let="' + l.id + '" data-k="l' + l.id + '">Let him go</button></p></div>'; }).join('') +
        (n ? '<div class="rm-need"><p><b>You can put ' + (n === 1 ? 'a player' : n + ' players') + ' up.</b><br><span class="small muted">Somebody you want, or somebody the others will pay for.</span></p><p class="rm-b">' + c.put('Choose one') + '</p></div>' : '');
  }
  function needs(c) { var L = c.lots(), lost = gone(c), n = c.noms(); return (lost.length || n ? '' : '<p><b>Nothing needs you right now.</b></p>') + back(c, L, lost, L.filter(function (l) { return l.by === c.me; })) + todos(c, lost, n); }
  function letgo(box, c) {
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-let]'); if (!b || c.held(b.dataset.let)) return; var l = c.S.lots.filter(function (x) { return x.id === b.dataset.let; })[0], g = Object.assign({}, c.get('gone', {})); if (!l) return;
      g[l.id] = l.bid; c.set('gone', g); c.redraw(); U.undo('You let ' + c.P(l.pid).n + ' go', function () { var h = Object.assign({}, c.get('gone', {})); delete h[l.id]; c.set('gone', h); c.redraw(); });
    });
  }
  // what happened to you since you last looked, until you say you've seen it
  function since(c) {
    var x = c.since(), nm = function (pid, more) { return '<b>' + c.nm(pid) + '</b> (' + more + ')'; }, li = [];
    if (x.won.length) li.push('<li class="good">You won ' + x.won.map(function (e) { return nm(e.p, c.fm(e.a) + ', ' + c.many(e.term, 'year')); }).join(', ') + '</li>');
    if (x.out.length) li.push('<li class="bad">Outbid on ' + x.out.map(function (l) { return nm(l.pid, c.fm(l.bid) + ', ' + esc(c.team(l.by).name)); }).join(', ') + '</li>');
    if (x.lost.length) li.push('<li>Went to other teams: ' + x.lost.map(function (e) { return nm(e.p, esc(c.team(e.t).name) + ', ' + c.fm(e.a)); }).join(', ') + '</li>');
    if (x.msgs) li.push('<li>' + c.many(x.msgs, 'message') + ' in the chat</li>');
    return li.length ? '<div class="callout rm-since"><p><b>Since you last looked</b> <span class="faint small">(' + c.when(x.at) + ')</span></p><ul>' + li.join('') + '</ul><button type="button" class="btn sm" data-looked="1" data-k="looked">Got it</button></div>' : '';
  }
  // until when nobody you are in on can be sold to somebody else: whom you were outbid on, when he closes; whom you lead on, not before
  // the time a new high bid leaves, counted from now
  function back(c, L, lost, lead) {
    var t = c.now(), x = c.S.settings.extSecs * 1000, E = lost.map(function (l) { return l.ends; }).concat(lead.map(function (l) { return Math.max(l.ends, t + x); })).sort(function (a, b) { return a - b; }), T = function (ms) { return c.kind === 'slow' ? 'by ' + c.when(ms) : 'in <span data-end="' + ms + '">' + c.left(ms - t) + '</span>'; };
    return '<p class="rm-back">' + (E.length ? '<b>Next: be back ' + T(E[0]) + '.</b> <span class="muted">Nobody you\'re bidding on can go to another team before that.</span>' : L.length ? '<span class="muted">You aren\'t bidding on anybody. The next player closes ' + T(L[0].ends) + '.</span>' : '') + '</p>';
  }

  // ------------------------------------------------------------------ 4. one at a time
  R.add({ k: 'stage', n: 'One at a time', live: 'over days, with 35 players up, everybody would wait for the one in the middle.', idea: 'Like a real auctioneer: the player who closes next stands alone in the middle with one big clock. The others wait in line.', who: 'everybody together on one evening, and whoever is new', for: ['eve', 'new', 'tv', 'phone'], t: 'live',
    pic: [[34, 6, 52, 42, 2], [42, 52, 36, 8, 0], [4, 10, 22, 8], [4, 21, 22, 8], [4, 32, 22, 8], [94, 10, 22, 4, 3], [94, 17, 22, 4, 3], [94, 24, 22, 4, 3]],
    draw: function (c) {
      var L = c.lots(), l = L[0]; if (!l) return none('Nobody is up. ' + c.put('Put the next player up', 'primary'));
      var s = c.at(l), lead = l.by === c.me, H = c.feed(6, function (x) { return x.l === l.id && (x.k === 'bid' || x.k === 'auto' || x.k === 'open'); }), nx = c.next(l), cap = c.money(c.me).max;
      var q = [0, 50, 100].map(function (d) { var a = nx + d; return !lead && a <= cap ? '<button type="button" class="btn ' + (d ? '' : 'primary') + ' rm-huge" data-amt="' + a + '" data-id="' + l.id + '" data-k="q' + d + '">' + c.fm(a) + '</button>' : ''; }).join('');
      return '<div class="rm-stage"><aside><h2>Next in line</h2><ol class="rm-line2">' + L.slice(1, 9).map(function (x) { return '<li>' + c.clk(x) + ' ' + c.nm(x.pid, true) + ' <span class="num small muted">' + c.fm(x.bid) + '</span></li>'; }).join('') + '</ol><p>' + c.put() + '</p></aside>' +
        '<div class="rm-main ' + s + '"><p class="rm-clock">' + c.clk(l) + '</p><div class="rm-fuse"><i data-pct="' + l.ends + '"></i></div><h2 class="rm-name">' + c.nm(l.pid) + '</h2><p class="muted">' + c.sub(l.pid) + (c.line(l.pid) ? ' · ' + c.line(l.pid) + ' this season' : '') + '</p><p class="rm-price num">' + c.fm(l.bid) + '</p><p>' + (lead ? '<b class="good">You lead</b>' : outby(c, l)) + ' <span class="muted">· ' + c.term(l.bid) + '</span></p><div class="rm-b">' + (lead ? '' : q || '<span class="muted">Over your money</span>') + c.more(l, lead ? 'Raise or set a max' : 'Other amount') + '</div></div>' +
        '<aside><h2>Bids on him</h2>' + (H.length ? '<ul class="rm-feed">' + H.map(function (x) { return '<li>' + c.who(x.t) + ' <b class="num">' + (x.a ? c.fm(x.a) : 'put him up') + '</b></li>'; }).join('') + '</ul>' : '') + '<h2>Money left</h2>' + money(c, 6) + '</aside></div>' + mine(c);
    } });

  // ------------------------------------------------------------------ 5. by the clock
  function columns(c) {
      var L = filt(c, c.lots()), n = c.now(), i = 0, C = c.kind === 'slow' ? [[1, 'Next hour'], [3, '1 to 3 hours'], [8, '3 to 8 hours'], [16, '8 to 16 hours'], [1e9, 'After that']].map(function (x) { return [x[0] * 3600e3, x[1]]; }) : [[15e3, 'Going now'], [30e3, '30 seconds'], [60e3, 'A minute'], [1e15, 'After that']], from = n;
      return '<div class="rm-cols" data-scr="cols">' + C.map(function (x) {
        var P = []; while (i < L.length && L[i].ends - n <= x[0]) P.push(L[i++]); var a = from; from = n + x[0];
        return '<section' + (P.length ? '' : ' class="no"') + '><h2>' + x[1] + ' <span class="faint small">' + P.length + '</span></h2><p class="small muted">' + (x[0] > 1e12 ? 'from ' + c.when(a) : 'until ' + c.when(n + x[0])) + '</p>' + (P.length ? P.map(function (l) { return card(c, l, { small: true }); }).join('') : '<p class="small faint">Nobody</p>') + '</section>'; }).join('') + '</div>';
  }
  R.add({ k: 'clock', n: 'By the clock', idea: 'The day in columns: who closes within the hour, by tonight, tomorrow. You see at once when you have to be back.', who: 'somebody planning around work and sleep', for: ['slow'],
    pic: [[4, 4, 20, 5, 2], [27, 4, 20, 5, 1], [50, 4, 20, 5, 1], [73, 4, 20, 5, 1], [96, 4, 20, 5, 1], [4, 12, 20, 12], [27, 12, 20, 12], [27, 26, 20, 12], [50, 12, 20, 12], [50, 26, 20, 12], [50, 40, 20, 12], [73, 12, 20, 12], [73, 26, 20, 12], [96, 12, 20, 12], [96, 26, 20, 12], [96, 40, 20, 12], [96, 54, 20, 12]],
    draw: function (c) {
      return mine(c) + '<div class="rm-line">' + chips(c, 'show', FILT) + c.put() + '</div>' + columns(c) + '<details class="fine" data-open="cash"><summary>Everybody\'s money</summary>' + money(c) + '</details>';
    }, after: keepOpen });

  // ------------------------------------------------------------------ 6. my roster first
  R.add({ k: 'holes', n: 'My roster first', idea: 'Starts from your team: the spots you have to fill, and for each position who is up right now, the lowest price first.', who: 'somebody who knows what they need and not who is up', for: ['slow', 'new', 'phone'],
    pic: [[4, 4, 112, 14, 2], [4, 22, 35, 46], [42.5, 22, 35, 46], [81, 22, 35, 46]],
    draw: function (c) {
      var m = c.money(c.me), L = c.lots().sort(function (a, b) { return a.bid - b.bid; }), have = m.won.map(function (d) { return [d.pid, d.pay, 1]; }).concat(m.leads.map(function (l) { return [l.pid, l.bid, 0]; })), cells = have.map(function (x) { return '<li class="' + (x[2] ? 'won' : 'maybe') + '"><span class="rm-pos">' + c.pos(x[0]) + '</span> ' + c.nm(x[0], true) + '<br><span class="small num">' + c.fm(x[1]) + (x[2] ? ' won' : ' leading') + '</span></li>'; });
      for (var i = 0; i < m.s; i++) cells.push('<li class="free">open</li>');
      return '<h2 class="rm-h">Your ' + (cells.length) + ' spots <span class="faint small">' + m.s + ' still open, ' + c.fm(m.m) + ' left, ' + c.fm(m.s ? Math.floor(m.m / m.s / 10) * 10 : 0) + ' each</span></h2><ul class="rm-spots">' + cells.join('') + '</ul><div class="rm-line"><span class="small muted">Nobody you want is up?</span> ' + c.put() + '</div><div class="grid g3">' + [['F', 'Forwards'], ['D', 'Defensemen'], ['G', 'Goalies']].map(function (p) {
        var P = L.filter(function (l) { return c.pos(l.pid) === p[0]; }); return '<section class="card"><h2>' + p[1] + ' up <span class="faint small">' + P.length + '</span></h2>' + (P.length ? '<ul class="rm-list tight">' + P.map(function (l) { return row(c, l, true); }).join('') + '</ul>' : '<p class="muted small">None right now.</p>') + '</section>'; }).join('') + '</div><details class="fine" data-open="cash"><summary>Everybody\'s money</summary>' + money(c) + '</details>';
    }, after: keepOpen });

  // ------------------------------------------------------------------ 7. one thumb
  R.add({ k: 'thumb', n: 'One thumb', idea: 'One player fills the screen. Bid, keep him for later, or on to the next. Two minutes and you\'ve seen everybody.', who: 'somebody on the bus, one hand free', for: ['phone', 'slow'],
    pic: [[40, 3, 40, 52, 2], [40, 58, 12, 10, 1], [54, 58, 12, 10, 0], [68, 58, 12, 10, 1]],
    draw: function (c) {
      var L = c.lots(), no = c.get('no', {}), star = c.get('star', {}), W = L.filter(function (l) { return !no[l.pid]; }), l = W[0], kept = L.filter(function (x) { return star[x.pid]; });
      return '<p class="small muted rm-c">' + (l ? (L.length - W.length + 1) + ' of ' + L.length : '') + '</p>' + (l ? '<div class="rm-one ' + c.at(l) + '"><p class="rm-clock">' + c.clk(l) + '</p><h2 class="rm-name">' + c.nm(l.pid) + '</h2><p class="muted">' + c.sub(l.pid) + (c.line(l.pid) ? '<br>' + c.line(l.pid) + ' this season' : '') + '</p><p class="rm-price num">' + c.fm(l.bid) + '</p><p>' + (l.by === c.me ? '<b class="good">You lead</b>' : outby(c, l)) + '</p></div><div class="rm-thumb"><button type="button" class="btn" data-skip="' + l.pid + '" data-k="skip">Next</button>' + (l.by === c.me ? '<button type="button" class="btn rm-lead" data-more="' + l.id + '" data-k="go">You lead</button>' : c.can(l) ? '<button type="button" class="btn primary" data-bid="' + l.id + '" data-k="go">Bid ' + c.fm(c.next(l)) + '</button>' : '<span class="small muted">over your money</span>') + '<button type="button" class="btn" data-star="' + l.pid + '" data-k="star">★ Later</button></div><p class="rm-c">' + c.more(l, 'Another amount, or a max') + '</p>'
        : '<div class="rm-one"><h2>You\'ve seen everybody.</h2><p><button type="button" class="btn" data-skip="0" data-k="skip">Go through them again</button></p></div>') +
        (kept.length ? '<h2 class="rm-h">★ For later <span class="faint small">' + kept.length + '</span></h2><ul class="rm-list">' + kept.map(function (x) { return row(c, x); }).join('') + '</ul>' : '') + mine(c) + '<p>' + c.put() + '</p><details class="fine" data-open="cash"><summary>Everybody\'s money</summary>' + money(c) + '</details>';
    }, after: keepOpen,
    on: function (box, c) { box.addEventListener('click', function (e) { var a = e.target.closest('[data-skip]'), b = e.target.closest('[data-star]'), n; if (!a && !b) return; if (a && a.dataset.skip === '0') c.set('no', {}); else { n = Object.assign({}, c.get('no', {})); n[(a ? a.dataset.skip : b.dataset.star)] = 1; c.set('no', n); if (b) { n = Object.assign({}, c.get('star', {})); n[b.dataset.star] = 1; c.set('star', n); } } c.redraw(); }); } });

  // ------------------------------------------------------------------ 8. the group chat
  R.add({ k: 'chat', n: 'Group chat', idea: 'The auction as a conversation. Type a price and a name to bid, or "put up" and a name, as you would in the group chat; every new player comes with a button.', who: 'a league that lives in its group chat', for: ['phone', 'slow', 'new'],
    pic: [[6, 6, 62, 11, 1], [6, 20, 50, 8, 1], [58, 31, 56, 10, 2], [6, 44, 70, 11, 1], [6, 60, 96, 8, 3], [105, 60, 10, 8, 2]],
    draw: function (c) {
      var by = {}; c.S.lots.forEach(function (l) { by[l.id] = l; });
      var F = c.feed(45, function (x) { return x.k !== 'auto' || x.t === c.me || (by[x.l] && c.at(by[x.l])); }).reverse(), last = {}; F.forEach(function (x, i) { if (x.l) last[x.l] = i; });
      return '<div class="rm-chat" data-scr="talk" tabindex="0" role="log" aria-label="The conversation">' + F.map(function (x, i) { var l = by[x.l]; return '<div class="rm-msg' + (x.t === c.me ? ' me' : '') + (x.k === 'sold' ? ' sold' : '') + '">' + x.html + ' <span class="muted small nw">' + c.ago(x.at) + '</span>' + (l && last[x.l] === i ? '<div class="rm-b">' + c.btn(l) + '<span class="small muted">' + c.clk(l) + ' left</span></div>' : '') + '</div>'; }).join('') + '</div>' + say(hint(c)) +
        '<p class="small muted">Also: <button type="button" class="btn sm" data-say3="who is up">who is up</button> <button type="button" class="btn sm" data-say3="next">next to close</button> <button type="button" class="btn sm" data-say3="money">money</button> ' + c.put('put a player up') + '</p><div id="rm-ans" aria-live="polite">' + (c.get('ans') ? answer(c, c.get('ans')) : '') + '</div>';
    },
    after: function (box, c, scr) { var t = U.qs('.rm-chat', box); if (!t) return; var n = c.get('seen'); if (!scr.talk || n !== c.S.log.length) t.scrollTop = t.scrollHeight; c.set('seen', c.S.log.length); },
    on: function (box, c) { box.addEventListener('click', function (e) { var b = e.target.closest('[data-say3]'); if (b) { c.set('ans', b.dataset.say3); c.redraw(); } }); } });
  // what to type, with players it works for right now: one you could bid on who stays up a while, and one nobody has put up
  var LAST = {};
  function hint(c) {
    var w = function (pid) { return LAST[pid] || (LAST[pid] = DP.jumpNorm(c.P(pid).n).split(' ').pop()); }, all = c.avail().concat(c.S.lots.map(function (l) { return l.pid; })).map(w), one = function (pid) { return all.filter(function (x) { return x.indexOf(w(pid)) === 0; }).length === 1; };
    var l = c.lots().reverse().filter(function (x) { return x.by !== c.me && c.can(x) && one(x.pid); })[0], p = c.avail().filter(one)[0];
    return (l ? (c.next(l) / 100).toFixed(1) + ' ' + w(l.pid) + ' · ' : '') + (p ? 'put up ' + w(p) + ' · ' : '') + 'or just talk';
  }
  function answer(c, k) {
    var L = c.lots(); if (k === 'money') return '<div class="card">' + money(c) + '</div>';
    return '<div class="card"><ul class="rm-list">' + (k === 'next' ? L.slice(0, 3) : L).map(function (l) { return row(c, l); }).join('') + '</ul></div>';
  }
  // what somebody typed: a bid ("5.5 hughes", "hughes 5.5"), "put up faber", or talk
  // (false = it went nowhere, and it stays in the box to be put right)
  R.typed = function (c, s) {
    var norm = DP.jumpNorm, m = /^\$?(\d+(?:[.,]\d+)?)m?\s+(?:on\s+|for\s+)?(.+)$/i.exec(s), n = /^(.+?)\s+(?:for\s+|at\s+)?\$?(\d+(?:[.,]\d+)?)m?$/i.exec(s), p = /^(?:put up|nominate|nom)\s+(.+)$/i.exec(s), names = function (L) { return L.slice(0, 4).map(function (x) { return c.P(x).n; }).join(', '); }, find = function (L, q) { q = norm(q).trim(); var H = L.filter(function (pid) { var x = norm(c.P(pid).n); return x === q || (' ' + x).indexOf(' ' + q) >= 0; }), full = H.filter(function (pid) { return (' ' + norm(c.P(pid).n)).slice(-q.length - 1) === ' ' + q; }); return full.length === 1 ? full : H; };   // (a whole last name is meant: "ek" is Eriksson Ek, not Ekblad too)
    if (p) { var A1 = find(c.avail(), p[1]); if (A1.length !== 1) { U.toast(A1.length ? 'Which one: ' + names(A1) + '?' : find(c.S.lots.map(function (l) { return l.pid; }), p[1]).length ? 'He\'s up already' : 'Nobody left by that name'); return false; } return c.act({ type: 'nominate', pid: A1[0], amt: 100 }, c.P(A1[0]).n + ' is up'); }
    var w = /^who(?:'?s| is)? up\??$/i.test(s) ? 'who is up' : /^(?:who(?:'?s| is)? )?next(?: to close)?\??$/i.test(s) ? 'next' : /^(?:who has )?(?:the )?(?:most )?(?:money|cap)(?: left)?\??$/i.test(s) ? 'money' : ''; if (w) { c.set('ans', w); return c.redraw(); }
    var a = m ? [m[1], m[2]] : n ? [n[2], n[1]] : null, up = c.S.lots.map(function (l) { return l.pid; }), hit = a ? find(up, a[1]) : [];
    if (a && hit.length > 1) { U.toast('Which one: ' + names(hit) + '?'); return false; }
    // a bid on somebody who isn't up: never just posted as talk, or you'd think it counted
    if (a && !hit.length) {
      var gone = c.S.done.filter(function (d) { return find([d.pid], a[1]).length; })[0], can = gone ? [] : find(c.avail(), a[1]);
      if (gone || can.length) { U.toast(gone ? 'No bid: ' + c.P(gone.pid).n + ' is sold, to ' + (gone.by === c.me ? 'you' : c.team(gone.by).name) + ' for ' + c.fm(gone.bid) : 'No bid: ' + (can.length > 1 ? 'they aren\'t up yet, ' + names(can) : c.P(can[0]).n + ' isn\'t up yet. To put him up, type "put up" and his name'), 5000); return false; }
      if (/^\$?[\d.,]+m?\s+[^\s\d]+$/i.test(s) || /^[^\s\d]+\s+\$?[\d.,]+m?$/i.test(s)) return c.act({ type: 'chat', text: s }, 'Sent as a message, not a bid: nobody called "' + a[1] + '" is up');
    }
    if (hit.length === 1) { var l = c.S.lots.filter(function (x) { return x.pid === hit[0]; })[0], amt = Math.round(parseFloat(a[0].replace(',', '.')) * 10) * 10; return c.bid(l.id, amt, 1); }
    return c.act({ type: 'chat', text: s });
  };
  document.addEventListener('submit', function (e) { var f = e.target.closest && e.target.closest('[data-say2]'); if (!f || !R.state()) return; e.preventDefault(); var i = U.qs('input', f), s = i.value.trim(); if (!s) return; i.value = ''; if (R.typed(R.c, s) === false && (i = U.qs('.rm [data-say2] input'))) { i.value = s; i.focus({ preventScroll: true }); } });

  // ------------------------------------------------------------------ 9. the league's board
  function board(c) { var T = c.teams().sort(function (a, b) { return (b === c.me) - (a === c.me); }); return '<div class="rm-board" data-scr="bd" tabindex="0" role="region" aria-label="A column per team">' + T.map(function (t) {
        var m = c.money(t); return '<section class="' + (t === c.me ? 'me' : '') + '"><h2>' + c.badge(t) + ' ' + (t === c.me ? 'You' : esc(c.team(t).name)) + '</h2><p class="num"><b>' + c.fm(m.m) + '</b> <span class="small muted">' + m.s + ' open</span></p>' + m.won.map(function (d) { return '<div class="rm-cell won p' + c.pos(d.pid) + '">' + c.nm(d.pid, true) + '<span class="num small">' + c.fm(d.pay) + ' · ' + d.term + 'y</span></div>'; }).join('') + m.leads.map(function (l) { return '<div class="rm-cell p' + c.pos(l.pid) + '">' + c.nm(l.pid, true) + '<span class="num small">' + c.fm(l.bid) + ' · ' + c.clk(l) + '</span>' + (t === c.me ? '' : c.btn(l, true)) + '</div>'; }).join('') + '</section>'; }).join('') + '</div>'; }
  R.add({ k: 'board', n: 'League board', idea: 'A draft board with a column per team: who they won, who they lead on, what they have left. The auction as a story of 14 teams.', who: 'a second screen on the wall, and everybody who watches the others', for: ['tv', 'eve', 'slow'],
    pic: [0, 1, 2, 3, 4, 5, 6, 7, 8].reduce(function (a, i) { return a.concat([[3 + i * 12.8, 3, 11.4, 9, i === 2 ? 2 : 1], [3 + i * 12.8, 14, 11.4, 7], [3 + i * 12.8, 23, 11.4, 7]], i % 2 ? [[3 + i * 12.8, 32, 11.4, 7]] : [], i % 3 ? [] : [[3 + i * 12.8, 41, 11.4, 7], [3 + i * 12.8, 50, 11.4, 7]]); }, []),
    draw: function (c) {
      var L = c.lots();
      return '<div class="rm-next"><b>Closing next</b> ' + L.slice(0, 4).map(function (l) { return '<span class="rm-nx">' + c.clk(l) + ' ' + c.nm(l.pid, true) + ' <span class="nw">' + c.btn(l, true) + (l.by === c.me ? '' : c.more(l)) + '</span></span>'; }).join('') + c.put() + '</div>' + board(c) + '<p class="hint">Solid: won. Dashed: leading for now.</p>';
    } });

  // ------------------------------------------------------------------ 10. the spreadsheet
  var COL = [['ends', 'Left', function (l) { return l.ends; }], ['n', 'Player', function (l, c) { return c.P(l.pid).n; }], ['pos', 'Pos', function (l, c) { return c.pos(l.pid); }], ['age', 'Age', function (l, c) { return c.P(l.pid).age || 0; }], ['bid', 'Bid', function (l) { return l.bid; }], ['by', 'High bid', function (l, c) { return c.team(l.by).name; }], ['nb', 'Bids', function (l) { return l.n || 0; }]];
  function table(c) {
      var k = c.get('sort', 'ends'), d = c.get('dir', '1') === '1' ? 1 : -1, C = COL.filter(function (x) { return x[0] === k; })[0], L = filt(c, c.lots()).sort(function (a, b) { var x = C[2](a, c), y = C[2](b, c); return (x < y ? -1 : x > y ? 1 : 0) * d; }), cur = c.get('cur') || (L[0] || {}).id;
      return '<div class="tbl-wrap rm-sheet" data-scr="sh" data-k="sheet" tabindex="0" role="region" aria-label="Players up. Arrows move, B bids, M another amount, N puts a player up"><table><thead><tr>' + COL.map(function (x) { return '<th' + (x[0] === k ? ' aria-sort="' + (d > 0 ? 'ascending' : 'descending') + '"' : '') + '><button type="button" class="rm-th" data-sortby="' + x[0] + '" data-k="h' + x[0] + '">' + x[1] + (x[0] === k ? (d > 0 ? ' ▲' : ' ▼') : '') + '</button></th>'; }).join('') + '<th><span class="sr-only">Bid</span></th></tr></thead><tbody>' + L.map(function (l) {
        return '<tr class="' + c.at(l) + (l.id === cur ? ' cur' : '') + '" data-row="' + l.id + '"><td>' + c.clk(l) + '</td><td>' + c.nm(l.pid) + ' <span class="small faint">' + esc(c.P(l.pid).nhl || '') + '</span></td><td>' + esc(c.P(l.pid).pos || '') + '</td><td class="num">' + (c.P(l.pid).age || '') + '</td><td class="num"><b>' + c.fm(l.bid) + '</b></td><td>' + c.who(l.by) + (c.at(l) === 'out' ? ' <span class="rm-st small">Outbid</span>' : '') + '</td><td class="num">' + (l.n || 0) + '</td><td class="nw">' + c.btn(l, true) + c.more(l) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  R.add({ k: 'sheet', n: 'Spreadsheet', idea: 'Dense rows, a tap on a heading sorts, and the keyboard does the rest: arrows to move, B to bid, M for another amount, N to put one up.', who: 'somebody who did all of this in Excel until now', for: ['slow', 'eve', 'cm'],
    pic: [[4, 3, 112, 6, 1]].concat([0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return [4, 11 + i * 6.7, 112, 5, i === 2 ? 2 : 0]; })),
    draw: function (c) { return mine(c) + '<div class="rm-line">' + chips(c, 'show', FILT) + c.put() + '</div>' + table(c) + '<h2 class="rm-h">Teams</h2>' + money(c); },
    // the keys work as soon as you're in the room, and again when a window over it is shut: whenever nothing else has them
    tick: function (box) { var a = document.activeElement, e = U.qs('.rm-sheet', box); if (e && (!a || a === document.body) && !U.qs('#modal-bg.open') && !document.querySelector('dialog[open]') && window.matchMedia('(hover: hover)').matches) e.focus({ preventScroll: true }); },
    on: function (box, c) {
      box.addEventListener('click', function (e) { var b = e.target.closest('[data-sortby]'), t = e.target.closest('tr[data-row]'); if (b) { var k = b.dataset.sortby; c.set('dir', c.get('sort', 'ends') === k && c.get('dir', '1') === '1' ? '-1' : '1'); c.set('sort', k); c.redraw(); } else if (t && !e.target.closest('a,button')) { c.set('cur', t.dataset.row); c.redraw(); U.qs('.rm-sheet', box).focus({ preventScroll: true }); } });
      box.addEventListener('keydown', function (e) {
        if (!e.target.closest('.rm-sheet') || e.ctrlKey || e.metaKey || e.altKey) return; var T = U.qsa('tr[data-row]', box), i = T.findIndex(function (t) { return t.classList.contains('cur'); }), k = e.key.toLowerCase(), id = i >= 0 ? T[i].dataset.row : null, q = function (a) { var b = id && U.qs('tr.cur [data-' + a + ']', box); if (b) b.click(); else U.toast('You lead on him already, or he\'s over your money'); };
        if (k === 'arrowdown' || k === 'arrowup') { var n = T[Math.max(0, Math.min(T.length - 1, i + (k === 'arrowdown' ? 1 : -1)))]; if (n) { c.set('cur', n.dataset.row); c.redraw(); var r = U.qs('tr.cur', box); if (r) r.scrollIntoView({ block: 'nearest' }); } } else if (k === 'b') q('bid'); else if (k === 'm') q('more'); else if (k === 'n') { var p = U.qs('[data-put]', box); if (p) p.click(); } else return;
        e.preventDefault(); e.stopPropagation();
      });
    } });

  // ------------------------------------------------------------------ 11. step by step
  R.add({ k: 'steps', n: 'Step by step', idea: 'One question at a time in plain words: what do you need, who is there, what would he cost you, are you sure.', who: 'somebody in their first auction, or who just doesn\'t like auctions', for: ['new', 'phone', 'slow'],
    pic: [[18, 8, 84, 7, 3], [18, 22, 84, 11, 2], [18, 36, 84, 11, 0], [18, 50, 84, 11, 0]],
    draw: function (c) {
      var at = c.get('step', ''), m = c.money(c.me), L = c.lots(), out = L.filter(function (l) { return c.at(l) === 'out'; }), big = function (set, t, s) { return '<button type="button" class="btn rm-step" data-set="' + set + '" data-k="s' + set + '"><b>' + t + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</button>'; }, back = '<p><button type="button" class="btn sm ghost" data-set="step=" data-k="back">← Back to the start</button></p>';
      if (at === 'F' || at === 'D' || at === 'G') { var P = L.filter(function (l) { return c.pos(l.pid) === at && l.by !== c.me && c.can(l); }).slice(0, 5); return back + '<h2 class="rm-q">' + (P.length ? 'These close first. Who do you want?' : 'Nobody you could pay for is up at that position.') + '</h2>' + P.map(function (l) { return '<div class="rm-need"><p><b>' + c.nm(l.pid) + '</b> <span class="small muted">' + c.sub(l.pid) + (c.line(l.pid) ? ', ' + c.line(l.pid) : '') + '</span><br>For <b class="num">' + c.fm(c.next(l)) + '</b> he\'d be yours for ' + c.term(c.next(l)) + ', if nobody goes higher in the next ' + c.clk(l) + '. That leaves you ' + c.fm(m.m - c.next(l)) + '.</p><p class="rm-b">' + c.btn(l) + c.more(l, 'Other amount') + '</p></div>'; }).join('') + '<p>' + c.put('Put up somebody else') + '</p>'; }
      if (at === 'money') return back + '<h2 class="rm-q">What everybody has left</h2>' + money(c);
      if (at === 'mine') return back + '<h2 class="rm-q">Your team so far</h2>' + roster(c, c.me);
      if (at === 'next') return back + '<h2 class="rm-q">These close next</h2><ul class="rm-list">' + L.slice(0, 6).map(function (l) { return row(c, l); }).join('') + '</ul>';
      return '<h2 class="rm-q">You have ' + c.fm(m.m) + ' and ' + c.many(m.s, 'open spot') + '. ' + L.length + ' players are up.</h2>' + out.slice(0, 3).map(function (l) { return '<div class="rm-need out"><p><b>' + esc(c.team(l.by).name) + '</b> outbid you on <b>' + c.nm(l.pid) + '</b>. ' + c.clk(l) + ' left.</p><p class="rm-b">' + c.btn(l) + c.more(l, 'Other amount') + '</p></div>'; }).join('') + '<p class="rm-q2">What do you want to do?</p><div class="rm-steps">' +
        ['F', 'D', 'G'].map(function (p) { var n = L.filter(function (l) { return c.pos(l.pid) === p; }).length; return big('step=' + p, 'Get a ' + { F: 'forward', D: 'defenseman', G: 'goalie' }[p], n + ' up now'); }).join('') + big('step=next', 'See who closes next') + big('step=mine', 'Look at my team', m.won.length + ' won, leading on ' + m.leads.length) + big('step=money', 'See who has money left') + '</div><p>' + c.put('Put a player up') + '</p>';
    } });

  // ------------------------------------------------------------------ 12. the commissioner's desk
  R.add({ k: 'desk', n: 'Commissioner\'s desk', idea: 'How far along it is, who hasn\'t put anybody up, who is running out of room, and the sales to enter in Fantrax with a box to tick.', who: 'the commissioner, who is also bidding', for: ['cm', 'slow'],
    pic: [[4, 4, 26, 12, 2], [33, 4, 26, 12, 2], [62, 4, 26, 12, 2], [91, 4, 25, 12, 2], [4, 20, 54, 48], [62, 20, 54, 22], [62, 46, 54, 22]],
    draw: function (c) {
      var S = c.S, L = c.lots(), T = c.teams(), sold = S.done.filter(function (d) { return !d.ret; }), open = T.reduce(function (a, t) { return a + Math.max(0, c.money(t).s); }, 0), idle = T.filter(function (t) { return (S.tok[t] || 0) >= S.settings.nomPerTeam; }), some = T.filter(function (t) { return (S.tok[t] || 0) > 0 && idle.indexOf(t) < 0; }), ent = c.get('ent', {}), todo = sold.slice().reverse().filter(function (d) { return !ent[d.id]; }), big = function (n, t) { return '<div class="card rm-stat"><b class="num">' + n + '</b><span class="small muted">' + t + '</span></div>'; };
      return '<div class="rm-stats">' + big(sold.length, 'sold') + big(L.length, 'up now') + big(open, 'open spots left') + big(c.fm(T.reduce(function (a, t) { return a + c.money(t).m; }, 0)), 'left in the league') + '</div><div class="grid g2"><div><div class="card"><h2>To enter in Fantrax <span class="faint small">' + todo.length + '</span></h2>' + (todo.length ? '<ul class="list-plain">' + todo.slice(0, 8).map(function (d) { return tick(c, d); }).join('') + '</ul>' + (todo.length > 8 ? '<p class="small muted">and ' + (todo.length - 8) + ' more</p>' : '') : '<p class="muted">All entered.</p>') + '</div><div class="card"><h2>Hasn\'t put anybody up</h2><p>' + (idle.length ? idle.map(function (t) { return c.who(t); }).join(' ') : '<span class="muted">Everybody has somebody up.</span>') + '</p>' + (some.length ? '<h3>Could put up more</h3><p>' + some.map(function (t) { return c.who(t); }).join(' ') + '</p>' : '') + '<p>' + c.put('Put one up yourself') + '</p></div></div>' +
        '<div><div class="card"><h2>Closing next</h2><ul class="rm-list tight">' + L.slice(0, 6).map(function (l) { return row(c, l); }).join('') + '</ul></div>' + (L.filter(function (l) { return c.at(l) === 'out'; }).length ? '<div class="card"><h2>You were outbid</h2><ul class="rm-list tight">' + L.filter(function (l) { return c.at(l) === 'out'; }).slice(0, 5).map(function (l) { return row(c, l); }).join('') + '</ul></div>' : '') + '<div class="card"><h2>Money and spots</h2>' + money(c) + '</div></div></div>';
    },
    on: function (box, c) { box.addEventListener('change', function (e) { var k = e.target.getAttribute('data-ent'); if (!k) return; var o = Object.assign({}, c.get('ent', {})); o[k] = e.target.checked; c.set('ent', o); setTimeout(c.redraw, 350); }); } });

  function tick(c, d) { return '<li><label class="rm-tick"><input type="checkbox" data-ent="' + d.id + '" data-k="e' + d.id + '"> <span>' + c.nm(d.pid) + ' to ' + c.who(d.by) + '<br><span class="small muted">BID, ' + c.fm(d.pay) + ', ' + c.many(d.term, 'year') + (d.pay !== d.bid ? ' (won at ' + c.fm(d.bid) + ', less the hometown discount)' : '') + '</span></span></label></li>'; }
  function desk(c) {
    var D = c.S.done.filter(function (d) { return !d.ret; }), ent = c.get('ent', {}), todo = D.slice().reverse().filter(function (d) { return !ent[d.id]; }), open = c.teams().reduce(function (a, t) { return a + Math.max(0, c.money(t).s); }, 0);
    return '<div class="rb-desk">' + [[D.length, 'sold'], [c.S.lots.length, 'up now'], [open, 'open spots']].map(function (x) { return '<span><b class="num">' + x[0] + '</b><span class="small muted">' + x[1] + '</span></span>'; }).join('') + '</div><h3>To enter in Fantrax <span class="faint small">' + todo.length + '</span></h3><ul class="list-plain">' + todo.slice(0, 12).map(function (d) { return tick(c, d); }).join('') + '</ul>';
  }
  // the same parts, for "Build your room" (rooms-build.js)
  R.kit = { card: card, row: row, mine: mine, out: out, outby: outby, roster: roster, pick: pick, feed: feed, money: money, chat: chat, chips: chips, FILT: FILT, filt: filt, none: none, table: table, board: board, columns: columns, since: since, needs: needs, desk: desk,
    wire: function (box, c) { onPick(box, c); letgo(box, c); R.by.sheet.on(box, c); R.by.desk.on(box, c); } };

  // ------------------------------------------------------------------ 13. the arena
  R.add({ k: 'arena', n: 'Arena', live: 'over days nobody sits in front of a TV.', idea: 'The scoreboard over center ice: one player, one clock, the last sale, who has money. Nothing to press, you can read it from the couch.', who: 'the TV in the room where you all sit', for: ['tv', 'eve'], t: 'live', tasks: ['next', 'rich'],
    pic: [[14, 4, 92, 34, 2], [4, 42, 54, 26, 0], [62, 42, 54, 26, 0]],
    draw: function (c) {
      var L = c.lots(), l = L[0], s = c.feed(1, function (x) { return x.k === 'sold'; })[0];
      return '<div class="rm-arena">' + (l ? '<div class="rm-jumbo"><p class="rm-clock">' + c.clk(l) + '</p><div><p class="rm-name">' + esc(c.P(l.pid).n) + '</p><p>' + c.sub(l.pid) + (c.line(l.pid) ? ' · ' + c.line(l.pid) : '') + '</p></div><p class="rm-price num">' + c.fm(l.bid) + '<small>' + (l.by === c.me ? esc(c.team(l.by).name) : c.tn(l.by)) + '</small></p></div>' : none('Nobody is up')) + '<p class="rm-last">' + (s ? s.html : 'No sale yet') + '</p><div class="grid g2"><div class="card"><h2>Coming up</h2><ol class="rm-line2">' + L.slice(1, 7).map(function (x) { return '<li>' + c.clk(x) + ' <b>' + esc(c.P(x.pid).n) + '</b> <span class="num">' + c.fm(x.bid) + '</span></li>'; }).join('') + '</ol></div><div class="card"><h2>Money left</h2>' + money(c, 7, 'plain') + '</div></div></div>';
    } });
})();
