# Dynasty Puck HQ: commissioner guide

**In a normal week there is nothing to do.** The site updates itself every night on GitHub, for free, without Claude.

| When | What to do |
| --- | --- |
| Before a lineup lock, if you like | Open **Commissioner Checks** (menu → Rules & help → Commissioner). **This week** lists what needs you or a manager, most urgent first, with a **Copy** button for the message. |
| **This week** says somebody is in an IR slot, but not on the injury list | Ask his manager (**Copy** has the question). He may be back, or Daily Faceoff's list hasn't caught up: the site can't tell which. All of them are under "In an IR slot, not on the injury list" further down |
| GitHub emails you that a run failed | [A run failed](#a-run-failed) |
| Every page has a yellow note with an old Fantrax date | [Fantrax API key](#fantrax-api-key) |
| A league rule or a color changes | [Changing league settings](#changing-league-settings) |
| Contracts changed in a way Fantrax doesn't show (years left) | [The contract sheet](#files-that-need-you-now-and-then) |
| The trade deadline is over | Nothing: the site kept who had each player. Before the summer's auction, look up the ones marked **(unconfirmed)** ([why](#the-trade-deadline)) |
| The playoffs are over | [`AUCTION_SUMMER.md`](AUCTION_SUMMER.md), the whole summer in order |
| The auction is over | [New season checklist](#new-season-checklist-each-summer), on this page |
| The preview is ready to go live | [`GO_LIVE.md`](GO_LIVE.md) |

All of it happens on the repository's page: https://github.com/gavinpastreich/dynasty-puck. To start a job by hand: **Actions** (at the top) →
the job's name on the left → **Run workflow** → the green **Run workflow**.

## A run failed

The site always keeps its last good version, and the next run tries again. An email means that something didn't put itself right:

| What | You hear about it | What to do |
| --- | --- | --- |
| The site's data stopped updating | after about two nights, then weekly | Open the run from the email: the red line at the top says why |
| Fantrax doesn't answer (an expired key, most likely) | after two and a half days, then weekly; in the summer once, after two weeks | A new key ([Fantrax API key](#fantrax-api-key)) |
| One source keeps sending nonsense, so its last good data stays | after four days, then weekly; in the summer once, after two weeks | The next part |
| A check of the site's own numbers keeps failing (the site is up to date) | once, after three days | Pass it on to Claude |
| Every run of the live scoreboard or of the alerts failed for a day | then, and weekly | Open the run it names |
| You changed a file or pressed **Run workflow**, and nothing was published | right away | The red line at the top says why. After an edit it is most often a missing comma or quote: open the file on GitHub → **History** → compare with the version before, and fix it |

**It says "Data gate"**: a source sent empty rosters, a team without players or half the stats, and the last good data stayed up.
Usually the next refresh is fine. If the drop is real (a team really did clear out half its roster):
**Actions** → **Nightly data refresh** → **Run workflow**, tick **Publish anyway**, run. Empty rosters and broken files are never published,
ticked or not.

A single bad night is a yellow note on that night's run and nothing else. A red job inside a green run is normal: the run's
last job decides. What is still wrong, and since when, is in `data/health.json`.

"Site checks" and "Auction room checks" never send you an email: they always finish green, and what they found is on the commit
(the tick or the cross next to it in the list of commits).

## Changing league settings

All league rules live in one file, **`config/league.json`**. On GitHub: open it, click the pencil, edit, **Commit changes**.
The site shows the change about 10 minutes later. Money is in $ millions. Keep the quotes, commas and brackets as they are.

| Setting | Meaning |
| --- | --- |
| `capByYear`, `capNote` | The cap per season, and the text under it on Contracts & Cap. Add the new season each year. |
| `notice` | One line from you on top of everybody's Dashboard and Team Hub ([how](#a-notice-to-everybody)). |
| `dates` | The league's own dates, the summer's above all: in every calendar feed and on Schedule, My week ([how](#the-leagues-dates)). |
| `ruleChanges` | The list "What changed in the rules, and when" on Rules & Methods ([how](#a-rule-changes)). |
| `minSalary` | The smallest salary and the smallest bid. |
| `deadCapPct`, `deadCapContracts` | Dead cap on dropped contracts: the share of each remaining year, and which contract types leave it. |
| `irSlots` | How many IR slots a team has in Fantrax. An injured player is told to go to IR only while one is open. |
| `irCapExempt`, `minorsCapExempt` | `true`: a salary in an IR or a Minors slot in Fantrax isn't on this season's cap. (Later seasons always count every contract.) |
| `lineup`, `goalieMinGP` | The weekly lineup and the goalie-games minimum. |
| `goalieMinCats` | What a team below the minimum loses. `["GAA", "SV%"]` is how Fantrax scores it; `["W", "GAA", "SV%", "SHO"]` takes all four. |
| `graduation`, `elc` | Career games for MNR graduation; ELC salary and length. |
| `elcExpiry` | What a contract costs when an ELC is up (years → a season's price), and the 1-year extension. |
| `rfa` | RFA age limit and the premiums (the first number is for 1 year, the next for 2 …). |
| `initialAuctionRfa` | The contract sheet's formula for players who came from the 2025 auction. |
| `auctionBands` | Winning bid → contract length. A new set goes under the summer it starts in (`"2027"`); without one the last set stays. |
| `hometownDiscount` | The share off the winning bid, and the trade deadline that decides who gets it (change it every season). `freeAgency` stays empty: free agency then starts the day after the fantasy season's last day. |
| `playoffs` | Teams, weeks, and whether division winners take seeds 1-2. |
| `leagueDraft` | Rounds, and the years whose picks can be traded. |
| `teams` | Each team's `color` (`#rrggbb`, dark enough for white letters) and `abbr` (1-3 letters on its badge). Leave the `code` alone: it's the team's name inside Fantrax. To let the league choose, for a later day: the page **Team colors** (`#/team-colors`, or the search box; it is in no menu). It has a message for the group chat, every manager picks a color, designs a badge if they like, and copies the answer, and at the bottom of the page the pasted answers become the lines for this file. A badge is one more word there, `badge`, for example `"badge": "shield-stripe-1450a3-f2b632-crown"` (shape, pattern, two colors, letters or a drawing; or both, `"free-plain-14613a-ffd54a-gator-WG"`: no frame, a gator, WG on a ribbon). Without it the team has the square with its letters. One that can't be read is named on Commissioner Checks and left out. When you change a team's `color` by hand, change it in its `badge` too. |
| `auctionRoom` | Who sees the auction room on the live site. `"link"`: only somebody who opens a link to it, for example the [practice auction](https://gavinpastreich.github.io/dynasty-puck/#/auction-setup?practice=1); from then on it stands in that device's menu. `"menu"`: everybody, in the menu, the search and What's new. |
| `auctionLayout` | The arrangement everybody's auction room opens in: the code (or link) of a layout from "Build your room". Empty: the draft room. Whoever has picked a layout keeps it, and a phone keeps the phone's room ([more](AUCTION_ROOM.md#the-rooms-layouts)). |
| `draftRoom` | Who sees the draft room, where the prospect draft can be held live, on the live site. `"link"`: only somebody who opens a link to it (`#/draft-room`), and that device has it in the menu from then on. `"menu"`: everybody, under Prospects, in the search and on Draft day. What it is and what is still open: [docs/wip/DRAFT_ROOM.md](wip/DRAFT_ROOM.md). |
| `alerts` | Phone-topic prefix, the league email address, how many hours before a lock the reminder goes out, day and hour (ET) of the weekly email. `auctionInvite`: the one message to the weekly email's list when the auction is set up, off until you turn it on ([how](AUCTION_ROOM.md#the-weekly-emails-list)). |
| `live` | How often the scoreboard is counted during games. Leave it alone. |

**A team changed its name?** Change its `name`, nothing else (Commissioner Checks says when a team has a new one in Fantrax). The league schedule and old trades on file keep the old name, and the nightly
refresh works out whose it was. If two teams change theirs in the same week, it can happen that it can't tell them apart: that refresh
then stops with a message naming both, the site stays as it was, and adding the old names to `oldTeamNames` (`"Old name": "CODE"`) settles it.

### A notice to everybody

In `notice`, between the quotes: `text` (plain text, up to 200 characters) and `until`, the last day it stands there:

```
"notice": { "text": "Lineups lock on Sunday this week, not Monday.", "until": "2027-01-17", "link": "#/calendar" }
```

It stands above everybody's Dashboard and their own Team Hub until that day is over (Eastern time); each person can hide it, and a new text shows again
for everyone. `link` can stay empty; it takes a web address (`https://...`) or a page of the site (`#/cap`, the end of its address). To take the notice
down early, empty `text`. If something in it can't be used (no last day, a text that is too long), Commissioner Checks says so under **This week** after
the next refresh.

### The league's dates

`dates` is empty until you fill it in, for example in spring:

```
"dates": [
  { "date": "2027-06-15", "name": "Contract calls due", "note": "Send them to the group chat." },
  { "date": "2027-07-10T19:00", "name": "Rookie draft" },
  { "date": "2027-08-14T13:00", "name": "Free-agent auction opens", "note": "In the auction room." }
],
```

(These days are made up.) With a time it is Eastern; without one it's the whole day. Each goes into every team's calendar feed and the league's within a
few hours of the next refresh, with a reminder the day before, and as a message the day before to every phone that added the topic for the dates (Alerts page; it goes to nobody else); on the site it stands on Schedule, My week, in "The league's year" on Start Here (with "calls", "auction" or "draft"
in its name it is the day of that step there), on the Dashboard when it is the next one, and from three days before under "What needs me today". Change the `date` and it moves in everybody's calendar; change the `name` and it's a new event. Days that are over disappear from the site by themselves.
A date that can't be read is left out, never the others, and Commissioner Checks says which.

### A rule changes

Two edits in the same file: the setting itself (the table above), and a line in `ruleChanges` so everybody can see what changed and since when:

```
"ruleChanges": [
  { "date": "2027-07-01", "text": "Changed: the smallest salary is $1.5M. It was $1M." },
```

A plain sentence of up to 300 characters; the order doesn't matter. The list is closed at the foot of Rules & Methods → **League rules** until somebody opens it. It
starts with the six decisions of 2026 that this repository has a date for. An entry without a readable date is left out, and Commissioner Checks says so.

## Files that need you now and then

Rosters, contract types, salaries, lineups, standings, picks, adds, drops, trades, traded cap space, NHL numbers, injuries, the draft
boards and the news all come in by themselves. Two things Fantrax doesn't have:

- **The contract sheet** (`raw/2026-27/Contract Sheet 2026-27.xlsx`): Fantrax doesn't store how long a deal runs. Upload the new one after the
  summer's decisions or whenever a deal of several years changes: open the folder on GitHub → **Add file** → **Upload files**, the
  same name as before. The site reads whether an ELC is 1 or 2 years from its Term column, so keep that filled in.
- **Cap hit penalties** (`raw/2026-27/league/cap_penalties.csv`, one row per player, $M per season): drops are added by
  themselves. Change it only where Fantrax's "Cap hit penalties" says something else.

Any other file in `raw/` can be replaced the same way; the site rebuilds itself. Fantrax's trade-history export is optional: it only
adds exact trade dates.

## Fantrax API key

**The key is in place since December 22, 2026.** Every visit gets the rosters from the last nightly refresh, or from the live
scoreboard's job on game days (the dot next to the search box says "Live" or "Nightly").

If Fantrax refuses the key one day, every page shows a yellow note with the date of the last rosters. Until it's fixed the site doesn't
see roster moves, trades, lineups or standings; NHL numbers and projections go on, and nothing already on file is lost. A new key:

1. Signed in to the commissioner's Fantrax account, open **https://www.fantrax.com/developer** → **Request an API Key**. Choose **My own league** (it keeps
   working when the league is renewed). What it's for: "The league's own website (rosters, standings, matchup scores and contracts
   for our Fantrax league), refreshed nightly." Fantrax reads every request, so allow a few days.
2. On GitHub: **Settings** → **Secrets and variables** → **Actions** → `FANTRAX_API_KEY` → the pencil → paste the key. Nowhere else: not in a chat, not in a file.
3. **Actions** → **Nightly data refresh** → **Run workflow**. The yellow note goes away with that run, and weeks that finished meanwhile are
   filled in from Fantrax's own scores.

What the key may be used for (Fantrax's terms, same page): your own use and tools for leagues hosted on Fantrax, which is what this site and
the auction room are. Not for copying the league to another fantasy service or for building one.

(If Fantrax ever renames the parameter the key travels in: a repository **variable** `FANTRAX_KEY_PARAM` with the new name; nothing else changes.)

## Emails and phone alerts

Both are on; nothing to set up. Managers choose theirs under **Settings & Alerts**, **Alerts**:

- **Phone**: each team has its own topic in the free ntfy app: a reminder before each lock, a last call if the lineup still has a
  problem, a morning note when something happens to the team, and the day before the trade deadline. A second topic, the same name with
  `-lock` at the end, carries only the reminders, for whoever wants less. If spam ever shows up on a
  topic, change `alerts.ntfyPrefix` and everybody subscribes again.
- **Calendar**: every lock of the season.
- **Weekly email**, Mondays: a manager taps **Sign me up** and sends the message that opens. The list lives only in the league's mailbox,
  dynastypucknotifications@gmail.com. Nobody had signed up as of December 23, 2026.

To see the weekly email without sending it to anybody: **Actions** → **Alerts** → **Run workflow**, type `emailtest`, run. It goes only
to the league's own mailbox. (`weekly` sends it to everybody on the list.)

If the emails stop, the mailbox's app password has probably expired: signed in to that Gmail account, make a new one at
https://myaccount.google.com/apppasswords (2-Step Verification has to be on) and paste it on GitHub as `DP_EMAIL_APP_PASSWORD`, the
same place as the Fantrax key.

## The trade deadline

The hometown discount goes to the team that had the player from the deadline (`tradeDeadline` in the settings; in 2026-27 January 29, 11:59 PM ET) on, and the site sees that
from its nightly rosters. That night it looks once more about 40 minutes before midnight. An add or a drop it can't place before or after the
deadline shows a yellow **(unconfirmed)** on Contracts & Cap and in the Offseason Planner, with the current team as the likely one.
Check those players' dates in Fantrax's transaction log before the auction. Trades that night count as before the deadline.

## Past seasons

Nothing to do. From the last regular week on, the nightly refresh keeps the season as `raw/seasons/2026-27.json`, and closes it a week after the final.
League History then has "Past seasons" in its list under Records.

**The season before this site** (2025-26) can be typed in: on GitHub, **Add file** → **Create new file**, name it `raw/seasons/2025-26.json`:

```
{ "season": "2025-26",
  "champion": "Team name", "runnerUp": "Team name", "first": "First in the regular season",
  "table": [["Team name", 200, 120, 40], ["Next team", 190, 130, 40]],
  "note": "One line about it, if you like" }
```

Only `season` is needed; leave out what you don't know. `table` is wins, losses and ties in categories, first place first. Old team names
are fine if they are in `oldTeamNames`. A mistake in the file is named in that refresh, and the season is left out until it's right.

## World Juniors (until January 5, 2027)

Nothing to type during the tournament: scores, playoff pairings and the prospects' lines are read every night from NHL.com, and scores and
pairings again during the day by the live scoreboard's job (about every 15 minutes once a game can be over). All ten
final rosters are in since December 25. If a country still changes a player: ask Claude, or edit `tools/research/wjc.json`:

- `"rosters"`: the country and its players as listed, e.g. `"USA": ["First Last", "First Last"]`. Add the country to `"final"` once it's the
  tournament roster, and change its line under `"rosterNotes"`.
- `"out"`: a player who was on the list and isn't any more: `"Will Horcoff": {"c": "USA", "d": "2026-12-14", "why": "withdrew"}` (or `injured`, `cut`, `unavailable`).
- `"aliases"`: a name written differently from the site's, `"Will Horcoff": "William Horcoff"` (the roster's, then the site's).

If a refresh warns that NHL.com's story couldn't be read: give a playoff game its two countries under `"playoffs"` (`"a": "CAN", "b": "FIN"`; typed ones
always win), or the last part of the story's new address as `"resultsStory"`.

## New season checklist (each summer)

**After the free-agent auction, not before.** The auction is set up from the season that just ended; once the site has moved on, it can't
set up that summer's auction any more (it checks, and refuses). The whole summer in order: [`AUCTION_SUMMER.md`](AUCTION_SUMMER.md).

**After that summer's rookie draft too.** Once the site is on 2027-28, the 2027 picks count as used: Draft Picks and the trade pages no longer
have them, no team's value includes them, and a trade link with one leaves it out. Only the board under Draft Center, **Draft day**, still works for a
draft held after the move, with the order set by hand (the site no longer has last season's finish).

**Nothing breaks if you stop halfway.** After every change the refresh first looks whether everything for the new season is there. If not, the run fails
with one sentence that names every file and setting still missing or wrong, and the site stays as it was, last season's, until the next change
(**Actions** → **Nightly data refresh** → the newest run; GitHub emails it too).

The easiest way: give Claude this list and the files. By hand:

1. **The new league id**, as soon as Fantrax has renewed the league (this one can change before the auction). Rules & Methods → Data & updates shows it once
   it exists; it's also in the league's address (`fantrax.com/fantasy/league/<ID>/home`). Put it into `fantraxLeagueId`. The site then reads
   rosters, trades and picks from the new league and keeps last season's calendar and standings until step 4.
2. **From the auction room** (Results; its server stays on until step 7):
   - **Keep this auction**: its record goes into `raw/auctions/`.
   - **Make the 2027-28 sheet**: the new contract sheet, ready to use (`Contract Sheet 2027-28.xlsx`). Read its check first: teams over
     the cap or their spots, players it can't find, calls still open. Trades and drops after the download aren't in it: make it
     again. This has to happen before step 4; afterwards the site no longer has the old contracts, and the button says so.
   - *Without that button:* copy last season's sheet, delete its oldest season column and add a new last one (the 2027-28 sheet starts at `2026-27` and
     ends at `2033-34`), then paste **Copy the kept contracts** and **Copy for Google Sheets** (Results) under the last row. Old rows can stay,
     and the row of a player who was dropped with years left has to: his old team's dead cap comes from it.
3. **The new folder**, `raw/2027-28/`, with
   - the contract sheet, with the auction's results on it: contracts won there are `BID` with 2027 under **Contract Signed**. With none of them the move
     stops (last season's sheet saved under the new name, or the results never pasted in). With fewer than 28, two a team, it goes on, and Commissioner Checks
     and Data & updates say what's missing: paste the rest in and upload the sheet again, same name;
   - Fantrax's exports of skaters and goalies: last season's official stats and the new projections (the old file names, or
     numbered for their season: `...Skaters_Official2627.csv`, `...Skaters_Projected2728.csv`);
   - the schedule, copied from Fantrax as text: `h2h_schedule_fantrax.txt`;
   - the summer's rookie draft, under the name it downloads with, in the folder itself or in `league/` inside it: Draft Center, **Draft day**, **Results** → **CSV**
     (`dynasty-puck-draft-2027.csv`), or the draft room's **Results** (`draft-2027.csv`: "File with position, club and trades"). `league/draft_2027_rookie.xlsx`, laid out
     like 2026's, works too and comes first. A line that can't be read is left out, and Commissioner Checks says which one and why.

   Nothing is copied from last season's folder, and nothing in it is moved or deleted: older trades and drafts are read from there. Make the folder
   on your computer, open `raw/` on GitHub, **Add file** → **Upload files**, and drag the whole folder in. Nothing changes on the site until step 4.
4. **The settings**, after the folder: `season` (`"2027-28"`), `rawFolder` (`"raw/2027-28"`), `contractSheet`, `capByYear` and `capNote`,
   `hometownDiscount.tradeDeadline`, `leagueDraft.pickYears` (the new year), `playoffs.weeks` if they move. A team with a new name gets it under
   `name`. `nhlGames` can be added if the NHL's season ever isn't 84 games. Change them all in one edit; before you do it, look that `raw/seasons/` has a file for the
   season that ended.
5. **Draft and World Juniors**: `tools/research/board_2030.json` (laid out like `board_2029.json`) and a new `tools/research/wjc.json`. Ask Claude.
6. Watch **Actions** → **Nightly data refresh** go green (red: open the run, it says what's missing), then look at Contracts & Cap: every team's cap and spots.
7. **The contracts against Fantrax**: the auction room, Results, "Enter on Fantrax" now marks every player whose team, salary or contract differs there. After that its server can go.

**Once a year, while you're there:** look at the warnings GitHub shows on a run (Actions tab, open a run). When one says that a step's version is
too old, the `uses: actions/...@v4` lines in `.github/workflows/` need the newer number: ask Claude. "Node.js 20 is deprecated" is only a notice; those
steps already run on Node 24.

## How it runs (for whoever wants to know)

| Job (Actions) | When | What it does |
| --- | --- | --- |
| **Nightly data refresh** | About 20 minutes after a game night's last final; also 05:17 and 10:17 UTC, when `config/` or `raw/` changes, and by hand | Reads Fantrax, the NHL, injuries, lines and news, rebuilds the site's data, counts the season simulation, compares the result with the sources (Data & updates shows it) and publishes |
| **Live scoreboard** | Runs all day in season; counts every 3 minutes while games are on | Scores the week in progress and, on game days, reads the rosters. It writes only to the branch `live-data`: leave that alone |
| **Wake the live scoreboard** | On GitHub's timer | Starts the live scoreboard when none is running |
| **Alerts** | Whenever GitHub starts it, about hourly in season | Phone reminders and the weekly email, never twice |
| **Auction invitation** | Only when you start it | One email to the weekly email's list: when the auction opens, and where. Switched off in the settings |
| **Trade deadline snapshot** | Looks at the date every afternoon and evening; on the deadline's day it waits for its moment | One more refresh about 40 minutes before midnight (the live scoreboard asks for it too) |
| **Deploy to GitHub Pages** | Every push to `main`, after every refresh | Puts the site online, and the preview |
| **Site checks**, **Auction room checks** | Every push of code, live or on the preview | Tests; the result is the tick on the commit |

- GitHub starts timed jobs late, by hours, and sometimes not at all. That's planned for: the jobs start each other, and a morning without a refresh gets one
  from the alerts job. If a game night isn't being followed, run **Live scoreboard** by hand.
- During games the numbers are 2 to 5 minutes behind the ice; Cor for a game in progress trails further, and the page says so.
- In the offseason the live scoreboard can be switched off: **Actions** → **Wake the live scoreboard** → **⋯** → **Disable workflow**, then the same for **Live scoreboard**. Switch both on again in September.
- The preview, https://gavinpastreich.github.io/dynasty-puck/staging/, is the branch `claude/happy-lamport-cxojhx` with the live site's data. It has a purple banner, saves its own settings and is
  rebuilt with every deploy. Going live and back: [`GO_LIVE.md`](GO_LIVE.md).
- To follow another news site, add its RSS feed to `tools/research/feeds.json`; one that stops working is skipped and shown under Prospects → News → Sources.
- The hand-written draft profiles (style, ceiling, notes) are in `tools/research/boards_src.py`; after an edit run `python tools/research/make_boards.py`.

## The numbers in a Google Sheet

Rules & Methods → Data & updates → "In your own Google Sheet" has a formula to copy for rosters and contracts, cap space, standings, scores, skaters, goalies,
values, draft picks and dead cap. Paste it into an empty cell and press "Allow access" once. Every update of the site writes the files again, and
Google looks for new ones every hour while the sheet is open. The columns keep their order, so formulas built on them go on working; in a new season
only the years in their names move on.

## Guides and pictures to send

PDFs first; the two short films are an extra. Each is made from the site's own pages by one command, in a copy of the repository (they need Playwright; the films ffmpeg
too). Run one again after a change to what it shows, and look at it before you send it.

| What | For whom | Command |
| --- | --- | --- |
| [`Dynasty-Puck-HQ-Guide.pdf`](../assets/Dynasty-Puck-HQ-Guide.pdf), the site by what you want to do | every manager | `python3 tools/guide/build_guide.py` |
| [`AUCTION_FOR_THE_COMMISSIONER.pdf`](AUCTION_FOR_THE_COMMISSIONER.pdf), the auction room to try alone, and the rules to decide | the league's commissioner | `python3 tools/guide/build_auction_commissioner.py` |
| [`DRAFT_FOR_THE_COMMISSIONER.pdf`](DRAFT_FOR_THE_COMMISSIONER.pdf), the draft room to try alone and with others, and the questions for the league | the league's commissioner | `python3 tools/guide/build_draft_commissioner.py` |
| [`AUCTION_QUICK_GUIDE.pdf`](AUCTION_QUICK_GUIDE.pdf), how to bid | every manager, before the auction | `python3 tools/guide/build_auction_guide.py` |
| [`NEW_SITE_FOR_THE_CHAT.png`](NEW_SITE_FOR_THE_CHAT.png) and [`TEST_NIGHT_FOR_THE_CHAT.png`](TEST_NIGHT_FOR_THE_CHAT.png) | the group chat | `python3 tools/guide/build_news_card.py site` or `auction` |
| `assets/link-card.jpg` | anybody a link to the site is sent to: the chat shows it under the link | `node tools/guide/build_link_card.js` |
| [`NEW_SITE_IN_40_SECONDS.mp4`](NEW_SITE_IN_40_SECONDS.mp4) and [`AUCTION_IN_40_SECONDS.mp4`](AUCTION_IN_40_SECONDS.mp4) | an extra | `node tools/guide/build_video.js site` or `auction` |
| `assets/film/tour-phone.mp4` and `tour-laptop.mp4` ("Watch the video" in the menu) | when the menu or the tour's words change | `node tools/guide/build_video.js tour-phone`, then `tour-laptop` |

## For whoever changes the code: a new season

Everything that is a season or a year follows `season` in the settings: labels, caps, ages, the sheet's columns, file names, the NHL's schedule and
stats, the draft class and boards. In code: `E.Y0`, `DP.sy(k)`, `DP.yr(k)` (`assets/js/engine.js`; 0 = this season), `sy(k)`, `sid(k)` (`tools/build_data.py`), `SEASON`
(`tools/nhl_api.py`). Never type a year.

Texts to read again each summer, because they describe one summer or one check (search for the words):

- `assets/js/pages-cap.js`: "2027 tab" (the sheet's draft formula, from `initialAuctionRfa.sheet2027Tab`), and "Fitted to the 2026 auction and checked on the 2025 one" (`DP.priceNote`; `tools/research/auction_range.js` measures it).
- `assets/js/pages-about.js`, Rules & Methods: "2027 tab", "Checked against Fantrax's 2025-26", "Checked on ten NHL seasons", "in a test on 2018-2025".
- "since 2025-26" (Rules & Methods, My Page, the player page) is the league's first season in the trade log: right as long as `raw/2026-27/league/` stays.

`node tools/test/check_newseason.js` moves a copy to the next season, half done in seventeen ways, complete, and with too few auction sales, and checks what the build says and makes of it (a minute or two).
