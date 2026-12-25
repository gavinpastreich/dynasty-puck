/* Dynasty Puck HQ - what the short names mean (WAR, Cor, RFA1, dead cap...), in plain words. Three ways in:
     1. "Words on this page" at the foot of every page and in the search box: a panel with the headings of this page's tables and
        the words found in its text. Nothing is looked for until it's opened.
     2. The search box: "war" or "what is dead cap" shows the meaning (kind 'word' in jump.js).
     3. A finger held on a table heading or a badge: its explanation, which a mouse gets by pointing at it.
   DP.WORDS(): [{ w: the word, m: its meaning, a: other names people type, with commas between, x: a pattern for the page's text, r: where to read more }]
   The full rules and formulas stay on Rules & Methods. Test: tools/test/words_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  // numbers in here come from the league's settings, so a changed rule changes the text
  DP.WORDS = function () {
    var E = DP.E, R = E.RULES, L = R.lineup, cat = function (k) { return E.CATS.filter(function (c) { return c.k === k; })[0].name; };
    var rules = 'rules', nums = 'rules?view=methods', out = [];
    var quiet = DP.auctionQuiet();   // (the auction room's own words only where it is in the menu)
    var add = function (w, m, a, r, x) { if (!(quiet && DP.AUC_LINK.test(r || ''))) out.push({ w: w, m: m, a: a || '', r: r || null, x: x || null }); };
    // the league's categories
    add('Pt-D', cat('PtD') + ': goals and assists by anyone who plays defense.', 'ptd, points by defensemen, defense points', rules);
    add('2G+A', 'Goals count twice, assists once, added up. A category of its own next to goals and assists.', '2ga, goals twice', rules, /2G\+A/);
    add('PIM', cat('PIM') + '. More is better here.', 'penalties, penalty minutes', rules);
    add('SOG', cat('SOG') + '.', 'shots, shots on goal', rules);
    add('STP', 'Special-teams points: points on the power play and while short-handed.', 'special teams points, power play points, ppp, shp', rules);
    add('Hit', 'Hits, as the NHL counts them.', 'hits', rules, /\bHits?\b/);
    add('Blk', cat('Blk') + '.', 'blocks, blocked shots', rules);
    add('Tk', cat('Tk') + ', as the NHL counts them.', 'takeaway, takeaways', rules);
    add('Cor', 'Corsi: all shot attempts (goals, shots, misses, blocks) by his team minus those against, while he is on the ice at five-on-five or with a goalie pulled. It can be negative.', 'corsi, shot attempts', rules, /\b(Cor|Corsi)\b/);
    add('GAA', 'Goals-against average: goals allowed per 60 minutes. The lower one wins.', 'goals against', rules);
    add('SV%', 'Save percentage: the share of shots stopped.', 'save percentage', rules, /SV%/);
    add('SHO', cat('SHO') + ': the goalie played the whole game and allowed nothing.', 'shutout', rules);
    add('Goalie minimum', 'A team with fewer than ' + R.goalieMinGP + ' goalie games in a week loses ' + E.gMinLabel() + ', whatever its goalies did.', 'goalie games, minimum goalie games', rules);
    // contracts and the cap
    add('BID', 'A contract won at the auction. The winning bid set its length.', 'auction contract, bid contract', rules);
    add('ELC', 'Entry-level contract: ' + U.rule('elc') + ' a season, for one or two years, once a prospect has graduated. ELC1 is its label in the lists.', 'elc1, entry level, entry level contract, rookie contract', rules, /\bELC1?s?\b/);
    add('RFA', 'Restricted free agent: his contract is up, but his team may re-sign him at a set price or let him go. RFA1 is the contract signed that way.', 'rfa1, restricted free agent', rules, /\bRFA1?s?\b/);
    add('UFA', 'Unrestricted free agent: his contract is up and he goes to the auction.', 'unrestricted free agent', rules, /\bUFAs?\b/);
    add('MNR', 'A prospect on a minor-league contract: $0, and he can be started. It lasts until he graduates.', 'minor league contract, minors contract', rules);
    add('FA', 'Free agent: on nobody\'s roster. As a contract, a player picked up during the season; dropping him costs nothing.', 'free agent, fa contract', rules, /\bFAs?\b/);
    add('Graduate', 'A prospect graduates at ' + R.gradSkater + ' career NHL games (goalies ' + R.gradGoalie + '). He stays at $0 for the rest of that season and needs an ELC in the summer.', 'graduated, graduation, graduating, graduation line', rules, /\bgraduat\w+/i);
    add('Dead cap', 'What stays on your cap after you drop a player: ' + U.rule('dead') + ' of his salary in every season he had left. Not for players picked up as free agents.', 'dead money, dead salary, cap penalty, buyout', rules, /\bdead cap\b/i);
    add('Hometown discount', 'The team that had a player on its roster from the trade deadline until he became a free agent pays ' + U.rule('htd') + ' less than its winning bid.', 'htd, home town discount', rules, /\bhometown discount|\bHTD\b/i);
    add('AAV', 'Average per year: a contract\'s money divided by its seasons.', 'average annual value, cap hit', rules);
    add('Cap space', 'The cap minus the salaries on the active roster and any dead cap. This season, players in IR and Minors slots don\'t count.', 'cap room', rules, /\bcap space\b/i);
    add('IR', 'Injured reserve. A red IR beside a name: his NHL team has him on it. An IR slot in Fantrax holds a hurt player, who then takes no active spot and doesn\'t count against this season\'s cap.', 'injured reserve, ir slot', rules);
    add('OUT', 'Beside a name: hurt and not playing for now, from Daily Faceoff\'s injury list.', 'injured', null, /\bOUT\b/);
    add('DTD', 'Day-to-day: hurt, and it is decided from game to game whether he plays.', 'day-to-day, day to day, game-time decision', null, /\bDTD\b|\bday-to-day\b/);
    add('Active + Bench', 'The ' + (L.F + L.D + L.G) + ' starters and ' + L.bench + ' bench players: ' + E.rosterLimit() + ' at most.', 'roster limit', rules, /Active ?(?:\+|and) ?Bench/);
    // the auction room
    add('Nominate', 'To put a player up for bids at the auction. The team that does it leads at its opening bid.', 'nomination, nominated, put a player up', 'auction-rules', /\bnominat\w+/i);
    add('Max bid', 'The most you\'d pay for a player, known only to you. The auction room bids for you, one step at a time and only as high as it takes to lead, up to your max.', 'maximum bid, private max, proxy bid', 'auction-rules', /\bmax bids?\b|\b(?:set|your|my|a) max\b|\bmax or other/i);
    add('Can bid up to', 'The most you can bid on one player right now: the money you have left, minus the minimum bid for each of your other open spots. Players you lead count as bought.', 'most you can bid', 'auction-rules', /\bcan bid up to\b/i);
    add('Nomination queue', 'Players you line up in your own order. The auction room puts them up for you when you can nominate. Only you see it.', 'queue', 'auction-rules', /\bnomination queue\b|＋ Queue/i);
    add('HQ estimate', 'What this site (Dynasty Puck HQ) expects a player to go for at the auction. A model\'s guess, not a limit.' + (quiet ? '' : ' The auction room doesn\'t show it while the auction runs.'), 'hq, estimated price, projected price', 'offseason?tab=auction', /\bHQ(?:.s)? estimates?\b|\bprojected price\b/i);
    // values
    add('WAR', 'Wins above replacement: how many category wins he adds over a season, compared with the best player you could pick up for free. The site\'s main measure of a player.', 'wins above replacement', nums + '&at=m-3');
    add('Dynasty value', 'What a player is worth over the next seven seasons on his contract: his projected WAR year by year, with age counted, minus what he costs against the cap. Later years count less.', 'long term value', nums + '&at=m-4', /\bdynasty value\b/i);
    add('Worth $', 'What his WAR this season would cost at the league\'s prices, in cap dollars.', 'worth, market value, worth $, auction estimate', nums + '&at=m-3', /Worth \$|Market \$|Auction estimate/);
    add('Surplus', 'Worth $ minus his salary. Above zero, he gives more than he costs.', 'surplus value', nums + '&at=m-3', /\bsurplus\b/i);
    add('Replacement level', 'The kind of player anybody can pick up as a free agent. It counts as zero.', 'replacement, replacement player', nums + '&at=m-3', /\breplacement\b/i);
    add('Title window', 'Contender, in the mix or not contending, from a team\'s title odds. It sets how much this season counts for that team in trades.', 'contender, in the mix, bubble, not contending', 'windows', /title window|\bcontender\b/i);
    add('Swing', 'How much one matchup matters: playoff odds with a win minus playoff odds with a loss.', 'stakes', 'race');
    add('Expected categories', 'How many of the ' + E.NC + ' categories a team should win, from its lineup\'s projections. Half a category means a coin flip.', 'exp cats, exp. cats, expected cats', nums + '&at=m-17', /\bexp(?:ected|\.)? cat(?:s|egor\w+)\b/i);
    add('Category wins added', 'The change in expected category wins if you make the move.', 'wins added, change in cats, delta cats, d cats, fit', nums + '&at=m-21', /Δ (?:exp\. )?(?:cat|wins)|\b(?:category )?wins added\b/i);
    add('Schedule luck', 'Category points a team got minus what the same weekly numbers would have earned against an average opponent.', 'luck', 'power', /\bschedule luck\b/i);
    add('Punt', 'To give up a category on purpose and put the roster into the others. You can tell the site which ones are yours.', 'punting, giving up a category', 'cats?view=mine', /\bpunt/i);
    // playing time, form, projections
    add('GP', 'Games played.', 'games', null, /\bGP\b/);
    add('TOI', 'Time on ice: minutes per game.', 'ice time, time on ice', 'lines?view=ice');
    add('PP1', 'The first power-play unit. PP2 is the second.', 'pp2, power play unit, first power play unit', 'lines', /\bPP[12]\b/);
    add('/gp', 'Per game played: A/gp is assists per game.', 'per game, a/gp', null, /\/gp\b/i);
    add('Sh%', 'Shooting percentage: goals divided by shots. Far above or below a player\'s usual number seldom lasts.', 'shooting percentage', 'luck', /\bSh%/);
    add('Availability', 'The share of his team\'s games he can be expected to play.', '', nums + '&at=m-1', /\bavailability\b/i);
    add('Quality start', DP.qsDef && DP.streaks ? DP.qsDef(DP.streaks) : 'A start in which the goalie saved at least the league\'s average share of the shots, or did his job on a quiet night.', 'qs, quality starts', 'form?k=G', /\bquality starts?\b|\bQS\b/i);
    add('Expected goals', 'How many goals the shots were worth, given where and how they were taken (MoneyPuck\'s model). Goals saved above expected is the goalie\'s side of it.', 'xg, xga, gsax, goals saved above expected, shot quality', 'luck', /\bexpected goals\b|\bx?GSAx\b|\bxG\b|above expected/i);
    add('High-danger', 'Shots and chances from right in front of the net.', 'hd, high danger chances', 'luck', /\bhigh-danger\b/i);
    add('ADP', 'Average draft position: where he went, on average, in Fantrax drafts before the season.', 'average draft position', null);
    add('Elo', 'A rating that goes up with a win and down with a loss, more against a strong opponent. From weekly results only.', 'rating', nums + '&at=m-54', /\bElo\b/);
    // prospects
    add('NHLe', 'NHL equivalent: points in another league, turned into what they would be in the NHL.', 'nhl equivalent, league factor', nums + '&at=m-9');
    add('P/GP', 'Points per game.', 'points per game, p gp', null, /\bP\/GP\b/);
    add('P(NHL)', 'The chance of an NHL career: 200 games, 100 for a goalie. From what players picked and producing like him went on to do.', 'career odds, chance of a career', nums + '&at=m-9', /P\(NHL\)/);
    add('Chance to graduate', 'The chance that he reaches the graduation line this season.', 'graduation chance', 'prospects', /Chance to graduate/);
    add('WJC', 'The World Junior Championship: the best under-20 players, December 26 to early January.', 'world juniors', 'wjc', /\bWJC\b/);
    return out;
  };

  var rx = function (x) { return x.x || new RegExp('(?:^|[^A-Za-z0-9])' + x.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])'); };
  var more = function (x) { var r = x.r && x.r.split('?')[0]; return r && (DP.pages[r] || DP.pages[DP.routeNow(r)]) ? ' <a href="#/' + esc(x.r) + '" aria-label="More about ' + esc(x.w) + '">More</a>' : ''; };
  var row = function (w, m) { return '<div><dt>' + w + '</dt><dd>' + m + '</dd></div>'; };
  var list = function (L) { return '<dl class="wd-l">' + L.join('') + '</dl>'; };
  var full = function (x) { return row(esc(x.w), esc(x.m) + more(x)); };
  var head = function (t) { return '<div class="qv-grab" aria-hidden="true"></div><div class="wd"><h2>' + t + '</h2>'; };
  var cut = function (s) { return s.replace(/\s+/g, ' ').replace(/\s*[▲▼▴▾↕]\s*$/, '').trim(); };

  // the headings of the tables on show that carry an explanation, and the words of the list that are in the page's text
  DP.wordsOn = function (main) {
    var seen = {}, H = [], text = main.innerText;
    U.qsa('th[title], th [title]', main).forEach(function (t) {
      var th = t.closest('th'), l = cut(th.innerText || ''), m = (t.getAttribute('title') || '').trim(); if (!l || !m || !th.getClientRects().length || seen[l + m]) return;
      seen[l + m] = 1; H.push([l, m]);
    });
    return { heads: H, words: DP.WORDS().filter(function (x) { return rx(x).test(text); }) };
  };
  DP.wordsHere = function () {
    var W = DP.wordsOn(U.qs('#main')), all = DP.WORDS(), rest = all.filter(function (x) { return !W.words.some(function (y) { return y.w === x.w; }); });
    DP.sidePanel(head('Words on this page') + (W.words.length ? list(W.words.map(full)) : '<p class="small muted">None of the words in our list are on this page.</p>') +
      (W.heads.length ? '<h3>Headings in its tables</h3>' + list(W.heads.map(function (h) { return row(esc(h[0]), esc(h[1])); })) : '') +
      (rest.length ? '<details class="fine"><summary>The other ' + rest.length + ' words</summary>' + list(rest.map(full)) + '</details>' : '') +
      '<p class="small muted">The search box knows them too: type a word, or "what is WAR".</p></div>');
  };
  DP.wordShow = function (w) {
    var x = DP.WORDS().filter(function (y) { return y.w === w; })[0]; if (!x) return;
    DP.sidePanel(head(esc(x.w)) + '<p>' + esc(x.m) + more(x) + '</p><p><button type="button" class="btn" data-words="1">Words on this page</button></p></div>');
  };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-words]')) { e.preventDefault(); DP.wordsHere(); } });

  // a heading that says nothing about itself gets its line from the dictionary, when it is one of its words ("AAV", "Surplus")
  var KNOWN = null;
  function known(th) {
    if (!th || th.title || th.querySelector('[title]')) return;
    if (!KNOWN) { KNOWN = {}; DP.WORDS().forEach(function (x) { [x.w].concat(x.a ? x.a.split(',') : []).forEach(function (a) { a = DP.jumpNorm(a); if (a && !KNOWN[a]) KNOWN[a] = x.m; }); }); }
    var m = KNOWN[DP.jumpNorm(cut(th.textContent))]; if (m) th.title = m;
  }
  document.addEventListener('pointerover', function (e) { if (e.target.closest) known(e.target.closest('#main th, #modal-body th')); }, { passive: true });

  // a finger held still on a heading or a badge for half a second shows what a mouse shows by pointing at it. The tap that would
  // follow (a heading sorts its table) is left out. Links keep the phone's own menu
  var timer = null, at = null, held = false, off = function () { clearTimeout(timer); timer = null; };
  document.addEventListener('pointerdown', function (e) {
    held = ui.tipHeld = false; off(); if (e.pointerType !== 'touch' || !e.target.closest) return;
    known(e.target.closest('#main th, #modal-body th'));
    var t = e.target.closest('#main [title], #modal-body [title]') || (e.target.closest('#main th') && e.target.closest('th').querySelector('[title]'));
    if (!t || t.closest('a[href], input, select, textarea, [data-tip]')) return;
    at = [e.clientX, e.clientY]; var ev = { clientX: e.clientX, clientY: e.clientY, pointerType: 'touch' };
    timer = setTimeout(function () { timer = null; if (!document.contains(t)) return; held = ui.tipHeld = true; ui.tipShow(ev, ui.tip(esc(cut(t.innerText || '').slice(0, 40)), esc(t.getAttribute('title')))); }, 500);
  }, { passive: true });
  document.addEventListener('pointermove', function (e) { if (timer && Math.abs(e.clientX - at[0]) + Math.abs(e.clientY - at[1]) > 12) off(); }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(function (k) { document.addEventListener(k, off, { passive: true }); });
  document.addEventListener('scroll', off, { passive: true, capture: true });
  document.addEventListener('click', function (e) { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', function (e) { if (held || timer) e.preventDefault(); });
})();
