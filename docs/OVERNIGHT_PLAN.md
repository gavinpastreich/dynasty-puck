# Overnight plan: December 22-25, 2026

What Claude works through on its own, night after night, until Christmas. Written December 22 at the owner's request.
The first run started December 23, 01:22 UTC.

**The order of work, set by the owner on December 23:**
1. **The auction room:** everything for it built, tested and ready to try with people (section 2, and 2.10 to 2.14 below).
2. **Cleaning up staging before a possible big update** (section 8): what to drop, what to change, which model changes are worth
   making. It ends in a short list the owner decides on. Nothing goes live from it by itself.
3. Everything else in this plan, in order.
4. Whatever usage is left after that: the look of the site, letting each person set it up their way, and everyday comfort (section 9).

**To start a night, paste this:**

> Work through docs/OVERNIGHT_PLAN.md from the top, nonstop, until a usage limit stops you. Use parallel helpers. Pick up
> where the progress log ends. No questions. New things stay on staging. Leave me a morning report.

**Restarting after a usage limit is automatic** (the owner's instruction, December 22). The owner starts the first run; after
that nobody needs to type anything:
- The first thing a run does is create an hourly scheduled task that wakes this same session with "Overnight run: if you
  stopped, pick up docs/OVERNIGHT_PLAN.md where the progress log ends; if you're still working, carry on."
- While the usage limit lasts, a wake-up can't do anything. The first one after the reset picks the work up again, so at most
  about an hour is lost.
- The task is deleted when the owner says stop or pause, or on Saturday, December 26, at 2 PM Central (moved by the owner on December 23, was the end of December 25), whichever comes first. A pause also
  means no restart until the owner starts a run again.

## What goes where

| Kind of change | Where it goes |
|---|---|
| Something new, a changed look, a changed model number | **Staging only**, plus a line in "Ready for New Year's?" below |
| A wrong number, a broken page, a failed nightly or scoreboard, a missing roster | The live site, once tested |
| World Juniors rosters, documentation | The live site |
| Moving staging to the live site | Never without the owner's yes |

Good days for this: **no NHL games on December 23, 24 and 25**, so the live scoreboard is idle and nobody is watching a
matchup. The World Juniors and the NHL both start again on December 26, and lineups lock for week 14 on December 28.

## How a night runs

1. **Check first:** the last nightly refresh, the last alerts, the GitHub checks, and `docs/NEXT_TIME.md`.
2. **Take items from the top.** Four or five helpers at once at most (the machine has 4 cores), each in its own copy of the
   code and its own files. Each helper's work is reviewed by another before it is merged.
3. **Nothing is pushed untested:** the rule checks, every page at desktop and phone width, and for the auction room its own
   suites. A model change also needs a backtest on data it wasn't fitted on. If it doesn't win there, it is written down and
   left out.
4. **Push small and often,** so a usage limit never costs more than the piece in progress. Update the progress log each time.
5. **Morning report** at the top of `docs/WORK_SUMMARY.md` (and its PDF): what changed, what to look at with links, what
   failed, what needs an answer. One page.

Every list below is in order of value. **S / M / L** is the size of the job.

## 1. First: loose ends

| # | Job | Size | Done when |
|---|---|---|---|
| 1.1 | Confirm the live scoreboard used the Fantrax key on December 22 (the only chance before the 26th) | S | `fx.json` is on `live-data` and nothing says "estimated lineups"; or the cause is fixed and rehearsed |
| 1.2 | Get "Auction room checks" green on GitHub | S | Two green runs in a row |
| 1.3 | First nightly with the season read from the settings file | S | The run is green and the site's numbers match the sources |
| 1.4 | Finish, review and merge the three half-done auction batches in `docs/wip/next/` (staging) | M | Merged with tests; the patches are deleted |
| 1.5 | Run the hidden fantasy app's own checks after the merge | S | All pass, or what broke is fixed |
| 1.6 | World Juniors: final rosters for Germany, Switzerland, USA, Finland and Latvia as they are named (Dec 23-25) | S | Each is loaded from a public source that allows it, before the first game on the 26th |
| 1.7 | The nightly checks that Fantrax's answer is for the week it asked for | S | A wrong-week answer is refused, with a test |

## 2. The auction room (staging): make it hard to break

| # | Job | Size | Done when |
|---|---|---|---|
| 2.1 | Contract calls checked against players sold before the start (a full team can go over its spots today) | S | Refused with a reason, or allowed only with "anyway" |
| 2.2 | A private max bid or queue change no longer refreshes every room (rivals can tell somebody acted) | M | Another team's connection receives nothing |
| 2.3 | The "only if my turn runs out" queue does something sensible when the league uses tokens | S | It acts, or says that it won't |
| 2.4 | **Full mock auctions, 20+**, with different settings: turns and tokens, "leaves at least" and "adds" clocks, overnight hours, 1 to 14 players at once. Bots that bid like the real 2026 auction, some slow, some offline, some wrong | L | No rule broken, records replay to the same result, and a table of how long each setup takes for `docs/AUCTION_DECISIONS.md` |
| 2.5 | **Bad networks:** phones that lose signal mid-bid, change from wifi to mobile, sleep, open two tabs, have the wrong clock | M | No bid lost or doubled; every page says when it is out of date |
| 2.6 | **Bad server days:** killed mid-write, disk full, restored from last night, moved to another machine | M | Back within a minute with nothing lost, or the runbook says exactly what is lost |
| 2.7 | A three-day slow auction, run with a sped-up clock | M | Alerts, overnight hours and backups behave to the end |
| 2.8 | A second security review: passwords, other teams' private bids, the view-only link | M | Findings fixed with a test each |
| 2.9 | Rehearse summer 2027 end to end: contract calls, HQ's changes, auction, results, Fantrax entry, the next season's contract sheet | L | Runs from start to finish on a copy with the season set to 2027-28 |
| 2.10 | **A test night with people, without renting anything:** a test auction, the computer playing the empty teams, things to try, problem reports, start over with one tap | L | One command and one link; `docs/AUCTION_TEST_NIGHT.md` |
| 2.11 | Works through the free public addresses a test night uses (they hold back live updates, so the room has to ask by itself) | M | Bids show within 5 seconds with no live stream |
| 2.12 | Two "first time" run-throughs by a fresh pair of eyes: a commissioner with only the guide, and a manager with only the group message on a phone | M | Every place they stopped or guessed is fixed |
| 2.13 | Every auction page looked at once more at phone width, with a full auction in it, in light and dark | M | Pictures before and after |
| 2.14 | Guide, rules page and one-page PDF brought up to date with all of the above | S | Rebuilt from the final room |

## 3. Look and feel (staging)

Start with a **picture of every page** at phone and desktop width, light and dark, graded on one list: can you tell in five
seconds what the page is for, is the most useful thing first, does anything wrap badly or crowd. Fix the worst twenty first.

| # | Job | Size |
|---|---|---|
| 3.1 | **One look:** the same spacing, headings, buttons, badges and number formats on every page, from one short style sheet page the owner can open | L |
| 3.2 | **"What needs me today"** as the first card for a chosen team: lineup problems, IR moves, graduations, decisions due, each with one tap to the fix | M |
| 3.3 | **Player quick view:** tap a name anywhere for a small panel (value, contract, week, last 14 days) instead of leaving the page; the full page is one more tap | M |
| 3.4 | **Jump anywhere:** one search for pages, players and teams, with a keyboard shortcut and a phone button | M |
| 3.5 | **Tables:** choose the columns, compact or roomy rows, small trend lines in cells, and filters that are kept | M |
| 3.6 | **Phone polish:** thumb-reach controls, swipe between tabs, no jump while a page fills in, larger touch areas | M |
| 3.7 | **Loading:** a page shows its shape at once and fills in, with no blank moments on a slow phone | M |
| 3.8 | **Charts:** one set of colors that works for color-blind readers, the same axes and labels, values on tap | M |
| 3.9 | **Less text:** each page's explanation cut to a line or two, the rest behind "How this works" | M |
| 3.10 | **Auction night:** optional sounds and a buzz when outbid or on the clock, a big-button bid view, a stronger last-ten-seconds signal | M |
| 3.11 | **Print and share:** clean one-page printouts and images for the matchup, a trade, a roster and the draft board | S |

After each batch: a fresh pair of eyes plays a manager with a job to do on a phone ("fix my lineup", "is this trade fair",
"who do I keep") and writes down every stumble.

## 4. New features (staging)

| # | Idea | Why this league would use it | Size |
|---|---|---|---|
| 4.1 | **Trade deadline kit** (deadline: January 29) | Each team's best three deals to look at, what each rival needs, and what a deal does to playoff odds and the 2027 cap | L |
| 4.2 | **Playoff race, week by week:** the Playoff Picture already shows who has clinched; add who can clinch or be eliminated this week, and which results each team should cheer for | The race tightens from January; playoffs are weeks 25-27 | M |
| 4.3 | **My summer 2027:** one page per team with its contract calls, the cap space each choice leaves, and auction targets that fit | Links the live site's planner to the auction room | L |
| 4.4 | **Auction game plan:** a budget by position, target prices and walk-away prices, saved privately and shown in the room | The most useful thing to have open on auction night | M |
| 4.5 | **"What changed" for each player:** why his value moved this week (games, role, injury, age, model) | The question every trade talk starts with | M |
| 4.6 | **World Juniors daily recap** for the league's prospects, December 26 to January 5 | Timely, and the page already has the numbers | S |
| 4.7 | **Rookie draft day board** for the 2027 draft: live picks, best available, trades of picks | On the ideas list since September; the mock draft and the auction room have most of the parts | L |
| 4.8 | **Season in review:** the league's year in pictures for the group chat | Ready for April | M |
| 4.9 | **Commissioner's weekly check:** illegal lineups, cap trouble, missed graduations, in one list | Less to police by hand | S |

## 5. Test everything

| # | Test | How | Size |
|---|---|---|---|
| 5.1 | **Every number against its source again** | A fresh sample of 100 players and all 14 teams, rebuilt from the raw files with separate code | L |
| 5.2 | **Do pages agree with each other?** | The same player, matchup, pick and cap figure read off every page that shows it, by script, kept as a permanent check | M |
| 5.3 | **Were the odds right?** | Weeks 1-13: matchup, playoff, category and goalie-start odds against what happened | M |
| 5.4 | **Random clicking** on every page for an hour, both widths, with and without a team chosen | Script; any error is a bug | M |
| 5.5 | **Other browsers:** Safari's and Firefox's engines, small and large phones, tablet, 200% zoom | Only Chromium is installed where Claude works; run the other two on GitHub's machines | M |
| 5.6 | **Time travel:** the site opened on every kind of day ahead: week locks, All-Star break, deadline night, the last week, each playoff round, the day after the season, June 30 | The clock and data moved in a copy | L |
| 5.7 | **Bad data days:** each source missing, late, empty or changed in shape | Every page still opens and says what is old | M |
| 5.8 | **Every link and button** goes somewhere that exists, on both sites | Script, kept as a permanent check | S |
| 5.9 | **Accessibility** after the new look: contrast, keyboard only, screen reader names, reduced motion | The axe checker plus by hand | M |
| 5.10 | **Speed budget:** no page slower than today on a slow phone | Measured before and after, kept as a permanent check | M |

## 6. Models and data

Each one needs a backtest win to change a number. New numbers go to staging first, with a before-and-after list of the
twenty players who move most.

| # | Job | Size |
|---|---|---|
| 6.1 | Refit the injury return times and check the season's games-played projection with twelve weeks of data | S |
| 6.2 | Recheck how fast this season's stats should replace the preseason projection, now past the one-third mark | M |
| 6.3 | Goals and assists: does shot quality (MoneyPuck, credited) predict the rest of the season better than goals so far? | M |
| 6.4 | Auction prices: they rest on one auction with no true stars. Show an honest range, and test it on the 2025 auction's contracts if the contract sheet has enough of them | M |
| 6.5 | Prospects: does World Juniors scoring add anything to the model? (Past tournaments, if a public source allows it) | M |
| 6.6 | Goalies: starts and save percentage for the rest of the season against what the preseason said | M |
| 6.7 | Trade value: refit the league's own lens with the trades made since, and test it on trades it hasn't seen | S |

## 7. Under the hood

| # | Job | Size |
|---|---|---|
| 7.1 | One command that runs every check in parallel, prints one line each, and says what to run for what changed | M |
| 7.2 | The live site's checks run on GitHub on every push, as the auction room's do | M |
| 7.3 | The nightly refuses to publish data that fails its own checks and keeps the last good day, with an alert | M |
| 7.4 | Dead code and doubled helpers removed; pages loaded only when opened | M |
| 7.5 | Merge the live site into staging after every live change, so the two never drift far | S |

## 8. Clean up staging before a big update

| # | Job | Size | Done when |
|---|---|---|---|
| 8.1 | Every page on one list: what it's for, what else shows the same thing, how it was used in the tests | M | The list, with a suggestion for each: keep, merge into another page, or drop |
| 8.2 | Do the merges that lose nothing (staging), with old links still working | L | Fewer pages, every number still findable |
| 8.3 | Model changes worth trying, each tested on past seasons | L | Only what beats today's model, with a before-and-after list of players |
| 8.4 | Code nobody uses any more: list it, take it out where a test proves it's unused | M | A smaller download, all checks pass |
| 8.5 | One page for the owner: what I'd drop, change and keep, with links | S | Ready to say yes or no to, line by line |

## 9. Making it your own, and everyday comfort (staging)

Added December 23 at the owner's word: when the list is done and there is usage left, use it, on the look of the site, on letting each
person set it up their way, and on small everyday improvements. Taken up alongside the other sections as helpers come free.

| # | Idea | Why | Size |
|---|---|---|---|
| 9.1 | **Settings, on one page:** team, start page, dark / light / same as the phone, an accent in your team's color, text size, compact or roomy rows, the tabs at the bottom of a phone, times in your own time zone, what a tap on a name does | The choices exist in eight different places, or not at all | M |
| 9.2 | **Take it with you:** one code or link that moves your whole setup (settings, favorites, My Page, watch list, notes, plans) to another device; reset to normal | Everything is kept on the device, so a new phone starts empty | M |
| 9.3 | **Tables your way** (3.5): choose and order the columns, rows compact or roomy, kept for each table; save a set of filters under a name | The most used thing on the site | M |
| 9.4 | **Your own notes and tags on players:** "untouchable", "shopping", "target", a private line of text; shown next to the name, a filter in every player table, and respected by the Trade Finder | Every manager keeps this list somewhere else today | M |
| 9.5 | **Your categories:** say which ones you're giving up, and pickups and trade ideas weigh the rest | Punting is the league's most common strategy, and the site treats all 15 alike | M |
| 9.6 | **Copy for the group chat:** the matchup, a trade, a lineup or a player as a few clean lines of text, next to the picture | The league lives in a group chat | S |
| 9.7 | **Undo** after anything that removes or resets something, instead of "are you sure?" | Fewer questions, no lost lists | S |
| 9.8 | **Back to where you were:** filters, open cards and the place on the page kept when you come back from a player | The most common annoyance on a phone | S |
| 9.9 | **What's new:** the last changes to the site in plain words, once, with links; a page with all of them | Managers find new things by accident | S |
| 9.10 | **Swipe or arrow keys** between weeks, teams and the players of a list | Fewer taps for the most common step | S |

## 10. Ready to switch over (staging to live), and the next round of comfort

Added December 23, 07:45 UTC, with sections 1 to 9 built. First what could go wrong on the day staging becomes the live site, then more
of section 9.

| # | Job | Why | Size |
|---|---|---|---|
| 10.1 | **Done.** **Rehearse the switch in a copy:** merge staging into the live branch, run the nightly's steps on it, open the result, and go back again | December 30 should be a button, not an adventure | L |
| 10.2 | **Done.** **Devices that already know the site:** a phone with the live site's saved settings, stars, plans and offline copy gets the new version | Nobody may lose his lists or be stuck on the old pages | M |
| 10.3 | **Done. "Where did it go?"** Somebody who uses the live site every day does his ten usual things on staging, on a phone | 22 pages moved; old habits are the test | M |
| 10.4 | **Done.** **One evening, fourteen people:** an auction night played by personalities (eager, slow, lost, on a bad phone, commissioner under pressure), start to Fantrax entry | The room was changed a lot since its last test with fresh eyes | L |
| 10.5 | **Done.** Auction leftovers: a big-button bid view, two orange Bid buttons in My plan, small links, the strip that covers a line | Known, small, visible on the night | M |
| 10.6 | **Done. After the auction:** pictures for the group chat (best value, biggest win, money by position, a card per team), and one click from the results to next season's contract sheet | The evening ends with something to share, and nothing typed twice | M |
| 10.7 | **What does that mean?** Tap a short name (WAR, Cor, RFA1, surplus) anywhere for a line in plain words. **Done:** the search box, "Words on this page" at the foot, a finger held on a heading | New managers, and everybody in October | M |
| 10.8 | ~~Weekly win odds of all teams worked out at night~~ **Measured, not built:** on a slow phone the whole home page takes about 0.7 s of work and Power Rankings about 2 s, in pieces of a sixth of a second at most, filled in while you read. A nightly file would add a download and a second place for the odds to disagree | Power Rankings, home and live open faster on a phone | – |
| 10.9 | **Done.** A count of what needs you on the phone's My team tab; the reason in My Page's Market Movers; "Worth to you" follows your categories | Small things from "Added along the way" | S |
| 10.10 | **Done.** The league guide, rewritten for the new menu: 7 pages that read on a phone in place of 32, with links and fresh pictures | It still named the old pages | M |

## 11. Every week, a little easier

Added December 23, 08:30 UTC. Things a manager does every week or every day, made shorter.

| # | Job | Why | Size |
|---|---|---|---|
| 11.1 | **Done.** **Try a lineup:** put players in and out of next week's lineup and see your chance to win and each category move at once; start from Fantrax's lineup or the best one, copy the result for Fantrax or the chat | The site says what is best, but not what your own idea is worth | L |
| 11.2 | **Done.** **A star keeps the view:** star a page with its filters and tab (Transactions, my watchlist, defensemen under 24), and put it on the phone's bar | A star opens the page's front door today, not where you were | M |
| 11.3 | **Done.** **Your Dashboard:** hide a card you never read, move one up, back to normal in one tap | My Page is for builders; most people only want one card gone | M |
| 11.4 | **Done.** **On the phone's home screen:** the number of things that need you on the app's icon, and a long press that offers Lineup, Live and Trade | One look, without opening it | S |
| 11.5 | **Done.** **A smaller first download:** the auction's code only comes with the auction's pages, the long texts (Rules & Methods, old news) with theirs | They were about a third of the code a phone loads on the first visit (677 KB, now 470) | M |
| 11.6 | **Done.** The short version of the auction goes to the room's chat when it ends, and its record is kept for the 2028 page | Ends the evening by itself | S |
| 11.7 | **Done (with 12.1).** Everything timed and tested again after tonight's merges: slow phone, all browsers, dates through July, the hosting setups | Many hands were in the same files | M |

## 12. After the merges

Added December 23, 09:30 UTC, from the helpers' own lists of what they'd do next.

| # | Job | Why | Size |
|---|---|---|---|
| 12.1 | **Everything tested again on the merged staging site** (was 11.7): Safari's and Firefox's engines, slow phone, dates through July, the hosting setups | Many hands were in the same files | M |
| 12.2 | **Done.** **Try a free agent in your lineup:** from the Pickup Planner straight into Try a lineup, with the drop that makes room | The planner says who helps; this shows by how much in this week's matchup | M |
| 12.3 | **Done.** A tried lineup as a link, for a co-manager or the group chat | Copying text loses the numbers | S |
| 12.4 | **Done.** "The site opens on" can be a starred view; the bar at the bottom of a phone at the largest text size | Small things from tonight's helpers | S |
| 12.5 | **Done.** **Team Hub in cards you can move and hide**, building only the open tab | The Dashboard has it now; Team Hub is the page people live on, and the slowest to build | M |
| 12.6 | **Done.** The signed-out auction pages each say what they hold (Market, Board, Bid history, Results), not all the same sentence | A manager who follows a link before the auction learns nothing there | S |
| 12.7 | **Done.** **A test evening by strangers:** three made-up managers who never saw the room get only the invitation and the quick guide, on a phone | The last thing to find out before real people try it | M |
| 12.8 | **Done.** **The data every page loads:** league.js is 425 KB of a first visit; find what only one page needs and load it there | It is now the biggest part of the first download. Now: 343 KB of data before the first page instead of 625, the rest right after it; on a slow phone the first page is there after 6.2 s (this morning 7.7, the live site 8.7) | M |

## 13. The next round

Added December 23, 10:40 UTC: what the last helpers and the pass over every page by eye left behind.

| # | Job | Why | Size |
|---|---|---|---|
| 13.1 | **Done.** Look at every page by eye once more: light theme, a laptop's width, a tablet | Scripts find what is broken, not what is ugly. The phone and the auction room are done | M |
| 13.2 | **Done.** **The pickup without the call-ups:** next to "2 players have to go", what the week looks like if only the free agent comes in | The best lineup may call up two of your own players; often one move gets most of it | S |
| 13.3 | **Done.** Roster spots counted in one place in the engine too (`E.lineupCheck` has its own sum) | Two sums can drift apart. A check compares them every night until then | S |
| 13.4 | **Done.** The largest text size on the last four pages where something sticks out (Settings, Matchup, My plan, "My team" in the bottom bar) | Some people read at that size | S |
| 13.5 | **Done.** Auction on a phone: shorter rows on the Market page; on a laptop, team names on one line on the Board | Seen in the pass by eye | S |
| 13.6 | **Done.** Prepare a page's next view while it is idle (Team Hub's Season takes 0.4 s on its first tap on a slow phone) | The one tap that got slower when the page got faster | S |
| 13.7 | A real person who has only the invitation | Made-up strangers found 21 things; a real one will find others | Owner |

