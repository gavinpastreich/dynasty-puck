# Advanced stats: what is worth adding

December 24, 2026. What else could be tracked for players, and does MoneyPuck have an API? This is the research from before you answered. You said yes to the three below, and they are on the site now.

**Short answer.** It is mostly a rabbit hole. Of about 50 advanced numbers tried against our categories, one clearly beats what the site already does (all shot
attempts, for shots on goal), one might (a goalie's team, for wins), and one is only good to look at (how a line is doing). MoneyPuck lists no API, but it
gives away spreadsheet files, lines and pairs included; the site already reads two of them every night.

**Already on the site.** Expected goals, high-danger chances, share of expected goals while he's on the ice, goals saved above expected (MoneyPuck); skating and shot
speed, zone time, high-danger save %, goal support (NHL EDGE); ice time, linemates, normal shooting %, quality starts, how often he plays, opponent strength, counted Corsi.

**How we tested.** Project the rest of a season from the games up to December 21, the way the site does, and see if the new number makes the miss (squared error) smaller.
Past seasons use a stand-in for Fantrax's preseason projection, since the old ones aren't kept. This season uses our real projection: games up to a date in November, then what
happened until December 22. Ranges in brackets are 90%.

| What | Categories | Source | What our test says | My call | Job |
|---|---|---|---|---|---|
| **All shot attempts**: on net, wide and blocked | SOG | NHL, free, already downloaded | Past 4 seasons (2,525 skater-seasons): miss 6% smaller (4.5-8), better every year. This season (about 550 skaters): 1.5-3% smaller counting both half and half, 0-2% with the past seasons' settings. Goals: nothing this season | **Add** | Small |
| **His team's share of the shot attempts** | W, GAA | NHL, free, already downloaded | Past 9 seasons (526 goalie-seasons): wins 3% smaller (1-6), better in 6 of 9; GAA 1.5% (0-3). This season (51-61 goalies, five dates): wins from 5% smaller to 3% bigger | **Test again in February** | Small |
| **How his line or pair is doing**: minutes together, goals, expected goals | G, A, Pt-D | MoneyPuck's lines file, free with credit | Shows luck, not who's next: of 543 trios that stayed together, the hottest quarter scored 4.3 goals an hour, then 3.2 the next season (all: 2.9). Half of today's forward lines have under 50 minutes together | Nice to look at | Medium |
| **Expected goals inside the goals projection** (now only shown) | G | MoneyPuck, free with credit | Next season's goals, on top of shots, shooting % and ice time: 0.5% smaller (7,993 player-seasons) | Wait for the test planned in February | Small |

## The three I'd do first
1. **Shot attempts in the shots projection.** The only clear win. No new number on the page; the projection gets steadier for players whose shots have been going wide
   or getting blocked. Check it on our weekly matchups before it goes live, like every model change.
2. **Team shot share for goalie wins.** Not yet: run it again in February with twice the games, and put it in only if it holds. Pulling wins toward the team's *record*
   was already tried and dropped, because Fantrax's preseason wins know the team.
3. **One line about his line**, next to Linemates on the player page, from 100 minutes up: "McDavid, Draisaitl and Podkolzin: 446 minutes together, 32 goals on 23.5 expected"
   (Data: MoneyPuck.com, December 24). It answers your question about lines. It feeds nothing and needs no new page.

If you want only one, take the first.

## Don't bother
- **Deeper goalie numbers** (expected goals by danger, even-strength save %, rebounds): next season's save % from 0.5% smaller to 0.3% bigger miss (821 goalie-seasons). Even his own past save % explains only 5% of it.
- **Shot share compared with his own team's**, for Corsi: 5% smaller in 4 past seasons, nothing this season.
- **Kinds of penalties** (minors, fights): PIM 1% smaller in 5 past seasons, 2-7% bigger this season.
- **Share of his team's power play:** nothing beyond the power-play minutes we use (STP 0.4%, assists 0).
- **Zone starts:** no help for blocks, takeaways, assists or Corsi. **First against second assists**, **shooting luck while he's on the ice:** no help for assists.
- **Shot types:** nothing for goals. **Giveaways:** nothing for hits or takeaways. **Faceoffs:** not one of our categories.
- **Overall ratings** (goals above replacement, game score): they reward defense and punish penalties; our categories don't. Not tested.
- **Zone entries and exits:** tracked by hand and sold, so not for the site. Not tested.

## Where numbers can come from
- **[MoneyPuck](https://moneypuck.com/data.htm):** season files for skaters, goalies, lines and pairs, and teams since 2008-09, game-by-game files, and every shot. Terms: "free to use for
  non-commercial purposes and by journalists for ad-hoc use. Please clearly credit MoneyPuck.com in all cases where you are showing anything using our data as an input", and "Please message us
  for approval before scraping any data not listed on this page." The lines file is 5 on 5 only: minutes, goals, expected goals, shots, hits. The game-by-game files (not opened, we keep to the
  season files) could settle the expected goals question now instead of in February.
- **[NHL stats](https://www.nhl.com/stats/skaters):** free, and what the site runs on. Not used yet: penalties by type, zone starts, shot types, faceoffs, save % by situation.
- **[Natural Stat Trick](https://www.naturalstattrick.com/robots.txt)** and **[HockeyViz](https://hockeyviz.com/robots.txt):** their rules for robots shut out Claude, so not read or tested.
- **[Evolving-Hockey](https://evolving-hockey.com/terms-of-use/):** [$4.99 or $9.99 a month](https://evolving-hockey.com/?p=1163), personal use only, no bots, no passing data on.
  **[All Three Zones](https://www.patreon.com/CSznajder/about):** $7 on Patreon in a search listing; its own site refused us.
