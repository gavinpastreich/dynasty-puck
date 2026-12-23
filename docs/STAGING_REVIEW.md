# Staging review: what to keep, join or drop

Checked December 22-23, 2026. I opened every page on a phone-sized screen as a manager with a team picked. **The live site has
not changed.** All of the suggestions are now built on staging so you can try them ("done on staging" marks each one).

- **Before the clean-up:** 72 pages in staging's menu (the live site's has 69), plus the 10 auction room pages, which I left alone.
- **After:** 50 pages. 5 would go, and 17 would become part of another page. Three of the 50 would only show in season, so
  most of the year the menu has 47.
- **Old links would still open the right page.**

Pictures of today's site and the new one next to each other: docs/BEFORE_AND_AFTER.pdf.

**The five biggest changes**

1. **One home for the playoff chances.** All 14 teams' chances are in a table on six pages: Dashboard, Standings, Playoff
   Race, Playoff Picture, Season Sim and Rankings Hub. Season Sim, Scenario Builder and Title Path would move into the pages
   where the question comes up.
2. **One page for your next matchup.** Weekly Matchup and Opponent Scouting both give your chances in all 15 categories. For
   the same week they opened on 76% and 81%, because they start different lineups.
3. **One power ranking instead of three.** Rankings Hub, Power Rankings and Elo & Luck put the teams in nearly the same order.
4. **One place for next summer.** The Offseason Planner, the Auction War Room, the Signing Sim and half of Contracts & Cap ask
   the same questions about who to keep and what is left to spend.
5. **Fewer lists of free agents.** At least twelve pages have one. On the same day, the Dashboard, the Pickup Planner and the Team Hub
   each put a different player first. The Free Agents page and the Pickup Planner would do that job.

## Built on staging, and how to get a page back

Every old link, favorite, phone-bar button and My Page block opens the new place. A page that was dropped keeps its code in
`assets/js/parked/`; `index.html` lists them, and adding a page's script line there puts it back in the menu and the search.
All seven parked files were put back in a copy on December 23 and worked.

A page that was **merged** takes more work to get back. Its last version is in the code just before the commit named here,
but plain undoing no longer works: later work touched the same 7 to 12 files, so someone has to fit it in by hand. If you
want one back, say so before the new look goes live.

