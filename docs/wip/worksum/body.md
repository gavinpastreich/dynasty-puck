# Work summary: Dynasty Puck HQ

**Period:** Sep 26 – Dec 24, 2026. **Last updated:** {{UPDATED}}. **Commits:** {{N_MAIN}} on the live site and {{N_PREV}} more only on
staging, listed by date at the end.

## Morning report: Thursday, December 24

*Last updated at {{NOWC}} Central. The run is still going, and this page is updated as work finishes.*

**One answer needed before December 26:** may the "Yesterday at the World Juniors" card go on the live site? It shows what each team's
prospects did the day before, every morning from December 27 to January 6. It's tested and ready, and I'd say yes: answer "Yes to the World Juniors card". Without an answer
the live site goes without it until the new version is live. Everything else can wait.

**1. For the commissioner: [a PDF to send](https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/AUCTION_FOR_THE_COMMISSIONER.pdf).** It says what the auction room does, walks through trying it alone in
about fifteen minutes on a phone or laptop, and has the rule questions with boxes to tick, each with a suggested answer. Nothing in it can touch Fantrax. **Send this copy**, not an earlier one from the chat:
a tester who had never seen the room followed it word for word, got through on it alone, and what was unclear is clearer now. **Go through it yourself first:** no real phone has used the room yet. A shared evening with a few managers is the step after ([guide](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_TEST_NIGHT.md)).
The nudge (a reminder to teams that have put nobody up) is built and off: question 20 asks about it.

Words to send with it: *"This could replace CouchManagers for our offseason auction. It takes about fifteen minutes to try on your phone, against the computer, and nothing in it is real. The last two pages have the rule questions: tick what you'd want."*

**2. For the league: [a new guide](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/assets/Dynasty-Puck-HQ-Guide.pdf), as a PDF.** It goes by what a manager wants to do, and shows the new version of the site, so send it when that is live.

**3. Fewer tools, and the new version is ready for your yes.** The menu goes from 69 pages to **30** (three of them only in their season), and the
auction room's from 12 to 7. Old links still work. [This list](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/STAGING_REVIEW.md) says what I kept, joined or dropped. Four things were missing, and are there now:

