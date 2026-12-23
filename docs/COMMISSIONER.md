# Dynasty Puck HQ: commissioner guide

Everything below runs on GitHub. None of it uses Claude, and all of it is free on a public repository.

## What runs by itself

| Job | When | What it does |
| --- | --- | --- |
| **Nightly data refresh** (`.github/workflows/refresh-data.yml`) | 05:17 and 10:17 UTC daily (GitHub often starts them hours late; see Timing), about 20 minutes after each game night's last final (started by the live scoreboard), when you edit `config/` or `raw/`, or on demand | Syncs Fantrax (rosters, contracts, salaries, lineup slots, standings, future picks), pulls NHL stats/schedules, Daily Faceoff injuries and lines, rebuilds `data/`, then collects prospect headlines (NHL.com plus the RSS feeds in `tools/research/feeds.json`) and re-scores every prospect for the Prospect Radar, precomputes the season simulation, re-checks standings, rosters and every owned player's NHL totals against Fantrax and the NHL (the result is on **Data & Updates**), commits, redeploys the site |
| **Live scoreboard** (`.github/workflows/live-score.yml`) | One run covers a game night: it waits for the next puck drop (up to `live.waitHours`, set to 20, so the run that finishes one game night stays on for the next, handing over to a fresh run every five hours), re-scores every 3 minutes while NHL games are on, and stops when no game is within 20 hours (the small job **Wake the live scoreboard**, `live-wake.yml`, the alerts and the data refresh start it again when none is up). A run that followed the games to the end also starts the nightly data refresh 20 minutes after the last final, so the night's stats are on the site within about half an hour | Scores the week in progress (locked Fantrax lineups × NHL stats and live game feeds) and publishes one small file, `score.json`, to the `live-data` branch. The Live Scoreboard page reads it. Nothing is committed to `main` and the site isn't redeployed |
| **Alerts** (`.github/workflows/alerts.yml`) | Whenever GitHub starts it (see the note on timing below); sends only when it's time, never twice | Lineup-lock reminders to each team's phone topic, a morning note when something happens to a team, the Monday email digest |
| **Deploy** (`.github/workflows/deploy.yml`) | Every push to `main` | Publishes the site to GitHub Pages (`main` as it is when the job runs, so a deploy queued behind the nightly never puts older data back). Deploys and nightly refreshes take turns in one queue (`concurrency: pages`, `queue: max`), so none is dropped while another runs |

The site also re-synced Fantrax live every time someone opened it, so rosters and lineups were never more than a page load old.
That stopped on Dec 16, 2026, when Fantrax's API began requiring a key (see **Fantrax API key** below). With the key
(saved Dec 22, 2026) the nightly and the live scoreboard read Fantrax for the site. If Fantrax ever refuses it, the site
keeps the last good Fantrax snapshot and every page says how old it is.

To run a job right now: GitHub → **Actions** → pick the workflow → **Run workflow**. The site always keeps its last good version when something goes wrong.

**Emails from GitHub.** "Run failed" now means that something needs a look, because it didn't put itself right:

| What | You hear about it | What to do |
|---|---|---|
| The site's data stopped updating | after about two nights, then weekly | Open the run: the red line at the top says why |
| Fantrax doesn't answer (an expired key, most likely) | after two and a half days, then weekly; in the summer once, after two weeks | A new key in the secret `FANTRAX_API_KEY` ("Fantrax API key" below) |
| One source keeps sending nonsense, so its last good data stays | after four days, then weekly; in the summer once, after two weeks | See "Held-back data" |
| A check of the site's own numbers keeps failing (the site is up to date) | once, after three days | Pass it on to Claude |
| Every run of the live scoreboard or of the alerts failed for a day | then, and weekly | Open the run it names |
| You changed the settings or pressed **Run workflow** and nothing was published | right away | The red line at the top says why; undo the change if it was yours |

A single bad night is a yellow note on that night's run and nothing else. A red job inside a green run is normal: the run's
last job decides. What is still wrong, and since when, is in `data/health.json` (`tools/nightly_health.py` has the rules).

