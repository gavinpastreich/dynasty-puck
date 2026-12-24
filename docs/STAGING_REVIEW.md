# The new site: what changed, and your yes

**What to do now**

1. Open the preview on your phone: https://gavinpastreich.github.io/dynasty-puck/staging/ (or look through the pictures of old and new side by side:
   [`BEFORE_AND_AFTER.pdf`](BEFORE_AND_AFTER.pdf)).
2. Read the first list below: what nobody will find any more.
3. Tell Claude **"put the new site live"**, or name what you want back first. How it's done, and undone: [`GO_LIVE.md`](GO_LIVE.md).

Your yes also covers four changes to the player values and odds, each tested first: [`wip/model-changes.md`](wip/model-changes.md) has them in plain words.

The live site hasn't changed. The new one has about 50 pages in the menu instead of 69, and three of them only show in their season. **Every old link, favorite,
phone-bar button and My Page block opens the right place.**

## What is nowhere on the site any more

- **Leaderboards**: the top-10 list for each statistic. Players sorts by any column, and has short lists (most WAR, best and worst contracts, closest to graduating).
- **NHL Standings** with the NHL teams' own stats, and **NHL Team Stacks**.
- **Punt Planner**: which categories to give up. In our standings that gains about 0.1 category wins in a whole season; the Trade Finder has a small version.
- **Market Check**: the whole list next to other leagues' drafts. Each player's page has his own line.
- **War Room**: "Mark sold". The auction room does it.
- **Transactions**: how active each GM is. **Trade History**: who trades with whom.
- **Draft Race**: "Who holds the tickets" and "What a win costs" (it's about losing on purpose).
- **Awards**: contract, trade and pickup of the year, and the luck list.
- **Category Insights**: which categories come together. **Schedule Tools**: strength of schedule for the whole season.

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
| NHL Team Stacks | Put away; the link opens Schedule Tools | `parked/stacks.js` |
| Leaderboards | Put away; the link opens Players | `parked/leaders.js` |
| NHL Standings | Put away; the link opens "What each team gives up" on Schedule Tools (tab Opponents) | `parked/nhlteams.js` |
| Market Check | Put away; the link opens the Trade Value Chart | `parked/adp.js` |
| Punt Planner | Put away; the link opens your team on Category Insights | `parked/punt.js` |
| Shot Quality | In the Buy Low / Sell High table and on the player pages | `parked/shots.js` |
| "Which categories come together" (a card) | Put away | `parked/catmap.js` |
| Season Sim | Playoff Picture, the closed block "Run it again with other settings" | joined in `14c3d01` |
| Scenario Builder | Playoff Race, "What if these teams win?" | `14c3d01` |
| Title Path | Trade Deadline, "Which one player would help most?" | `14c3d01` |
| Opponent Scouting | Weekly Matchup, "Lineup to beat ..." and their season so far | `7c71256` |
| Rankings Hub | Power Rankings, "Every ranking side by side" | `d12c660` |
| Elo & Luck | Power Rankings, "Schedule luck"; the Elo ratings are a My Page block | `d12c660` |
| Category Outlook | Category Insights, "Next week" | `1fffa7b` |
| Draft Race | Draft Picks, "Who gets the top picks?" | `61cf180` |
| Tale of the Tape | Rivalries, "Two teams" | `7fa0a50` |
| Trophy Case | Record Book, "Badges" | `ee80f55` |
| Awards & Wrapped | Record Book, "The season so far" | `ee80f55` |
| Ice Time | Lines & Ice Time, "Ice time" | `b5dda1a` |
| Transactions | League Feed, "Pickups & drops" | `0796812` |
| Weekly Preview | The Weekly: a week not yet played opens as the preview | `0796812` |
| Auction War Room | Offseason Planner, "Auction plan" | `3794a41` |
| Signing Sim | Offseason Planner, "Signing Sim", with the plans you had saved | `3794a41` |
| Contracts & Cap, "Next summer" | Offseason Planner, "Decisions", "Auction plan" and "League" | `3794a41` |

## Inside the pages (second round)

Fifty pages was the first round. In the second one every page was measured on a phone and the longest ones read card by card: what do you decide with this, and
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

**I'd drop these too, your call** (none of it is done):

1. **Aging Curves** as a page of its own. The only part you act on is what age does to your own veterans next season; that could be a closed card on the Team Hub.
2. **Model Scorecard** in the menu. It says how good our odds have been, which is worth a look twice a season; a card on Rules & Methods would do.
3. **The second list on Breakout Watch** ("Ahead of the development curve"). The same verdict is on each player's page, and the young ones are on the Prospect Radar.
4. **"Do streaks carry on?"** on Hot & Cold. The answer is one sentence that hardly changes from week to week, and that sentence is in its line already.
5. **"Plays like"** on the player pages. "History: seasons like his" answers the better question: what happened next to players like that.
6. **"If you knew the site before the new menu"** on Start Here, a month after the new site goes live.

## Only in season

These leave the menu when there is nothing to do on them; their links keep working, and nobody has to switch anything.

| Page | In the menu |
|---|---|
| Trade Deadline | From the start of the season until the deadline, January 29, 2027 |
| World Juniors | From two weeks before the tournament until a few days after it (December 26 to January 5) |
| Mock Draft | From the end of our playoffs until the site moves to the new season |

The playoff-week tables (Schedule Tools, Playoff Picture) are closed blocks until the week of the trade deadline. To show a page all year, take its line out of `DP.inSeason` in
`assets/js/app.js`.

## If you want to go further

- **My Page** only repeats other pages. I'd keep it; if nobody in the league has built one, it can go.
- **Badges and the season review** are pure fun, and closed away in the Record Book. They can have their own page back if the league likes them.