- **[Make room](https://gavinpastreich.github.io/dynasty-puck/staging/#/cap?view=room):** say how much cap space you need, and see the cheapest ways to free it.
- **[Call him up or keep him down](https://gavinpastreich.github.io/dynasty-puck/staging/#/prospects?at=callup):** a clear answer for each of your minor leaguers before the next lock.
- **[Your picks](https://gavinpastreich.github.io/dynasty-puck/staging/#/draft):** where each should fall, what it is worth, and who is likely still there.
- **[The league's year](https://gavinpastreich.github.io/dynasty-puck/staging/#/tour?at=league-year):** what is due, when, and the page for it.

**To say yes**, by Tuesday, December 29: *"Follow docs/GO_LIVE.md. Yes, put the new site live on December 30."* That is all you type; [this page](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/GO_LIVE.md) says
what your managers will notice and has the message for the chat. Nothing goes live without your yes, and one step takes it back.

**4. Seven model changes come with it,** each on one line [on this page](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/MODEL_CHANGES.md) with its test and who moves. A second tester checked them again with separate code: all seven hold, and two gains came out smaller than I had said (corrected). I'd take all seven. To leave one out, add "without model change 3" to your yes.

**5. The live site** has this morning's trade (Hagel and Broberg to nebsnave) since 5:53 AM. The Weekly Calendar now goes by the lineup that locked: after a trade it showed next week's. Before that I rebuilt about 385,000 numbers from the raw files with separate code: about 30 smaller things were wrong and are fixed. The
biggest: the Pickup Planner's "Cap after" was up to $3.9M too high for 8 of 14 teams, and Free Agents told teams out of the race to sign for the future, though anybody signed in the season is free again in the summer.

**6. The failed-run emails are fixed.** You should now only hear about trouble that lasts two days or more, when the live site really is out of date.

**Still to come:** the last World Juniors roster (Latvia, due December 25). **Four questions that can wait** are under "What needs you".

## In one minute

- **The live site** ([gavinpastreich.github.io/dynasty-puck](https://gavinpastreich.github.io/dynasty-puck/)) replaced the two old R apps
  on Sep 26. It has 69 pages in its menu, rebuilds itself every night from Fantrax, the NHL and a few public sources, and updates the scoreboard
  every 15 minutes during games. The Fantrax API key is in, so rosters, lineups, contracts and standings are current.
- **Staging** ([.../dynasty-puck/staging/](https://gavinpastreich.github.io/dynasty-puck/staging/)) is the next version, on the same data. It has two
  large pieces you haven't approved for the live site yet: the cleaned-up site (30 pages in eight sections, faster, and yours to arrange), and **the
  auction room that replaces CouchManagers**, due for the summer 2027 auction.
- **The fantasy app prototype is hidden** since Dec 22, as you asked, because the league is staying with Fantrax. Its
  code is kept, and one command brings it back.
- **Everything is tested before it's pushed:** more than 100 automated checks, page by page on a computer and a phone, in the engines of Chrome, Safari and
  Firefox, plus usability tests, data audits and security reviews. No real phone and no real group of managers yet: that's the test night.
- **Nothing depends on Claude running.** The nightly refresh, the live scoreboard and the alerts go on by themselves. "Where work stands" near the end
  says what is finished and what is open.

## What needs you

| # | What | Why it matters | Where it's explained |
|---|---|---|---|
| 1 | **Decide when staging goes live.** | Only fixes from `main` flow into staging, never the other way round. The menu redesign and the auction room reach the live site only when you say so. The hidden fantasy app isn't part of that. | staging site; this document |
| 2 | **Pick a host for the auction room** (by about March 2027). | The room needs an always-on HTTPS server with a disk. Three setups are ready and tested. The recommended one is a small rented server (1 CPU, 1 GB) set up by one script in about 20 minutes. The league has to pick it, pay for it and point a web address at it. | `docs/AUCTION_ROOM.md` → Hosting, on the staging branch |
| 3 | **Confirm the auction's rule settings.** | Each has a default that works. A sheet lists 23 questions with a suggestion for each and how long the auction would take; answer only the ones you want changed. The commissioner's PDF asks the 20 that matter. | `docs/AUCTION_DECISIONS.md` |
| 4 | **Contract calls: in the room, or in a shared Google Sheet?** | Both work now. Teams can make their ELC and RFA calls in the room, or you paste the sheet's rows in and it fills them. You can also turn the page off when you set the auction up. | staging → Auction room → Contract calls |
| 5 | **Hold a test night with a few managers.** | The auction room was tested by scripts and up to 15 automated browsers, not yet by people. A test night costs nothing and needs two or three people; the computer plays the other teams. Try it alone once first. | [docs/AUCTION_TEST_NIGHT.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_TEST_NIGHT.md) on the staging branch |

**Four questions that can wait**

- *Can Fantrax take the auction's results as a file?* Please look in your league's Commissioner menu for something like "Import Rosters" or a salary upload. An old
  Fantrax page mentions both, and I couldn't confirm it from public pages. If one is there, send me its column names and I'll make that exact file: it saves typing about 50 contracts.
- *What does it cost to keep a restricted free agent from an auction next summer?* The site uses last summer's formula, as you chose in September. The contract sheet's 2027
  tab has higher prices: Edvinsson for 2 years is $6.9M there and $6.4M here. The two should match before anyone plans around them.
- *Jet Greaves:* his entry-level deal ends in 2028 and the sheet marks him RFA, but he'll be 27 by then, which makes him a free agent under the league's rule. Which one counts?
- *Does a team have three IR slots in Fantrax?* Fantrax's public data doesn't say. In the site's nightly records since September no team had more than three players there, so the new version sends nobody to a fourth
  slot. If it's another number, tell me.

## More from this run

**The auction room**

- *Two evenings were played here* with made-up managers: a full auction with 14 of them, then one with people who had only your invitation. They stumbled over 38 things, all fixed. In the
  full one, every dollar, roster spot and contract year matched a separate count.
- *How long yours would take* (simulated): about a week with today's settings, 3 to 4 days with a 12-hour clock, 2 hours as a live night.
- *A fresh reviewer read all of its code* and found 13 rare faults, such as a corrected sale that could take a team further over its cap. Then 16,000 random auctions found two more. All are fixed.
- *A second round on December 23* went over the room, its server and every clock again. The ones that mattered: a bid on a player who was taken down came back by itself the next time he
  was up; a player could be sold seconds after a bid was undone; a computer that froze for a few seconds sold somebody nobody could bid on. All fixed, each with a test.
- *New:* "Last players" ends an evening: nobody new goes up, and the auction is over when the last one is sold. You can press it, or set a time for it
  ("no new players after 10 PM"), in the setup form or while it runs, and it happens by itself.
- *If anybody ever doubts a result*, one command replays the whole auction by a second set of rules and says whether every price and winner is right.
- *One auction is running in real time*, nights included, since the afternoon of the 23rd: 14 made-up managers and a 4-hour clock. On the first evening the machine under it
  really was switched off for 41 minutes. The room came back by itself, paused, with all 24 players, prices and leaders as they were and the clocks stopped at the second it
  went down. How it ends will be here when it's over.
- *New:* phones and emails say when you set a time for the last players, move it or take it back, and once more 15 minutes before.
- *A commissioner who knew nothing but the printed guide* ran a test evening. First finds, fixed: "Bid for a team" had the first team filled in, so one tap was a real
  bid for the wrong one, and the start time was hard to find.
- *New:* your auction plan prints on one page, with your prices, the best players left at each position, and room to write who went where.
- *One rule I changed:* a $1.0M win with a hometown discount costs $0.9M, because that's what Doughty and Podkolzin cost last summer. The other settings are on
  [one sheet](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_DECISIONS.md), each with a suggestion. No rush.

**New on staging**

- **[Try a lineup](https://gavinpastreich.github.io/dynasty-puck/staging/#/matchup?view=try):** move players in and out, free agents too, and watch your chance to win change.
- **[The season so far, in pictures](https://gavinpastreich.github.io/dynasty-puck/staging/#/records?view=review):** every card saves as a picture for the group chat.
- **[A trade in short](https://gavinpastreich.github.io/dynasty-puck/staging/#/trade):** one line per team saying whether the deal helps and why. **Keep a deal** you're
  still talking about, and it says later what the deal is worth now and whether it can still be made.
- **[Standings with this week's score](https://gavinpastreich.github.io/dynasty-puck/staging/#/standings)** added, so Sunday night shows where you are before Fantrax files the week.
- **Your order:** "Arrange this page" at the foot of the Dashboard and the Team Hub moves or hides cards. A star keeps any tab or filtered table.
- **[The league rules](https://gavinpastreich.github.io/dynasty-puck/staging/#/rules)** as twelve short cards. Type "hometown discount" or "WAR" in the search box to find what it means.
- **The first visit on a phone:** all 14 teams on one screen to pick from, then a two-minute tour before anything else.
- **Ask the search box:** "cap space Gators", "who has Makar", "when do lineups lock". It answers right there, and only when it understands every word.
- **[What became of a trade](https://gavinpastreich.github.io/dynasty-puck/staging/#/history):** under each old deal, where every piece went next.
- **Faster:** on a simulated slow phone the first visit takes 5 seconds. The live site takes almost 9. The season simulation and the live odds need half the
  time or less, with exactly the same results.
- **Works without a signal** after one visit (once it's live). **"Something wrong here?"** at the foot of every page writes a message for the group chat, with the page and device in it.
- **It knows the time of year:** at the deadline, in the playoffs and in the summer, pages say what's next instead of going quiet.
- **Next season won't erase this one.** Until now the records, the playoffs and the season's story would have been gone once 2027-28 was set. The site now files a
  finished season by itself, and the Record Book will show the champions and the best weeks of all time. If you know how 2025-26 ended, it can be typed in.
- **The change to 2027-28 is rehearsed** with your checklist in hand. If a step is forgotten, the nightly refresh stops with one plain sentence that says which, and the site keeps
  the last good day. Trades, drafts and names from before stay.
- **Older phones:** an iPhone or Android from 2021 shows the site properly. An even older one gets one sentence on what to do instead of a broken page.
- **Your tags count:** a player you mark "untouchable" is the last one named to drop, and one you're not interested in isn't named as your best pickup. The tables still list everybody.
- **Lineup advice** names only changes that are worth it one by one. It used to bring a pointless swap along with a good one.
- **Shorter pages on a phone:** the 15 longest are a third shorter. Long cards start closed, with their answer in the title, and nothing is gone for good:
  [what went where, and two more that could go](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/STAGING_REVIEW.md).
- **One lineup on every page:** the Team Hub, Weekly Matchup, Pickup Planner and the alerts name the same players to start, and count the same chance to win.
- **Smaller things:** a link for every trade, blue and red in place of green and red if you need it. The rest is under "What's new" on the Dashboard.
- **Type a trade** in the search box the way you'd write it in the chat ("Leonard and a 1st for Makar"), and it opens with both sides filled in.

**Fixed on the live site**

I rebuilt about 385,000 numbers from the raw files with separate code. Stats, contracts, caps, standings and schedules were right. About 30 smaller
things weren't and are fixed: wrong dates on injuries and pickups, cap space rounded up, and a Trade History card that had been empty since November, among others. This morning one more: the **Pickup Planner** counted too few roster spots for 8 of the 14 teams, so its "Cap
after" was up to $3.9M too high. The weekly email and phone alerts now say team names instead of codes, and name a player once instead of twice. This afternoon a
review of the new version turned up more that the old one shares, so those are live too: trade values, title odds, cap room and "this week" were off at particular times, such as
after the trade deadline or on the Monday before lineups lock, and line-change alerts skipped 13 players whose names are spelled differently elsewhere.

**The switch to the new version** was rehearsed twice in a copy: check, prepare, switch, a night's data after it, and back. Going back restored the old site exactly and kept that night's data. HQ's odds held up too: when it said 75%, the favorite won about 75% of the time.

## What to look at (review list)

Everything below is already live (or on staging) and was tested before it was pushed. This is the order I'd click
through it in. Pick your team first (top of any page), so the team pages fill in.

**Live site**

| # | Page | What to check | Changed most recently |
|---|---|---|---|
| 1 | **Home** and **Team Hub** | Your matchup odds and lineup warnings, now from today's Fantrax rosters. Are the moves since Dec 15 there? | Dec 18-19 (speed, wording) |
| 2 | **Trade Machine**, **Trade Finder**, **Trade Value Chart** | Try a trade you know well: do the values, cap effect and counteroffers look sensible? | **Dec 19** (eleventh audit: counteroffers now try every piece; the Value Chart's floor-ceiling uses the lens it shows) |
| 3 | **Matchup**, **Lineup Check**, **Weekly Preview**, **Pickups**, **Goalie minimum** | This week's numbers against what you see in Fantrax. | Dec 18-19 (tenth audit: one injury rule, locked weeks) |
| 4 | **Season Sim**, **Playoff Picture**, **Draft Race**, **Scenario Builder** | Playoff and draft odds; pick a matchup result in Scenario Builder. | Dec 17-18 (ninth audit) |
| 5 | Any **player page** | Dynasty value and range, comps, ice time, EDGE and MoneyPuck cards (credited "Data: MoneyPuck.com"). | Dec 16-18 |
| 6 | **Rules** (how every model works) | Read entries 4, 5, 18 and 59, reworded today. Say if any explanation is unclear to a manager. | **Dec 19** |
| 7 | **Data & Updates** | The nightly source check: NHL totals 426/426 match; Fantrax standings and rosters match for all 14 teams. | nightly |
| 8 | **League guide PDF** (site menu) | Fine to post in the group chat? | Dec 18 |

**Staging** ([.../dynasty-puck/staging/](https://gavinpastreich.github.io/dynasty-puck/staging/)): not on the live
site until you say so.

| # | Piece | What to check |
|---|---|---|
| 9 | The **shorter menu**, eight parts and the auction room | Easier to find things than the live site's menu? |
| 10 | **Auction room** → Practice | Run a practice auction with bot teams: settings, bid rules, bid history, results export, hometown discount, cap view. |
| 11 | **Contract calls** (tick "Make my contract calls first" when you start a practice) | **New.** Are the prices per length right for your own ELC and RFA players? Keep or let go, and watch your cap change. |
| 12 | **Commissioner** → clocks | **New.** Set how long a nomination lasts and how much time a bid adds, as "leaves at least X" or "adds X". Which one does the league want? |
| 13 | **Nomination queue**, **Market**, **Board** | **New.** Line players up; see prices against HQ's estimates; put the Board on a TV. Tap any name for his card. |
| 14 | **Results** → Enter on Fantrax (after a practice auction, signed in as commissioner) | **New.** The list of contracts to type into Fantrax, by team, with ticks. Is it in the order you'd enter them? |
| 15 | `docs/AUCTION_QUICK_GUIDE.pdf` (staging branch) | **New.** Read it as a manager would, on a phone. It says alerts can come by email, which needs mail set up on the host. |
| 16 | `docs/AUCTION_DECISIONS.md` and `docs/AUCTION_ROOM.md` (staging branch) | The 23 questions to decide, and the hosting choice ("What needs you" #2-3). |

**Documents:** `docs/BUILD_NOTES.md` explains how every number is made, including each audit and what was tried and
left out. `docs/COMMISSIONER.md` is the upkeep guide.

## Where things are

| Thing | Where |
|---|---|
| Live site | https://gavinpastreich.github.io/dynasty-puck/ (deployed from `main`) |
| Staging site | https://gavinpastreich.github.io/dynasty-puck/staging/ (`main`'s data with the staging branch's code) |
| League settings (cap, rules, deadline, playoffs) | `config/league.json`. Edit it on GitHub and the site rebuilds itself. |
| Commissioner upkeep | `docs/COMMISSIONER.md` |
| How every number is made (methods, backtests, what was tried and left out) | `docs/BUILD_NOTES.md` |
| League guide PDF for the group chat | `assets/Dynasty-Puck-HQ-Guide.pdf` (also in the site menu), rebuilt Dec 18 |
| Auction room manual, hosting and runbook | `docs/AUCTION_ROOM.md` (staging branch) |
| The fantasy app prototype (hidden), how to bring it back, and what going live would take | `docs/APP_GOING_LIVE.md` (staging branch) |
| Ideas list, with what has been built | `docs/IDEAS.md` |

## The live site, step by step

**Sep 26 — launch.** HQ went live with:
- trade tools: Trade Machine, Trade Value Chart, Trade Finder;
- planning: contention windows, the weekly preview, the punt check;
- live Fantrax rosters, standings and lineup checks, refreshed nightly;
- league settings and contract rules: the cap by season, auction bands, ELC/RFA rules, the hometown discount, dead cap,
  IR off the cap;
- auctions and drafts: the auction War Room and the Mock Draft;
- alerts by phone push, calendar and weekly email;
- trades detected automatically;
- the league guide PDF.

**Nov 10–14 — the season starts.**
- The live scoreboard was fixed and now updates during games.
- New pages: Category Insights and the Prospect Radar (prospects re-scored nightly, news headlines).
- Traded cap space.
- The Offseason Planner: rosters by season, with ELC and re-signing what-ifs.
- The Draft Center, with the 2027 class tracked nightly.
- Buy Low / Sell High and The Weekly.

**Nov 19–21 — a design pass and about 50 new pages and features.**
- Team colors and badges, a new dashboard and Team Hub.
- In-season tools: the Trade Deadline, Playoff Picture, Opponent Scouting, Pickup Planner, Hot & Cold, Rivalries and the
  Record Book.
- Value tracking: Market Movers, Line & PP Changes, matchups day by day, playoff odds through the season.
- League pages: Power Rankings, GM report cards, the Model Scorecard, My Page (build your own), Title Path, the Scenario
  Builder, Elo & Luck and the Breakout Watch.
- Model pages: Ice Time, Aging Curves (ten NHL seasons), historical comps on player pages, Market Check against Fantrax
  ADP, and the Punt Planner.
- An accessibility pass, link previews for the group chat, home-screen icons, and two guide rebuilds.

**Dec 2–13 — models, data and usability.**
- New data, read nightly:
  - NHL game logs, from which come streaks, splits and goalie quality starts;
  - NHL standings and team stats;
  - NHL roster moves;
  - NHL EDGE tracking (skating speed, shot speed, high-danger chances);
  - MoneyPuck shot quality, credited "Data: MoneyPuck.com";
  - Daily Faceoff starting goalies;
  - official weekly matchup scores from Fantrax.
- **Cor is now counted from NHL play-by-play**, the way Fantrax counts it, instead of estimated.
- A long series of model fixes, each backtested before it was adopted (next section).
- World Juniors 2027: every country's roster, the game schedule, and each league prospect's tournament line.
- The first HQ usability tests, the first data audit and a cap/contract audit, and the fixes they led to.

**Dec 18 — two outside breakages fixed, then quality work.**
- **Fantrax started requiring an API key on Dec 16**, and one nightly build wiped the rosters.
  - The fix: keep the last good data, say on every page when the Fantrax data is old, and catch up once the key is in.
    You added the key on Dec 22. The refresh that evening read 621 rostered players and logged 17 moves since Dec 15.
    It also scored week 12, the one week that ended without a snapshot, from the change in the official standings.
  - The live job now publishes rosters during games (`fx.json`). The site itself never calls Fantrax, so the key stays
    secret.
- **The NHL stats API changed its query format.** All queries now go through one helper that builds them the NHL's way.
- **Hometown discount**: a player must be held continuously from the trade deadline until he becomes a free agent. Each
  roster move is placed by the snapshot window it was seen in.
- **Speed on a phone**: no page freezes for seconds any more. Heavy work, such as the season sims, runs in small slices
  and gives the same numbers.
- Seven more usability tests and eleven more data audits, with their fixes.

**Dec 22 — Fantrax is back, and an evening of parallel checks.**
- **The Fantrax key works.** Rosters, contracts, standings and week 12's official scores came through. The live
  scoreboard, still without the key that evening, kept putting its estimated lineups over week 13's real ones. An estimate
  can't replace real lineups any more.
- **Moves made while Fantrax couldn't be read** show "December 15–22" on every page, and land in one week's recap.
- **One matchup, one win chance.** The home page, Weekly Preview, Season Grid, Scenario Builder and The Weekly could each
  show a slightly different number for the same matchup. They now share one.
- **Page against page:** 12 players' numbers, 17 moves and their hometown discounts were compared across the pages that
  show them. No unexplained differences were left.
- **The next season starts from the settings file.** About 85 places in the code and 290 labels had 2026-27 typed in. They
  follow `season` in `config/league.json` now, and `docs/COMMISSIONER.md` has a checklist for the changeover. Every player's
  value and the text of every page were compared before and after: identical. An independent reviewer found one thing worth fixing
  first (a blank page on a slow connection right after an update), and it was.
- **Tonight's live job was rehearsed** against a stand-in for Fantrax, with failures on purpose. Four cases were fixed: an
  answer missing a team is refused, a failed read keeps the last good lineups, an old read shows its date, and errors
  never print the key. After that: answers for the wrong week are refused, and the job waits when Fantrax asks it to.
- **World Juniors:** final rosters for Canada, Sweden, Czechia, Norway and Slovakia.

**Dec 23 — every number checked again.**
- **About 385,000 numbers were rebuilt** from the raw files, the NHL and the pages themselves, with code that shares nothing with the site's. Stats,
  contracts, caps, standings, picks and schedules matched. Ten smaller errors were found and fixed (see the morning report).
- **A lasting check came out of it:** each night 44,723 published numbers are compared with their sources, noted in the nightly's log.
- **Names and tables:** team names instead of Fantrax accounts in Compare, Trade History, the cap calculators, Buy Low and My Page; the search box in a
  table finds a team by its name; downloads (CSV) say what the page says.
- **Links to a week that doesn't exist** open the usual week instead of an error.
- **The alerts and the weekly email, read as somebody who never opens the site:** team names instead of codes, dates as words, and each player's line change
  once instead of step by step. A new check writes and reads 136 of them.
- **The nightly holds back nonsense:** its new files are compared with the published ones first. If a source sent something broken, the last good
  day stays up and you get an email saying what and why.

## Models: what was measured

Every change below was backtested on real results first. The method and numbers for each are in `docs/BUILD_NOTES.md`.

**Adopted:**
- **Rest-of-season projection:** blend weights fitted on this season's games.
- **Weekly matchup win odds:**
  - calibrated spreads, and categories that move together;
  - opponent strength per game, from NHL team game logs;
  - goalie wins that scale with the opponent;
  - mid-week odds that replay at a calibration slope of 0.98.
- **Goals:** they lean on shots. Rest-of-season goals = 0.3 × goals + 0.7 × shots × normal SH%. Normal SH% now carries
  300 shots of league weight (was 120), fitted on four seasons.
- **Takeaways, Cor, shots, blocks and goalie SV%/GAA:** each moved to this season's scale. Cor is pulled toward the
  average.
- **Injuries:**
  - return curves by injury listing;
  - the chance a player is back for each game of the week;
  - availability from recent weeks and NHL roster status.
- **Dynasty values:**
  - only part of this season's missed games carries into future seasons;
  - long absences are filled at replacement level;
  - an injured goalie's missed games count as an injury, not a smaller role;
  - the age curve scales part of the production, not only the WAR;
  - floors and ceilings are calibrated to real outcomes.
- **Prospects:**
  - draft-slot odds and the scoring evidence measured on 12 real drafts;
  - goalie prospects' career odds measured on 261 real draft picks;
  - career odds by age, and past prospects like him;
  - when prospects who make it really arrive.
- **Veteran goalies:** a steeper decline, measured over twenty NHL seasons.
- **Draft pick value curve:** smoothed, without cliffs.

**Tried and left out** (each measured no help, or too little):
- a goalie back-to-back split;
- the power-play role as extra scoring;
- arena scorer bias and home ice;
- back-to-back effects on skaters;
- recent form and recent ice time beyond the season blend;
- EDGE tracking as a predictor (a small effect, not used);
- a new auction price model: the straight-line one stays.

## Quality work on the live site

- **Usability tests:** ten were done with fresh eyes, each playing a real manager, and every confirmed finding was
  fixed. The ten were:
  1. Sunday planning;
  2. mid-week and prospects;
  3. lineup-lock eve on a phone;
  4. a holiday week with stale Fantrax data and World Juniors;
  5. commissioner upkeep;
  6. a rebuilding team before the deadline and the draft;
  7. a bubble team deciding whether to buy, hold or sell at the deadline;
  8. the first-place team getting ready for the playoffs;
  9. a team out of the race planning its summer (draft, contracts, the 2027 auction, a deadline sale) on a phone.
  10. a new manager taking over an orphaned team mid-season (learn the league, see what the team owns, set the week).
- **What the seventh test changed:**
  - The Trade Machine and the Deadline page now show cap room once injured players return. A deal for Matthews that
    fit today ($12.9M of room) would leave the team $10.4M over once its three IR players come back, and the page now
    says so.
  - Playoff odds also show a version that counts this week's live score ("33% with week 12's live score" next to the
    season sim's 36%).
  - Buy/sell advice agrees across pages, "weakest categories" mean the same thing everywhere, and the sell list says
    which season and which weights put a prospect at the top.
  - The deciding numbers are visible on a phone without swiping.
  - Opponent Scouting and Pickups show the Weekly Preview's win chance next to their own (76% on all three for the
    tested week), with the lineup each one assumes in the headline.
  - Smaller fixes: team names instead of codes, no red LIVE badge on old numbers, Title Path's baseline matches every
    other page, and the † note on negative WAR in trades.
- **What the eighth test changed:**
  - "Clinched" on the Playoff Picture now allows for the division winners taking seeds 1-2. The "clinch on its own"
    target had been about 18 points too high.
  - Team Hub and the Playoff Picture now say in one sentence why the first-place team is only 3rd in title odds. The
    standings only set the seeds; the title is three one-week matchups, where its roster projects 6th of 14. A final
    against the favorite is 20% to win.
  - The bracket's last column lists the three likeliest champions. It used to crown the 3rd favorite.
  - A new "Your path" box shows the likeliest opponent in each round. The season sim now counts these, and every
    other number stays the same.
  - A new table counts each of your players' NHL games in the playoff weeks.
  - Title Path shows each player's salary and whether he fits your cap space. It also checks 8 cheaper players.
  - Start advice on the Dashboard and Opponent Scouting says when a player is in a Minors slot and close to
    graduating.
  - Title odds now show on a phone without swiping on six pages.
  - Smaller fixes:
    - Weekly Preview's "edges" no longer names categories a team trails in.
    - "Live now" no longer shows on old data.
    - Timestamps use one format.
    - Prospects outside the NHL no longer get NHL games on the Calendar.
- **What the ninth test changed:**
  - Next season's ages were rounded up a year, so two 26-year-olds showed as 27, the RFA cutoff. They now show the
    age on June 30, 2027.
  - The hometown discount no longer reads as settled before the trade deadline it depends on. Every hometown price
    now says "if he is still on the roster at the trade deadline (Jan 29)". A deadline deal for a pending free agent
    says the discount moves to the buyer.
  - The Team Hub's sell list only names buyers with the cap room once their injured players return. All six had
    pointed at a team that would be over the cap.
  - The Trade Finder no longer says a player with negative value "has most of his value in later seasons".
  - Draft Race's "what a win costs" uses the next week you can still set a lineup for.
  - Contract labels: "ELC up" instead of "RFA" for ELCs, and plain words instead of the sheet's `UFA | BID` mark.
  - The Rules page now matches the contract sheet on which auction deals carry RFA rights, explains the draft order and
    pick values, and notes that a hometown price can fall under the $1M minimum.
  - On a phone, contract decisions, auction prices, cap space and the Trade Finder's "From" column now show without
    swiping.
- **What the tenth test changed:**
  - The lineup check's fix called up two minor-leaguers, which would put 25 players on a 23-player Active + Bench. It
    now says so and names the moves that make room (IR, a Minors slot, or the cheapest drop) with the cap space after
    them. Its bench no longer comes from the Minors, and promoting a graduated minor-leaguer is flagged as permanent.
  - "Cheapest to drop" on the IR card and the Pickup Planner now counts dead cap. It had put a $1.40M dead-cap drop
    ahead of a free one, and the team's two starting goalies first.
  - The Trade Finder's cap check now counts injured players coming back, as the Team Hub does, so the two agree.
  - The Rules page defines the contract types, roster slots and lock time, uses team names, words the goalie minimum
    plainly and has a contents list for its 70 methods sections.
  - The Team Hub explains WAR and dynasty value in words a phone can show, names dead cap and lists the team's draft
    picks (owned and traded away). The Offseason Planner shows the seasons left on each deal, not the original term.
  - Smaller fixes: one meaning for "market", the waiver badge spelled out, the hometown discount at one rounding, a
    "Start here" nudge once a team is picked, and phone layouts that show the deciding columns first.
- **Data audits** compare what the site shows with the sources:
  - The first five covered goals a game, save %, ice time, prospect lines, EDGE, MoneyPuck, World Juniors, ADP, the line
    log, roster moves, form, availability, schedules, live lines, Cor, streaks, NHL standings, injuries, the draft
    tracker, weekly results and records.
  - A separate audit checked the cap and contracts.
  - The sixth covered aging curves, historical and past-prospect comps, and Market Movers. It confirmed most numbers
    exactly. It also found ages a year too old for Jan 1 birthdays, past-prospect comps showing the season before's
    league, and a Market Movers team table that left out dropped players. All are fixed.
  - The seventh covered the league pages: Power Rankings, Elo and luck, Category Insights, Rivalries, Tale of the Tape,
    Standings, the Season Grid, Trade History and Transactions (about 1,400 numbers). Records, all-play, Elo, the
    rivalry grid and every trade row matched. Fixes:
    - the "playoff odds over the week" line no longer also counts the week before;
    - separate trades made the same night are no longer merged into one (Trade History goes from 21 trades to 28 once
      the nightly update runs);
    - Tale of the Tape shows the rank that goes with each number, and the live odds for a meeting being played;
    - teams tied exactly in a category share a rank;
    - four labels now say what their number is.
  - The eighth covered the rankings pages: Player Rater, Awards & Wrapped, Trophy Case, Breakout Watch, GM Report
    Cards and the Model Scorecard. Most numbers matched exactly (all 785 rater rows, the awards, the badges, all-play).
    It found three wrong numbers and some misleading labels. Fixes:
    - **Model Scorecard** now shows the odds the site really showed before each lock. It had been re-scoring past
      weeks with today's model and calling that "before the lock". Weeks 1-12 were rebuilt from the site's own git
      history, using the last data build before each lock and the model that was live then; the rebuild matched the
      auditor's own rebuild exactly. As called, the odds were too confident: favorites earned 54.5 wins in 77 matchups
      where 59.6 were expected. Today's model is still there as a toggle. Each new week is now recorded as it is
      made.
    - The **Luck meter** used today's rosters for October matchups. It now uses each week's call. BHHC went from the
      2nd luckiest (+12.5) to about even (−2.0).
    - **Trade grades** valued every traded 2026 pick at 0. A used pick now counts as the player drafted with it, which
      changes some grades: ROO's trade grade went from A- to C, and BULLIES' from B to A-.
    - The **Player Rater's "vs preseason"** compared players with the in-season projection; it now uses the preseason
      one.
    - **Team Wrapped** now lists this season's real best categories, not projected ones.
    - **Breakout Watch** no longer counts a return from injury as a promotion, and only lists players 25 and under
      today.
    - Smaller: tied records are shared, a re-added waiver pickup's weeks count once, and the GM Report Cards
      footnote states the real grade cut-offs.
  - The ninth covered the forecast pages: Season Sim, Playoff Picture, Draft Race, Scenario Builder, Contention
    Windows and Buy Low / Sell High. The sims were re-run outside the browser and the clinched/eliminated rules
    brute-forced. Fixes:
    - **Clinched and eliminated** now look at who plays whom in the weeks left, not just points. In a late-season test
      case, a team whose last game is against a rival it has to pass is now correctly "out". Sampled checks on 120
      random late-season standings found no call that a possible finish contradicts.
    - **Goalie shots against** on Buy Low / Sell High and the Player Rater were estimated, up to a third too high for
      goalies pulled or in relief, which made 3 of 73 goalie flags. The nightly build now publishes the real count.
    - **Scenario Builder:** a picked matchup used to shift every later random draw, so teams not in the game moved by
      up to 1.7 points of title odds. Now only the picked game is re-drawn: other teams' simulated records stay the
      same, the noise for uninvolved teams falls to 0.2-0.4 points, and with no picks it shows the Season Sim's own
      numbers.
    - **Other playoff formats** in the what-if tools: with 6 teams the draft order was blank, and with 4 teams nobody
      reached round 2. Both fixed; the bracket now comes from the league config.
    - **Wording:** how seeds are set (projected record, division leaders 1-2, not "average seed"); that the season
      odds play the week in progress from the nightly projection, not the live score; how ties are broken (an
      assumption, since Fantrax doesn't publish its tiebreak). The Season Sim shows played weeks' real results.
    - **Contention Windows** now lists the seasons each team projects above an average team's title odds, a stated
      rule instead of unexplained labels.
  - The tenth covered the weekly decision pages: Weekly Matchup, the Team Hub's lineup check, the Weekly Preview,
    Opponent Scouting, the Pickup Planner and the goalie minimum. The expected totals, games per week and goalie
    chances matched a rebuild. Fixes:
    - **Lineup check:** before the lock, your lineup as set and the suggested one are now scored with the same injury
      rule. Before, the suggested lineup looked up to a category better than it was (nebsnave: +1.0 became +0.6).
    - **Each team's own expected categories:** the Preview showed the second team as 15 minus the first. That is wrong
      when both teams can miss the goalie minimum and both lose GAA and SV%. Both sides now come from their own odds.
      The matchup bars show the "both lose" share in grey.
    - **The league baseline** behind trade and pickup values left a player on IR in some lineups. It now uses the same
      injury rule as the rest of the week.
    - **Dual F/D players** could never start at forward. They now fill whichever slot helps more.
    - **Pickup Planner:** "making room" now lists the same moves, at the same dead cap, as the Team Hub. Scouting shows
      the win and tie chances separately. Wording was fixed for the goalie planner, the drops and "games played".
  - The eleventh covered the trade pages: Trade Machine, Trade Finder, Trade Value Chart, the Deadline page, Compare,
    Market Check and the trade market on player pages. The auditor rebuilt every value, price and rank with its own
    code (over 1,000 players, 126 picks, the league lens fit to 28 real trades): all matched. Fixes:
    - **Counteroffers** tried only the 36 cheapest pieces, so a deal could say "no single extra piece works" when four
      did. They now try every piece the other team has.
    - **Value Chart floor and ceiling** are valued on the lens the chart is set to. They had been the model lens's
      range moved over (Lane Hutson read 40-63 where the league lens gives 37-83).
    - **Trade Machine standings** use the same injury rule before and after a deal (a small, one-way bias of up to 0.2
      expected categories).
    - **Wording:** the counteroffer limit, how 2026 picks count in the trade scoreboard and the lens fit, a "$0.0M over
      cap" badge, Compare's age, and that a season below replacement counts as zero.
- **Speed:** each page was timed on a phone slowed four times. First load, the Team Hub, the trade odds, the season sims,
  the Weekly Preview, the Draft Center and the Trade Value Chart were all made responsive, with the same numbers as
  before.
- **Accessibility:** contrast, labels and keyboard access were fixed on every page, plus phone tap targets and wide
  tables that show they scroll sideways. A re-check on Dec 19 ran the axe checker (WCAG 2.1 AA rules) on all 71 pages,
  in dark and light themes, on desktop and phone: no problems found. Known limit: it checks each page as it first
  draws.

## Staging: the redesign, the fantasy app and the auction room

### A simpler menu
Nine hubs with tab rows, shorter phone pages, folded long text, and the same data as the live site.

### Fantasy app prototype (hidden since Dec 22)
You said on Dec 22 to hide it, since the league looks to be staying with Fantrax. The staging site no longer shows it
anywhere, and an old link to it says it's put away. The code, its server and its tests are kept. To bring it back:
`node tools/app-server/apppage.js --show`, then push the staging branch.

What it is, for that later date: a complete fantasy app for this league.
- the season: lineups, adds and drops, waivers, trades (with review or a league vote, three-team trades, counter-offers),
  the trade deadline, the goalie minimum;
- its own weekly scoring from the NHL game logs, playoffs, and a season handover;
- the Offseason Center: contract decisions, the auction, the prospect draft;
- commissioner tools, a schedule maker and the Rules lab (this season's real results under other scoring rules).

It runs in two modes:
- **Sandbox:** your browser only, with AI managers.
- **Shared league:** a small league server with sign-in by passkey or email link, private messages, announcements, and
  alerts by phone push and email.

How it was checked: fourteen usability tests, three rules audits, a rule-guard audit, two security reviews, soak and
monkey tests. 452 automated checks pass. `docs/APP_GOING_LIVE.md` says what moving the league onto it would take.

### The auction room (to replace CouchManagers)
Built for the summer 2027 auction, as you asked:
- **14 managers at once:** tested with 15 browsers, plus a full-size soak (hundreds of lots, 14 bot teams, a slowed
  phone).
- **Small, simple sign-in:** a password for each team, made by the server at setup; managers can change their own. There
  is a separate commissioner password, and rate limits on wrong passwords.
- **Settings updatable during the auction**, and **bid rules set before it starts**: steps, units, a top bid, clocks,
  overnight hours, nomination tokens. The rules lock when the auction starts.
- **Bid history** for every lot.
- **Results export:** winner, amount and contract years, as a CSV and in the contract-sheet layout.
- **Hometown discount:** the team that held a player from the trade deadline to free agency pays 10% less than its
  winning bid.
- **Cap insight going in:** the season's cap, what each team has committed, its space and future years. Every bid shows
  what it would leave and warns before it overspends.
- **Extras:**
  - alerts with the room closed (phone notifications and email);
  - a ★ My list that alerts you when a player is put up;
  - an outage pause;
  - a commissioner undo and fix tools;
  - a practice room with bot teams.
- **New on Dec 22:**
  - **Contract calls before it opens:** each player whose ELC or RFA deal is up, and each graduated prospect, is kept (at
    the league's price for each length) or let go. Cap space, open spots and the player pool follow at once on every
    device. Teams make their own, or the commissioner enters them or pastes them from a Google Sheet. A call nobody makes
    follows HQ's projection and says so.
  - **Clocks:** the commissioner sets how long a nomination lasts and how much time a bid adds, before or during the
    auction. Every room has the change within a second.
  - **Nomination queue:** a private list that puts players up for a team when it can nominate, with the page closed.
  - **Bring in HQ's changes:** trades, drops and cap changes made after setup, up to the start.
  - **Market:** prices against HQ's estimates, money left against value left, what each team still needs.
  - **Board:** the whole auction on one screen for a TV, and a **view-only link** for it.
  - **Player card:** tap a name to see what HQ knows about him, with the bid and your max on top.
  - **A usability test of all this found 14 problems, all fixed:**
    - a team its contract calls put over the cap is told it can't bid, and the commissioner is told before the start;
    - a typed bid far past the next one offers a max bid instead (8 typed on a player at $1.0M);
    - a sale with the wrong team or price is corrected in one step;
    - an undone bid or a sale taken back is announced as that, not as "Outbid";
    - calls nobody made, changed clocks and the view-only link now say what happened;
    - times such as 1:30 and sheet wording such as "Not keeping" are read correctly.
  - A guard that refuses a setup from the wrong season (if the site is moved to 2027-28 before the auction).
  - **Enter on Fantrax** (Results page): every contract won or kept, by team, to tick off as it's typed into Fantrax, which
    has no import for them. A sale corrected later comes back unticked. Once the site reads the new season's league, the
    list checks itself against Fantrax's rosters: team, salary, contract, and players who should have come off.
  - **An attempt to break the rules engine** (random moves in every order, malformed requests) found real problems, all
    fixed with a test each:
    - a sale reopened during a pause closed the moment the auction resumed;
    - with bids closed overnight, max bids weren't answered before a player could close to the wrong team;
    - a corrected sale taken down gave its nominator an extra nomination;
    - a player sold before the start could also be kept by his old team;
    - a refused team edit was partly applied, and a refused undo left the records out of step with the saved state;
    - nominations by turns could stall with nobody on the clock, or run a turn's clock while the board was full;
    - contract decisions pasted from a sheet were misread in some wordings ("no, keep him") and with line breaks in a cell;
    - a backup from before the opening, restored after it, opened the auction by itself.
  - **A test in the browser of the parts not tried before** found that restoring a backup from the Commissioner page didn't
    work at all. It works now, and every open page is told what it went back to. Every page also shows whose turn it is,
    who is next and how far off your turn is.
  - **An independent review** of the Fantrax checklist led to four fixes, such as a page that is out of date can't tick off
    a contract that was just corrected.
  - **A quick guide** (`docs/AUCTION_QUICK_GUIDE.pdf`): two pages for managers, one for the commissioner on auction day.

Hosting (Docker with HTTPS through Caddy, a one-script VPS setup, Fly.io, Render) was tested end to end on this machine,
including a full mock auction through HTTPS with an outage and a restore. It is not on a real host yet: see "What needs
you" #2.

## How each change was checked

- **Before every push to `main`:**
  - the data build;
  - about 20 automated check suites: trade, scoreboard, radar, draft, weekly, season, Fantrax, Cor, availability, Daily
    Faceoff, line log, roster moves, game logs, NHL teams, live;
  - browser runs of every page on a desktop and a phone, with no console errors and no page-wide sideways scroll.
- **Staging** adds 452 app rule checks and a dozen auction checks, including the browser and HTTPS rehearsals.
- **Nightly**, the site re-checks standings, rosters and every owned player's NHL totals against the sources. The result
  is on the Data & Updates page.

## Rules followed throughout

- **No invented stats.** Every number comes from the raw files, a public source or a documented model, and estimates
  are labelled.
- **Sources:** only public, permitted ones. Sites that refuse automated reads were left alone (for example iihf.com,
  EliteProspects and PuckPedia). Fantrax is used only through its public API, and MoneyPuck only through its listed
  season files, with credit.
- **Secrets:** the Fantrax key and the email password live only in GitHub secrets.
- **Privacy:** no owner names or payment handles in the published data.
- **Repositories:** work stayed in this one.

## Where work stands (Dec 22)

- **Fantrax is connected again.** The key works for the nightly refresh. The live scoreboard picks it up when its next run
  starts, and then also publishes rosters during game nights.
- **The nightly's sanity checks** failed on some runs from Dec 19 to Dec 22. The data was published as normal; only the
  alert emails went out. Five causes were found and fixed on Dec 22, and the next nightly passed. The fix for the night a
  week ends gets its first real test on Dec 27-28.
- **Auction room, still open:** a host (#2 above), the rule settings (#3), and a try-out by real managers (#5).
- **Half-done auction work:** three small batches were stopped when you asked to pause. They are saved on the staging branch
  (`docs/wip/next/`), not reviewed and not on any site: moving a team straight to a place in the nomination order, budgets
  kept when HQ's changes come in, and more turn-order fixes. `docs/NEXT_TIME.md` lists them, what to check first, and what
  is known but not fixed.
- **World Juniors:** Canada, Sweden, Czechia, Norway and Slovakia have their final rosters in. Germany, Switzerland, the
  United States, Finland and Latvia hadn't published theirs on Dec 22, so the page shows their camp lists and says so. The
  reminders to load them are off, so this waits until you ask for it.
- **Next season, still by hand:** a short list in `docs/COMMISSIONER.md` (the new contract sheet, the cap note, the trade
  deadline, the 2030 draft board, and some wording that names years).
- **Keeps running by itself:** the nightly refresh, the live scoreboard on game nights, alerts, and the nightly source
  check.

## Appendix: every commit

Format: date, then the commit title. Full details: `git log` on each branch.