**Held-back data.** Before it publishes, the nightly refresh compares the new files with the ones on the site. If a source
sent nonsense (empty rosters, a team with no players, half the stats gone, a broken file), the last good data stays.
The run's yellow notes say what was held back and why. Usually there is nothing to do, because the next refresh tries again;
you get an email only when it lasts. If the drop is real (say a team really
did clear out half its roster), run it by hand with the box ticked: **Actions** → **Nightly data refresh** → **Run
workflow** → **Publish anyway**. Empty rosters and broken files are never published, box or not.

**Timing.** GitHub's scheduler is "best effort", and on this repository it starts timed jobs hours apart: the hourly
alerts job has really been running every 3 to 7 hours, and the data refresh often 6 to 17 hours late. The
jobs are built for that: every job that does run nudges the live scoreboard, the live scoreboard nudges the alerts job
about once an hour while it is up (in season that is nearly all day: it waits up to 20 hours for the next game) and starts the data refresh once the night's last game is final, lock reminders go out on the first run inside the 8 hours before a lock (plus a
"last call" in the final 90 minutes to teams whose lineup still has a problem), and the weekly email goes out on the
first run on digest day after the configured hour (the mailbox's Sent folder is checked so it never goes twice).
Scheduled runs can also be dropped outright (2026-12-13: the 10:17 UTC refresh never ran), so from 12:00 to 22:59 UTC
the alerts job starts the data refresh itself when none has started since 10:00 UTC that day (a failed one counts, so
it never retries in a loop).
If a game night isn't being followed, start it by hand: **Actions** → **Live scoreboard** → **Run workflow**.

**Prospect Radar.** The nightly job keeps two small files in `raw/2026-27/prospects/`: `news.json` (headlines from
the last 45 days) and `history.json` (every prospect's model value each night). To follow another news site, add its
RSS feed to `tools/research/feeds.json`; a feed that stops working is skipped and shown as unreachable under
Prospect Radar → News wire → Sources. Nothing else needs upkeep.

**Market Movers and Line & PP Changes.** The nightly job also keeps `raw/2026-27/values/history.json` (every
player's dynasty value each night) and `raw/2026-27/depth/log.json` (line, power-play and goalie-order changes from
Daily Faceoff, 60 days). Neither needs upkeep. The value history also keeps every team's playoff and title odds night
by night (the Playoff Picture chart). When the valuation code changes, the job re-scores the whole history by itself
(it fetches the repository's history first, so that night's run takes about two minutes longer).

During games the page shows numbers that are usually 2 to 5 minutes behind the ice: the job re-scores every 3
minutes and the page checks for a new file every 2.5. Cor for a game in progress can trail further, because the NHL
posts the shift data it is counted from several minutes into each period (the page says so while that is the case).

The `live-data` branch holds only `score.json` (one commit, overwritten each time). Leave it alone. To pause live
updates in the offseason: **Actions** → **Live scoreboard** → **⋯** → **Disable workflow**; to turn them off for good,
clear `live.url` in `config/league.json`. The scoreboard then moves with the nightly builds only.

## The preview site (review changes before the league sees them)

Bigger changes are built on the branch `claude/happy-lamport-cxojhx` and published as a preview at
**https://gavinpastreich.github.io/dynasty-puck/staging/**: the preview branch's code with tonight's data from `main`.
Every deploy of the live site (a push to `main`, or the nightly refresh) also rebuilds the preview
(`tools/assemble_site.sh`); to refresh it on its own, run the "Deploy to GitHub Pages" workflow from the Actions tab.
The preview has a purple banner, starts from your live settings (team, theme) but saves its own, and is never cached
for offline use. How an approved preview becomes the live site, and how to go back: [`GO_LIVE.md`](GO_LIVE.md). While the preview
branch has nothing the live site doesn't have, `/staging/` simply opens the live site.

## Changing league settings

All league rules live in **`config/league.json`**. On GitHub, open the file, click the pencil, edit, then **Commit changes**.
The site rebuilds itself about 3 minutes later.

| Setting | Meaning |
| --- | --- |
| `capByYear` | Cap per season in $M. Add the new season each year. |
| `deadCapPct`, `deadCapContracts` | Dead cap on dropped contracts (50% of each remaining year; which contract types count). |
| `irCapExempt` | `true`: players in an IR slot in Fantrax don't count against the current season's cap. |
| `lineup`, `goalieMinGP` | Weekly lineup slots and the goalie-games minimum. |
| `goalieMinCats` | The goalie categories a team below the minimum loses. `["GAA", "SV%"]` is how Fantrax scores it (checked against the standings, 2026-12-12); `["W", "GAA", "SV%", "SHO"]` takes all four. |
| `graduation`, `elc` | Career-GP lines for MNR graduation; ELC salary and length. |
| `elcExpiry` | The menu when an ELC is up (years → AAV), plus the 1-year extension price. |
| `rfa` | RFA age limit and premiums (index = years − 1). |
| `initialAuctionRfa` | Contract-sheet formula for the first RFA deal of 2025 auction players. |
| `auctionBands` | Winning bid → contract length. Add a new set (keyed by the offseason year) when the league changes them. |
| `playoffs` | Teams, weeks, and whether division winners take seeds 1-2. |
| `teams`, `oldTeamNames` | Team codes and Fantrax names (codes must match Fantrax's short names). Each team can also have a `color` (any `#rrggbb`, dark enough for white letters) and `abbr` (1-3 letters on its badge); the site uses them everywhere a team appears. |
| `alerts` | Phone-topic prefix, the league email address, reminder timing. |
| `hometownDiscount` | Share off the winning bid for the player's own team, the trade deadline (`"2027-01-29T23:59:00-05:00"`) that decides who qualifies, and `freeAgency`: the first day a release counts as the player's free agency (empty = the day after the fantasy season's last day). A team qualifies if it had the player on its roster continuously from the deadline until he became a free agent. Update the deadline every season. |

Draft tracker: nothing to do. The nightly refresh reads Tankathon's 2027 big board and NHL Central Scouting (from
January) and keeps the history in `raw/2026-27/draft/tracker.json`. If Tankathon changes its page and the read fails,
the job prints "draft tracker fetch failed" and the site keeps the last good board. To refresh the hand-written
profiles (style, ceiling, notes), edit `tools/research/boards_src.py` and run `python tools/research/make_boards.py`.

Traded cap space: nothing to do. When cap is part of a trade, Fantrax changes the two teams' salary caps, and the
nightly refresh reads each team's cap from Fantrax (the site also re-reads it on every visit). The site then shows that
team's own cap everywhere, adds the cap to the trade in Trade History, and lists it in the roster log. It applies to the
current season only. If a team's cap is ever changed in Fantrax outside a trade, the build log says
"team caps don't net to zero" and the site still uses Fantrax's figure.

What counts against the cap this season: Active and Bench slots only. `irCapExempt` and `minorsCapExempt` in
`config/league.json` (both true) take salaries in IR and Minors slots off the current season's cap; set one to false if
the league ever changes that. Future seasons always count every contract.

ELC length: the site reads whether a signed ELC is 1 or 2 years from the contract sheet's Term column, so keep that
column filled in when ELCs are signed next summer. In the Offseason Planner each GM can try 1 or 2 years for his own
graduating players before deciding.

Cap hit penalties: `raw/2026-27/league/cap_penalties.csv` (one row per player, $M per season). The build starts it from
the contract sheet; edit it to match Fantrax's "Cap hit penalties". Drops seen in Fantrax are added automatically.

You can also replace any file in `raw/` (contract sheet, Fantrax CSV exports) with GitHub's **Add file → Upload files**; the
rebuild starts on its own.

What updates itself vs. what needs you:
- Automatic: rosters, contract types, salaries, lineups, standings, draft picks, adds/drops, **trades** (detected nightly
  when players or picks switch teams; a player going one way counts as a waiver claim unless the other side follows within
  two days), cap penalties from drops, NHL stats,
  injuries, projections, alerts.
- Needs an upload now and then: the **contract sheet**, because Fantrax doesn't store contract lengths. Upload it after
  the offseason (RFA/ELC decisions, auction) or whenever multi-year deals change. Uploading Fantrax's trade-history
  export is optional (it only adds exact trade dates).

## Fantrax API key (needed since December 16, 2026)

**Status: the key was saved on Dec 22, 2026, and rosters, standings and lineups came through that evening** (621 rostered
players, 14 teams, week 12 scored from the standings). The rest of this section is for a new or expired key: if every
page shows a yellow note with an old Fantrax date again, check the key first (steps 1-3).

On Dec 16, 2026 Fantrax started refusing requests without an API key ("This API requires an API key"). The nightly
build read that as an empty league for two days (every roster blank, 622 fake drops). That's fixed: a refusal, or a
feed without a whole league in it, now keeps the last good rosters (from Dec 15, 12:32 UTC) and the Data & Updates
page says the sync failed. **Without a working key the site can't see roster moves, trades or standings changes**
made after the last good sync; NHL stats, projections and everything else keep updating.

1. Signed in to the commissioner's Fantrax account, open **https://www.fantrax.com/developer** and fill in
   **Request an API Key** (checked 2026-12-18):
   - *What is the key for?* **My own league.** That's a single-league key: it covers every call the site makes (league
     info, rosters, standings, draft picks, matchup scores, player IDs and ADP) and keeps working when the league is
     renewed for a new season.
   - *What will you use the API for?* Something like: "The league's own website (rosters, standings, matchup scores
     and contracts for our Fantrax league), refreshed nightly."
   - A contact email. Fantrax reviews each request and emails the key once it's approved, so allow a few days.
2. On GitHub: repo **Settings → Secrets and variables → Actions → New repository secret**. Name: `FANTRAX_API_KEY`,
   value: the key. Don't paste it anywhere else; GitHub keeps it encrypted.
3. **Actions → Nightly data refresh → Run workflow**. The build log should say "Fantrax: synced 6xx rostered players".
   It also fetches Fantrax's matchup scores for each week finished while there was no key (one request per week, once),
   so the weekly results, records and history pick up those weeks too ("Fantrax: matchup scores for weeks ...").
   If that line says the answer "couldn't be read", the answer is saved in `raw/2026-27/fantrax/matchup_unread.json`
   for a fix; the weeks after it score normally.

Fantrax's page says every request carries the key as the `apiKey` parameter, which is what the build sends (plus an
`X-API-Key` header, harmless). If Fantrax ever renames it, add a repository **variable** (not secret)
`FANTRAX_KEY_PARAM` with the new name; no code change is needed. Every request must also name the program in its
User-Agent, which the build, the alerts and the source check do. The site itself never calls Fantrax (a key in a
public page would be anyone's). Once the key is saved, the live scoreboard job also reads the rosters and standings
on game days (every 15 minutes while games are on, every half hour before) and publishes them next to the scores (fx.json on the `live-data` branch); every visit picks them up,
and the dot next to search turns from "Nightly" to "Live" (from the first nightly build after the key is saved). Without the key it stays "Nightly".

**Fantrax's API terms** (same page): keys are for personal, non-commercial use or for tools that support leagues hosted
on Fantrax, and the API and its data may not be used to copy or recreate a league (settings, rosters, contracts, picks,
history) on another service that hosts fantasy leagues, or to build a product that competes with Fantrax. This site
supports a Fantrax league, which is what keys are for, and so does the auction room (it runs the league's auction and
the results go into Fantrax). The staging prototype of a league app of our own looks like what the second part rules
out, so it shouldn't be started from data that came through the key.

**When the league is renewed for 2027-28**, Fantrax gives the new season a new league id. The nightly asks Fantrax for
the league's seasons and Data & Updates shows the new id once it exists; set `fantraxLeagueId` in
`config/league.json` to it when the site should move to the new season.

**Add the key before the trade deadline (Jan 29, 2027).** The hometown discount depends on who had each player at
the deadline, and the site works that out from its Fantrax snapshots: each move is placed between the snapshot before it
and the one that showed it. On the deadline's night an extra refresh runs about 40 minutes before 11:59 PM ET (the deadline in `config/league.json`).
GitHub starts timed jobs hours late, so two things take care of it: `.github/workflows/deadline-eve.yml`, which starts in the
afternoon and waits for the moment, and the live scoreboard, which is up on every game night. So the window around the deadline is
about an hour. Trades in that window count as before the deadline (trades close at it). An add or drop in it, or any move
first seen after nights with no snapshot that take in the deadline, can't be placed: that player's hometown discount is
shown with a yellow **(unconfirmed)** note (Contracts & Cap, Offseason Planner), keeping the current
team as the likely holder. Check those players' dates in Fantrax's transaction log before the auction.

Without a key, the Live Scoreboard can't read each week's locked lineups after the last one in the last good
snapshot: it scores the week with each team's lineup from then and says "estimated lineups" at the top and on Home, and
those weeks don't count in the site's standings, records or history. Fantrax has the real scores.

The lineup alerts can't see lineups either. The lock reminder still goes out, but it says the site can't check the lineup
this time (rather than judge the Dec 15 lineup), there's no last-hour "still not set" follow-up, and the weekly digest's
lineup watch is off with a line saying why. Lineup checks on the site (Home, Team, Opponent Scouting) say
"as of Dec 15, the last time Fantrax answered".

Without a key, every page shows a yellow note with the date of the last Fantrax snapshot (rosters, lineups,
contracts and standings are from then; NHL stats and projections stay current). It goes away by itself after the first
build that reaches Fantrax.

## Turning on the weekly email (5 minutes, once)

The league inbox is **dynastypucknotifications@gmail.com** (already set in `config/league.json` → `alerts.emailAddress`,
so the sign-up button is live on the Alerts page). What's left happens in that Gmail account and on GitHub:

1. Sign in to dynastypucknotifications@gmail.com → **Google Account → Security → 2-Step Verification** → turn it on
   (a phone number or the Google Authenticator app works).
2. Go to **https://myaccount.google.com/apppasswords** (same account), create an app password named "Dynasty Puck", and copy
   the 16-character password it shows (spaces don't matter).
3. On GitHub: repo **Settings → Secrets and variables → Actions → New repository secret**. Name: `DP_EMAIL_APP_PASSWORD`,
   value: the app password. **Don't paste it anywhere else** (not in chat, not in a file); GitHub keeps it encrypted.
4. Test it: from your personal email, send a message to dynastypucknotifications@gmail.com with the subject
   `subscribe M.M`. Then GitHub → **Actions → Alerts → Run workflow** (leave the mode empty). Within a minute you should get a
   "You're on the Dynasty Puck HQ list" email. To see a digest right away, run it again with mode `weekly`.

How it works: GMs sign up by sending a pre-filled email from the Alerts page and leave by replying "unsubscribe". The list
lives only in that mailbox, so nobody's address is ever published. Sign-ups sent before step 3 wait in the inbox and are
picked up on the first run after the secret is added. If Gmail ever asks, IMAP access must be on (Gmail settings →
Forwarding and POP/IMAP).

## World Juniors page (December)

`tools/research/wjc.json` holds the tournament facts (dates, groups, status notes, sources). When the national teams name
their rosters (mid-December), add them under `"rosters"`: a country code and the player names as listed, e.g.
`"CAN": ["Gavin McKenna", "Michael Misa"]`. The page then marks those players as named. Country codes: CAN, USA, SWE, FIN,
CZE, SVK, DEU, CHE, LVA, NOR. Say how final each list is under `"rosterNotes"` (e.g. `"USA": "preliminary camp roster,
named November 30"`), shown under the country on the page, and list the countries whose list is the tournament roster
under `"final"` (e.g. `["CAN", "SWE"]`): the page marks everyone else's as a camp list. If a roster uses a nickname the site doesn't (Will vs William),
add it under `"aliases"`: `"Will Horcoff": "William Horcoff"` (roster name, then the site's name). A player who was on a
list and then withdrew, got hurt or was cut goes under `"out"` (and comes off the roster list):
`"Will Horcoff": {"c": "USA", "d": "2026-12-14", "why": "withdrew"}` (`why` is `withdrew`, `injured` or `cut`); the page keeps him
under that country, marked out. As of 2026-12-23 all ten countries are in: Canada, Sweden, Norway, Czechia, Slovakia,
Switzerland and Germany final, the rest camp lists. Replace each camp list with the final one when it's named (USA and
Finland by Dec 24, Latvia Dec 25). The nightly build copies the file into `data/research.js`.

During the tournament there is nothing to add by hand. The nightly reads the scores and the playoff pairings from NHL.com's
"schedule, results" story (`tools/research/wjc_results.py`, kept in `raw/<season>/wjc/results.json`) and the prospects'
day-by-day lines from their player pages (`tools/research/wjc_log.py`). Two things you can do if the story lets us down (the
run then carries a yellow warning): give a playoff game its two countries under `"playoffs"`, e.g. `"a": "CAN", "b": "FIN"`
(typed ones always win), or, if NHL.com put the story at another address, add the last part of it as `"resultsStory"`,
e.g. `"resultsStory": "world-junior-championship-2027-schedule-results-television-tv"`.

## Commissioner Checks page

It opens with **This week**: one list of what needs you or a manager before the next lock, worst first ("Rule" is against a league
rule, "Look" needs a look, "Info" is good to know). **Copy** makes a message for that manager, **Copy for the chat** one for everybody.
It covers the cap and the roster limit, trades after the deadline, lineups (none set, injured or idle starters, a goalie-minimum risk of 12% or
more), graduated prospects sent back to the minors, prospects within 4 NHL games of graduating, contracts dropped in the last 8 days with
the dead cap Fantrax should show, last week's goalie-minimum misses, and players in an IR slot who aren't on the injury list.

**Commissioner Checks** (in the About group) puts the rule watch in one place: teams over the cap or the 23-player Active +
Bench limit, goalie-minimum misses by week, IR slots holding players who aren't on the injury lists, MNR players past the
graduation line, trades dated after the deadline, and next lock's lineups with no lineup, injured starters or goalie risk.
They're flags to look at; Fantrax enforces most limits itself.

## Phone push and calendar

Nothing to set up. Each team has its own ntfy topic (`<ntfyPrefix>-<team code letters>`) and its own calendar feed
(`data/cal/<team>.ics`). GMs subscribe from the Alerts page. If spam ever shows up on a topic, change `alerts.ntfyPrefix` and
everyone re-subscribes.

## Past seasons

When the season changes, the tables, records and the season in review start over. The one that ended is kept: the nightly refresh files it
as `raw/seasons/2026-27.json` from the last regular week on, and closes the file a week after the final. The Record Book then has a
view "Past seasons": the champions, the best weeks of all time, every team over all seasons, and each season's whole review with
the names of then. There is nothing to do for it.

**A season from before this site** (2025-26) can be typed in. Make `raw/seasons/2025-26.json` on GitHub (Add file > Create new file):

```
{ "season": "2025-26",
  "champion": "Team name", "runnerUp": "Team name", "first": "First in the regular season",
  "table": [["Team name", 200, 120, 40], ["Next team", 190, 130, 40]],
  "note": "One line about it, if you like" }
```

Only `season` is needed; leave out what you don't know. `table` is wins, losses and ties in categories, first place first. Old team names
are fine if they are in `oldTeamNames` in the config. The next refresh shows it; a mistake in it is named in that run, and the
season is left out until it is right.

## New season checklist (each summer)

**Do this after the free-agent auction, not before.** The auction is set up from the season that just ended; once HQ has
moved on, it can't set up that summer's auction or bring in roster changes for it. The whole summer in order, with dates:
`docs/AUCTION_SUMMER.md`.

1. Fantrax usually creates a new league ID when a league is renewed. Copy it from the league URL
   (`fantrax.com/fantasy/league/<ID>/home`) into `fantraxLeagueId`. This one line can (and should) change as soon as Fantrax has the new league, even before the
   auction: HQ then reads rosters, trades, traded cap space and picks from the new league and keeps last season's calendar
   and standings until step 2.
   (Before step 2: check that `raw/seasons/` has a file for the season that ended. The nightly refresh puts it there by itself
   once the playoffs are over. The Record Book keeps that season from it, under "Past seasons"; see below.)
2. Set `season` (e.g. `"2027-28"`), `rawFolder` (e.g. `"raw/2027-28"`), `contractSheet`, the new `capByYear` values,
   `capNote` (its text is shown under Contracts & Cap),
   `hometownDiscount.tradeDeadline`, and `playoffs.weeks` if the playoff weeks move. (`nhlGames` can be added if the
   NHL's season is ever not 84 games.)
3. Create the new raw folder with:
   - the auction's record, if it ran in the auction room: Results, **Keep this auction**, into `raw/auctions/` (before the server is switched off).
   - the new contract sheet. If the auction ran in the auction room, Results has it ready: **Make the 2027-28 sheet**
     (commissioner only) checks it and downloads the whole file, `Contract Sheet 2027-28.xlsx`: everybody won or kept, deals that
     run on, the minors, and the rows dead cap comes from. Read the check first: it names teams over the cap or their spots,
     players HQ can't find, calls still open, and any team whose cap space doesn't come out as the auction left it. **Make it before step
     2**: afterwards HQ no longer has the old season's contracts, and the button says so. Trades and drops after the download
     aren't in the file: make it again, or change the rows by hand.
     *By hand instead:* a copy of last season's, with the oldest season column deleted and a new last one added (the
     2027-28 sheet starts at `2026-27` and ends at `2033-34`). Paste the auction's two copies (Results: **Copy the kept
     contracts** and **Copy for Google Sheets**) under the last row. A player's old row can stay: HQ uses the deal that pays
     this season. Don't delete the row of a player who was dropped with years left, his old team's dead cap comes from it.
     The two `Offseason Action` tabs are optional. If the new rows land under the wrong seasons, the build stops and says so.
     A missing season column is read as empty, so check the headings.
   - the Fantrax CSV exports (skaters and goalies: last season's official stats + the new projections). Either number them
     for their season (`...Skaters_Official2627.csv`, `...Skaters_Projected2728.csv`) or keep the old names.
   - the H2H schedule text (`h2h_schedule_fantrax.txt`).
   - a copy of last season's `league/` folder (trade history, league drafts, cap penalties; the penalties are read by
     season column, so old years drop out by themselves). Add the summer's rookie draft as `league/draft_2027_rookie.xlsx`, tabs
     `Rookies 2027` and `2027 Rookie Draft`, laid out like 2026's (the Draft Center's Draft day tab, Results, CSV has every
     pick if somebody kept the board). Until then the pick values use the newest draft on file (2026).
