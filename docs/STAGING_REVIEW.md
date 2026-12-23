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
