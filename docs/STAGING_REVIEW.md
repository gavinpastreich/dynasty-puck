# The new site: what changed, and your yes

**What to do now**

1. Open the preview on your phone: https://gavinpastreich.github.io/dynasty-puck/staging/ (or look through the pictures of old and new side by side:
   [`BEFORE_AND_AFTER.pdf`](BEFORE_AND_AFTER.pdf)).
2. Read the first list below: what nobody will find any more.
3. Tell Claude **"Follow docs/GO_LIVE.md. Yes, put the new site live on December 30."**, or name what you want back first. How it's done, and undone: [`GO_LIVE.md`](GO_LIVE.md).

Your yes also covers six changes to the player values and odds, each tested first: [`MODEL_CHANGES.md`](MODEL_CHANGES.md) has them on two pages, and you can leave any of them out.
**The preview shows only half of them:** the other three come with the first nightly refresh after the switch, and move a few players a lot (Schaefer up, Martone down).

The live site hasn't changed. The new one has 30 pages in the menu instead of 69, and three of them only show in their season (29 today: Mock Draft comes after our playoffs). **Every old link, favorite,
phone-bar button and My Page block opens the right place.**

## What is nowhere on the site any more

- **Leaderboards**: the top-10 list for each statistic. Players sorts by any column, and has short lists (most WAR, best and worst contracts, closest to graduating).
- **NHL Standings** with the NHL teams' own stats, and **NHL Team Stacks**.
- **Punt Planner**: which categories to give up. In our standings that gains about 0.1 category wins in a whole season; the Trade Finder has a small version.
- **Market Check**: the whole list next to other leagues' drafts. Each player's page has his own line.
- **War Room**: "Mark sold". The auction room does it.
- **Transactions**: how active each GM is. **Trade History** (Past trades now): who trades with whom.
- **Draft Race**: "Who holds the tickets" and "What a win costs" (it's about losing on purpose).
- **Awards**: contract, trade and pickup of the year, and the luck list.
- **Category Insights**: which categories come together. **Schedule**: strength of schedule for the whole season.

The other cards that went repeated something another page still shows.

## The five biggest changes

1. **One home for the playoff chances.** They were on six pages. Season Sim, Scenario Builder and Title Path are now part of the pages where the question
   comes up.
2. **One page for your next matchup.** Weekly Matchup and Opponent Scouting gave two different chances for the same week (76% and 81%), because they started
   different lineups.
3. **One power ranking instead of three.**
4. **One place for next summer**, the Offseason Planner: who to keep, what is left to spend, the auction.
5. **Fewer lists of free agents.** At least twelve pages had one, and three of them put a different player first on the same day.

## Where each page went, and how to get one back

**Say so before the new site goes live.** A page that was **put away** comes back with one line: its file is in `assets/js/parked/`, and `index.html` lists the lines. A
page that was **joined** to another has to be fitted in by hand from before the commit named here: a few hours of Claude's work, not one line.

| Page | Where it is now | To get it back |
|---|---|---|
| NHL Team Stacks | Put away; the link opens Schedule | `parked/stacks.js` |
| Leaderboards | Put away; the link opens Players | `parked/leaders.js` |
| NHL Standings | Put away; the link opens "What each team gives up" on Schedule, "Opponents" | `parked/nhlteams.js` |
| Market Check | Put away; the link opens Trade Values | `parked/adp.js` |
| Punt Planner | Put away; the link opens your team on Category Insights | `parked/punt.js` |
| Shot Quality | Buy or Sell, "Buy low, sell high", and the player pages | `parked/shots.js` |
| "Which categories come together" (a card) | Put away | `parked/catmap.js` |
| Season Sim | Standings, "Playoff odds", the closed block "Run it again with other settings" | joined in `14c3d01` |
| Scenario Builder | Standings, "This week's race", "What if these teams win?" | `14c3d01` |
| Title Path | Trade Deadline, "Which one player would help most?" | `14c3d01` |
| Opponent Scouting | Weekly Matchup, "Lineup to beat ..." and their season so far | `7c71256` |
| Rankings Hub | Power Rankings, "Every ranking side by side" | `d12c660` |
| Elo & Luck | Power Rankings, "Schedule luck"; the Elo ratings are a My Page block | `d12c660` |
| Category Outlook | Category Insights, "Next week" | `1fffa7b` |
| Draft Race | Draft Picks, "Who gets the top picks?" | `61cf180` |
| Tale of the Tape | League History, "Rivalries" | `7fa0a50` |
| Trophy Case | League History, "This season", the closed block with the badges | `ee80f55` |
| Awards & Wrapped | League History, "This season" | `ee80f55` |
| Ice Time | Injuries & Lines, "Ice time" | `b5dda1a` |
| Transactions | League Feed, "Pickups & drops" | `0796812` |
| Weekly Preview | The Weekly: a week not yet played opens as the preview | `0796812` |
| Auction War Room | Offseason Planner, "Auction plan" | `3794a41` |
| Signing Sim | Offseason Planner, "Signing Sim", with the plans you had saved | `3794a41` |
| Contracts & Cap, "Next summer" | Offseason Planner, "Decisions", "Auction plan" and "League" | `3794a41` |

## Inside the pages (second round)

Fifty pages was the first round. (The names here are from then; the third round, below, has the new ones.) In the second one every page was measured on a phone and the longest ones read card by card: what do you decide with this, and
is it on the page already? The 15 longest pages are **a third shorter on a phone** (32% on average). On a computer the pages look almost as before: "closed" below means
closed on a phone until you tap it. Its line says what is inside or gives the answer, it stays open once you have opened it, and every old link still opens the card it names.

| Page | What went, closed or got shorter | Where to find it now | Phone screens |
|---|---|---|---|
| Rules & Methods | Every rule but "A week" is closed, with the rule itself in its line | Tap the rule, or its button on top | 6.9 → 2.5 |
| Start Here | Steps 2 to 7 are closed, with the pages they are about | Tap the step | 5.1 → 2.3 |
| Team Hub | "Roster by slot" and "IR slots and the cap" are closed | Who to start and who can come off IR is on top, under "What needs me today" | 5.7 → 3.2 |
| Market Movers | "Team value through the season" and "Everyone" are closed | Same page | 5.5 → 3.1 |
| Breakout Watch | 15 and 10 players to start with (was 25); the formula is one line you can open | "Show more"; "How the signal adds up" | 4.4 → 2.6 |
| Aging Curves | "Every category" and "Age drift" are closed; the method is one line you can open | Same page | 4.5 → 2.8 |
| World Juniors | "Everyone young enough" is closed | Your own prospects are on top | 4.4 → 2.7 |
| Hot & Cold | The blue box is one line; "Everyone" is closed | Same page | 5.0 → 3.1 |
| Model Scorecard | "Calibration" is closed; every call starts with 7 rows | "Show more"; "How the calls are made and scored" | 4.1 → 2.6 |
| Buy Low / Sell High | Three names in each list instead of five; the notes are one line you can open | "Show all"; "What gets a flag, and what the columns mean" | 4.5 → 3.1 |
| Prospect Radar | The four counts on top are gone; "Hot hands" and "Latest headlines" are closed | Rostered and unowned: the first sentence. In the NHL now: Prospects & MNR. Moves and headlines: the lists themselves | 4.4 → 3.0 |
| Draft Center | The four tiles are gone; the class starts with 15 names | Risers and Fallers right under it, the top scorer by sorting NHLe, headlines on the News wire | 5.1 → 3.8 |
| Pickup Planner | The table starts with 12 free agents | "Show more" | 4.4 → 3.3 |
| The Weekly | "Standings after the week" is closed, with the leader and your place | Same page | 4.3 → 3.3 |
| Commissioner Checks | The six tiles are gone; notes nobody has to act on wait behind "Show all" | Each count is in the line of its own card | 4.1 → 3.5 |
| Contracts & Cap | "Salary vs value" is closed | Same page | 3.6 → 3.1 |
| Settings | "Take it with you" is closed | Same page | 5.0 → 4.4 |
| Player page, a prospect | "Past prospects like him" is closed, with how many made it; the development table is one line you can open | Same page | 8.9 → 7.8 |
| Player page, a skater | "Development curve" is closed once somebody isn't a prospect any more, with the verdict | Same page | 6.8 → 6.1 |
| Trade Machine, with a deal | "Impact by team", "Multi-year cap impact", "Who wins when?" and "How this league values things" are closed | The answer is in "In short", on top | |
| Dashboard | The power rank stood there twice | The tile under your team | 3.8 → 3.6 |
| Every page | The foot is one line and two buttons (was a paragraph) | "methods" and "data" | |

Looked at and left as they are: Weekly Matchup, Live, Playoff Picture, Trade Deadline, a goalie's page.

## What is too much, and what is too little (third round)

You asked which tools aren't needed, so every page and card was held against our own year: lineups lock on Monday, 15 categories, the cap with contracts, IR and
Minors slots, prospects who graduate, the deadline at the end of January, the calls in summer, the auction and the rookie draft. Fantrax already has rosters,
standings, player statistics, the list of moves and the trade offers. A page here has to answer something Fantrax can't: who to start against this opponent, what a
player costs in three years, whether a trade is fair, how the season ends.

**The menu went from 51 pages to 30 for the site, and from 12 to 2 for the auction room until somebody signs in or starts a practice** (then 7 for a manager, 6 once the contract
calls are closed, and one more for the commissioner).
Three of the 30 are only there in their season; a page of your own adds one. Nothing gets longer:
pages that answer the same question share one name in the menu and one row of buttons, and each button shows one of them. Every old link, favorite and phone-bar
button opens the right one. Giving a page its own place in the menu again is a small change in one file; what is Gone can be brought back from the site's history. **A ✓ below: changed, and done.**

- **Stays**: a page of its own.
- **Joins**: a button on the page named there, or a part of it.
- **Out of the menu**: still there by its link, the search and a favorite.
- **Gone**: taken out, because something else says it.

| Page now | Who needs it, and when | Verdict | On the page: what goes (the rest stays) |
|---|---|---|---|
| **HOME** | | | |
| Dashboard | Everybody, every visit: what needs me today | **Stays** | |
| League Feed | After a few days away: what happened | **Stays** | |
| My Page | Whoever built one; it only repeats other pages | ✓ **Out of the menu** until you build one (from Settings) | |
| **MY TEAM** | | | |
| Team Hub | Weekly, before the lock | ✓ **Stays** | Gone: its small playoff odds chart (Standings has it). New, closed: what age does to your veterans next season, from Aging Curves |
| Contracts & Cap | Before a trade or a pickup, and in summer | ✓ **Stays**, with "Make room" (below) | Gone: "Salary vs value" (Players lists the best and worst contracts). Closed: the contract option calculator (the Offseason Planner has the options for your own players) |
| Offseason Planner | From January: who to keep, what is left to spend | **Stays** | |
| Weekly Calendar | Thursday to Sunday: which nights my players play | ✓ **Joins** Schedule, as its first button | |
| Alerts | Once, to switch them on | ✓ **Joins** Settings | Gone from Settings: its card that only led to Alerts |
| **THIS WEEK** | | | |
| Live Scoreboard | Game nights | **Stays** | |
| Weekly Matchup | Before the lock: who to start against this opponent | ✓ **Stays** | A link to all the meetings of the two teams |
| Pickup Planner | Weekly: who helps me next week, and who makes room | ✓ **Stays**, called Free Agents, "For next week" | |
| Free Agents | A few times a season: who is worth keeping | ✓ **Joins** it, "For good" | Once no lineup can be set any more this season, the menu opens this one |
| Schedule Tools | Before a pickup, above all goalies | ✓ **Stays**, called Schedule. Buttons: My week, NHL games, Goalies, Opponents, The league's season | |
| Season Grid | Rarely: who plays whom, and how likely each win is | ✓ **Joins** Schedule | |
| The Weekly | Mondays, for the chat | **Stays** | |
| **PLAYERS** | | | |
| Players | Any time | ✓ **Stays** | Buttons: All players, Best so far, Compare |
| Player Rater | Who has really produced so far | ✓ **Joins** Players, as "Best so far" | |
| Compare | A pickup or a trade between two names | ✓ **Joins** Players | |
| Hot & Cold | Weekly: who on my team is off his usual level | ✓ **Joins** Buy or Sell, as its first button | Gone: "Do streaks carry on?" (one sentence in the intro). "Everyone" is closed on a computer too |
| Buy Low / Sell High | Before a trade: is it luck? | ✓ **Stays**, called Buy or Sell | Buttons: Hot & cold, Buy low, sell high, Breakouts |
| Breakout Watch | Before a trade or a pickup, for the young ones | ✓ **Joins** Buy or Sell | Gone: the second list (each player's page says it) |
| Injuries & Depth | Before the lock | ✓ **Stays**, called Injuries & Lines | Buttons: Injuries, Line changes, Ice time |
| Lines & Ice Time | Before a pickup: who got a bigger role | ✓ **Joins** it | Gone: "Free agents moving up" (Free Agents has "on the rise") |
| A player's page | Any time | ✓ **Stays** | Gone: "Plays like" ("seasons like his" says what happened next) |
| **TRADES** | | | |
| Trade Machine | Is this deal fair, for both | **Stays** | |
| Trade Finder | Who to call | **Stays** | |
| Trade Value Chart | What is he worth | ✓ **Stays**, called Trade Values. Buttons: Values, What moved, Past trades | |
| Market Movers | Whose value moved, and why | ✓ **Joins** Trade Values, "What moved" | Gone: "Everyone" (Trade Values has a "30 days" column instead; what moved can show your team only) |
| Draft Picks | Before a trade with picks in it | ✓ **Stays** | The curve is closed on a computer too |
| Trade History | For talk, and to see what a player like him cost | ✓ **Joins** Trade Values, "Past trades" (not League History: it is used to see what a player like him cost), with a link from Trade Machine | |
| Trade Deadline | January | **Stays**, in season | |
| **LEAGUE** | | | |
| Standings | Weekly | ✓ **Stays**. Buttons: Table, This week's race, Playoff odds | |
| Playoff Race | February and March: who to cheer for | ✓ **Joins** Standings | "What if these teams win?" is closed, and worked out only when somebody opens it |
| Playoff Picture | From January | ✓ **Joins** Standings | |
| Power Rankings | Mondays, for the chat | ✓ **Stays**. Buttons: Ranking, This year or later | |
| Contention Windows | Before the deadline and in summer: buy or build | ✓ **Joins** Power Rankings, "This year or later" | |
| Category Insights | Before a trade: what my team lacks | ✓ **Stays** | One row of buttons, and what the numbers go by is a list |
| Record Book | For fun | ✓ **Stays**, called League History. Buttons: This season, Records, Rivalries, Report cards | Its six buttons became two; the kind of record is a list; badges are closed in "This season" |
| Rivalries | The week you play them | ✓ **Joins** League History; Weekly Matchup links to your pair | Who has whose number is a closed card above the two teams (it was a second button) |
| GM Report Cards | A few times a season, for fun | ✓ **Joins** League History, "Report cards" | |
| **PROSPECTS** | | | |
| Prospect Radar | Weekly for whoever builds | ✓ **Stays**, called Prospects. Buttons: Stock watch, Rankings, Graduation, Teams, News, Watchlist | |
| Prospects & MNR | Before a call-up: when does he graduate | ✓ **Joins** it, as Graduation and Teams | |
| Draft Center | From spring until the rookie draft | ✓ **Stays** | Seven buttons become five: the two later classes share one, and so do the NHL draft and our own past drafts |
| World Juniors | Two weeks a year | **Stays**, in season | |
| Mock Draft | After our playoffs | **Stays**, in season | |
| **ABOUT** | | | |
| Start Here | New managers, and anybody who is lost | ✓ **Stays**, with the league's year (below) | Its steps follow the shorter menu, 25 pages instead of 33. "If you knew the site before the new menu" goes a month after somebody first sees the new site, and whoever never knew the old one doesn't get it |
| Settings | Once | ✓ **Stays**, called Settings & Alerts | New: the way to a page of your own |
| Rules & Methods | When a rule is in doubt | ✓ **Stays**. Buttons: League rules, How the numbers are made, Data & updates, How good are the odds?, Aging curves | "Data sources" is a closed card on Data & updates |
| Data & Updates | How old are the numbers | ✓ **Joins** Rules & Methods; the foot of every page links to it | |
| Model Scorecard | Twice a season: can I trust the odds | ✓ **Joins** Rules & Methods as "How good are the odds?" | |
| Aging Curves | Once | ✓ **Joins** Rules & Methods | Gone: the table of your veterans (Team Hub has it, closed) |
| Commissioner Checks | The commissioner, weekly | ✓ **Stays**, last in the menu | |
| **AUCTION ROOM** | | | |
| Room | Auction nights | ✓ **Stays**. Like every page of this part but My plan and the last one, in the menu once you have signed in or started a practice: before that it only says how to | |
| My plan | The weeks before, and while it runs | **Stays** | |
| Contract calls | Before the room opens | ✓ in the menu until the calls are closed | |
| Market | While it runs: who can still pay | **Stays** | |
| Teams & cap | While it runs: my cap season by season | **Stays** | |
| Results | While it runs and after it | ✓ one page with the buttons Who won whom, How it went, Every bid | |
| How it went, Bid history | After it; or when a bid is in doubt | ✓ joined Results, at the addresses they had | |
| Auction rules | The first night | **Stays** (without an auction it has nothing to show either: our own rules are on Rules & Methods) | |
| Board for a TV | One screen in one house | ✓ out of the menu, a button under the players in the Room | |
| Commissioner | The commissioner | ✓ in the menu only for the commissioner | |
| Sign in & setup | Once, and to practise | ✓ Called **Practice & sign in**, and with My plan all there is until somebody signs in. After that your team's name in the bar and My team in the Room lead there | |

**Too little.** Four things our year needs that were missing or thin; all of them use numbers the site already had. (A fifth is on the Team Hub: "New to this team?", a manager's new team on one card.)

| When | What was missing | What is there now |
|---|---|---|
| A cap crunch (**built**) | The site said "clear $2.3M of cap first" and stopped there | **Make room**, on Contracts & Cap: type or tap the amount, get the cheapest ways to free it (IR, a drop with its dead cap in every season, a trade to a team with room), and what each costs you. Free Agents and "Try a lineup" did this only to fit in a free agent |
| A prospect is close to 84 games (**built**) | When he graduates was there; whether to call him up wasn't | **Call him up or keep him down**, on Prospects: what he adds to next week's lineup, against what you give up when he can't go back down |
| All year (**built**) | Each date was on a page of its own, and no page had the whole year | **The league's year**, on Start Here, with the next date on the Dashboard: what is due, when, and the page for it. The auction, the contract calls and the rookie draft say "no date set yet" until the commissioner puts them into the settings file (`dates`): one with "auction", "calls" or "draft" in its name takes that place |
| The rookie draft (**built**) | The odds were in Mock Draft, which needs a run first | **Your picks**, on top of the Draft Center: each pick you own, what it is worth, and who is likely still there |

## Only in season

These leave the menu when there is nothing to do on them; their links keep working, and nobody has to switch anything.

| Page | In the menu |
|---|---|
| Trade Deadline | From the start of the season until the deadline, January 29, 2027 |
| World Juniors | From two weeks before the tournament until a few days after it (December 26 to January 5) |
| Mock Draft | From the end of our playoffs until the site moves to the new season |

The playoff-week tables (on Schedule and on Standings, "Playoff odds") are closed blocks until the week of the trade deadline. To show a page all year, take its line out of `DP.inSeason` in
`assets/js/app.js`.

## If you want to go further

- **My Page** only repeats other pages. It is only in the menu of whoever has built one; if nobody in the league has, it can go.
- **Badges and the season review** are pure fun, and closed away in League History. They can have a page of their own if the league likes them.