4. After the league draft, add the new year to `leagueDraft.pickYears` (Fantrax's pick list is used automatically).
5. Add the next draft board, `tools/research/board_2030.json` (same layout as `board_2029.json`), and replace
   `tools/research/wjc.json` with the new World Juniors.
6. Commit, then watch **Actions → Nightly data refresh** go green.

**What follows `season` by itself** (since 2026-12-22): the season labels and column names, caps and contract years, ages,
the contract sheet's columns and tabs, the Fantrax file names, the NHL schedule and rosters, last season's and the older
NHL stats, the NHL draft class, the draft boards and the draft tracker's year, pick values, the raw folder the nightly
saves, and the page text ("2026-27 projection", "2027 auction"). In code: `E.Y0`, `DP.sy(k)` and `DP.yr(k)` in
`assets/js/engine.js` (season k's label, year k; 0 = this season), `sy(k)` and `sid(k)` in `tools/build_data.py`,
`SEASON` in `tools/nhl_api.py`. Use them instead of typing a year.

**Still by hand** (text to re-read, not logic, unless it says so; line numbers as of 2026-12-22):
- `assets/js/pages-cap.js`: 67, 189 and 230 (the "2027 tab" formula, read from `initialAuctionRfa.sheet2027Tab` in the
  config), 219 (notes on the 2026 auction the price model is fitted on), 287 (which deals end in the UFA auction).
- `assets/js/pages-about.js`, Rules & Methods: 179 (auction bands and the offseasons they cover), 182 (RFA formulas),
  193-194 (data sources), 198, 201-202, 213 and 226 (seasons the checks were run on), 290 (known limits: caps after 2028-29,
  one auction). Line 202 also reads three takeaway levels by season id (`20232024` to `20252026`) and shows fixed text once
  the build stops loading 2023-24 (2028-29).
- `assets/js/pages-trade.js`: 602 ("Pick-heavy deals dominate the 2026 offseason").
- `tools/build_data.py`: 3058 (says when the playoff settings were confirmed).
- "since 2025-26" (pages-about 260, pages-mypage 264, pages-mywidgets 85, player 345) is the league's first season in the
  trade log: leave it as long as the old trade files are copied across.
- Comments that mention 2026-27 can stay.

Rehearse in a scratch copy with the new season's files and run every check before the new folder goes live. Some test
scripts still name 2026-27 dates (`check_draft.js`, `check_season.js`). Set the
auction up and run it **before** this checklist, not after: the auction room builds next season's auction from this
season's books, so once the site is on 2027-28 it would build 2028-29's. (It checks the date and refuses.)
