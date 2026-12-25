# Work summary: Dynasty Puck HQ

**Period:** Sep 26 – Dec 25, 2026. **Last updated:** {{UPDATED}}. **Commits:** {{N_MAIN}} on the live site and {{N_PREV}} more only on
staging, listed in [the work log](WORK_LOG.md).

## Morning report: Friday, December 25

*Last updated at {{NOWC}} Central. Merry Christmas!*

**1. Saturday is set, and needs nothing from you.** The new site goes live at about 10 AM Central, before the World Juniors start at noon. I check it for the first hour. If something is badly wrong, the old one is back in a few minutes. Both ways were rehearsed again last night, up to Monday's lineup lock. Changed your mind? Say so before 10.

**2. What you asked for last night, on staging** (ten minutes on your laptop):

- **[The new player card](https://gavinpastreich.github.io/dynasty-puck/staging/#/players):** tap any name. The bars from F, the club colors and numbers from B, the big picture and the contract season by season from your own card, behind three tabs. [Pictures](https://github.com/gavinpastreich/dynasty-puck/tree/main/docs/2026-12-24-player-cards#l-hat-trick).
- **[Make it yours](https://gavinpastreich.github.io/dynasty-puck/staging/#/yours):** all 90 color schemes on one page, four of them for color-blind eyes, with a before and after. The palette at the top right opens them from any page. [Pictures](https://github.com/gavinpastreich/dynasty-puck/tree/main/docs/2026-12-25-colors-and-your-own-look).
- **[The auction room](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms):** "My contracts" is now "Roster next season", a picture of every roster spot: signed, leading, won or still open. A second tab shows the seasons after it against the cap. "What if I win somebody?" is in it too, off until you tap it. Move the pieces until you like them: one setting then makes that everybody's room.
- **"One player, big"** is a view you choose there: who closes next, the newest, or one player, with a bell that tells you what happens to him. An invitation by email to everybody on the weekly email's list is ready too, switched off until auction day.
- **Names:** both draft sheets say the team now. The drafts on the site are the same to the last pick.

**3. Three messages, ready to copy:** [for the league, the commissioner and your friend with Claude](https://github.com/gavinpastreich/dynasty-puck/tree/main/docs/2026-12-26-messages-for-saturday). The league's has no word about the auction.

**4. One thing I decided for you:** because the league isn't told yet, the live site doesn't show the auction room either, not in the menu, the search or the news. A link opens it, and the other two messages have one. If you want everybody to see it, say "show everybody the auction room".

**5. Also better since last night:** fresh readers counted again, from the raw files, what the site tells each of the 14 managers: records, cap, contracts, picks, all 1,314 player cards, 37 trades and nine whole auctions with 14 managers, two of them by the league's own rules over a week. No salary, cap or price was wrong. Two dozen other lines were and are fixed: a dropped player still showed his old contract, for one. "What moved" will say on Saturday whose value the new formulas change most, and why, so nobody has to ask. Trade ideas no longer name a player nobody would move. The search box understands "who should I start" and "who to drop". On a slow phone the first page takes 4.7 seconds, not 8.5. Every page passes its checks in the engines of Chrome, Safari and Firefox.

**6. For after Saturday,** and not part of the push: a draft room for the minor league draft, tested with 295 made-up drafts, and two model changes that need your yes (good goalies come back to the pack sooner, a veteran hurt for the season isn't worthless for good).

## In one minute

- **The live site** ([gavinpastreich.github.io/dynasty-puck](https://gavinpastreich.github.io/dynasty-puck/)) replaced the two old R apps
  on Sep 26. It has 69 pages in its menu, rebuilds itself every night from Fantrax, the NHL and a few public sources, and updates the scoreboard
  every 15 minutes during games. The Fantrax API key is in, so rosters, lineups, contracts and standings are current.
- **Staging** ([.../dynasty-puck/staging/](https://gavinpastreich.github.io/dynasty-puck/staging/)) is the next version, on the same data. It goes live
  on Saturday, December 26, with your yes of December 24: the cleaned-up site (31 pages in eight sections, faster, and yours to arrange). **The
  auction room that replaces CouchManagers**, due for the summer 2027 auction, comes along, but only a link opens it for now.
- **The fantasy app prototype is hidden** since Dec 22, as you asked, because the league is staying with Fantrax. Its
  code is kept, and one command brings it back.
- **Everything is tested before it's pushed:** more than 100 automated checks, page by page on a computer and a phone, in the engines of Chrome, Safari and
  Firefox, plus usability tests, data audits and security reviews. No real phone and no real group of managers yet: that's the test night.
- **Nothing depends on Claude running.** The nightly refresh, the live scoreboard and the alerts go on by themselves. What is finished and what is open is in
  [the plan](OVERNIGHT_PLAN.md).

## What needs you

| # | What | Why it matters | Where it's explained |
|---|---|---|---|
| 1 | **Send the message to the league** (Saturday, once the new site is live). | It says in about 20 lines what each part is for and how everybody can make the site their own. There is one in four lines, too. | [Three messages](https://github.com/gavinpastreich/dynasty-puck/tree/main/docs/2026-12-26-messages-for-saturday) |
| 2 | **Pick a host for the auction room** (by about March 2027). | The room needs an always-on HTTPS server with a disk. Three setups are ready and tested. The recommended one is a small rented server (1 CPU, 1 GB) set up by one script in about 20 minutes. The league has to pick it, pay for it and point a web address at it. | [docs/AUCTION_ROOM.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_ROOM.md), "Hosting" |
| 3 | **Three rule questions for the league.** | You answered the others on December 24. Left: what keeping an auction-won RFA costs, what a team with a full roster may do, and whether a team may drop a player while the auction runs. The commissioner's PDF asks them first. | [docs/AUCTION_DECISIONS.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_DECISIONS.md) |
| 4 | **Send the commissioner the list, when you like.** | Seven things only the commissioner can answer or change in Fantrax, with a message ready to copy. One is a $0 BID contract that should probably say MNR. | [For the commissioner](https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/2026-12-24-decisions-for-you/for-the-commissioner.md) |
| 5 | **Hold a test night with a few managers.** | The auction room was tested by scripts and up to 15 automated browsers, not yet by people. A test night costs nothing and needs two or three people; the computer plays the other teams. Try it alone once first. | [docs/AUCTION_TEST_NIGHT.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_TEST_NIGHT.md) |

**Two questions that can wait**

- *Can Fantrax take the auction's results as a file?* Please look in your league's Commissioner menu for something like "Import Rosters" or a salary upload. An old
  Fantrax page mentions both, and I couldn't confirm it from public pages. If one is there, send me its column names and I'll make that exact file: it saves typing about 50 contracts.
- *What does it cost to keep a restricted free agent from an auction next summer?* The site uses last summer's formula, as you chose in September. The contract sheet's 2027
  tab has higher prices: Edvinsson for 2 years is $6.9M there and $6.4M here. The two should match before anyone plans around them.

## What to look at, if you want to go through it once more

None of it is needed for Saturday. All of it is on staging and tested. Pick your team first, then go in this order; it takes about half an hour, and the auction another fifteen minutes.

| # | Where | What to check |
|---|---|---|
| 1 | [Dashboard](https://gavinpastreich.github.io/dynasty-puck/staging/#/home) and [Team Hub](https://gavinpastreich.github.io/dynasty-puck/staging/#/team) | "What needs me today": is something missing, or does it nag about nothing? |
| 2 | The menu | Can you find what you use? If a page is gone that you'd miss, say so: [the list](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/STAGING_REVIEW.md) has every one. |
| 3 | [Trade Machine](https://gavinpastreich.github.io/dynasty-puck/staging/#/trade) and [Trade Finder](https://gavinpastreich.github.io/dynasty-puck/staging/#/finder) | Type in a trade you know well. Do the values, the cap and the counteroffers look sensible? |
| 4 | [Weekly Matchup](https://gavinpastreich.github.io/dynasty-puck/staging/#/matchup) and [Try a lineup](https://gavinpastreich.github.io/dynasty-puck/staging/#/matchup?view=try) | This week and next against what you see in Fantrax. |
| 5 | [Contracts & Cap](https://gavinpastreich.github.io/dynasty-puck/staging/#/cap) and [Make room](https://gavinpastreich.github.io/dynasty-puck/staging/#/cap?view=room) | Your cap, your contracts, and what it says you could clear. |
| 6 | [The eight model changes](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/MODEL_CHANGES.md) | Do the players who move go the way you'd expect? |
| 7 | [The rules](https://gavinpastreich.github.io/dynasty-puck/staging/#/rules) | The dozen cards every manager will read: are they the league's rules? |
| 8 | [Auction room](https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-setup?practice=1), practice | Run one against the computer: bids, clocks, contract calls, results. |

## More from this run

**The auction room**

- *Two evenings were played here* with made-up managers: a full auction with 14 of them, then one with people who had only your invitation. They stumbled over 38 things, all fixed. In the
  full one, every dollar, roster spot and contract year matched a separate count.
- *How long yours would take* (simulated): five or six days with today's settings, about 3 with a 12-hour clock, 2 hours as a live night.
- *A fresh reviewer read all of its code* and found 13 rare faults, such as a corrected sale that could take a team further over its cap. Then 16,000 random auctions found two more. All are fixed.
- *Six made-up people now tap at random* through a running auction: managers on phones and a laptop, the commissioner, a view-only screen and the practice room. That found small faults no planned test had, such as
  two boxes closed quickly one after the other leaving the page. They are fixed, and the test stays.
- *New:* "Last players" ends an evening: nobody new goes up, and the auction is over when the last one is sold. You can press it, or set a time for it
  ("no new players after 10 PM"), in the setup form or while it runs, and it happens by itself.
- *If anybody ever doubts a result*, one command replays the whole auction by a second set of rules and says whether every price and winner is right.
- *One auction ran in real time*, nights included, for 31 hours from the afternoon of the 23rd: 14 made-up managers, a 4-hour clock, 48 players sold. On the first evening the machine under it
  really was switched off for 41 minutes. The room came back by itself, paused, with all 24 players, prices and leaders as they were and the clocks stopped at the second it
  went down. A separate count agreed with it at every step to the end.
- *New:* phones and emails say when you set a time for the last players, move it or take it back, and once more 15 minutes before.
- *A commissioner who knew nothing but the PDF* tried the room alone, and one ran a test evening. What they tripped over is fixed: "Bid for a team" had the first team filled in, so one tap
  was a real bid for the wrong one, and the start time was hard to find.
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

I rebuilt about 385,000 numbers from the raw files with separate code. Stats, contracts, caps, standings and schedules were right. About 30 smaller things weren't and are fixed: wrong dates on injuries and pickups, cap space
rounded up, a Trade History card that had been empty since November, and the Pickup Planner's "Cap after" above all. The weekly email and phone alerts say team names instead of codes. Reviews of the new version found faults the old
one shares, and those are fixed there too: trade values, title odds and cap room were off at particular times, such as after the trade deadline or on the Monday before lineups lock.

**The switch to the new version** was rehearsed twice in a copy: check, prepare, switch, a night's data after it, and back. Going back restored the old site exactly and kept that night's data. HQ's odds held up too: when it said 75%, the favorite won about 75% of the time.

## Where things are

| Thing | Where |
|---|---|
| Live site | https://gavinpastreich.github.io/dynasty-puck/ (deployed from `main`) |
| Staging site | https://gavinpastreich.github.io/dynasty-puck/staging/ (`main`'s data with the staging branch's code) |
| League settings (cap, rules, deadline, playoffs) | `config/league.json`. Edit it on GitHub and the site rebuilds itself. |
| Commissioner upkeep | `docs/COMMISSIONER.md` |
| How every number is made (methods, backtests, what was tried and left out) | `docs/BUILD_NOTES.md` |
| Auction room manual, hosting and runbook | `docs/AUCTION_ROOM.md` (staging branch) |
| The fantasy app prototype (hidden), how to bring it back, and what going live would take | `docs/APP_GOING_LIVE.md` (staging branch) |
| Ideas list, with what has been built | `docs/IDEAS.md` |
| What was done step by step, and every commit | [WORK_LOG.md](WORK_LOG.md) |
