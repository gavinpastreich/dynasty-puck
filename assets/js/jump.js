/* Dynasty Puck HQ - Jump anywhere: the search box in the header over pages (with the other names people use for them),
   teams, actions ("dark mode", "switch team", "compare makar and hughes") and players. Opened with "/", Ctrl or Cmd + K,
   or the box itself. Accents, dots and apostrophes don't matter, a typo or two is forgiven when nothing matches as
   typed, and what was opened last comes first. Grew out of the search in app.js (page names from DP.NAV, their extra
   words from DP.PAGE_WORDS). A question ("cap space gators", "who has makar") is answered on the spot (answers.js). Kept on
   this device: dp_jump, the last things opened. Test: tools/test/quick_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  // ------------------------------------------------------------ text: accents, letters without a plain form, punctuation
  var ODD = { 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'ı': 'i' };
  var norm = DP.jumpNorm = function (s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’`.]/g, '').replace(/[øłđðþæœßı]/g, function (c) { return ODD[c]; }).replace(/[^a-z0-9%+]+/g, ' ').trim();
  };
  // typed words against one word: how many slips (a wrong, missing, extra or swapped letter) from w to the start of x
  function slips(w, x, max) {
    if (Math.abs(w.length - x.length) > max && x.length < w.length) return 9;
    x = x.slice(0, w.length + max);
    var a = null, b = [], c, i, j; for (j = 0; j <= x.length; j++) b[j] = j;
    for (i = 1; i <= w.length; i++) {
      c = [i]; var low = i;
      for (j = 1; j <= x.length; j++) {
        c[j] = Math.min(b[j] + 1, c[j - 1] + 1, b[j - 1] + (w[i - 1] === x[j - 1] ? 0 : 1));
        if (a && i > 1 && j > 1 && w[i - 1] === x[j - 2] && w[i - 2] === x[j - 1]) c[j] = Math.min(c[j], a[j - 2] + 1);
        if (c[j] < low) low = c[j];
      }
      if (low > max) return 9;
      a = b; b = c;
    }
    return Math.min.apply(null, b);
  }
  // one typed word against an item's name words and its other words. Lower is better, null = no match
  function word(w, name, more, fuzzy) {
    var best = null, i, d, put = function (s) { if (best === null || s < best) best = s; }, max = w.length < 4 ? 0 : w.length < 7 ? 1 : 2;
    for (i = 0; i < name.length; i++) {
      if (name[i] === w) return 0;
      if (name[i].indexOf(w) === 0) put(1); else if (w.length > 2 && name[i].indexOf(w) > 0) put(5);
      else if (fuzzy && max && (d = slips(w, name[i], max)) <= max) put(6 + d);
    }
    if (best === null || best > 3) for (i = 0; i < more.length; i++) {
      if (more[i] === w) put(3); else if (more[i].indexOf(w) === 0) put(4);
      else if (fuzzy && w.length > 4 && (d = slips(w, more[i], 1)) <= 1) put(8 + d);
    }
    return best;
  }
  // words that only join a sentence ("go to the trade machine") are left out when others remain
  var SMALL = { a: 1, the: 1, my: 1, me: 1, to: 1, go: 1, open: 1, show: 1, page: 1, of: 1, for: 1, is: 1, please: 1 };
  // questions typed as a sentence, and the words the page for it answers to ("help" had "Which one player would help most?" first, "start sit" the settings)
  var SAID = { help: 'start here', 'how do i': 'start here', 'how does this work': 'start here', 'start sit': 'try a lineup', 'sit start': 'try a lineup', 'who should i start': 'try a lineup', 'who to start': 'try a lineup', 'who do i start': 'try a lineup', 'who should i sit': 'try a lineup', 'who should i pick up': 'free agents', 'who should i add': 'free agents', 'who to pick up': 'free agents', 'who should i drop': 'make room', 'who to drop': 'make room' };
  if (!DP.auctionQuiet()) ['how do i bid', 'how to bid', 'how do you bid', 'how does bidding work', 'how do i nominate', 'how to nominate'].forEach(function (x) { SAID[x] = 'show me around the auction room'; });
  function ask(q) { var f = norm(q); f = SAID.hasOwnProperty(f) ? SAID[f] : f; var all = f.split(' ').filter(Boolean), w = all.filter(function (x) { return !SMALL[x]; }); w = w.length ? w : all; w.full = f; return w; }
  function rate(ws, it, fuzzy) {
    var t = 0, hit = false, i, s;
    for (i = 0; i < ws.length; i++) { s = word(ws[i], it.nw, it.mw, fuzzy); if (s === null) return null; if (s < 3 || s > 4 && s < 9) hit = true;   // (5 to 8 = a name, inside it or with a slip or two; its other words are 3, 4 and 9)
      t += s; }
    if (it.needName && !hit) return null;   // a player is found by name; club and position only narrow it down
    t = t / ws.length + 0.02 * Math.min(9, Math.max(0, it.nw.length - ws.length)); var q = ws.join(' ');   // of equal matches, the shorter name
    if (ws.full && (it.nt === ws.full || (it.was || []).some(function (o) { return o[0] === ws.full; }))) return -3;   // the whole name, or the name it had before
    if (ws.full && t > 0.5 && (it.was || []).some(function (o) { return o[0].split(' ')[0] === ws.full; })) t = 0.5;   // "elo" for what was "Elo & Luck": before the players whose name starts that way
    return it.nt === q ? -2 : it.nt.indexOf(q) === 0 ? t - 1 : t;
  }
  var item = function (x, name, more) { x.nt = norm(name); x.nw = x.nt.split(' '); x.mw = norm(more || '').split(' ').filter(Boolean); return x; };

  // ------------------------------------------------------------ what can be found
  // names people use for a page that are in neither its title nor PAGE_WORDS
  var MORE = {
    home: 'home main front what needs me today to do list todo tasks', mypage: 'favorites widgets', settings: 'preferences options customize the site setup tab bar bottom tabs favorites start page player names text size font bigger letters rows compact roomy motion time zone undo reset backup', team: 'lineup check ir slots bench squad my players what needs me today',
    live: 'scores winning goalies tonight odds starting goalies starter who plays today games box scores', players: 'player list database stats table everyone', fa: 'free agent waiver wire unowned available players', pickup: 'streamer goalie pickup add',
    compare: 'compare players two players vs', leaders: 'top scorers most goals leaders', injuries: 'injured hurt out injury report injured reserve depth chart', trade: 'trade calculator', finder: 'who should i trade who wants him who could want trade ideas trade block trading block', values: 'calculator worth tiers pick picks round',
    history: 'past trades trade log what became of it traded on next where did they go trade chain tree who won the trade biggest trade ever by season', matchup: 'opponent this week simulator', season: 'playoff chances title odds monte carlo', signing: 'free agent signing simulator extension', cap: 'cap space salary cap payrolls contract buyout penalty release cut calculator', offseason: 'qualifying offer who to keep contract calls', picks: 'pick value worth first second third 1st 2nd 3rd round rounder order who owns future', commish: 'illegal lineup lineups message managers export download csv file files upload', weekly: 'group chat message copy paste league news box scores', scout: 'scout your opponent',
    auction: 'free agency summer money', radar: 'prospect rankings watchlist watch list watched starred players stars', prospects: 'minor leaguers farm graduating graduate', draft: 'entry draft draft class prospects rankings', alerts: 'notification phone monday email reminder calendar',
    rules: 'faq help league rules scoring cap rules war dynasty value meaning explain glossary definitions', data: 'changelog whats new news latest', awards: 'season review so far year in review my year recap wrapped story pictures champion mvp awards trophies', trophies: 'trophies', windows: 'contending rebuilding window', standings: 'table points place',
    race: 'who to cheer for root for clinch clinched eliminated bubble cut line magic number scoreboard watching', styleguide: 'design colors icons', playoffs: 'bracket seeds', schedule: 'who plays most games off night back to back', moves: 'who dropped who added', 'schedule?tab=goalie': 'goalie planner goalie starts back to back', 'schedule?tab=opp': 'weak strong soft tough opponents who gives up most', lines: 'pp units power play units goalie starts', form: 'who is hot last two weeks hottest coldest who to bench sit slumping', luck: 'buy sell', wjc: 'junior tournament', records: 'history best ever', tour: 'faq tutorial whats different new look home screen install app icon', yours: 'another look for this card'
  };
  function pages() {
    var out = [], W = DP.PAGE_WORDS || {}, was = {}, PW = DP.PAGE_WAS || {}, S = DP.SPOTS || {}, name = {}, old = {}, had = {}, words = function (r) { return ' ' + (W[r] || '') + ' ' + (MORE[r] || ''); };
    // the old name and words of a page that was put away find the page that took its place, or its button (then under the button's name)
    Object.keys(DP.OLD_NAMES || {}).forEach(function (r) { if (!DP.pages[r]) { var h = U.parseHash(DP.linkNow(r)), k = h.route; if (DP.viewName(k, h.q) !== DP.pageInfo(k)[2]) k = DP.viewName(k, h.q); was[k] = (was[k] || '') + ' ' + DP.OLD_NAMES[r] + words(r); (had[k] = had[k] || []).push([norm(DP.OLD_NAMES[r]), DP.OLD_NAMES[r]]); } });
    (DP.WENT || []).forEach(function (x) { old[x[0]] = x[1]; });   // and the name a part had as a page of its own ("Awards & Wrapped")
    (DP.NAV || []).forEach(function (g) { g[1].forEach(function (it) { name[it[0]] = it[2]; out.push(item({ kind: 'page', key: 'page:' + it[0], route: it[0], icon: ui.icon(it[0]) || it[1], label: it[2], sub: g[0], was: (had[it[0]] || []).concat(PW[it[0]] ? [[norm(PW[it[0]]), PW[it[0]]]] : []) }, it[2], g[0] + ' ' + (PW[it[0]] || '') + words(it[0]) + (was[it[0]] || ''))); }); });
    // the buttons of a page that are a view of one of its pages ("Schedule: goalies")
    (DP.JOINED || []).forEach(function (J) { J.b.forEach(function (b) {
      if (b[0].indexOf('?') < 0) return; var h = U.parseHash('#/' + b[0]), n = DP.viewName(h.route, h.q); if (n === name[h.route]) return;
      out.push(item({ kind: 'page', key: 'page:' + b[0], route: h.route, icon: ui.icon(h.route), label: n, sub: 'in ' + J.name, was: had[n], run: function () { DP.go(h.route, null, h.q); } }, n, words(b[0]) + (was[n] || '')));
    }); });
    out.push(item({ kind: 'page', key: 'page:sheets', route: 'data', icon: ui.icon('data'), label: 'Your own Google Sheet', sub: 'in ' + DP.viewName('data'), run: function () { DP.go('data', null, { at: 'sheets' }); } }, 'Your own Google Sheet', 'google sheets spreadsheet excel csv formulas importdata import export download data my numbers cap sheet contracts sheet standings sheet rosters sheet'));
    if (DP.leagueYear) out.push(item({ kind: 'page', key: 'page:year', route: 'tour', icon: ui.icon('calendar'), label: 'The league\'s year', sub: 'on Start Here', run: function () { DP.go('tour', null, { at: 'league-year' }); } }, 'The league\'s year', 'league calendar key dates important dates when is the draft auction date playoffs start season end contract calls due date rookie draft day'));
    if (DP.newTeamCard) out.push(item({ kind: 'page', key: 'page:newteam', route: 'team', icon: ui.icon('team'), label: 'New to this team?', sub: 'on the Team Hub', run: function () { DP.go('team', null, { at: 'tj-new' }); } }, 'New to this team', 'new owner manager take over takeover took over inherited first steps overview'));
    // cards that answer a question of their own: [there?, the page, its address there, name, where, other words for it]
    DP.NAMED_CARDS = [[DP.makeRoom, 'cap', { view: 'room' }, 'Make room', 'on Contracts & Cap', 'cap room free up cap space over the cap clear salary who to drop trade away get under the cap'],
      [DP.callUp, 'prospects', { at: 'callup' }, 'Call him up or keep him down?', 'under Prospects', 'call up callup send down promote prospect minors mnr graduate graduation start my prospect games left limit'],
      [DP.yourPicks, 'draft', { at: 'dc-mine' }, 'Your picks', 'in the Draft Center', 'my picks own picks my draft picks when do i pick draft position slot spot number who will be there next draft']].filter(function (c) { return c[0]; });
    DP.NAMED_CARDS.forEach(function (c) {
      out.push(item({ kind: 'page', key: 'page:' + c[1] + ':' + (c[2].at || c[2].view), route: c[1], icon: ui.icon(c[1]), label: c[3], sub: c[4], run: function () { DP.go(c[1], null, c[2]); } }, c[3], c[5]));
    });
    // parts of a page that used to be a page of their own: found by name, and opened at their place (DP.MOVED)
    Object.keys(S).forEach(function (r) { if (!DP.pages[r]) out.push(item({ kind: 'page', key: 'page:' + r, route: r, icon: ui.icon(r), label: S[r], sub: 'in ' + (name[DP.routeNow(r)] || ''), was: old[r] ? [[norm(old[r])]] : null }, S[r], (old[r] || '') + words(r))); });
    return out;
  }
  // the league's rules by subject: [the card on Rules & Methods, its name, other words for it, its heading when that is longer]
  DP.RULES = [['week', 'A week', 'scoring categories lineup lock goalie minimum tie standings points how do we score'], ['roster', 'Roster', 'slots roster size limit bench ir injured reserve minors starters how many players spots 23'],
    ['contracts', 'Contracts', 'contract types bid rfa1 elc1 mnr fa dead cap drop penalty buyout release cut'], ['cap', 'Salary cap', 'cap number space trade cap minimum salary next season'],
    ['auction', 'Auction contracts', 'auction years term bands bid winning how many years long ufa length', 'The auction: how long is the contract?'], ['htd', 'Hometown discount', 'htd 10 percent less home town deadline'],
    ['elc', 'After an ELC', 'entry level contract expired up resign re-sign extension options price', 'After an entry-level contract'], ['rfa', 'After an RFA deal', 'restricted free agent premium 27 re-sign resign offer sheet times', 'After an RFA contract'],
    ['mnr', 'Prospects', 'graduation graduate mnr 84 42 games minor league rookie call up send down'], ['draft', 'League draft', 'rookie draft order rounds picks lottery'], ['playoffs', 'Season and playoffs', 'seeds division winners bracket rounds weeks tiebreak final'],
    ['open', 'Not settled', 'assumptions undecided open questions unclear tied', 'Not settled: what the site assumes']];
  function rules() { return DP.RULES.map(function (r) { return item({ kind: 'rule', key: 'rule:' + r[0], icon: ui.icon('rules'), label: r[1], sub: 'the rule', run: function () { DP.go('rules', null, { view: 'rules', at: 'rl-' + r[0] }); } }, r[1], r[2] + ' rule rules'); })
    .concat(DP.ruleChanges && DP.ruleChanges().length ? [item({ kind: 'rule', key: 'rule:changes', icon: ui.icon('rules'), label: 'What changed in the rules', sub: 'and when', run: function () { DP.go('rules', null, { view: 'rules', at: 'rl-changes' }); } }, 'What changed in the rules', 'rule changes changed history new rule when date since')] : []); }
  function teams() { return DP.meta.gms.map(function (g) { return item({ kind: 'team', key: 'team:' + g.code, code: g.code, label: g.name, sub: g.code }, g.name + ' ' + g.code + ' ' + (U.teamAbbr ? U.teamAbbr(g.code) : ''), 'team hub roster'); }); }
  var plist = null;
  function players() {
    var E = DP.E; if (plist && plist.v === E.version) return plist.a;
    var a = E.P.map(function (p) { return item({ kind: 'player', key: 'player:' + p.id, p: p, needName: true }, p.n, (p.t || '') + ' ' + (p.nt || '') + ' ' + ({ F: 'forward', D: 'defense defenseman', G: 'goalie' }[p.slot] || '') + (p.gm ? ' ' + U.teamName(p.gm) + ' ' + p.gm : ' free agent')); });
    // rostered players first, then the better season (the order of a list with equal matches)
    a.sort(function (x, y) { return (y.p.gm ? 1 : 0) - (x.p.gm ? 1 : 0) || y.p.WAR - x.p.WAR; });
    plist = { v: E.version, a: a }; return a;
  }
  var light = function () { return document.documentElement.dataset.theme === 'light'; };
  function actions() {
    var r = DP._navCur, pi = DP.pageInfo && DP.pageInfo(r), fav = pi && DP.favs().indexOf(r) >= 0, mode = DP.quickMode ? DP.quickMode() : null, url = (DP.league.fantrax || {}).url, A = [];
    var add = function (id, ic, label, more, run, sub) { A.push(item({ kind: 'act', key: 'act:' + id, icon: ui.icon(ic), label: label, run: run, sub: sub || '' }, label, more)); };
    add('team', 'jersey', DP.state.team ? 'Switch team' : 'Pick your team', 'switch change my team pick choose select other', function () { DP.openPicker(); }, DP.state.team ? 'now ' + U.teamName(DP.state.team) : '');
    add('theme', light() ? 'moon' : 'sun', light() ? 'Dark mode' : 'Light mode', 'dark light mode theme night day colors black white', function () { DP.flipTheme(); });
    add('colors', 'palette', 'Change the colors', 'color scheme colour theme palette skin look design background accent club team color blind colorblind contrast dark light', function () { DP.colors(); });
    if (DP.cmp && DP.cmp.length) add('cmpclear', 'compare', 'Clear the compare list', 'empty reset compare', function () { DP.clearCmp(); }, DP.cmp.length + ' in it');
    if (pi) add('fav', 'star', (fav ? 'Remove this page from favorites' : 'Add this page to favorites'), 'pin star bookmark favorite unpin', function () { DP.flipFav(r); }, pi[2]);
    if (pi && DP.viewNow && !DP.viewNow().plain && r !== 'home' && !/^(app|auction)(-|$)/.test(r)) add('favview', 'star', 'Star this view', 'pin star bookmark favorite save filters tab name keep', function () { DP.starPanel(); }, DP.starIdea());
    add('link', 'link', 'Copy a link to this page', 'share url address send', function () { U.copy(location.href, 'Link copied'); });
    if (DP.wordsHere) add('words', 'book', 'What the short names on this page mean', 'words glossary abbreviations explain help definitions legend', function () { DP.wordsHere(); });
    if (window.matchMedia && matchMedia('(hover: hover)').matches) add('keys', 'sliders', 'Keyboard shortcuts', 'keys keyboard hotkeys shortcut help', function () { keysPanel(); }, '?');
    if (DP.printPage && window.print) add('print', 'print', 'Print this page', 'paper pdf printer save printout', function () { DP.printPage(); });
    if (DP.live && DP.live.start) add('sync', 'refresh', 'Sync rosters with Fantrax now', 'refresh update reload live', function () { DP.live.start(true); });
    if (mode) add('quick', 'users', mode === 'panel' ? 'Turn the player quick view off' : 'Turn the player quick view on', 'panel popup player names tap card setting', function () { U.store.set('quick', mode === 'panel' ? 'card' : 'panel'); U.toast(mode === 'panel' ? 'Names open the full card again' : 'Names open the quick view'); });
    add('move', 'phone', 'Move my setup to another device', 'transfer new phone copy settings code link qr export import backup restore sync', function () { DP.go('settings', null, { at: 'set-move' }); });
    if (DP.watch) add('watch', 'star', 'My watchlist', 'watch list watched starred stars players prospects following', function () { DP.go('radar', null, { tab: 'watch' }); }, 'players you starred');
    if (DP.state.team && DP.E.lockWeek() !== null) add('trylu', 'swap', 'Try a lineup', 'swap swaps what if start sit bench my lineup next week change try out', function () { DP.go('matchup', null, { view: 'try' }); }, 'your win chance with other players');
    if (DP.state.team) add('cats', 'target', 'Say which categories I\'m giving up', 'punt punting give up ignore weigh my categories', function () { DP.go('cats', null, { view: 'mine', at: 'my-cats' }); });
    add('menu', 'sliders', 'Change the menu', 'customize this sidebar side bar menu hide remove add pages sections order arrange edit unhide hidden', function () { setTimeout(function () { DP.menuEdit(true); }); }, 'hide, add and move pages');
    add('went', 'tour', 'Where did it go?', 'old menu old page pages missing moved new name place find a page whats different changed new version look', function () { DP.go('tour', null, { at: 'went-list' }); }, 'pages with a new place');
    if (url) add('fantrax', 'screen', 'Open the league on Fantrax', 'fantrax website set lineup', function () { window.open(url, '_blank', 'noopener'); });
    if (DP.report && !/^auction-/.test(r || '')) add('report', 'alert', 'Report a problem with this page', 'bug broken something wrong here number error mistake screenshot feedback tell commissioner', function () { DP.report(); });
    add('showme', 'pointer', 'Show me around', 'tour of the site tutorial help learn', function () { DP.showAround(); }, 'a tour of the site');
    if (!DP.auctionQuiet()) add('aurshow', 'gavel', 'Show me around the auction room', 'how does the auction work bid bidding tutorial tour learn practice explain help max outbid nominate put a player up', function () { DP.go('auction-room', null, { show: 1 }); }, 'a tour on a practice auction');
    if (!DP.auctionQuiet()) add('aurshowcm', 'guard', 'Show the commissioner around', 'auction room tour run the auction pause resume undo wrong bid sale clock settings', function () { DP.go('auction-admin', null, { show: 1 }); }, 'the auction\'s tools, on a practice auction');
    add('guide', 'book', 'Open the league guide (PDF)', 'manual handbook help print', function () { window.open('assets/Dynasty-Puck-HQ-Guide.pdf', '_blank', 'noopener'); });
    return A;
  }
  var top = function (ws, L, n, fuzzy) { return L.map(function (x) { return [rate(ws, x, fuzzy), x]; }).filter(function (r) { return r[0] !== null; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, n); };
  // for the answers (answers.js): the one team meant by these words, and the players (a last name can be several), by name only
  DP.jumpTeam = function (text) { var r = top(ask(text), teams(), 1)[0]; return r && r[0] < 2 ? r[1].code : null; };
  DP.jumpPeople = function (text) {
    var r = top(ask(text), players(), 8), P = r.filter(function (x) { return x[0] < 2 && x[0] <= r[0][0] + 0.05; }).map(function (x) { return x[1].p; }), K = P.filter(function (p) { return p.gm || p.DV >= 0.05; });
    return (K.length ? K : P).slice(0, 3);   // (of several by that name, not the ones nobody has or would want)
  };
  var person = function (text, strict) { var w = ask(text); if (!w.length) return []; var r = top(w, players(), 3); if (!r.length && !strict) r = top(w, players(), 3, true); return r.map(function (x) { return x[1].p; }); };
  // As it is said in the group chat: "makar for hughes", "makar and a 2027 1st for hughes", "makar vs hutson", "gators vs bullies",
  // "trade with bullies". Every piece needs somebody who has it, and a deal two teams: else nothing is offered
  var ROUND = /\b(?:(\d)(?:st|nd|rd|th)|(first|second|third|fourth|fifth|sixth|seventh)|r(?:ou)?n?d? ?(\d))(?: ?(?:rounder|round))?\b/, NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
  function piece(text) {   // one piece of a deal: {cap}, {round, year, orig}, {P: the players it can mean} or null
    var c = /^\s*\$?\s*(\d{1,2}(?:\.\d+)?)\s*(?:m|mil|million)?\b(?:\s*(?:of\s+|in\s+)?(?:cap(?:\s+(?:space|room))?|space))?\s*$/i.exec(text), n = norm(text), r = ROUND.exec(n), y, left, orig = null;
    if (c && /[$a-z]/i.test(text)) return +c[1] > 0 ? { cap: Math.round(+c[1] * 100) / 100 } : null;
    if (r) {
      y = /\b20\d\d\b/.exec(n); left = n.replace(r[0], ' ').replace(/\b20\d\d\b/, ' ').replace(/\b(a|the|my|our|his|her|their|your|own|pick|picks|draft|in|from|next|year|years)\b/g, ' ').trim();
      if (left && !(orig = DP.jumpTeam(left))) return null;
      return { round: +(r[1] || r[3]) || NTH.indexOf(r[2]), year: y ? +y[0] : null, orig: orig };
    }
    var P = DP.jumpPeople(text).filter(function (p) { return p.gm; }); return P.length ? { P: P } : null;   // (no guessing at a slip: "trade for makar" isn't Braden for Makar)
  }
  // what these pieces are if team t is the one that gives them: [assets, how far down the lists of names it had to go] or null
  function held(L, t) {
    var E = DP.E, out = [], far = 0;
    for (var i = 0; i < L.length; i++) {
      var x = L[i], a = null;
      if (x.cap) a = { kind: 'cap', amt: x.cap, from: t };
      else if (x.P) { for (var j = 0; j < x.P.length && !a; j++) if (x.P[j].gm === t) { a = { kind: 'player', p: x.P[j] }; far += j; } }
      else { var pk = E.picksOf(t).filter(function (p) { return p.round === x.round && (!x.year || p.year === x.year) && (!x.orig || p.orig === x.orig); }).sort(function (p, q) { return p.year - q.year || (p.orig === t ? -1 : 0) - (q.orig === t ? -1 : 0); })[0]; if (pk) a = { kind: 'pick', pk: pk }; }
      if (!a || out.some(function (o) { return o.kind === a.kind && (a.p ? o.p === a.p : a.pk ? o.pk === a.pk : 1); })) return null;
      out.push(a);
    }
    return [out, far];
  }
  function chat(q) {
    var E = DP.E, me = DP.state.team, out = [], text = q.replace(/[?!.\s]+$/, ''), m, put = function (ic, label, sub, page, o) { out.push({ kind: 'act', key: null, icon: ui.icon(ic), label: label, sub: sub, run: function () { DP.go(page, null, o); }, s: -1.5 + out.length * 0.01 }); };
    if ((m = /^\s*(?:make\s+a\s+)?(?:trade|deal)\s+with\s+(\S.*)$/i.exec(text))) { var w = DP.jumpTeam(m[1]); if (w && me && w !== me) put('trade', 'Trade with ' + U.teamName(w), 'Trade Machine', 'trade', { t: me + ',' + w }); return out; }
    if ((m = /^\s*(?:who(?:'?s|\s+is)\s+better,?\s+|compare\s+)?(\S.*?)\s+(?:vs\.?|versus|or)\s+(\S.*)$/i.exec(text))) {
      var a = DP.jumpTeam(m[1]), b = DP.jumpTeam(m[2]);
      if (a && b && a !== b) { put('rivals', U.teamName(a) + ' and ' + U.teamName(b), 'all their meetings, and how they compare', 'rivals', { a: a, b: b }); put('matchup', 'If ' + U.teamName(a) + ' played ' + U.teamName(b), 'Weekly Matchup', 'matchup', { a: a, b: b }); return out; }
      var A = DP.jumpPeople(m[1]), B = DP.jumpPeople(m[2]);
      A.forEach(function (x) { B.forEach(function (y) { if (x !== y && out.length < 3) put('compare', 'Compare ' + x.n + ' and ' + y.n, 'side by side', 'compare', { ids: x.id + ',' + y.id }); }); });
      return out;
    }
    // "bethesda rivalry", "rivalry with bullies", "my record against bethesda": yours with them (nobody picked: that team's page, with whoever it meets next)
    if ((m = /^\s*(?:my\s+)?(?:rivalr(?:y|ies)|rivals?|(?:record|history|head[ -]to[ -]head|h2h)\s+(?=with|against|vs))\s*(?:with|against|vs\.?)?\s+(\S.*)$/i.exec(text) || /^\s*(\S.*?)(?:'s)?\s+(?:rivalr(?:y|ies)|rivals?|h2h|head[ -]to[ -]head)$/i.exec(text)) && (w = DP.jumpTeam(m[1]))) {
      if (me && w !== me) put('rivals', U.teamName(me) + ' and ' + U.teamName(w), 'all their meetings, and how they compare', 'rivals', { a: me, b: w }); else put('rivals', U.poss(U.teamName(w)) + ' rivalries', 'side by side with any other team', 'rivals', { a: w });
      return out;
    }
    if (!(m = /^\s*(?:(?:should|would|do|did|can)\s+(?:i|you|we)\s+)?(?:(?:trade|swap|give(?:\s+up)?|send|offer|deal|get)\s+)?(\S.*?)\s+for\s+(\S.*)$/i.exec(text))) return out;
    var S = [m[1], m[2]].map(function (x) { var L = x.split(/\s*[,&+]\s*|\s+(?:and|plus|with)\s+/i).filter(Boolean).map(piece); return L.length && L.length < 9 && L.every(Boolean) ? L : null; }); if (!S[0] || !S[1]) return out;
    // a side with no name in it ("a 1st") can only be yours
    var may = S.map(function (L) { return L.some(function (x) { return x.P || x.orig; }) ? E.teams : me ? [me] : []; }), D = [];
    may[0].forEach(function (t) { var x = held(S[0], t); if (x) may[1].forEach(function (u) { var y = u !== t && held(S[1], u); if (y) D.push({ t: t, u: u, x: x[0], y: y[0], s: x[1] + y[1] - (t === me || u === me ? 100 : 0) }); }); });
    var name = function (L) { return L.map(function (a) { return a.p ? a.p.n : a.pk ? E.pickLabel(a.pk) : U.m(a.amt) + ' cap'; }).join(' + '); };
    // "leonard for a 1st" when he is yours: nobody named to trade with, so who would want him
    if (!D.length && me && !may[1].some(function (t) { return t !== me; }) && S[0].length === 1 && S[0][0].P) S[0][0].P.forEach(function (p) { if (p.gm === me) put('trade', 'Who would trade for ' + p.n + '?', 'Trade Finder', 'finder', { mode: 'give', p: p.id }); });
    D.sort(function (x, y) { return x.s - y.s; }).slice(0, 3).forEach(function (d) {
      var mv = d.x.map(function (a) { return { asset: a, from: d.t, to: d.u }; }).concat(d.y.map(function (a) { return { asset: a, from: d.u, to: d.t }; }));
      put('trade', name(d.x) + ' for ' + name(d.y), U.teamName(d.t) + ' and ' + U.teamName(d.u), 'trade', { t: (d.u === me ? [d.u, d.t] : [d.t, d.u]).join(','), a: DP.tradeCode.encode(mv) });
    });
    return out;
  }
  // "compare makar and hughes", "trade for makar", "watch celebrini", "switch to colganites"
  function orders(q) {
    var said = chat(q); if (said.length) return said;
    var out = [], m = /^\s*(compare|trade(?:\s+for|\s+away)?|get|acquire|sell|shop|watch|unwatch|star|switch(?:\s+team)?(?:\s+to)?|change(?:\s+team)?(?:\s+to)?)\s+(\S.*)$/i.exec(q); if (!m || /^\s*watch\s+lists?\s*$/i.test(q)) return out;
    var v = m[1].toLowerCase().split(/\s+/)[0], rest = m[2], put = function (id, ic, label, sub, run) { out.push({ kind: 'act', key: null, icon: ui.icon(ic), label: label, sub: sub, run: run, s: -1.5 + out.length * 0.01 }); };
    if (v === 'switch' || v === 'change') { if (!norm(rest).replace(/\b(my|the|to|team|teams|a|different|another)\b/g, '').trim()) return out; top(ask(rest), teams(), 3).forEach(function (r) { var c = r[1].code; if (c !== DP.state.team) put('to', 'jersey', 'Switch to ' + r[1].label, 'your team', function () { DP.setTeam(c); U.toast('Your team is now ' + U.teamName(c)); }); }); return out; }
    if (v === 'compare') {
      var ps = rest.split(/\s+(?:vs\.?|versus|and|with|to)\s+|\s*[,&+\/]\s*/i).filter(Boolean).slice(0, 4).map(function (t) { return person(t); });
      if (ps.length > 1) { if (ps.every(function (a) { return a.length; })) { var L = ps.map(function (a) { return a[0]; }); put('cmp', 'compare', 'Compare ' + L.map(function (p) { return p.n; }).join(' and '), 'side by side', function () { DP.go('compare', null, { ids: L.map(function (p) { return p.id; }).join(',') }); }); } return out; }
      (ps[0] || []).forEach(function (p) { put('cmp', 'compare', 'Add ' + p.n + ' to Compare', p.t || '', function () { if (DP.cmp.indexOf(p.id) < 0) DP.cmp.push(p.id); if (DP.cmp.length > 4) DP.cmp.shift(); U.store.set('cmp', DP.cmp); if (DP._navCur === 'compare' && !U.parseHash().q.ids) DP.render(); else DP.go('compare'); }); });
      return out;
    }
    person(rest, top(ask(q), pages(), 1).length > 0).forEach(function (p) {   // "trade value", "watch list": a page by that name, so nobody whose name is nearly "value"
      if (/watch|star/.test(v)) { if (DP.watch && DP.watchKey) { var on = DP.watch.has(DP.watchKey(p)); if (v === 'unwatch' && !on) return; put('watch', 'star', (on ? 'Stop watching ' : 'Watch ') + p.n, p.t || '', function () { DP.watch.flip(DP.watchKey(p)); }); } return; }
      if (!p.gm) return;
      if (p.gm === DP.state.team) put('trade', 'swap', 'Trade away ' + p.n, 'Trade Finder', function () { DP.go('finder', null, { mode: 'give', p: p.id }); });
      else if (!/sell|shop/.test(v)) put('trade', 'swap', 'Trade for ' + p.n, U.teamName(p.gm), function () { DP.go('trade', null, { p: p.id }); });
    });
    return out;
  }

  // the site's own words (words.js): "war", or "what is dead cap" with nothing else in the list
  function words(q, asked) {
    var out = [], n = norm(q); if (!DP.WORDS || n.length < 2) return out;
    DP.WORDS().forEach(function (x, i) {
      var s = null; [x.w].concat(x.a ? x.a.split(',') : []).forEach(function (a, j) { a = norm(a); var v = a === n ? (j ? 0.5 : -1.9) : (asked ? n.length > 2 : n.length > 3 && !j) && a.indexOf(n) === 0 ? 4.5 : asked && n.length > 3 && a.indexOf(n) > 0 ? 6 : null; if (v !== null && (s === null || v < s)) s = v; });
      if (s !== null) out.push({ kind: 'word', key: null, icon: ui.icon('book'), label: x.w, sub: x.m, s: s, i: i, run: function () { DP.wordShow(x.w); } });
    });
    return out;
  }
  var ORDER = { word: 0.5, page: 0, rule: 0.7, team: 1, act: 2, player: 3 }, MAX = { word: 2, page: 5, rule: 2, team: 5, act: 4, player: 10 }, HEAD = { ans: 'Answer', word: 'What it means', page: 'Pages', rule: 'League rules', team: 'Teams', act: 'Actions', player: 'Players' };
  var recent = U.store.get('jump', null); if (!Array.isArray(recent)) recent = (U.store.get('recent', []) || []).map(function (id) { return 'player:' + id; });
  var note = function (key) { if (!key) return; recent = [key].concat(recent.filter(function (x) { return x !== key; })).slice(0, 8); U.store.set('jump', recent); };
  DP.recentPlayers = function (n) { return recent.map(function (k) { return /^player:/.test(k) ? DP.E.byId[k.slice(7)] : null; }).filter(Boolean).slice(0, n); };
  DP.noteRecent = function (id) { note('player:' + id); };   // called wherever a player's card or page opens

  // two pages that change nothing on the site come last, unless their whole name was typed ("color" had the team colors survey before "Make it yours")
  var ASIDE = { 'team-colors': 1, styleguide: 1 };
  // the results for what is typed, in groups: the group with the best match first
  DP.jumpFind = function (q) {
    var what = /^\s*(?:what(?:'s|s| is| are| does| do)?|meaning of|define|explain)\s+(?:an?\s+|the\s+)?(\S.*?)(?:\s+means?)?\s*\??\s*$/i.exec(q), ws = ask(what ? what[1] : q); if (!ws.length) return [];
    var src = { page: pages(), rule: rules(), team: teams(), act: actions(), player: players() }, G = { word: words(what ? what[1] : q, !!what) }, n = G.word.length;
    var run = function (fuzzy) {
      Object.keys(src).forEach(function (k) {
        var have = {}; (G[k] = G[k] || []).forEach(function (x) { have[x.key] = 1; });
        src[k].forEach(function (x, i) {
          if (have[x.key]) return; var s = rate(ws, x, fuzzy); if (s === null) return;   // (a rule comes after the pages, unless its whole name was typed)
          var at = recent.indexOf(x.key); x.s = s - (at >= 0 ? 0.4 : 0) + (x.kind !== 'rule' ? 0 : s === -2 && ws.length > 1 ? 1 : 4) + (x.kind === 'page' && ASIDE[x.route] && s > -2 ? 9 : 0); (x.kind === 'page' && x.was || []).forEach(function (o) { if (o[0] === ws.full && o[1] && x.label.indexOf(o[1])) x.sub = 'instead of ' + o[1]; }); x.i = i; G[k].push(x); n++;   // opened lately: first among equals
        });
      });
    };
    run(false); if (n < 2) run(true);
    // a page's whole name, or the one it had, is no question ("Record Book" gave the record of a team called Book ...)
    var named = (G.page || []).some(function (x) { return (ws.full.indexOf(' ') > 0 && norm(x.label || '') === ws.full) || (x.was || []).some(function (o) { return o[0] === ws.full; }); });
    var cmds = orders(q), out = DP.answers && !named ? DP.answers(q) : [];
    Object.keys(G).forEach(function (k) { G[k].sort(function (a, b) { return a.s - b.s || a.i - b.i; }); G[k] = G[k].slice(0, MAX[k]); });
    if (cmds.length) G.act = cmds.concat(G.act).slice(0, 5);
    // whole points only between groups, so pages stay above players with an equal match (as the search always had it)
    Object.keys(G).filter(function (k) { return G[k].length; }).map(function (k) { return [Math.floor(Math.max(-1, k === 'act' && cmds.length ? -9 : G[k][0].s)) + (k === 'act' && cmds.length ? -9 : 0), ORDER[k], k]; })
      .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (o) { out = out.concat(G[o[2]]); });
    // "sell mackinnon" when he isn't yours to sell: nothing to do, but he is who was meant
    if (!out.length && (what = /^\s*(?:compare|trade|get|acquire|sell|shop|watch|unwatch|star|find|drop|add|sign)\s+(?:for\s+|away\s+)?(\S.*)$/i.exec(q))) return DP.jumpFind(what[1]);
    return out;
  };
  // nothing typed: what was opened last, then a few actions
  function start() {
    var by = {}; pages().concat(rules(), teams(), actions()).forEach(function (x) { by[x.key] = x; });
    var rec = recent.map(function (k) { if (by[k]) return by[k]; var p = /^player:/.test(k) && DP.E.byId[k.slice(7)]; return p ? { kind: 'player', key: k, p: p } : null; }).filter(Boolean).slice(0, 6).map(function (x) { return Object.assign({}, x, { grp: 'Recently opened' }); });
    var has = {}; rec.forEach(function (x) { has[x.key] = 1; });
    // questions it answers itself (answers.js), as examples: picked, one is typed in
    var me = DP.state.team, o = DP.meta.gms.filter(function (g) { return g.code !== me; })[0], p = (players().filter(function (x) { return x.p.gm && x.p.gm !== me; })[0] || {}).p;
    var last = function (x) { return x.n.split(' ').slice(1).join(' '); }, my = me && (players().filter(function (x) { return x.p.gm === me; })[0] || {}).p;
    var askL = !DP.answers ? [] : [me ? 'Who do I play next week' : 'When do lineups lock', o && 'Cap space ' + o.name, p && 'Who has ' + last(p), p && my && last(my) + ' for ' + last(p)].filter(Boolean).map(function (t) { return { kind: 'act', grp: 'Ask it something', icon: ui.icon('search') || '?', label: t, sub: '', type: t }; });
    return rec.concat(['act:team', 'act:theme', 'act:custom'].map(function (k) { return by[k]; }).filter(function (x) { return x && !has[x.key]; }), askL);
  }

  // the keys the site answers to: "?" lists them, and G then a letter opens a page (the letter within two seconds)
  var GO = { h: 'home', t: 'team', m: 'matchup', l: 'live', p: 'players', x: 'trade', c: 'cap', s: 'standings', a: 'auction-room' }, goAt = 0;
  if (DP.auctionQuiet()) delete GO.a;
  function keysPanel() {
    var k = function (t) { return t.split(' ').map(function (x) { return x === 'then' || x === 'or' ? ' ' + x + ' ' : '<kbd>' + x + '</kbd>'; }).join(''); }, row = function (a, b) { return '<dt>' + k(a) + '</dt><dd>' + b + '</dd>'; };
    var mac = /Mac|iP(hone|ad)/.test(navigator.platform || ''), ctl = mac ? '⌘' : 'Ctrl';
    ui.modal('<h2>Keyboard shortcuts</h2><dl class="keys">' + row('/ or ' + ctl + ' K', 'Search: a page, a player, a team, or what a short name means') + row('← →', 'The week, team or player before or after this one') +
      row(ctl + ' Z', 'Undo what you just removed or reset') + row('Esc', 'Close a panel') + row('?', 'This list') + '</dl><h3>Straight to a page</h3><dl class="keys two">' +
      Object.keys(GO).map(function (g) { var i = DP.pageInfo(GO[g]); return i ? row('G then ' + g.toUpperCase(), g === 'a' ? 'Auction room' : esc(i[2])) : ''; }).join('') + '</dl>');
  }
  DP.jumpInit = function () {
    var inp = U.qs('#gsearch'), box = U.qs('#gresults'), hl = -1, list = [], phone = window.matchMedia && matchMedia('(max-width: 700px)').matches;
    inp.placeholder = phone ? 'Jump to…' : 'Search or jump to…  ( / or Ctrl K )';
    // a phone, a tablet or a large text size: the longest of these that fits, so no word is cut in two
    if (window.ResizeObserver) new ResizeObserver(function () {
      var s = getComputedStyle(inp), w = inp.offsetWidth - 2 - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), cx = document.createElement('canvas').getContext('2d'); if (!cx) return; cx.font = s.fontSize + ' ' + s.fontFamily;
      inp.placeholder = (phone ? [] : ['Search or jump to…  ( / or Ctrl K )', 'Search or jump to…']).concat('Jump to…', 'Search', 'Find').filter(function (t) { return cx.measureText(t).width <= w; })[0] || '';
    }).observe(inp);
    inp.setAttribute('aria-label', 'Search or jump to a page, player, team or action'); inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-controls', 'gresults'); inp.setAttribute('aria-autocomplete', 'list');
    ['autocorrect', 'autocapitalize'].forEach(function (a) { inp.setAttribute(a, 'off'); }); inp.setAttribute('spellcheck', 'false'); box.setAttribute('aria-label', 'Results');
    function row(x, i) {
      var h = '<button type="button" role="option" tabindex="-1" id="gopt' + i + '" data-i="' + i + '" aria-selected="' + (i === hl) + '" class="' + (i === hl ? 'hl' : '') + '">', end = function (s) { return '<span class="u-right small muted">' + s + '</span></button>'; };
      if (x.kind === 'player') return h + ui.pos(x.p) + '<span>' + esc(x.p.n) + ' <span class="faint small">' + esc(x.p.t || '') + '</span></span><span class="u-right small">' + (x.p.gm ? U.teamLabel(x.p.gm) : '<span class="muted">FA</span>') + '</span></button>';
      if (x.kind === 'team') return h + '<span class="pos" aria-hidden="true">' + ui.icon('jersey') + '</span><span>' + esc(x.label) + ' <span class="faint small">' + esc(x.sub) + '</span></span>' + end('Team Hub');
      if (x.kind === 'ans') return h + '<span class="pos" aria-hidden="true">' + x.icon + '</span><span><b>' + esc(x.label) + '</b></span></button>';
      if (x.kind === 'word') return h + '<span class="pos" aria-hidden="true">' + x.icon + '</span><span><b>' + esc(x.label) + '</b> <span class="small muted">' + esc(x.sub) + '</span></span></button>';
      return h + '<span class="pos" aria-hidden="true">' + x.icon + '</span><span>' + esc(x.label) + '</span>' + end(esc(x.sub));
    }
    // came: where the keyboard was before it went to the search. It goes back there when the search or the card it opened is
    // closed. heard(): the number of results and the first of them (what Enter opens), for a screen reader, once the typing stops
    var came = null, sayT = 0;
    function goBack() { var c = came; came = null; if (c && c.isConnected && c.getClientRects().length) c.focus({ preventScroll: true }); else inp.blur(); }
    function heard() {
      clearTimeout(sayT);
      sayT = setTimeout(function () { if (document.activeElement !== inp || !box.classList.contains('open')) return; var b = U.qs('button[data-i]', box); U.say(b ? list.length + (list.length === 1 ? ' result: ' : ' results, first ') + U.qsa(':scope > span:not([aria-hidden])', b).map(function (x) { return x.innerText.replace(/\s+/g, ' ').trim(); }).join(', ') : 'Nothing found'); }, 900);
    }
    function shut() { clearTimeout(sayT); box.classList.remove('open'); box.parentNode.classList.remove('on'); inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); }
    function mark() {
      U.qsa('button[data-i]', box).forEach(function (b, i) { var on = i === hl; b.classList.toggle('hl', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest' }); });
      if (hl >= 0) inp.setAttribute('aria-activedescendant', 'gopt' + hl); else inp.removeAttribute('aria-activedescendant');
    }
    function show() {
      var q = inp.value.trim(), h = '', last = null, typed = norm(q).length > 1;
      list = typed ? DP.jumpFind(q) : document.activeElement === inp ? start() : [];
      if (!typed && document.activeElement !== inp) { shut(); return; }
      hl = typed && list.length ? 0 : -1;   // the first result is what Enter opens
      list.forEach(function (x, i) { var g = x.grp || HEAD[x.kind]; if (g !== last) { h += '<div class="shead" role="presentation">' + g + '</div>'; last = g; } h += row(x, i); });
      box.innerHTML = h || '<div class="u-pad u-padt u-padb small muted">Nothing found. Try a player, a team or a page name.</div>';
      box.scrollTop = 0; box.classList.add('open'); box.parentNode.classList.add('on'); inp.setAttribute('aria-expanded', 'true'); mark(); if (typed) heard();
    }
    function pick(x, ev) {
      if (x.type) { inp.value = x.type; show(); return; }
      shut(); inp.value = ''; if (x.kind === 'player') goBack(); else inp.blur();
      if (x.kind !== 'player') note(x.key);
      if (x.kind === 'player') { if (DP.FX && DP.FX.card && /^app(-|$)/.test(DP._navCur || '')) DP.FX.card(x.p.id); else if (DP.AU && DP.AU.card && /^auction-/.test(DP._navCur || '')) DP.AU.card(x.p.id); else if (DP.quickOpen) DP.quickOpen(x.p.id, ev); else DP.openPlayer(x.p.id); }   // in the app: the app's own player card (add, drop, trade)
      else if (x.kind === 'team') DP.go('team', x.code);
      else if (x.run) x.run();
      else DP.go(x.route);
    }
    function open() {
      var up = U.qs('#modal-bg').classList.contains('open'), from = up ? ui.modalFrom() : null; if (up) ui.closeModal();
      if (U.qs('#picker-bg').classList.contains('open')) DP.closePicker();
      inp.focus(); inp.select(); if (from && !came) came = from;   // (out of a player's panel: back to the name that opened it)
    }
    inp.addEventListener('input', show); inp.addEventListener('focus', function (e) { var f = e.relatedTarget; if (f && !f.closest('.search, #modal-bg, #picker-bg')) came = f; show(); });
    // left for good (a page was opened, or a click somewhere else): what had the keyboard before that search isn't where the next one goes back to.
    // (Another window in front leaves the field the active one)
    inp.addEventListener('blur', function (e) { var t = e.relatedTarget; if (document.activeElement !== inp && !(t && t.closest('.search'))) came = null; });
    inp.addEventListener('click', function () { if (!box.classList.contains('open')) show(); });
    inp.addEventListener('keydown', function (e) {
      var up = box.classList.contains('open'), n = list.length;
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) { if (!up) show(); hl = e.key === 'ArrowDown' ? (hl + 1) % n : (hl <= 0 ? n : hl) - 1; mark(); e.preventDefault(); }
      else if (e.key === 'Enter' && n && up) { e.preventDefault(); pick(list[Math.max(0, hl)], { key: 'Enter' }); }
      else if (e.key === 'Escape') { shut(); goBack(); }
      else if (e.key === 'Tab') shut();
    });
    box.addEventListener('mousedown', function (e) { e.preventDefault(); });   // the field keeps the focus (on a phone the results sit in its overlay)
    box.addEventListener('click', function (e) { var b = e.target.closest('button[data-i]'); if (b) pick(list[+b.dataset.i]); });
    document.addEventListener('click', function (e) { if (e.target.isConnected && !e.target.closest('.search')) shut(); });   // (an example question that was tapped is gone by now: the list shows its answer)
    // the list closes when the page changes under it (the phone's back swipe) and when Tab leaves the box: left open on a
    // phone it hung off the right edge and the whole page scrolled sideways
    window.addEventListener('hashchange', shut);
    box.parentNode.addEventListener('focusout', function (e) { if (e.relatedTarget && !e.relatedTarget.closest('.search')) shut(); });
    document.addEventListener('keydown', function (e) {
      var a = document.activeElement, field = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); open(); }
      else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !field) { e.preventDefault(); open(); }
      else if (field || e.ctrlKey || e.metaKey || e.altKey || e.repeat || U.qs('#modal-bg.open, #picker-bg.open')) goAt = 0;
      else if (e.key === '?') { e.preventDefault(); keysPanel(); }
      else if (goAt && Date.now() - goAt < 2000 && GO[e.key.toLowerCase()] && DP.pageInfo(GO[e.key.toLowerCase()])) { goAt = 0; e.preventDefault(); DP.go(GO[e.key.toLowerCase()]); }
      else goAt = /^g$/i.test(e.key) ? Date.now() : 0;
    });
  };
})();