## 14. Open anywhere, tell us anything

Added December 23, midday (UTC). The first five are done.

| # | What | Why | Size |
|---|---|---|---|
| 14.1 | **Done.** **One visit is enough to open the site without a signal:** every page, Rules & Methods and the auction pages included | A first visit saved nothing, so a phone needed two before a plane or a rink | S |
| 14.2 | **Done.** **"Something wrong here?" at the bottom of every page:** a message with the page, the data's date and the device in it, ready for the group chat | After a big switch, "the page is broken" is no help to anyone | S |
| 14.3 | **Done.** **Keyboard shortcuts:** ? lists them, G then a letter opens a page | There were six by now, and no list | S |
| 14.4 | **Done.** **Auction: before it opens:** the opening and the close of the contract calls for your calendar; the commissioner sees who hasn't signed in and copies a reminder | The likeliest way an auction goes wrong is somebody who isn't there | S |
| 14.5 | **Done.** Auction: the commissioner's Teams table on a phone, with Save beside the boxes | A changed budget looked saved and wasn't | S |
| 14.6 | **Done.** **Another ten thousand random auctions** on the rules after the review (new seeds, every setting). 13,321 auctions, 1.66 million moves: one fault, fixed (HQ's rosters brought in over a sale whose player HQ had moved to another team) | The random ones found the last rare case; the review changed 13 things | S |
| 14.7 | **Done.** **A week on the new site, day by day:** Monday's lock, a midweek injury, a pickup, a trade offer, Sunday night; one person, one phone, no plan | Every page is tested; the way through a real week is not, since the merges | M |
| 14.8 | **Done.** What a manager who never opens HQ gets, read as a stranger: the links still work; the messages now use team names, readable dates and one line per player, and a new check reads all of them (`check_alerts.js`) | Half the league may only ever see those | S |
| 14.9 | **Done** (League guide, Dec 23, with a guard against a page running into its foot). The guide's pictures against the merged pages; the auction quick guide again if the room's look changed | Two passes by eye have moved things since | S |
| 14.10 | **Done.** Contract calls through a Google Sheet, with the league's real 2027 tab: every player and every way of saying it is read. Found on the way: **that tab's prices follow a dearer formula than the site's** (question 21 in `docs/AUCTION_DECISIONS.md`); the room now says so when it's pasted | The owner may choose the sheet; it had only been tried with made-up rows | S |

## 15. Small things found by looking (December 23, midday)

| # | What | Why | Size |
|---|---|---|---|
| 15.1 | **Done.** Team Hub: the live-score tile follows the live score like every other page, without moving the week you picked in the lineup card | It shows the morning's number when you open the Team Hub directly during games | S |
| 15.2 | **Done.** Compare and the trade page's "Who wins when": charts as wide as their card on a big screen | They stop at 900 px and leave a gap beside them | S |
| 15.3 | **Done.** Schedule Tools: one shade of blue for one number of games, in every week | The same number can look better or worse from one column to the next | S |
| 15.4 | **Done.** A longer random-auction run on GitHub with every push (five minutes, new auctions each day) | The two rare cases found today needed 3,200 auctions; the usual 40 seconds reach about 170 | S |
| 15.5 | **Done** for the Offseason Planner (all seven seasons fit; the Season Grid has 27 weeks and stays wide). The widest tables at a laptop's width (Offseason "Roster by season", Season Grid, Prospect rankings): fit without scrolling sideways, or start with the columns that matter | Three of them still scroll on a 1360 px screen | M |
| 15.6 | **Done.** Team Hub, Strategy: say each piece of advice once | The same long sentence can stand under two players | S |
| 15.7 | **Done.** Data & Updates in plain words: what is up to date, what isn't, and what to do about it | It's the page the owner opens when something looks off | S |
| 15.8 | **Done.** The first minute of somebody who has never seen the site, on a phone, from the link in the group chat | Fourteen managers will do this in the same week if staging goes live | M |

## 16. What a phone shows, and a trade in short

Added December 23, afternoon (UTC).

| # | What | Why | Size |
|---|---|---|---|
| 16.1 | **Done.** On a phone, every wide table starts with the column you decide on: the feed's moves read as entries (player, what, when, who, value), cap space beside the team on Commissioner Checks, whose player it is beside the name in the injury report, trade partners and depth notes as a list | Three or four of twelve columns fit; they were the first ones, not the useful ones | M |
| 16.2 | **Done.** The trade partner "fit" needs both sides: 0 when one has nothing to offer | The last-placed team came first for five teams, while the page said such a team ranks low | S |
| 16.3 | **Done.** **A trade in short:** a line per team (helps or costs, and why) and its numbers side by side, above everything else | The answer was spread over three cards | M |
| 16.4 | **Done.** **The standings with this week's score added**, and on Sunday night on Home and the Team Hub | Fantrax files a week hours after its last game; until then every page showed the old record | S |
| 16.5 | **Done.** What needs me today: a better lineup for a lock more than four days away is no warning; the goalie watch lists only the teams that are short before anybody has played | Orange every Monday evening is orange nobody reads | S |
| 16.6 | **Done.** **The days before the trade deadline, lived** as a buyer on a laptop and a seller on a phone, January 26 to 30: the deal's answer and its buttons in one card, roster spots counted (every team is full, so somebody usually has to go), the page says what to do as a buyer or a seller, old deal links say what came of them | The league's busiest week; its pages are tested one by one only | M |
| 16.7 | **Done** (25 faults fixed, each with a test unless noted). **Everything that went into staging today, read again by somebody who didn't write it** | About 60 changes in one day by several hands | M |
| 16.9 | **Done.** **Good and bad in blue and red**, a choice under Settings | Green and red are nearly one color to the most common kind of color-blindness; in 14 managers there may well be one | S |
| 16.8 | Done (Dec 23): the last week, the three playoff rounds and the day after, each as a team still in it and one that is out. Title odds follow the live score of the round being played (a team down 1-10 was still the favorite); standings and odds tables drop the projection columns once the season is settled and say where each team's season stands; the last round is "the playoff final" everywhere; free agents are ranked by next season for a team that is out | The same as 14.7 for the weeks that count most | M |

## 17. The whole year, and the day the league sees it

Added December 23, 13:00 UTC.

| # | What | Why | Size |
|---|---|---|---|
| 17.1 | **Done.** **Summer on the Dashboard and the Team Hub:** "What needs me today" names the contract calls still to make and then follows the Offseason Planner's next step up to the auction; cap space is next season's; the Team Hub has no lineup view until autumn | From April to September the first page said "nothing needs you today" with four contracts to decide | S |
| 17.2 | **Done.** **Player pictures** under Settings: photos, initials or names only | Long lists load less, and a phone's table has room for one more column | S |
| 17.3 | **Done.** **A picture for the group chat** (`docs/NEW_SITE_FOR_THE_CHAT.png`) for the day the new version goes live: four screens and five lines, made by one command | A message with a picture gets read; the text for it is in docs/GO_LIVE.md already | S |
| 17.4 | **Done.** The same for the auction's test night (`docs/TEST_NIGHT_FOR_THE_CHAT.png`) | The invitation is text only | S |
| 17.5 | **Done.** Pages read out loud, with a screen reader's own view of them: the order was right everywhere; week lists were read with their buttons' names, and 150 buttons in ten lists were all called "Open", "Deals", "Draft" or "Copy". Now a rule in the links check | The automatic check finds missing names, not a confusing order | M |

## 18. What the last reviews left, and the auction read out loud

Added December 23, 13:20 UTC.

| # | What | Why | Size |
|---|---|---|---|
| 18.1 | **Done** (players under 23 stand apart, "only for an offer you can't refuse"). **Who a rebuilding team should sell:** its first name on the Strategy view was a 20-year-old on an entry deal | A list a manager laughs at once isn't read again | S |
| 18.2 | **Done** (said by the page, not shown: a new bid while three or fewer are up or on a player you're after, one minute and ten seconds left, who went where). The auction room read out loud: a new bid, being outbid, the clock running out | A manager who can't see the room well should be able to bid | M |
| 18.3 | **Done** (also from the player page, the activity list, The Weekly and My Page). A trade in the league feed opens its own entry in Trade History | From "who traded?" to "who won it?" in one tap | S |
| 18.4 | **Fits already** since the table took short names. Three-team deals on a phone: the third column of the short answer is cut | The table is as wide as the names | S |

## 19. The next comforts

Added December 23, 14:20 UTC. Small things a manager would use every week.

| # | What | Why | Size |
|---|---|---|---|
| 19.1 | **Done.** **Deals you're working on:** keep a trade on the Trade Machine, see what it is worth now against the day you kept it, and hear when it can't be made any more | A deal takes a week of messages; the site forgot it at once | M |
| 19.2 | **Done.** **A tablet held upright:** the search hint fits, five tiles stand three over two. 22 pages looked at, the rest was fine | Nobody had looked at that size since the menus changed | S |
| 19.3 | **There already** (Alerts page: a calendar to subscribe to, per team). Lineup locks in your own calendar | | |
| 19.4 | **Done.** **A player's page is a third shorter on a phone** (7,300 px to 4,600): the later cards start as a heading and a line with the answer in it, and what you open stays open on every player's page and the next visit | It is the longest page on a phone | M |
| 19.5 | **Done** (one fix: turned on its side, the list of things to try covered the players). **What the auction room looks like on a tablet and on a TV**, by eye, with 14 teams in it | Test night will have all of them | S |
| 19.7 | **Done.** **Commissioner Checks on a phone:** 2,900 px instead of 5,300; what needs somebody is in "This week" at the top, the rest starts as a line | The commissioner opens it on a phone before each lock | S |
| 19.6 | The auction's history: a new commissioner password and view-only links stand in it. **Done** | Everybody should see who was let in | S |

## 20. Paper, honesty and a real trade

Added December 23, 14:15 UTC.

| # | What | Why | Size |
|---|---|---|---|
| 20.1 | **Done.** **My plan on paper:** one or two pages with your targets, your stops, room to write who got them, the budget and the best 15 left at each position. (Printed before, it had none of the prices) | An auction night when a phone dies or the wifi does | S |
| 20.2 | **Done.** Settings say so when the browser can't keep a choice (full, or a private window); they said "done" | Nothing is said to be so when it isn't | S |
| 20.3 | **Done.** **Test night in a Codespace:** one that was forgotten goes quiet after four hours without anybody in the room, so it stops by itself; the guide says GitHub stops every one after 12 hours | It would have run on and used up the free hours | S |
| 20.4 | **Done** (what it found is fixed, on the live site too: a trade whose halves come on two nights is one trade everywhere, dead cap is paid once and by the team that drops the player, a move is in one morning's message instead of two, a contract dropped today leaves its dead cap at once). **A real trade arriving from Fantrax,** rehearsed through the nightly build and the live rosters: players, a pick, cap space, an IR slot, a drop with dead cap, two halves seen on different nights | The deadline is January 29, and only made-up links have been tried | M |
| 20.5 | **Done** (14 faults, fixed: a kept deal could be removed by a second tap or by another tab, cards on a phone closed by themselves when their heading changed, the printed plan promised one page and took two, Start Here ran off a 320 px phone). A fresh read of everything written on the morning of the 23rd | Whoever wrote it reads past their own mistakes | M |
| 20.6 | The heavy checks on the newest version: the full-size auction, the server group, speed limits for the three newest pages | They last ran before the merges | S |
| 20.7 | **Done** (22.6). The switch to live and back rehearsed once more in a copy, on the version that would go live | It was rehearsed on an older one | S |
| 20.8 | **Done.** **Past seasons:** the nightly files a finished season whole (43 KB) and closes the book a week after the final. The Record Book gets "Past seasons": champions, best weeks of all time, every team over all seasons, each season's review with the names of then. 2025-26 can be typed in (docs/COMMISSIONER.md). It shows by itself next summer; 34 checks | A new season would have wiped the old one's records, playoffs and review | M |
| 20.9 | **Done.** "Only use the nightly update" with newer rosters on the page did nothing in Safari's engine: the reload now waits for the panel to close | Found by the Safari run on GitHub | S |
| 20.10 | **Done.** **World Juniors without upkeep:** the nightly reads the scores and who plays whom in the playoffs from NHL.com (live site; nobody types pairings in any more). On staging the page shows them: scores, group standings, how each country finished, and the day's results above the prospects' lines | It was the one thing the commissioner had to add by hand, in the week this run ends | S |

## 21. Less code, the first second, and small honest things

Added December 23, 15:00 UTC.

| # | What | Why | Size |
|---|---|---|---|
| 21.1 | **Done** (almost nothing to take out: two helpers and a dozen style rules; in exchange a check that every name the code uses exists, which found a fault within the hour). Code nobody runs: open every page and press everything with Chrome counting which lines run; what never does is read by hand and, if it has no use, taken out | The site has had many hands in it. Less code is less to load and less to break | M |
| 21.2 | **Done** (5.0 seconds instead of 6.6: the Dashboard no longer waits for the other pages' code). The first second on a slow phone: what is on the screen after one, two and four seconds of a first visit, and what holds it up | 6 seconds to the first full page is better than the live site's 9, still long for a link from the group chat | M |
| 21.3 | **Done** (the live job sends them, staging shows them; first use on the next game day, December 26). A traded draft pick with its new owner the same evening, like the players | Picks wait for the nightly today; it matters in the last week of January | S |
| 21.4 | **Done, live** (it now compares with exactly what the last message was built from; about 20 of 130 lines were repeats, and two had been missed). The morning message says an injury or a line change once, not again the next day | Those have a date but no time, so both mornings count them | S |
| 21.5 | **Done** (every page uses one sign; two mixed them). One minus sign for every negative number; the trade page's note about "how the league trades" in plain words | Small, and seen on many pages | S |
| 21.6 | **Done** (one page up to 19 players). The printed auction plan: fewer "best of the rest" when your own list is long | With 15 players or more on it, it takes two pages | S |
| 21.7 | **Looked at, nothing to change:** it runs a minute after the build, so only a trade in that minute could look wrong. The check of the data's sources (Data & Updates) on the evening of a trade: does it cry wolf? | A false alarm on deadline night would be read by fourteen people | S |

## 22. Ask it, follow it, decide it

Added December 23, 15:50 UTC.

| # | What | Why | Size |
|---|---|---|---|
| 22.1 | **Done.** The search box answers simple questions: "cap space Gators", "who has Makar", "when do lineups lock", "playoff odds". It answers only when it understands every word | Most visits are for one fact | M |
| 22.2 | **Done.** What became of a trade: under each deal in Trade History, where every piece went next, with a link to that deal | "Who won that trade?" is asked for years in a dynasty league | S |
| 22.3 | **Done** (`docs/BEFORE_AND_AFTER.pdf`). Today's site and the new one side by side, with what would be gone | The go-live decision should take five minutes, not an evening of clicking | S |
| 22.4 | **Done** (four faults, fixed: with a kept deal, or on the first visit after a week ended, the Dashboard stayed empty when the later code was lost; a slow tap opened over another page). A fresh read of the code that splits the Dashboard from the other pages | It decides whether the site opens at all, so it gets a second pair of eyes | S |
| 22.5 | **Looked at, already there:** "Moves in Dynasty Puck" on his page lists every add, drop and trade on file, each trade with its link. A player's way through the league, from the first trade on record to today's team | The same question as 22.2, asked from the player's side | S |
| 22.6 | **Done** (the full-size auction 21 of 21; the switch, a night after it and the way back in a copy). The heavy checks once more on the version that would go live, and the switch rehearsed with it (20.6, 20.7) | A yes can come any day until December 29 | M |
| 22.7 | **Done.** Type a trade as you would in the chat: "Makar for Quinn Hughes", "Leonard and a 1st for Makar", "Makar vs Hutson", "Gators vs Bullies" | Filling in both sides of a trade by hand takes several taps and searches | S |

## 23. Thirty-one errands (December 23)

Two testers used staging like managers: they saw only the screen, one on a phone and one on a laptop, and had 31 things to do ("find the
cheapest goalie who helps this week", "what does he cost in 2028?", "why is my rival ahead of me with fewer wins?"). They came back with 38 stumbles.

| # | What they stumbled over | What it is now |
|---|---|---|
| 23.1 | A player's cost in later years took three pages | **Done.** "Contract by season" on every player's page, signed years and expected ones |
| 23.2 | A negative dynasty value looked like a mistake | **Done.** It says why: the wins he should bring, less his salary |
| 23.3 | Compare only knew the full season | **Done.** Full season, rest of the season, so far |
| 23.4 | No way to watch a player from his own page; the watchlist was hard to find again | **Done.** A button, and a link to the list |
| 23.5 | A lower team with better playoff odds, without a word | **Done.** The Standings say why |
| 23.6 | Lock times only in Eastern time | **Done.** The reader's own time stands behind it |
| 23.7 | The auction's setup form lost everything on a reload | **Done.** Kept on the device, and "Try it as a manager" opens a practice room with those rules |
| 23.8 | "Search every team" wanted a position first; "Balance it" offered things that made a deal worse | **Done** |
| 23.9 | Two pages with different cap space next summer, two answers to "weakest category", three words for one injury | **Done.** One count, both measures named, one word |
| 23.10 | "Playoff Race" and "Playoff Picture" sound the same | Left for the owner: both pages point to each other; a new name is a matter of taste |

## 24. Ready for 14 people: thirteen helpers at once (from December 23, 11 AM Central)

The owner asked to use as much of the usage as possible before Christmas. So everything that could embarrass us in front of the league gets a hard look at the
same time, each part by its own helper, and each fault comes with a test that would have caught it.

| # | What | Why | State |
|---|---|---|---|
| 24.1 | The auction's server and rules, read line by line as an attacker and as a lawyer | It has to work without a fault in summer 2027 | Done, staging: about 20 rare faults, each with a test |
| 24.2 | The auction room's pages, the same way | Fourteen people on phones, for a week | Done, staging, in two rounds: the worst was a taken-down player's bid coming back by itself |
| 24.3 | A test night played by seven kinds of people: a commissioner who doesn't code, a latecomer, a sleeper, a disputed sale | The first real evening should have no surprises | Done: two evenings, 38 stumbles, all fixed (`auction_people_browser_check.js` plays the seven people again) |
| 24.4 | The engine (values, cap, odds) against the rules, and against a second, simple version written from scratch | Every page shows its numbers | Done: 7 faults, fixed on both sites where they were live |
| 24.5 | An outside audit: records, payrolls, dead cap, contracts, graduations worked out again from the raw files, without the site's code | "Never invent stats" only holds if somebody checks | Done: 71,980 facts and 5,014 numbers on the pages match the raw files; the one real fault is fixed on both sites. The audit runs with every push |
| 24.6 | The frame every page stands on: menu, tables, search, settings, the offline copy | One fault there is a fault on 50 pages | Done, staging |
| 24.7 | Trade, cap and prospect pages; and all season, live and player pages, at every time of the year | Most of the season is still ahead | Done: every fault that could be seen this season is fixed on the live site too |
| 24.8 | The nightly, the live scoreboard and the emails: what happens when a source breaks, a night is skipped, the season ends | Nobody watches it from January to the summer | Done and live: the first refresh with the new rules ran green on December 23 |
| 24.9 | Better models, only where they win on games they haven't seen | Better numbers, no guesses | Done: shutouts counted, pick values follow the settings; nine other ideas tested and dropped (`docs/wip/model-changes.md`) |
| 24.10 | Faults planted on purpose, to see which ones the checks miss | A check that can't fail is no check | Done for the models, the auction's rules, its server and its alerts. The checks caught 57 of 119 faults planted in the server before and 101 after the work on them, in the alerts 19 of 55 and 43 of 55; most of the rest makes no difference anybody could see. The code that runs unattended during games is next (31.14) |
| 24.11 | Every instruction for the owner and the managers, followed word by word | A document that is wrong is worse than none | Done: a check now compares the buttons, files and settings the instructions name with the real ones |
| 24.12 | Every page looked at on four screen sizes, light and dark | The look decides whether people come back | Done, staging; `look_check.js` keeps it |
| 24.13 | The auction played by a second rule book, written from the league's documents alone in another language, move by move against the room's | Two rule books that agree on thousands of auctions are hard to argue with | Two finds, both fixed; it also settles an argument afterwards (`auction_referee.py` on a copy of the server's folder). Going on with more auctions |
| 24.14 | The list of small leftovers from the last days (large text, old team names, tiny phones) | Small things add up on the first evening | Done |
| 24.15 | Shutouts and wins counted as whole numbers in the odds | A shutout tie was too rare in the odds (61% of this season's possible matchups; really 71%) | Done, staging: shutouts are counted (72%), better in all five past seasons; wins come out the same either way and stay as they were |

## 25. After the helpers: one piece again (from December 23, evening)

| # | What | Why | State |
|---|---|---|---|
| 25.1 | "Last players": the commissioner ends an auction evening without leaving anybody half sold | At a test night the board is always full, so "End" could never be pressed | Done, staging |
| 25.2 | A second errand test: about 42 errands, four people who have never seen the site | The first one found 38 stumbles | Done: twelve fixes. The worst: a playoff chance printed next to the wrong team |
| 25.3 | The whole of today's work read once more by somebody who wrote none of it | Many hands, one site | Done: ten real faults, all fixed. A third reading, of this evening's changes, is under way (28.6) |
| 25.4 | Going live rehearsed again with the final version, and the way back | The last rehearsal was 200 changes ago | Done December 23, 9:25 PM Central, with the shorter menu, in copies: prepare, switch, all 69 old addresses open, and back again |
| 25.5 | How fast each page opens, measured again | Every fix adds a little | Now 31.7 |
| 25.6 | `docs/BUILD_NOTES.md` sorted by topic instead of by date | The next maintainer looks for a part, not for a day | Done December 23: fifteen topics, no line lost, 33 overturned notes marked, a table of 32 ideas already tried |
| 25.7 | The pictures for the league chat, the before-and-after PDF and the guides with today's screens | They show buttons that have moved | Now 31.11; the guides are 30.1 and 30.2 |

## 26. The last two days (added December 23, 2 PM Central)

| # | What | Why | State |
|---|---|---|---|
| 26.1 | Two short videos for the league chat: how to bid, and the new site | Managers watch 40 seconds sooner than they read a guide | Done: 27.8 |
| 26.2 | The auction played by the referee with new random seeds, a few hundred at a time; then every night on GitHub, without ever sending an email | A rare fault shows up in the thousandth auction, not in the tenth | 240 new ones played: 28 differences, 27 settled (four small faults in the room fixed, the others the referee's), one being looked at. Every push now plays 80 other ones on GitHub, with a mark and never an email |
| 26.3 | The auction's price estimates tested: how often did real prices land inside the range the site shows? | Every plan and every "worth it?" in the room leans on them | Already done (section 6 of `docs/wip/model-changes.md`): half of them, on 2026 and on 2025, as the pages say |
| 26.4 | The Playoff Picture's chart and table from the same simulation | They can differ by a point today | Done: the chart's last point is the simulation the tables show |
| 26.5 | "Win chance day by day" on the Dashboard opens the chart itself, not the top of the live page | Found by the second errand test | Done |
| 26.7 | More fresh eyes on the look: the Free Agent Finder's first row further up, draft picks a line per season, "Contract by season" whole on a laptop, charts and contrast | What the look helper found and had no time for | Done, staging: every page looked at on a phone, a tablet, a laptop, a wide screen and with larger text; `look_check.js` keeps it |
| 26.6 | World Juniors rosters: Finland (due December 24), Latvia (December 25) | The live site's World Juniors page starts on the 26th | Finland's is in (announced December 23, the same 25 as in camp). Latvia: look on the 25th |

## 27. While there is time (added December 23, 2:40 PM Central)

| # | What | Why | State |
|---|---|---|---|
| 27.1 | The site and the auction room as a phone from 2021 shows them (iOS 15, Chrome 95), and a plain sentence on anything older | With 14 managers somebody has one, and nobody looked yet | Done, staging: iOS 15 and Chrome 95 show and work everything; older ones get the plain sentence (`oldphone_check.js`) |
| 27.2 | Fifteen things managers do every week, counted in taps and seconds on a phone, the worst ones shortened | Comfort comes from fewer taps, not from more pages | Done, staging: the fifteen jobs counted before and after (`docs/BUILD_NOTES.md`); on a phone the free agents' page opens in its real order and compares the best two in one tap |
| 27.3 | The change to 2027-28 rehearsed in a copy with the checklist in hand, as a commissioner who doesn't code | It happens in August, when nobody is at the keyboard | Done: five things that would have gone wrong in August are fixed, and a sheet without the new auction stops the build and says so (`check_newseason.js`) |
| 27.4 | One auction on the real clock: 14 simulated managers from December 23 until it's over, nights included, with the server stopped or killed every seven hours | Every other long test moved the clock by hand | Done: 31 hours, 48 players sold, no difference. At 6 PM Central on the first evening the machine under it was switched off for 41 minutes: it came back by itself, paused, with every price and leader right and the clocks stopped at the second it went down |
| 27.5 | A team can be renamed: in the settings file that one line is enough, and Commissioner Checks says when a team has a new name in Fantrax | Changing only the name stopped the nightly | Done, both live and on staging |
| 27.6 | GitHub's building blocks (`actions/checkout@v4` and so on) moved to their newer versions | GitHub calls the ones in use outdated; they run, with a notice | Not now: on the summer checklist. Nothing breaks today, and a change here could |
| 27.7 | "Last players" at a set time: "no new players after 10 PM" happens by itself | So the commissioner doesn't have to watch the clock on the last evening | Done, staging |
| 27.8 | Two 40-second films for the group chat: the auction room, the new site | A film says in the chat what a guide can't | Done: `docs/AUCTION_IN_40_SECONDS.mp4`, `docs/NEW_SITE_IN_40_SECONDS.mp4`. Make the second one again on go-live day |
| 27.9 | The small findings of the last reviews, one after the other; and one more review of the day's changes by somebody who wrote none of them | Fourteen small things were known and left | Done: fourteen findings (eleven fixed, two needed nothing, one measured: 28.4) and the review |

## 28. The last lap (added December 23, 4 PM Central)

| # | What | Why | State |
|---|---|---|---|
| 28.1 | A commissioner who has never seen the auction room runs a small test night from the printed guide alone | It's what the owner will do in January; everybody who tested so far knew the room | Done: she got through the evening; "Bid for a team" had a team filled in and the start time was hard to find, both fixed |
| 28.2 | Every file the auction hands out opened in a real spreadsheet program: accents, amounts as numbers, totals equal to the room's | The results get typed into Fantrax from it | Done, staging: 111 checks, read back in LibreOffice; every file now has its columns in the same order |
| 28.3 | One manager on a phone and a laptop at the same time: one asleep, one offline | People will do it without thinking | Done, staging: what one device does shows on the other within a second, and neither undoes the other, also after an hour offline |
| 28.4 | How sure the season odds should be: with September's data one team stood at 99% for the playoffs | Too sure early in a season; changed only if past weeks prove it | Done, staging: measured on six past seasons with real roster moves. They were too sure; now of the practice teams told 88%, 88% make it (84% before) |
| 28.5 | The season simulation and the live odds in half the time | The slowest thing the site does on a phone | Done, staging, and the roster what-ifs in a third: 4,257 results the same to the last digit |
| 28.6 | This evening's changes read by somebody who wrote none of them | Every earlier reading found real faults | Done: no fault in the changes. It did find that `tools/alerts.js` started by hand with a mistyped word would write to all 14 teams; now only GitHub can send (live) |
| 28.7 | Bugs planted in the auction server and its alerts, to see whether the tests notice | It was done for the rules and the engine; both times real holes turned up | Done, with 24.10. One real fault found and fixed: a bid that a restored backup had taken back came back after a restart |
| 28.8 | A second round of cutting inside the pages | The owner asked what can go; fewer words and cards on the same pages | Done, staging: on a phone the long secondary cards start closed, with their answer in the title line (Rules: seven screens, now two and a half) |
| 28.9 | Advice that contradicts itself: call-ups judged one by one, the same team and week on every page | A useless move could ride along with a good one | Done, staging: one lineup decides on every page, in the alerts and in the Pickup Planner, and a change has to earn its place by itself |
| 28.10 | Season odds in the summer, before the auction | With half-empty rosters they mean little: a label or nothing | Done, staging: until nine in ten lineup places are signed, one plain sentence instead of the odds |

## 29. With what is left (added December 23, 7 PM Central)

| # | What | Why | State |
|---|---|---|---|
| 29.1 | The league's numbers in a Google Sheet: a formula to copy for rosters and contracts, cap, standings, scores, stats, values, picks, dead cap | The commissioner's sheets are filled by hand today | Done, staging; the addresses work from the switch on |
| 29.3 | Auction: a team is outbid on one player while its max on another waits for the same money. The max answers where it was just outbid (a setting) | The last answer on the decision sheet that needed building | Done, staging, in the rules, the referee and the random auctions |
| 29.4 | 380 whole mock auctions with new seeds, after every change to the money rules | Three of them broke a rule: $0.1M saved on a hometown player was spent, he was lost, and a roster spot couldn't be filled | Done, staging: the minimum is kept in full until he's won |
| 29.5 | The evening's changes read by three people who wrote none of them: the site, the auction, the build | Every earlier reading found real faults | Done |
| 29.6 | The site and the auction room compared with what managers praise and miss in other tools | Fresh ideas from outside, comfort first | Done: about 15 gaps. Choosing which phone alerts you get is built; under way: an "ending soon" alert, quiet hours, a nudge for unused nominations, hiding a player, sorting the players up for bids, a notice from the commissioner, dated rule changes, the summer's dates in the calendar, a card for whoever takes over a team |
| 29.2 | Checks that couldn't fail: "too wide for the phone" was measured with a ruler that grows with the page | Seven checks had it | Done |

## 30. The owner's list of December 23, 8 PM Central (comes before everything else)

| # | What | In their words | State |
|---|---|---|---|
| 30.1 | A PDF on the auction room for the league's commissioner, who is another person: try it alone in ten minutes, what to look at, a test with a few managers, the rules to decide | "separate documentation for that offseason auction so I can send to the league commisioner to test out a bit" | Done and sent: `docs/AUCTION_FOR_THE_COMMISSIONER.pdf`, six pages; every step walked on the published test site |
| 30.2 | A PDF on the new site for the rest of the league. PDFs from now on, films only as an extra | "the same sort of updated documentation for the rest of the league. MP4 was cool but a PDF of sort probably is better" | Done: `assets/Dynasty-Puck-HQ-Guide.pdf`, eight pages by what a manager wants to do, with the final screens |
| 30.3 | The model changes on one page, yes or no, each with its test | "need confirmation on the models" | Done: `docs/MODEL_CHANGES.md` and PDF |
| 30.4 | A harder look at every page: keep, join, out of the menu, gone; and what is missing. Measured by what a manager in this league decides during a week and a year, and by what Fantrax already shows | "some might not be needed whatsoever ... what is "too much" and what is too little. Try to tailor everything to the dynasty league as you know it from fantrax" | Built, on staging: 51 site pages are 30, 12 auction pages 7, and the four things that were missing are there. What went where and why: `docs/STAGING_REVIEW.md` |
| 30.5 | The nudge for unused nominations is a setting, off unless the commissioner turns it on | "unsure about the buy in that I would get" | Done: off by default; with it on, the commissioner gets one button, nothing goes out by itself, and each team can switch it off |

## 31. Until Saturday, December 26, 2 PM Central (added December 23, 10 PM Central)

The owner used the limit reset and gave the run until Saturday, 2 PM: "you have till saturday 2pm to do everything". In this order; new
pages only when one of these needs it (section 30 made the site smaller on purpose).

| # | What | Why | State |
|---|---|---|---|
| 31.1 | The league's PDF finished, looked at page by page, sent to the owner, both PDFs linked in the morning report | The owner's list, 30.2 | Done: the second edition, with the final screens, went to the owner on December 24 |
| 31.2 | What two fresh readers stumble over: one walks the commissioner's PDF, one runs 15 errands through the shorter menu | Nobody who built it can see it fresh | Done. The commissioner's PDF: every step worked, eight things made easier. The shorter menu: 14 of 15 errands done; all ten stumbles fixed |
| 31.3 | The practice auction without what gets in a first visitor's way: made-up sales offered for Fantrax, a warning nobody caused, clocks that run on with the page closed, the real set-up next to the practice, no way to list your own free agents | The commissioner opens it next | Done, staging (`auction_practice_browser_check.js`) |
| 31.4 | A trade during the auction entered in one form for both teams: players, picks and cap space, checked against both caps before it counts | Today it takes two entries, and between them one team looks over its cap | Done, staging: "Enter a trade" on the Commissioner page. The second set of rules, written from the text alone, knows trades too and agrees |
| 31.5 | A whole evening as the commissioner alone would run it, on the final version: set-up, 14 teams, pauses, a wrong sale, a trade, last players, results | The last such walk was before the rooms got fewer pages | Done: every number right; one real fault (the computer's teams passed their turns in a live night), fixed; nine small stumbles being fixed |
| 31.6 | The joined site read once more, page by page, for words about pages that no longer exist, doubled answers and dead code | 51 pages became 30 in one night | Done, staging |
| 31.7 | How fast each page opens, measured on a quiet machine | Every fix adds a little (25.5) | Done: on a slowed phone something to read after 2.1 seconds, against 2.75 on the live site; 45 of the 50 pages both have are done clearly sooner. The Trade Finder takes longer (readable after 2 seconds, 6.5 until its own search is through). What could still go faster is in `BUILD_NOTES.md`, for after the switch |
| 31.8 | GitHub's twelve marks green on the final version, in Chrome, Firefox and Safari's engine | The proof behind "ready for your yes" | ed61b069 (14:06 on the 24th): 12 of 12 green. To be repeated on the last push |
| 31.9 | Latvia's World Juniors roster (December 25); on the 26th the first games: scores, lines and the live scoreboard's restart looked at on the live site | The live site's next real day | December 25 and 26 |
| 31.10 | Every morning: the nightly run, the numbers it wrote, no "run failed" mail | The owner's third priority | December 24: green, numbers looked at. The 25th and 26th to come |
| 31.11 | The before-and-after PDF and the go-live steps with the final screens; the morning report closed | So a yes on Tuesday needs nothing else | Last |
| 31.12 | The owner's own part of a test night (docs/AUCTION_TEST_NIGHT.md) walked by somebody who has never seen it | The commissioner's and the managers' parts are tested; the owner starts it | Done, staging: from the guide alone the owner gets through on a laptop's browser (GitHub Codespaces); a second start shows the link again, and at the new address everybody is still signed in. Not tried: a real codespace and a real public address, only the owner can |
| 31.13 | The night's code read by fresh eyes: the auction's pages and the joined pages | A lot changed in one night | Done, staging: nine faults fixed, the worst a cap sheet left open that undid a trade. The states not looked at before (offline, playoffs, between rounds, draft day, big screens): two faults, both fixed |
| 31.14 | Faults planted in the live scoreboard and the Fantrax reader | They run without anybody watching, from December 26 again every game night | Done: of 130 faults each, the checks now catch 116 in the scoreboard (47 before), 119 in the Fantrax reader (96) and 116 in the data build's contracts, caps, picks and trades (32). One real gap found and closed, on the live site too |
| 31.15 | Every sentence the site writes itself, read by a doubtful fan, for all 14 teams | The Weekly said a team that had lost 3-10-2 had better playoff odds than before. The night on file was one on which Fantrax hadn't answered and the week wasn't booked. Fixed, on the live site too | Done, staging, the auction's own sentences too: `auction_words_check.js` holds them against the records |
| 31.16 | Two test runs on this machine never share a port, and a merge is checked for names used twice | A helper's run answered on another run's port and looked like a fault in the auction server | Done |
| 31.17 | The final version tried once more by three people who have never seen it: a manager on the day it goes live, the commissioner with the PDF as it was sent, the owner with the go-live steps | About 60 changes went in after the last such walk | The commissioner: done. With only the PDF, 57 taps from the link to the results file, all ten steps and six extras found; six stumbles fixed, and the PDF says what was missing (if the room breaks, what a skipped question means). The owner: done; the verdict was yes. The six documents now give one sentence to say yes with. The walk also found that the preview showed the live site's playoff odds (fixed: it works out its own), a check that would have failed every night after the switch, and a gap after a refused push. Three managers, old site against new: all three glad; the next matchup, the lineup and a player take fewer taps. Eight stumbles fixed, and this week's score now stands under the Dashboard's title |
| 31.18 | [docs/README.md](README.md): which document is for whom, and when | 25 files, and nothing said which to send, which to decide on and which to leave alone | Done |
| 31.19 | Every tile's number is on the page it opens, by script, for all 14 teams | "Dynasty power #5" opened a list with the team in 7th | Done, staging: four of the tiles opened a page without their number; `tiles_check.js` keeps it so |
| 31.20 | The "Yesterday at the World Juniors" card ready for the live site, tested and not pushed | A yes before the 27th then costs one push | Done, live since December 24 (32.1) |
| 31.21 | Less to send at each bid: the parts of the auction that didn't change are left out | A phone got about 73 MB in a full-size auction | Done, staging: a bid is 8 KB for a phone instead of 72 KB |
| 31.22 | The small things on the list "found, not fixed" (HQ): the same lock line twice on the Team Hub, one card on two pages, a second open tab that stays on the old team, long team names on a phone, links that change the address without the Back button | About twenty of them, each a minute of somebody's puzzling | Done, staging |
| 31.23 | The same for the auction room: a commissioner on a new device, several bids entered for one player in a closed night, a max set on another device, dropped players nobody listed | They come up in a real auction, not in a test | Done, staging: all ten |
| 31.24 | [STAGING_REVIEW.md](STAGING_REVIEW.md) as one page for the owner, the long list moved behind it | 4,000 words nobody reads | Done, staging: 670 words; every page's story is in [`wip/staging-pages.md`](wip/staging-pages.md) |
| 31.25 | The Trade Finder suggests the kind of deal this league makes | 25 of its 28 trades had a draft pick in them, one suggestion in ten did. And it pays about twice the model's price for a pick | Done, staging: "Trade away" and "Acquire" leave out returns the league's own trades call uneven, or say so; Draft Picks says what those trades paid |
| 31.26 | Past trades: what each team got and gave in picks and cap space, and with whom it deals; the Trade Finder says how often you've dealt with a team | In a league of 14 it matters who answers | Done, staging |
| 31.27 | A player's value for the coming seasons no longer jumps because he missed one game | One night out of the lineup moved a few prospects by a quarter or more, and back the night after | Done, staging, as model change 7: 3% closer on nine past seasons and better in each; nights with a jump of more than a quarter went from 24 to 7 |
| 31.28 | The whole site judged by a dynasty veteran who has never seen it, as a contender and as a team at the bottom: too much, too little, numbers that don't add up | The owner's own question, answered by somebody who didn't build it | Done, staging: one price for a player on every trade page, one best lineup for the week, strong and weak categories by one measure, a warning when players back from injury put you over the cap, and eleven pages shorter |
| 31.29 | A computer taps around at random on every page for half an hour, longer than the check on GitHub does | Finds what nobody would think of trying | Done: 9,279 random steps on 732 page visits, no crash and no error, two things a little too wide on a phone or a narrowed window (fixed) |
| 31.30 | The same random tapping in the auction room while an auction runs: managers on phones, the commissioner, a view-only screen, each signed in | The room was tried along planned paths and by computer bidders, never by somebody who presses anything at any time | Done, staging: more than 7,000 steps in a row without a finding at the end; what it found on the way is fixed, two of them rules of the auction |
| 31.31 | Last night's changes to the auction's engine and server read by somebody who didn't write them, with the money rules tried by a second random driver | "Work with no fault"; a bid sends only what a phone doesn't have yet, and a wrong leftover would show a wrong number | Done: seven faults, all around restarts, reloads and lost signal, none in the money. The worst two: after a server restart a device that had been signed out was signed in again, and a star set on a player could be lost |
| 31.32 | The seven model changes tested again by somebody else, with their own code | The owner asked for "confirmation on the models", and all the tests came from whoever made the changes | Done: all seven hold, two of them with a smaller gain than claimed; the page [MODEL_CHANGES.md](MODEL_CHANGES.md) is corrected, and one row there was wrong (the 2025 auction prices were not unseen). The full report: [`wip/model-audit.md`](wip/model-audit.md) |
| 31.33 | A trade shows on every page the hour Fantrax has it, valued, with its cap space | A real one came on December 24 (Hagel and Broberg for Iginla, Peterka, Dorofeyev and more): rosters were right at once, the League Feed and Past trades knew nothing until the next morning | Done, staging |
| 31.34 | The day after that trade: does every page tell it right (grades, the prices "our trades paid", both teams' caps, the discount, the power rankings)? | The first real trade since the new version was built | Done: one line in the feed, a card in Past trades (nebsnave +6.0 by today's values), the 2028 3rd with its new owner, both caps, Hagel's IR slot as the first thing to do. Nothing told twice |
| 31.35 | The commissioner's PDF followed word for word by somebody who has never seen the room, on the final version | It goes to another person, who can't ask us | Done: every step worked on the published practice auction, on a laptop and at phone size. Nine wordings and three small things in the room changed; the PDF is rebuilt with today's pictures |
| 31.36 | A second dynasty veteran reads the site for teams in the middle of the table, after the first one's points are fixed | The first read was a contender and a team at the bottom; most of the league is in between | Done, staging: a team on the edge gets a plain lean (from 60% for the playoffs small upgrades, under 50% sell what ends this season), one line on the Dashboard says whom to sell before the deadline, and the Trade Finder shows a player at his best price |
| 31.37 | "Since your last visit" told a trade or pickup twice: when it came in live, and again after the nightly update | Found while checking 31.33 for messages sent twice (the phone alerts are fine) | Done, staging |
| 31.38 | *Idea, for after the switch:* a phone alert when a trade is made, instead of in the next morning's message. The live job has the new rosters every 15 to 30 minutes on game days, and knows a trade when it sees one | Trades are the league's biggest news. It writes to the league's phones, so the owner says yes first | An idea; nothing built |
| 31.39 | Every team's own pages read once by somebody who knows hockey, for the nine teams nobody has read yet: is each sentence true and sensible for that team? | Two veterans read five teams and found a wrong word or an odd tip for almost each of them; the other nine managers would find theirs on the first day | Done, staging: all 14 teams read. Five clean, four with a wrong tip or amount, all fixed (nobody is sent to a fourth IR slot, "Make room" amounts, who sits after a trade) |
| 31.40 | A fresh reader for everything that changed on the site since the last review (evening of December 23) | About a hundred changes in a day; a second pair of eyes found something each time before | Done, staging, two of its nine fixes on the live site as well: "What needs me today" was missing for five teams, the cap space after an IR move, a table that kept the last team's players. A second pass turns its main test into a permanent check (31.45) |
| 31.41 | Thousands more made-up auctions on the final code, played again by the referee, with starting numbers never used before, on the quiet machine | GitHub's new numbers still found one case today (a sale entered by hand before the player's contract call): the room was right, the referee's reading of the saved record wasn't | Done: 1,800 new auctions (2,693 with the settled ones played again), 1,062,046 moves. One difference, and this time the room was wrong: a hometown team the commissioner had set by hand was lost when HQ's rosters were brought in again. Fixed in the room and in the referee |
| 31.42 | The main ways through the site with a screen reader's eyes only: names, order, what is announced | The automatic check looks at each page; nobody has listened to a trade being built or a lineup being checked from start to end | Done, staging: the ways through the site and every errand in the auction room, on a laptop and a phone, checked by `ear_check.js` with the names and messages a screen reader gets. No real screen reader has been tried |
| 31.43 | A lineup in Fantrax that no longer fits its spots is said: Dashboard, Team Hub, commissioner's checks, lock reminder | This morning's trade left Bethesda with 14 forwards and 5 defensemen active, and no page said so | Done, staging |
| 31.44 | The Schedule page and "Today: N of your starting skaters" go by the lineup that locked, not by the next one in Fantrax; a past week shows the players it was played with | Wrong for the traded players since this morning, and for anybody who sets the next lineup early | Done, live and staging |
| 31.45 | A permanent check: whatever changes while a page is open (a trade, an IR move, cap space, the lineup lock, another team chosen), every number is the one a fresh start would give | The reviewer compared 1,900 results by hand that way and found the old cap space | Done, staging: `check_warm.js`, 15 changes, about 1,230 answers after each. It found two stale values besides the one that started it |
| 31.46 | Trade ideas leave alone who came by trade in the last three weeks, send nobody back where he came from, and give up a player the team is built around only for an offer it can't refuse | The Trade Finder's first three deals for nebsnave gave up Hagel, who had come that morning | Done, staging |
| 31.47 | Win chances on the live site never read 100% or 0% while the week can still turn | This week's scoreboard said "100% to win" with two game days left; staging has said ">99%" since yesterday | Done, live |
| 31.48 | The go-live steps rehearsed once more in a copy, with today's version and data, there and back | About 150 changes since the last rehearsal | Done (14:27 on the 24th): live, back, and live again, with every step as written, the scoring too. Going back left the old code exactly as it was. The switch now stops when the scoring step was left out |
| 31.49 | No page stands still after a live roster change: the season odds are worked out a slice at a time before the page draws | Measured at 14:14 on the 24th: the Trade Finder stood still for 8 seconds on a slow phone, thirteen other pages for about two | Done, staging |
| 31.50 | The auction room's changes since its last review read once more by fresh eyes, before people try it | Four helpers changed it since | Done, staging: nothing left that should stop a test night. Four faults fixed, one of them a rule (equal maximums) |

## 32. The owner's message of December 24, 10 AM Central (comes before everything else)

| # | What | In their words | State |
|---|---|---|---|
| 32.1 | The World Juniors card on the live site | "something that can go to the live site" | Done, live |
| 32.2 | Staging final today: last fixes in, every check green, then nothing but what the owner names | "Am i able to review staging today and potentially push it?" | Under way |
| 32.3 | The switch, when the owner says so | "potentially push it"; on December 24: "don't push to live yet" | Said yes on the night of December 24: 32.31 |
| 32.4 | Ways to run the auction without a rented server, with what each costs and can't do | "is there a way it can just be hosted on the github without some external server thing need a list of options" | Done: [two pages to share](AUCTION_HOSTING_OPTIONS.pdf). The owner: no building for now, act as if it runs on their own PC; somebody else may take it over later |
| 32.5 | What changes between staging and live, and what is needed from the owner | "give me an update on whats changing between the staging and live and what input is needed from me to continue on" | Answered in the chat |
| 32.6 | Twelve color schemes, four for color blindness and high contrast, and colors of one's own for the background, the menu and the accent | "Need like 12 different potential options", "address different types of color blindness", "allow for customization of multiple parts" | Done, staging |
| 32.7 | A menu each person can change; "Where did it go?" stays for good | "customizable sidebars for people … needs to be kept" | Done, staging |
| 32.8 | The trade pages clean and nice, the player cards gone over with the owner | "go over the player cards with you, and ensure that the different trade things are clean and nice" | Done: trade pages tidied (32.25), the card made from the owner's picks (32.32) |
| 32.9 | A short list of advanced stats worth adding, tested, before anything is built | "am curious on advanced statistics" | Done: [the list](wip/advanced-stats.md). One clear win: all shot attempts, for shots on goal |
| 32.10 | Everything waiting for the owner in one folder on GitHub | "put the potential decisions of things you need in a folder on the github" | Done, on `main`: `docs/2026-12-24-decisions-for-you`; new ones in `docs/2026-12-24-new-decisions` |
| 32.11 | A large set of ready-made color looks | "I want a large amount of preset options" | Done, staging: 90 looks in groups, the 32 NHL clubs among them |
| 32.12 | The auction room on a laptop: six across by time left, nominations on the left, any team's roster and money on the right, chat and activity that stay put | "thinking similar to an espn fantasy football draft room"; "42 players at once would mean a 6 column format would be perfect" | Done, staging: 18 to 24 whole players in sight on a laptop, all 42 on the board's own window |
| 32.13 | No projected prices or values in the auction room | "I don't want a ton of information influencing how much people spend" | Done, staging: nothing in the auction says what a player is worth until it is over, and the server doesn't send it to anybody |
| 32.14 | The time a bid adds, exact with 42 players up, and quickly on every device | "ensuring that that is updated rapidly to the rest of the league" | Done, staging. The time added is right to the second (769 checks: 11 clock settings, 42 players). 15 browsers on one network: a bid is on the other screens in 0.16 s at the middle, 0.38 s at the slowest; with a slow line (250 ms each way) 0.67 and 0.82 s; ten bids within a second: 1.2 s at the slowest (measured again on December 24, 23:06, on the quiet machine; all 34 limits held). A bid sends 4 KB instead of 10 |
| 32.15 | Many auction rooms to click through, with a way to send opinions back, for the commissioner and a friend's Claude too | "build a ton of prospective formats and pages that I can have people look at" | Done, staging: 13 rooms (`#/try-rooms`), `AUCTION_ROOMS_TO_TRY.md`, `AUCTION_REVIEW_BRIEF.md` |
| 32.16 | A World Juniors page around our teams' prospects and the draft eligibles | "a lot of that information would have to center around already rostered players and the future draft eligibles" | Done, staging. The tournament starts December 26 |
| 32.17 | The five card looks for real: everybody picks one, at the bottom of a player's card | "I was thinking more about the visual and how it looks" | Done, staging. The owner picks what everybody starts with (number 13) |
| 32.18 | A shorter CLAUDE.md with the answers of December 24 | "yeah might as well make a new one" | Done, goes live with the rest |
| 32.19 | Where the auction could run: free cloud computers, all ways in one table | "ensure you put together the different options needed for potential hosting" | Done, three pages |
| 32.20 | The push to live on Saturday, before noon Central | "build on staging for now so a full push can be done on saturday" | Said yes: 32.31 |
| 32.21 | Trade ideas that say why: every team that could want a player, what speaks for it and what stands in the way; a young player under control, or one a haul was paid for, ranks last with the reason | "different things to be considered on why could certain things work"; "you don't have to block players, but sometimes the context has to be taken into account" | Done, staging |
| 32.22 | The hockey card, cleaned up, is the card everybody starts with; a card out of pieces and five new looks; all of them as pictures on GitHub to mark up | "I love B assuming the picture of the player will also be there"; "I want prospective cards shown in the github later so I can work on them" | Done, staging: `#/try-cards` (eleven designs side by side, "Build your own" from 25 pieces), and `docs/2026-12-24-player-cards` on `main` with a line for notes under every picture |
| 32.23 | The auction room as puzzle pieces: numbered pieces, formats, a sample auction, and the layout in words and as a code so a screenshot tells everything | "You give me those puzzle pieces ... where I am able to live assemble them, then I can take a screenshot" | Done, staging: `#/try-rooms`, 18 pieces, five formats, four starts, "Try it". Next: the owner's screenshot, then the real room looks like it |
| 32.24 | A page where each manager picks the team's color, a message for the group chat, and the answers put together | "I could send out a survey for people to decide team colors if they want" | Done, staging (`#/team-colors`) |
| 32.25 | The small trade changes: a, b and e | "14a yes. 14b sure. 14c Unsure. 14D unsure. 14e I guess so" | Done, staging. c and d stay as they are |
| 32.26 | The layout somebody built, used in the real auction room: real players, real bids | "then we can continue with that for others after I have this initial concept together" | Built and tested: "Use it in the auction room" in the builder, or Room menu, "My own". On staging since 6:31 PM Central; without an auction it opens a practice one a few minutes in, with about 36 players up. A tester played nine rooms in it: a typed amount could go to the player before (fixed), and smaller things |
| 32.27 | Use the week's allowance by Saturday, the push to live included: several helpers at a time, staging ready to switch at any moment | "Make sure you're on pace to use my weekly limit by saturday"; "Which includes the pushing to live" | Running. The push itself stays 32.20: after the owner's look and yes |
| 32.28 | Reasons on the other side of a trade too: under Acquire, whether his team might let him go and what he would do for you; reasons held against the 29 trades this league has made | "different things to be considered on why could certain things work" | On staging since December 24, 8:16 PM Central |
| 32.29 | A draft room for the minor league draft, first version, built apart from staging | "an actual draft room for our minor league draft, but that would need mega testing"; no time limit per pick | First version built: practice against the computer, and a real draft on the auction's server. Kept as `docs/wip/after-the-switch.patch`; second round done ("your turn" by push and email, one sign-in for both rooms, an outage told in the room, results as Fantrax wants them typed, a drill with 15 browsers and bad phone lines). Comes to staging only after Saturday's switch. Eight questions for the league are in its document |
| 32.30 | A short list for the owner's review on December 25: what to look at first, with the minutes it takes; the review itself played through beforehand | "not looking tonight so keep working and I'll do some review stuff tomorrow" | Done: the owner went through it on the night of December 24 |
| 32.31 | **Saturday, December 26, mid-morning Central: the new site goes live** ([GO_LIVE.md](GO_LIVE.md)) | "we're going to put everything live on saturday mid-morning before world juniors" | Said yes on December 24. New things stop on Friday evening |
| 32.32 | One new player card from B, F and "My own card", and everybody starts with it | "Initial thought on player cards is F. Basically figure out how to utilize the card format/imagery of B, F, and "my own card" then go from there" | Done: "L, Hat trick", three tabs (Season, Contract, Lately); whoever chose another look keeps it |
| 32.33 | Auction room: "My contracts" shows the roster already carried into next season, spot by spot; "One player, big" becomes a view to choose, with a notification for him | "there has to be a visual that shows the actual roster already carrying on over to next season, and showcasing the roster spots"; "could be a "selection" and a "give notification" on" | Done, December 25: "Roster next season" (spot by spot, season by season, "What if I win somebody?") and "One player, big" (closes next, newest or one player; the bell "Tell me about him"; the bells listed under Alerts). An invitation by email to the weekly list is ready and switched off |
| 32.34 | Color schemes nobody can miss: a button at the top, a page of their own, the color-blind ones first, pictures on GitHub. Team colors leave the menu | "I still haven't seen example of the custom UI yet and the different color scheme (with the color blind friendly options)"; team colors "can be a future addition" | Done: a palette at the top right, the page "Make it yours", [pictures](2026-12-25-colors-and-your-own-look/README.md) |
| 32.35 | Managers' names out of the league files (decision 16) | "switch the names on what I gave you to the team names" | Done, December 25: both draft sheets say the team, and the contract sheet's file details have no name. Old versions stay in the history |
| 32.36 | Three messages for Saturday: the league (no word about the auction), the commissioner, the friend with Claude. The live site doesn't bring the auction room up either: a link opens it (`auctionRoom` in config/league.json) | "That message will keep all mention of the offseason auction out of it" | On GitHub. Played line by line by somebody who only had the message, and corrected (Dec 25): where the card's button is, tools by the names the PDF has, links of the live site in the commissioner's PDF |

## 33. After the switch (added December 25, 2 AM Central)

What comes once the new site is live, in this order. Nothing here holds Saturday up.

| # | What | Why | State |
|---|---|---|---|
| 33.1 | The first hour, then the first day: the refresh that follows the switch, old links, the scoreboard during the afternoon's games | The live site has to be right before anything new | Saturday, steps in [GO_LIVE.md](GO_LIVE.md) |
| 33.2 | The first World Juniors numbers: the refresh of the night after Saturday's games brings each prospect's line | First time the page has real games in it | Sunday |
| 33.3 | Monday's lineup lock (December 28, 2 PM ET) on the new site: the reminder, the lineup check, the week that starts | The first lock with the new pages | Monday |
| 33.4 | What managers write through "Something wrong here?" and in the chat | Fourteen people find what one tester doesn't | As it comes |
| 33.5 | The draft room for the minor league draft goes to staging | "an actual draft room for our minor league draft, but that would need mega testing" | Built and tested apart, kept in one patch with 33.6; eight questions for the league in [DRAFT_ROOM.md](wip/DRAFT_ROOM.md) |
| 33.6 | A badge each manager can design, with the color survey | "could send out a survey for people to decide team colors" | Built and tested apart (12 ready-made ones, "Surprise me", 8 shapes, 8 patterns, 16 drawings); comes to staging with 33.5 |
| 33.7 | The auction room the way the owner puts it together: the builder's code goes into one setting, and everybody starts with it | "then we can build up a base" | The setting is on staging (`auctionLayout`, empty); the layout is the owner's |
| 33.8 | Answers from the commissioner and the friend's Claude, then the test night | "a message for the commisioner"; "troubleshoot any issues that could be there before the summer" | Messages ready |
| 33.9 | The tests set for February with twice the games: a goalie's team for his wins, expected goals inside the goals forecast ([the list](wip/advanced-stats.md)) | Both looked promising, neither was clear yet. (All shot attempts, the one clear win, are in the new version already) | February |
| 33.10 | The trade deadline, January 29: a look at the Trade Deadline page and the reminders a week before | The next date that matters to everybody | January |

## Ready for New Year's?

**Decided on the night of December 24: everything goes live on Saturday, December 26, mid-morning Central.** The table is how it stood before that. What it still calls "a look from the owner" isn't waited for; what they find later is changed on the live site.

| Piece | Where it stands | What it still needs | Suggestion |
|---|---|---|---|
| 90 color looks, your own colors, a menu each person can change (32.6, 32.7, 32.11) | On staging, tested | A look from the owner | Yes |
| World Juniors page: who to watch, by our teams (32.16) | On staging, tested | A look from the owner | Yes, before the first game |
| Advanced stats behind a closed "Advanced" line on a player's page (32.9) | On staging, tested | Nothing | Yes |
| Hat trick, eleven other looks and one's own (32.17, 32.22; the first from December 25) | On staging, tested | A look from the owner: this one is what everybody sees first | Yes |
| Trade ideas with reasons, one Trade button, less on the trade pages (32.21, 32.25) | On staging, tested | A look from the owner | Yes |
| Team colors (32.24) | On staging, tested | The owner's message in the group chat | Yes: nothing changes until answers are in |
| The auction room as a draft room on a laptop, without estimated prices (32.12, 32.13) | On staging, tested | People, on a test night | It can go along: on the live site only a link opens it |
| Build your room, your layout in the real room, and 13 rooms to try (32.15, 32.23, 32.26) | On staging, tested | The owner's screenshot, people's answers | It can go along: it's a page of its own |
| Eight-part menu, joined pages with one row of buttons | On staging, every page tested | A look from the owner; old links keep working | Yes |
| One look, less text, phone polish, faster pages (3.1, 3.6-3.9, 5.9, 5.10) | On staging, tested in Chrome's, Safari's and Firefox's engines | A look from the owner | Yes |
| "What needs me today", quick view, jump anywhere (3.2-3.4) | On staging, tested | A look from the owner | Yes |
| Settings, undo, your own tags and notes (9.1, 9.2, 9.4, 9.7) | On staging, tested | A look from the owner | Yes |
| Fewer pages: 69 in the live site's menu, 30 in the new one (sections 8 and 30.4) | On staging, tested | The owner's yes or no per page (`docs/STAGING_REVIEW.md`, staging branch) | With the new menu |
| The numbers in a Google Sheet (29.1) | Built and tested; the files exist only from the switch on | One try in a real sheet the day it's live | With the rest |
| Playoff race (4.2) | On staging | A look from the owner | Yes |
| Why a player's value moved (4.5) | Built and tested; shows nothing until it is live and one nightly has run | A look the morning after | With the rest |
| World Juniors recap (4.6) | On staging, tested | **A yes before December 26**: it covers December 26 to January 5 | Yes, ahead of the rest |
| "Search every team" in the Trade Finder (4.1) | On staging | Checked on past trades | Mid-January is soon enough |
| Make room, Call him up or keep him down, Your picks, The league's year (30.4) | On staging, tested; pages of the site, no new menu lines | A look from the owner | Yes, with the menu |
| Auction room | On staging, tested by scripts and by a tester who had only the PDF; the last review (December 24) found nothing that should stop a test night | A test night with people, a host by March, the 23 questions | Practice room and test nights now; the real one waits for summer |
| **The eight model changes** (`docs/MODEL_CHANGES.md` on staging has the test behind each) | All tested on games or seasons they hadn't seen, but the fourth; checked again by a second tester | **The owner said yes to the first seven on December 24, and to adding what the advanced stats give (the eighth).** Since that evening staging shows them (GitHub works them out each night) | Yes, with the rest, never on a lock day |

Together the seven move 40 of 622 owned players by more than 2 points of dynasty value; playoff odds move most for Wags8210 (34% to 46%) and Kalamazoo Kangaroo (90% to 84%).

## Only the owner can do these

- Say yes or no to each line above.
- Pick the auction's host and the settings in `docs/AUCTION_DECISIONS.md`.
- Send the practice room and `docs/AUCTION_QUICK_GUIDE.pdf` (staging branch) to two or three managers. Real people will find
  things scripts don't.
- Optional: past seasons' standings and champions (for a record book), and who should get The Weekly by email.

## Added along the way

- Season simulation: let teams differ more from their projection. Retest when the regular season ends (it looked a bit better on one season).
- The trade lens with more settings to choose from. Retest after the January 29 deadline.
- Shot quality in the goals projection: test in early February, with eight weeks filed.
- Goalie wins and his team's share of the shots: early February, `python tools/research/goalie_share.py`. It says itself whether it goes into the projection or stays out (`docs/BUILD_NOTES.md`, "His team's share of the shot attempts").
- Record which contracts came off an entry-level deal: from 2029 a second re-signing needs it for the right price.
- An evening through the free public address with an iPhone and an Android phone, each locked for 20 minutes.
- If staging isn't live by mid-January, bring its fixes for deadline night and the playoffs to the live site by hand before January 29 (0e87e22, 015e122, 22eadb7).
- A level playoff matchup goes to the higher seed on the site. That is an assumption: ask the commissioner before week 25.
- The first nightly after staging goes live re-scores the whole value history (about 4 minutes longer, once) and then adds the reasons for each player's value (4.5). Look at it by hand.
- Going live, step by step, and the way back: `docs/GO_LIVE.md` (`tools/go_live.sh` runs the graduation check's history, 4.9, too).
- An arrow key on the closed "Add asset" list adds the next player on the live site; staging opens the list instead.
- The build could read Draft day's own CSV, so nobody has to make next year's draft file by hand; and after the NHL draft, show which NHL team took each player.
- Auction results into Fantrax as a file, if its Commissioner menu has an import (an old Fantrax page says so; the owner has to look). Then the exact columns.
- For spring, because it touches the money rules: "one of these two" max bids (a max on B counts only if A is lost). (A trade during the auction in one form: 31.4.)
- Run the random mock auctions for ten minutes each night on GitHub (`check_auction_random.js --secs 600`).

## Not on the list, on purpose

The hidden fantasy app (put away on December 22), a trade block (skipped by the commissioner), posting to the group chat, and
any source that refuses automated reading.

## Progress log

Newest first: date and time (UTC), what was finished, what is in progress, what comes next.

- **Dec 27, 16:20** (11:20 AM Eastern) **The team logos (23) are live** since 11:19 AM Eastern ("Push the logos live"): the 16 files of staging, nothing else, on this morning's data. On the published site every one of the 14 teams has its 30 ready logos on phone and laptop, no sideways scroll, no errors; 30 pages of the live site and staging walked through, nothing odd. World Juniors: all four games of the first day with goals and assists (the nightly of Dec 27, 11:50 UTC). Way back for the logos alone: `golive back` takes the newest "The new site goes live" (e05c55e9). Earlier in the night: a filter tapped far down a page no longer moves it in Firefox (fd2a69a8), all 18 "Site" marks green. Open: the league's answers for colors and logos; the owner's screenshot of "Build your room"; one bid by touch on a real iPhone.
- **Dec 27, 02:36** (9:36 PM Eastern) **More team logos on staging** (the owner asked for other options): 102 drawings, twelve shapes with a sweater, a rink, a seal and "No frame", letters on a ribbon, and twelve ready ones made for each team by its name. Pictures and decision 23 are in [the folder](2026-12-26-more-team-logos/README.md). The first refresh with 17 to 22 is through: "What moved" names the goalies, no alert went out because of it, and the first three World Juniors scores came in by themselves. The check of the tables tripped over that night's data twice (the only tournament line belonged to a player nobody owns; a value of 0.0 in red is right in "Worth to you") and knows both now.
- **Dec 27, 02:07** (9:07 PM Eastern) **17 to 22 are on the live site** (the owner's yes of Saturday evening): the goalies' later seasons, a regular hurt early, the draft room (by link only), the team badges, two tours of the auction room with the player card as a picture, tonight's listed goalie. The switch was rehearsed first on a copy. Found and fixed on the way: on Team colors, picking another team did nothing, and a shared badge link opened on the reader's own team. Two red marks of GitHub's round were looked into before the switch: a check of the part loading comes and goes in Safari's engine there, also on the version that was live before, and it now writes down what it saw; the test night's check bid $6.0M on a player a computer team may take further, and now bids above what any of them pays (it took two tries: the pages have no prices, on purpose, so the check works the bid out itself). Next: more team logos on staging, decision 23.
- **Dec 26, 19:35** (2:35 PM Eastern) *The last hour.* On staging: the bid box of a player who is sold no longer offers "Tell me" about him, and an outage of a few seconds is written as one time, not "17:25 to 17:25 UTC". *iPhone:* a bid by touch in Apple's simulator is still not proven. Two more tries ended without a result: the driver on GitHub's Mac hung once, and once no Mac was free and the test stopped itself, as it should. A bid in the practice
  auction on a real iPhone would settle it. *A red mark explained:* Safari's test of the auction room's tour looked before a slow machine had drawn the ring (0.8 seconds late here with the browser slowed ten times); the tour puts itself right, and the test now waits. *World Juniors:* still no final score, the first game wasn't over. *Next:* see whether that score arrives on the live page; the rest waits for the owner's word on 17 to 22.
- **Dec 26, 18:29** (1:29 PM Eastern) *The auction room was tried for the draft room's nine faults, and ten turned up there.* Seven needed a bad connection or a restored backup, three an oddly spelled name or setting. All are fixed on staging, for example: a high max bid that got lost on its way and arrived after "take it off" stood again, an old answer brought an old board back, an alert switched off came back on by itself, "Signed out everywhere" was
  said without a connection. Both rooms now also follow a server that is put back on a computer whose clock is behind, and a damaged file pauses the room and says what it cost. *Windows:* everything about the auction and the draft on somebody's own computer passes on GitHub's Windows, 5 of 5, the clock test included. *iPhone:* real taps in Safari (Apple's simulator) start a practice auction and a practice draft and open the
  bid box. A bid and a pick by touch have not been finished there yet: the test's keyboard types nothing, and once the player was sold in the middle of it. *World Juniors:* the first game is on, the live page says so; no final score has been read yet. One test stopped at a World Juniors game (the test, not the site) and is repaired. *Next:* nothing that has to be done. What waits for the owner is 17 to 22 on staging.
- **Dec 26, 17:10** (12:10 PM Eastern) *The failed-run email of 11:47 AM Eastern* wasn't about the site: GitHub had no Mac free for a test of the test version, dropped the job after 15 minutes and called the whole run failed. Tests that need a Mac start by hand only now, and stop themselves
  before that point. *The draft room* has offers by a press on the board, an offer can be changed and sent back, and the commissioner has a paper of four pages for it. A reader from outside found nine faults at its edges (mostly on a bad connection, no wrong pick); all are fixed. *Somebody's own computer:* the program that runs both rooms passed on a
  real Windows and a real Mac that GitHub lends. On Windows the plug was pulled three times in the middle of bids and every confirmed bid was there again. *iPhone:* every page draws in the iPhone's own Safari (Apple's simulator), nothing cut off; a held button no longer selects its text. *At work:* whether the auction room has the
  draft room's nine faults too. *Next:* the first World Juniors scores at 18:00.
- **Dec 26, 15:05** (10:05 AM Eastern) *Staging has its second version since the switch.* In the draft room two or three players can be put side by side, and a team can offer another one a trade of this draft's picks; the commissioner enters it with one press. GitHub's first round on
  staging found one real fault there: whoever used "I run this draft too" lost the commissioner's buttons again with the next news. Fixed. *The summer of 2027 was rehearsed a second time,* April to September with the clock set forward: a week's auction with 116 sales, 13 hometown discounts, a ten-hour
  power cut and a second computer. A second count agrees on every price, contract length, discount, cap space and roster spot. The papers had three gaps, now closed: when to show the room to everybody (June), that its server is needed until the September check against Fantrax, and links that led to
  staging. *Live:* two small fixes (the Trade Finder's count of players left out by your tags; the TV view of a room to try cut its cards) and three checks that were red for reasons of their own. *At work:* the draft from somebody's own computer with one program; four first-timers in the draft room;
  its pages in Safari's and Firefox's engines. *Next:* the first World Juniors scores at 18:00.
- **Dec 26, 13:20** (8:20 AM Eastern) *The new site is live* since 13:02 UTC, as the owner set it. The morning's refresh came early (11:40) and was brought in first. The checks were run once more with its numbers and two of them stopped: a bid in a practice room
  met another team's max of exactly the same amount, which leads because it was there first, and Firefox has its own words for a file cut off. The site was right both times, the checks have learned it, and all nine marks were green before the switch. GitHub took no
  tag from here, so `main` went alone; the way back finds the old version (`9f44a60f`) without it. *After it:* the first refresh with the new formulas is clean (14 rosters, 14 records and 427 players' stats agree with their sources), and the first hour's list is good to the
  end: 71 pages on a phone, eight pages for each team, 29 links of the messages and papers, a device that knew the old site. A tester followed the messages line by line on the live site: nothing in the way, two small faults fixed there at once (the tour's Start button on the smallest phones, contract years in the commissioner's trade
  form). *13:57:* the version for after the switch is on staging (17 to 21). *At work:* the auction's summer of 2027 once more with the clock set forward; comparing prospects and offering a trade in the draft room. *Next:* the first World Juniors scores at 18:00.
- **Dec 26, 06:00** (midnight Central) *Saturday's version is ready:* GitHub's nine marks were green at 03:02 and the switch was rehearsed once more without a surprise. One line was added since: on the World Juniors page the
  words stood off the side beside "Today" with the largest text, which shows from the first day of the games on. *Spare usage, the auction room, on the version for after the switch:* four people who only see the screen tried a site errand, a commissioner's whole
  auction night, hosting the auction at home and the draft room; about fifty places where they got stuck are fixed, and no sale, price or pick went wrong. The auction can run on somebody's own computer with one program ([every step](AUCTION_AT_HOME.md)); nobody is sold while
  the internet is gone. *Three more tools for the commissioner:* a chat message taken off, a max for a manager who phones in, a player back up for bids after the end in one step. *The list of known leftovers is worked off:* a practice auction open in two windows
  no longer overwrites itself, a draft ended early can't start again, a half-typed password stays. *Next:* a last full round of the auction's checks, then only light work until the switch at 13:00.
- **Dec 26, 02:26** (8:26 PM Central on the 25th) *Two more small slips out of Saturday's version:* a pop-up note on Contracts & Cap said "Beginner&#39;s Luck", and the commissioner's text for everybody left out the day and time of the lineup lock when it
  was copied outside the Eastern zone. The whole switch was rehearsed again on a copy of tonight's version, with no surprises. *For after the switch:* a tour for the commissioner (nine steps), seven small things from the phone test (find a player among those who are up,
  sort the teams by money left), and eleven faults out of the draft room. Two fresh readers are nearly through with the auction room's own pages and every other change: about twenty finds, all fixed, each with a check. *Next:* their work comes in, then a full round.
- **Dec 26, 00:20** (6:20 PM Central on the 25th) *Spare usage goes into the auction room* (the owner, this evening), on the version for after the switch. *Read with fresh eyes:* the auction's server and network code. Three faults, none in the money: the server
  started twice on one computer could sell a player twice in its first two seconds, the auction's private folder could have been committed by accident, and a bid sent again after a dropped connection could count for another team signed in on the same browser.
  *Its own live tour:* "Show me around the auction room", ten steps in a practice auction whose clocks wait, three of them done on the spot. *Three days of a slow auction by phone alone:* every errand can be done from the screen; twelve things that made
  people stumble are fixed (an alert opens the player's card now, and the box for more time starts with the time he has). *Seven small leftovers of the site* are done too. *One of the finds is in Saturday's version as well,* because it was a wrong number: the player card in the
  auction room said 0 points for every forward. *In progress:* a tour for the commissioner, small ideas from the phone test, a fresh reader for the draft room. *Next:* a full round on the later version, and from 08:00 UTC on only light work until the switch at 13:00.
- **Dec 25, 22:21** (4:21 PM Central) *Latvia named its last 25, so all ten World Juniors rosters are final,* on the live site and on staging. *Two real faults found by Safari's engine:* on a page that redraws itself, the keyboard was put back on a list the
  reader had just left, which took away the words they were marking; it goes back once only now. *Four checks were impatient,* not wrong: they read a page before it had drawn itself again on GitHub's slow machines. They wait now. *A second tester looked at the two model
  changes that wait for a yes* (9 and 10, not part of Saturday): 9 holds in full. 10 pointed the right way, but was too kind to players from 28 to 33, so that part was cut back. *A full round of 156 checks here:* 153 passed. Two stumbled over one
  name used twice in a check, which is put right; the third found its port taken and passes by itself. *Next:* all of GitHub's marks green, then the freeze. The switch is on Saturday at 8 AM Eastern, 7 AM Central (the owner, this evening; it was 10 AM Central before).
- **Dec 25, 20:50** (2:50 PM Central) *What the site does by itself while somebody uses it,* the way it will be used on a game night: eleven faults found and fixed, two of them by recording the film, the rest by trying it and by a second pair of eyes.
  The Live Scoreboard stood still for the rest of the evening once somebody had looked at another week; with every new score the matchups and folded parts somebody had open fell shut; a phone's menu snapped shut; a page left open over midnight or the
  lineup lock went on saying "locks in 4m"; an odd score file broke the scoreboard. A made-up evening with new scores every few seconds on seven pages: no error, nothing piles up. *Running:* GitHub's checks in three browsers.
- **Dec 25, 19:00** (1 PM Central) *The tour after a second pair of eyes:* it fits low and narrow screens, points at the "More" button on a phone, says something else once the season is over, and doesn't pull anybody back who has gone on already. *Both films
  recorded again.* Doing that showed a fault of the site: new live scores shut a phone's open menu. Fixed. *All 156 checks passed* on the version for Saturday, in the widest letters. *Waiting for:* Latvia's final World Juniors roster; GitHub's own round of checks.
- **Dec 25, 18:00** (noon Central) *Checked:* the site on the data of nine real and several made-up nights up to the end of January, so tomorrow's and next week's data can't surprise it. One fault on a page: Power Rankings, "Every
  ranking side by side", put teams level on points in an order of its own. Fixed. *The switch rehearsed once more* with today's versions of both branches, up to the papers: from tomorrow they say "on the site" where they say "on
  staging" now. *The tour* has a step for the auction room where the menu has it. *For after Saturday:* in the auction room a press counts even when somebody else bids on that player in the same instant. *Waiting for:* Latvia's final
  World Juniors roster, which its federation names today; a second pair of eyes is going over the tour.
- **Dec 25, 16:45** (10:45 AM Central) *The owner looked:* the player card stays, the colors are liked, the message is fine. *New, asked for this morning:* two lines at the top of the menu. "Show me around" is a live tour over the real pages with the visitor's own team
  (14 steps, one line for each page, two or three minutes); "Watch the video" is the same as a film of three minutes, one for phones and one for wide screens. Both have a link for the chat, and the league's message and the guide name them. *A whole first refresh after the switch,
  rehearsed* with all 22 steps of the nightly: every page checked on its result; one fault in the Trade Machine found and fixed (its short list of categories could show four losses and no gain). In progress: checks on the data of ten earlier nights, a fresh review of the version for after Saturday.
- **Dec 25, 14:05** (8:05 AM Central) *Tomorrow's switch, played through once more* with its exact commands, a refused push and the way back: it works, every line in seconds, only the scoring takes three minutes. *All code changed since the evening of the 24th read once more*
  by somebody who hadn't written it, and tried with 11 rare states of the league on 95 pages each: nothing that hurts on Saturday, one flaw of two pixels in the auction builder. *The checks tried on the data of earlier nights:* a dozen of them turned red on certain nights
  without any fault (every Monday before the lineups lock, a refresh while games are on), which would have held up the switch or sent an email for nothing; put right. One real fault came out of it: the card about IR could name a player to drop whom the Pickup Planner sends to IR.
  Latvia hasn't named its final World Juniors roster yet.
- **Dec 25, 12:40** (6:40 AM Central) *Old browsers meet the new site,* tried with both sites as GitHub publishes them: an old tab left open goes on working, a reload brings the new site, everything saved is still there, 242 old addresses open. Two small faults fixed: a visit
  to the preview's auction room would have shown it in that person's live menu, and "Getting the new version" could stay for good. *All 90 color schemes looked at one by one:* fifteen that looked too much alike differ now, and what only a color said (who leads a
  category, for one) has a sign too. *Every paper for Saturday* followed step by step on tonight's pages, pictures made again. *The picture a chat shows under the site's link* was November's site; it is today's now. *The way back* works even if GitHub refuses the mark
  the switch leaves. The night's refresh came at 6:13 AM Central, green, and staging has its numbers. In progress: one more rehearsal of tomorrow with its exact commands, the version for after Saturday. Next: Latvia's final roster, the freeze this evening.
- **Dec 25, 11:50** (5:50 AM Central) *"What moved" explains Saturday:* from the first refresh after the switch, a note names the players whose value the new formulas change most, those on one's own roster, and all eight reasons. With the four formula changes
  switched off, staging gives each of the 1,314 players exactly the live site's value (one differs by 0.005), so nothing else crept in. *Eight more whole auctions* with 14 managers on the real server, two of them by the league's own rules over 5.5 and 8 days:
  107,301 comparisons, nothing wrong. Rules, setup line and setup form now follow every setting. *A rare fault in the auction found by the random tests on GitHub and fixed:* a plain bid made in the same thousandth of a second as another team's could stay behind
  as a hidden maximum after the commissioner took the player down. 194 more random auctions agree with the second set of books. *A browser that blocks drawing, storage or notifications* still shows every page. In progress: old browsers meeting the new site on
  Saturday, every guide read against tonight's screens, the version for after Saturday. Next: staging, Latvia's final roster, the freeze this evening.
- **Dec 25, 11:20** (5:20 AM Central) *Trades, recounted:* twelve deals, 628 numbers, none wrong; a season simulation written from scratch agrees with our odds. One fault found and fixed: the odds after a trade put the new players into the week that is already
  locked (up to about one point of playoff odds). *A whole auction with 14 signed-in managers* on the real server: 86 sales, 9,312 comparisons, nothing wrong in money, spots, years, sheets or files. Fixed: times now say their time zone, the recap's shares add up to
  100%, and "Signed for next season" in My plan counts players just won. *World Juniors:* the job behind the live scoreboard on the live site already reads the day's scores from tomorrow's first game on, so the new page has them right after the switch. *For after
  Saturday:* two model changes tested and written up (goalies' later seasons, veterans who lose a season), a third tried and left out. In progress: a note for Saturday that names why values stand elsewhere than on Friday, turn-based and overnight auctions with every
  setting, a player card as a picture. Next: Latvia's final roster, the morning report, the freeze this evening.
- **Dec 25, 10:35** (4:35 AM Central) *The auction room against the real league data,* all 14 teams: 340 contract options and 910 bid amounts counted again, no price, salary, cap line or largest bid was wrong. Three wordings were: prospects short of 84 games
  were called graduated, kept graduates were counted twice in one of two views, and one sentence could be read two ways. *All 1,314 player cards and 25 trades* against the raw game logs: five faults, all fixed (13 dropped players still showed their old contract).
  *The search* understands questions typed as a sentence: "help", "who should I start", "who to drop". All of it is on staging. *The draft room's mega test* is done: 295 random drafts agree with a second set of books, a draft over four made-up days sent every
  message once, and a player who could be picked twice no longer can. The draft room stays out of Saturday's push.
  - *In progress:* what a trade does, recounted; the commissioner's side of an auction with 14 managers signed in; Latvia's final World Juniors roster (due today, not out at 10:25).
- **Dec 25, 10:12** (4:12 AM Central) *What the site tells each of the 14 managers,* recounted from the raw files by two readers with their own scripts: records, cap, contracts, picks, pickups, matchups and calendars are right. Ten sentences weren't
  and are fixed (a goalie "helped" with Corsi, "more starts expected" where it was fewer, "Whose number you have" named teams that win more, the best pickup was a player dropped weeks ago). *The advice, read as a hockey manager:* mostly sensible. Three things
  a manager would have laughed at are gone: a 51-goal scorer for a third-round pick, a Minors slot for Ovechkin, zeros without a reason for a goalie out for the season. Four model questions from it are being tested against past seasons for after the switch.
  *All 53 views once more* on a phone, a tablet and a big monitor: two small things, fixed. *Safari's engine on GitHub:* the offline check failed every other time because that test browser forgets the saved copy once the last page is closed; the check holds it
  open now. *Running:* the auction's money lines for all 14 teams, 70 single players and 25 trades, the draft room under bad networks.
- **Dec 25, 09:27** (3:27 AM Central) *World Juniors scores come in the same day:* once a game can be over, the page has its score within about 15 minutes, with the group standings and the next pairings. It goes live with the switch. *Saturday's switch, rehearsed a
  third time with today's code:* it works, and so does the way back; three small repairs. *Saturday's messages, followed word for word* by two people who had never seen them: everything the league's message says is true. Four of its sentences now use the words the site
  shows, the commissioner's and the friend's say what they left open, and the friend's Claude has a brief that fits the room as it is today. Fixed on the way: a search for "color" led to the wrong page, names broke in two on the smallest phones, the color-blind picture
  had no bad number for three teams, and with "Commissioner" picked the auction's sign-in asked for a team's password. *The auction's second set of books:* 1,450 more random auctions, two disagreements, both times the room was right. *Running:* random drafts in the
  draft room against a second set of books. *Next:* staging once more, the night's refresh, Latvia's final roster, the freeze this evening.
- **Dec 25, 08:50** (2:50 AM Central) *Every page of the new site looked at once more,* all 53 views on a laptop and on a phone, 12 of them in light mode too: nothing broken. Two sentences changed: the old trades' page listed former team names in its introduction, and "My plan"
  in the auction said "below" for a list that stands beside it on a laptop. *Running:* one helper follows the league's message word for word on a phone, one the commissioner's and the friend's, one rehearses Saturday's switch with today's code, one brings World Juniors scores to the
  site the same evening. *Next:* staging once more, the night's refresh, Latvia's final roster, the freeze this evening.
- **Dec 25, 08:28** (2:28 AM Central) *All twelve of GitHub's marks are green on staging*, in the engines of Chrome, Safari and Firefox. New on it since 1 AM Central: one setting that makes a layout from "Build your room" everybody's auction room (empty until the
  owner sends one), the site's own look for dropdowns in Safari, and six small things from a fresh review of the night (two blocks of My Page torn into columns, the goalie watch in the playoff final, two pages of an old copy, a season simulation that broke off,
  "1 games", the shade under a chart line with gaps). 854 random auctions agree with the second set of books. *Speed, measured on the published sites with Lighthouse's slow phone:* the first full page takes 4.7 seconds on staging and 8.5 on the live site. *Live site:* Finland
  replaced Juho Piiparinen with Samu Alalauri on December 24; the World Juniors page has it. *Kept apart for after Saturday,* in one patch: the draft room and the badges managers can design (33.5, 33.6), the whole round of checks is running on them. *Next:* the night's refresh, Latvia's final
  roster (due today), the freeze this evening.
- **Dec 25, 07:40** (1:40 AM Central) *Staging since 1:06 AM Central, looked at in three engines.* Ten of GitHub's twelve marks were green. The other two were the checks' own: the auction's second set of books forgot who had put a player up when a sale was
  corrected and the player went back up (1 of 159 random auctions; all agree now), and Firefox names an error planted on purpose differently. *Pictures from Safari's and Firefox's engines* of 19 places on phones, a tablet and a laptop: all as in Chrome but for two small things, both
  fixed: gray dropdowns in Safari, and "Full page" cut off on the smallest phone's player card. *Corrected:* the real-time auction ran on a 4-hour clock; the report had said 24-hour clocks. *The scoreboard's old and new code* gave the same file for a real night of 11 games.
  *Running:* one setting that makes the owner's layout everybody's auction room, a fresh review of the night's changes. *Next:* staging once more, the night's refresh, Latvia's final roster.
- **Dec 25, 06:50** (1 AM Central) *The second full round on GitHub, read to the end.* Seven of twelve marks were green on the version of 06:08. The other five came down to eight findings, all worked on since: a faint label
  in "Roster next season", three things only Safari does (a line of the player card past its edge, a picture that came out blank in the check, a team's long name that made a narrow roster scroll sideways) and four checks that asked for too
  much. *From the last review of the evening's pieces:* nothing that should stop Saturday. In "Roster next season" 45 prospects who graduated stood in a spot and were listed among the ones in the minors too; spots and money were right, the
  list is fixed. *From the leftovers:* when no single extra piece turns a trade, the Trade Machine tries two together; an old copy of the site no longer shows odds for a week that is over. *Next:* staging gets all of this after one more
  round, then the night's refresh, Latvia's final World Juniors roster, and the morning report.
- **Dec 25, 06:15** (just after midnight Central) *The first full round on GitHub, in three engines.* Ten of twelve marks were red, nearly all from the checks: they opened the auction on a device that hasn't been told about
  it, and the page rightly loads once more there. Real finds: in Safari's engine the last number of "Last 14 days" stuck out of the card, and an address changed a hundred times in ten seconds stopped a page. Both fixed.
  "One player, big", the bells and the invitation are on staging. A reviewer who hadn't seen the evening's pieces before found eleven small things (the palette with a full storage, "only he would do" when four others would too, "Make room" missing a set of
  three), another one the last leftovers (the other matchups stand beside your own on a laptop; a chance still open never reads 0% or 100%). The commissioner's PDF is new, with the live site's links.
  *Running:* the rehearsal of Saturday's switch with this version, a round in a wide font, GitHub's second round. *Next:* Latvia's final roster, the freeze on Friday evening.
- **Dec 25, 05:45** (11:45 PM Central on the 24th) *Staging has all of it, and the documents for Friday are on the main branch.* The card pictures with "L", nine pictures of the color schemes, the messages, the review list, today's copies of the guides (the league's no longer name the auction room). The card looked at with real NHL photos: good on phone and laptop.
  - *Running:* "One player, big" with its email; the readers of the messages; a second fresh reviewer for the evening's pieces; Saturday's switch rehearsed once more with this version, GitHub's own runs included; small leftovers. *Next:* merge what they find, the morning report, the commissioner's PDF with today's room.
- **Dec 25, 05:10** (11:10 PM Central on the 24th) *The new pieces are together on one version.* The card "Hat trick", the page "Make it yours" with the palette at the top right, "Roster next season" in the auction room, trade ideas that leave out who nobody would move. The last two rounds of checks, in GitHub's wide font: 45 of 49 passed; the four that failed were wrong in the check, not on the page, and are repaired.
  - *Running:* "One player, big"; a fresh reviewer of the day's changes; somebody playing the readers of the three messages on the new live site. *Next:* tonight's data, the rescoring, a push to staging, twelve green marks; then the guides and PDFs with the new pictures.
- **Dec 25, 04:40** (10:40 PM Central on the 24th) *The owner's review.* Live on Saturday mid-morning; a card made of B, F and the own card; the auction's "My contracts" and "One player, big" better; colors easier to find; names out of the league files; three messages (32.31 to 32.36).
  - *Done:* the names (the drafts on the site are the same to the last pick, checked before and after GitHub's own refresh). The auction room stays out of the live site's menu, search, news and texts until the league is told; staging shows it as before.
  - *Done:* the auction in real time (27.4), on a 4-hour clock: 48 players sold in 31 hours, and the second set of books never differed.
  - *Done:* the newest pages on later dates. A score whose week is over is called "last score seen", and playoff rounds go by their name everywhere.
  - *At work:* the new card, the roster picture, the color page, counteroffers and Make room, the look of the first pages, small leftovers.
- **Dec 25, 03:55** (9:55 PM Central on the 24th) *The review list, and what the helpers of the evening found.* [What to look at first](2026-12-25-what-to-look-at-first.md) is on GitHub with the decision pages and new card pictures (32.30). On staging, or ready for it:
  - *Trade ideas read as a manager would* (all 112 of them, held against the league's 29 trades): no first for a first, no team that isn't contending getting older, one of your players not in every offer, and "Buy targets" no longer names 23 untouchable kids out of 30.
  - *A fresh review of the newest code* found five faults, all fixed. The one that mattered: after one search, every player card fell back to the old look.
  - *The site's texts read against the site:* Rules & Methods named columns and cards that are gone; only deals from the 2025 auction can be re-signed by the sheet, and the pages say so now.
  - *GitHub's checks* found that the auction's second opinion disagreed with the room once in 157 random auctions: the referee was wrong (a player taken out of the pool and then sold by hand), and that auction is a test now. Two auction texts said "HQ expects", which the auction pages must not.
  - *At work:* later dates and a changed season on the newest pages, the review list played through, counteroffers and Make room, one plain sentence on top of every long method chapter, the look of the first pages, small leftovers, the auction as a friend's Claude would review it, the draft room apart from staging.
- **Dec 25, 02:52** (8:52 PM Central on the 24th) *The night before the review.* New on staging since 02:43: no manager's name or address in anything published (names in two old draft sheets are number 16 for the owner), staging itself no longer shows up in search engines; 26 repairs to
  the look of the main pages, at laptop, tablet and phone width; the sentences read as each of the 14 managers; "More numbers" on a player's page is two small tables with bars instead of lines of text; a player's place on a depth chart goes by what he is worth when he plays (a No. 2 defenseman back from a long
  injury stood there as the eighth). The draft room has a first working version, apart from staging. Seven helpers are at work: somebody who comes from the old site on Saturday, the switch rehearsed on a copy, numbers worked out a second time (goalies' averages were rounded twice, 2.39 stood there as 2.40),
  the commissioner with only the papers, a code review of the last day, the owner's review played through, the draft room's second round.
- **Dec 25, 02:10** (8:10 PM Central on the 24th) *Three more readers are done.* One played the owner's visit to staging, on a laptop and a phone: nothing broken, 17 small faults, all fixed. One read the new trade, card and color pages line by line: 8 faults,
  all fixed (the first press on "Copy my answer" did nothing, for one). One held the trade reasons against the league's own 29 trades: two motives came up again and again and were never said, so now they are (a hole at a position; cap space sent along). *New:* "Could it work?"
  under Acquire, for both sides; three deals instead of a page of them when nothing helps both teams; a player's card opens quicker on a slow phone; the builder's pieces fit a phone's first screen. *Under way:* the look of the main pages, private details in what is
  published, every page read as each of the 14 managers, the switch from the old site as a league member lives it, and the minor league draft room (apart, for after Saturday). *Next:* a full round of checks, staging, the night's data at 05:17 UTC, Latvia's roster.
- **Dec 25, 00:48** (6:49 PM Central on the 24th) *One's own room, played for real* (32.26): a helper bid, nominated, won and was outbid in nine layouts. The worst find: in a busy room the keyboard stayed in the bid box of the player before, so an amount typed right after a click went to the wrong player. Fixed, and the same pattern looked for everywhere else (one more: "Put a player up"). Trade ideas now say how much cap space a deal is short instead of "needs cap space", show the return closest to fitting, and name a player who is out hurt.
- **Dec 24, 23:55** (5:55 PM Central) *A layout somebody built is now the real auction room* (32.26): "Use it in the auction room" in the builder opens the auction, or a practice one, with those pieces: real players, real bids. The builder itself was
  used like somebody would who has never seen it: 14 stumbles fixed (a new piece takes the size it needs, arrow keys go where they point, a look for a TV, the note grows so the screenshot has all of it). *Read again with fresh eyes, today's trade ideas and
  player cards:* 8 bugs fixed, no number in the data changed (31 of 106 "Could send" buttons named a player who is hard to get without saying so; 142 "without him X plays" lines differed from the site's own lineup). *The trade ideas on a phone:* read through as a
  manager, the signs beside a player's next games are explained now. *1,800 new made-up auctions* found one real mistake in the room, fixed (31.41). The go-live rehearsal went through once more. *Next:* the full round, staging, the nightly and Latvia's roster on the 25th.

- **Dec 24, 22:50** (4:50 PM Central) *Ready for the owner to work with:* "Build your room" (`#/try-rooms`: 18 pieces, five formats, four starts, a sample auction to try, a code for the screenshot; it works on a phone), and the page with all player cards side
  by side and one's own out of 25 pieces (`#/try-cards`), with pictures and a line for notes on GitHub (`docs/2026-12-24-player-cards`). *Found by the full round and fixed before anybody saw it:* the auction room's "turn" buttons set off the player card's flip (two
  parts used one name for a tap; `check_names.js` looks for that now, and for style names used twice); "Why a value moved" told veterans that better prospect numbers moved them; two texts cut off where a device has a wider font; Team colors without the heading its
  neighbors have, and on the list of moved pages though the old site never had it. *Next:* this version on staging, the folders on `main`, the builder's link to the owner; on December 25 Latvia's roster and the nightly.
- **Dec 24, 21:35** (3:35 PM Central) *The owner answered 13 to 15; 12 stays open until they have tested staging, so nothing goes live without that yes.* Done since: trade ideas that say why and what stands in the way, with every team that could want a
  player, and players who are "probably not a thing" last instead of first (32.21); the hockey card cleaned up and the first one everybody sees, five more looks and a card in pieces (32.22); the first version of "Build your room" (32.23); a page to pick team
  colors (32.24); a, b and e of number 14 (32.25); what a first-time visitor on a phone stumbled over (players who are out counted as playing, a chance to graduate at more games than were left, short category names, a small amount of dead cap missing from its
  chart). *In progress:* the page to build a card, the pictures for GitHub, the builder on a phone. *Next:* the full round of checks, staging, then the links and the cards' folder on `main`.
- **Dec 24, 20:50** (2:50 PM Central) *Four fresh pairs of eyes before the owner's review:* one walked staging as the owner, one was the friend's Claude with the review brief, two read the day's code. *The one that mattered:* in the auction room, after a
  bid in one press, the cursor and the list could land on another player's Bid button at the same price, so the next Enter or click was a bid nobody meant. Fixed, with a check of its own (`auction_onetap_browser_check.js`; 11 of its 20 checks fail on the code
  before). *Also fixed:* the Trade Finder no longer sends a team in the race into a deal that costs it more than 1.5 category wins this season; one number for an injured player's games everywhere; "the default for the calls left" follows the league's rule; "good" in blue with
  one's own background; contract pills on older phones; the empty half of the Strategy tab; the Flyers' and Ducks' menus orange, not salmon; ten smaller things. *In progress:* the trial rooms' ten faults, one more reader (a league member on a phone, first visit), the
  full round again. *Next:* staging, then the dated folder and the work summary on `main`.
- **Dec 24, 20:15** (2:15 PM Central) *Staging has all of today's wishes:* the draft room, the 13 rooms (they couldn't be opened for a while: one part of the site needed another that hadn't arrived; a check opens every page in both orders now), six card looks,
  90 color schemes (first thing in Settings), World Juniors. *Measured:* how fast a bid reaches everybody (32.14). *Fixed after GitHub's first run in four browsers' letters:* the board in its own window stays whole, an aging table that had
  taken a style from the draft room, a few tests that read a page too early. *Rebuilt from today's screens:* the league's guide, the commissioner's PDF (it names the 13 rooms), both pictures for the chat. *Rehearsed again:* going live and going
  back ("Ready."). *Next:* a full round of checks, staging once more, the dated folder on `main`; December 25: Latvia's final roster; Saturday morning: live, once the owner has said yes.
- **Dec 24, 19:14** (1:14 PM Central) *The auction room looks like a draft room now.* On a laptop: nominations on the left, up to 42 players in the middle, six across and the least time left first, any team's roster and money on the
  right, activity and chat in a strip that stays put. No page of the auction shows an estimate, a projection or a suggested price until it is over. The 13 rooms to try are finished: on a phone less stands around them, and a player's card
  opened over the bid window no longer stops the room (found by random clicking). Six looks for a player's card. A shorter CLAUDE.md. *Checked:* 109 site checks and 37 auction checks, what they found is fixed. *Next:* these on staging, then the links into
  `docs/2026-12-24-new-decisions`. *On the side, waiting for the owner's answer to number 14:* the four trade-page changes, built and tested (`refs/keep/w-t14`, worktree w-t14).
- **Dec 24, 17:59** *New decisions folder* on `main`: `docs/2026-12-24-new-decisions/`, numbers 12 to 15 (Saturday's push, the card's look, five small things on the trade pages, which auction room). The World Juniors page is on staging.
- **Dec 24, 16:24** *The owner:* no building for the auction's hosting now, act as if it runs on their own PC; a document of the options to share (done, two pages); what changes between staging and live (answered); and all these documents in one
  dated folder on GitHub (`docs/2026-12-24-new-site-and-auction/` on main, made by `docs/wip/worksum/folder.py`). Staging has the last review's fixes: a page being read stays put while the season odds are worked out again, three more places
  wait for them, a reopened sale counts its nomination right. Checked: 46 of 46, the auction's referee 0 differences. *Next:* GitHub's twelve marks on this version, then the owner's yes.
- **Dec 24, 15:57** *The owner's message:* the World Juniors card may go live (done at 15:47: tested on the live code, pushed, looked at there); can staging be reviewed today and maybe go live today (yes: no NHL games until the 26th, no lock until
  Monday, so today and tomorrow are the best two days); and can the auction run on GitHub alone (a list of options, section 32). So staging gets only small, tested fixes from now on.
- **Dec 24, 14:40** *The auction room was read once more by fresh eyes: nothing left that should stop a test night.* Four faults found and fixed, one in the rules: a team could lose a player at the same price to
  somebody with an equal, later maximum by taking its own off. Random tapping ended without a finding, every errand in the room works by ear on a phone, 576 more made-up auctions were played again without a difference (910 so far),
  and the auction that has been running in real time since yesterday replays exactly under today's rules. On the site: after a live roster change the Trade Finder stood still for 8 seconds on a slow phone and 13 other pages for two;
  they work the odds out in slices now. A new check compares a tab left open with a fresh start. The go-live steps were rehearsed there and back with every step, and the switch stops when one was left out. All 29 pages looked at on a phone and
  twelve on a laptop. GitHub marked the version of 14:06 green twelve times out of twelve. Next: the speed of every page on a quiet machine, then more auctions overnight, Latvia's roster tomorrow, and the closing papers.
- **Dec 24, 13:11** *The work summary is six pages now* (it was 57); the history is in docs/WORK_LOG.md. A fresh reviewer reads everything that changed on the site since yesterday evening and found one that mattered: "What
  needs me today" was missing on the published Dashboard for five teams, because it used code that comes a moment later. Fixed, and `check_names.js` now reads the whole first page for such calls. GitHub marked nine of twelve parts
  red, for three reasons: a check's made-up trade stood beside the league's real one, two phone rows were one line too long in GitHub's wider font, and a slow Safari engine. All three are fixed. 334 made-up auctions with new dice were played
  again by the second set of rules: no difference. Next: this round to staging, then the trade advice (nobody offers away a player he got this week), the auction room by random taps and by ear, and the speed on a quiet machine.
- **Dec 24, 12:49** *What a trade does to a lineup.* The Schedule page, and "today" on the Dashboard, marked next week's starters as this week's after a trade; both go by the lineup that locked now (live site too). A lineup
  a trade leaves with 14 forwards for 12 spots is said on the Dashboard, the Team Hub, the commissioner's checks and in the lock reminder. New on staging as well: a lean for a team on the edge, whom to sell before the
  deadline, nobody sent to a fourth IR slot, and the main ways through the site by ear. Every check passes here. The commissioner's PDF was rebuilt, and the morning report on the live branch is from 6:37 AM Central.
- **Dec 24, 12:01** (6:01 AM Central) *The data update with the trade in it.* GitHub hadn't started this morning's update an hour and a half after its time, so it was started by hand: the live site has the trade between
  nebsnave and Bethesda Bullies since 11:53, and staging reads it properly on every page. A stranger followed the commissioner's PDF on a phone and a laptop and got through on it alone; nine wordings are
  clearer, and its pictures are today's. Somebody who hadn't written it read last night's auction code: seven faults around restarts and lost signal, none in the money, all fixed. A second dynasty veteran
  read the site for three teams in the middle: the pages agree; the lists of whom to sell and whom to get are better for it. In progress: a plain lean for a team on the edge, a deadline line for a seller,
  random tapping in a running auction, the site by ear alone, and the nine teams' pages nobody had read yet.
- **Dec 24, 11:02** (5:02 AM Central) *A real trade came in, and tested the new version.* nebsnave got Brandon Hagel and Philip Broberg from Bethesda Bullies this morning. Rosters and caps were right on
  staging at once, but the League Feed and Past trades would have shown it only tomorrow, and the $3.0M of cap space in it stood apart: now the whole trade is one line everywhere, valued, as soon as Fantrax has
  it. The seven model changes were tested again by somebody else with their own code: all hold; the page for the owner says more exactly what each one gains, and one row there was wrong and is corrected. The
  auction server's reader found four faults around restarts (the worst: a device signed out of everywhere was signed in again after one), all fixed. Also: clean table lines on phones and tablets, "In the mix"
  instead of "Bubble" for a team with 97% playoff odds, and every red test on GitHub traced and fixed. In progress: random tapping in a running auction, two leftovers in the auction's engine, and a second
  veteran who reads the site for three teams in the middle of the table.
- **Dec 24, 10:11** (4:11 AM Central) *The veteran's list is worked off.* Shorter: Weekly Matchup shows one chance to win, Rules & Methods is nine groups instead of 68 chapters, the texts for the chat are a line a
  team, a team that is out of it sees its two best picks where its playoff odds stood. New: "What needs me today" says when players back from injury will put you over the cap. Wrong, and fixed on the
  live site too: Free Agents told teams out of the race to sign "players with a future", but whoever is signed during the season is a free agent again in the summer (all 109 pickups so far). All seven
  model changes measured together: 40 of 622 owned players move by more than 2 points. In progress: a second person tests the models with their own code, a second person reads the auction's engine and
  server, and a computer taps around in a running auction. Next: page speed, the before-and-after PDF, Latvia's roster on the 25th.
- **Dec 24, 09:50** (3:50 AM Central) *A dynasty veteran read the whole site as a contender and as a team at the bottom, and it was mostly numbers that didn't agree.* A player had one value on Trade Values and
  another in the Trade Machine: now it is one, with "Our trades paid" in the column next to it on the same scale. The Weekly Matchup and the Team Hub meant two different best lineups: now one. A category
  called strong here and weak there: now every page goes by the rest of the season. The Trade Finder no longer offers a healthy player for only injured ones. **Model change 7:** one missed game no longer moves a
  player's next six seasons (3% closer on nine past NHL seasons). Auction: the rules can be read before signing in, a bid costs a phone 8 KB instead of 72, and the note "this test is set up already" no longer
  disappears when newer rosters come in. A computer tapped around at random for 25 minutes: two small layout faults, nothing else. In progress: the veteran's list of what is too much, and page speed.
- **Dec 24, 09:02** (3:02 AM Central) *The Trade Finder, once more by the league's own trades.* "Trade away" and "Acquire" asked only for even value on the model's scale, which gives a pick half of
  what this league pays next to a player: on 30 lists tried, 91 of the 233 returns among the first eight were even by its trades (two 1st-round picks for Gabe Perreault stood on top). Now those come
  first and the others say "more than usual here". On a phone Open is on the screen in both. A fresh reader of the night's code found four faults, all fixed: a team without a lineup got an error on its
  Team Hub, an empty NHL report counted goals and shots as 0 without a word (fixed on the live site too), "the playoff final final". Auction: a player you hide brings no alerts, quiet hours say what
  they cost.
- **Dec 24, 08:45** (2:45 AM Central) *A usage limit stopped the work from 07:25 to 08:30; the real-clock auction sat it out with its clocks stopped and was resumed.* GitHub's marks on the 07:15
  version: 6 of 12 green, and three real faults behind the others, all fixed: the score line hid "playoffs round 1 is next" on the Mondays between rounds, a team without players couldn't open its Team
  Hub, and one page's tables were 9 pixels too wide with wider letters. **Live site**: if the NHL's skater report comes back empty, the finished days' goals no longer turn into zeros, and the page says when
  numbers are missing. **Made for this league**: 25 of its 28 trades had a draft pick in them, and only 11 of the Trade Finder's 112 suggestions did; now 54 do, the best deal still first. Auction: overnight bids
  the commissioner enters are answered in the order they came in, an alert lost to a restart goes out at the next start, and a bid costs a phone 8 KB instead of 73 (the last one still being tested). Nine small
  things on the HQ list done. *In progress:* the last of the small lists, a fresh read of the night's code. *Next:* speed on a quiet machine, the before-and-after PDF, Latvia's roster on the 25th.
- **Dec 24, 07:02** (1:02 AM Central) *Two of the three fresh walks are done.* The **commissioner**, with nothing but the PDF: every step and every extra found, 57 taps. Fixed: "Undo last bid" named the
  wrong team, "Enter on Fantrax" hid the years on a phone, seven swipes back to the top (now one button). The PDF has a second edition that answers what was asked. The **owner**, from the report to
  going live: yes, with one sentence that is now the same everywhere. Found on the way: the **preview showed the live site's playoff odds**, so nearly every trade there seemed to cost a few points of
  title odds (it now works out its own at each deploy, tried here with both versions); one check would have failed every night after the switch; a refused push left old numbers behind. **Live site**: an
  answer from Fantrax about the bench that can't be read no longer stops the live scores. The auction's own sentences and every tile's number are now checked against the records by two new checks.
  Ready for a yes: the World Juniors card for the live site. GitHub's marks on the 06:38 version: 11 of 12 green, the twelfth was the check's own hurry. *In progress:* three managers on go-live day, less to
  send at each bid in the auction. *Next:* speed on a quiet machine, the before-and-after PDF, Latvia's roster on the 25th.
- **Dec 24, 06:22** (12:22 AM Central) **Live site**: if one of the NHL's reports comes back empty in the middle of a week, the scoreboard asks again and keeps the last complete numbers;
  before, finished days would have shown 0 hits, blocks and takeaways for up to half an hour. The new version also says so on the page. **Staging**: the auction room does less than
  half the work at each bid on a phone (only the rows that changed are drawn, and only the part that is open); the goalie of the week goes by all four goalie categories; small moves in
  playoff odds after a trade read "about the same" when they are within the simulation's noise; [docs/README.md](README.md) says which document is for whom. **GitHub's marks** on the
  version of 06:04: seven green, five red, every red one a fault of a check, not of the site: 40 news entries where 39 is the limit (three marks), and in Safari's and Firefox's engines a setting only
  Chrome has, cards counted before they were drawn, a room read before it had loaded. All fixed; the next push proves it. **Under way**: a commissioner tries the auction with only the PDF in hand;
  every tile's number against the page it opens; the auction's own written sentences against its records.
- **Dec 24, 05:45** (11:45 PM Central) **The night's data refresh ran without an error.** **Live site**: the playoff odds of December 21 were scored while Fantrax's table was a week
  behind, so The Weekly told a team that had lost 3-10-2 that its odds had gone up; put right in the history and for every later night. **Staging**: that too; a commissioner's nine
  sticking points of an evening alone (31.5: "open spots 0" stops a team, each team's limit beside its name, trades in My team, projected contracts marked, the refused bids made for a team listed too, and
  so on); the test night from the owner's chair (a second start shows the link again, everybody stays signed in at the new address, the guide says what you see at each step); a table
  sorted by hand stays sorted when late numbers arrive; a cap sheet left open no longer undoes a trade; Safari's two last faults found and fixed (GitHub then: 11 of 12 marks green).
  **Checks**: bugs planted in the live scoreboard and the Fantrax reader; one real gap closed (a week counted from an NHL report that came back empty would have been kept for good).
  *Going on:* 31.7, 31.12 to 31.15; a fifth of the skaters' availability jumped every Tuesday without a game being played (31.15; fixed on staging, a sixth line for the model list).
- **Dec 24, 05:10** (11 PM Central on the 23rd) *Both PDFs are final and with the owner*: the commissioner's (six pages, live) and the league's guide (eight pages, for the day the new version is live).
  Somebody ran a whole evening as the commissioner alone: 42 sales, two trades, a restart, a phone offline; every price, contract length and discount was right. *Fixed because of it:* in "A live night" (one player
  at a time, in turns) the computer's teams all passed, so it was the same manager's turn again and again. *A fault that came and went for days, found:* a window closed right after another one stepped the browser
  back twice and left the page (18 of 45 tries, none of 45 now); the check for it fails without the fix. Also: a trade between two teams during the auction in one form; the room waits for the players' names
  instead of showing their numbers for a moment; a category's rank is the same on every page; Cap space with the injured back; "Your coldest"; the best contracts on a phone; a re-score of the value history
  takes half the time and can be continued. The second set of rules now knows trades: 233 auctions, 103,999 steps, no difference. *Next:* what still tripped the commissioner (nine small things), the owner's own
  part of a test night walked by a fresh reader, a review of the night's code, speed on a quiet machine.
- **Dec 24, 03:50** (10 PM Central on the 23rd) *The owner used the limit reset: the run goes on until Saturday, 2 PM Central* (section 31). The switch to the live site was rehearsed again with the
  shorter menu (25.4). The commissioner's PDF is out, and somebody who had never seen the room walked it on a phone and a laptop: it works from the first tap to the results. *Fixed since the last push:* deleting
  a saved view on the goalies' table led to the skaters; a row of buttons that goes on past the side of a phone shows an arrow, also on the auction's Commissioner page; the practice auction waits while
  you're away; "Yours" in Nominate; the race page's tables no longer blink with a new score; Make room and Call him up in odd weeks. The auction's rules were played again by the second set of rules: 222 auctions,
  100,632 steps, no difference. *Next:* the league's guide, then staging, GitHub's twelve marks, and the morning report.
- **Dec 24, 03:17** (9 PM Central on the 23rd) *The shorter site is built and went to staging* (81764a8f): the menu has 30 pages (69 on the live site), three of them only in their season; the auction room
  shows a signed-in manager 7 (12 before). Pages that joined have one row of buttons; every old address and every old name in the search opens the right one, and "Where did it go?" on Start
  Here has them all. The four things that were missing are there: Make room (Contracts & Cap), Call him up or keep him down? (Prospects), Your picks (Draft), the league's year (Start Here).
  Two reviewers went over them with fresh eyes; what they found is fixed (a call-up's answer during a running week and in the playoffs, words in the summer, categories given up).
  *Checked here:* numbers, links (161 views, 27,805 links), 780 actions, 317 flows, all pages in the look check, seven auction rounds in the browser. *On GitHub:* the full suites are running.
  *Under way:* the last layout of the commissioner's PDF, the pictures of the league's guide. *Next:* the switch rehearsed once more with this version (25.4), speed measured again (25.5), the report.
- **Dec 24, 02:36** *Fewer pages: five helpers are building.* The plan (51 site pages to 30, 12 auction pages to 8) is accepted; the shared row of buttons is built, Settings & Alerts, Rules &
  Methods and the auction's Results are joined already, on their branches. *To staging now:* the commissioner's notice, dated rule changes, the league's own dates in the calendars, "New to this
  team?"; in the auction room the filter by position, "about an hour left", quiet hours, hiding a player, "always ask before a bid", the reminder for unused nominations (off), and on a phone Pause
  always in reach on the Commissioner page. *The three evening reviews are done;* all they found is fixed or written down. *Next:* the joined pages, the four new tools, then both PDFs with the final pictures.
- **Dec 24, 02:10** (8 PM Central on the 23rd) *The owner's list (section 30) goes first.* The model page is written, the commissioner's PDF and the plan for fewer pages are under way.
  *Merged since the last push:* everything the three evening readers found so far (a max that didn't answer when a sale freed the money, the closed-room alerts that didn't say why, a page drawn twice
  when new rosters came in, numbers saved as text in the contract sheet, last season's nights in a new season's history), "Best pickup" counts what it costs to make room, problems
  managers report can be ticked off, a clock box that says what is left, players up for bids by position and order, phone alerts "only the reminders".
  *GitHub's five red marks on the last push:* two cut team names (fixed), three checks that measured wrongly in Safari and Firefox (fixed), and one where GitHub couldn't install the browser.
- **Dec 24, 01:35** (7:35 PM Central) About 85 commits went to staging at 01:31, checked here first and opened once as published. It has **the league's numbers in a Google
  Sheet** (29.1). In the next batch: **a max bid answers where the team was just outbid** (29.3, the last answer on the decision sheet that needed building); **380 mock auctions found a real
  hole** (a team leading its hometown player at $0.9M could spend the $0.1M it saved, be outbid, and miss it for its last roster spot: kept now, and all 380 follow every rule);
  **playoff and title odds a little less sure** (section 11 of `docs/wip/model-changes.md`: better in each of six held-out seasons on who finishes ahead of whom, and on our own 12 weeks); no season odds between a
  summer's start and its auction; a contract sheet without the new auction stops the build and says so; four slow pages draw first; Free Agents never shows a list in the wrong order. Next:
  this batch to staging, one manager on two devices, the commissioner's evening from the printed guide, then the rehearsal of the switch (25.4).
- **Dec 24, 00:45** (6:45 PM Central) Back after the usage limit (22:45 to 00:40) and a restart of the machine; all helpers go on. Merged since: **phone and email alerts for the
  last players' time** (when it's set, moved or taken back, and 15 minutes before: they came only once nobody could put a player up any more), the auction's files in one column order,
  the first finds of the evening from the printed guide ("Bid for a team" had the first team filled in: one tap was a real bid for the wrong one), playoff odds worked out in
  slices so a phone doesn't stand still, and the change to 2027-28 rehearsed to the end.
- **Dec 23, 22:30** (4:30 PM Central) **Speed**: the season simulation, the live odds and the roster what-ifs take a half to a third of the time; every result was compared with the old code
  (one slip found that way and fixed: a starter could stand on the bench of the lineup shown). **Shorter pages** on a phone. **Lineup advice**: every change has to be worth it by itself.
  **Auction room**: the time for the last players can be set in the setup form; a bid that a restored backup had taken back can't come back after a restart; the two sets of rules agree on
  the fresh random auctions, with the settled ones kept as tests. **Live site**: opened with the clock on December 24, on December 28 before and after the lock, and on January 1: 76 pages,
  no fault. The alerts script sends only from GitHub now (28.6). Canada's World Juniors roster of 22 is right: they left three places open. Next: the commissioner's evening from
  the printed guide (28.1), the exports in a spreadsheet, how sure the season odds should be, then the rehearsal of the switch (25.4).
- **Dec 23, 21:25** (3:25 PM Central) **Auction room**: "Last players" can be set for a time, also before the auction opens, and happens by itself; a leader who changes the
  max keeps the lead; a $0 sale for a full team asks first; an undo that crosses a new bid does nothing and says so. The random auctions make the seldom moves too now, and the two sets of
  rules agree on every one. One auction runs in real time since 20:32 (27.4). **The change to 2027-28** was done in a copy with the checklist: five things would have gone wrong
  in August (older trades and drafts gone, a half-done set-up published, the opening week held back, false alarm emails), all fixed, with a test of its own (`check_newseason.js`).
  **Phones from 2021** show the site properly on staging as soon as the live site's build tool has the change. **Planted faults**: 84 of 100 are caught now in the auction's rules,
  79 of 100 in the engine (67 and 46 before), and three real ones turned up on the way. Both films are done. Next: fewer taps, the rest of the small findings, the rehearsal of the switch
  with the final version (25.4), Latvia's roster on the 25th.
- **Dec 23, 20:20** (2:20 PM Central; a usage limit from 18:35 to 19:40, it went on by itself) **Live site**: 19 commits of number fixes from the review of staging. The ones a manager could
  meet: once the trade deadline is past, a deal is worth what it brings from next season on; playoff and title odds don't read 100% or 0% before it's settled; cap room counts the players
  who come back from injured reserve; three-team trades name the right sender; on the Monday before a lock the pages count the week that starts, not the one that ended. All of main's own
  checks pass, and the published pages were opened one by one. **Four helpers are done**: the outside audit compared 71,980 facts the site shows with the raw files (one real fault, fixed on both
  sites), every contract option in the engine matches a second calculation, the leftover list is empty, and the two model changes are measured. **Staging** gets the auction's second round: the
  commissioner's undo asks again when a new bid came in meanwhile, a move a restored backup took back isn't confirmed, signing in after signing out works without a reload. Next: this batch
  to staging, section 26, the look helper's second list, the last two World Juniors rosters.
- **Dec 23, 17:50** (11:50 AM Central) **Failed-run emails, the real end of it** (live): one bad night no longer emails anybody. The nightly notes what went wrong, the next one mostly
  puts it right, and an email comes only for what has lasted two to four days; `docs/COMMISSIONER.md` has the table. The deadline night's extra refresh would have started hours late (GitHub's timer
  runs 3 to 7 hours behind here): fixed. A page the NHL doesn't send can't turn a player's career into last season's games any more, and career games are counted the same night. Also live:
  the odds during a goalie's game, 11 players' values with an overpriced signed RFA deal, a finished week shows Fantrax's official score, the USA's World Juniors roster (left: Finland,
  Latvia). **Staging** has the first two rounds of the thirteen helpers' work: 91 commits of fixes, checks and shorter documents. The auction ones that mattered: a bid on a player who was taken down came back by itself
  the next time he was up; the hometown discount took a bid below the lowest salary. Next: the rest of section 24, then a second errand test with other teams.
- **Dec 23, 17:10** (11:10 AM Central) The errand test is through (section 23): 31 errands, 38 stumbles, all fixed but one name that is the owner's choice. The version before it
  passed all nine site checks on GitHub, in the engines of Chrome, Safari and Firefox. The owner asked for more at once before Christmas: thirteen helpers now go over the auction room, the
  numbers, the nightly, the documents and the look at the same time (section 24). No news on the World Juniors rosters of the USA (due December 24), Finland (after its game
  today) and Latvia. Next: this batch to staging, then each helper's fixes as they come in.
- **Dec 23, 16:15** (10:15 AM Central) The switch to live is rehearsed again with today's version: check, prepare, switch, a night after it, and back. Every old address opened, and going
  back restored the old site exactly with that night's data kept. The full-size auction (14 teams, 108 sales) passed 21 of 21. The fresh read of the loading code (22.4) found four
  faults, fixed. The search box reads trades (22.7). No news on the World Juniors rosters of the USA, Finland and Latvia yet; next look tonight. Next: speed limits for the newest pages,
  the marks on GitHub, more of section 22.
- **Dec 23, 15:55** (9:55 AM Central) The Dashboard opens without the other pages' code: a first visit on a slow phone takes 5.0 seconds instead of 6.6 (the live
  site: 8.7). A new check that every name in the code exists found one fault, fixed. Section 22 started: the search box answers questions,
  Trade History follows each piece of a deal, and a PDF shows today's site and the new one side by side. The full run on d605543b passed 80 of 81; the one that failed was the test
  itself losing its browser storage, and it starts over now when that happens. Under way: a fresh read of the loading code (22.4). Next: the heavy checks on a
  quiet machine and the switch rehearsed again (22.6), the USA's World Juniors roster tonight.
- **Dec 23, 15:05** (9:05 AM Central) Three things finished since the last entry. **World Juniors without upkeep** (20.10): the nightly reads scores and
  playoff pairings by itself (live site), and staging shows them. **A real trade rehearsed** (20.4): what it found is fixed on both sites; the worst charged
  both teams dead cap when the new one dropped the traded player. **A fresh read** (20.5): 14 faults, fixed. Germany's final World Juniors
  roster is in. All 24 number checks and all 55 page checks pass on the merged version. Then the small ones of
  section 21: traded picks during the day, a morning message that tells nothing twice (live), the plan on one page. Next: staging, the heavy checks
  (20.6), the switch rehearsed again (20.7), code nobody runs (21.1), the first second on a slow phone (21.2).
- **Dec 23, 14:30** (8:30 AM Central) Section 20 under way. The auction plan prints on one page (20.1); Settings say so when a browser can't keep a choice; a
  forgotten test night stops by itself after four quiet hours. **Past seasons** (20.8): the nightly files a finished season whole, and the Record Book keeps the
  champions and all-time bests. League guide rebuilt with today's screens. Every page check passed here on 12949f3a (53 of 53), and on GitHub 5d18a6f6 passed 11 of 12; the
  twelfth found a real fault in Safari's engine (20.9), fixed. Two helpers are at work: a rehearsal of a Fantrax trade arriving, and a fresh read of this
  morning's code. Next: merge both, the heavy checks on a quiet machine (20.6), World Juniors rosters tonight and tomorrow.
- **Dec 23, 14:20**
  - *Auction:* read out loud for a manager who can't see the room well (a new bid, being outbid, one minute and ten seconds left); a new commissioner password or view-only link stands in the history.
  - *Staging, HQ:* the days before the deadline as a buyer and a seller (16.6) and two fresh reviews of everything written today (16.7) are through. Tables keep their sorting on
    every page, My Page holds up with two tabs open, a star stays with a prospect who signs his entry-level deal, odd addresses don't stop a page. Every trade has its own address.
    New: **deals you're working on** (19.1).
  - *Checks:* all 23 auction checks, the number checks, links, dates and hub passed on the merged version; the page checks are running again.
  - *Next:* staging gets all of it, then section 19. World Juniors rosters this evening (USA, Finland, Germany, Latvia).
- **Dec 23, 12:50**
  - *Auction:* 13,321 more random auctions (14.6): one rare fault before the start, fixed. HQ's rosters could come in over a sale whose player had changed teams on HQ since.
  - *Staging, HQ:* a week lived day by day as a manager (14.7), and what it turned up: advice that costs a roster spot for nothing is gone, the to-do list is quiet early in
    the week, a finished week says who won. New: a trade in short, the standings with this week's score added, tables on a phone that start with the column you decide on,
    and "good" in blue instead of green for whoever sees green and red as one color. The rule for call-ups is now one rule in one place (13.3).
  - *The switch to live* was rehearsed again in a copy with today's version, there and back: works, old links and the way back included.
  - *Checks:* 68 of 73 on the merged version at first; the five were a page test that didn't know the new phone tables, team badges too low to tap and a cut-off "2G+A". Fixed.
  - *Under way:* the days before the trade deadline as a buyer and a seller (16.6), and two readers who go through everything written today (16.7).
- **Dec 23, 12:05**
  - *Staging, HQ:* section 15 is through. The Team Hub's odds move with the live score; charts are as wide as their card; one shade per number of games in Schedule Tools; the
    Offseason Planner's seven seasons fit a laptop; Data & Updates says in plain words how fresh the rosters are and whether the numbers match their sources.
  - *Somebody new, on a phone:* all fourteen teams fit on one screen to pick from (six did), the two-minute tour comes first instead of three screens down, and no "New on the
    site" for somebody to whom everything is new.
  - *Checks:* the auction's 23 checks pass on this version. GitHub now plays five minutes of new random auctions with every push. The auction room passes in the engines of
    Safari and Firefox too; the one failure there was a test step only Chrome can do.
- **Dec 23, 11:45**
  - *Auction:* a long run of random auctions (14.6) found one more rare fault after 3,200 of them: undoing a bid could put a team that was already over its cap further over. Fixed;
    the run goes on with the corrected rules. Contract calls pasted from the league's real 2027 sheet all read correctly (14.10), and the room says so when a sheet's prices
    follow another formula.
  - *Staging, HQ:* going Back to the Team Hub lost your place about every other time since this morning's speed-up of its Season tab. Fixed, with a test. The look at every page
    on a laptop and a tablet (13.1) is finished.
  - *Alerts and the weekly email* (14.8): team names instead of codes, dates as words, each player once.
  - *Next:* all checks on this version, then staging and the morning report. A week on the new site, day by day (14.7), is under way. New: section 15.
- **Dec 23, 11:25**
  - *Auction:* a second reviewer read all of the room's code with fresh eyes: 13 rare mistakes fixed, each with a test (a max typed with a bid that was lower than the one
    before, clocks after an undone bid and a new overnight pause, a sale put back up taking a team further over its cap). Every way of hosting it was run again, a whole evening
    in 15 browsers over a secure connection included; the server's setup script now also finds a taken port on a bare machine. New: 14.4 and 14.5.
  - *Staging, HQ:* every page looked at on a laptop, a wide screen and a tablet (13.1): half-empty cards in two columns, headings that line up, long explanations that
    fold. The pickup without the call-ups (13.2), the largest text size everywhere (13.4), 14.1 to 14.3.
  - *Checks:* all 12 groups on GitHub passed, in three browsers' engines. Every page on 21 dates through next summer: 1,512 pages, no error.
  - *Next:* everything once more on the merged version, then 14.6 to 14.10. World Juniors rosters this evening.
- **Dec 23, 10:40**
  - *Auction:* three made-up strangers with only the invitation played an evening on phones, and what they stumbled over is fixed: news stopped after a test was
    started over, a lost password handed the team to the computer, a pause read "closing". The quick guide is on the site. "Things to try" starts above the players on a
    phone. A $1.0M win with a hometown discount costs $0.9M, as last summer and as on HQ's other pages (the room said $1.0M). Two more league questions: 19 and 20.
  - *Staging, HQ:* a free agent in Try a lineup, from four pages, and as a link (12.2, 12.3); a starred view as start page (12.4); Team Hub builds only what you
    open, and its cards can be arranged (12.5); the league rules as twelve cards, found from the search box; every page looked at on a phone.
  - *Found and fixed:* the Pickup Planner counted too few roster spots for 8 of 14 teams, because a lineup can also call up your own players. "Cap after" was up to $3.9M
    too high. Fixed on staging and on the live site. A page whose code can't be fetched opened the whole site a second time.
  - *Checks:* all page and number checks passed in Chrome's, Safari's and Firefox's engines. One card of the test night was 1 pixel too low there: fixed.
  - *Next:* 12.1's slow parts (hosting, soak, every date), then section 13. World Juniors rosters this evening.

- **Dec 23, 09:30**
  - *Auction:* an evening played by 14 characters, and what they stumbled over fixed (10.4 and `docs/wip/auction-evening.md`): clocks stand still through a short
    stop, a view with big buttons, the commissioner sees which bids came too late. How it went, pictures and next season's contract sheet (10.6). It ends itself: a few
    lines in the chat, and one file that gives the auction a page on the site for good once the server is off (11.6).
  - *Staging, HQ:* the day of the switch rehearsed in a copy, with the way back (`docs/GO_LIVE.md`); people who know the old site find their way; Try a lineup (11.1); a
    star keeps the view (11.2); arrange the Dashboard (11.3); the number on the app's icon (11.4); a third less code on a first visit (11.5); the new league guide (10.10).
  - *Live site:* last week's lineups and scores could be missed when a refresh ran right at the turn of the week. Fixed.
  - *In progress:* section 12. *Next:* the World Juniors rosters this evening, then the report.

- **Dec 23, 08:05**
  - *Staging, HQ:* what the short names mean (10.7), and a plain line for the table headings that had none; the number on My team, reasons in My Page's
    movers, "Worth to you" by your categories (10.9). Weekly odds at night (10.8): measured and not built, the pages are fast enough.
  - *Checks:* Safari's and Firefox's three failures were the tests themselves. A browser download on GitHub that hung for 20 minutes is now stopped and tried again.
  - *In progress:* 10.1 to 10.6 with four helpers. *Next:* their reviews and merges, the league guide (10.10), the World Juniors rosters this evening.

- **Dec 23, 07:45**
  - *Staging, HQ:* the season in review (4.8), "The season so far" until week 24, first tab of the Record Book, each card a picture. Tables your way (3.5, 9.3): choose and order
    columns, save a view under a name or send it as a link, the name column and headings stay in sight, filters behind one button on a phone. Back puts a page as you left it
    (9.8). No chance says 100% or 0% while it can still go the other way. 34 leftover variables are out of the code.
  - *Safari:* the sideways scroll on a phone is gone, confirmed on GitHub. Three test steps that were out of date are fixed.
  - *Sections 1 to 9 are built* except what needs people, a real phone, a host or a date. *New:* section 10, the rehearsal of the switch and the next round of comfort.
  - *In progress:* 10.1 to 10.6. *Next:* 10.7 to 10.10, the World Juniors rosters this evening.

- **Dec 23, 07:15**
  - *Live site:* a trade link with a player who has since been dropped broke the Trade Machine; it now opens without that player and says so. The Games button on a player page finds the
    game log again.
  - *Staging, HQ:* Commissioner Checks opens with one list for the week, with a message to copy for each manager, and watches the graduation rule night by night (4.9);
    every page prints dark on white without menus and buttons (3.11); a tap on a prospect opens the quick view, like any player; your categories (9.5), with how often you win each one in the weeks left, and draft day (4.7) are in; a page opened as a panel closes can't be undone any more, in any browser.
  - *Staging, auction:* the sign-in page as a QR code, on the TV board while people arrive and on the commissioner's page.
  - *Dead code (7.4, 8.4):* looked for with a proper tool: next to nothing was left (36 variables, one helper), and it found one mistake in an old comparison mode. Loading the auction's code
    only when it's opened was measured and left alone: a tenth of a second on a phone's first visit, against one more thing that can fail on auction night.
  - *Accessibility and speed (5.9, 5.10):* closed. No findings on 88 page views at three sizes; 76 pages inside their speed budget.
  - *In progress:* tables (3.5, 9.3, 9.8) and the season in review (4.8). *Next:* chances that never say 100% while games are left, the full run of all checks on
    the merged version, then the World Juniors rosters this evening.

- **Dec 23, 06:45**
  - *Live site:* a Trade History card that had been empty since November is gone; a page opened right after a player card closes stays open in Safari, whichever way
    Safari orders it. Every button on every page pressed once more: 823 presses, no problems. The morning report is on `main`.
  - *Staging, auction:* the last rough edges: the commissioner's sales are the last eight with a search, "Can bid up to" stands beside the team's name on a phone,
    no more "lots" in what people read.
  - *Staging, HQ:* copy for the group chat (9.6); arrows, arrow keys and swipes between weeks, teams and the players of a list (9.10); the one look is finished on every page
    (3.1); nothing sticks out of a phone at the largest text. 9.9 was already there: "New on the site" on the home page, once per visitor, and the list on Data & Updates.
  - *In progress:* tables (3.5, 9.3, 9.8), your categories (9.5), draft day (4.7). *Next:* the auction pages nobody has looked at yet (practice room, turns, the TV board in
    light), 3.11, 4.8, weekly odds worked out at night, then the World Juniors rosters on the evening of the 23rd.

- **Dec 23, 06:00**
  - *Safari and Firefox (5.5):* every page check now passes in both engines on GitHub. Safari's found a real one: a page opened in the moment a panel closes was undone
    by the browser. Fixed on both sites.
  - *Nightly:* tonight's passed, with the new comparison against the sources.
  - *Staging, auction:* the last look at every page with a full auction in it (2.13), the guides and the managers' PDF (2.14), sounds, buzz and a last-ten-seconds signal (3.10,
    without the big-button bid view: the bid box got big buttons instead). Section 2 is finished. What is left there needs people, a real phone and a host.
  - *Staging, HQ:* your own tags and notes on players, followed by every trade tool (9.4); one Settings page with text size, team accent and a code or link that takes your
    setup to another device (9.1, 9.2); undo (9.7); why a player's value moved (4.5, shows once the new version is live and one nightly has run); keyboard, headings and
    large text (5.9); pages open in about half the time on a slow phone, with a check that keeps it so (5.10).
  - *In progress:* tables (3.5, 9.3, 9.8), the last of the one look (3.1). *Next:* 9.5, 9.6, 9.9, 9.10, 4.7, then the World Juniors rosters on the evening of the 23rd.

- **Dec 23, 05:15** (a usage limit from 04:04 to 04:40; it restarted by itself)
  - *Failed-run emails (1.2):* gone for good. A failed staging check is a red mark on the commit and a warning, never a failed run. All auction checks pass on GitHub.
  - *Live site:* the number audit (5.1) is done: 385,000 numbers, 10 errors, all fixed on both sites; the nightly repeats the comparison. Five more fixes from the page checks
    (names instead of accounts, tables' downloads, links to missing weeks).
  - *Staging, auction:* My plan (4.4), the room's own questions instead of browser pop-ups, and everything merged and tested together. Checked in Safari's and Firefox's engines (5.5).
    The Codespace setup was rehearsed in its own image.
  - *Staging, HQ:* the page merges (8.2) are done, 72 to 50 pages, with a list of what a manager could miss; the summer path (4.3): planner, contract calls and My plan share one
    set of figures. One command for all checks (7.1), checks on GitHub on every push (7.2).
  - *New:* section 9, making the site your own, at the owner's word.
  - *In progress:* auction-night sounds (3.10), the last of the one look (3.1), accessibility and a speed budget (5.9, 5.10), Settings (9.1, 9.2), tables (3.5, 9.3, 9.8).
    *Next:* 2.13 and 2.14 on the final room, 9.4 to 9.7, 4.5, 4.7, then the World Juniors rosters on the evening of the 23rd.

- **Dec 23, 03:30**
  - *Failed-run emails (1.2):* done. The auction checks passed twice in a row on GitHub, the nightly has passed since December 22.
  - *Live site:* season totals, Buy Low shooting %, Hot & Cold goalies and link fixes; a nightly log of World Juniors games (first needed December 27).
  - *Staging, auction:* both first-time tests are in (2.12): the commissioner's, and most of the manager's on a phone (bidding redone for a thumb). Bad networks
    (2.5, 2.11) finished. Also: settings that don't go together are said as you pick them; fewer nominations mid-auction count right; a test's backup can't
    be put into the real auction; alerts come back with the backups if the machine is lost.
  - *Models (section 6, 8.3):* all tested, written up in `docs/wip/model-changes.md` (staging branch). One change adopted: rates are pulled toward players with the
    same ice time. Injury returns refreshed. Shot quality is filed weekly now, so 6.3 can be tested in February.
  - *Staging, HQ:* every kind of day and bad data (5.6, 5.7) merged, links, agreement and random use (5.2, 5.4, 5.8) merged, ten more restyled pages, a World Juniors
    recap (4.6).
  - *In progress:* the page merges (8.2), the last restyled pages (3.1), the end of the manager's phone test. *Next:* 2.13 and 2.14 once that is in, then 4.3, 4.4,
    7.1, 7.2, 3.5 and 5.1.
- **Dec 23, 02:40**
  - *Failed-run emails (1.2):* the nightly passed three times in a row. The auction checks passed twice, then failed once more at 02:40: the
    rehearsal looked at its 15 browsers just as Docker added a network card, which makes Chromium drop every connection. Shown with an
    experiment, and the test now waits for the server's own count. Still open until two more green runs.
  - *Staging, auction:* everything the helpers finished is merged: 36 whole mock auctions, random ones, and the table of how long an auction
    takes (2.4), crashes at every step of saving (2.6), a three-day auction on the real server (2.7), the second security review (2.8), the
    summer 2027 rehearsal with the results in next season's contract sheet (2.9). Short names in the menu. Ready for a test night.
  - *Staging, HQ:* one look with a style guide (section 3), "What needs me today", the quick player view and one search box (section 4),
    checks that pages agree and links work (section 5).
  - *Section 8:* the page list is `docs/STAGING_REVIEW.md` on the staging branch (72 menu pages to 50); the merges are being built on staging.
  - *In progress:* bad networks (2.5, 2.11), two first-time tests of the auction (2.12), the page merges, wrong numbers on the live site, models on past results,
    a nightly World Juniors log (has to be live before December 26), every kind of day and bad data. *Next:* 2.13 and 2.14, then sections 6 and 7.
- **Dec 23, 02:05** Run started 01:22.
  - *Live site:* the nightly now compares its new files with the published ones before it publishes, and keeps the last good ones when a
    source sends nonsense (replayed over 274 past nights: it would have held back the six that were really broken, and no others).
    Rosters for another week than the one asked for are refused (1.7). 1.1 confirmed (the live scoreboard reads Fantrax with the
    key). The failed-run emails: the nightly's were fixed on December 22 (its last two runs passed); the auction checks' came from
    a sign-in form that vanished for a moment when fresh rosters arrived, fixed on staging.
  - *Staging, auction:* the test night (2.10) is built, with a free way to run it from a laptop or a GitHub Codespace. Merged from the
    helpers: 2.1, 2.2, 2.3, a limit on clocks that add time, a nomination setting that could stop the auction (found by the mock auctions),
    clock-change nights, and the first security fixes.
  - *Staging, HQ:* Playoff Race page (4.2), "Search every team" in the Trade Finder (4.1).
  - *In progress:* 2.4 to 2.9, 2.11, sections 3 and 5. *Next:* 2.12 to 2.14, then section 8.
  - *World Juniors (1.6):* no final roster for Germany, Switzerland, USA, Finland or Latvia yet; look again on the 24th and 25th.
- **Dec 22, 23:40** Plan written. Nothing started; the owner will start the first run. Next: the hourly restart task, then 1.1.
