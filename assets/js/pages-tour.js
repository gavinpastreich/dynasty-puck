/* Dynasty Puck HQ - Start Here: a two-minute tour for GMs who are new to the site. What each part is for and when to
   use it, in the order a week actually goes. Links follow the menu (assets/js/app.js NAV). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  DP.pages = DP.pages || {};

  // [step, its line, [[route, what it is for, 1: its own button, not the one its page opens on]]]. A page goes by its name in the menu (DP.pageName); 'pick' and 'install' are things to do
  var STEPS = [
    ['Set up once', 'A minute, and the whole site is about your team.', [
      ['pick', 'Top right. Every page then shows your players, your matchup and your cap. Kept on this device only.'],
      ['yours', 'Ninety color schemes with your NHL club\'s among them, four that are easier to tell apart for color-blind eyes, and the menu and pages the way you want them.'],
      ['install', 'On a phone: Share → Add to Home Screen (iPhone) or ⋮ → Install app (Android). It opens like an app and works offline with the last numbers it loaded.'],
      ['alerts', 'A push before every lineup lock, the calendar for your phone, or a Monday email.', 1]
    ]],
    ['Before the Monday lock', 'Lineups lock for the whole week, so this is the moment that counts.', [
      ['home', 'What needs you today: an empty spot, a player out injured, a prospect about to graduate.'],
      ['matchup', 'Your win chance against this opponent, the categories up for grabs, and the lineup that beats this team.'],
      ['pickup', 'Who helps you next week, who makes room for him, and who is worth keeping for good.'],
      ['schedule', 'Who plays on which night, how many games each NHL team has, and the weeks to plan a goalie for.']
    ]],
    ['During the week', 'Follow along and see the next move coming.', [
      ['live', 'Every matchup during the games, and the odds with the rest of the week played out.'],
      ['injuries', 'Who is hurt, who moved up a line or onto the power play, and who starts in net.'],
      ['standings', 'The table, who to cheer for this week, and every team\'s playoff odds.'],
      ['feed', 'Trades, pickups, line changes and results since you were last here.']
    ]],
    ['Trading', 'From “who should I call?” to a link you can send.', [
      ['finder', 'Pick a player to get or give: it looks through every team for a deal that helps both.'],
      ['trade', 'Is it fair? Two to four teams, players, picks and cap space, and what it does to each. Send the link as your offer.'],
      ['values', 'What every player and pick is worth, whose value moved, and what was paid in past trades.'],
      ['luck', 'Who is running hot or cold, who is just lucky, and which young players are about to break out.'],
      ['cats', 'What your team has too much of, what it lacks, and who fits you.'],
      ['deadline', 'Buyers and sellers, rentals, and the one player who would help you most.']
    ]],
    ['Next season and later', 'In a dynasty league the next summers count too.', [
      ['cap', 'Cap space three seasons out, dead cap, and what each contract is worth.'],
      ['offseason', 'Whose deals are up, who to keep and at what price, and a plan for the auction.'],
      ['radar', 'Every prospect ranked, when yours graduate, and who is free.'],
      ['draft', 'Next summer\'s class, your own list, and draft day itself.'],
      ['picks', 'Who owns every pick, and what it is worth.'],
      ['power', 'How strong every team is, and whether it is built for this year or for later.']
    ]],
    ['For the group chat', 'Bragging rights, with receipts.', [
      ['weekly', 'Every matchup previewed before the week and told after it, ready to copy.'],
      ['records', 'The season so far, the records, any two teams head to head, and a report card for every manager.'],
      ['wjc', 'Your prospects at the World Juniors, game by game.'],
      ['mock', 'Practice the rookie draft with your own picks.']
    ]]
  ];
  var DO = { pick: ['🧢', 'Pick your team'], install: ['📱', 'Add it to your home screen'] };

  // Pages that went into another page or were put away: the name they had -> where that is now (DP.MOVED in app.js)
  var WENT = [['auction', 'Auction War Room'], ['awards', 'Awards & Wrapped'], ['outlook', 'Category Outlook'], ['draftrace', 'Draft Race'], ['elo', 'Elo & Luck', 0, 'The Elo ratings are a block for My Page, "Team ratings from results".'], ['usage', 'Ice Time'], ['leaders', 'Leaderboards', 1], ['adp', 'Market Check', 1],
    ['nhlteams', 'NHL Standings', 1], ['stacks', 'NHL Team Stacks', 1], ['scout', 'Opponent Scouting'], ['punt', 'Punt Planner', 1], ['rankings', 'Rankings Hub'], ['scenarios', 'Scenario Builder'], ['season', 'Season Sim'],
    ['signing', 'Signing Sim'], ['tape', 'Tale of the Tape'], ['path', 'Title Path'], ['moves', 'Transactions'], ['trophies', 'Trophy Case'], ['preview', 'Weekly Preview']];
  DP.WENT = WENT; DP.NEVER_OLD = /^(auction-.*|team-colors|race|yours)$/;   // pages the old site had none of: they never moved
  // (a page brought back isn't on the list; one that is a button of another page now is, by itself: DP.PAGE_WAS in app.js. Not the auction room's, the team colors and the playoff race: the old site had none)
  // The names are the old site's: a page it had under the start of its new name (Settings) or not at all needs no line
  var OLD_SITE = { lines: 'Line & PP Changes' };
  DP.tourWent = function () {
    var now = Object.keys(DP.PAGE_WAS || {}).filter(function (r) { return !DP.NEVER_OLD.test(r) && DP.pageName(r).indexOf(DP.PAGE_WAS[r]); });
    return WENT.filter(function (x) { return !DP.pages[x[0]]; }).concat(now.map(function (r) { return [r, OLD_SITE[r] || DP.PAGE_WAS[r]]; }));
  };
  // what an address opens is called: "Injuries & Lines: ice time" (the page's own name says its first button, not this one)
  function named(l) { var h = U.parseHash(l), n = DP.pageInfo(h.route) ? DP.viewName(h.route, h.q) : ''; return h.route === 'auction-room' ? 'Auction room' : /^auction-/.test(h.route) && !DP.auctionQuiet() ? 'Auction room: ' + n : n; }
  DP.nameAt = named;
  // an older entry under What's new has the names of its day: behind the first of each stands what it is called now. (A lone
  // "Compare" or "Alerts" is a word like any other)
  DP.sayNow = function (s) {
    DP.tourWent().forEach(function (x) {
      var i = /^(Compare|Alerts)$/.test(x[1]) ? -1 : s.search(new RegExp('\\b' + x[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b')), n = i < 0 ? 0 : i + x[1].length;
      if (n) s = s.slice(0, n) + (x[2] ? ' (gone now)' : ' (now ' + named(DP.linkNow(x[0])) + ')') + s.slice(n);
    });
    return s;
  };

  // ------------------------------------------------------------ "what's different", for somebody who used the site before the new menu
  // 'newlook' on this device: { fresh: 1 } first came after the change (never told), or { at: when the note could first be
  // seen, ok: 1 once "Got it" was tapped }. Shown on the page the site opens on, until Got it or for three days; while it
  // shows, Home leaves out "New on the site" and "Start here" (pages-overview.js), so nobody gets two boxes.
  // Test: tools/test/newlook_check.js
  var KEY = 'newlook', DAYS = 3;
  function look() { var v = U.store.get(KEY, null); return v && typeof v === 'object' ? v : {}; }
  DP.noteOld = function () {   // at the start of a visit, before this visit is noted down (pages-me.js)
    var v = look(); if (v.fresh || v.ok) return;
    if (!v.at) U.store.set(KEY, U.store.get('visitAt', null) ? { at: Date.now() } : { fresh: 1 });
    else if (Date.now() - v.at > DAYS * 864e5) seen();
  };
  // read, or shown long enough. The updates it stands for don't come up one by one afterwards
  function seen() { U.store.set(KEY, { at: look().at || Date.now(), ok: 1 }); if (U.store.get('newsTop', null) !== '*' && DP.NEWS && DP.news()[0]) U.store.set('newsTop', DP.news()[0][1]); }
  DP.newHere = function () { return !!look().fresh; };   // the first visit on this device was to this version
  DP.newLookDue = function () { var v = look(); return !!(v.at && !v.ok); };
  DP.knewOld = function (days) { var at = look().at; return !!at && (!days || Date.now() - at < days * 864e5); };
  // the five things such a manager notices: in the note, and on Start Here to read again (home: this is the Dashboard itself)
  function fiveThings(me, home) {
    return '<ul class="u-ul small five">' +
      '<li><b>A shorter menu.</b> Pages that answered the same question are one page now. <a href="#/tour?at=went-list">Where did my page go?</a> The search box knows the old names too.</li>' +
      '<li><b>Your colors.</b> The palette at the top right has 90 color schemes, four for color-blind eyes. <a href="#/yours">Make it yours</a> has the rest.</li>' +
      '<li><b>What needs me today</b> comes first on the ' + (home ? 'Dashboard' : '<a href="#/home">Dashboard</a>') + (me ? '' : ', once your team is picked') + ': your lineup, IR slots, prospects about to graduate.</li>' +
      '<li><b>Tap a player</b> and a small panel opens, with Full page for the rest. You can have <a href="#/settings?at=set-how">the full card</a> back.</li>' +
      '<li><b>Tables</b> have buttons for filters and columns. On a phone the CSV download is behind the columns button.</li></ul>';
  }
  // the pages this device had starred, in the phone's bar or as its first page, that have another name now
  function movedOn() {
    var had = [].concat(U.store.get('favs', []) || [], U.store.get('tabs', []) || [], U.store.get('startPage', '') || []), out = [];
    DP.tourWent().forEach(function (x) {
      if (had.indexOf(x[0]) < 0) return; var l = DP.linkNow(x[0]), to = named(l);
      if (to) out.push('<b>' + esc(x[1]) + '</b> is ' + (x[2] ? 'gone, the closest is ' : 'now on ') + '<a href="' + esc(l) + '">' + esc(to) + '</a>');
    });
    return out;
  }
  DP.newLook = function (main, route) {
    if (!DP.newLookDue() || (route !== 'home' && route !== DP.startPage())) return;
    var mv = movedOn(), hd = U.qs('.page-head', main);
    var h = '<div class="callout info" id="newlook"><b>The site has a new look. What\'s different:</b>' + fiveThings(DP.state.team, route === 'home') +
      '<p class="small u-mb0">Your team, favorites and watchlist are all still here.' + (mv.length ? ' From your favorites and tabs: ' + mv.join('; ') + '.' : '') + '</p>' +
      '<p class="u-mts u-mb0"><button type="button" class="btn sm primary" data-act="look-seen">Got it</button> <button type="button" class="btn sm" data-act="showme">Show me around</button> <span class="small muted">You can read this again on <a href="#/tour?at=tour-went">Start Here</a>.</span></p></div>';
    if (hd) hd.insertAdjacentHTML('afterend', h); else main.insertAdjacentHTML('afterbegin', h);
  };
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-act="look-seen"]')) return;
    seen();
    [document].concat(DP.keptPages ? DP.keptPages() : []).forEach(function (d) { var n = d.querySelector('#newlook'); if (n) n.remove(); });
    var h1 = U.qs('#main h1'); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  });
  // an old bookmark or a link from the chat opened the page that took its place: say so, once for each old page
  DP.sayMoved = function (r) {
    if (!DP.knewOld()) return;
    var x = DP.tourWent().filter(function (y) { return y[0] === r; })[0], to = named(location.hash), said = U.store.get('went', []) || [];
    if (!x || !to || said.indexOf(r) >= 0) return;
    U.store.set('went', said.concat(r)); U.toast(x[2] ? x[1] + ' is gone. The closest page is ' + to + '.' : x[1] + ' is part of ' + to + ' now.' + (x[3] ? ' ' + x[3] : ''), 5000);   // (x[3]: where the other half went)
  };
  // "Show me around": the tour over the real pages (showme.js, a file of its own), and the short film of it. Both are in the menu, on
  // Start Here, and have a link for the chat: #/tour?show=1 and #/tour?film=1
  DP.showAround = function (k) {
    var slow = 0, was = location.hash, late = setTimeout(function () { slow = 1; U.toast('One moment: the tour is on its way', 4000); }, 600);
    DP.loadPart('show', function (ok) {
      clearTimeout(late);
      // it took long, and somebody has gone on to another page or opened a card since: they aren't pulled away from it
      if (ok && slow && (location.hash !== was || U.qs('#modal-bg').classList.contains('open'))) { U.toast('The tour is ready: “Show me around” in the menu starts it', 5000); return; }
      if (ok && DP.showMe) DP.showMe(k); else U.toast('The tour couldn\'t be loaded. Check your connection and try again.', 5000);
    });
  };
  DP.film = function () {
    if (DP.showEnd) DP.showEnd();
    var f = 'assets/film/tour-' + (U.vw() <= 700 ? 'phone' : 'laptop'), m = DP.ui.modal('<h2>Find your way around</h2><video class="film' + (U.vw() <= 700 ? ' tall' : '') + '" controls playsinline preload="metadata" poster="' + f + '.jpg" src="' + f + '.mp4"></video><p class="small muted film-p">There is no sound: the words are in the picture. <a href="' + f + '.mp4" target="_blank" rel="noopener">Open it on its own</a>, or go through the site yourself: <button type="button" class="btn sm" data-act="showme">Show me around</button></p>'), v = U.qs('video', m);
    v.addEventListener('error', function () { if (!v.isConnected) return; v.outerHTML = '<div class="callout warn" role="status">The video can\'t be played here right now. The tour shows the same.</div>'; });
    v.addEventListener('ended', function () { U.store.set('toured', 1); DP.menuDraw(); });
  };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-act="showme"], #nav a[href^="#/tour?show="], #nav a[href^="#/tour?film="]'); if (!a) return;
    if (a.tagName === 'A') {   // the two lines in the menu: from the page somebody is on, not by way of Start Here, so Back and the closed video lead there
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); DP.menuOpen(false); if (/film/.test(a.getAttribute('href'))) { DP.film(); return; }
    }
    if (U.qs('#modal-bg').classList.contains('open')) { DP.ui.closeModal(); setTimeout(DP.showAround, 120); } else DP.showAround();   // (the step back that closing a dialog makes comes first)
  });
  DP.tourSteps = STEPS;
  DP.pages.tour = {
    title: 'Start Here',
    render: function (el, at) {
      var me = DP.state.team, q = (at && at.q) || {};
      if (q.show || q.film) { try { history.replaceState(history.state, '', '#/tour'); } catch (e) { /* it opens all the same */ } setTimeout(q.show ? DP.showAround : DP.film, 0); }
      U.store.set('tourSeen', true); // the Dashboard's "Start here" nudge stops once the tour has been opened
      var h = '<div class="page-head"><h1>' + DP.ui.icon('tour') + 'Start Here</h1><p class="sub">What the site answers that Fantrax doesn\'t: the league\'s year first, then each page in the order a week goes. Everything is optional; use what helps you.</p></div>';
      h += '<div class="tour-two"><button type="button" class="btn primary" data-act="showme">' + DP.ui.icon('pointer') + 'Show me around</button><a class="btn" href="#/tour?film=1">' + DP.ui.icon('play') + 'Watch the video</a><a class="btn ghost" href="assets/Dynasty-Puck-HQ-Guide.pdf" target="_blank" rel="noopener">' + DP.ui.icon('download') + 'League guide (PDF)</a><span class="small muted">A tour over the real pages, a short film of it, or something to print.</span></div>';
      if (!DP.auctionQuiet()) h += '<p class="small">' + DP.ui.icon('gavel') + ' The auction room has a tour of its own: <a href="#/auction-room?show=1">Show me around the auction room</a>. You bid in a practice auction as you go, and nothing counts.</p>';
      h += '<div class="callout info">' + (me ? 'You\'re set up as <b>' + esc(U.teamName(me)) + '</b>. Just took it over? <a href="#/team?at=tj-new">Your team on one page</a>. ' : '<b>First:</b> <button class="btn sm" data-pick>Pick your team</button> ') +
        'Search any player, team or page with the box at the top (or press /).' + (DP.knewOld() ? ' <b>Know the site already?</b> <a href="#/tour?at=tour-went">What\'s different</a>, and <a href="#/tour?at=went-list">where each page went</a>.' : '') + '<details class="fine"><summary>Where the numbers come from</summary><p>Fantrax league data and NHL stats refresh every night (the scoreboard is live during games). Projections, values and odds are model estimates, explained on <a href="#/rules?view=methods">Rules & Methods</a>.</p></details>' +
        (DP.HUBS ? '<details class="fine"><summary>Getting around</summary><p>The menu (More at the bottom of a phone) has ' + DP.HUBS.length + ' sections (' + DP.HUBS.map(function (x) { return esc(x[2]); }).join(', ') + '); inside a section, the tabs across the top of the page switch between its pages.</p><p>Too long, or in the wrong order? <button type="button" class="btn sm" data-act="menu-edit">Change the menu</button></p></details>' : '') + '</div>';
      h += DP.leagueYearHtml ? DP.leagueYearHtml() : '';
      // on a phone step 1 is open and the others start as their name and the pages in them; the whole tour was five screens
      h += STEPS.map(function (s) { return [s[0], s[1], s[2].filter(function (x) { return (x[0] !== 'pick' || !me) && (DO[x[0]] || DP.inSeason(x[0])); }).map(function (x) { return [x[0], (DO[x[0]] || [''])[0], DO[x[0]] ? DO[x[0]][1] : DP.pageName(x[0]), x[1], x[2]]; })]; }).map(function (s, i) {
        var in3 = s[2].slice(0, 3).map(function (x) { return x[2]; }).join(', ') + (s[2].length > 3 ? ' and ' + (s[2].length - 3) + ' more' : '');
        return '<div class="card tour-step"' + (i ? ' data-fold="' + esc(in3) + '"' : '') + '><h2><span class="tour-n">' + (i + 1) + '</span>' + esc(s[0]) + '</h2><div class="hint">' + esc(s[1]) + '</div><div class="tour-grid">' + s[2].map(function (x) {
          var href = DO[x[0]] ? null : '#/' + (x[4] ? x[0] : DP.pageFront(x[0]));
          var inner = '<span class="tour-ic">' + (DP.ui.icon(x[0]) || DP.ui.em(x[1])) + '</span><span><b>' + esc(x[2]) + '</b><span class="small muted">' + esc(x[3]) + '</span></span>';
          var cls = 'tour-item';
          return href ? '<a class="' + cls + '" href="' + href + '">' + inner + '</a>' : x[0] === 'pick' ? '<button class="' + cls + '" data-pick>' + inner + '</button>' : '<div class="' + cls + '" id="tour-' + x[0] + '">' + inner + '</div>';
        }).join('') + '</div></div>';
      }).join('');
      var went = DP.tourWent();   // (for good: the league asked to keep it, December 24, 2026)
      if (went.length) h += '<div class="card" id="tour-went" data-fold="Five things to know, and every page with another name or place"><h2>If you knew the site before the new menu</h2>' + fiveThings(me) +
        '<h3 id="went-list">Where did it go?</h3><div class="hint">Old links and favorites still open the right place.</div><ul class="list-plain went">' + went.slice().sort(function (a, b) { return a[1].toLowerCase() < b[1].toLowerCase() ? -1 : 1; }).map(function (x) {
          var l = DP.linkNow(x[0]);
          return '<li><span>' + esc(x[1]) + '</span><span class="u-right">' + (x[2] ? '<span class="faint">put away, see </span>' : '') + '<a href="' + esc(l) + '">' + esc(named(l) || 'open') + '</a></span></li>';
        }).join('') + '</ul></div>';
      h += '<p class="small muted">Something missing or wrong? “Something wrong here?” at the bottom of every page writes the message for you. The site is rebuilt from the league\'s own data every night.</p>';
      el.innerHTML = h;
      U.qsa('[data-pick]', el).forEach(function (b) { b.addEventListener('click', function () { DP.openPicker(); }); });
    }
  };
})();
