/* Dynasty Puck HQ - app shell: router, navigation, team picker, global search, theme. Loaded last. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var vw = U.vw || function () { return window.innerWidth || 1200; };   // (a slow connection can get an older util.js from the saved copy)
  DP.state = { team: U.store.get('team', null) };
  if (DP.state.team && DP.meta && !DP.meta.gms.some(function (g) { return g.code === DP.state.team; })) DP.state.team = null;

  // every page as [route, icon, name] (the old menu groups, kept as the page registry: search, favorites, My Page
  // and the phone bar read it through DP.NAV / DP.pageInfo)
  var PAGES = [
    ['Overview', [['home', '🏠', 'Dashboard'], ['mypage', '🛠️', 'My Page'], ['team', '🧢', 'Team Hub'], ['live', '📺', 'Live Scoreboard'], ['weekly', '🗞️', 'The Weekly'], ['standings', '📊', 'Standings'], ['race', '🏁', 'Playoff Race'], ['playoffs', '🏆', 'Playoff Picture']]],
    ['Players', [['players', '📋', 'Players'], ['rater', '⭐', 'Player Rater'], ['breakout', '🚀', 'Breakout Watch'], ['fa', '🛒', 'Free Agents'], ['pickup', '📥', 'Pickup Planner'], ['form', '🔥', 'Hot & Cold'], ['movers', '📈', 'Market Movers'], ['luck', '🎰', 'Buy Low / Sell High'], ['compare', '⚖️', 'Compare'], ['injuries', '🩹', 'Injuries & Depth'], ['lines', '🔀', 'Lines & Ice Time']]],
    ['Trades', [['deadline', '⏳', 'Trade Deadline'], ['trade', '🔁', 'Trade Machine'], ['finder', '🔎', 'Trade Finder'], ['values', '💎', 'Trade Value Chart'], ['history', '📜', 'Trade History'], ['picks', '🎟️', 'Draft Picks']]],
    ['Models & Sims', [['matchup', '🥊', 'Weekly Matchup'], ['scorecard', '🧮', 'Model Scorecard'], ['aging', '📉', 'Aging Curves']]],
    ['League', [['feed', '📣', 'League Feed'], ['power', '⚡', 'Power Rankings'], ['rivals', '⚔️', 'Rivalries'], ['records', '📚', 'Record Book'], ['grades', '📝', 'GM Report Cards'], ['cats', '🧩', 'Category Insights'], ['windows', '🪟', 'Contention Windows']]],
    ['Cap & Contracts', [['cap', '💰', 'Contracts & Cap'], ['offseason', '📅', 'Offseason Planner']]],
    ['Prospects', [['radar', '📡', 'Prospect Radar'], ['prospects', '🌱', 'Prospects & MNR'], ['wjc', '🌍', 'World Juniors'], ['draft', '🎯', 'Draft Center'], ['draft-room', '🎯', 'Draft room'], ['mock', '🧪', 'Mock Draft']]],
    ['Schedule', [['calendar', '📆', 'Weekly Calendar'], ['fixtures', '📅', 'Season Grid'], ['schedule', '🗓️', 'Schedule Tools']]],
    ['Rules & help', [['tour', '👋', 'Start Here'], ['alerts', '🔔', 'Alerts'], ['commish', '🧑‍⚖️', 'Commissioner Checks'], ['rules', '📖', 'Rules & Methods'], ['data', '🗂️', 'Data & Updates'], ['yours', '🎨', 'Make it yours'], ['settings', '⚙️', 'Settings'], ['team-colors', '🎨', 'Team colors'], ['styleguide', '🎨', 'Style guide'], ['try-cards', '🃏', 'Player cards']]]
  ];
  // the prospective fantasy app: only when its scripts are loaded (hidden since 2026-12-22: tools/app-server/apppage.js)
  if (DP.FX) PAGES.push(['Fantasy app', [['app', '🏟️', 'League home (app)'], ['app-team', '🧢', 'My team (app)'], ['app-match', '🥊', 'Matchup (app)'], ['app-news', '📰', 'News (app)'], ['app-players', '📋', 'Players (app)'], ['app-trades', '🔁', 'Trades (app)'], ['app-league', '📊', 'Standings (app)'], ['app-season', '🏆', 'Season playout & playoffs (app)'], ['app-moves', '🧾', 'League activity (app)'], ['app-msgs', '💬', 'Messages (app)'], ['app-off', '📅', 'Offseason Center'], ['app-auction', '🔨', 'Auction room'], ['app-draft', '🎯', 'Draft room'], ['app-commish', '🧑‍⚖️', 'Commissioner (app)'], ['app-cmtools', '🛠️', 'Commissioner tools (app)'], ['app-lab', '🧪', 'Rules lab (app)'], ['app-sched', '📅', 'Schedule maker (app)'], ['app-rules', '📜', 'Rulebook (app)'], ['app-plan', '🧭', 'Fantrax vs our app'], ['app-net', '🌐', 'Shared league (app)']]]);
  PAGES.push(['Auction room', [['auction-room', '🔨', 'Room'], ['auction-plan', '📋', 'My plan'], ['auction-calls', '✍️', 'Contract calls'], ['auction-market', '💹', 'Market'], ['auction-board', '📺', 'Board for a second screen'], ['auction-log', '📜', 'Bid history'], ['auction-results', '🏆', 'Results'], ['auction-recap', '🎬', 'How it went'], ['auction-teams', '🧾', 'Teams & cap'], ['auction-rules', '📖', 'Auction rules'], ['auction-admin', '🧑‍⚖️', 'Commissioner'], ['auction-setup', '🔑', 'Practice & sign in'], ['try-rooms', '🧪', 'Build your room']]]);
  var PG = {}; PAGES.forEach(function (g) { g[1].forEach(function (x) { PG[x[0]] = x; }); });
  // The menu: eight hubs. Each hub's pages share a row of tabs at the top. [key, icon, name, [[tab, [routes], name in the menu]]]
  // A page made of several (docs/BUILD_NOTES.md "One page, one row of buttons") lists its buttons instead of routes:
  //   ['Free agents', [['pickup', 'For next week'], ['fa', 'For good', function () { return !lockToCome(); }]], 'Free Agents']
  // each [address, what the button says, when() it is the one that opens]. The menu and the tabs show the page once, by its
  // name (the third part; without one the tab's), and open the first button. The buttons are one row under the tabs, for all
  // of its pages; an address can be a view of a page ('schedule?tab=goalie'). In PAGES such a page keeps the name it had: the
  // search finds it by that, and shows it as "Schedule: goalies". Its heading is '<h1>' + DP.pageHead('fa') + '</h1>'
  var HUBS = [
    ['home', '🏠', 'Home', [['Dashboard', ['home']], ['League Feed', ['feed']], ['My Page', ['mypage']]]],
    ['myteam', '🧢', 'My Team', [['Team Hub', ['team']], ['Contracts & Cap', ['cap']], ['Offseason', ['offseason']]]],
    ['week', '📺', 'This Week', [['Live', ['live']], ['Matchup', ['matchup']],
      ['Free agents', [['pickup', 'For next week'], ['fa', 'For good', function () { return DP.E.lockWeek() === null; }]], 'Free Agents'],   // (for good once no lineup can be set any more this season)
      ['Schedule', [['calendar', 'My week'], ['schedule', 'NHL games'], ['schedule?tab=goalie', 'Goalies'], ['schedule?tab=opp', 'Opponents'], ['fixtures', 'The league\'s season']]], ['The Weekly', ['weekly']]]],
    ['players', '📋', 'Players', [['Players', [['players', 'All players'], ['rater', 'Best so far'], ['compare', 'Compare']]],
      ['Buy or sell', [['form', 'Hot & cold'], ['luck', 'Buy low, sell high'], ['breakout', 'Breakouts']], 'Buy or Sell'],
      ['Injuries & lines', [['injuries', 'Injuries'], ['lines?view=moves', 'Line changes'], ['lines?view=ice', 'Ice time']], 'Injuries & Lines']]],
    ['trades', '🔁', 'Trades', [['Trade Machine', ['trade']], ['Trade Finder', ['finder']], ['Values', [['values', 'Values'], ['movers', 'What moved'], ['history', 'Past trades']], 'Trade Values'], ['Draft picks', ['picks']], ['Deadline', ['deadline']]]],
    ['league', '📊', 'League', [['Standings', [['standings', 'Table'], ['race', 'This week\'s race'], ['playoffs', 'Playoff odds']]], ['Power', [['power', 'Ranking'], ['windows', 'This year or later']], 'Power Rankings'], ['Categories', ['cats']],
      ['History', [['records?view=review', 'This season'], ['records', 'Records'], ['rivals', 'Rivalries'], ['grades', 'Report cards']], 'League History']]],
    ['prospects', '🌱', 'Prospects', [['Prospects', [['radar', 'Stock watch'], ['radar?tab=rank', 'Rankings'], ['prospects', 'Graduation'], ['prospects?tab=pipes', 'Teams'], ['radar?tab=news', 'News'], ['radar?tab=watch', 'Watchlist']]], ['Draft', [['draft', 'Next class'], ['draft?tab=day', 'Draft day'], ['draft?tab=news', 'News'], ['draft?tab=league', 'Past drafts'], ['draft?tab=later', 'Later classes']], 'Draft Center'], ['Mock Draft', ['mock']], ['World Juniors', ['wjc']]]],
    ['about', 'ℹ️', 'Rules & help', [['Start Here', ['tour']], ['Make it yours', ['yours']], ['Settings & Alerts', [['settings', 'Settings'], ['alerts', 'Alerts']]],
      ['Rules & Methods', [['rules', 'League rules'], ['rules?view=methods', 'How the numbers are made'], ['data', 'Data & updates'], ['scorecard', 'How good are the odds?'], ['aging', 'Aging curves']]], ['Commissioner', ['commish']], ['Style guide', ['styleguide']], ['Player cards', ['try-cards']], ['Team colors', ['team-colors']]]],
    // a prototype of a fantasy app for the league (fx-*.js): separate from HQ, sandboxed on this device
    ['fxapp', '🏟️', 'Potential fantasy app replacement', [['Home', ['app']], ['My team', ['app-team']], ['Matchup', ['app-match']], ['News', ['app-news']], ['Players', ['app-players']], ['Trades', ['app-trades']], ['Standings', ['app-league']], ['Season & playoffs', ['app-season']], ['Activity', ['app-moves']], ['Messages', ['app-msgs']], ['Offseason', ['app-off', 'app-auction', 'app-draft']], ['Commissioner', ['app-commish', 'app-cmtools', 'app-lab', 'app-sched']], ['Rulebook', ['app-rules']], ['Shared league', ['app-net']], ['Fantrax vs ours', ['app-plan']]], 'prototype'],
    // the league's own live auction (pages-auctionroom.js + auction-core.js, served by tools/auction-server): replaces CouchManagers
    ['auctionroom', '🔨', 'Auction room', [['Room', ['auction-room']], ['Practice & sign in', ['auction-setup']], ['My plan', ['auction-plan']], ['Contract calls', ['auction-calls']], ['Market', ['auction-market']], ['Board', ['auction-board']], ['Teams & cap', ['auction-teams']], ['Results', [['auction-results', 'Who won whom'], ['auction-recap', 'How it went'], ['auction-log', 'Every bid']]], ['Rules', ['auction-rules']], ['Commissioner', ['auction-admin']], ['Build your room', ['try-rooms']]], 'new']
  ];
  // Pages that were put away or went into another page (docs/wip/staging-pages.md). Their old addresses (links in chats,
  // bookmarks, favorites, the phone bar) open the new place (the first time, a short message says so to
  // somebody who knew the old menu: DP.sayMoved): old route -> function of the old link's
  // query (and argument) giving [route, query, argument], with the parts that still mean something there. `at` in a
  // query is the id of the card to open and bring into view; it is taken out of the address again (see render)
  DP.MOVED = {
    auction: function (q) { return ['offseason', { tab: 'auction', team: q.team }]; },
    signing: function (q) { return ['offseason', { tab: 'try', team: q.team }]; },
    stacks: function () { return ['schedule']; },
    leaders: function () { return ['players']; },
    nhlteams: function () { return ['schedule', { tab: 'opp' }]; },
    adp: function () { return ['values']; },
    punt: function (q) { return ['cats', { view: 'mine', team: q.team }]; },
    scout: function (q) { return ['matchup', { a: q.team, w: q.w }]; },
    moves: function (q) { return ['feed', { view: 'moves', team: q.team }]; },
    preview: function (q) { return ['weekly', { w: q.w || 'next' }]; },
    usage: function (q) { return ['lines', { view: 'ice', sort: q.sort, owner: q.owner, age: q.age }]; },
    shots: function (q) { return ['luck', { k: q.k === 'G' ? 'G' : undefined }]; },
    trophies: function () { return ['records', { view: 'review', at: 'rb-badges' }]; },
    awards: function (q) { return ['records', { view: 'review', team: q.team }]; },
    tape: function (q) { return ['rivals', { a: q.a, b: q.b }]; },
    draftrace: function () { return ['picks', { at: 'p-race' }]; },
    outlook: function (q) { return ['cats', { v: 'next', w: q.w }]; },
    rankings: function () { return ['power', { at: 'pw-all' }]; },
    elo: function () { return ['power', { at: 'pw-luck' }]; },
    season: function (q) { return ['playoffs', q.n || q.po || q.noise ? { n: q.n, po: q.po, noise: q.noise, at: 'po-again' } : {}]; },
    scenarios: function (q) { return ['race', { f: q.f, at: 'rc-whatif' }]; },
    path: function (q) { return ['deadline', { team: q.team, n: q.n, at: 'dl-path' }]; }
  };
  // parts of a page that went to another page, by the page's own address: gives the new place, or null when the rest stays
  DP.MOVED_PART = {
    rules: function (q) { return q.view === 'sources' ? ['data', { at: 'data-sources' }] : null; },
    prospects: function (q) { return q.tab === 'rank' ? ['radar', { tab: 'rank', scope: q.team }] : null; },
    records: function (q) { return q.view === 'badges' ? ['records', { view: 'review', at: 'rb-badges' }] : null; },
    // (its tabs were the classes by year: c27, b2028, nhl26. No address names one now, so a saved one lasts)
    draft: function (q) {
      var t = q.tab || '', y = /^b\d{4}$/.test(t) ? +t.slice(1) : 0, n = DP.E.Y0 + 1, past = /^nhl/.test(t) || y && y < n;
      return past ? ['draft', { tab: 'league', d: 'nhl' }] : t === 'c27' || y === n ? ['draft', { w: q.w }] : y ? ['draft', { tab: 'later', y: y }] : null;
    },
    cap: function (q) { return q.view === 'summer' ? ['offseason', { tab: 'dec', team: q.team }] : null; },
    schedule: function (q) { return q.tab === 'stream' ? ['pickup', { w: q.w }] : q.tab === 'sos' ? ['fixtures', { at: 'fx-starts' }] : null; }
  };
  // Pages put away whole: their code is in assets/js/parked/, not loaded. index.html lists the files: with a page's
  // script line back in there, the page is in the menu again and its line in DP.MOVED is no longer used.
  // [route, icon, name, hub, tab]
  var PARKED = [
    ['stacks', '🧱', 'NHL Team Stacks', 'players', 'Injuries & lines'], ['leaders', '🥇', 'Leaderboards', 'players', 'Players'], ['nhlteams', '🏒', 'NHL Standings', 'week', 'Schedule'],
    ['adp', '🏷️', 'Market Check', 'trades', 'Values'], ['punt', '🎯', 'Punt Planner', 'league', 'Categories'], ['shots', '🎯', 'Shot Quality', 'players', 'Buy or sell']
  ];
  PARKED.forEach(function (x) {
    if (!(DP.pages || {})[x[0]]) return;
    PG[x[0]] = [x[0], x[1], x[2]];
    HUBS.forEach(function (h) { if (h[0] === x[3]) { var t = h[3].filter(function (y) { return y[0] === x[4]; })[0]; if (t) t[1].push(x[0]); else h[3].push([x[4], [x[0]]]); } });
  });
  // pages that live on as a part of another page, for the search (jump.js): old route -> what that part is called now
  DP.SPOTS = {
    signing: 'Signing Sim', auction: 'Auction plan: budgets, prices and targets',
    scout: 'Opponent Scouting', outlook: 'Category Outlook (next week)', moves: 'Transactions: pickups and drops', preview: 'Weekly Preview: next week', usage: 'Ice Time', trophies: 'Trophy Case: badges', awards: 'Season in review: the year in pictures', tape: 'Tale of the Tape: two teams side by side', draftrace: 'Draft Race: who gets the top picks', rankings: 'Every ranking side by side', elo: 'Schedule luck', season: 'Season Sim', scenarios: 'What if these teams win?', path: 'Which one player would help most?'
  };
  // a page put away: its old name still finds the page that took its place
  DP.OLD_NAMES = {}; PARKED.forEach(function (x) { DP.OLD_NAMES[x[0]] = x[2]; });
  function movedTo(r, q, arg) { if (r in {}) return null; var f = DP.MOVED[r], g = DP.MOVED_PART[r]; return f && !(DP.pages || {})[r] ? f(q || {}, arg) : g ? g(q || {}, arg) : null; }
  // where an old link inside the site (an earlier update in the list, say) goes now: 'moves?team=SPG' -> '#/feed?view=moves&team=SPG'
  DP.linkNow = function (l) { var h = U.parseHash('#/' + l), m = movedTo(h.route, h.q, h.arg); return m ? U.hash(m[0], m[2] || null, m[1]) : '#/' + l; };
  DP.routeNow = function (r) { var m = movedTo(r); return m ? m[0] : r; };   // where a page saved under its old name is now
  // a saved list of pages: old names become the pages they are now, each once
  function nowList(a) { var o = []; (a || []).forEach(function (r) { r = DP.routeNow(r); if (o.indexOf(r) < 0) o.push(r); }); return o; }
  DP.nowList = nowList;
  if (DP.AUC_LINK.test(U.parseHash(location.hash).route)) U.store.set('aur_link', 1);   // (somebody sent this device a link to the auction room: DP.auctionQuiet)
  // the draft room, by the same rule (DP.draftQuiet): after the Draft Center, once it may be seen
  if (!DP.STAGING && U.parseHash(location.hash).route === 'draft-room') U.store.set('dr_link', 1);   // (the preview shows it to everybody, and what it keeps goes along to the live site once: util.js)
  if (!DP.draftQuiet()) HUBS.forEach(function (h) { if (h[0] === 'prospects') h[3].splice(h[3].findIndex(function (t) { return t[0] === 'Draft'; }) + 1, 0, ['Draft room', ['draft-room']]); });
  if (DP.auctionQuiet()) HUBS = HUBS.filter(function (h) { if (h[0] === 'myteam') h[3].push(['My plan', ['auction-plan']]); return h[0] !== 'auctionroom'; });
  if (!DP.FX) {
    HUBS = HUBS.filter(function (h) { return h[0] !== 'fxapp'; });
    DP.NEWS = (DP.NEWS || []).filter(function (x) { return !/^(App:|Preview: a fantasy app)/.test(x[1]); });
  }
  DP.HUBS = HUBS;
  var HUB_OF = {}, TAB_OF = {};
  var rt = function (a) { return a.split(/[?\/]/)[0]; }, low = function (s) { return /^(.[A-Z]|I\b)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); };
  DP.JOINED = [];   // the pages made of several: { name, tab, b: [[address, label, when]], r: their routes }
  DP.PAGE_WAS = {};   // route -> the name it had as a page of its own
  HUBS.forEach(function (h) {
    h[3].forEach(function (t) {
      if (typeof t[1][0] !== 'string') {
        var J = t.J = { name: t[2] || t[0], tab: t, b: t[1].map(function (b) { return typeof b === 'string' ? [b, PG[b][2]] : b; }), r: [] }; DP.JOINED.push(J);   // (a string: a page brought back, PARKED)
        J.b.forEach(function (b) { if (J.r.indexOf(rt(b[0])) < 0) J.r.push(rt(b[0])); });
        t[1] = J.r;
        // the first one is the page itself, the others go by its name and their button
        J.r.forEach(function (r, i) {
          var b = J.b.filter(function (x) { return x[0] === r; })[0] || J.b.filter(function (x) { return rt(x[0]) === r; })[0], n = i ? J.name + ': ' + low(b[1]) : J.name;
          if (PG[r][2] !== n) DP.PAGE_WAS[r] = PG[r][2]; PG[r] = [r, PG[r][1], n];
        });
      }
      t[1].forEach(function (r) { HUB_OF[r] = h; TAB_OF[r] = t; });
    });
  });
  HUB_OF.player = HUB_OF.players; // a player's page sits under Players
  function joined(r) { return TAB_OF[r] && TAB_OF[r].J || null; }
  // the button an address belongs to: of its page's, the one that names most of what the address has
  function button(r, q) {
    var J = joined(r), best = null, n = -1; if (!J) return null;
    J.b.forEach(function (b) { if (rt(b[0]) !== r) return; var a = U.parseHash('#/' + b[0]).q, k = Object.keys(a); if (k.length > n && k.every(function (x) { return String((q || {})[x]) === a[x]; })) { best = b; n = k.length; } });
    return best || J.b.filter(function (b) { return rt(b[0]) === r; })[0];
  }
  // the buttons there now, and the one the menu opens
  function buttons(J, cur) { return J.b.filter(function (b) { return rt(b[0]) === cur || DP.inSeason(rt(b[0])); }); }
  function front(J) { var L = buttons(J); return (L.filter(function (b) { return b[2] && b[2](); })[0] || L[0] || J.b[0])[0]; }
  // a page's heading: the name in the menu, with its picture. An address's own name: "Schedule: goalies"
  DP.pageHead = function (r) { var J = joined(r); return ui.icon(J ? J.r[0] : r) + esc(DP.pageName(r)); };
  DP.pageName = function (r) { var J = joined(r), i = pageInfo(r); return J ? J.name : i ? i[2] : ''; };
  // every name a page goes by on screen: the menu's, its tab's, its buttons' (the league guide may use any: tools/guide, moved_check.js)
  DP.pageNames = function (r) { var J = joined(r), t = TAB_OF[r]; return [DP.pageName(r), t ? t[0] : '', DP.viewName(r)].concat(J ? J.b.filter(function (b) { return rt(b[0]) === r; }).map(function (b) { return b[1]; }) : []).filter(function (x, i, a) { return x && a.indexOf(x) === i; }); };
  // in a list of pages (favorites, the ones to choose from) a page of several buttons stands next to its own others: "Free Agents"
  // and "Free Agents: for good" didn't say what the first one is, so there it has its button's name too
  DP.pageLong = function (r) { var J = joined(r); return J && J.r.length > 1 && J.r[0] === r ? J.name + ': ' + low(J.b.filter(function (b) { return rt(b[0]) === r; })[0][1]) : (pageInfo(r) || [])[2] || ''; };
  DP.pageFront = function (r) { var J = joined(r); return J ? front(J) : r; };   // where the menu's line for it goes
  DP.viewName = function (r, q) { var J = joined(r), b = J && button(r, q), i = pageInfo(r); return J ? (b === J.b[0] ? J.name : J.name + ': ' + low(b[1])) : i ? i[2] : ''; };
  // is a choice of the page that is open (its ?view=, its ?tab=) in the row of buttons? Then the page doesn't show buttons for it (ui.views)
  DP.inRow = function (key) { var r = U.parseHash().route, J = joined(r); return !!J && J.b.some(function (b) { return rt(b[0]) === r && U.parseHash('#/' + b[0]).q[key] !== undefined; }); };
  // NAV for the rest of the app: one group per hub, its pages in tab order
  var NAV = HUBS.map(function (h) { return [h[2], [].concat.apply([], h[3].map(function (t) { return t[1]; })).map(function (r) { return PG[r]; })]; });
  // Is there something to do on this page now? A page (or a part of one) that waits for its time of the year is left out of
  // the menu, the tabs and the tour until then; its address, the search and a favorite open it all year. The dates come from
  // the data: the league's weeks, the trade deadline and the tournament's days
  // DP.MENU_WHEN: the same for a page that comes and goes for another reason (route -> function); DP.menuDraw() when it changed
  DP.MENU_WHEN = {
    mypage: function () { return !!U.store.get('mypage', null); }   // once there is one; until then the way to it is in Settings
  };
  // The auction room. Until this device is in an auction (signed in, watching, or practising) only the two pages with something to show:
  // Practice & sign in, and My plan; the others would say "sign in" (they still do, by a link or the search). In one: the TV board opens
  // from its button in the room; contract calls until they are closed; the commissioner's page only for the commissioner; Practice & sign
  // in until this device is signed in (then your team's name in the bar and My team in the room lead there). The room keeps what it knows
  // on the device (menuNow in pages-auctionroom.js), as its code isn't there on the site's other pages
  (function (W) {
    var a = function () { return U.store.get('aur_menu', null) || {}; };   // { in: an auction is open here, on: signed in to it, cm: as the commissioner, calls: 0 once closed }
    var on = function () { return !!(a().in || a().on || a().cm); };
    ['room', 'market', 'teams', 'results', 'recap', 'log', 'rules'].forEach(function (r) { W['auction-' + r] = on; });
    var rec = W['auction-recap']; W['auction-recap'] = function () { return rec() || ((DP.league || {}).auctions || []).length > 0; };   // (and for everybody once the site keeps a finished auction: it needs no sign-in)
    W['auction-board'] = function () { return false; };
    W['auction-calls'] = function () { return on() && a().calls !== 0; };
    W['auction-admin'] = function () { return !!a().cm; };
    W['auction-setup'] = function () { return !a().on; };
    W['try-rooms'] = function () { return !on(); };   // (the drafts of how it could look: nothing to do with an auction that is open here)
  })(DP.MENU_WHEN);
  // by their address or the search, never in a manager's menu: for whoever builds the site, the player cards to choose from (linked where one is chosen), and the
  // survey about the teams' colors, which waits for later (owner, December 25)
  DP.NO_MENU = { styleguide: 1, 'try-cards': 1, 'team-colors': 1 };
  DP.inSeason = function (r) {
    if (DP.MENU_WHEN[r]) return !!DP.MENU_WHEN[r]();
    if (DP.NO_MENU[r]) return false;
    var E = DP.E; if (!E || !E.weeks || !E.weeks.length) return true;
    var now = E.now(), at = function (d) { return d ? new Date(d) : null; }, day = 864e5, W = (DP.research || {}).wjc || {};
    var dl = at(E.RULES.tradeDeadline), end = E.seasonEnd(), st = at(W.start && W.start + 'T12:00:00Z'), en = at(W.end && W.end + 'T12:00:00Z');
    if (r === 'deadline') return !dl || (now >= new Date(E.weeks[0].start + 'T00:00:00Z') && now <= dl);
    if (r === 'wjc') return !st || !en || (now - st >= -14 * day && now - en <= 4 * day);
    if (r === 'mock') return !!end && now > end;   // until the site moves to the new season
    if (r === 'plweeks') return E.nowWeek() >= E.REG_WEEKS - 7;   // the playoff weeks' schedule: from the week of the deadline
    return true;
  };
  // a hub's tabs with only the pages in season, and the page that is open
  function hubFront(h) { var hid = DP.menuNow().hide, T = hubTabs(h), t = T.filter(function (x) { return !hid[DP.menuKey(x[1][0])]; })[0] || T[0]; return t ? t.J ? front(t.J) : t[1][0] : h[3][0][1][0]; }   // the page a section's own line in the menu opens: its first one there now
  function hubTabs(h, cur) {
    return h[3].map(function (t) { var x = [t[0], t[1].filter(function (r) { return r === cur || DP.inSeason(r); })]; x.J = t.J; return x; }).filter(function (t) { return t[1].length; });
  }
  // the tab row (and, for a tab holding several pages, the switch between them) at the top of every page
  // a manager in a shared fantasy-app league can't use the commissioner's pages: their tab and menu entries stay hidden
  var CM_ONLY = { 'app-commish': 1, 'app-cmtools': 1, 'app-sched': 1 };
  function cmHidden() { var FX = DP.FX; return !!(FX && FX.shared && FX.shared() && !FX.isCommish()); }
  function famTabs(route) {
    var el = U.qs('#famtabs'); if (!el) return;
    var h = HUB_OF[route]; if (!h) { el.innerHTML = ''; el.hidden = true; return; }
    var all = hubTabs(h, route), cur = TAB_OF[route] ? all.filter(function (t) { return t[1].indexOf(route) >= 0; })[0] : route === 'player' ? all[0] : null;
    var J = joined(route), bs = J ? buttons(J, route) : [], b0 = nav.btn = J && button(route, U.parseHash().q), had = el.contains(document.activeElement);
    var sub = J ? (bs.length > 1 ? '<div class="subtabs" role="group" aria-label="' + esc(J.name) + '">' + bs.map(function (b) { return '<a href="#/' + esc(b[0]) + '"' + (b === b0 ? ' class="on" aria-current="page"' : '') + '>' + esc(b[1]) + '</a>'; }).join('') + '</div>' : '') : cur && cur[1].length > 1 && TAB_OF[route] ? '<div class="subtabs" role="group" aria-label="' + esc(cur[0]) + '">' + cur[1].map(function (r) { return '<a href="#/' + r + '"' + (r === route ? ' class="on" aria-current="page"' : '') + '>' + esc(String(PG[r][2]).replace(/ \(app\)$/, '')) + '</a>'; }).join('') + '</div>' : '';
    var tabs = h[0] === 'fxapp' && cmHidden() ? all.filter(function (t) { return t[0] !== 'Commissioner' || t === cur; }) : all;
    el.innerHTML = '<div class="tabs1">' + tabs.map(function (t) { var on = t === cur; return '<a href="#/' + esc(t.J ? front(t.J) : t[1][0]) + '"' + (on ? ' class="on"' + ((t.J ? bs.length < 2 : t[1].length === 1 && t[1][0] === route) ? ' aria-current="page"' : '') : '') + '>' + esc(t[0]) + '</a>'; }).join('') + '</div>' + sub + (sub ? '<button type="button" class="famnext" tabindex="-1" aria-hidden="true" title="More buttons">›</button>' : '');
    el.hidden = false; if (had) { var on1 = U.qs('.subtabs a.on', el) || U.qs('a.on', el); if (on1) on1.focus({ preventScroll: true }); }   // (another view of the same page: the keyboard stays on its button)
    // a long row scrolls sideways on a phone: bring the current tab (and page) into view. With the page's first frame: measured here,
    // the browser had to lay the whole site out once more, for a page that was about to go
    var rows = U.qsa('.tabs1, .subtabs', el); requestAnimationFrame(function () {
      rows.map(function (row) {
        var on = U.qs('a.on', row); return !on || row.scrollWidth <= row.clientWidth ? null : Math.max(0, on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
      }).forEach(function (x, i) { if (x !== null) rows[i].scrollLeft = x; });
      rows.forEach(rowFade);
    });
  }
  // a row with more to the side fades out there (a phone)
  function rowFade(w) { var d = w.scrollWidth - w.clientWidth; w.classList.toggle('more-r', d > 1 && w.scrollLeft < d - 1); w.classList.toggle('more-l', d > 1 && w.scrollLeft > 1); }
  // (and a page's own: its views, a choice of a few, the chips of a player's page)
  var ROWS = ':is(#main, #modal-body) :is(.seg, .pjump, .aur-chips, .rm-cols, .rm-board, #rb-shelf)';
  function rowFades() { U.qsa(ROWS).forEach(rowFade); }
  DP.rowFade = rowFade;
  document.addEventListener('scroll', function (e) { var t = e.target; if (t && t.parentNode && t.matches && (t.parentNode.id === 'famtabs' || t.matches(ROWS))) rowFade(t); }, true);
  window.addEventListener('resize', function () { U.qsa('#famtabs > div').forEach(rowFade); rowFades(); });
  // an arrow at the end of the buttons while there are more of them, for whoever doesn't guess that the row scrolls (a finger, a mouse: the
  // keyboard and a screen reader have the buttons themselves). A tap brings the next ones
  var nextAt = 0;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.famnext'), row = b && b.previousElementSibling, quick = Date.now() - nextAt < 700; if (!row) return;
    // (the auction room's row keeps its arrow at the end, turned round: back to the start. Not for the last of a few quick taps)
    if (row.classList.contains('more-r') || quick) nextAt = Date.now();
    if (row.classList.contains('more-r')) row.scrollBy({ left: row.clientWidth * 0.7, behavior: U.glide() }); else if (!quick) row.scrollTo({ left: 0, behavior: U.glide() });
  });
  DP.famAgain = function () { famTabs(DP._route || 'home'); };   // the address changed to another view of the same page without a redraw
  DP.menuDraw = function () { U.qs('#nav').innerHTML = navHtml(DP._navCur); DP.famAgain(); DP.starMark(); };
  DP.NAV = NAV;
  DP.NAV_PICK = NAV.map(function (g) { return [g[0], g[1].filter(function (p) { return !DP.NO_MENU[p[0]]; }).map(function (p) { return [p[0], p[1], DP.pageLong(p[0])]; })]; });   // the pages to choose from (Settings, My Page, stars): not the one for whoever builds the site

  // a page's [route, icon, name] from the menu
  function pageInfo(r) { for (var i = 0; i < NAV.length; i++) for (var j = 0; j < NAV[i][1].length; j++) if (NAV[i][1][j][0] === r) return NAV[i][1][j]; return null; }
  DP.pageInfo = pageInfo;
  // favorites: pages and views starred by the reader, pinned in a group at the top; kept on this device (stars.js)
  DP.setFavs = function (a) { var ok = U.store.set('favs', a); if (U.qs('#nav')) U.qs('#nav').innerHTML = navHtml(DP._navCur); DP.starMark(); return ok; };
  // The menu: favorites first, then the nine hubs. The hub you're in lists its pages; the others are one line each
  // and open with their arrow (remembered on this device).
  var opened = U.store.get('navOpen', {}) || {};
  DP.menuAgain = function () { opened = U.store.get('navOpen', {}) || {}; };   // the saved choice changed somewhere else (Settings)
  // What is in it, and in which order, is each person's (menu.js): what they hid stands under "Hidden", at the end
  function navHtml(cur) {
    if (DP.menuEditing(cur)) return DP.menuEditHtml();
    var M = DP.menuNow(), hid = M.hide;
    var fv = DP.favs(), ST = DP.stars(), item = function (it, star, J) {
      var on = fv.indexOf(it[0]) >= 0, at = J ? J.r.indexOf(cur) >= 0 : cur === it[0];
      return '<div class="navi"><a href="#/' + (J ? esc(front(J)) : it[0]) + '"' + (star === true ? ' data-star="' + it[0] + '"' : '') + ' class="' + (at ? 'on' : '') + '"' + (at ? ' aria-current="page"' : '') + '><span class="i" aria-hidden="true">' + (ui.icon(it[0]) || it[1]) + '</span>' + esc(it[2]) + '</a><button type="button" class="fav' + (on ? ' on' : '') + '" data-fav="' + esc(it[0]) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Remove ' + esc(it[2]) + ' from favorites' : 'Add ' + esc(it[2]) + ' to favorites') + '" title="' + (on ? 'Remove from favorites' : 'Pin to favorites (this device)') + '">' + (on ? '★' : '☆') + '</button></div>';
    };
    var SET = joined('settings'), here = HUB_OF[cur], view = function (x) {   // a starred view: its own name, with the page's icon (DP.starMark lights the one on screen)
      var pi = pageInfo(x.r), h = esc(x.h);
      return '<div class="navi"><a href="#/' + h + '" data-star="' + h + '" title="' + esc(pi[2]) + '"><span class="i" aria-hidden="true">' + (ui.icon(x.r) || pi[1]) + '</span><span class="nt">' + esc(x.n) + '<span class="sr-only"> (' + esc(pi[2]) + ')</span></span></a><button type="button" class="fav on" data-fav="' + h + '" aria-pressed="true" aria-label="Remove ' + esc(x.n) + ' from favorites" title="Remove from favorites">★</button></div>';
    };
    var more = function (k) { var x = DP.MENU_MORE[k]; return hid[k] ? '' : '<a href="' + x[2] + '"' + (/^#/.test(x[2]) ? '' : ' target="_blank" rel="noopener"') + '><span class="i" aria-hidden="true">' + ui.icon(x[0]) + '</span>' + esc(x[1]) + '</a>'; };
    var hidden = function () {   // what is hidden: a section as one line, a page of a section that is there, a line from below. Open while you are on one of them
      var L = [], line = function (k, ic, n, href, on) { L.push([on, '<div class="navi"><a href="' + esc(href) + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + (/^#/.test(href) ? '' : ' target="_blank" rel="noopener"') + '><span class="i" aria-hidden="true">' + ic + '</span>' + esc(n) + '</a><button type="button" class="fav put" data-mn="back" data-k="' + esc(k) + '" aria-label="Put ' + esc(n) + ' back in the menu" title="Put it back">+</button></div>']); };
      M.hubs.forEach(function (h) {
        if (hid['h:' + h[0]]) { line('h:' + h[0], ui.icon(h[0]) || h[1], h[2], '#/' + hubFront(h), here === h); return; }
        var had = {}; NAV[HUBS.indexOf(h)][1].forEach(function (pg) { var k = DP.menuKey(pg[0]); if (!hid[k] || had[k] || pg[0] !== cur && !DP.inSeason(pg[0])) return; had[k] = 1; line(k, ui.icon(k) || PG[k][1], DP.pageName(k), '#/' + DP.pageFront(k), DP.menuKey(cur) === k); });
      });
      Object.keys(DP.MENU_MORE).forEach(function (k) { var x = DP.MENU_MORE[k]; if (hid[k]) line(k, ui.icon(x[0]), x[1], x[2], false); });
      var open = !!opened.hidden || L.some(function (x) { return x[0]; });
      return L.length ? '<button type="button" class="grp mn-hid" data-hub="hidden" aria-expanded="' + open + '"><span>Hidden <b>' + L.length + '</b></span><span aria-hidden="true">' + (open ? '▾' : '▸') + '</span></button>' + (open ? '<div class="hubp">' + L.map(function (x) { return x[1]; }).join('') + '</div>' : '') : '';
    };
    // the tour and the video: at the very top until the tour was seen once, then with the league guide
    var learn = more('x:show') + more('x:film'), top = learn && !U.store.get('toured', null);
    return (top ? '<div class="grp">Learn the site</div>' + learn : '') + (ST.length ? '<div class="grp">★ Favorites</div>' + ST.map(function (x) { return x.view ? view(x) : item([x.r, pageInfo(x.r)[1], x.n], true); }).join('') : '') +
      '<div class="grp">' + (ST.length ? 'Everything' : 'Menu') + '</div>' + M.hubs.map(function (h) {
        var i = HUBS.indexOf(h), P = NAV[i][1].filter(function (pg) { return (pg[0] === cur || DP.inSeason(pg[0])) && !hid[DP.menuKey(pg[0])]; });
        if (hid['h:' + h[0]] || !P.length) return '';
        var at = here === h, open = at || !!opened[h[0]];
        return '<div class="hub' + (at ? ' here' : '') + (h[4] ? ' fxhub' : '') + '"><a href="#/' + esc(hubFront(h)) + '" class="hubl"><span class="i" aria-hidden="true">' + (ui.icon(h[0]) || h[1]) + '</span>' + (h[4] ? '<span class="fxlab">' + esc(h[2]) + ' <span class="fxnew">' + esc(h[4]) + '</span></span>' : esc(h[2])) + '</a>' +
          (at ? '' : '<button type="button" class="hubx" data-hub="' + h[0] + '" aria-expanded="' + open + '" aria-label="' + (open ? 'Hide' : 'Show') + ' the ' + esc(h[2]) + ' pages">' + (open ? '▾' : '▸') + '</button>') + '</div>' +
          (open ? '<div class="hubp">' + P.filter(function (pg) { return !(h[0] === 'fxapp' && CM_ONLY[pg[0]] && cmHidden()); }).map(function (pg, k, L) {
            var J = joined(pg[0]); return J && J === SET || pg[0] === 'yours' ? '' : !J ? item(pg) : L.filter(function (x) { return joined(x[0]) === J; })[0] === pg ? item(PG[J.r[0]], false, J) : '';   // (once, however many pages it has)
          }).join('') + '</div>' : '');
      }).join('') + (top ? '' : learn) + more('x:guide') + item(PG.yours) + item(PG.settings, false, SET) +   // Make it yours, Settings & Alerts: always in sight, so not a second time under "Rules & help"
      // somebody who knows the old menu looks for an old name here first
      more('x:went') + '<button type="button" class="mn-go" data-act="menu-edit"><span class="i" aria-hidden="true">' + ui.icon('sliders') + '</span>Change this menu</button>' + hidden() + '<div class="grp">Season</div><div class="small muted" style="padding:0 10px">' + esc(DP.meta.season) + ' · data updated ' + esc(U.builtText()) + '</div>';
  }

  // phones: the five places people go most, one thumb away (the full menu is the last button)
  var TABS = [['home', '🏠', 'Home'], ['team', '🧢', 'My team'], ['live', '📺', 'Live'], ['trade', '🔁', 'Trade'], ['', '☰', 'More']];
  var SHORT = { home: 'Home', team: 'My team', live: 'Live', trade: 'Trade', mypage: 'My Page', weekly: 'Weekly', standings: 'Standings', playoffs: 'Playoffs', race: 'Race', players: 'Players', fa: 'Free agents', pickup: 'Pickups', form: 'Hot', movers: 'Movers', finder: 'Finder', values: 'Values', history: 'Trades', moves: 'Moves', scout: 'Scout', matchup: 'Matchup', power: 'Power', feed: 'Feed', records: 'Records', grades: 'Grades', trophies: 'Trophies', cap: 'Cap', offseason: 'Offseason', radar: 'Prospects', prospects: 'Graduation', draft: 'Draft', schedule: 'Schedule', lines: 'Lines', injuries: 'Injuries', deadline: 'Deadline', picks: 'Picks', luck: 'Buy / sell', breakout: 'Breakout', rater: 'Rater', cats: 'Categories', rivals: 'Rivalries', wjc: 'Juniors', mock: 'Mock', windows: 'Windows', calendar: 'Calendar', fixtures: 'Season', scorecard: 'Scorecard', aging: 'Aging', commish: 'Checks', data: 'Updates', rules: 'Rules', tour: 'Start', settings: 'Settings', yours: 'Colors' };
  DP.TAB_DEFAULT = TABS.slice(0, 4).map(function (t) { return t[0]; });
  // phones: the four places in the bottom bar can be chosen (Settings, My Page): DP.tabList in stars.js; the menu is always the last button
  // the page the site opens on (Settings, My Page), or a starred view of one, as a star (stars.js); DP.startPage: just its page
  DP.startStar = function () { return DP.starClean(U.store.get('startPage', '') || 'home') || 'home'; };
  DP.startPage = function () { return DP.starItem(DP.startStar()).r; };
  DP.setTabs = function (a) { U.store.set('tabs', a); tabbar(DP._route || 'home'); DP.starMark(); };
  function tabbar(route) {
    var el = U.qs('#tabbar'); if (!el) return;
    DP._route = route;
    var T = DP.tabList().map(function (x) { if (typeof x === 'object') { x = DP.starItem(x); return [x.r, '•', '<span class="tb-n">' + esc(x.n) + '</span>', x.h]; } var r = x, d = TABS.filter(function (t) { return t[0] === r; })[0], pi = pageInfo(r), J = joined(r); return d || [r, pi ? pi[1] : '•', SHORT[r] || (J && r !== J.r[0] ? button(r)[1] : pi ? pi[2] : r)]; })   // (a part of a page by its button: "Settings & Alerts: alerts" doesn't fit)
      .concat([TABS[4]]);
    el.innerHTML = T.map(function (t) {
      var on = route === t[0] && !t[3], h = t[3] ? esc(t[3]) : t[0];
      return t[0] ? '<a href="#/' + h + '" data-star="' + h + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '><span class="i" aria-hidden="true">' + (ui.icon(t[0]) || t[1]) + '</span>' + (h === 'team' && DP.needBadge ? DP.needBadge() : '') + t[2] + '</a>'
        : '<button type="button" data-act="menu" aria-expanded="false"><span class="i" aria-hidden="true">' + ui.icon('menu') + '</span>' + t[2] + '</button>';
    }).join('');
  }

  // a phone's menu (Menu at the top, More at the bottom): on, off, or null for the other way round. The keyboard and a screen reader go
  // into it, and back to the button (by) when it is closed without anything picked
  var menuBy = null;
  function menu(on, by) {
    var n = U.qs('#nav'), was = n.classList.contains('open'), inIt = n.contains(document.activeElement); if (on === null) on = !was; if (on === was) return;
    n.classList.toggle('open', on);
    U.qsa('#menubtn, [data-act="menu"]').forEach(function (b) { b.setAttribute('aria-expanded', on); });
    if (on) { menuBy = by; n.tabIndex = -1; n.focus({ preventScroll: true }); }
    else { if (DP.menuEditing()) DP.menuEdit(false); if (inIt && menuBy && menuBy.isConnected) menuBy.focus({ preventScroll: true }); menuBy = null; }
  }
  DP.menuOpen = menu;
  function teamBtn() {
    var t = DP.state.team, b = U.qs('#teambtn');
    b.innerHTML = t ? U.teamBadge(t, 'sm') + '<span class="tn">' + esc(U.teamName(t)) + '</span>' : ui.icon('jersey') + '<span class="tn">Pick your team</span>';
    b.title = t ? 'Your team: ' + U.teamName(t) + ' (' + t + '). Click to change.' : 'Choose your team';
    // its name hides on a narrow phone (the badge stays), so the button says who it is itself
    b.setAttribute('aria-label', t ? 'Your team: ' + U.teamName(t) + ' (change)' : 'Pick your team');
  }
  DP.teamBtn = teamBtn;

  // the palette button: dark, light and the schemes in a small panel (pages-yours.js, which comes right after the first page). Can't it be had, the
  // button does what it did before there were any
  DP.flipTheme = function () {
    var now = function () { return document.documentElement.dataset.theme === 'light'; };
    U.store.set('theme', now() ? 'dark' : 'light'); window.dpLook(); render(); U.say(now() ? 'Light colors' : 'Dark colors');
  };
  DP.colors = function () { if (DP.waitParts(['rest'], DP.colors)) return; if (DP.colorPanel) DP.colorPanel(); else DP.flipTheme(); };
  DP.openPicker = function () {
    var bg = U.qs('#picker-bg'), E = DP.E;
    var st = {}; (E.expStandings || []).forEach(function (r) { st[r.t] = r; });
    // alphabetical by team name, so managers find their own team quickly
    U.qs('#picker-teams').innerHTML = DP.meta.gms.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).map(function (g) {
      // inside the fantasy app the figures follow its own league (moves made there); elsewhere the real Fantrax rosters
      var FX = DP.FX, app = FX && FX.cap && document.body.classList.contains('fxapp');
      // (in HQ just the name: with a second line only 6 of the 14 teams fit a phone's screen)
      return '<button data-team="' + esc(g.code) + '" style="--tc:' + U.teamColor(g.code) + '">' + U.teamBadge(g.code, app ? 'lg' : '') + '<span class="pt"><b>' + esc(g.name) + '</b>' + (app ? '<span>' + esc(g.code) + ' · ' + FX.roster(g.code).length + ' players · cap hit ' + U.m(FX.cap(g.code).used) + '</span>' : '') + '</span></button>';
    }).join('');
    // a page the league server served to a device that hasn't joined it: picking a team here only changes what HQ
    // shows; acting for the team (bids, trades, messages) needs the team's code, so that comes first (twelfth usability test)
    DP.pickerJoin();
    bg.classList.add('open');
    // keyboard: focus moves into the dialog (your team's button, else the first) and comes back to the opener on close
    DP._pickRet = document.activeElement;
    setTimeout(function () { var b = U.qs('#picker-teams [data-team="' + String(DP.state.team || '').replace(/"/g, '') + '"]') || U.qs('#picker-teams button'); if (b) b.focus(); }, 30);
  };
  DP.pickerJoin = function () {
    var FXn = DP.FX && DP.FX.net, jn = U.qs('#picker-join');
    if (!jn) return;
    jn.innerHTML = FXn && FXn.here && !FXn.on ? '<div class="card" style="margin:8px 0;border-color:var(--accent)"><b>' + ui.icon('key') + ' Joining ' + esc(FXn.here.name || 'the league') + '?</b> Picking a team below only changes what this site shows you. To bid, trade and message for your team, use the code or sign-in link your commissioner sent. <p class="u-mts u-mb0"><a class="btn primary" href="#/app-net" id="picker-joinbtn">Join with your code</a></p></div>' : '';
    var jb = U.qs('#picker-joinbtn'); if (jb) jb.addEventListener('click', function () { DP.closePicker(); });
  };
  DP.closePicker = function () {
    var bg = U.qs('#picker-bg'); if (!bg.classList.contains('open')) return;
    bg.classList.remove('open');
    var r = DP._pickRet; DP._pickRet = null;
    (r && document.body.contains(r) && r !== document.body ? r : U.qs('#teambtn')).focus();
  };
  DP.setTeam = function (code) {
    DP.state.team = code; U.store.set('team', code); teamBtn(); twoTabs();
    if (DP.applyLook) DP.applyLook();   // the accent can be your team's color
    DP.closePicker();
    render();
  };

  // ------------------------------------------------------------ router
  DP.pages = DP.pages || {};
  // The published site keeps the auction room's code in a file of its own (window.dpParts, written by tools/bundle_site.py):
  // it is fetched with the first page that needs it. With the separate scripts (a checkout, the tests) all of it is there.
  // A page of a part is listed like any other, in the menu and the search, before its code has come.
  // 'more' is data, not code: what few pages read (career and season lines, the Radar's history and headlines, the draft
  // class). It is fetched right after the first page; the pages listed here wait for it, and a page being arranged (every card at once)
  // 'rest' is the code of every page but the Dashboard, which opens without it: it comes right after the Dashboard, or first
  // with a link to another page
  var CODE = window.dpParts || {}, USES = { offseason: ['auction'], 'try-rooms': ['auction'], 'try-cards': ['more'] };   // (pages of the app itself that also use a part)
  'player radar draft draft-room mock luck weekly wjc mypage rules data'.split(' ').forEach(function (r) { USES[r] = (USES[r] || []).concat('more'); });
  Object.keys(CODE).forEach(function (k) { CODE[k].pages.forEach(function (r) { if (!DP.pages[r]) DP.pages[r] = { part: k }; }); });
  // when the Dashboard does need it: a deal you keep, the Power Rankings of a week that ended since your last visit, and the
  // cap room of next season once this one is over. When it can't be had the Dashboard opens without those lines
  function homeRest() {
    var since = U.store.get('visitSince', null), W = DP.E.weeks || [], b = String(DP.meta.built).slice(0, 10), d = since && !isNaN(new Date(since)) ? new Date(since).toISOString().slice(0, 10) : null;
    return DP.E.seasonOver() || !!(DP.deals && DP.deals.list().length) || !!d && W.some(function (w) { return w.end >= d && w.end <= b; });
  }
  // these read the season odds while they draw. When a move came in since the nightly run, those are worked out first, a slice at a time
  // (DP.simFirst), and the page waits for them as it does for its code ('odds')
  var ODDS = /^(trade|finder|history|picks|draft|draft-room|mock|rivals|values|windows|grades|cats|matchup|deadline|rules|cap \?room|team \?strat)( |$)/;   // (rules: the numbers in the methods)
  function partsOf(route, all, noOdds) {
    return [(DP.pages[route] || {}).part, (DP.pages[route] ? route : 'home') !== 'home' || all || DP.partDue('rest') && homeRest() ? 'rest' : null].concat(USES[route] || [], ownRoom(route), all ? 'more' : [])
      .filter(function (k, i, L) { return k && CODE[k] && !CODE[k].here && L.indexOf(k) === i; }).concat(!noOdds && ODDS.test(route + ' ?' + (U.parseHash().q.view || '')) && DP.simDue && DP.simDue() ? 'odds' : []);
  }
  // the auction room in a layout of one's own, or in the league's (DP.leagueRoom, for whoever hasn't picked another): both come with the code of
  // "Build your room". A phone has the phone's room and doesn't wait for it
  function ownRoom(route) {
    if (route !== 'auction-room' || (window.matchMedia && window.matchMedia('(max-width: 860px)').matches)) return [];
    var d = U.store.get('aur_desk', null), k = U.parseHash().q.layout || (d && d.layout); return k === 'mine' || k !== 'draft' && DP.leagueRoom() ? ['rooms'] : [];
  }
  DP.partDue = function (k) { return !!(CODE[k] && !CODE[k].here && !CODE[k].lost); };   // still to come (lost: asked for, and it couldn't be fetched)
  // what a click asks for before its parts have come (a second after the first page, at most): false when they're here
  // (or can't be had: it goes on without, and they are asked for again, for the next click), otherwise fn is called again once
  // they are. On a slow connection it says so, and only the last click counts, while its page is still open: a name tapped on
  // the Dashboard opened over the page somebody had gone on to. quiet: not a click, so none of that
  var SOON = 'One moment: the rest of the site is still loading', asked = 0;
  DP.waitParts = function (list, fn, quiet) {
    var due = list.filter(DP.partDue), n = due.length, my = quiet ? 0 : ++asked, here = location.hash, mine = function () { return quiet || (my === asked && location.hash === here); };
    list.forEach(function (k) { if (CODE[k] && CODE[k].lost && Date.now() - CODE[k].lost > 2000) DP.loadPart(k); });
    if (!n) return false;
    var say = quiet ? 0 : setTimeout(function () { if (mine()) U.toast(SOON, DP.partWait); }, 400), late, go = function () {
      clearTimeout(say); clearTimeout(late); var T = U.qs('#toast'), ok = mine(); go = function () {};
      if (!quiet && T && T.textContent === SOON && my === asked) T.style.display = 'none';
      if (ok) fn();
    };
    due.forEach(function (k) { DP.loadPart(k, function () { if (--n === 0) go(); }); });
    late = setTimeout(function () { if (!list.some(DP.partDue)) go(); }, Math.max.apply(null, due.map(function (k) { return (CODE[k].busy || 0) + DP.partWait - Date.now(); })) + 50);
    return true;
  };
  // done(true) once it's there, done(false) when it can't be fetched. Asked for again while it's on its way: one request,
  // unless nothing has been heard for DP.partWait (a dead connection can hang for minutes): then another. Each has an address
  // of its own: Safari never answered a second request for one that had failed
  DP.partWait = 25e3;
  DP.loadPart = function (k, done) {
    if (k === 'odds') { DP.simFirst(done); return; }
    var P = CODE[k]; if (!P || P.here) { if (done) done(true); return; }
    P.wait = (P.wait || []).concat(done || []); if (P.busy && Date.now() - P.busy < DP.partWait) return;
    var s = document.createElement('script'), end = function (ok) {
      if (P.here || (!ok && s !== P.last)) return;   // (an older request that fails says nothing about the newer one)
      var w = P.wait; P.wait = []; P.busy = 0; P.here = ok; P.lost = ok ? 0 : Date.now(); s.remove(); if (!window.dpAgain) w.forEach(function (f) { f(ok); });
    };
    // (dpPart: the rule for a script of the page itself that is gone, in index.html, isn't for this one: it opened the whole
    // site again under "This page couldn't be loaded")
    P.busy = Date.now(); P.last = s; s.dpPart = 1; s.src = P.src + (P.tries ? '&try=' + P.tries : ''); P.tries = (P.tries || 0) + 1;
    s.onload = function () { end(P.pages.every(function (r) { return DP.pages[r] && !DP.pages[r].part; })); }; s.onerror = function () { end(false); };
    document.head.appendChild(s);
    setTimeout(function () { if (!P.here && s === P.last) P.lost = Date.now(); }, DP.partWait);   // (nothing heard: what can do without it goes on)
  };
  // the page while its code is on the way: the menu and the tabs are already there, the keyboard waits in the empty page. All its
  // parts are asked for at once and the page is drawn when they are there: drawn after each, the place a link asked for
  // (at=...) was looked for on the empty page, and forgotten when the next part took its time
  var waits = null;   // is the page on screen still waiting? Then nothing draws it before it is there (newer rosters, another team): it lost its place that way
  function fetchPart(parts, route, k, at, was0) {
    var again = ui.restore, old = U.qs('#main'), box = old.cloneNode(false), here = location.hash, still = function () { return location.hash === here && document.contains(box); }, t, f = document.activeElement, left = parts.length, off = false, late;
    old.parentNode.replaceChild(box, old); U.page = box; window.scrollTo(0, 0);
    if (current !== null && f && f !== document.body) box.focus({ preventScroll: true });
    if (current !== null) current = '';
    U.qs('#nav').innerHTML = navHtml(route); menu(false); DP._navCur = route; famTabs(route); tabbar(route);
    t = setTimeout(function () { if (still()) box.innerHTML = '<p class="muted" role="status">' + (parts.join() === 'odds' ? 'Working out the season odds with the newest rosters…' : 'Loading the page…') + '</p>'; }, 250);
    waits = still;
    var draw = function () {
      clearTimeout(t); clearTimeout(late); if (!still()) return; waits = null;
      // what a reload, Back or an old address asked for happens now: its tables and its place as they were, and where the page went
      var to = nav.goal; ui.restore = again; try { render(k); } finally { ui.restore = false; }
      if (at) goAt(at); else if (to && to.token === nav.token) goTo(to.y);
      if (was0 && DP.sayMoved) DP.sayMoved(was0);
    }, no = function () {
      clearTimeout(t); clearTimeout(late); if (!still()) return; waits = null;
      if (!partsOf(route, U.parseHash().q.arrange, true).length) { off = true; draw(); homeAgain(); return; }   // the Dashboard, without the few lines that needed it
      box.innerHTML = '<div class="callout warn" role="alert"><b>This page couldn\'t be loaded.</b> ' + (navigator.onLine === false ? 'You\'re offline: it needs the internet the first time.' : 'Check your connection.') + ' <button type="button" class="btn sm" id="part-again">Try again</button></div>';
      U.qs('#part-again', box).addEventListener('click', function () { fetchPart(parts, route, k, at, was0); });
      // online and the file isn't on the site any more: another version was published under this page (one without it, when the
      // site goes a version back), so asking again never helps. The site is opened anew, once per version
      var x = parts.filter(function (n) { return CODE[n] && !CODE[n].here; })[0], once = null; try { once = sessionStorage.getItem('dp_gone'); } catch (e) { return; }
      if (x && window.fetch && navigator.onLine !== false && once !== String(window.dpApp)) fetch(CODE[x].src, { method: 'HEAD', cache: 'no-store' }).then(function (res) {
        if (res.status !== 404 || !still()) return; try { sessionStorage.setItem('dp_gone', String(window.dpApp)); } catch (e) { return; } location.reload();
      }).catch(function () { /* no connection: the button */ });
    };
    parts.forEach(function (x) { DP.loadPart(x, function (ok) { if (off) return; if (!ok) { off = true; no(); } else if (--left === 0) draw(); }); });
    // (it still opens by itself if the code comes after that; the Dashboard, which needs it for a line or two, waits six seconds)
    if (left && !off) late = setTimeout(function () { if (route === 'home' && parts.join() === 'rest' && !CODE.rest.here) CODE.rest.lost = Date.now(); no(); }, route === 'home' ? Math.min(6000, DP.partWait + 50) : DP.partWait + 50);
  }
  // the page on screen, drawn again (newer rosters, a piece added to a deal, a Mock Draft pick) while the odds are still to come: it stays as it
  // is until they are there. Emptied for the wait, as for another page, it put the reader back at its top
  var turn = 0;
  function oddsHere() {
    var box = U.qs('#main'), here = location.hash, my = ++turn, T = U.qs('#toast'), SAY = 'Working out the season odds with the newest rosters…', on = function () { return U.qs('#main') === box && my === turn; };
    // text: a field being filled in meanwhile, which a redraw would empty. A choice made after that wants the page redrawn, so it no longer counts
    var text = 0, field = function (e) { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/^(checkbox|radio|range)$/.test(e.target.type)) text = 1; };
    box.addEventListener('focusin', field); box.addEventListener('input', field);
    var own = alone;   // (drawn by itself, not after a tap: what is open stays open then too)
    box._old = 1; waits = function () { if (!on() || location.hash !== here) return false; text = 0; own = own && alone; return true; };
    var t = setTimeout(function () { if (on() && (!T || getComputedStyle(T).display === 'none')) U.toast(SAY, DP.partWait); }, 400);
    DP.simFirst(function () {
      clearTimeout(t); box.removeEventListener('focusin', field); box.removeEventListener('input', field); if (!on()) return; waits = null; if (T && T.textContent === SAY) T.style.display = 'none';
      if (text || own || document.querySelector('.modal-bg.open, #nav.open')) { box._soon = 0; DP.renderSoon(); } else render();
    });
  }
  // the Dashboard was opened without the later code, which says more: once it has come it is drawn again where it stands
  // (it went on saying "Nothing needs you today" in the summer, with eight contract calls to make). Not under a dialog or
  // while something is being typed: a moment later, then. Another page, or Home opened again, has it anyway
  function homeAgain() {
    var P = CODE.rest, box = U.qs('#main'); if (!P || P.here) return; box._old = 1;
    (function wait() {
      P.wait = (P.wait || []).concat(function (ok) { if (!document.contains(box)) return; if (P.here || ok) DP.renderSoon(); else wait(); });
    })();
  }
  document.addEventListener('input', function (e) { if (e.isTrusted && !/^(checkbox|radio|range)$/.test(e.target.type)) e.target._typed = 1; }, true);
  // this page says something that has changed (its rosters, code that came late): drawn again where it stands, once no dialog is
  // or menu is open and nothing is being typed. Left before that, it isn't kept for Back as it is
  DP.renderSoon = function () {
    var box = U.qs('#main'), here = location.hash; if (box._soon) return; box._old = box._soon = 1;
    (function go() {
      if (U.qs('#main') !== box) return; var f = document.activeElement, moved = here !== location.hash; here = location.hash;   // (moved: a choice in its address, or a page about to open)
      var typed = U.qsa('textarea, input', box).some(function (x) { return x._typed && x.value && !x.closest('.tbl-tools'); });   // (typed and left standing; a table keeps its own search)
      if (moved || typed || document.querySelector('.modal-bg.open, dialog[open], #nav.open, #mp-gal:not([hidden])') || hands(box, f)) setTimeout(go, performance.now() - did.roll < 400 ? 450 : 1500); else again();   // (#nav.open: a phone's menu, #mp-gal: My Page's list of widgets. Drawing the page shut them under the thumb)
    })();
  };
  // ... nor while the page is in somebody's hands: something is held down (a card being dragged, a slider), the page is still gliding, words are being
  // marked, a list is open. Each for a while only. A field or a list that just has the keyboard is no reason once nobody has touched anything for two
  // minutes: whoever had looked at another week on the scoreboard got none of the evening's scores after that
  var did = { at: -1e9, down: -1e9, roll: -1e9, mark: -1e9, words: '' }, saw = function (k) { return function () { did[k] = performance.now(); if (k === 'down') did.at = did[k]; }; };
  ['keydown', 'input', 'wheel'].forEach(function (k) { document.addEventListener(k, saw('at'), { capture: true, passive: true }); });
  document.addEventListener('pointerdown', saw('down'), true); ['pointerup', 'pointercancel'].forEach(function (k) { document.addEventListener(k, function () { did.down = -1e9; }, true); });
  document.addEventListener('scroll', saw('roll'), { capture: true, passive: true });
  function hands(box, f) {
    var s = window.getSelection && getSelection(), r = s && s.rangeCount ? s.getRangeAt(0) : null, t = U.qs('#tip'), ago = function (k) { return performance.now() - did[k]; };   // (not the clock on the wall: that one can be set back)
    var words = r && box.contains(r.startContainer) ? String(r) : ''; if (words !== did.words) { did.words = words; did.mark = performance.now(); }   // (seen here, not told: Safari doesn't always say that a selection has changed)
    if (ago('down') < 6e4 || ago('roll') < 400 || words && ago('mark') < 6e4 || ago('at') < 15e3 && t && t.style.display === 'block') return true;
    return !!f && /INPUT|TEXTAREA|SELECT/.test(f.tagName) && (OPEN && f.tagName === 'SELECT' ? f.matches(':open') || ago('at') < 5e3 : ago('at') < 12e4);
  }
  // ... and what the reader has opened in it is open again (with every goal of the evening the open parts of a page fell shut), and the page
  // doesn't jump. A part that is filled in a moment later is looked for once more. Tables remember themselves (ui._again), but not how far they were scrolled sideways, the scoreboard its matchups;
  // data-keep: a choice that lives in its control alone (the calculators of Contracts & Cap). Only what the reader has changed: anything else is the page's
  // own, maybe newer now. A player who is gone from the list isn't chosen again
  function first(x) { if (x.tagName !== 'SELECT') return x.defaultValue; var o = U.qsa('option', x); return (o.filter(function (p) { return p.defaultSelected; })[0] || o[0] || x).value; }
  function openIn(root) {
    var o = {}; U.qsa('details, .sub-more, .hm, .tcl-more, .tf-b, .fold-b, [data-keep]', root).forEach(function (x) {
      var d = x.tagName === 'DETAILS', v = x.hasAttribute('data-keep'), t = d ? U.qs('summary', x) || x : x.previousElementSibling || x.parentNode, k = x.id || x.className + '|' + (d || x.className !== 'fold-b' ? t.textContent || '' : x.getAttribute('aria-label')).replace(/[\d.,$%+-]+/g, '').trim().slice(0, 40), n = 0;
      while (o[k + n]) n++; o[k + n] = { x: x, d: d, v: v, own: v && x.value !== first(x), on: v ? x.value : d ? x.open : x.getAttribute('aria-expanded') === 'true' };
    }); return o;
  }
  // what is scrolled sideways: the element's kind, and the how-manieth of them it is
  function alike(e, root) { var c = function (x) { return x.className.replace(/\b(more-[lr]|wide)\b/g, '').trim(); }, k = c(e); return U.qsa(e.tagName, root).filter(function (x) { return c(x) === k; }); }
  // (a list somebody lengthened with its "Show all 7": the card it is in, by its heading)
  function xbox(x) { return x.closest('[data-xbox]') || x.closest('.card') || x.parentNode; }
  function xname(b) { var h = U.qs('h2, h3', b); return b.id || (h ? h.textContent.replace(/[\d.,$%+-]+/g, '').trim() : ''); }
  // what is being read when the page isn't at its top: the headings on the screen, then those above it, the nearest first, and how high each stands. When
  // more has come in above them (a night's first games on the scoreboard: 87 px on a phone) the page goes along, so that they stand where they stood
  function heads(root) { var o = {}, h = U.qsa('h2, h3', root).filter(function (x) { return x.offsetHeight; }).map(function (x) { var k = x.textContent.replace(/\(.*?\)|[\d.,$%+-]+/g, '').trim(); o[k] = (o[k] || 0) + 1; return [k + o[k], x.getBoundingClientRect().top]; }), on = function (x) { return x[1] > 50 && x[1] < window.innerHeight; }; return h.filter(on).concat(h.filter(function (x) { return x[1] <= 50; }).reverse()); }
  var alone = false;   // is the page being drawn by itself?
  function again() {
    var was = U.qs('#main'), L = openIn(was), here = location.hash, y = window.scrollY, high = was.offsetHeight, side = [], key = focusMark(was), mine = nav.token, born = performance.now(), all = U.qsa('.xall', was).map(xname), spots = y > 2 ? heads(was) : [];
    nav.inner.forEach(function (p, e) { if (e.isConnected && (p[0] || p[1])) side.push([e, alike(e, was).indexOf(e), p]); }); alone = true; try { render(); } finally { alone = false; }
    var m = U.qs('#main'); if (m === was || location.hash !== here) return; m.style.minHeight = high + 'px'; m.style.overflowAnchor = 'none';   // (the browser's own holding on too: it moved a page that had not changed by 70 px or more, and hold() below took that for the reader's finger)
    var back = function () { if (U.qs('#main') !== m || document.querySelector('.modal-bg.open, #nav.open')) return; var N = openIn(m); Object.keys(L).forEach(function (k) { var a = L[k], b = N[k]; if (!b) return; delete L[k]; if (a.on === b.on) return; if (b.v) { if (!a.own) return; var w = b.x.value; b.x.value = a.on; if (b.x.value !== a.on) b.x.value = w; else b.x.dispatchEvent(new Event('change', { bubbles: true })); } else if (b.d) b.x.open = a.on; else if (b.x.className === 'fold-b') setFold(b.x.closest('.card'), a.on); else b.x.click(); });
      if (all.length) U.qsa('[data-xrows]', m).forEach(function (x) { var c = xbox(x), i = all.indexOf(xname(c)); if (i >= 0) { all.splice(i, 1); c.classList.add('xall'); x.remove(); } });
      side = side.filter(function (s) { var x = alike(s[0], m)[s[1]]; if (!x || x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight) return true; x.scrollLeft = s[2][0]; x.scrollTop = s[2][1]; });
      // (the keyboard was on something that comes a moment later, a matchup on the scoreboard: there again, once, unless the reader has gone on)
      var away = function () { var a = document.activeElement; return a && a !== document.body; }, at = window.scrollY; if (away() || mine !== nav.token || did.at > born) key = null;
      if (key) { focusBack(key, m); if (away()) key = null; if (window.scrollY !== at) window.scrollTo(0, at); }
    };
    // (not once the reader has moved the page. A card that comes a moment later is seen before it is painted)
    var hold = function () { if (!spots.length || U.qs('#main') !== m) return; if (Math.abs(window.scrollY - y) > 2) { spots = []; return; } var N = {}; heads(m).forEach(function (x) { N[x[0]] = x[1]; }); var s = spots.filter(function (x) { return x[0] in N; })[0], d = s ? N[s[0]] - s[1] : 0; if (Math.abs(d) > 2 && Math.abs(d) < window.innerHeight) { window.scrollTo(0, y + d); y = window.scrollY; } };
    back(); if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); y = window.scrollY; hold(); [0, 60, 300, 900].forEach(function (ms) { setTimeout(function () { back(); hold(); }, ms); });
    var mo = spots.length && window.MutationObserver ? new MutationObserver(function () { requestAnimationFrame(hold); }) : null; if (mo) mo.observe(m, { childList: true, subtree: true });
    setTimeout(function () { if (mo) mo.disconnect(); [m, U.qs('#main')].forEach(function (x) { x.style.minHeight = x.style.overflowAnchor = ''; }); }, 1000);   // (another page opened in that second is a copy of this one's frame, height included)
  }
  var current = null, OPEN = !!(window.CSS && CSS.supports && CSS.supports('selector(:open)'));   // can a list be asked whether it is open?
  // History entries are numbered (history.state.i) so the app can tell Back / Forward from a new page:
  //   - Back with a player card open closes the card and stays on the page
  //   - going Back or Forward to a page puts you where you were on it; a new page starts at the top
  //   - the page you left is kept as it stands (its filters, open cards, "show more", what was typed) and put back whole;
  //     one that can't be kept is drawn again, with its tables as they were left (docs/BUILD_NOTES.md "Tables your way")
  var nav = { i: 0, pos: {}, want: null, token: 0, y: 0, inner: new Map(), kept: [], here: null, rev: 0, moved: 0 };
  function stamp(extra) { try { history.replaceState(Object.assign({ i: nav.i }, extra || {}), ''); } catch (e) { /* ignore */ } }
  // Closing a dialog steps the history back once (ui.closeModal), and the browser takes a moment to do it: a page opened in
  // that moment is what gets undone (Safari takes longest). nav.gone: that page; nav.done: when such a step has just landed
  function reopen(h) { nav.redo = h; location.hash = h; }
  function ownBack() { return ui.selfBack && Date.now() - ui.selfBack < 5000; }
  function navInit() {
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { /* ignore */ }
    if (history.state && typeof history.state.i === 'number') nav.i = history.state.i; else stamp();
    window.addEventListener('scroll', function () { nav.pos[nav.i] = nav.y = window.scrollY; }, { passive: true });
    // what was scrolled inside the page (a wide table, a row of tabs): put back with the page
    document.addEventListener('scroll', function (e) { var t = e.target; if (t !== document && t.closest && t.closest('#main')) nav.inner.set(t, [t.scrollLeft, t.scrollTop]); }, { capture: true, passive: true });
    ['load', 'error'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.target.tagName === 'SCRIPT') e.target._done = 1; }, true); });
    // a phone drops a tab it needs the room of, and loads it again when it is looked at: where it was goes along in the tab's own storage
    var here = function () { try { sessionStorage.setItem('dp_here', JSON.stringify({ h: location.hash, y: window.scrollY, at: Date.now(), t: Object.keys(ui._tstate).filter(function (k) { return k.indexOf(location.hash + '|') === 0; }).map(function (k) { return [k, ui._tstate[k]]; }) })); } catch (e) { /* storage off */ } };
    window.addEventListener('pagehide', here); document.addEventListener('visibilitychange', function () { if (document.hidden) here(); });
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, function () { nav.token++; }, { passive: true }); }); // the reader took over: stop restoring
    ui.onModal = function () {
      pageFiles(U.qs('#main'));
      if (history.state && history.state.dpModal) return;
      try { nav.i++; history.pushState({ i: nav.i, dpModal: 1 }, ''); } catch (e) { /* ignore */ }
    };
    window.addEventListener('popstate', function () {
      var s = history.state;
      if (!s || typeof s.i !== 'number') return; // a new page (hash link): numbered in onHash
      var dir = s.i < nav.i ? -1 : 1, open = U.qs('#modal-bg').classList.contains('open');
      nav.i = s.i; nav.want = nav.pos[s.i] === undefined ? null : nav.pos[s.i];
      // the Back that closing a dialog made itself: a dialog opened right after it (a card's Add opens the claim dialog)
      // is a new one, so it gets its own history entry instead of being closed by this Back (14th usability test)
      if (ownBack()) {
        ui.selfBack = 0; if (open && ui.onModal) ui.onModal();
        if (nav.gone && location.hash !== nav.gone) reopen(nav.gone);   // it undid the page opened meanwhile
        else nav.done = Date.now();
        nav.gone = ''; return;
      }
      if (open) { var q = U.qs('dialog.ask'); if (q) q.close('no'); ui.closeModal(true); }   // (a question asked over the card goes with it)
      else if (s.dpModal) { try { if (dir < 0) history.back(); else history.forward(); } catch (e) { /* ignore */ } } // a closed card's leftover entry: step over it
    });
  }
  function onHash(e) {
    landed = {};   // another page, or a step back: DP.atNow is about a link
    var s = history.state, back = s && typeof s.i === 'number', to = e && e.newURL && e.newURL.indexOf('#') >= 0 ? e.newURL.slice(e.newURL.indexOf('#')) : '';
    if (to && to !== location.hash) {
      // (Safari can also say "a page opened" when the step has landed but before it says so: ownBack is still set then)
      if (back && (ownBack() || (nav.done && Date.now() - nav.done < 1000))) { nav.done = 0; ui.selfBack = 0; reopen(to); return; }
      if (nav.redo === location.hash) return;   // the step back itself: the page opened again is about to be drawn
    }
    nav.redo = '';
    if (nav.here && e && e.oldURL && e.oldURL.indexOf('#') >= 0) nav.here.hash = e.oldURL.slice(e.oldURL.indexOf('#'));   // (a select can have changed the page's address in place)
    if (!back && ownBack()) nav.gone = location.hash;
    if (!back) { nav.i++; stamp(); nav.want = null; }
    var dlg = U.qs('#modal-bg').classList.contains('open'), from = ui.modalFrom && ui.modalFrom();   // the name whose panel led away: the keyboard comes back to it
    ui.closeModal(true); U.qs('#picker-bg').classList.remove('open'); // following a link out of a card closes it
    nav.token++; nav.from = from; keepPage(dlg);   // (and nothing goes on scrolling for the page that was left)
    var k = back ? keptPage() : null, want = k ? k.y : back ? nav.want : null;
    if (back && want === null && nav.pos[nav.i - 1] !== undefined && s.dpModal) want = nav.pos[nav.i - 1];   // a closed card's entry: the page under it
    ui.restore = !!back; // tables come back as they were left (see ui.table)
    try { render(k); } finally { ui.restore = false; }
    lookNewer();
    if (want !== null && want > 0) goTo(want); else if (back && want === 0) window.scrollTo(0, 0);
  }
  function goTo(y) {
    var token = ++nav.token; nav.goal = { y: y, token: token };
    [0, 60, 250, 700].forEach(function (ms) { setTimeout(function () { if (token === nav.token && Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); }, ms); });
  }
  // the page about to be left, for Back: its own elements, taken out of the document as they are, so nothing on it has to be
  // remembered one by one. Not when it isn't finished (what it still waits for would never arrive), nor a page with a clock of
  // its own (the scoreboard, the auction room and the ones to try, the app; the draft room once it is open: data-moving)
  var MOVING = /^(auction-|app(-|$)|live$|try-rooms$)/, BUSY = /\b(Loading|Simulating|Projecting|Crunching|Counting|Reading|Running|Working|Checking|Writing|Searching|Scoring|Rebuilding|Sizing)\b[^.…]{0,60}…/;
  function stampOf() { var L = DP.league || {}; return [nav.rev, DP.E && DP.E.version, vw(), document.documentElement.dataset.theme, document.documentElement.dataset.scheme, (L.score || {}).asOf, DP.live && DP.live.state, DP.state.team].join('|'); }
  // is a file this page asked for still on its way? One asked for with a player's panel open (dlg) is the panel's: on a slow phone his
  // game log was still coming when "Full page" was tapped, and Back drew the list again, every fit worked out anew
  function pageFiles(m, dlg) {
    var wait = false; U.qsa('head script[src*="data/"]').forEach(function (x) { if (!x._pg) x._pg = dlg ? 1 : m; if (!x._done && x._pg === m) wait = true; }); return wait;
  }
  function keepPage(dlg) {
    var h = nav.here, m = U.qs('#main'), wait = pageFiles(m, dlg); nav.here = null;
    if (m && m._leave) m._leave();   // a view made ready out of sight and never shown goes: half made, it would count as an unfinished page
    if (!h || h.hash === location.hash || !m || m._old || MOVING.test(current) || U.qs('[data-moving]', m)) return;
    if (U.working(m) || performance.now() - nav.moved < 300 || wait || BUSY.test(m.textContent)) return;
    var a = document.activeElement; a = a && a !== m && m.contains(a) ? a : nav.from && m.contains(nav.from) ? nav.from : null;
    nav.kept = nav.kept.filter(function (x) { return x.i !== h.i; }).slice(-4).concat({ i: h.i, hash: h.hash, node: m, y: nav.y, inner: nav.inner, focus: a, title: document.title, v: stampOf(), at: Date.now(), tk: ui._tk });
  }
  function keptPage() {
    var L = nav.kept.filter(function (x) { return x.hash === location.hash && Math.abs(x.i - nav.i) < 2; }).sort(function (a, b) { return Math.abs(a.i - nav.i) - Math.abs(b.i - nav.i); }), k = L[0];
    nav.kept = nav.kept.filter(function (x) { return x !== k; });
    return k && k.v === stampOf() && Date.now() - k.at < 20 * 60000 ? k : null;
  }
  // something kept on this device changed (your team, a setting): the kept pages may say the old thing. A star or the compare
  // list only matters where it is listed, a deal kept from the Trade Finder's list not on that list, a card opened only on
  // pages of its own kind; what was looked at, or a table's own columns, doesn't
  U.onStore = function (k) {
    if (/^(recent|jump|navOpen|tcols|tviews|tourSeen|toured|newsTop|newlook|went|tradeWith|tradeLast|radarShow|alertTeam|aur_run|aur_also)$/.test(k)) return;
    var only = k === 'favs' || k === 'tabs' ? /^#\/(settings|mypage)/ : k === 'watch' ? /^#\/(home|mypage|radar|alerts)?(\?|$)|^$/ : k === 'cmp' ? /^#\/compare/ : k === 'deals' ? /^#\/(home|team|trade|mypage|settings)?([/?]|$)|^$/ : k === 'folds' ? new RegExp('^#/(settings|' + String(current).replace(/\W/g, '.') + ')([/?]|$)') : null;
    if (only) nav.kept = nav.kept.filter(function (x) { return !only.test(x.hash); }); else nav.rev++;
  };
  window.addEventListener('storage', function (e) { U.onStore(String(e.key || '').replace(/^dps?_/, '')); });   // changed in another tab
  // Another team picked in another tab: this one goes on about the old one (what it keeps would be under that team, and a reload would
  // be about the other), so it says so and asks. It doesn't follow by itself: somebody may be typing here, or have both open on purpose
  var kept = null;   // the other tab's team this one was told to leave alone
  function twoTabs() {
    var t = U.store.get('team', null), me = DP.state.team, b = U.qs('#two-tabs'), show = !!me && t !== me && t !== kept && DP.meta.gms.some(function (g) { return g.code === t; });
    if (t === me) kept = null;
    if (!show) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'two-tabs'; b.className = 'toast'; document.body.appendChild(b); b.addEventListener('click', function (e) {
      var x = e.target.closest('button'); if (!x) return;
      if (x.dataset.tt === 'go') DP.setTeam(U.store.get('team', null)); else { kept = U.store.get('team', null); twoTabs(); }
      var m = U.qs('#main'); if (m) m.focus({ preventScroll: true });
    }); }
    b.innerHTML = '<span>You switched to <b>' + esc(U.teamName(t)) + '</b> in another tab. This one is still about <b>' + esc(U.teamName(me)) + '</b>.</span><span class="tt-b"><button type="button" class="btn sm primary" data-tt="go">Switch here too</button><button type="button" class="btn sm" data-tt="stay">Leave it</button></span>';
    U.say(b.firstChild.textContent);
  }
  window.addEventListener('storage', function (e) { if (!e.key || /^dps?_team$/.test(e.key)) twoTabs(); });
  DP.keptPages = function () { return nav.kept.map(function (x) { return x.node; }); };
  // a long page intro shows its first two lines; "More" opens the rest (the page's content comes first). On a wide screen
  // only an intro of four lines or more: three short lines cost less than a tap
  function clampIntro(main) {
    var sub = U.qs('.page-head .sub', main); if (!sub || sub.classList.contains('clamp')) return;
    // more than two lines at this width, by character count: measuring the text forced a layout of the whole new page
    // before its first paint (~130 ms on a slow phone)
    var w = vw(), wide = w > 700, line = wide ? Math.min(128, (w - (w > 860 ? 290 : 40)) / 8.3) : 0;   // (letters on a line)
    if ((sub.textContent || '').length < (wide ? line * 3.05 : w * 0.31)) return;
    sub.classList.add('clamp');
    var b = document.createElement('button'); b.type = 'button'; b.className = 'sub-more'; b.textContent = 'More'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'More about this page');
    b.addEventListener('click', function () { var open = sub.classList.toggle('clamp') === false; b.textContent = open ? 'Less' : 'More'; b.setAttribute('aria-expanded', open); });
    sub.parentNode.insertBefore(b, sub.nextSibling);
  }
  // a row of tabs or choices wider than a phone starts at its left end: the chosen one comes into view (read once the page is painted)
  function showChosen(main) {
    if (vw() <= 860) setTimeout(function () {
      U.qsa('.tabs > .on, .seg > .on', main).forEach(function (on) {
        var row = on.parentNode, past = row.scrollLeft || row.scrollWidth <= row.clientWidth ? 0 : on.getBoundingClientRect().right - row.getBoundingClientRect().right;
        if (past > 0) row.scrollLeft = past + 20;
      });
      rowFades();
    }, 0);
  }
  // a page title that still starts with an emoji (the auction room's pages write their own) gets the page's line icon
  function headIcon() {
    var h = U.qs('#main .page-head h1'); if (h && current !== 'home' && !U.qs('#main .pg-star')) DP.starMark();   // (a page that drew itself again lost its star)
    var t = h && h.firstChild, m = t && t.nodeType === 3 && /^\s*(?:\p{Extended_Pictographic}[\uFE0F\u200D]*)+\s*/u.exec(t.data);
    if (m && ui.icon(current)) { t.data = t.data.slice(m[0].length); h.insertAdjacentHTML('afterbegin', ui.icon(current)); }
  }
  // the same for a card's explanation: three lines, then "More" (some ran to twelve and pushed the table off the screen). Runs
  // from the page observer below, before the new text is painted, so nothing jumps. A wide screen folds five lines or more
  // (measured there, since a card can be half the page; one in a closed view goes by its length)
  function clampHints() {
    var wide = vw() > 700;
    U.qsa('#main .hint:not([data-h])').forEach(function (p) {
      var n = (p.textContent || '').length;
      p.setAttribute('data-h', '1'); if (n < (wide ? 330 : vw() * 0.46) || U.qs('button, select, input', p)) return;
      if (wide && (p.offsetHeight ? p.offsetHeight < 88 : n < 640)) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'hm'; b.textContent = 'More'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'More of this explanation');
      b.addEventListener('click', function (e) { e.stopPropagation(); var open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open); b.textContent = open ? 'Less' : 'More'; });
      p.appendChild(b);
    });
  }
  // phones: the cards after a page's first ones start as their heading and a line on what is inside (data-fold="..." on the
  // card); a tap opens one, and it stays open on this device (`folds`: the cards somebody opened, by page and heading, so one
  // opened on a player's page is open on the next player's). The closed look is CSS alone (app.css [data-fold]), so nothing
  // jumps while a page fills in; this adds the button that a tap, a keyboard and a screen reader use
  var folds = function () { var a = U.store.get('folds', []); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; };
  function foldCards() {
    var was = null;
    U.qsa('#main .card[data-fold]:not([data-fw])').forEach(function (c) {
      var h = U.qs('h2, h3', c); if (!h || h.parentNode !== c) return;
      // (its name without what changes in it: "3 changes", a lock time; with them an open card closed when one was made)
      var t = h.cloneNode(true); U.qsa('.badge, .small', t).forEach(function (x) { x.remove(); });
      var name = t.textContent.trim(), k = current + '|' + (c.id || name), b = document.createElement('button');
      c.setAttribute('data-fw', '1'); b.type = 'button'; b.className = 'fold-b'; b.setAttribute('aria-label', 'Show or hide: ' + name);
      if (!was) was = folds();
      if (was.indexOf(k) >= 0) c.classList.add('fo');
      b.setAttribute('aria-expanded', String(c.classList.contains('fo')));   // (a link can have opened it already)
      b.addEventListener('click', function () {
        var open = !c.classList.contains('fo'), a = folds().filter(function (x) { return x !== k; });
        if (open) a.push(k); U.store.set('folds', a.slice(-40)); setFold(c, open);
      });
      // the heading keeps its own name for a screen reader (with the button in it, it was read twice: "IR slots Show or hide: IR slots")
      if (!h.getAttribute('aria-label')) { t = h.cloneNode(true); U.qsa('[aria-hidden="true"]', t).forEach(function (x) { x.remove(); }); h.setAttribute('aria-label', t.textContent.replace(/\s+/g, ' ').trim()); }
      h.appendChild(b);
    });
  }
  function setFold(c, open) {
    c.classList.toggle('fo', open); var b = U.qs('.fold-b', c); if (b) b.setAttribute('aria-expanded', String(open));
    if (open) { U.qsa('.tbl-wrap', c).forEach(edgeFade); focusScrollersSoon(); }   // a closed table has no width to measure
  }
  // a link to something in a closed card opens the card first
  DP.unfold = function (t) { var c = t && t.closest('.card[data-fold]'); if (c && !c.classList.contains('fo')) setFold(c, true); };
  // keyboard focus across a redraw: a page that redraws after a button press (a lineup move, a draft pick) would drop
  // focus to <body>, and a keyboard user would have to tab back from the top. Remember the focused control by its id or
  // data-* attribute, redraw, then focus the same control again, or failing that another control naming the same
  // player (data-swap="X" becomes data-sel="X"), or a control with the same text
  function twins(m, lab, root) { m.lab = lab; return U.qsa(m.tag.toLowerCase(), root).filter(function (b) { return lab ? b.getAttribute('aria-label') === lab : (b.textContent || '').trim().slice(0, 60) === m.txt; }); }
  function focusMark(root) {
    var a = document.activeElement;
    if (!a || a === document.body || !root || !root.contains(a)) return null;
    var m = { id: a.id, tag: a.tagName, txt: (a.textContent || '').trim().slice(0, 60), attrs: [], ti: a.tabIndex, bid: a.dataset.quick || a.dataset.cbid ? 1 : 0, kb: true };
    if (m.bid) { try { m.kb = a.matches(':focus-visible'); } catch (e) { /* a browser that can't say */ } }   // a bid by mouse or finger: the page stays where it is
    for (var i = 0; i < a.attributes.length; i++) { var at = a.attributes[i]; if (/^data-/.test(at.name) && at.value && at.value.length < 120) m.attrs.push([at.name, at.value]); }
    if (!m.id && !m.attrs.length && !m.bid) m.nth = twins(m, a.getAttribute('aria-label'), root).indexOf(a);
    // what is being typed in a box survives the page drawing itself again (a bid amount while the auction runs)
    if (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit)$/i.test(a.type) || a.tagName === 'TEXTAREA') { m.val = a.value; try { m.sel = [a.selectionStart, a.selectionEnd]; } catch (e) { /* number inputs have none */ } }
    return m;
  }
  function focusBack(m, root, keepVal) {
    if (!m || !root) return;
    var mb = U.qs('#modal-bg'); if (mb && mb.classList.contains('open')) return;   // a dialog opened: it takes the focus
    var a = document.activeElement; if (a && a !== document.body && root.contains(a)) return; // the page already put focus somewhere
    var cand = m.id ? document.getElementById(m.id) : null, css = window.CSS && CSS.escape ? CSS.escape : function (x) { return String(x).replace(/["\\]/g, '\\$&'); };
    // only a control the keyboard can reach: not a hidden twin of it (a slot pill that leaves the Tab order where the
    // row's own Move button shows: ninth usability test)
    var reach = function (x) { return x && !x.disabled && x.offsetParent !== null && (x.tabIndex >= 0 || m.ti < 0) && !x.closest('[aria-hidden="true"]'); };
    var first = function (sel) { return U.qsa(sel, root).filter(reach)[0] || null; };
    if (cand && !reach(cand)) cand = null;
    // the same control: every data- attribute alike first (+0.5 on a lot, not that lot's +0.1), then any one of them
    if (!cand && m.attrs.length) cand = first(m.tag.toLowerCase() + m.attrs.map(function (x) { return '[' + x[0] + '="' + css(x[1]) + '"]'; }).join(''));
    // (an amount or a direction says nothing about whose control it is: after "Bid $1.4M" the focus went to the next player
    // with a $1.4M button, off the screen, and the next Enter or click was a bid nobody meant. Dec 24, 2026)
    m.attrs = m.attrs.filter(function (x) { return !/^data-(amt|cbid|qmv)$/.test(x[0]); });
    for (var i = 0; !cand && i < m.attrs.length; i++) cand = first('[' + m.attrs[i][0] + '="' + css(m.attrs[i][1]) + '"]');
    if (!cand && m.attrs.length) {
      var vals = m.attrs.map(function (x) { return x[1]; });
      var hit = function (b) { if (!reach(b)) return false; for (var j = 0; j < b.attributes.length; j++) if (/^data-/.test(b.attributes[j].name) && vals.indexOf(b.attributes[j].value) >= 0) return true; return false; };
      cand = U.qsa(m.tag === 'BUTTON' ? 'button' : 'button, a[href], input, select', root).filter(hit)[0] || U.qsa('button, a[href], input, select', root).filter(hit)[0] || null;   // a button for a button (his Move, not his name)
    }
    if (!cand && m.nth >= 0 && (m.lab || m.txt)) { var tw = twins(m, m.lab, root); cand = [tw[m.nth], tw[0]].filter(reach)[0] || null; }
    if (!cand && m.txt && !m.bid && !m.lab) cand = U.qsa(m.tag.toLowerCase(), root).filter(function (b) { return reach(b) && (b.textContent || '').trim().slice(0, 60) === m.txt; })[0] || null;
    if (cand && !cand.disabled && cand.offsetParent !== null) {
      try { cand.focus({ preventScroll: true }); } catch (e) { cand.focus(); }
      // the text, and where the cursor was in it: a box drawn again with the same text puts the cursor at its start, and
      // the next letter typed lands in front ("pospi" came out "ipsop": auction usability test)
      if (keepVal && m.val !== undefined) { if (cand.value !== m.val) cand.value = m.val; if (m.sel && m.sel[0] !== null) { try { cand.setSelectionRange(m.sel[0], m.sel[1]); } catch (e) { /* number inputs */ } } }
      // the control moved off screen (a player swapped to another row): bring it into view, as little as needed
      var r = cand.getBoundingClientRect(); if (m.kb && (r.bottom > window.innerHeight || r.top < 0)) { try { cand.scrollIntoView({ block: 'nearest' }); } catch (e) { /* old browser */ } }
    }
  }
  // a part of the page drawing itself again on a timer (the auction and draft rooms): focus and half-typed text stay
  DP.keepFocus = function (root, fn) { var m = focusMark(root); fn(); focusBack(m, root, true); };
  DP.focusMark = focusMark; DP.focusBack = function (m, root, val) { focusBack(m, root, !!val); };
  // brings a card into view after a link that names it (at=<id>): cards above it may still be filling in, so it looks
  // again for a few seconds, until the reader scrolls, taps or types
  function goAt(id) {
    var token = ++nav.token, now = ui.bring(id); if (now) DP.unfold(now);   // open from the first look, not a moment later
    [0, 80, 300, 800, 1600, 2800, 4500].forEach(function (ms) {
      setTimeout(function () {
        var t = token === nav.token && ui.bring(id); if (!t) return;
        for (var d = t.closest('details'); d; d = d.parentNode.closest('details')) d.open = true;
        if (ms < 800) DP.unfold(t);   // once: closing it again right away is up to the reader
        var gap = ui.headH(t) + 10, r = t.getBoundingClientRect();
        if (Math.abs(r.top - gap) > 3) window.scrollTo(0, Math.max(0, window.scrollY + r.top - gap));
      }, ms);
    });
  }
  DP.goAt = goAt;
  // the card the address in the bar was opened for, for a page that puts it first (null on every other visit); it stays when the page draws itself again
  var landed = {}; DP.atNow = function () { return landed.here === location.hash ? landed.at : null; };
  function render(k) {   // k: a kept page to put back
    if (waits && waits()) return;
    // an address from before a page moved: put the new one in its place (no new history entry, no second draw)
    var h = U.parseHash(), mv = movedTo(h.route, h.q, h.arg), was0 = h.route, at = null;
    if (mv) h = { route: mv[0], q: mv[1] || {}, arg: mv[2] || null };
    if (h.q.at) { at = h.q.at; delete h.q.at; }
    if (mv || at) { try { history.replaceState(history.state, '', U.hash(h.route, h.arg, h.q)); } catch (e) { /* the page still opens */ } h = U.parseHash(); }
    if (at) landed = { here: location.hash, at: at };
    var parts = partsOf(h.route, h.q.arrange), J = joined(h.route);
    if (parts.join() === 'odds' && current === h.route && !k && !at && !mv && !ui.restore && (J && button(h.route, h.q)) === nav.btn) { oddsHere(); return; }
    if (parts.length) { fetchPart(parts, h.route, k, at, mv ? was0 : null); return; }
    // the first page of the auction room on this device: its section comes with the site's next start (no room to remember it: the page alone)
    if (DP.AUC_LINK.test(h.route) && DP.auctionQuiet() && U.store.set('aur_link', 1) && !DP.auctionQuiet()) { location.reload(); return; }
    if (h.route === 'draft-room' && DP.draftQuiet() && U.store.set('dr_link', 1) && !DP.draftQuiet()) { location.reload(); return; }
    var missing = DP.pages[h.route] ? null : h.route;
    // a link to a page that doesn't exist (an old bookmark, a typo) opens the home page with a note, not silently;
    // inside the fantasy app (app-…) its own home
    var fallback = missing && /^app(-|$)/.test(missing) && DP.pages.app ? 'app' : 'home';
    // a team that isn't in the league in the address (an old or mistyped link): as if none was named (the signing view
    // and others stopped with "Something went wrong")
    if (h.q.team && !/^(all|none)$/.test(h.q.team) && !/^(app|auction)-|^app$/.test(h.route) && DP.E && DP.E.rosters && !Object.prototype.hasOwnProperty.call(DP.E.rosters, h.q.team)) delete h.q.team;
    // the same for a week the season doesn't have (w=0, w=99)
    if (h.q.w && /^(matchup|calendar|pickup|schedule)$/.test(h.route) && DP.E && DP.E.weeks && !DP.E.weeks[h.q.w - 1]) delete h.q.w;
    var page = DP.pages[h.route] || DP.pages[fallback];
    var route = DP.pages[h.route] ? h.route : fallback;
    var fm = current === route ? focusMark(U.qs('#main')) : null, nm = current === route ? focusMark(U.qs('#nav')) : null;
    // a page change started from a link or button on the page (not the first load): the new page's heading gets focus,
    // so the keyboard and screen readers start at the new content instead of at the top of the document
    var ae = document.activeElement, fromPage = current !== null && current !== route && ae && (ae !== document.body || Date.now() - (U.acted || 0) < 2500) && !U.qs('#modal-bg').contains(ae);   // (acted: what was pressed can be gone by now, like the practice auction's Start)
    var navCur = route === 'player' ? 'players' : route;
    U.qs('#nav').innerHTML = navHtml(navCur); DP._navCur = navCur; var btn = nav.btn;
    famTabs(route);
    if (!DP.menuEditing(navCur)) menu(false);   // (a phone's menu stays open while it is being changed)
    if (nm && (vw() > 860 || U.qs('#nav.open'))) focusBack(nm, U.qs('#nav'));
    // the fantasy app's pages get phone-sized tap targets and their own menu (app.css body.fxapp)
    document.body.classList.toggle('fxapp', /^app(-|$)/.test(route));
    document.body.classList.toggle('aurapp', /^auction-/.test(route)); document.body.classList.remove('inroom', 'bdalone');   // (the room on a wide screen fills the window: pages-auctiondraft.js)
    tabbar(route); ui._tn = 0; ui._tk = k ? k.tk : [];
    // a fresh <main> each render: pages attach click handlers to it, and a reused node would stack them
    // (one click firing several times, e.g. a Mock Draft pick taken twice) and leak them onto other pages
    var old = U.qs('#main'), main = k ? k.node : old.cloneNode(false);
    // a new page starts at the top. Scrolled there before the new content goes in, as well as after: left at the old
    // page's spot while the new one is laid out, the browser's scroll anchoring (it keeps what was on screen in place)
    // later moved the page down when something went in above, such as the "Fantrax data out of date" banner
    // (flows: a new page starts at the top)
    // another player on the same page is a new page too, unless somebody steps through a list with the arrows: then the same
    // part of the next one stays on screen, to compare (step.js; a name picked in the search opened halfway down the page). And so is
    // another view of the same page, one of the buttons under the tabs (nav.btn, famTabs): the search and a link far down open it too
    var fresh = current !== route, top = fresh || btn !== nav.btn || route === 'player' && nav.arg !== h.arg && !DP.stepping; DP.stepping = 0; nav.arg = h.arg;
    if (top) window.scrollTo(0, 0);
    // drawn again after a tap, the page stays where it is: what comes a moment later stood there before. Firefox moved along with it (54 px on the Draft
    // Center at every filter), so the browser's holding on is off for a second, as in again()
    var stay = !k && !top && !at; if (!k) main.style.overflowAnchor = stay ? 'none' : ''; if (stay) setTimeout(function () { main.style.overflowAnchor = ''; }, 1000);
    old.parentNode.replaceChild(main, old); U.page = main; nav.inner = k ? k.inner : new Map(); if (top) nav.y = 0;
    ui._again = !k && (ui.restore || !fresh && ui._at === location.hash) ? {} : null; ui._at = location.hash;   // ui.table: tables come back as they were left
    ui.tipHide(); if (DP.tset) DP.tset.headOff();
    // the fantasy app's league clock: waivers, review windows and offers whose time has come settle before the page shows
    if (/^app(-|$)/.test(route) && DP.FX && DP.FX.runDue) { try { DP.FX.runDue(); } catch (e) { console.error(e); } }
    if (k) document.title = k.title;
    else try {
      document.title = (joined(route) ? DP.viewName(route, h.q) + ' · ' : page.title ? page.title + ' · ' : '') + 'Dynasty Puck HQ'; // before render: a page may set its own
      page.render(main, h);
    } catch (e) {
      console.error(e);
      main.innerHTML = '<div class="callout bad"><b>Something went wrong rendering this page.</b><br><span class="small">' + esc(e.message) + '</span> <button type="button" class="btn sm" data-simagain>Try again</button></div>';
    }
    // a link to a page that doesn't exist (an old bookmark, a typo) says so instead of quietly showing the dashboard
    // (fresh-eyes test)
    current = route; nav.here = { i: nav.i, hash: location.hash }; if (!k) main._day = dayNow();
    if (k) {   // all of it is there, so it is at its place before it is seen
      nav.moved = 0; window.scrollTo(0, nav.y = k.y); k.inner.forEach(function (p, e) { e.scrollLeft = p[0]; e.scrollTop = p[1]; });
      focusScrollersSoon(); DP.starMark(true);
      if (k.focus) { try { k.focus.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
      return;
    }
    clampIntro(main); headIcon(); showChosen(main);
    DP.starMark(true);
    if (DP.newLook) DP.newLook(main, route);   // what's different, once, for somebody who knew the old menu (pages-tour.js)
    // Fantrax data older than the rest of the build (no API key, or Fantrax down): say so on every page, since rosters,
    // lineups, contracts and standings then miss every move since that date. Not in the auction room, which runs on its own
    // copy taken at setup (the setup page, where the budgets come from HQ's cap sheets, keeps it), and not in the fantasy app
    // (app, app-*), which keeps its own league: its rosters, lineups and standings are the app's, whatever Fantrax's age
    if (U.fxStale() && !/^(auction-(?!setup)|app($|-))/.test(route) && !U.qs('[data-moving]', main)) main.insertAdjacentHTML('afterbegin', '<div class="callout warn small fxstale" role="status">' + ui.icon('alert') + ' <b>Rosters, lineups, contracts and standings are from ' + esc(U.fxText()) + '</b>' + (route === 'home' || route === 'data' ? ', the last time Fantrax answered: Fantrax\'s league API needs a key, and moves made after that aren\'t in here yet. NHL stats, games and projections are ' + (U.buildOld() ? 'from ' + esc(U.builtText()) + '.' : 'current (' + esc(U.builtText()) + ').') + (DP.E.RULES.tradeDeadline && DP.E.now() < new Date(DP.E.RULES.tradeDeadline) ? ' The key is needed before the trade deadline (' + esc(DP.E.deadlineText()) + '): the hometown discount is worked out from the nightly roster record.' : '') : ' (Fantrax now needs an API key).' + (U.buildOld() ? '' : ' NHL stats are current.')) + (route === 'data' ? '' : ' <a href="#/data">What this means for you</a>') + '</div>');
    if (!NO_NOTE.test(route) && !U.qs('[data-moving]', main)) main.insertAdjacentHTML('afterbegin', DP.dataNote());
    if (missing && /^app(-|$)/.test(missing) && !DP.FX) main.insertAdjacentHTML('afterbegin', '<div class="callout info small" role="status">The prospective fantasy app is put away for now: the league is staying with Fantrax.' + (DP.auctionQuiet() ? '' : ' The <a href="#/auction-room">Auction room</a> is still here.') + '</div>');
    else if (missing && missing !== 'home') main.insertAdjacentHTML('afterbegin', '<div class="callout warn small" role="status">There is no page called “' + esc(missing) + '”, so here is the ' + (fallback === 'app' ? 'app\'s home page' : 'home page') + ' instead. The menu lists every page.</div>');
    if (fm) focusBack(fm, main);
    else if (fromPage) { var h1 = U.qs('h1', main) || main; if (h1 !== main) h1.setAttribute('tabindex', '-1'); try { h1.focus({ preventScroll: true }); } catch (e) { h1.focus(); } }
    main.insertAdjacentHTML('beforeend', '<div class="foot">Data updated ' + esc(U.builtText()) + (DP.live && DP.live.state === 'ok' ? ', Fantrax live' : U.fxStale() ? ', Fantrax from ' + esc(U.fxText()) : '') + ' · projections are estimates, not facts · <a href="' + (DP.methodOf ? DP.methodOf(route, h.q) : '#/rules?view=methods').replace(/&/g, '&amp;') + '">methods</a> · <a href="#/data">data</a><br><button type="button" class="foot-w" data-words="1">Words on this page</button>' + (/^auction-/.test(route) && (U.store.get('aur_conn', null) || {}).mode === 'server' && !(route === 'auction-plan' && DP.auctionQuiet()) ? '' : ' <button type="button" class="foot-w" data-wrong="1">Something wrong here?</button>') + '</div>');
    if (top) window.scrollTo(0, 0);
    if (at) goAt(at);
    if (mv && was0 && DP.sayMoved) DP.sayMoved(was0);
  }
  DP.render = function () { render(); };
  // the skip button (first Tab stop): to the page's heading (the app's pages: the content under its tab row)
  (function () {
    var sk = document.getElementById('skip'); if (!sk) return;
    sk.addEventListener('click', function () {
      var main = U.qs('#main'), t = U.qs('h1', main) || main;
      if (t !== main) t.setAttribute('tabindex', '-1');
      try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
      try { t.scrollIntoView({ block: 'start' }); } catch (e) { /* old browser */ }
    });
  })();
  // keyboard access to tables that scroll sideways (axe scrollable-region-focusable): a .tbl-wrap that overflows and has
  // nothing focusable inside gets tabindex=0, role=region and its card's heading as its name. Checked after the page has
  // painted (reading scrollWidth before would force an extra layout), again when content arrives late or the width changes
  // ui.clampTxt notes: once painted, the ones the three-line clamp cuts off get a "more" button after them. Re-run after
  // every change and resize, so a note that only gets cut off when the screen narrows gets its button too (a row hidden
  // behind "Show all" has no height yet: it is checked when shown)
  function clampCheck() {
    U.qsa('#main .tclamp:not(.open)').forEach(function (s) {
      var nx = s.nextElementSibling;
      if (!s.offsetHeight || (nx && nx.classList.contains('tcl-more')) || s.scrollHeight <= s.clientHeight + 1) return;
      if (s.scrollHeight <= s.clientHeight * 4 / 3 + 2) { s.classList.add('open'); return; }   // one line over: "more" would take that line itself
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tcl-more'; b.textContent = 'more'; b.setAttribute('aria-expanded', 'false');
      s.parentNode.insertBefore(b, s.nextSibling);
    });
  }
  // a table's row is named by its first cell with a word in it, so that somebody going down a column with a screen reader hears whose
  // number it is (ui.table does it itself; these are the ones a page writes)
  function rowNames() {
    U.qsa('#main tbody, #modal-body tbody').forEach(function (tb) {
      var n = tb.rows.length, r0 = tb.rows[0]; if (!n || tb._rn === n && tb._r0 === r0) return;
      tb._rn = n; tb._r0 = r0;
      for (var i = 0; i < n; i++) {
        var r = tb.rows[i], a = r.cells[0], b = r.cells[1], c = a && /[a-z]/i.test(a.textContent) ? a : b && /[a-z]/i.test(b.textContent) ? b : null;
        if (!c || r.cells.length < 2 || c.colSpan > 1 || a.tagName === 'TH' || a.getAttribute('role') || b.getAttribute('role')) continue;
        c.setAttribute('role', 'rowheader');
      }
    });
  }
  function focusScrollers() {
    clampCheck(); rowNames();
    U.qsa('#main .tbl-wrap:not([tabindex]), #modal-body .tbl-wrap:not([tabindex]), #main .ticker:not([tabindex])').forEach(function (w) {
      if (w.scrollWidth <= w.clientWidth + 1 && w.scrollHeight <= w.clientHeight + 1) return;
      if (w.querySelector('a[href], button, input, select, textarea, summary, [tabindex]')) return;
      var c = w.closest('.card'), hd = c && c.querySelector('h2, h3'), name = w.getAttribute('aria-label') || (hd ? hd.textContent.replace(/^[^A-Za-z0-9]+/, '').trim() : '');
      w.setAttribute('tabindex', '0'); w.setAttribute('role', 'region'); w.setAttribute('aria-label', (name || 'Table') + ' (scrolls)');
    });
  }
  // a table with more columns off to the right fades at that edge, so a phone shows the table goes on (HQ usability
  // test: nothing said a wide table scrolled). Only the right edge: on phones the name column stays put on the left
  function edgeFade(w) {
    var more = w.scrollWidth - w.clientWidth > 1 && w.scrollLeft < w.scrollWidth - w.clientWidth - 1;
    if (w.classList.contains('more-r') !== more) w.classList.toggle('more-r', more);
    // it fits: no scroll box needed, so its header can stay in view while the page scrolls (app.css .tbl-wrap.fits)
    var fits = w.scrollWidth <= w.clientWidth + 1 && !w.style.maxHeight;
    if (w.classList.contains('fits') !== fits) w.classList.toggle('fits', fits);
    if (w.classList.contains('wide') === fits) w.classList.toggle('wide', !fits);   // the name column stays while it is scrolled sideways
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('scroll', function (e) {
    var t = e.target; if (t && t.classList && t.classList.contains('tbl-wrap')) edgeFade(t);
  }, { capture: true, passive: true });
  var fsTimer = null;
  function focusScrollersSoon() { clearTimeout(fsTimer); fsTimer = setTimeout(function () { focusScrollers(); U.qsa('#main .tbl-wrap, #modal-body .tbl-wrap').forEach(edgeFade); rowFades(); if (DP.tset) DP.tset.heads(); DP.starMark(); }, 500); }
  DP.focusScrollers = focusScrollers;
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.body) {
    new MutationObserver(function (ms) { clampHints(); foldCards(); headIcon(); if (DP.steppers) DP.steppers(); if (ms.some(function (m) { return m.target.closest && m.target.closest('#main, #modal-body'); })) { focusScrollersSoon(); if (ms.some(function (m) { return m.target.closest && m.target.closest('#main') && !m.target.closest('.av, [data-ahead]') && !(m.addedNodes[0] && (m.addedNodes[0].className === 'noimg' || (m.addedNodes[0].dataset || {}).ahead)); })) nav.moved = performance.now(); } })
      .observe(document.body, { childList: true, subtree: true });
    // (a table that no longer fits gets its scroll box back at the next frame: for half a second it hung out of the page)
    window.addEventListener('resize', function () { requestAnimationFrame(function () { U.qsa('#main .tbl-wrap.fits, #modal-body .tbl-wrap.fits').forEach(edgeFade); }); focusScrollersSoon(); });
  }
  // an error in a page's delayed work (a simulation, lazily loaded data) would leave its "Loading…" text up for good:
  // replace it with a message and a reload button instead
  function stuckError(msg, run) {
    try {
      if (run && DP.simNo && !DP.simBusy()) DP.simNo();   // (one of a page's own simulations)
      var box = U.qs('#main .lz');
      if (!box || box.dataset.err || !/(Loading|Simulating|Projecting|Crunching|Counting|Reading)/i.test(box.textContent || '') || box.textContent.length > 200) return;
      box.dataset.err = '1';
      box.innerHTML = '<div class="callout bad"><b>Something went wrong on this page.</b> <span class="small">' + esc(msg || 'Unknown error') + '</span> <button class="btn sm" type="button">Reload</button></div>';
      U.qs('button', box).addEventListener('click', function () { location.reload(); });
    } catch (e) { /* nothing more to do */ }
  }
  DP.stuckError = stuckError;
  // (not an error in a data file that arrived cut off: the page that asked for it goes on, and says itself what is missing)
  // (nor one that isn't the site's own: a browser extension's, or the browser's note about a box that changed its size twice. Opened from a folder, a browser doesn't say whose an error is)
  window.addEventListener('error', function (ev) { var f = (ev && ev.filename) || ''; if ((f ? f.indexOf(location.origin + '/') === 0 : location.protocol === 'file:' || !/^Script error/.test(ev.message || '')) && !/\/data\/[^?]*\.js/.test(f) && !/^ResizeObserver/.test(ev.message || '')) stuckError(ev.message, 1); });
  window.addEventListener('unhandledrejection', function (ev) { stuckError(ev && ev.reason && ev.reason.message); });
  DP.go = function (route, arg, q) { location.hash = U.hash(route, arg, q); };

  // ------------------------------------------------------------ global search (jump.js)
  // extra words people type for a page that aren't in its name
  // (the service worker can hand out an older engine.js, without DP.yr, with this file: the site must still start)
  var yr = function (k) { return DP.yr ? DP.yr(k) : String((parseInt((DP.meta || {}).season, 10) || 2026) + k); };
  var PAGE_WORDS = { yours: 'color colour scheme schemes theme dark light night mode palette design skin look and feel background accent club team colors nhl customize customise personalize personal own ui custom color blind colorblind blindness deutan protan tritan red green high contrast accessibility menu dashboard team hub player card my page first start page phone tabs change arrange hide', 'try-cards': 'player card design look quick view build your own customize hockey card hat trick pieces', 'team-colors': 'badge logo crest emblem shield design color survey pick your team colour letters', 'try-rooms': 'auction room formats layouts designs draft room compare feedback vote', app: 'fantasy app replacement prototype league home fantrax alternative', 'app-rules': 'rulebook constitution league rules bylaws cap contracts elc rfa auction bands graduation playoffs deadline app', 'app-team': 'lineup roster set lineup bench minors ir app', 'app-match': 'matchup head to head app', 'app-news': 'news injuries headlines line changes power play hot cold player news app', 'app-season': 'play out the season simulate playoffs bracket champion title draft order app', 'app-players': 'free agents add drop waivers claim app', 'app-trades': 'trade offer propose block app', 'app-league': 'standings schedule bracket app', 'app-moves': 'transactions activity adds drops trades log app', 'app-msgs': 'messages direct message dm chat private talk trade talk managers inbox app', 'app-off': 'offseason center decisions rfa elc re-sign', 'app-auction': 'auction room couchmanagers bid nominate free agent ufa', 'app-draft': 'draft room prospect minor league draft pick clock queue', 'app-commish': 'commissioner settings veto approve waivers app', 'app-lab': 'rules lab what if scoring format categories rotisserie roto all-play matchup wins playoff teams rule change vote commissioner app', 'app-cmtools': 'commissioner tools override edit roster contract salary penalty dead cap waive draft pick move undo log app', 'app-sched': 'schedule maker next season head to head matchups round robin division rivals strength of schedule draw commissioner app', 'app-plan': 'fantrax vs our app pros cons going live', 'app-net': 'league server shared league join code multiplayer every manager online sync commissioner setup app', 'auction-room': 'auction room couchmanagers live bid nominate max bid proxy free agent ufa summer', 'auction-calls': 'contract calls decisions keep let go elc rfa graduates extension re-sign offseason action google sheet paste auction', 'auction-plan': 'auction plan game plan targets target price walk away stop price budget by position who to bid on private my plan', 'auction-market': 'auction market prices estimates inflation money left players left position needs bargains overpays afford', 'auction-board': 'auction draft board tv full screen second monitor big screen watch spectator view only', 'auction-log': 'auction bid history log every bid sold', 'auction-results': 'auction results who won winning bid price years term contract sheet export csv copy google sheets print hometown discount',
    'auction-recap': 'auction recap how it went review story biggest fight best value overpay most bids share picture group chat', 'auction-teams': 'auction budgets money left open spots max bid cap space cap sheet contracts on the books next season room', 'auction-rules': 'auction rules clock overnight pause nominations tokens turns hometown discount contract bands', 'auction-admin': 'auction commissioner pause resume undo bid take down settings passwords backups restore', 'auction-setup': 'auction sign in login password server setup practice room bots', adp: 'adp average draft position fantrax market drafters undervalued overvalued consensus', live: 'score scoreboard games tonight', fa: 'waivers pickups add', cap: 'salary salaries payroll space dead penalties drop dropping a player cost calculator', offseason: 'rfa ufa elc re-sign extension roster planner future contracts expiring ' + yr(1) + ' next season',
    auction: 'bid ufa budget', trade: 'simulator analyzer three team cap space', finder: 'ideas partners targets', history: 'trades log roster moves', picks: 'draft picks', cats: 'categories needs strengths partners',
    radar: 'prospects news risers fallers rankings', prospects: 'mnr graduation minors pipeline', draft: 'rookie draft board draft day live picks on the clock', mock: 'mock draft', 'draft-room': 'live draft room prospect draft on the clock queue pick practice draft sign in board tv', matchup: 'h2h weekly lineup odds try a lineup swap what if', season: 'playoff odds simulation',
    standings: 'record seeds playoffs', values: 'trade value chart rankings', windows: 'contender rebuild title odds', preview: 'matchups lineup watch', schedule: 'streaming games off-nights playoffs',
    injuries: 'injury ir depth lines', rules: 'methods how it works model glossary', data: 'updates upload sources freshness', alerts: 'email push notifications calendar reminders', compare: 'versus side by side',
    leaders: 'leaderboards best top', punt: 'punt planner punting strategy give up categories build hits pim ratios re-rank values without categories', draftrace: 'draft race tank tanking lottery first overall pick worst record reverse standings rebuild what a win costs pick value', usage: 'ice time toi minutes usage power play pp time deployment role who plays more', aging: 'aging curves age peak decline old veterans when do players peak how fast decline goals assists hits', power: 'power rankings ranking rank best team weekly movers who is the best',  moves: 'transactions adds drops pickups waivers log moves best pickups got away activity',  tour: 'start here tour help guide new how to getting started what is',  tape: 'tale of the tape compare teams team vs team head to head side by side matchup',  lines: 'line changes power play pp1 promotion demotion scratch depth chart goalie starter', movers: 'market movers value risers fallers stock trend dynasty value history', outlook: 'category outlook heatmap next week categories weak strong thin chance to win each category', rankings: 'rankings hub every ranking consensus compare models best team who is best', elo: 'elo ratings luck schedule luck lucky unlucky all-play results rating model', breakout: 'breakout watch young players rising role promotion sleepers prospects ready', scenarios: 'scenario builder what if pick winners playoff odds scenarios simulate picks', calendar: 'weekly calendar schedule this week days nights back to back who plays when games per day', rater: 'player rater actual production this season z-score best players so far real stats ranking', fixtures: 'season grid schedule fixtures results calendar every week whole season remaining strength of schedule', trophies: 'trophy case badges achievements perfect week blowout heist streak records', feed: 'league feed timeline activity what happened news recent everything moves trades lines', mypage: 'my page build custom dashboard widgets layout personal home customize', path: 'title path what it takes win the title championship odds best trade target add who would help most', stacks: 'nhl team stacks clubs exposure schedule which teams own oilers', scorecard: 'model scorecard accuracy calibration brier how good are the odds predictions upsets favorites', grades: 'gm report cards grades grade report card manager best gm lineup calls waiver wire trades luck', records: 'record book records best week most goals hits streaks blowout history', rivals: 'rivalries head to head all-play matrix standings race who has my number bump chart', form: 'hot cold streaks last 14 days form trending recent', nhlteams: 'nhl standings team stats power play pp% penalty kill pk% wild card division record last 10 streak shots against playoff schedule clubs', pickup: 'pickup planner streaming add drop waivers this week free agent matchup', wjc: 'world juniors wjc u20 junior championship international canada usa sweden finland', scout: 'opponent scouting report lineup tuned matchup swing categories', commish: 'commissioner rules checks cap roster limit goalie minimum ir graduation audit', playoffs: 'playoff picture bracket clinch eliminated magic number seeds schedule', deadline: 'trade deadline buyers sellers rentals hometown discount countdown', luck: 'regression luck shooting percentage hot cold sell high buy low trade targets', shots: 'shot quality expected goals xg high danger chances scoring chances moneypuck finishing gsax goals saved above expected xga corsi on ice xg share', weekly: 'recap newsletter results last week standings movers players of the week', awards: 'wrapped mvp recap season so far season in review year in review pictures champion iron man my year', signing: 'sign drop what-if', team: 'roster my team hub', home: 'dashboard start', players: 'all players stats projections' };
  DP.PAGE_WORDS = PAGE_WORDS;   // the search itself: jump.js

  // the precomputed season simulation's result for right now, or null (also used by tools/test/flows_check.js)
  DP.simPreFor = function (SP) {
    var Eb = DP.E;
    if (!SP || !SP.res || SP.built !== DP.meta.built || DP.overrideInfo) return null;
    var day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Eb.now());
    var lw = Eb.lockWeek(), nw = Eb.nowWeek();
    var hit = [SP].concat(SP.alt || []).filter(function (x) { return x.day === day && x.lw === lw && x.nw === nw; })[0];
    var res = hit && (hit.res || SP.res);
    return res && res.length === Eb.teams.length ? res : null;
  };

  // ------------------------------------------------------------ boot
  // the data files the page loads before anything else (index.html), and what is wrong on screen when one didn't come through
  // (missing, or cut off half way). Without the prospect or the research file the pages still draw, with numbers that look
  // fine and aren't, so every page says it. (Without data/league.js there is nothing to show: noData below. A missing
  // data/sim.js costs nothing: the season is simulated on the device.)
  var PARTS = [['prospects', 'prospect data', 'every prospect\'s value, and the trade, pick and team values that count prospects, are off'],
    ['research', 'injury list and NHL line charts', 'nobody shows as injured, and lineups and odds count hurt players as healthy'],
    ['radar', 'Prospect Radar', 'prospect scores and trends are missing'], ['draft', 'draft class', 'the Draft Center has no players to show'],
    ['nhlmoves', 'NHL roster moves', 'call-ups, send-downs and NHL trades are missing']];
  var retry = '<button type="button" class="btn sm" onclick="location.reload()">Try again</button>';
  var NO_NOTE = /^(auction-(?!setup)|app($|-))/;   // the auction room and the app run on data of their own
  DP.dataNote = function () {
    var E = DP.E, L = DP.league, gone = PARTS.filter(function (x) { return !(/^(radar|draft)$/.test(x[0]) && CODE.more && !CODE.more.here) && !DP[x[0]]; }), h = '', done = E.weeks.filter(function (w) { return !w.po && Date.parse(w.end + 'T12:00:00Z') + 2 * 864e5 < E.now(); }).length;
    // and inside data/league.js: a team without a roster, finished weeks without standings or without results
    var bare = E.teams.filter(function (t) { return !(E.rosters[t] || []).length; });
    if (bare.length) gone.push([0, bare.length === E.teams.length ? 'rosters' : 'roster' + (bare.length > 1 ? 's' : '') + ' of ' + bare.map(U.teamName).join(', '), 'those players show as free agents here, and lineups and odds count nobody on the team']);
    if (done && !((DP.live && DP.live.standings) || L.standings || []).length) gone.push([0, 'standings', 'no team has a record here, and the projected records count from zero']);
    if (done && !(L.hist || []).length) gone.push([0, 'results of the finished weeks', 'pages built on them are empty']);
    if (newer) h += newNote;
    else if (U.buildOld()) h += '<div class="callout warn small" role="status" data-note="old">' + ui.icon('alert') + ' <b>These numbers are from ' + esc(U.builtText()) + '.</b> ' + (navigator.onLine === false ? 'You\'re offline' : 'The nightly refresh hasn\'t come through since') + ', so newer games, injuries and roster moves aren\'t in here.</div>';
    if (gone.length) h += '<div class="callout bad small" role="status" data-note="gone">' + ui.icon('alert') + ' <b>Part of the data didn\'t load:</b> ' + gone.map(function (x) { return 'the ' + x[1] + ' (' + x[2] + ')'; }).join('; ') + '. ' + retry + '</div>';
    return h;
  };
  // A page left open (a tab, the site on a phone's home screen): a night's refresh can have come since. Looked up when somebody
  // comes back to it or opens another page, once an hour at most, by the address of the data in the published page (?v=, made by
  // tools/bundle_site.py). sw.js leaves ?look= alone: a newer page without its files is no offline copy
  var newer = false, looked = Date.now(), DATA_V = /data\/start\.js\?v=(\w+)/;
  var newNote = '<div class="callout info small" role="status" data-note="new"><b>There are newer numbers</b> than the ones this page was opened with. <button type="button" class="btn sm" onclick="location.reload()">Show them</button></div>';
  DP.lookEvery = 36e5;
  function lookNewer() {
    var s = U.qs('script[src^="data/start.js?v="]'); if (newer || !s || !window.fetch || navigator.onLine === false || Date.now() - looked < DP.lookEvery) return;
    looked = Date.now();
    fetch(location.pathname + '?look=' + looked, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      var v = DATA_V.exec(t), m = U.qs('#main'), old = U.qs('[data-note=old]', m); if (!v || v[1] === DATA_V.exec(s.getAttribute('src'))[1]) return;
      newer = true; if (!NO_NOTE.test(current) && U.qs('.foot', m)) { if (old) old.remove(); m.insertAdjacentHTML('afterbegin', newNote); }
    }).catch(function () { /* no connection: next time */ });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { lookNewer(); newDay(); } });
  // Left open over midnight or over the lineups' lock, a page went on saying "today" about yesterday and "locks in 4m" for hours: drawn again, once.
  // The ones that say such things, and not while they are being arranged or a lineup is being tried (that one watches the lock itself)
  var DAILY = /^(home|live|team|mypage|weekly|matchup|pickup|calendar|schedule|wjc)$/;
  function dayNow() { return DP.E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + '|' + DP.E.lockWeek(); }
  function newDay() { var m = U.qs('#main'); if (!document.hidden && m && m._day && m._day !== dayNow() && DAILY.test(current) && !/[?&](edit|arrange|view=try)/.test(location.hash)) DP.renderSoon(); }
  setInterval(newDay, 6e4);
  // the data files a page asks for itself (value history, line changes, box scores...): the pages take a missing one as "none
  // yet" and draw the rest, so a grade or a feed without it looked complete. One note per page says which one is missing; the
  // page asks again next time it opens
  var LAZY = { aging: 'aging curves', career: 'career histories', comps: 'lists of similar players', pcomps: 'lists of similar prospects', gcomps: 'lists of similar goalie prospects', depthlog: 'history of line changes', values: 'night-by-night value and odds history',
    mp: 'shot quality numbers (MoneyPuck)', edge: 'NHL EDGE tracking', nhlteams: 'NHL standings', qc: 'source check', streaks: 'point streaks', weeks: 'weekly box scores', gl: 'game logs' };
  var lazyMiss = function (src) {
    // (weeks/dNN.js, the day-by-day odds, isn't there yet on the first night of a week: no note)
    var m = /\/data\/(?:(weeks|gl)\/(?!d\d)\w+|(\w+))\.js(?:$|\?)/.exec(src || ''), nm = m && LAZY[m[1] || m[2]], main = U.qs('#main'); if (!nm || !main || !U.qs('.foot', main)) return;
    var box = U.qs('[data-note=part]', main);
    if (!box) { main.insertAdjacentHTML('afterbegin', '<div class="callout warn small" role="status" data-note="part">' + ui.icon('alert') + ' <b>Part of this page\'s data didn\'t load:</b> <span></span>. What is below leaves it out, so lists, totals and grades can be incomplete. ' + retry + '</div>'); box = U.qs('[data-note=part]', main); box._n = []; }
    if (box._n.indexOf(nm) < 0) { box._n.push(nm); U.qs('span', box).textContent = 'the ' + box._n.join(', the '); }
  };
  window.addEventListener('error', function (e) { var t = e.target; lazyMiss(t && t.tagName === 'SCRIPT' ? t.src : e.filename); }, true);
  // data/league.js missing, cut off or unreadable: say so instead of "Loading" for ever
  function noData(e) {
    if (e) console.error(e);
    U.qs('#main').innerHTML = '<div class="callout bad" role="alert"><p><b>The league\'s data didn\'t load, so there is nothing to show yet.</b></p><p>One file is missing or came through only in part. That is usually the connection, or the site being refreshed at this very minute.</p><p>' + retry + '</p></div>';
  }
  // The offline copy (sw.js). The worker only sees what is asked for once it runs, so on a first visit the files of this page
  // are handed to it after the page is done, out of the browser's own cache: one visit is enough to open the site on a plane.
  // The parts not opened yet (Rules & Methods, the auction room's pages) are fetched then too, unless the device saves data
  DP.offlineOn = function (wait) {
    if (!('serviceWorker' in navigator) || !window.caches) return Promise.resolve();
    var first = !navigator.serviceWorker.controller, part = function (k) { return CODE[k] ? [new URL(CODE[k].src, location.href).href] : []; };
    return navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function () { return new Promise(function (go) { setTimeout(go, wait || 0); }); })
      .then(function () { return caches.open('dp-v1'); }).then(function (c) {   // (the name in sw.js)
        var L = first ? [location.href.split('#')[0]].concat(performance.getEntriesByType('resource').map(function (e) { return e.name.replace(/&try=\d+$/, ''); })) : [];
        if (!(navigator.connection || {}).saveData) L = L.concat(part('rest'), part('more'), part('about'), part('show'), part('badges'), part('auction'), DP.draftQuiet() ? [] : part('draftroom'));
        return Promise.all(L.filter(function (u, i) { return u.indexOf(location.origin + '/') === 0 && !/\/api\//.test(u) && L.indexOf(u) === i; }).map(function (u) {
          return c.match(u).then(function (r) { return r || fetch(u, { cache: 'force-cache' }).then(function (x) { return x.ok ? c.put(u, x) : 0; }); }).catch(function () { /* next time */ });
        }));
      }).catch(function () { /* no offline copy here */ });
  };
  function boot() {
    if (DP.oldShell) return;   // util.js is fetching the page this code belongs to
    if (!DP.league || !DP.meta || !(DP.players || []).length) return noData();
    try { DP.E.init(); } catch (e) { return noData(e); }
    // the look (theme, text size, accent) was set in index.html before the first paint; an older index.html from the offline
    // copy doesn't do that yet
    if (!window.dpLook) window.dpLook = function () { document.documentElement.dataset.theme = U.store.get('theme', null) === 'light' ? 'light' : 'dark'; };
    if (DP.applyLook) DP.applyLook(); else window.dpLook();
    if (DP.applyOverrides) DP.applyOverrides();
    // the season simulation the nightly job already ran on this exact data (tools/presim.js): use it instead of running
    // 1,500 seasons on this device, while it still matches (same build, lineup week, week in progress and Eastern date;
    // `alt` holds the next two days, with their own result only where it differs)
    try {
      var SP = DP.simPre, Eb = DP.E, hit = DP.simPreFor(SP);
      if (hit) Eb._bsim = { v: Eb.version, n: SP.n, res: hit, pre: true };
    } catch (e) { /* simulate on the device as before */ }
    teamBtn();
    if (DP.jumpInit) DP.jumpInit();
    U.qs('#teambtn').addEventListener('click', DP.openPicker);
    U.qs('#themebtn').addEventListener('click', DP.colors);
    U.qs('#menubtn').addEventListener('click', function () { menu(null, this); });
    DP.menuWire(U.qs('#nav'));
    U.qs('#nav').addEventListener('click', function (e) {
      var fb = e.target.closest('[data-fav]');
      if (fb) {
        e.preventDefault(); e.stopPropagation();
        var r = fb.dataset.fav; DP.flipFav(r);
        var again2 = U.qs('#nav [data-fav="' + r.replace(/"/g, '') + '"]'); if (again2) again2.focus();
        return;
      }
      var g = e.target.closest('[data-hub]'); if (!g) return;
      e.stopPropagation(); // the menu is redrawn under the tap: don't let the tap-outside check close it on phones
      var k = g.dataset.hub; opened[k] = g.getAttribute('aria-expanded') !== 'true'; U.store.set('navOpen', opened);
      U.qs('#nav').innerHTML = navHtml(DP._navCur);
      var again = U.qs('#nav [data-hub="' + k.replace(/"/g, '') + '"]'); if (again) again.focus();
    });
    U.qs('#picker-teams').addEventListener('click', function (e) { var b = e.target.closest('[data-team]'); if (b) DP.setTeam(b.dataset.team); });
    U.qs('#picker-skip').addEventListener('click', DP.closePicker);
    // skip link: straight to the page content (the menu has well over a hundred stops)
    var skl = U.qs('#skiplink'); if (skl) skl.addEventListener('click', function (e) { e.preventDefault(); var m = U.qs('#main'); m.focus(); m.scrollIntoView(); }); // main's skip link (staging has its own skip button)
    U.qs('#modal-close').addEventListener('click', ui.closeModal);
    U.qs('#modal-bg').addEventListener('click', function (e) { if (e.target.id === 'modal-bg') ui.closeModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { ui.closeModal(); DP.closePicker(); menu(false); }
      // Tab stays inside an open dialog: past its last control it goes back to the first (the browser used to send it
      // out to the address bar and the page behind), and Shift+Tab from the first goes to the last
      var mbg = U.qs('#modal-bg'); if (!mbg.classList.contains('open')) mbg = U.qs('#picker-bg');   // the player card, else the team picker
      if (e.key === 'Tab' && mbg.classList.contains('open')) {
        var fo = U.qsa('a[href], button, input, select, textarea, summary, [tabindex]', mbg).filter(function (x) { return x.tabIndex >= 0 && !x.disabled && x.getClientRects().length && !x.closest('[inert]') && !x.closest('details:not([open]) > :not(summary)'); });   // a closed <details>'s controls have boxes but can't be tabbed to
        if (fo.length) {
          var first = fo[0], last = fo[fo.length - 1], ae = document.activeElement;
          if (!mbg.contains(ae) || ae === mbg) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
          else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
          else if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
        }
      }
      // a list that acts on what you pick (add a player, change the team): in Chrome and Edge an arrow or a letter picks at once
      // while the list is closed, so the first press took whoever came next. It opens the list instead, as on a Mac
      var sl = e.target; if (sl && sl.tagName === 'SELECT' && !sl.multiple && !(sl.size > 1) && sl.showPicker && OPEN && !sl.matches(':open') && !e.ctrlKey && !e.metaKey && !e.altKey && /^(Arrow(Up|Down)|[a-z0-9])$/i.test(e.key)) { try { sl.showPicker(); e.preventDefault(); } catch (x) { /* not allowed here: the key does what it always did */ } }
      // tab rows (role=tablist): the arrow keys, Home and End move between the tabs; Enter or Space opens one
      var tb = e.target && e.target.closest && e.target.closest('[role=tab]');
      if (tb && /^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) {
        var row = U.qsa('[role=tab]', tb.closest('[role=tablist]') || tb.parentNode), at = row.indexOf(tb);
        var to = e.key === 'Home' ? 0 : e.key === 'End' ? row.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + row.length) % row.length;
        if (row[to]) { e.preventDefault(); row[to].focus(); }
      }
    });
    // player links open the quick view (quick.js; ctrl/cmd-click opens the full page in a new tab)
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-pid]');
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); if (DP.FX && DP.FX.card && /^app(-|$)/.test(DP._navCur || '')) DP.FX.card(a.dataset.pid); else if (DP.AU && DP.AU.card && /^auction-/.test(DP._navCur || '')) DP.AU.card(a.dataset.pid); else (DP.quickOpen || DP.openPlayer)(a.dataset.pid, e); return; }
      var act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'pick-team') DP.openPicker();
      var mine = e.target.closest('[data-myteam]');
      if (mine) { DP.setTeam(mine.dataset.myteam); var mh = U.qs('#main h1'); if (mh) { mh.tabIndex = -1; mh.focus({ preventScroll: true }); } U.toast('Your team: ' + U.teamName(mine.dataset.myteam)); }
      if (act && act.dataset.act === 'menu') { menu(null, act); return; }
      // "Show all" under a short list: rows marked .xrow stay hidden until asked for
      var xr = e.target.closest('[data-xrows]');
      if (xr) {   // (the button goes, so the first row that came is where the keyboard and a screen reader go on)
        var box = xbox(xr), nx = U.qsa('.xrow, .xrowm', box).filter(function (x) { return !x.getClientRects().length; })[0];
        box.classList.add('xall'); xr.parentNode.removeChild(xr); nx = nx && U.qs('a, button, select, input', nx); if (nx) nx.focus({ preventScroll: true });
        setTimeout(clampCheck, 60); return;
      }
      var tm = e.target.closest('.tcl-more');
      if (tm) { var open = tm.previousElementSibling.classList.toggle('open'); tm.textContent = open ? 'less' : 'more'; tm.setAttribute('aria-expanded', String(open)); return; }
      // a tap outside the open menu closes it (phones)
      var nv = U.qs('#nav');
      if (nv.classList.contains('open') && !e.target.closest('#nav, #menubtn, .toast, #undo')) menu(false);   // (Undo has left the message by now)
    });
    navInit();
    window.addEventListener('hashchange', onHash);
    var first = DP.starItem(DP.startStar()).h;
    if ((!location.hash || location.hash === '#' || location.hash === '#/') && first !== 'home') { try { history.replaceState(history.state, '', '#/' + first); } catch (e) { location.hash = '#/' + first; } }
    if (DP.noteOld) DP.noteOld();     // before noteVisit: has this device been here before the new menu?
    if (DP.noteVisit) DP.noteVisit(); // before the first render: "since your last visit" needs the previous visit's time
    var was = null; try { was = JSON.parse(sessionStorage.getItem('dp_here')); sessionStorage.removeItem('dp_here'); } catch (e) { /* storage off */ }
    var how = performance.getEntriesByType ? (performance.getEntriesByType('navigation')[0] || {}).type : '';
    if (was && was.h === location.hash && (document.wasDiscarded || /^(reload|back_forward)$/.test(how)) && Date.now() - was.at < 12 * 36e5) (was.t || []).forEach(function (x) { ui._tstate[x[0]] = x[1]; }); else was = null;
    ui.restore = !!was; try { render(); } finally { ui.restore = false; }
    if (was && was.y > 0) goTo(was.y);
    if (!DP.state.team && U.parseHash().route === 'home') DP.openPicker();
    if (DP.live) DP.live.start();
    var rest = function () { setTimeout(function () { DP.loadPart('rest', function () { DP.loadPart('more'); }); }, 100); };   // the rest of the code and the data, once this page is there
    if (document.readyState === 'complete') rest(); else window.addEventListener('load', rest);
    // a device that has been in the auction room gets its code once this page is done, before the first tap there
    if (U.store.get('aur_in', null) || U.store.get('aur_conn', null)) setTimeout(function () { DP.loadPart('auction'); }, 4000);
    if (U.store.get('dr_conn', null)) setTimeout(function () { DP.loadPart('draftroom'); }, 4000);   // (signed in to a draft: its room the same way)
    // offline copy (sw.js): only on the real site, never on file:// or a local server
    if (!DP.STAGING && location.protocol === 'https:') DP.offlineOn(8000);
    // the preview copy says what it is, with a way back to the live site
    if (DP.STAGING) document.body.insertAdjacentHTML('afterbegin', '<div class="staging-bar" role="note">Preview: the next version of Dynasty Puck HQ, for review. Your settings here are separate. <a href="../">Live site →</a></div>');
    // (not on the auction room's pages: they say themselves when the auction server can't be reached)
    var offMsg = function () { if (/^#\/(auction-|draft-room)/.test(location.hash)) return; U.toast('Offline: showing the copy saved on this device (data from ' + U.builtText() + ')', 6000); };
    if (navigator.onLine === false) offMsg();
    window.addEventListener('offline', offMsg);
    window.addEventListener('online', function () { U.toast('Back online', 2000); ['rest', 'more'].forEach(function (k) { if (CODE[k] && CODE[k].lost) DP.loadPart(k); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
