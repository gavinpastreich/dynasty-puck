/* Dynasty Puck HQ - "Show me around": a tour over the real pages, from the left menu (menu.js, 'x:show'), Start Here and the link
   #/tour?show=1. A small box says what each section of the menu is for and what every page in it does; what it talks about is
   ringed, the rest is dimmed. The box is never the only way on: the ringed tabs and menu lines can be clicked, and the tour goes
   along. It takes its pages from the menu itself (DP.NAV), so a page that moves moves here too; a page without a line in FOR
   below is caught by the check. The short film shows the same tour (tools/guide/build_video.js tour).
   The box, the rings, the keys and the ways on are DP.showTour(T), and the auction room's own tour (auction-tour.js) is another T with the same.
   On the published site this file loads with the first tour (index.html, part "show").
   How it works: docs/BUILD_NOTES.md "Show me around". Test: tools/test/showme_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  // the sections of the menu, by their key in DP.HUBS: the line under the heading. One without a line here isn't in the tour
  // (the auction room has a guide of its own)
  var SEC = {
    home: 'Where the day starts.',
    myteam: 'Everything about your roster, and about anybody else\'s.',
    week: 'The matchup you\'re in, and what to do before the lineups lock.',
    players: 'Look anybody up.',
    trades: 'From “who should I call?” to an offer you can send.',
    league: 'How the whole league is doing.',
    prospects: 'The long game: who is coming, and when.',
    about: 'How the league and the site work.',
    auctionroom: 'Where the summer\'s auction takes place. Practice in it any time.'   // (where the menu has it: DP.auctionQuiet)
  };
  // what every page in the menu is for, by the first address of its tab (DP.menuKey)
  var FOR = {
    home: 'What needs you today, your week so far, your news.',
    feed: 'Trades, pickups, line changes, results: what you missed.',
    mypage: 'A page of your own, from the blocks you pick.',
    team: 'Roster, strategy and the weeks ahead. For every team.',
    cap: 'Cap space three seasons out, dead cap, every contract.',
    offseason: 'Whose deals are up, who to keep, and at what price.',
    'auction-plan': 'Your own list and budget for the summer\'s auction.',   // (here while the auction room isn't in the menu: app.js)
    live: 'Every matchup during the games, with the odds.',
    matchup: 'Your chance to win, the close categories, your best lineup.',
    pickup: 'Who helps you next week, who for good, who makes room.',
    calendar: 'Who plays which night, and when to plan for a goalie.',
    weekly: 'The week told before and after, ready for the group chat.',
    players: 'Every player, who was best so far, two side by side.',
    form: 'Who is hot, who is just lucky, who is about to break out.',
    injuries: 'Who is hurt, who moved up, who gets the ice time.',
    trade: 'Is it fair, does the cap allow it, whom does it help?',
    finder: 'Finds the deals that help both teams.',
    values: 'What everybody is worth, and what past trades paid.',
    picks: 'Who owns which draft pick, and what it is worth.',
    deadline: 'Buyers, sellers, rentals, and who would help you most.',
    standings: 'The table, who to cheer for, everybody\'s playoff odds.',
    power: 'How strong each team is, now and in the years to come.',
    cats: 'What your team has too much of, and what it lacks.',
    records: 'This season, the records, rivalries and report cards.',
    radar: 'Every prospect ranked, who is rising, who graduates when.',
    draft: 'Next summer\'s class, your own list, and draft day.',
    'draft-room': 'Where the minor league draft takes place, live.',
    mock: 'Practice the rookie draft with your own picks.',
    wjc: 'Your prospects at the tournament, game by game.',
    tour: 'This tour, the video, and a normal week step by step.',
    yours: 'Colors, the menu, your first page, the player\'s card.',
    settings: 'How the site behaves, and a reminder before the lock.',
    rules: 'The league\'s rules, and how every number is made.',
    commish: 'Every roster checked against the rules.',
    'auction-room': 'Everybody who is up, the clocks, your bids.',
    'auction-setup': 'Try it against made-up managers, or sign in.',
    'auction-calls': 'Who you keep and for how long, before it opens.',
    'auction-market': 'Who is still in the pool, and who has money left.',
    'auction-board': 'The whole auction on a TV or a second screen.',
    'auction-teams': 'Every team\'s roster, open spots and cap space.',
    'auction-results': 'Who won whom, for how much and how long.',
    'auction-rules': 'The auction\'s rules in plain words.',
    'auction-admin': 'The commissioner\'s tools.',
    'try-rooms': 'Put the room together the way you like it.'
  };
  // the same where the season is over (no lineup left to set) and the page says something else by then, until the next season's first week is there
  var SEC2 = { week: 'The season\'s weeks to look back on, and who is unowned.' };
  var FOR2 = {
    home: 'What needs you today, how the season ended, your news.',
    live: 'Every matchup of the season, with its score.',
    matchup: 'Any two teams in any week, category by category.',
    pickup: 'Who is unowned, by next season\'s projection.',
    calendar: 'Who played which night, week by week.',
    standings: 'How the season ended, and how far everybody got.',
    draft: 'This summer\'s class, your own list, and draft day.'
  };
  DP.showFor = { sections: SEC, pages: FOR, sections2: SEC2, pages2: FOR2 };
  function says(k, now, over) { return DP.E.lockWeek() === null && over[k] || now[k] || ''; }

  // a section's pages as the menu lists them: [key, name]
  function pagesOf(h) {
    var had = {};
    return DP.NAV[DP.HUBS.indexOf(h)][1].filter(function (p) { var k = DP.menuKey(p[0]); if (had[k] || !DP.inSeason(p[0])) return false; return had[k] = 1; }).map(function (p) { var k = DP.menuKey(p[0]); return [k, DP.pageName(k)]; });
  }
  var small = function () { return U.vw() <= 860; };   // (the menu is behind a button: app.css)
  var one = function (q) { return U.qsa(q).filter(function (e) { return e.getClientRects().length; })[0]; };
  // a team to ask the search box about: not yours, and one whose name has two words
  function other() { var t = DP.meta.gms.map(function (g) { return g.code; }).filter(function (t) { return t !== DP.state.team && / [A-Z][a-z]+$/.test(U.teamName(t)); })[0]; return t ? U.teamName(t).split(' ').pop() : ''; }

  // the steps: [k, name in the list, page it stands on (r), heading, text, what is ringed (at), what of it can be clicked (live), pages (L)]
  function make() {
    var hubs = DP.HUBS.filter(function (h) { return SEC[h[0]]; }), me = DP.state.team, S = [], num = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][hubs.length] || hubs.length;
    S.push({ k: 'hello', n: 'Welcome', r: 'home', h: 'Let me show you around',
      t: 'The whole site in two or three minutes, on the real pages. Go on with Next' + (small() ? '' : ' or the arrow keys') + ', and leave whenever you like.' + (me ? '' : ' Pick your team first and it shows your own players.'), team: !me });
    S.push({ k: 'menu', n: 'The menu', r: 'home', h: 'The menu', menu: true, live: !small(),
      t: small() ? '“More” at the bottom right opens it. Everything is in these ' + num + ' sections. A section\'s pages are also the tabs across the top.'
        : 'Everything is in these ' + num + ' sections. Click one and its pages open under it; the same pages are the tabs across the top.',
      at: function () { return small() ? [U.qs('#nav'), one('#tabbar [data-act="menu"]')] : [U.qs('#famtabs .tabs1'), U.qs('#nav')]; } });
    hubs.forEach(function (h, i) {
      var L = pagesOf(h); if (!L.length) return;
      S.push({ k: h[0], n: h[2], r: DP.pageFront(L[0][0]), h: h[2], t: says(h[0], SEC, SEC2) + (i ? '' : ' ' + (small() ? 'Tap' : 'Click') + ' a line to see its page.'), L: L, live: true, page: true,
        at: function () { var here = U.qs('#nav .hub.here'); return [small() ? null : [here, here && here.nextElementSibling], U.qs('#famtabs .tabs1')]; } });
    });
    S.push({ k: 'card', n: 'A player\'s card', r: 'players', h: (small() ? 'Tap' : 'Click') + ' any player\'s name', card: true,
      t: 'His card opens: what he is worth, his contract, his season. “Full page” has all the rest.',
      at: function () { return [one('#modal-bg.open .modal')]; } });
    var o = other();
    S.push({ k: 'search', n: 'The search box', r: 'home', h: 'Ask the search box', t: 'A player, a team or a page. Or a question: ' + (o ? '“cap space ' + esc(o) + '” or ' : '') + '“when do lineups lock”.' + (small() ? '' : ' The / key brings you there from any page.'),
      at: function () { return [one('.top .search') || one('#gsearch')]; } });
    S.push({ k: 'yours', n: 'Make it yours', r: 'yours', h: 'Make it yours',
      t: 'The palette<span class="sr-only"> button at the top right</span> has ' + DP.LOOKS.reduce(function (n, g) { return n + g[2].length; }, DP.SCHEMES.length + DP.CLEAR.length) + ' color schemes, ' + (DP.CLEAR.length < 10 ? ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][DP.CLEAR.length] : DP.CLEAR.length) + ' for color-blind eyes. The star next to a page\'s name puts it at the top of the menu. This page has the rest.',
      at: function () { return [one('#main .pg-star'), U.qs('#themebtn')]; } });
    S.push({ k: 'bye', n: 'The end', r: 'home', h: 'That\'s the tour', t: 'It stays in the menu, next to the video and the league guide. Lineups, pickups and trades are still made in Fantrax: this site tells you which ones are worth it.', last: true,
      x: '<button type="button" class="btn sm" data-a="film">Watch the video</button> <a class="btn sm" href="assets/Dynasty-Puck-HQ-Guide.pdf" target="_blank" rel="noopener">League guide (PDF)</a>' });
    return S;
  }

  // the site's tour: what the engine below asks of a tour
  var nav0 = 0, SITE = {
    make: make, bye: '“Show me around” stays in the menu, whenever you want it',
    start: function () { nav0 = U.qs('#nav').scrollTop; },
    leave: function (s) { if (!s.card) card(false); },   // (before the next step's page is asked for)
    enter: function (s) { if (small()) DP.menuOpen(!!s.menu); inMenu(s); if (s.card) card(true); },   // the page is there
    end: function () { card(false); if (small()) DP.menuOpen(false); U.store.set('toured', 1); U.store.set('tourSeen', true); DP.menuDraw(); U.qs('#nav').scrollTop = nav0; }   // (from now on its lines stand further down in the menu)
  };
  DP.showMe = function (k) { DP.showTour(SITE, k); };   // k: a step to start at

  // ------------------------------------------------------------ the engine: one tour at a time, T. Beside make, enter, leave, end and bye (above) a tour can have
  //   ready()       is its page drawn?
  //   room: true    it stays on one page (the auction room), whose address may change what stands behind the "?"; the box leaves what is ringed free, on
  //                 a phone too, and gets out of the way of a window the reader opens
  // and a step:     done() -> true once the reader has done what it asks for (s.did), t as a function (the words as it stands then), x (a line of buttons),
  //                 tip (the line beside a window the reader opened)
  var root = null, T = null, S = [], at = 0, sub = null, want = '', here = true, timer = 0, drawn = '', turn = 0, first = null, wide = null, moved = false, land = false, said = '', ringed = [], FOCUS = 'select, input, summary, button:not(:disabled), a[href]';
  function is(r) { return (T.room ? location.hash.split('?')[0] : location.hash) === '#/' + r; }
  DP.showTour = function (tour, k) {
    if (root) stop(true);
    T = tour; if (T.start) T.start(); S = T.make(); at = Math.max(0, S.map(function (s) { return s.k; }).indexOf(k)); sub = null; moved = false; first = document.activeElement; wide = small();
    root = document.createElement('div'); root.id = 'showme'; root.innerHTML = '<svg aria-hidden="true"><path class="shm-d"/><path class="shm-c"/></svg><i class="shm-r"></i><i class="shm-r"></i><section role="dialog" aria-modal="true" aria-labelledby="shm-h"></section>';
    document.body.appendChild(root); document.body.classList.add('showing');
    root.addEventListener('click', onClick); root.addEventListener('change', onPick);
    window.addEventListener('keydown', onKey, true); window.addEventListener('hashchange', onMove); document.addEventListener('click', onRing, true);
    window.addEventListener('scroll', place, { passive: true }); window.addEventListener('resize', onSize); timer = setInterval(place, 120);
    go(at);
  };
  DP.showEnd = function () { if (root) stop(true); };
  DP.showStep = function () { return root ? S[at].k + (sub ? ':' + sub : '') : null; };

  function card(on) {   // a player's card for the step that shows one. Without a step of its own in the browser's history: Back leaves the tour, not the card
    var open = U.qs('#modal-bg').classList.contains('open');
    if (!on) { if (open) ui.closeModal(true); return; }
    if (open) return;
    var me = DP.state.team, P = DP.E.P.filter(function (p) { return p.gm && (!me || p.gm === me) && !p.G && p.r && p.ct !== 'MNR'; }).sort(function (a, b) { return b.DV - a.DV; })[0], f = ui.onModal;
    ui.onModal = null; try { if (P) DP.quickView(P.id); } finally { ui.onModal = f; }
  }

  // the sections, or the one it talks about, in sight in the menu: under somebody's own stars, or in a low window, they began below its edge
  function inMenu(s) {
    var n = U.qs('#nav'), a = U.qs(s.menu ? '#nav .hub' : '#nav .hub.here'), e = s.menu ? U.qsa('#nav .hub').pop() : a && a.nextElementSibling; if (small() && !s.menu) return;
    if (!a || !s.menu && !s.page) { n.scrollTop = 0; return; }
    var t = a.offsetTop - 34, y = e ? e.offsetTop + e.offsetHeight + 14 - n.clientHeight : 0; if (small() || n.scrollTop > t) n.scrollTop = t; else if (n.scrollTop < y) n.scrollTop = Math.min(t, y);
  }

  // step i, with one of its pages (key) open
  function go(i, key) {
    var s = S[i], r = key ? DP.pageFront(key) : s.r, my = ++turn; at = i; sub = key || null; want = r; drawn = '';
    if (T.leave) T.leave(s);
    here = is(r); if (here) { if (!key && !T.room) window.scrollTo(0, 0); } else if (moved) location.replace('#/' + r); else { moved = true; location.hash = '#/' + r; }   // (one step in the browser's history for the whole tour: Back leads to where it was started)
    draw();
    // once the page is there: its menu, its card, and the box takes the keyboard (the page's heading had it for a moment)
    var ms = 0; (function ready() {
      if (!root || my !== turn) return;
      if ((!here || !(T.ready ? T.ready() : U.qs('#main .foot'))) && ms < 9000) { ms += 80; setTimeout(ready, 80); return; }
      T.enter(s); if (T.room) draw();   // (its words are about what is there now)
      place(); focus(T.room); if (key) U.say(DP.pageName(key) + ' is open behind this box');   // (for somebody who can't see it change)
      setTimeout(function () { if (root && my === turn) { place(); focus(); } }, 90);
    })();
  }
  function focus(now) { var h = root && (sub && U.qs('li .on', root) || U.qs('#shm-h', root)); if (h && (now || !root.contains(document.activeElement)) && !root.hidden) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } } }

  function say(s, k) { return typeof s[k] === 'function' ? s[k]() : s[k]; }
  function draw() {
    if (T.room) said = say(S[at], 'h') + say(S[at], 't');
    var s = S[at], b = U.qs('section', root), had = b.contains(document.activeElement) && document.activeElement.dataset.k || '', todo = s.done && !s.did;
    b.className = 'shm-b' + (s.L ? ' many' : '') + (T.room ? ' room' : ''); if (s.done) b.removeAttribute('aria-modal'); else b.setAttribute('aria-modal', 'true');
    b.innerHTML = '<div class="shm-t"><label><span class="sr-only">Go to a part of the tour</span><select>' + S.map(function (x, i) { return '<option value="' + i + '"' + (i === at ? ' selected' : '') + '>' + (i + 1) + ' of ' + S.length + ': ' + esc(x.n) + '</option>'; }).join('') + '</select></label><button type="button" class="btn sm ghost" data-a="end">End tour</button></div>' +
      '<h2 id="shm-h" tabindex="-1" aria-describedby="shm-t">' + (s.L ? (ui.icon(s.k) || '') + ' ' : '') + esc(say(s, 'h')) + '</h2><p id="shm-t">' + say(s, 't') + '</p>' +   // (s.t is the tour's own text)
      (s.L ? '<ul>' + s.L.map(function (x, i) { var on = sub ? x[0] === sub : !i; return '<li><button type="button" data-a="page" data-k="' + esc(x[0]) + '"' + (on ? ' class="on" aria-current="true"' : '') + '><b>' + esc(x[1]) + '</b> <span>' + esc(says(x[0], FOR, FOR2)) + '</span></button></li>'; }).join('') + '</ul>' : '') +
      (s.x ? '<p class="shm-x">' + s.x + '</p>' : '') +
      '<div class="shm-f"><button type="button" class="btn" data-a="back"' + (at ? '' : ' disabled') + '>Back</button>' + (s.team ? '<button type="button" class="btn" data-a="team">Pick your team</button>' : '') + '<button type="button" class="btn' + (todo ? '' : ' primary') + '" data-a="' + (s.last ? 'done">Done' : 'next">' + (todo ? 'Skip' : at || T.room ? 'Next' : 'Start')) + '</button></div>' +
      '<i class="shm-p" aria-hidden="true"><i style="width:' + Math.round(100 * (at + 1) / S.length) + '%"></i></i>' + (T.room ? '<p class="shm-m">' + (s.tip ? s.tip() : 'Close this to go on with the tour.') + '</p>' : '');
    var f = had && U.qs('[data-k="' + had + '"]', b); if (f) f.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ the rings, the dim part and the box, wherever the page is by now
  function rect(e, W, H) {
    if (Array.isArray(e)) return e.map(function (x) { return rect(x, W, H); }).filter(Boolean).reduce(function (a, b) { return a ? { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) } : b; }, null);
    if (!e || !e.isConnected || !e.getClientRects().length) return null;
    var r = e.getBoundingClientRect(), l = Math.max(3, r.left - 4), t = Math.max(3, r.top - 4), x = Math.min(W - 3, r.right + 4), y = Math.min(H - 3, r.bottom + 4);
    return x - l > 8 && y - t > 8 ? { l: l, t: t, r: x, b: y } : null;
  }
  function hole(r) { var k = 10; return 'M' + (r.l + k) + ' ' + r.t + 'H' + (r.r - k) + 'Q' + r.r + ' ' + r.t + ' ' + r.r + ' ' + (r.t + k) + 'V' + (r.b - k) + 'Q' + r.r + ' ' + r.b + ' ' + (r.r - k) + ' ' + r.b + 'H' + (r.l + k) + 'Q' + r.l + ' ' + r.b + ' ' + r.l + ' ' + (r.b - k) + 'V' + (r.t + k) + 'Q' + r.l + ' ' + r.t + ' ' + (r.l + k) + ' ' + r.t + 'Z'; }
  function rings(R, W, H, live, pg) {
    var all = 'M0 0H' + W + 'V' + H + 'H0Z', q = U.qsa('path', root); U.qs('svg', root).setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    q[0].setAttribute('d', pg ? all + hole(pg) + (R[1] ? hole(R[0]) : '') : all + R.map(hole).join(''));   // (a section's page isn't dimmed at all, and its tabs are on it)
    q[1].setAttribute('d', all + (live ? R.map(hole).join('') : ''));
    U.qsa('.shm-r', root).forEach(function (x, i) { var r = R[i]; x.hidden = !r; if (r) x.style.cssText = 'left:' + r.l + 'px;top:' + r.t + 'px;width:' + (r.r - r.l) + 'px;height:' + (r.b - r.t) + 'px'; });
  }
  // a tour in one room: the page moves under it (a bid came in, a line above went), the reader presses things, and may open a window
  function inRoom() {
    var s = S[at], W = document.documentElement.clientWidth, H = window.innerHeight, b = U.qs('section', root), win = U.qs('#modal-bg.open .modal'), M = win && rect(win, W, H), VV = window.visualViewport, V = VV ? Math.min(H, VV.offsetTop + VV.height) : H;
    if (s.done && !s.did && s.done()) { s.did = land = true; draw(); drawn = ''; if (T.did) T.did(s); }
    else if (said !== say(s, 'h') + say(s, 't')) { draw(); if (inRing().indexOf(document.activeElement) < 0) focus(); }   // (what it says about a price, or who leads, isn't so any more; the button that was pressed may be gone)
    if (land && !M) { land = false; focus(true); }
    var R = M ? [] : (s.at ? s.at() : []).map(function (e) { return rect(e, W, H); }).filter(Boolean), key = JSON.stringify([at, s.did, W, H, V, R, M, b.offsetHeight]); if (key === drawn) return;
    if (M && !b.classList.contains('mini')) { var old = U.qs('#toast'); if (old) old.style.display = 'none'; }   // (a message from before lay over his window)
    b.classList.toggle('mini', !!M); b.style.maxWidth = b.style.width = '';
    var w, h, x, y, seen = true, clamp = function (v, most) { return Math.min(most, Math.max(10, v)); };
    if (M) {   // his window has the floor: one line under it (above a phone's keyboard), else beside it, over it, or not at all
      b.style.width = M.r - M.l - 8 + 'px'; h = b.offsetHeight; x = M.l + 4;
      if (M.b + 6 + h <= V - 6) y = M.b + 6; else if (W - M.r >= 214) { b.style.width = Math.min(300, W - M.r - 24) + 'px'; x = M.r + 12; y = clamp(M.t + 60, H - b.offsetHeight - 10); } else if (M.t - h - 6 >= 6) y = M.t - h - 6; else seen = false;
      U.qs('svg', root).style.display = 'none'; U.qsa('.shm-r', root).forEach(function (r) { r.hidden = true; });
    } else {
      var m = R[0], one = W <= 700, side = one && H <= 480 && m ? Math.max(m.l, W - m.r) - 24 : 0;
      if (side >= 270) { b.style.maxWidth = side + 'px'; one = false; }   // (a low, narrow window, a browser at 200%: beside a card in the other column)
      w = b.offsetWidth; h = b.offsetHeight; var mid = (W - w) / 2, low = T.floor ? T.floor(H) : H, L = one ? [[mid, low - h - 8], [mid, H - h - 8], [mid, 8]]
        : !m ? [[mid, clamp((H - h) * 0.4, H - h - 10)]] : [[m.r + 18, clamp(m.t, H - h - 12)], [clamp(m.l, W - w - 12), m.b + 14], [m.l - w - 18, clamp(m.t, H - h - 12)], [clamp(m.l, W - w - 12), m.t - h - 14], [W - w - 22, H - h - 22], [22, H - h - 22], [W - w - 22, 10], [22, 10]];
      var ok = L.filter(function (p) { return p[0] >= 4 && p[1] >= 6 && p[0] + w <= W - 4 && p[1] + h <= H - 4 && !R.some(function (r) { return p[0] < r.r + 6 && p[0] + w > r.l - 6 && p[1] < r.b + 6 && p[1] + h > r.t - 6; }); })[0];
      // no such place (a long list on a phone): the box at the bottom, and the ring ends where it begins
      if (!ok) { ok = one ? L[1] : [clamp(W - w - 22, W), H - h - 12]; R = R.map(function (r) { return r.b > ok[1] - 8 && r.r > ok[0] - 8 ? { l: r.l, t: r.t, r: r.r, b: ok[1] - 8 } : r; }).filter(function (r) { return r.b - r.t > 24; }); }
      x = ok[0]; y = ok[1]; U.qs('svg', root).style.display = ''; rings(R, W, H, s.live);
    }
    ringed = R; drawn = JSON.stringify([at, s.did, W, H, V, M ? [] : (s.at ? s.at() : []).map(function (e) { return rect(e, W, H); }).filter(Boolean), M, b.offsetHeight]);
    b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px'; b.style.visibility = seen ? 'visible' : 'hidden';
  }
  // what can be pressed in the ringed part, for the keyboard
  function inRing() {
    var s = S[at]; if (!T.room || !s.live || !s.at) return [];
    return [].concat.apply([], s.at().map(function (e) { return Array.isArray(e) ? e : [e]; })).filter(Boolean).reduce(function (o, e) { return o.concat(e.matches(FOCUS) ? e : U.qsa(FOCUS, e)); }, []).filter(function (e) { var r = e.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return r.width && ringed.some(function (z) { return x > z.l && x < z.r && y > z.t && y < z.b; }); });
  }
  function place() {
    if (!root) return;
    var pick = U.qs('#picker-bg').classList.contains('open') || !!U.qs('dialog.ask'); if (root.hidden !== pick) { root.hidden = pick; if (!pick) { drawn = ''; if (!T.room) { redo(); return; } } } if (pick) return;   // (the team is being picked: the tour waits, and knows it afterwards)
    if (T.room) { inRoom(); return; }
    var s = S[at], W = document.documentElement.clientWidth, H = window.innerHeight, b = U.qs('section', root), R = (s.at ? s.at() : []).map(function (e) { return rect(e, W, H); }).filter(Boolean), pg = s.page && rect(U.qs('#main').parentNode, W, H);
    var key = JSON.stringify([at, sub, W, H, R, pg, b.offsetHeight]); if (key === drawn) return; drawn = key;
    if (small() && s.menu && R[1] && R[0].r > R[1].l) R[0].b = R[1].t - 6;   // (a very narrow phone: the menu reaches over “More”, and where two holes meet it would be dim again)
    rings(R, W, H, s.live, pg);
    // the box: on a phone at the bottom (above the bar where “More” is), or at the top when that is where the ring is; else beside what is ringed, or in the
    // corner. A page's tabs are never under it: the list is as long as there is room below them (--room). Low: a phone held sideways, a browser zoomed far in
    // (flat: so low that its buttons are all in one line, app.css)
    var low = H <= 480, flat = H <= 300, top = small() && s.menu && R[1], side = !R[0] ? 999 : s.card ? R[0].l - 24 : s.menu && small() ? W - R[0].r - 34 : low && s.page && R[1] ? W - R[0].r - 44 : 999;
    root.style.setProperty('--room', s.page && R.length ? Math.max(flat ? 90 : 186, H - R[R.length - 1].b - (flat ? 12 : small() ? 18 : 34)) + 'px' : '');
    b.style.maxWidth = !flat && low || W > 700 && side >= 300 ? Math.max(290, side) + 'px' : '';
    var w = b.offsetWidth, h = b.offsetHeight, m = R[R.length - 1], x, y, hit = function (x, y) { return x < 10 || y < 10 || x + w > W - 10 || y + h > H - 10 || R.some(function (r) { return x < r.r + 8 && x + w > r.l - 8 && y < r.b + 8 && y + h > r.t - 8; }); };
    if (low ? s.page && small() : W <= 700) { x = (W - w) / 2; y = top ? top.t - h - 6 : m && !s.card && (m.t + m.b) / 2 > H * 0.6 ? 10 : H - h - (low ? 8 : 10); }
    else if (!m && !s.page) { x = (W - w) / 2; y = Math.min(H - h - 8, Math.max(20, (H - h) * 0.4)); }
    else {
      var cy = m ? Math.max(12, Math.min(H - h - 12, m.t)) : 0, L = (s.page ? [] : top ? [[R[0].r + 24, top.t - h - 12]] : [[m.r + 24, s.menu ? R[0].b + 24 : cy], [Math.min(W - w - 12, Math.max(12, m.r - w)), m.b + 14], [m.l - w - 14, cy]]).concat([[W - w - 22, H - h - 22], [22, H - h - 22]]), ok = L.filter(function (p) { return !hit(p[0], p[1]); })[0] || L[L.length - 2];
      x = ok[0]; y = ok[1];
    }
    // low, and still over a ring: where it covers the least of them, narrower if that helps
    if (low && !s.page && !s.card && R.length && hit(x, y)) {
      var best = null, was = b.style.maxWidth, over = function (r, x, y) { return Math.max(0, Math.min(r.r, x + w) - Math.max(r.l, x)) * Math.max(0, Math.min(r.b, y + h) - Math.max(r.t, y)) / ((r.r - r.l) * (r.b - r.t)); };
      (flat ? [was] : [was, '284px', '264px']).forEach(function (mw) {
        b.style.maxWidth = mw; w = b.offsetWidth; h = b.offsetHeight; var X = [8, W - w - 8], Y = [8, H - h - 8]; R.forEach(function (r) { X.push(r.r + 7, r.l - w - 7); Y.push(r.b + 7, r.t - h - 7); });
        X.forEach(function (x) { Y.forEach(function (y) { if (x < 8 || y < 8 || x + w > W - 8 || y + h > H - 8) return; var c = R.reduce(function (a, r) { return a + over(r, x, y); }, 0); if (!best || c < best.c - 0.01) best = { c: c, x: x, y: y, mw: mw }; }); });
      });
      b.style.maxWidth = best ? best.mw : was; if (best) { x = best.x; y = best.y; }
    }
    b.style.left = Math.round(Math.max(8, x)) + 'px'; b.style.top = Math.round(Math.max(8, y)) + 'px'; b.style.visibility = 'visible';
  }
  function redo() { var k = S[at].k, was = {}; S.forEach(function (s) { was[s.k] = s.did; }); S = T.make(); S.forEach(function (s) { s.did = was[s.k]; }); go(Math.max(0, S.map(function (s) { return s.k; }).indexOf(k)), sub); }
  function onSize() { if (small() !== wide) { wide = small(); redo(); } else place(); }

  // ------------------------------------------------------------ the ways on
  function step(d) { var i = at + d; if (i < 0) return; if (i >= S.length) stop(); else go(i); }
  function onClick(e) {
    e.stopPropagation();   // (the site's own listeners: a click beside the phone's menu closes it)
    var b = e.target.closest('[data-a]'), a = b && b.dataset.a; if (!a) { if (!e.target.closest('section')) focus(); return; }
    if (a === 'next') step(1); else if (a === 'back') step(-1); else if (a === 'end' || a === 'done') stop();
    else if (a === 'page') go(at, b.dataset.k);
    else if (a === 'team') { DP.openPicker(); place(); }
    else if (a === 'film') DP.film();
    else if (T.press) T.press(a);
  }
  function onPick(e) { if (e.target.tagName === 'SELECT') go(+e.target.value); }
  function onKey(e) {   // before the site's own keys (/, Ctrl+K, Escape for a dialog)
    if (!root || root.hidden) return; var t = e.target, inside = root.contains(t), more = inRing();
    if (T.room && (U.qs('#modal-bg.open') || more.indexOf(t) >= 0 && !/^(Escape|Tab)$/.test(e.key))) return;   // (a window the reader opened, or a button he was asked to press)
    if (t.tagName === 'SELECT' && !e.ctrlKey && !e.metaKey && !/^(Escape|Tab)$/.test(e.key)) return;   // (the list of steps: its keys are the site's, where an arrow opens a list instead of picking at once: app.js)
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); stop(); }
    else if (e.key === 'Tab') {
      var F = U.qsa('select, button:not(:disabled), a[href]', U.qs('section', root)), i = F.indexOf(document.activeElement);
      if (more.length) { F = more.concat(F); i = F.indexOf(document.activeElement); e.preventDefault(); F[i < 0 ? e.shiftKey ? F.length - 1 : 0 : (i + (e.shiftKey ? F.length - 1 : 1)) % F.length].focus(); return; }
      if (!inside || (e.shiftKey ? i <= 0 : i === F.length - 1)) { e.preventDefault(); F[e.shiftKey ? F.length - 1 : 0].focus(); }
    } else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !(inside && t.matches('button, a')))) { e.preventDefault(); if (!e.repeat && !S[at].last) step(1); else if (e.key === 'Enter' && !e.repeat) stop(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) step(-1); }
  }
  // a click on a ringed tab or a line of the menu: the tour goes there itself (the link would add a step to the browser's history)
  function onRing(e) {
    if (!root || root.hidden || root.contains(e.target)) return;
    var a = e.target.closest('a[href^="#/"]'), r = a && DP.menuKey(a.getAttribute('href').slice(2).split('?')[0]), i = r && !/^#\/tour\?/.test(a.getAttribute('href')) ? stepOf(r) : -1;   // (“Watch the video”, “Where did it go?”: they do what they say, and the tour ends)
    if (i >= 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); go(i, r); }
  }
  function stepOf(r) { return S.map(function (s) { return !!s.L && s.L.some(function (x) { return x[0] === r; }); }).indexOf(true); }
  // the address changed: to the page that was asked for, or away from it (Back in the browser), which ends the tour
  function onMove() { if (!root) return; if (is(want)) here = true; else stop(true); }   // (the site draws the page first: app.js listens from the start)
  function stop(quiet) {
    var s = S[at]; if (!root) return;
    clearInterval(timer); root.remove(); root = null; turn++; document.body.classList.remove('showing');
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('hashchange', onMove); document.removeEventListener('click', onRing, true); window.removeEventListener('scroll', place); window.removeEventListener('resize', onSize);
    T.end(s, quiet);
    if (quiet) return;
    if (!s.last && T.bye) U.toast(T.bye, 3500);
    var f = first && first !== document.body && first.isConnected && first.getClientRects().length && !first.closest('#nav') ? first : U.qs('#main h1') || U.qs('#main'); if (f.tagName === 'H1') f.setAttribute('tabindex', '-1'); try { f.focus({ preventScroll: true }); } catch (e) { /* gone */ }
  }
})();