| Page | Where it is now | How to get it back |
|---|---|---|
| NHL Team Stacks | Dropped; the link opens Schedule Tools | its line in `index.html` (`parked/stacks.js`) |
| Leaderboards | Dropped; Players has a "First" list: most WAR, best and worst contracts, closest to graduating | its line in `index.html` (`parked/leaders.js`) |
| NHL Standings | Dropped; the link opens "What opponents give up" on Schedule Tools | its line in `index.html` (`parked/nhlteams.js`) |
| Market Check | Dropped; the link opens the Trade Value Chart. A player's page still shows where other leagues draft him | its line in `index.html` (`parked/adp.js`) |
| Punt Planner | Dropped; the link opens your team on Category Insights. The Trade Finder keeps its small version | its line in `index.html` (`parked/punt.js`) |
| Season Sim | The closed block "Run it again with other settings" at the bottom of the Playoff Picture; 1st place, last place and draft spot are columns in its "Odds by round" | by hand, from before `14c3d01` ("Season Sim, Scenario Builder and Title Path move to the pages that ask the question") |
| Scenario Builder | The card "What if these teams win?" on the Playoff Race | by hand, from before the same commit |
| Title Path | The card "Which one player would help most?" on Trade Deadline | by hand, from before the same commit |
| Opponent Scouting | On Weekly Matchup: "Lineup to beat ..." and their season so far, next to the categories. One headline chance, with both best lineups; the chance against the lineup they have set in Fantrax is a line under it | by hand, from before `7c71256` ("Opponent Scouting joins the Weekly Matchup") |
| Rankings Hub | The card "Every ranking side by side" on Power Rankings, under the list (the list answers the question; the table fills in a moment later). The consensus is the average of three ranks now: standings, power, playoff odds | by hand, from before `d12c660` ("Rankings Hub and Elo & Luck join the Power Rankings") |
| Elo & Luck | "Schedule luck" is a card on Power Rankings. The Elo ratings stay as a My Page block | by hand, from before the same commit |
| Category Outlook | The "Next week" button on Category Insights | by hand, from before `1fffa7b` ("Category Outlook joins Category Insights") |
| Draft Race | The first card on Draft Picks, "Who gets the top picks?". "Who holds the tickets" and "What a win costs" are gone | by hand, from before `61cf180` ("Draft Race joins Draft Picks") |
| Tale of the Tape | The first view of Rivalries, "Two teams" | by hand, from before `7fa0a50` ("Tale of the Tape joins Rivalries") |
| Trophy Case | Record Book, view "Badges" | by hand, from before `ee80f55` ("Trophy Case and the season review join the Record Book") |
| Awards & Wrapped | Record Book, view "Season review" (with Rookie of the year). MVP race (WAR), contract, trade and pickup of the year and the luck list are gone | by hand, from before the same commit |
| Ice Time | Lines & Ice Time (was Line & PP Changes), view "Ice time" | by hand, from before `b5dda1a` ("Ice Time joins the line changes") |
| Shot Quality | Buy Low / Sell High has the shot-model numbers in its table; the player pages keep their lines | its line in `index.html` (`parked/shots.js`) |
| Transactions | League Feed, view "Pickups & drops" (GM activity is gone) | by hand, from before `0796812` ("Transactions join the League Feed, the Weekly Preview joins The Weekly") |
| Weekly Preview | The Weekly: a week not yet played opens as the preview, a finished one as the recap | by hand, from before the same commit |
| Auction War Room | Offseason Planner, view "Auction plan": budgets, player pool, targets, nominations, bid lengths and how prices are worked out. "Mark sold" is gone: the auction room keeps the sales | by hand, from before `3794a41` ("The offseason has one page") |
| Signing Sim | Offseason Planner, view "Signing Sim", with the plans you had saved | by hand, from before the same commit |
| Contracts & Cap, "Next summer" | Offseason Planner: "Decisions" (now with the price of every contract length), "Auction plan" and "League" | by hand, from before the same commit |

**What a manager could miss.** Every old address still opens the closest page, but these are nowhere on the site now:

- Leaderboards: the top-10 list for each statistic. Players sorts by any column instead.
- NHL Standings with the NHL teams' own stats, and NHL Team Stacks.
- Punt Planner: which categories to give up. The Trade Finder keeps a small version.
- Market Check: the whole list next to other leagues' drafts. Each player's page still has his own line.
- War Room: "Mark sold", with any sales marked there. The auction room does this now.
- Transactions: how active each GM is. Trade History: who trades with whom.
- Draft Race: "Who holds the tickets" and "What a win costs".
- Category Insights: which categories come together. Schedule Tools: strength of schedule for the whole season.

The other cards that went repeat something another page still shows; they are under "Cards I'd remove" below.
<!-- built-end -->

## Every page

Merges and drops are in bold. The page names are links.

