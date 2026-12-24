/* Dynasty Puck HQ - Start Here: a two-minute tour for GMs who are new to the site. What each part is for and when to
   use it, in the order a week actually goes. Links follow the menu (assets/js/app.js NAV). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  DP.pages = DP.pages || {};

  var STEPS = [
    ['Set up once', 'Thirty seconds and the whole site is about your team.', [
      ['pick', '🧢', 'Pick your team', 'Top right. Every page then highlights your players, your matchup and your cap. Stored on this device only.'],
      ['home', '🏠', 'Dashboard', 'Your week at a glance: this matchup, the to-do list (lineup, IR, pickups), news and what changed since your last visit.'],
      ['mypage', '🛠️', 'My Page', 'Build your own page from more than 60 widgets; keep it on your phone, share the layout with a link.'],
      ['install', '📱', 'Add it to your home screen', 'On a phone: Share → Add to Home Screen (iPhone) or ⋮ → Install app (Android). It opens like an app and keeps working offline with the last data it loaded.']
    ]],
    ['Before the Monday lock', 'Lineups lock for the whole week, so this is the one moment that counts.', [
      ['matchup', '🥊', 'Weekly Matchup', 'Next week\'s opponent: your win chance, the categories up for grabs, and the lineup that beats this team.'],
      ['pickup', '📥', 'Pickup Planner', 'Every free agent with games next week, added to your roster one at a time and scored against your opponent, plus who to move to make room.'],
      ['team', '🧢', 'Team Hub', 'Your roster, the best lineup for the week (games × per-game value), the IR and cap check, and your season so far.']
    ]],
    ['During the week', 'Follow along and spot the next move early.', [
      ['feed', '📣', 'League Feed', 'Everything that happened, on one timeline: trades, moves, line changes, value swings, results. And the best pickups and drops of the season.'],
      ['live', '📺', 'Live Scoreboard', 'Every matchup with live NHL stats, updating during games, and the odds with the rest of the week simulated.'],
      ['form', '🔥', 'Hot & Cold', 'The last 14 days against each player\'s projection: who is running hot, who is cold, and whether it lasts.'],
      ['lines', '🔀', 'Lines & Ice Time', 'Who moved up or down in the lineup, on the power play and in net, and who is getting more minutes.'],
      ['fixtures', '📅', 'Season Grid', 'Every team\'s ' + ((DP.meta || {}).weeks || []).filter(function (w) { return !w.po; }).length + ' weeks on one screen: results so far and projected odds ahead.'],
      ['injuries', '🩹', 'Injuries & Depth', 'The injury report and each NHL team\'s current lines.'],
      ['race', '🏁', 'Playoff Race', 'What this week\'s matchups are worth, which other results help you, who can clinch or be eliminated, and what happens if the teams you pick win.'],
      ['playoffs', '🏆', 'Playoff Picture', 'The projected bracket, and odds by round and through the season.']
    ]],
    ['Trading', 'From "who should I call?" to a link you can send.', [
      ['finder', '🔎', 'Trade Finder', 'Pick a player to get or give: it searches every team for deals that work for both sides.'],
      ['trade', '🔁', 'Trade Machine', '2 to 4 teams, players, picks and cap space: value under different lenses, category impact, cap and odds. Share the link to propose it.'],
      ['values', '💎', 'Trade Value Chart', 'Every player and pick on one dynasty value scale.'],
      ['deadline', '⏳', 'Trade Deadline', 'Countdown, buyers and sellers, rentals, the hometown discount, and which one player would help you most.']
    ]],
    ['The long game', 'Dynasty means next season matters too.', [
      ['cap', '💰', 'Contracts & Cap', 'Every contract, cap space by season (traded cap and IR relief included) and dead cap.'],
      ['offseason', '📅', 'Offseason Planner', 'Your roster season by season: ELC choices, who to keep and at what price, a plan for the auction, and a place to try signings and drops.'],
      ['picks', '🎟️', 'Draft Picks', 'Who gets the top ' + DP.yr(1) + ' picks, who owns every pick and what they are worth.'],
      ['aging', '📉', 'Aging Curves', 'When players peak in each of our categories and how fast they decline, from ten NHL seasons, goalies included.'],
      ['breakout', '🚀', 'Breakout Watch', 'Young players with a bigger role, promotions and production above their projection, and how often similar players broke out.'],
      ['movers', '📈', 'Market Movers', 'Every player\'s dynasty value night by night: risers, fallers and why.'],
      ['windows', '🪟', 'Contention Windows', 'Which teams are built for this season and which for later.']
    ]],
    ['Prospects', 'Find the next star before he graduates.', [
      ['radar', '📡', 'Prospect Radar', 'Every prospect ranked by the model, with this season\'s stats, news and a watchlist of the ones you star.'],
      ['prospects', '🌱', 'Prospects & MNR', 'Minor-league contracts and how close each player is to graduating.'],
      ['draft', '🎯', 'Draft Center', 'The ' + DP.yr(1) + ' class: live public rankings, risers and fallers, reports, and every team\'s picks.'],
      ['mock', '🧪', 'Mock Draft', 'Run your own mock with availability odds for your picks.']
    ]],
    ['For fun', 'Bragging rights, with receipts.', [
      ['weekly', '🗞️', 'The Weekly', 'A written preview of every matchup before the week, the recap after it. Copy either into the chat.'],
      ['power', '⚡', 'Power Rankings', 'Every team ranked each week, with movement and a line on each, every other ranking next to it, and who has had a lucky schedule.'],
      ['rivals', '⚔️', 'Rivalries', 'Any two teams side by side, their meetings, and who has whose number.'],
      ['records', '📚', 'Record Book', 'The season so far as a story in pictures, for the league and for your team. Then the records: best weeks, biggest wins, streaks and badges.'],
      ['grades', '📝', 'GM Report Cards', 'Every GM graded on results, lineup calls, pickups, trades and roster value.']
    ]]
  ];

  // Pages that went into another page or were put away: the name they had -> where that is now (DP.MOVED in app.js)
  var WENT = [['auction', 'Auction War Room'], ['awards', 'Awards & Wrapped'], ['outlook', 'Category Outlook'], ['draftrace', 'Draft Race'], ['elo', 'Elo & Luck'], ['usage', 'Ice Time'], ['leaders', 'Leaderboards', 1], ['adp', 'Market Check', 1],
    ['nhlteams', 'NHL Standings', 1], ['stacks', 'NHL Team Stacks', 1], ['scout', 'Opponent Scouting'], ['punt', 'Punt Planner', 1], ['rankings', 'Rankings Hub'], ['scenarios', 'Scenario Builder'], ['season', 'Season Sim'],
    ['signing', 'Signing Sim'], ['tape', 'Tale of the Tape'], ['path', 'Title Path'], ['moves', 'Transactions'], ['trophies', 'Trophy Case'], ['preview', 'Weekly Preview']];
  DP.WENT = WENT;
  // (a page brought back isn't on the list; one that is a button of another page now is, by itself: DP.PAGE_WAS in app.js. Not the auction room's: the old site had none)
  DP.tourWent = function () { return WENT.filter(function (x) { return !DP.pages[x[0]]; }).concat(Object.keys(DP.PAGE_WAS || {}).filter(function (r) { return !/^auction-/.test(r); }).map(function (r) { return [r, DP.PAGE_WAS[r]]; })); };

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
  function seen() { U.store.set(KEY, { at: look().at || Date.now(), ok: 1 }); if (U.store.get('newsTop', null) !== '*' && DP.NEWS && DP.NEWS[0]) U.store.set('newsTop', DP.NEWS[0][1]); }
  DP.newHere = function () { return !!look().fresh; };   // the first visit on this device was to this version
  DP.newLookDue = function () { var v = look(); return !!(v.at && !v.ok); };
  DP.knewOld = function (days) { var at = look().at; return !!at && (!days || Date.now() - at < days * 864e5); };
  // the five things such a manager notices: in the note, and on Start Here to read again (home: this is the Dashboard itself)
  function fiveThings(me, home) {
    return '<ul class="u-ul small five">' +
      '<li><b>A shorter menu.</b> Pages that answered the same question are one page now. <a href="#/tour?at=went-list">Where did my page go?</a></li>' +
      '<li><b>What needs me today</b> comes first on the ' + (home ? 'Dashboard' : '<a href="#/home">Dashboard</a>') + (me ? '' : ', once your team is picked') + ': your lineup, IR slots, prospects about to graduate.</li>' +
      '<li><b>Tap a player</b> and a small panel opens, with Full page for the rest. You can choose <a href="#/settings?at=set-how">what a tap does</a>.</li>' +
      '<li><b>Tables</b> have buttons for filters and columns. On a phone the CSV download is behind the columns button.</li>' +
      '<li><b>The search box</b> goes anywhere: a player, a team, a page by its old or new name.</li></ul>';
  }
  // the pages this device had starred, in the phone's bar or as its first page, that have another name now
  function movedOn() {
    var had = [].concat(U.store.get('favs', []) || [], U.store.get('tabs', []) || [], U.store.get('startPage', '') || []), out = [];
    DP.tourWent().forEach(function (x) {
      if (had.indexOf(x[0]) < 0) return; var l = DP.linkNow(x[0]), to = DP.pageInfo(U.parseHash(l).route);
      if (to) out.push('<b>' + esc(x[1]) + '</b> is ' + (x[2] ? 'gone, the closest is ' : 'now on ') + '<a href="' + esc(l) + '">' + esc(to[2]) + '</a>');
    });
    return out;
  }
  DP.newLook = function (main, route) {
    if (!DP.newLookDue() || (route !== 'home' && route !== DP.startPage())) return;
    var mv = movedOn(), hd = U.qs('.page-head', main);
    var h = '<div class="callout info" id="newlook"><b>The site has a new look. What\'s different:</b>' + fiveThings(DP.state.team, route === 'home') +
      '<p class="small u-mb0">Your team, favorites and watchlist are all still here.' + (mv.length ? ' From your favorites and tabs: ' + mv.join('; ') + '.' : '') + '</p>' +
      '<p class="u-mts u-mb0"><button type="button" class="btn sm primary" data-act="look-seen">Got it</button> <span class="small muted">You can read this again on <a href="#/tour?at=tour-went">Start Here</a>.</span></p></div>';
    if (hd) hd.insertAdjacentHTML('afterend', h); else main.insertAdjacentHTML('afterbegin', h);
  };
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-act="look-seen"]')) return;
    seen();
    [document].concat(DP.keptPages ? DP.keptPages() : []).forEach(function (d) { var n = d.querySelector('#newlook'); if (n) n.remove(); });
    var h1 = U.qs('#main h1'); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  });
  // an old bookmark or a link from the chat opened the page that took its place: say so, once for each old page
  DP.sayMoved = function (r, route) {
    if (!DP.knewOld()) return;
    var x = DP.tourWent().filter(function (y) { return y[0] === r; })[0], to = DP.pageInfo(route), said = U.store.get('went', []) || [];
    if (!x || !to || said.indexOf(r) >= 0) return;
    U.store.set('went', said.concat(r)); U.toast(x[2] ? x[1] + ' is gone. The closest page is ' + to[2] + '.' : x[1] + ' is part of ' + to[2] + ' now.', 5000);
  };
  DP.tourSteps = STEPS;
  DP.pages.tour = {
    title: 'Start Here',
    render: function (el) {
      var me = DP.state.team;
      U.store.set('tourSeen', true); // the Dashboard's "Start here" nudge stops once the tour has been opened
      var h = '<div class="page-head"><h1>' + DP.ui.icon('tour') + 'Start Here</h1><p class="sub">A two-minute tour: what the site does and when to use each part, in the order a week goes. Everything is optional; use what helps you.</p></div>';
      h += '<div class="callout info">' + (me ? 'You\'re set up as <b>' + esc(U.teamName(me)) + '</b>. Just took it over? <a href="#/team?at=tj-new">Your team on one page</a>. ' : '<b>First:</b> <button class="btn sm" data-pick>Pick your team</button> ') +
        'Search any player, team or page with the box at the top (or press /).' + (DP.knewOld() ? ' <b>Know the site already?</b> <a href="#/tour?at=tour-went">What\'s different</a>, and <a href="#/tour?at=went-list">where each page went</a>.' : '') + '<details class="fine"><summary>Where the numbers come from</summary><p>Fantrax league data and NHL stats refresh every night (the scoreboard is live during games). Projections, values and odds are model estimates, explained on <a href="#/rules">Rules & Methods</a>.</p></details>' +
        (DP.HUBS ? '<details class="fine"><summary>Getting around</summary><p>The menu (More at the bottom of a phone) has ' + DP.HUBS.length + ' sections (' + DP.HUBS.map(function (x) { return esc(x[2]); }).join(', ') + '); inside a section, the tabs across the top of the page switch between its pages.</p></details>' : '') + '</div>';
      // on a phone step 1 is open and the others start as their name and the pages in them; the whole tour was five screens
      h += STEPS.map(function (s) { return [s[0], s[1], s[2].filter(function (x) { return (x[0] !== 'pick' || !me) && (!DP.inSeason || DP.inSeason(x[0])); })]; }).map(function (s, i) {
        var in3 = s[2].slice(0, 3).map(function (x) { return x[2]; }).join(', ') + (s[2].length > 3 ? ' and ' + (s[2].length - 3) + ' more' : '');
        return '<div class="card tour-step"' + (i ? ' data-fold="' + esc(in3) + '"' : '') + '><h2><span class="tour-n">' + (i + 1) + '</span>' + esc(s[0]) + '</h2><div class="hint">' + esc(s[1]) + '</div><div class="tour-grid">' + s[2].map(function (x) {
          var href = x[0] === 'pick' || x[0] === 'install' ? null : '#/' + x[0];
          var inner = '<span class="tour-ic">' + (DP.ui.icon(x[0]) || DP.ui.em(x[1])) + '</span><span><b>' + esc(x[2]) + '</b><span class="small muted">' + esc(x[3]) + '</span></span>';
          var cls = 'tour-item';
          return href ? '<a class="' + cls + '" href="' + href + '">' + inner + '</a>' : x[0] === 'pick' ? '<button class="' + cls + '" data-pick>' + inner + '</button>' : '<div class="' + cls + '">' + inner + '</div>';
        }).join('') + '</div></div>';
      }).join('');
      var went = DP.tourWent();
      if (went.length) h += '<div class="card" id="tour-went" data-fold="Five things to know, and every page with another name or place"><h2>If you knew the site before the new menu</h2>' + fiveThings(me) +
        '<h3 id="went-list">Where did it go?</h3><div class="hint">Old links and favorites still open the right place.</div><ul class="list-plain went">' + went.map(function (x) {
          var l = DP.linkNow(x[0]), to = DP.pageInfo(U.parseHash(l).route);
          return '<li><span>' + esc(x[1]) + '</span><span class="u-right">' + (x[2] ? '<span class="faint">put away, see </span>' : '') + '<a href="' + esc(l) + '">' + esc(to ? to[2] : 'open') + '</a></span></li>';
        }).join('') + '</ul></div>';
      h += '<p class="small muted">Something missing or wrong? Tell the commissioner. The site is rebuilt from the league\'s own data every night.</p>';
      el.innerHTML = h;
      U.qsa('[data-pick]', el).forEach(function (b) { b.addEventListener('click', function () { DP.openPicker(); }); });
    }
  };
})();