| Page | The question it answers | Suggestion | Why |
|---|---|---|---|
| **Home** | | | |
| [Dashboard](https://gavinpastreich.github.io/dynasty-puck/staging/#/home) | What do I need to do today? | Keep, trim | The to-do list, your matchup and the league scores are the best start on the site. The three lists under them are on other pages. |
| [My Page](https://gavinpastreich.github.io/dynasty-puck/staging/#/mypage) | Can I build my own page? | Keep (your call) | Every block on it is a copy from another page, but a manager may already have built one, and it is only saved on their own phone. |
| [League Feed](https://gavinpastreich.github.io/dynasty-puck/staging/#/feed) | What happened in the league? | Keep, takes in Transactions | Trades, adds, drops, line moves and results on one timeline. |
| **My Team** | | | |
| [Team Hub](https://gavinpastreich.github.io/dynasty-puck/staging/#/team) | How is my team set up, this week and this season? | Keep, trim | The main page for a manager. Five of its cards could go (see the next list). |
| [Weekly Calendar](https://gavinpastreich.github.io/dynasty-puck/staging/#/calendar) | Which of my players play on which day? | Keep | Every player against every day of the week, so you see the empty days. |
| [Contracts & Cap](https://gavinpastreich.github.io/dynasty-puck/staging/#/cap) | Who earns what, and how much space does each team have? | Keep, trim | Its "Next summer" view asks the same questions as the Offseason Planner. |
| [Offseason Planner](https://gavinpastreich.github.io/dynasty-puck/staging/#/offseason) | Who do I keep next summer, and what does that cost? | Keep, takes in two pages | The one place for next summer. |
| [Auction War Room](https://gavinpastreich.github.io/dynasty-puck/staging/#/auction) | What will players cost, and what can I bid? | **Merge into Offseason Planner** (done on staging) | Its budgets and player list repeat two cards there, and the new auction room does its "mark sold" job. |
| [Signing Sim](https://gavinpastreich.github.io/dynasty-puck/staging/#/signing) | What do a signing and a drop do to my cap and categories? | **Merge into Offseason Planner** (done on staging) | You asked for this one, so it stays as a view there. The before-and-after category ranks are the part nothing else has. |
| [Alerts](https://gavinpastreich.github.io/dynasty-puck/staging/#/alerts) | How do I get reminders on my phone or by email? | Keep | Set it up once, then leave it. |
| **This Week** | | | |
| [Live Scoreboard](https://gavinpastreich.github.io/dynasty-puck/staging/#/live) | What is the score right now? | Keep | Scores and chances for every matchup while games are on. |
| [Weekly Matchup](https://gavinpastreich.github.io/dynasty-puck/staging/#/matchup) | Will I win this week, and in which categories? | Keep, takes in Opponent Scouting | One page for one matchup. |
| [Opponent Scouting](https://gavinpastreich.github.io/dynasty-puck/staging/#/scout) | How do I beat this opponent? | **Merge into Weekly Matchup** (done on staging) | Both pages list your chances in all 15 categories and both lineups. For week 14 they opened on 76% and 81%, because they start different lineups. |
| [Category Outlook](https://gavinpastreich.github.io/dynasty-puck/staging/#/outlook) | Where is each team strong next week? | **Merge into Category Insights** (done on staging) | The same team-by-category grid, for one week. |
| [Pickup Planner](https://gavinpastreich.github.io/dynasty-puck/staging/#/pickup) | Which free agent helps me most this week? | Keep | It tries each free agent on your roster against your next opponent. No other list does. |
| [Season Grid](https://gavinpastreich.github.io/dynasty-puck/staging/#/fixtures) | Who plays whom, all season? | Keep | The whole season on one screen and a half. |
| [Schedule Tools](https://gavinpastreich.github.io/dynasty-puck/staging/#/schedule) | How many games do NHL teams have each week? | Keep, trim | NHL games, the goalie planner and what opponents give up are useful. The other two of its five tabs are not (see the next list). |
| [NHL Standings](https://gavinpastreich.github.io/dynasty-puck/staging/#/nhlteams) | How are the real NHL teams doing? | **Drop** (done on staging) | Any hockey app shows this. The one fantasy part, what each team gives up, is already in Schedule Tools. |
| [Weekly Preview](https://gavinpastreich.github.io/dynasty-puck/staging/#/preview) | What should I know about next week's matchups? | **Merge with The Weekly** (done on staging) | One page: past weeks show the recap, coming weeks show the preview. |
| [The Weekly](https://gavinpastreich.github.io/dynasty-puck/staging/#/weekly) | What happened last week? | Keep, takes in Weekly Preview | A readable recap that can be shared in the chat. |
| **Players** | | | |
| [Players](https://gavinpastreich.github.io/dynasty-puck/staging/#/players) | Where do I find any player? | Keep | The main list. Sorting it already gives most of the Leaderboards. |
| [Compare](https://gavinpastreich.github.io/dynasty-puck/staging/#/compare) | Which of these players is better? | Keep | Short, and does one job. |
| [Free Agents](https://gavinpastreich.github.io/dynasty-puck/staging/#/fa) | Who is available? | Keep | The full list with filters. |
| [Player Rater](https://gavinpastreich.github.io/dynasty-puck/staging/#/rater) | Who has been best so far this season? | Keep | The only ranking by what players have really done. |
| [Leaderboards](https://gavinpastreich.github.io/dynasty-puck/staging/#/leaders) | Who tops each list? | **Drop** (done on staging) | Each list is the Players table sorted another way. The top five best contracts are the same five as on Awards. |
| [Hot & Cold](https://gavinpastreich.github.io/dynasty-puck/staging/#/form) | Who is playing above or below normal lately? | Keep, trim hard | More than nine phone screens in ten cards. The page says itself that the last two weeks predict the next one no better than the season projection. |
| [Ice Time](https://gavinpastreich.github.io/dynasty-puck/staging/#/usage) | Who is getting more minutes? | **Merge into Line & PP Changes** (done on staging) | Both answer "whose role is growing?". |
| [Breakout Watch](https://gavinpastreich.github.io/dynasty-puck/staging/#/breakout) | Which young players are about to take off? | Keep | A list you can trade from. Its score has not been tested against real results, and it would be fair to say so on the page. |
| [Buy Low / Sell High](https://gavinpastreich.github.io/dynasty-puck/staging/#/luck) | Who has been lucky or unlucky? | Keep, takes in Shot Quality | Short lists you can act on. |
| [Shot Quality](https://gavinpastreich.github.io/dynasty-puck/staging/#/shots) | Who gets good scoring chances? | **Merge into Buy Low / Sell High** (done on staging) | Its main lists, "Scoring above their chances" and "Due for goals", ask the same question. The page says itself that the Buy Low method predicted the next season better. |
| [Injuries & Depth](https://gavinpastreich.github.io/dynasty-puck/staging/#/injuries) | Who is hurt? | Keep | Needed before every lineup lock. |
| [Line & PP Changes](https://gavinpastreich.github.io/dynasty-puck/staging/#/lines) | Who moved up or down a line last night? | Keep, takes in Ice Time | The earliest sign that a role is changing. |
| [NHL Team Stacks](https://gavinpastreich.github.io/dynasty-puck/staging/#/stacks) | Which NHL clubs does each fantasy team lean on? | **Drop** (done on staging) | Interesting once. I could not find a decision it changes. |
| **Trades** | | | |
| [Trade Machine](https://gavinpastreich.github.io/dynasty-puck/staging/#/trade) | Is this trade fair, and what does it do to my team? | Keep | One of the main reasons to open the site. |
| [Trade Finder](https://gavinpastreich.github.io/dynasty-puck/staging/#/finder) | Who should I call? | Keep | It starts where the Trade Machine cannot: with no trade in mind. |
| [Trade Value Chart](https://gavinpastreich.github.io/dynasty-puck/staging/#/values) | What is everybody worth? | Keep | One scale for players and picks. |
| [Market Movers](https://gavinpastreich.github.io/dynasty-puck/staging/#/movers) | Whose value went up or down? | Keep, trim | The risers and fallers are useful. The team list repeats the chart above it. |
| [Market Check](https://gavinpastreich.github.io/dynasty-puck/staging/#/adp) | Do other leagues rate him differently? | **Drop** (done on staging) | It compares with other leagues' draft positions from before the season. The page itself says part of the gap is just the season so far. The line on the player page stays. |
| [Trade History](https://gavinpastreich.github.io/dynasty-puck/staging/#/history) | Who won past trades? | Keep, trim | The scoreboard and the trades are the good part. Three cards repeat other pages or lead nowhere. |
| [Transactions](https://gavinpastreich.github.io/dynasty-puck/staging/#/moves) | Who added and dropped whom? | **Merge into League Feed** (done on staging) | The feed already lists the same moves. "Best pickups" and "The ones that got away" would move over. |
| [Draft Picks](https://gavinpastreich.github.io/dynasty-puck/staging/#/picks) | Who owns which pick, and what is it worth? | Keep, takes in Draft Race | The full pick table for three years. |
| [Trade Deadline](https://gavinpastreich.github.io/dynasty-puck/staging/#/deadline) | Who is buying and selling before the deadline? | Keep, in season only | Trades made after January 29 wait for the offseason, so the page has nothing to do then. |
| **League** | | | |
| [Standings](https://gavinpastreich.github.io/dynasty-puck/staging/#/standings) | Where does everybody stand? | Keep, trim | The two division tables show the same teams a second time. |
| [Playoff Race](https://gavinpastreich.github.io/dynasty-puck/staging/#/race) | Whose results help me this week? | Keep, takes in Scenario Builder | "Who to cheer for" is something no other page or app gives you. |
| [Playoff Picture](https://gavinpastreich.github.io/dynasty-puck/staging/#/playoffs) | Who gets in, and who plays whom? | Keep, takes in Season Sim | The bracket plus every team's chances round by round. |
| [Rankings Hub](https://gavinpastreich.github.io/dynasty-puck/staging/#/rankings) | Who is really the best team? | **Merge into Power Rankings** (done on staging) | One table made from the other rankings. It belongs on top of them. |
| [Power Rankings](https://gavinpastreich.github.io/dynasty-puck/staging/#/power) | Who is the best team right now, and why? | Keep, takes in two pages | The version with a sentence about each team, ready for the chat. |
| [Elo & Luck](https://gavinpastreich.github.io/dynasty-puck/staging/#/elo) | Who is the best team by results only? | **Merge into Power Rankings** (done on staging) | A third ranking in nearly the same order. It called 50 of 70 matchups (71%), about the same as the site's own odds (56 of 77, 73%). The schedule luck table moves over. |
| [Rivalries](https://gavinpastreich.github.io/dynasty-puck/staging/#/rivals) | Which teams do I always beat, or never beat? | Keep, takes in Tale of the Tape | Fun, and quick to read. |
| [Tale of the Tape](https://gavinpastreich.github.io/dynasty-puck/staging/#/tape) | How do two teams compare? | **Merge into Rivalries** (done on staging) | Both list the real meetings between two teams. |
| [Record Book](https://gavinpastreich.github.io/dynasty-puck/staging/#/records) | What are the season's records? | Keep, takes in two pages | Home for everything that is just for bragging. |
| [Trophy Case](https://gavinpastreich.github.io/dynasty-puck/staging/#/trophies) | Which badges has my team earned? | **Merge into Record Book** (done on staging) | Several badges are the same records as in the Record Book, and your own badges are already on the Team Hub. |
| [Awards & Wrapped](https://gavinpastreich.github.io/dynasty-puck/staging/#/awards) | Who wins the season awards? | **Merge into Record Book** (done on staging) | Four of its cards are on other pages with the same or a competing answer. The season review only means something at the end. |
| [GM Report Cards](https://gavinpastreich.github.io/dynasty-puck/staging/#/grades) | How good a manager am I? | Keep | Short, and people will argue about it. |
| [Category Insights](https://gavinpastreich.github.io/dynasty-puck/staging/#/cats) | Where am I weak, and who can help? | Keep, takes in Category Outlook | The best page for finding a trade partner. |
| [Contention Windows](https://gavinpastreich.github.io/dynasty-puck/staging/#/windows) | Should I buy or sell? | Keep, trim | The table answers it. The long list under it does not change the answer. |
| **Models** | | | |
| [Season Sim](https://gavinpastreich.github.io/dynasty-puck/staging/#/season) | What are the playoff chances? | **Merge into Playoff Picture** (done on staging) | The same chances as on Standings and Playoff Picture. The "run it again with other settings" part would move over. |
| [Scenario Builder](https://gavinpastreich.github.io/dynasty-puck/staging/#/scenarios) | What if these teams win? | **Merge into Playoff Race** (done on staging) | It fits right under "Who to cheer for". |
| [Title Path](https://gavinpastreich.github.io/dynasty-puck/staging/#/path) | Which one player would help me most? | **Merge into Trade Deadline** (done on staging) | A deadline question. It took about 20 seconds to run when I tried it. |
| [Punt Planner](https://gavinpastreich.github.io/dynasty-puck/staging/#/punt) | Should I give up on a category? | **Drop** (done on staging) | In our standings every category counts the same. I checked all 14 teams: ignoring one category gains at most about 0.1 category wins in a whole season. |
| [Aging Curves](https://gavinpastreich.github.io/dynasty-puck/staging/#/aging) | When do players decline? | Keep, trim, move to About | Good background for long deals, not something to open every week. |
| [Model Scorecard](https://gavinpastreich.github.io/dynasty-puck/staging/#/scorecard) | How often is the site right? | Keep, trim, move to About | This is what earns the numbers their trust. |
| **Prospects** | | | |
| [Prospect Radar](https://gavinpastreich.github.io/dynasty-puck/staging/#/radar) | Which prospects are rising? | Keep | The place for news and stats on prospects. |
| [Prospects & MNR](https://gavinpastreich.github.io/dynasty-puck/staging/#/prospects) | Who is close to graduating? | Keep | It decides real contract money. |
| [Draft Center](https://gavinpastreich.github.io/dynasty-puck/staging/#/draft) | Who is in the next draft class? | Keep, trim | You asked for the boards through 2029, so they stay. "Fallers" includes players who only dropped off a list. |
| [Mock Draft](https://gavinpastreich.github.io/dynasty-puck/staging/#/mock) | What would I get with my picks? | Keep, in season only | Good fun in the spring, nothing to do in December. |
| [Draft Race](https://gavinpastreich.github.io/dynasty-puck/staging/#/draftrace) | Who gets the top picks? | **Merge into Draft Picks** (done on staging) | Both show the expected spot, the owner and the value of the same picks. |
| [World Juniors](https://gavinpastreich.github.io/dynasty-puck/staging/#/wjc) | Which of our prospects are playing, and when? | Keep, in season only | Great for a few weeks a year, but the longest page in the menu (more than nine phone screens). |
| **About** | | | |
| [Start Here](https://gavinpastreich.github.io/dynasty-puck/staging/#/tour) | What is all this? | Keep | It gets shorter by itself when pages go. |
| [Rules & Methods](https://gavinpastreich.github.io/dynasty-puck/staging/#/rules) | What are the rules, and where do the numbers come from? | Keep | Needed when somebody asks "why?". |
| [Data & Updates](https://gavinpastreich.github.io/dynasty-puck/staging/#/data) | How fresh is this, and what is new? | Keep, trim | Four cards on it are tools for the commissioner. |
| [Commissioner Checks](https://gavinpastreich.github.io/dynasty-puck/staging/#/commish) | Is anything in the league wrong? | Keep | Takes the commissioner's tools from Data & Updates. |

A player's own page (you reach it by tapping a name) stays. It is the longest page of all, more than 11 phone screens, so the
last few cards could start closed: "Plays like" and the two "History" cards.

## Cards I'd remove

These are on pages that stay, or that would move into one that stays. They are gone on staging where the row says so (all in
the commit "The cards that repeat another page are gone", which can be undone; "Which categories come together" also comes back
with its line in `index.html`). Four things stayed in a smaller form: the starter games by week are a closed block on the Season
Grid (weeks still to come only), the point streaks are a column in the Hot & Cold table, the division tables are a filter on the
Standings, and the commissioner's tools are a closed block on Commissioner Checks.

| Page | Card | Why |
|---|---|---|
| Dashboard | Dynasty power & projected standings | Standings and Power Rankings show both. (Done on staging.) |
| Dashboard | Top free agents | It does not look at your team. The Pickup Planner does. (Done on staging.) |
| Dashboard | More around the league | A list of links the menu already has. (Done on staging.) |
| Team Hub | Category strategy (punt check) | For all 14 teams the answer is "don't". (Done on staging.) |
| Team Hub | Luck check | The same players as "Sell high on your roster" on Buy Low / Sell High. (Done on staging.) |
| Team Hub | Complementary trade partners | The same teams as "Best trade partners" on Category Insights. (Done on staging.) |
| Team Hub | Free-agent targets | One more list of free agents. (Done on staging.) |
| Team Hub | Cap by season | The same chart is on Contracts & Cap and in the Offseason Planner. (Done on staging.) |
| Contracts & Cap | The whole "Next summer" view | The Offseason Planner has the decisions, the ending contracts and the auction prices. The bid-to-years table would move there. (Done on staging.) |
| Offseason Planner | 2027-28 cap outlook, 2027 UFA auction preview | The War Room's budgets and player list are fuller versions of both. (Done on staging.) |
| Auction War Room | "Mark sold" | The new auction room keeps track of sales. (Done on staging.) |
| Weekly Matchup | All matchups this week | The Weekly Preview and the Season Grid list them too. (Done on staging.) |
| Weekly Preview | Waiver watch | One more list of free agents. (Done on staging.) |
| Schedule Tools | Best pickups by week | The Pickup Planner does this with your own roster. (Done on staging.) |
| Schedule Tools | Fantasy schedule strength | It counts the whole season, so also the weeks that are over. (Done on staging.) |
| Hot & Cold | Hot free agents, Free agents on a roll, Point streaks, Goal droughts, Your skaters | "Hottest", "Coldest", "Your roster" and the full table are enough. (Done on staging.) |
| Market Movers | Team value (the list) | The chart right above it shows the same teams. (Done on staging.) |
| Trade History | Fantrax roster log | The same moves as in the League Feed. (Done on staging.) |
| Trade History | What the history says | The Trade Machine says it, next to the trade you are making. (Done on staging.) |
| Trade History | Who trades with whom | Nice to look at, nothing to do with it. (Done on staging.) |
| Standings | East and West division tables | The same teams as in the table above. A division column is enough. (Done on staging.) |
| Rivalries | The standings race | The same chart is on Standings. (Done on staging.) |
| Awards | MVP race, Contract, Trade and Pickup of the year, Luck meter | The Record Book, Players, Trade History, Transactions and GM Report Cards cover them. The site now names two different MVP lists. (Done on staging.) |
| Category Insights | Which categories come together | Interesting, but it does not help you pick a player. (Done on staging.) |
| Contention Windows | Dynasty range | Two phone screens that don't change the buy-or-sell answer. (Done on staging.) |
| Model Scorecard | The two cards with this week's and next week's calls | The Live Scoreboard and the Weekly Preview show those chances. (Done on staging.) |
| Draft Center | "Fallers" who only dropped off a list | They did not really fall. (Done on staging.) |
| Draft Race | What a win costs | It is about losing on purpose. I'd rather not point managers there. (Done on staging.) |
| Data & Updates | Drop Fantrax files, Paste the schedule, Export, Full rebuild | Tools for the commissioner. They fit on Commissioner Checks. (Done on staging.) |

## Show only in season

The pages stay on the site and their links keep working. They would just leave the menu when there is nothing to do.

Done on staging. The dates come from the league's weeks, the trade deadline and the tournament's days, so nobody has to switch
anything. Two small differences: the playoff-week tables are closed blocks until the week of the trade deadline, not gone (you
may want them for a trade), and the Mock Draft stays until the site moves to the new season, because there is no draft date in
the settings. All in one function, `DP.inSeason` in `assets/js/app.js`: take a line out to show a page all year.

| What | Show it |
|---|---|
| Trade Deadline (with Title Path) | From the start of the season until the deadline, January 29, 2027 |
| World Juniors | From two weeks before the tournament until a few days after it (December 26 to January 5) |
| Mock Draft | From the end of our playoffs until the league draft |
| Auction plan (once the War Room) inside the Offseason Planner | All year: it is one button on a page you open for next summer anyway, and the prices matter for trades now |
| Playoff-week schedule, and your players in those weeks (Playoff Picture) | From about February. They take almost four phone screens now, three months early. |
| Team Wrapped and the season awards | Now the first tab of the Record Book, all season: "The season so far", a story in cards that each make a picture. The final table, the playoffs and the champion join by themselves, and the Record Book opens on it once when the regular season ends |

## Your call

- **My Page.** I'd keep it for now. If nobody in the league has built one, it can go: it only repeats other pages.
- **Signing Sim.** You asked for it by name, so I'd move it, not drop it.
- **Trophy Case and Awards.** Pure fun. If the league likes them, they can stay as they are.
- **Punt Planner.** My check looked at lineups only. If someone really plans trades that way, the Trade Finder keeps a small
  version of it.
