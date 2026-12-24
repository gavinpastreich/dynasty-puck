# Work log: Dynasty Puck HQ

What was built since September 26, 2026, step by step, how it was tested, and every commit by date. The short version, with what needs a decision, is [WORK_SUMMARY.md](WORK_SUMMARY.md).
**Last updated:** Dec 24, 2026, 23:08 UTC.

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

## Appendix: every commit

Format: date, then the commit title. Full details: `git log` on each branch.

### Sat Sep 26, 2026

Live site (`main`), 20:

- Launch Dynasty Puck HQ: one static app replacing the R/shinylive FA and Prospect apps
- Add 2027-2029 draft boards, injury report and depth charts; league drafts and trades
- Add trade value chart, contention windows, weekly preview, punt check, trade balancer, nightly refresh
- Checklist: mark push to main done
- Sync with Fantrax: nightly + live rosters, lineup check, real standings
- Contract rules v2: cap by season, auction bands, ELC/RFA rules, 2027 auction prices
- Commissioner settings file, cap hit penalties, division seeding, RFA2 rule
- Opt-in alerts: phone push (ntfy), calendar feeds, weekly email digest
- Live scoreboard and rest-of-season projections
- Auction War Room, Mock Draft, Awards & Team Wrapped, GM trade personas
- Contract rules round 4: auction-contract RFAs, hometown discount, dead cap confirmed
- League guide PDF for the group chat, linked from the site menu
- Trade deadline Jan 29, 2027 11:59 PM ET; email sign-up on (league Gmail)
- Alerts: emailtest mode sends this week's digest to the league inbox only
- Detect trades automatically from the nightly Fantrax log
- Players on IR don't count against the current season's cap
- Team-context trade model, contention status, and a bug sweep
- Trade Machine: 'fair by market value' uses the same 10% line as the Fair badge
- Trade Value Chart "Worth to you" column; gentler future win-now weights
- MNR graduation is now 84 career GP for skaters and 42 for goalies

### Tue Nov 10, 2026

Live site (`main`), 7:

- Fix the Live Scoreboard (empty all season) and make it update during games
- Live job that covers a whole game night, reliable alerts, Category Insights, steadier prospect model
- Prospect Radar: nightly re-score of every prospect, risers and fallers, news scraper
- In-season fixes: injured players in the lineup check, graduation dates, guide
- Graduation year no longer double counts games already played
- Live scoreboard: wait up to 14 hours for the evening's first puck drop
- Workflows: survive a push landing mid-build and a deployment still finishing

### Wed Nov 11, 2026

Live site (`main`), 3:

- Live Scoreboard: say when tonight's Cor is still waiting on NHL shift data
- Don't nudge the live scoreboard when it is already running
- Live Scoreboard: read the score through GitHub's API so it isn't 5 minutes stale

### Fri Nov 13, 2026

Live site (`main`), 4:

- Traded cap space: each team's own cap from Fantrax, cap as a trade asset
- Quality-of-life pass: Back closes a card, search finds pages and teams, phone bar and pinned names
- Offseason Planner: roster by season with ELC and re-sign what-ifs; minors salaries off this season's cap
- Moves log: the Oct 14 cap move was part of the Skinner trade (commissioner)

### Sat Nov 14, 2026

Live site (`main`), 2:

- Draft Center and Mock Draft: the 2027 class tracked nightly, risers and fallers, headlines, queue and odds
- Add Buy Low / Sell High and The Weekly

### Thu Nov 19, 2026

Live site (`main`), 2:

- Design pass and in-season tools: team colors, new dashboard and Team Hub, deadline, playoffs, scouting
- Fix NHL stats fetch: page through reports (the API now caps responses at 100 rows)

### Fri Nov 20, 2026

Live site (`main`), 23:

- Pickup Planner, Hot & Cold, Rivalries, Record Book, watchlist and "since your last visit"
- Market Movers, Line & PP Changes, Tale of the Tape, Start Here
- Every matchup day by day, team value through the season, value trends on player cards
- Transactions page, value since each trade, best single days, value trends on Compare
- Power Rankings, your matchup day by day on the Dashboard
- Player season logs in the league, closest calls
- "Plays like": similar players on every player page
- MVP race in the Record Book, each week's swing on the Team Hub
- Pickup Planner category focus, your Power Ranking in "since your last visit"
- League guide refreshed: four new pages and every screenshot re-shot
- Games left in every live matchup, the next 7 days on every player card
- Value trends in the Trade Machine, last 14 days on Free Agents
- This week's stakes: playoff and title odds if you win vs lose
- Weekly Preview: what each matchup is worth
- Line changes in "since your last visit"
- Playoff odds through the season
- Playoff-odds movers in The Weekly and the Power Rankings
- Standings: playoff odds over the last 30 days
- Team Hub: your playoff odds through the season; Playoff Picture in Start Here
- Lineup regrets: the bench swap that would have changed each matchup
- GM Report Cards, a player's moves in the league, category streaks, MNR in the NHL now
- Record each week's pre-lock matchup odds for a model scorecard; trade network and scorecard pages in progress
- Model Scorecard, who trades with whom, live swing categories

### Sat Nov 21, 2026

Live site (`main`), 42:

- My Page (build your own), Title Path, NHL Team Stacks, League Feed
- Trophy Case, trade grades, category carriers, faster first load
- Menu favorites, custom phone tabs, Season Grid, Player Rater, Weekly Calendar, goalie watch
- Scenario Builder: pick winners, see everyone's odds
- Dynasty floors and ceilings, Elo & Luck, Breakout Watch, Rankings Hub, Category Outlook
- Ice Time, Aging Curves, development curves, ahead-of-the-curve list
- League guide: 26 pages with this week's features
- Draft Race, team dynasty range, category maps, age drift, tidier menu
- Accessibility pass: contrast, links and labels on every page
- Punt Planner module, docs and guide note (wired into the pages in the next commit)
- Punt Planner: re-value every player without the categories you give up
- Flow test: skip the precomputed-sim check when data/sim.js is from another Eastern day
- Punt Planner links to the Trade Finder; a page stuck on Loading after an error says so
- My Page widgets for this week's pages (module; wired in the next commit) and the widget registration note
- Seven My Page widgets for this week's pages; fix widgets that never registered
- Flow test: every widget key in the source must be registered in the browser
- Home-screen PNG icons and a 1200x630 link preview card (referenced in the next commit)
- Link previews for the group chat and PNG home-screen icons
- Dashboard: how many of your projected starters have a game today
- Daily alerts: line and power-play moves for your own players
- Free Agents: free agents on the rise (the Breakout Watch signal for every age)
- Weekly Preview: waiver-watch line with the free agents on the rise
- Punt Planner: swap ideas for the build (punted-category producers for kept-category ones)
- Ice Time: points per 60 minutes and underused scorers
- Season Simulator: open on tonight's run (instant, same odds as the other pages)
- Market Check: our categories vs Fantrax ADP (nightly getAdp -> p.adp)
- My Page: underused scorers and market check widgets
- Player pages: linemates and power-play unit from the depth chart
- Guide: Market Check, punt swaps and underused scorers page (27 pages)
- Accessibility: readable small text on tinted callouts, keyboard access to the player stats table
- Aging curves: ten NHL seasons and goalie curves; contrast fixes
- Fantrax ADP: ignore an error payload instead of failing the build
- Guide: Aging Curves caption (ten seasons, goalies)
- Player pages: historical comps (similar seasons at the same age and what happened next)
- Breakout Watch: history column (how many of each player's comps broke out the next season)
- Historical comps for goalies (save % against the league, wins a game, workload)
- Comps: 'Comps fell' for your veterans on Aging Curves, History says widget
- Guide: historical comps and goalie aging page (28 pages)
- Player pages: section chips to jump between cards
- Aging Curves: option to count players who leave the NHL (survivor-bias correction)
- History: fill a missing season into raw/nhl-history at the season rollover (nightly commits it)
- Docs: README feature overview, What's New, tour and methods for today's additions

### Wed Dec 2, 2026

Live site (`main`), 1:

- Nightly: fix the two failing sanity checks

### Fri Dec 11, 2026

Live site (`main`), 19:

- Preview site at /staging/ for reviewing changes; nightly: count tonight's game once
- Test: the scorecard check counts rows behind "Show more"
- Accessibility: readable LIVE badge, named logo link on phones
- Faster first load all day: precompute the season sim for the next two days too
- Deploy: the preview at /staging/ loads the app as one minified file
- Nightly source check: tonight's numbers against Fantrax and the NHL
- Offline copy: a versioned file replaces its older copies
- interact_check: DP_PHONE=1 runs it at phone width
- Lighter first load: old career lines load only when a page shows them
- Source check card on Data & Updates; commissioner guide catches up
- Accessibility sweep: keyboard access to scrolling tables, MNR tag contrast
- Data refresh right after each game night; one retry for refused web requests
- Prospect news: try refused feeds again one at a time
- Revert the prospect-news feed retry: the refusals depend on the runner
- Fix the Offseason Planner's season columns stacking on top of each other
- browser_check flags table cells that stopped being table cells
- Live scoreboard keeps watch between game nights (live.waitHours 14 -> 20)
- browser_check flags internal links that lead nowhere
- Player pages: the percentile numbers are back in view on desktop

Staging only, 24:

- Preview: nine-hub menu, tab rows, and shorter pages
- Preview: views for Category Insights and Leaderboards, phone-friendly lists
- Preview: view switch styled as section pills; accessibility fixes
- Preview: long page intros clamp to three lines on phones
- Preview: shorter phone pages, round 3; source check on Data & Updates
- Preview: shorter phone pages, round 4 (player pages, Scorecard, Record Book)
- Preview: "More about this page" button at least 26px tall (tap target)
- Preview: shorter phone dashboard
- Preview: phone news wires start at 20 headlines; text columns keep rows short
- Preview: shorter rows on the Offseason Planner, Pickup Planner and injury report
- Preview: news wires start at 50 headlines on desktop too
- Preview: Live Scoreboard folds the other matchups on desktop too
- Preview: team pipelines show each team's top three on a phone
- Preview: what's-new entry mentions the news-wire caps, short table rows and the folded scoreboard
- Preview: a player's week-by-week log shows the last five weeks on a phone
- Preview: folded scoreboard matchups sit two to a row on wide screens
- Preview: Models and Players tab rows get shorter
- Preview: no empty Central Scouting column on the Draft Center
- Preview: long scouting notes show three lines with a "more" button
- Preview: what's-new entry mentions the three-line scouting notes
- Preview: the contention badge's column is "Title window"
- Preview: summer decisions' pricing rules fold under "How each option is priced"
- Preview: a note cut off after the window narrows gets its "more" button
- Preview: text-column minimum widths stop at 1300 px

### Sat Dec 12, 2026

Live site (`main`), 77:

- Rest-of-season blend: weights fitted on this season's games; fill a .000 projected SV%
- Weekly matchup odds: calibrated spreads and categories that move together
- Goal projections lean on shots: rest-of-season goals blend 0.3 x goals + 0.7 x shots x normal SH%
- Nightly shot-quality file from MoneyPuck.com's public season summaries (data/mp.js)
- Weekly projections account for the opponent: per-game factors from NHL team game logs
- Checks for the opponent factors: plausible ranges, season-average multipliers exactly 1, weekly and rest-of-week averaging, skater and goalie use, no-data fallback
- Availability from recent weeks and tonight's lineup; NHL roster moves nightly
- Takeaway projections on today's scale (the NHL's 2024-25 tracking change)
- Cor projections pulled toward the average; source check compares next week's rosters
- Shots and blocks scaled to how the preseason projections have done this season
- Goalie SV% and GAA moved to this season's level before the blend
- Fix the nightly build on Python 3.11 (no nested quotes inside an f-string)
- Rest-of-season rates pulled toward each category's average; model breaks in Market Movers
- Contention test checks what must hold; notes on the variance re-check
- Player pages say how the rest-of-season projection is pulled toward the average
- Game logs on player pages, from the NHL's per-game reports, nightly
- Streaks and goalie quality starts from the game logs
- Splits on player pages: home/road, back-to-back, last 10, by month
- NHL Standings page: standings, team stats and each club's fantasy schedule
- Player game logs show his NHL club's record and team numbers; streak lists use the phone show-all
- Hot & Cold tests whether streaks carry on, against projections and season rates
- flows_check: measure phone sideways scroll against clientWidth
- Goalie starts: a team's two main goalies split back-to-backs
- Goalie back-to-back split: tried and left out again; engine restored
- Season totals: NHL per-game totals through yesterday, like the 14-day form
- Dynasty values: this season's missed games carry into future seasons only in part
- Future seasons: normal season from preseason games, not tonight's availability
- Rest-of-season games: injury listings, then the long-run share
- MNR graduation tracker: the build's games left, injury absence first
- Injuries week by week: the chance he is back by each game
- Injuries page: drop the preseason wording
- Injuries in the weekly model: what managers know before the list does
- Injury badges and player pages: this week's games by the list and locked in
- IDEAS.md: mark what has been built since
- Trade Finder: punt lens
- Dynasty model: long absences are filled at replacement level
- Research: power-play role vs the scoring rates (tried, left out)
- Dynasty model: this season's missed games are filled too
- IDEAS.md: the title-odds search is Title Path
- Dynasty model: an injured goalie's missed games are an injury, not a smaller role
- Dynasty model: the age curve scales part of the production, not only the WAR
- Dynasty floor and ceiling: calibrated to real outcomes
- Prospect model: draft-slot odds and peak prior measured on 12 real drafts
- Prospect model: scoring evidence backtested on 12 real drafts
- Goalie prospects: career odds measured on 261 real draft picks
- Prospects: career odds by age, and past prospects like him
- Build: real career games for players who've only played this season
- Goalie prospects: age in the career odds, and past goalies like him
- Goalie prospects: when the ones who make it really play
- Veteran goalies: a steeper decline, measured on twenty NHL seasons
- Data: NHL EDGE tracking numbers, nightly (data/edge.js)
- Research: arena scorer bias and home ice, measured and left out
- Normal shooting %: 300 shots of league weight (was 120), fitted on four seasons
- Weekly odds: goalie wins scale with the opponent (W factor)
- Research: back-to-back effects measured (left out of the projection)
- Matchup odds: set lineups place F/D players right; goalie minimum in the final live score
- World Juniors rosters, the league guide rebuilt, past-prospect comps fix
- Live week odds: keep whole-week samples; season sim ties go to more wins
- Corsi projection: weight older seasons far less (backtested); takeaways unchanged
- BUILD_NOTES: the new Corsi prior in the rest-of-season blend (checked, settings kept)
- Research: recent form and recent ice time don't beat the season blend (left out)
- IDEAS: iihf.com blocks automated reads (live World Juniors stats stay out)
- Team picker A-Z, "1 row"/"1 player", sturdier planner test
- Traded players use their new NHL team's schedule; Daily Faceoff starting goalies in the live odds
- Signed numbers that round to zero show 0.0, not -0.0
- Draft pick curve without cliffs; "Clear search and filters" in empty tables
- Market Movers rebuilt after the merge with tonight's refresh
- Game-log check: count today's teams when an afternoon build ran before puck drop
- Live odds: goalie totals drawn per start, goals against with the shots
- Market Movers rebuilt with the new engine after tonight's refresh
- Mid-week odds replay: calibration slopes with matchup resampling (whole matchup 0.98, no tempering)
- Auction prices backtested on the 2026 auction: the straight-line price model stays
- Numbers that round to zero show 0.0 and $0.00M, not -0.0 or -$0.00M
- Goalie minimum: lose GAA and SV% only, as Fantrax scores it
- Weekly matchup scores are Fantrax's official ones
- Data: the official weekly scores in league.js; Market Movers re-scored with the new engine
- U.store.set says whether the browser saved it (true/false)

Staging only, 66:

- Preview: a fantasy app prototype ("Potential fantasy app replacement")
- Preview app: player cards, notifications, league activity, phone tab bar
- Preview app: auction targets and a report card
- Preview app: trade deadline, league-vote review, goalie minimum
- Preview app: next season's roster after the offseason
- Preview app: accessibility fixes in the auction and draft rooms
- Preview: Shot Quality page (expected goals, chances, goalie GSAx from MoneyPuck.com)
- Preview app: play out the rest of the season to a champion
- Preview app: trade picks on draft day
- Preview: Opponents tab in Schedule Tools and soft/tough matchup marks on player pages; sidebar prototype badge fits
- Preview app: rules test (check_app.js) and fixes it found: rolling waiver priority carries over, stale trades fail instead of executing, pickups take the dropped starter's slot; back-to-back goalie note in the Goalie planner
- Preview app: News page (injuries, line/PP moves, headlines, form, value swings, MNR watch, lineup check), compact app header on phones
- Preview: soft/tough opponent marks next to weekly games in lineups (team page, Matchup, Scouting, Pickup Planner, app team and players)
- Preview: availability tags in lineups; NHL roster moves and part-time starter warnings on the app's News page
- Preview: app matchup lists every locked starter with games left this week
- Preview: app player card shows every league category and the player's role
- Preview: "Tonight in the NHL" on the app's league home
- Preview: last five games on the app's player card
- Preview: lineup slot pills move and swap players (works at phone width)
- Preview: app player card shows his streak or quality starts
- Preview: app free-agent list puts the watch and add buttons in the player cell (phone-friendly)
- Preview: fix the matchup category table on phones (class clash with the card strip); tonight sub-line on its own line
- Preview: offseason decisions stack as cards on phones; bracket shows team abbreviations on phones
- Preview: roster health check stacks on phones; browser check lets .stackm tables stack on purpose
- Preview: phone fixes for the app roster, cap table and Fantrax comparison
- Preview: app News carries point streaks, goal droughts and goalie runs from the game logs
- Preview: app standings fit a phone (team abbreviations, no division column under 640px)
- Preview: the open auction room no longer scrolls sideways on phones
- Preview: Contracts view on the app's team page
- Preview: auction results and draft picks as CSV files
- Preview: app standings and offseason tables fit a phone
- App prototype: a rulebook page read from the league file
- App prototype: a seeded random-click test
- monkey_app.js: PHONE=1 runs it on a phone-sized screen
- App prototype: injured starters with this week's games
- App prototype: an IR slot without a listing is a warning, not an error
- App: news headlines don't repeat the player's name; activity shows 60 moves, then more
- Injured players show this week's expected games (~0.6) next to the games count, in the app lineup and the Dashboard
- App: Rules lab, this season's real results under other rules
- Monkey test: include the Rules lab
- App prototype: schedule maker and commissioner tools
- App prototype: accessibility fixes from an axe sweep of all 19 app pages
- App prototype: category stat views on the Players page
- App prototype: league night, to run the real auction and draft from one screen
- Staging: NHL EDGE tracking on player pages and the Shot Quality page
- App prototype: seven rule fixes from a rules audit
- Staging: goalie wins in the Opponents tab, soft/tough tags and the player card
- Staging: player card works without the schedule page's helpers loaded
- App prototype: second rules audit fixes (lineups, waivers, trades, scoring)
- App prototype: say when a dropped player clears waivers
- App: fixes from the third rules audit (playout, schedule, rules lab, commissioner tools)
- App: fixes from the phone usability test
- BUILD_NOTES: the app's phone usability fixes
- Fantasy app: fixes from the second usability test
- App: third usability test fixes (offseason rosters, auction and draft follow-through, board polls and replies, deadline date)
- App: shared league (league server, live sync, login safety)
- App: fourth usability test fixes (new manager, keyboard, phone)
- App: cap space and three-team trades
- App: league clock, offer messages, trading block notes
- App: "What would it take?" in the trade builder
- App: counter-offers start from the offer; Clear all in the trade builder
- App: browser alerts on a device; AI teams make offers now and then
- Staging: home-screen shortcuts into the fantasy app
- App: fix the fifth usability test's findings (trades)
- Tests: the rulebook wording check starts from the default settings
- App: goalie minimum and official weekly scores, as on the main site

### Sun Dec 13, 2026

Live site (`main`), 42:

- Dialogs keep the keyboard inside; the team picker labels the cap hit; goalie-minimum wording
- Starting goalies 2026-12-12: add 8 earlier sightings from a local collector
- Build: count through the NHL game day, not the UTC date (fixes the failed nightly); plural team possessives
- Cor counted from NHL play-by-play instead of estimated
- Cor wording: weeks, Category Insights, Hot & Cold, game logs say Cor is counted; ROS Cor blend re-checked
- Build notes: weekly Cor variance re-checked with counted Cor (no change)
- Live file: every player's line so far tonight (live.gl, game-log format) for the app's own live scoring
- Hometown discount: compare trade dates with the deadline's Eastern date
- Commissioner checks: trades after the deadline compared with its Eastern date (a trade the day after wasn't flagged)
- Prospect news: drop the 14 former SB Nation blogs whose new feeds refuse automated reads
- NHL roster moves: log the first day's moves (six were lost on Dec 12) and backfill them
- World Juniors: Czechia's 25-player roster and Finland's camp group; a player is listed under the country he's named for
- World Juniors: the tournament's games, with the league's players on each side
- World Juniors: rebuild data/research.js with the Czech and Finnish rosters and the game schedule
- Free Agents fit for every free agent; War Room budgets count dead cap; Radar trend matches Market Movers
- Sunday opens next week; clearer trade and player labels; skip link and team-picker focus
- Game logs include the night the refresh was started for; label which lineups expected cats use
- HQ usability: calendar IR/goalie games, unknown-page notice, live goalie-min note, awards trade window
- HQ usability: phone section bar, trade impact columns, luck labels, MNR graduation step, injury news age
- Team Hub: mark action-list players who go to the UFA auction without a decision
- Player card: games in the fantasy week being planned next to the next 7 days
- Research: the dynasty values don't overreact to a hot or cold week
- Alerts job starts a missed morning data refresh
- Notes: first check of Daily Faceoff's starting-goalie listings
- Fix "Clear search and filters" in empty tables (PS is not defined)
- Tests: monkey test of the HQ pages (check_monkey.js --hq)
- HQ usability: goalies in the Pickup Planner, graduated MNR ELCs, War Room own players, contract-sheet signed years, Scout start/sit baseline, final projections, matchup expected cats, day-by-day 404s
- HQ phones: wide tables fade at the edge with more columns; bigger take-out buttons on the matchup page
- HQ phones: taller tap area for the player links in the matchup lineups
- HQ data audit: goals a game without shootout goals, goalie save % from saves, ice time to the second, honest labels
- Weekly save % from the NHL's saves, as Fantrax scores it
- Cap audit fixes: 2027-28 outlook counts dead cap, re-sign prices from the league formulas
- Phone: thumb-sized small buttons, option toggles and checkbox labels on touch screens
- Matchup: team names, not Fantrax codes, in the result tiles, legend and notes
- NHL Teams: SAT% is the 5-on-5 shot-attempt share (confirmed), labelled so
- Cor from play-by-play: a skater dressed without a shift isn't a game played
- Goalie save %: each goalie's week line carries his saves, one helper everywhere
- Build notes: saves vs 1 - GA/SA measured for the projections (6 saves on 28,598 shots; no change)
- HQ: lineup-day phone fixes (third HQ usability test)
- HQ: matchup bar percentages; Pickup Planner counts every spot to free
- HQ: contract legend on the team roster; team names in prose
- Tests: the monkey test names what sticks out on a wide page

Staging only, 49:

- App: sixth usability test (an ordinary in-season week), findings fixed
- App: readable pressed slot pill, selected-row notes and the claims link (accessibility sweep)
- App server: the server runs the league clock, checks every move, hides max bids
- App server: private claims and offers, offline moves kept, sign-out cuts the live stream
- App bell: say who backed out of a trade, no bell for your own withdrawals, vetoes once (from the log)
- App server: phone alerts through ntfy with the app closed (offers, outbid, on the clock, waiver results)
- App server: download the league, start over from a saved copy, daily backups copied off the machine
- App: its own weekly scoring (lineups locked at each lock, scored from the NHL game logs)
- App: mid-week roster moves in the app's scoring; fix the refused 'Change drop' on a waiver claim
- App: eighth usability test fixes (offline warning, paused room badge, nomination turn passes, MNR adds to minors, trade lineup fill, draft queue taken marks, in-app alerts)
- App: trades can carry drops; the rest of the eighth usability test's fixes
- check_appscore: Cor is counted on both sides now (label)
- App: 'Fantrax vs our own app' and the scoring notes catch up (league server built; Cor counted, 68 of 70)
- App: live scoring between nightly builds (tonight's lines from the live file)
- App: ninth usability test fixes, part 1 (withdraw and back out, per-team offseason lock, the app's own dialogs, private lost-player notes, earlier max wins ties)
- App: ninth usability test fixes, part 2 (turn alerts, clearer trade notes, make-room list, signed-out page, setup key hashed)
- App: season handover (freeze next season's opening rosters, download them, start the new season from them)
- App: playoffs scored by the app itself (bracket on Standings, playoff matchup pages, champion in the history)
- App: a new season plays the schedule the commissioner saved for it
- League server: its clock plays the season's saved schedule too (loads fx-roll.js)
- App: a saved schedule longer than the season's regular weeks stops at the playoffs
- App server: the nightly build can read the league from the league server
- App: fixes from the tenth usability test (trades, waivers, auction, bell)
- App: the hometown-discount note gives the deadline's Eastern date (a UTC browser showed Jan 30)
- App: readable join codes, keyboard-reachable trade Accept, safer danger dialogs, team names in the review list
- App: rest of the tenth usability test (draft queue before the room opens, phone auction, keyboard, pop-ups)
- App: start-over keeps the commissioner in, decisions stay with their team, server checks decision prices and lock-in
- App: the rest of the eleventh usability test (shared league wording, nomination clock, commissioner turns, notices)
- League server sign-in: passkeys, email links, device list, new-device alerts
- App: private messages between managers (shared league)
- App plan page: live scoring during games is built; messages listed
- App: message the other team from a trade offer; auction test race fixed
- App: commissioner announcements; message board reply box stays closed
- App server: fix the ten problems the security review found
- App: fix the twelfth usability test's findings (sign-in, messages, announcements)
- App server: restore drill, and going back to a backup that works
- App server: fix the rule-guard audit's 28 findings
- App: soak test of the rule check, and the three bugs it found
- App: monkey test of every page, and a silent form failure it found
- App server: choose what each alert reaches, and alerts by email
- App server: fix the alert review's six findings; soak test with alerts on
- App plan page: email alerts and the alerts review
- App server: a container image that runs on any host and keeps its data current
- App server: notifications on the device itself (Web Push, no ntfy app)
- App: watch-list alerts (a watched player dropped or on a trading block), the team's watch list on the server, save % from saves
- App: NHL roster-move alerts, and the 13th usability test's fixes (staging)
- App: card add/claim/drop open their dialog, stars stay in step, claim-aware alerts (14th usability test)
- App: shorter add/claim dialog on a phone
- App: status messages wrap (a long server address stretched the page)

### Fri Dec 18, 2026

Live site (`main`), 51:

- Fix the blank rosters: keep the last good Fantrax data, new NHL stats queries
- Hometown discount: held continuously from the trade deadline until free agency
- Say on every page when the Fantrax data is older than the rest of the build
- Nightly fixes: Daily Faceoff's team list moved; leave the Dec 16 lost-roster night out of the histories
- check_weekly: compare a locked lineup's goalie wins with locked-lineup starts
- Hometown discount: place each roster move by its snapshot window
- Live scoreboard: estimate a week whose Fantrax lineups can't be read
- Alerts and lineup checks: say when Fantrax lineups are old
- Fantrax key: recover the weeks missed without it, watch for the renewed league
- World Juniors: each prospect's tournament line, read nightly while it's on
- World Juniors: all ten rosters, and players who withdrew or got hurt
- Home: a World Juniors line in your to-do list, two weeks out to the final
- Fantrax key: never print it in a log
- Live Fantrax rosters come from the live job (fx.json); the site never calls Fantrax
- A new page starts at the top even when a banner goes in above it
- Ask for the live Fantrax file only once a build has read Fantrax with the key
- Fourth HQ usability test, first fixes: free-agent totals, team labels, unsigned players, opponent lineup dates
- Fourth HQ usability test, remaining fixes: holiday week, old Fantrax data, World Juniors, team labels, phone taps
- Fifth HQ usability test: deadline day, the season's end, the commissioner's list; team names instead of Fantrax codes
- League guide PDF: fresh screenshots, hometown discount wording, Minors and the cap
- Prospects: count Sweden's renamed junior leagues (U20 Nationell, U18 Region)
- HQ pages stay responsive on a phone: no more multi-second freezes
- HQ buttons that run simulations stay responsive on a phone; War Room keeps its table on Back
- HQ faster on a phone: formatters kept, Dashboard scores before odds
- HQ Team Hub stays responsive on a phone: work in slices, layout read once
- HQ Weekly Preview and Draft Center stay responsive on a phone
- Trade Analyzer: league-lens fit reuses each asset's value (same fit, faster)
- HQ matchup day-by-day flows work a few days per turn (same numbers)
- Line & PP Changes: log every chart change, and never lose a night
- Season simulations in ~40 ms slices (Draft Race win cost, same numbers)
- NHL roster moves: dates say "seen", as the refresh that first saw them
- With a team chosen: Values, Free Agents, Pickups, Records in short turns
- Player page: trade market card a few teams per turn (same text)
- Trade Value Chart: floor and ceiling filled in after the first draw
- Availability: re-read finished weeks for 3 days, teams from the game logs, keep a 0
- Deploy: publish main as it is when the job runs, not the commit that queued it
- Team Hub: trophy case and GM report card a turn each, filled into this render's boxes
- Deploy: queue every run in the pages group instead of replacing the waiting one
- Nightly refresh: wait in the pages queue instead of being replaced by a deploy
- Fifth data audit fixes: same-named players, injury labels, goalie last played
- Sixth usability pass: a rebuilding team's sell, trade and draft pages
- Work summary for the owner: what was built, tested and still needs a decision (docs/WORK_SUMMARY.md + PDF)
- Sixth data audit fixes: ages by calendar years, comps' league and duplicates, goalie SV% through 2025-26, Market Movers team table and real window spans
- Seventh usability pass: a bubble team at the deadline (cap room once IR players return, live score in the playoff odds, one week's odds, phone columns)
- Work summary: the seventh usability test and the sixth data audit
- Seventh data audit fixes: weekly odds window, same-night trades, Tape ranks, tied ranks, labels
- Work summary: the seventh data audit
- Eighth usability pass: clinch math with division seeds, why title odds trail, likeliest opponents, playoff-week games, Title Path cap fit
- Work summary: the eighth usability test
- Ninth usability pass: next-season ages, hometown discount before the deadline, cap-aware sell advice, rules text
- Eighth data audit: scorecard as called, luck from pre-lock calls, used picks valued as their draftees, rater vs the preseason projection

Staging only, 35:

- Auction room: the league's own live auction, to replace CouchManagers (staging)
- Auction room: container image, docs, practice room keeps every bot move
- Auction sign-in page: look for a server on the site's own address only when a server serves the site
- Auction room: bid rules before the start, the cap going in, results and contract-sheet export
- Auction server hosting: Caddy HTTPS compose stack, Fly.io and Render configs, VPS setup script
- setup-vps.sh: don't stop when the domain doesn't resolve yet
- Auction room: full HTTPS dress rehearsal, setup-script test, CI for the room, cleanup
- Rehearsal: read the pause callout, not the Fantrax-snapshot banner
- Auction room: an outage pause shows how long the server was down in each viewer's own time
- Container test: make the disk root's from inside a container, so the check holds when CI isn't root
- Rehearsal: refused-bid checks use a lot the bidding team didn't nominate (order differs on CI)
- Rules browser test: sell the $12M player to a team without his hometown discount (the first player depends on the night's data)
- Rehearsal: on a failure, screenshot each open page and print what it shows and the server's log
- Auction rehearsal: print the setup call's toasts and network results when the passwords don't show
- Auction rehearsal: name the requests a stuck page is still waiting for
- Auction room: moves, setup and sign-in survive a network change
- Auction room: fixes from a fresh-eyes test of a whole auction
- Auction room: reopening a sale takes back only the nomination its close gave
- Auction room: amounts typed in dollars or thousands, and slips refused
- Auction room docs: amounts in dollars, tokens on a reopened entered sale
- Auction server: a change counts only once it's on disk
- Auction room: fixes from a manager-side test (phone, slow auction)
- Auction room: alerts with the room closed (notifications and email)
- Auction room: ★ My list, and the alerts security review's fixes
- Auction room: what the ★ list would cost; rehearsal waits for each live stream
- Auction room: say when waiting max bids add up to more than the team has
- Auction alerts: tell a team when it gets a nomination back
- Auction room: the activity list scrolls, so a keyboard can reach it (axe sweep of every room view)
- App scoring check: a goalie-minimum category both teams lose when both are short
- Preview: hide the old-Fantrax banner in the fantasy app; app check skips players on waivers
- Auction room: one live stream per room, and a heartbeat so a silent stream is replaced
- Auction room: a full-size soak, and a room that keeps up on a slow phone
- CLAUDE.md: list the auction soak with the auction checks
- Auction CI: run the soak with the phone slowed four times, as locally
- Auction room: setup and rules pages stay responsive on a slow phone

### Sat Dec 19, 2026

Live site (`main`), 8:

- Work summary: eighth data audit; stakes check allows the sim's sampling error
- Ninth data audit: settled spots from the games left, real goalie shots against, scenario picks re-draw only their game, other playoff formats, forecast wording
- Tenth usability pass: roster room for the lineup fix, drops ordered by dead cap, Rules basics and contents, picks and dead cap on the Team Hub
- Work summary: tenth usability test
- Tenth data audit: weekly decision pages
- Work summary: tenth data audit and accessibility re-check
- Eleventh data audit: trade pages
- Work summary: review list and where work stopped (Dec 19)

### Tue Dec 22, 2026

Live site (`main`), 35:

- Nightly sanity checks: fix the five causes behind the Dec 20-22 failures
- Accessible pop-ups, what's-new entry for the lineup fixes, flow checks in parts
- Fantrax is connected again: news entry, commissioner guide, work summary
- Paused: where to pick up next time (docs/NEXT_TIME.md)
- World Juniors: Slovakia's final 25, everything else rechecked December 22
- Auction room: a one-page sheet of the settings to decide
- Moves made in a gap between Fantrax readings show the gap ("Dec 15–22"), not the day they were seen
- The Weekly: each trade and pickup in one week's recap, and a gap's moves in the week that holds most of it
- One matchup, one win chance: the Matchup page draws in schedule order, and Tale of the Tape and My Page use the Preview's odds
- Live score: estimated lineups no longer replace the real ones while they bring no new games
- Since your last visit lists a move once; Power Rankings' "proj" reads "strength ahead"; live changes after a gap aren't "today"
- Engine: seasons, draft years and the season length come from the data build's season, not literals
- Pages: this season, next summer and the draft years in labels and links follow the data build's season
- Data build, NHL client, draft tracker, nightly commit step: the season comes from config/league.json
- The Weekly uses team names, not codes (trade winner, league highs, chat text); Rules explain two-date moves
- Cap trade note reads the gap from the moves log, leaving engine.js as it was (no re-score of the value history)
- Schedule and rules text: season length, week count and playoff dates read from the schedule
- New season checklist: what follows the season setting by itself, and the exact list still by hand
- What's new: one matchup, one win chance; the gap's moves dated December 15-22
- Fantrax errors that quote the API key are logged without it
- A Fantrax answer missing a team is never used: rosters, locked lineups and the nightly sync need all 14
- Live scoreboard: a run that can't read Fantrax keeps the week's lineups an earlier run read
- Status dot: a days-old last Fantrax read shows its date, not Live
- Season labels: the site starts with an older engine file too; pick values use the newest draft on file; week 1's early pickups
- New season checklist: name capNote
- The page opens with an engine file from the offline copy that has no season helpers
- Season Grid and Scenario Builder show the Weekly Preview's win chances
- CLAUDE.md: the season helpers and shared odds; the pause note is done with
- Live score: a file with estimated lineups never replaces the week's locked ones, even with more games
- Fantrax HTTP 429: no request until Retry-After has passed (5 minutes to an hour); the NHL part goes on
- Live scoreboard: Fantrax answers for another period aren't used; a failed standings call keeps the last standings with their own time
- Live feed check: estimated lineups never replace real ones; where to pick up next time
- Work summary: the evening of Dec 22
- Overnight plan until Christmas: loose ends, auction tests, look and feel, new features, what could go live by New Year's
- Overnight plan: runs restart by themselves after a usage limit

Staging only, 34:

- Auction room: contract calls, nomination queue, live clock controls, market page
- Auction room: TV board, view-only link, player card; flow checks in parts
- Auction room: refuse a setup from the wrong season; accessibility fixes
- Staging: put the prospective fantasy app away for now (the league stays with Fantrax)
- Auction room: fix the Dec 22 usability test's 14 findings
- Auction tests: a roster feed the live job hasn't published yet isn't a page error
- Paused: keep the untested Fantrax entry checklist as a patch, and the work summary's source
- Auction results: an "Enter on Fantrax" checklist that checks itself
- Auction room: a refused team edit changes nothing, and spots under a team's players need "anyway"
- Auction room: a sale reopened during a pause no longer closes the moment it resumes
- Auction room: with bids closed overnight, standing max bids answer in the morning
- Auction room: no extra nomination from a corrected sale taken down; no ending before the start
- Auction room: a refused undo leaves the state exactly as it was
- Auction room: malformed moves are answered, not thrown, and can't put up a player who isn't one
- Auction room: a player sold before the start can't also be kept, and keeps his name through HQ's refresh
- Auction room: restoring a backup from the Commissioner page works again, and says when it goes back to
- Enter on Fantrax: fixes from an independent review; the setup form fits a phone
- Auction room: a quick guide for the managers, with an auction-day page for the commissioner
- Auction quick guide: a little more room on page 1
- Auction room: decisions pasted from a sheet are read whole, or asked about
- Auction room: turns come back as soon as a team can nominate, and a full board stops the turn's clock
- Auction server: odd but valid JSON is answered, not a server error; a refused move is kept short
- Auction server: a backup from before the opening waits for the commissioner when restored later
- Auction room: a reopened sale can't cost a team more than it has; a commissioner's nomination mints none
- Auction room: after the bid unit changes, the next bid shown is one the room takes
- Auction rules: turns go on by themselves when a team has room again, and keep their place
- Auction room: whose turn it is on every page, who's next, and how far off your turn is
- Contract calls: a paste from Google Sheets is read the way it really arrives
- Auction room: the end of the auction says so
- Auction room: a restore's alert in words, and the guide for turns, backups and pasted calls
- Auction rules: a turn that waited for a full board gets its clock when the board has room, however that happened
- Auction room: the nominate form shows the time left on your turn
- Auction checks: spots under a team's players need "anyway"; the HTTPS rehearsal loads a page again when Docker's network changes
- Half-done auction work saved as patches (docs/wip/next); work summary text for the evening of Dec 22

### Wed Dec 23, 2026

Live site (`main`), 127:

- Fantrax: the pause after an HTTP 429 holds for player ids and ADP too
- Nightly: Fantrax rosters for another week than the one asked for aren't used
- Build notes: what the live job and the nightly do when Fantrax answers wrong, late or not at all
- Nightly: a data gate before the commit keeps the last good files when a source sends nonsense
- Overnight plan: the owner's order of work, the auction test night, a staging clean-up section, and the first night's log
- One matchup has one win chance on every page
- Show the same dynasty value on the movers and transactions pages as everywhere else
- One place in the standings per team, on every page
- Show what a lineup fix is worth to two decimals, as the Team Hub does
- Show cap space to the same cent everywhere
- Name teams, not Fantrax codes, in the Buy Low owner list and the Trade Finder
- Game log: Cor as a whole number
- Open a link with a broken % in it instead of staying blank
- Ignore a team in a link that isn't in the league
- Fix a news link to "Player not found"
- Close the search list when the page changes
- Phone search: keep the list on screen when the keyboard is put away
- Fit the header on phones held sideways and small tablets
- Fit the Matchup page's lineups on small laptops and tablets
- Work summary: the morning report for December 23; overnight plan: progress and what is ready for New Year's
- Nightly: each night's World Juniors lines are kept, and what changed since the night before
- flows_check.js: don't read today's live feed into the test's own data
- Buy Low / Sell High: the shooting % the projection assumes from here
- Players and Compare: season totals match the player pages
- Hot & Cold goalies: projected save % at this season's scoring level
- Playoff odds after a win or a loss: one answer on every page
- Season Sim: the projected final record is the Standings' one
- Season value (WAR): say what it covers
- What's new and build notes: season totals and odds after a result
- Work summary and plan: the last failed auction check, and what it was
- Merge the fixes the page checks led to
- Merge the number fixes: Buy Low, Players, Hot & Cold goalies, Season Sim, playoff odds after a result
- Saved season simulation rebuilt (odds after this week's result come from their own runs)
- Playoff odds after a win or a loss: the new method waits on staging
- Merge the World Juniors nightly log: every night of the tournament is kept from December 26
- Morning report and overnight plan: where things stand
- No more "−0%", and the deadline alert names the day instead of "tomorrow"
- Injury list: drop the reason when it's about an earlier absence, and keep the day a player was first listed
- IR card and My Page: the injury date is the day of the news, not of the listing
- The Weekly: league highs name every team that had them, and none under the goalie minimum
- Cap space reads the same everywhere: $8.75M, not $8.8M, on the planner, the auction plan and the season card
- Pickups, drops and logged trades carry the Eastern day they were seen, not UTC's
- Commissioner Checks: a trade made on the deadline's evening isn't "after the deadline"
- Players, per-game rates: leave out players projected for fewer than 5 games
- Overnight, a skater's Corsi covers the same games as the rest of his line
- A check of every number the build publishes against its source, with separate code
- A player a team drops and picks up again as a free agent doesn't get his old deal back
- An ELC the contract sheet ends in free agency no longer shows ELC re-sign options
- The Weekly's league highs: "A, B and C" when three teams share one
- The nightly compares every published number with its source, as a note in its log
- Open a link to a week the season doesn't have on the usual week
- Name teams, not Fantrax codes, in Compare, Trade History, the cap calculators and My Page
- Tables: the CSV says what the page says, and teams are searched and sorted by name
- Tables: one press on CSV gives one file
- Trade machine on a phone: the "sends cap space" button wraps
- Trade History: a card that had been empty since November is gone
- Opening a page right after closing a player card works in Safari
- A page opened as a card closes stays open in Safari, in either order of events
- Work summary and overnight plan, December 23
- Player page: "Games" finds the game log after Splits
- Trade links: a player who has since been dropped no longer breaks the page
- Work summary and overnight plan, December 23, 2 AM Central
- Fantrax: in the season's last week keep the lineups of the week being played; don't take another week's scores for a missing one
- Staging is published in parts: the auction room's code loads with its first page
- Staging's nightly data in two files, and the morning report
- Pickup Planner: count every roster spot a pickup needs, and the cap after it
- Morning report and overnight plan brought up to date
- World Juniors: Switzerland's final 25, everything else rechecked December 23
- Alerts and the weekly email: team names instead of codes, dates as words, each player once
- Work summary: the morning report of December 23
- Work summary: morning report for December 23, 8:30 AM Central
- Work summary: wording
- World Juniors: scores and playoff pairings read from NHL.com each night during the tournament
- Trades: right when their halves arrive on different nights, and dead cap is paid once, by the team that drops the player
- World Juniors: Germany's final roster (Mateu Späth Mariscal cut)
- Morning message: only what the last one couldn't know (injuries and line changes were told twice)
- Live job: fx.json also says who owns each future pick
- Staging's build: the Dashboard's part comes first, and a link to another page fetches its code early
- Docs: today's site and the new one side by side, the report and the plan brought up to date
- Staging's build: a part of the site fetched twice runs once; the plan brought up to date
- Work summary: the morning report fits on one page
- Live odds count a goalie's game in progress; an overpaid RFA deal costs at least its dead cap; a dual F/D player fills an empty forward's place
- A finished week shows Fantrax's official score until the next lock; line changes keep players the depth chart spells another way
- World Juniors: the USA's final roster (JP Hurlbert and Blake Fiddler cut)
- Alerts that didn't go out count as failed, and nothing between two mornings is lost
- The refresh before the trade deadline starts on time even when GitHub's timer doesn't
- Only trouble that lasts emails anybody
- The checks of the app's own numbers fit the whole season
- A part of the NHL's or Fantrax's data that doesn't come no longer changes anybody's numbers
- One Daily Faceoff page that doesn't come no longer heals that team's injured players
- The commissioner's guide says which emails come now, and what to do about each
- In the summer an empty source is told once, and the nightly's build step is tried with stand-ins
- check_wjclog reads the nightly's new build step
- A player page without a birth date counts as one that didn't come
- The nightly skips a check its branch doesn't have
- Career NHL games run through the same night as the season line
- Category ranks: a team without a goalie comes last in GAA, not first
- Lineup check: the lineup as set is one of the choices
- Closest calls: leave out matchups Fantrax scored differently
- The Monday between two weeks: pages that look ahead go to the next week
- Contracts & Cap: dropping an FA contract leaves no dead cap
- Trades: cap space a team only has while a player is on IR no longer counts as room
- After the trade deadline the trade pages stop counting this season
- Playoff and title odds never read 100% or 0% before the regular season is over
- Trade History: a three-team trade counts what each team got and gave, and picks name the team as it is called today
- Signing Simulator: MNR and ELC deals signed now count from next season
- Small wrong statements: contracts called negative, a "playing" dot for an idle starter, an old pickup link
- A week that is over shows its result until the standings have it
- An old trade link says when the deal has gone through or a player has moved on
- A saved setting of the wrong kind, an odd address and accents in Excel
- NHL Team Stacks on the Monday before a lock: the games of this week and the next, not of week 14 twice
- Trade Finder after the deadline: its text no longer says that contenders value this season
- Playoff and title odds: the last places that still read 100% or 0%
- The pages also open when a slow connection brings an older util.js, engine.js or pages-sims.js from the offline copy
- Playoff Picture's odds chart: >99% and <1% at the ends of the lines while nothing is settled, as in the tables
- Morning alerts: line changes of players Daily Faceoff spells differently (Kindel, Perreault, Stützle, Vladar) reach their owners
- Morning message: news that came in after a first send that missed one team is told the next day
- Alerts: with ntfy down the run ends as failed instead of being cancelled by its time limit
- Nightly: data that was built but never reached the site is noted, instead of "the site's data is current"
- Work summary: morning report with the afternoon's fixes; overnight plan's progress
- A team renamed in the settings no longer stops the nightly: its old name in the schedule and the trades is worked out
- Build: a team renamed in Fantrax is noted for Commissioner Checks
- Commissioner Checks: a team renamed in the settings first isn't told to change back
- World Juniors: Finland's roster, announced December 23
- Work summary: the evening of December 23
- Staging's style sheet works on phones from 2021 too (the live site isn't bundled and stays as it is)
- Alerts: only GitHub sends them; by hand it's a dry run unless --send, and an unknown word stops it

Staging only, 996:

- Auction room: move a team straight to a place in the nomination order, reverse it or shuffle it; a full team counts 0 nominations
- Auction room: "Bring in HQ's changes" shows every budget and open spot it moves, before and after; Resign/Drop tick boxes read
- Playoff Race page: who to cheer for, the line, what can be settled this week, this week's stakes
- Trade Finder: "Search every team" lists the best fair deals across the league, with caps and playoff odds after each
- What needs me today: the first card on the home page and your own Team Hub
- Auction room: private moves are invisible to everyone else; calls are checked against players already bought; turn fixes
- Screenshot tool: every page at phone and desktop size, dark and light
- One look for the shared pieces: type, spacing, buttons, tabs, tables, forms, line icons
- Auction room: bids that add time come with a limit on the clock; without one the commissioner is warned
- Check that the pages agree with each other (tools/test/agree_check.js)
- One matchup has one win chance on every page
- Auction server: private max bids no longer show in public counts
- Auction server: password limits count an IPv6 network as one address
- Show the same dynasty value on the movers and transactions pages as everywhere else
- Auction rules: the overnight pause is right to the minute on both daylight-saving nights
- Auction server: a team's moves are at most 20 KB, and its devices share a limit
- Auction room: the commissioner's pauses and clock changes say so in the history
- One place in the standings per team, on every page
- Auction server: a broken-off page load can't leave files open, or stop the server
- Charts drawn at the phone's own width, values stay up after a tap, light palette passes the color-blind check
- Live scoreboard, World Juniors, calendar: your matchup first, notes folded, narrower cells on phones
- Page fixes: long explanations fold on phones, player and team rows on one pattern, update list folded
- Auction server: signing a device out stops a move it had half sent
- Auction exports: a name that starts like a formula goes out as text
- Player quick view: tapping a name opens a small panel instead of the full card
- Auction room: undoing a bid can't leave the team back in the lead without the $1M kept for each open spot
- Show what a lineup fix is worth to two decimals, as the Team Hub does
- Show cap space to the same cent everywhere
- Name teams, not Fantrax codes, in the Buy Low owner list and the Trade Finder
- Game log: Cor as a whole number
- Auction room: nominations that go to the winner can no longer run dry and stop the auction
- Auction server: --new-commish-password for a lost commissioner password
- Auction room: by turns, a whole round with nobody put up pauses the auction instead of going round for ever
- Auction room: a link to somebody else's server can't run code or take over a sign-in
- Auction room: a test night with real people, free to run, and the sign-in form no longer vanishes when rosters refresh
- Auction history: an HQ update says which teams' cap space or spots it changed
- Data build: a new season's contract sheet with the auction's rows pasted under last year's is read right
- Auction results: the copy for the sheet starts at the new sheet's first season; a player won goes back to the auction
- New check: auction results -> contract sheet -> HQ on the next season (check_auction_roundtrip.js)
- Style guide page under About: every shared piece once, dark and light side by side
- Jump anywhere: one search over pages, teams, actions and players
- Auction sign-in: a team sees how many devices are signed in as it
- Open a link with a broken % in it instead of staying blank
- Auction server: a stop at any moment of a write loses nothing and counts nothing twice
- Auction server: comes back from damaged or missing files, a copied folder or only its backups
- Auction server: a clock that jumps or a machine that stands still pauses the auction; a check for every bad day
- Auction room: 36 whole mock auctions with simulated managers, each change watched by a referee (check_auction_mocks.js)
- Auction room: random auctions against the rules engine (check_auction_random.js), and the three bugs they found
- No jump while a page fills in: places held on Free Agents and the scoreboard, footer stays at the bottom
- Close the search list when the page changes
- Ignore a team in a link that isn't in the league
- Contract calls: "HQ's projection for the N left" asks before it puts a team over, like the other call buttons
- Quick checks run on the build's own data; a starter with no projection is on the needs list
- Auction server: nothing from a test auction reaches the real one
- Phone fixes: buy low rows, radar rows, record book two across, view switches stay on one line
- Auction test night: only the tunnel can reach the server
- Auction setup: the setup key in the link doesn't stay in the address bar
- Auction round-trip check: remove its temporary files when it passes
- Summer: HQ can read Fantrax's renewed league before it moves to the new season
- Docs: the commissioner's summer 2027 calendar, and the order that works (auction first, then HQ's new season)
- Random auction check: knows about the nomination each team gets when the board has run dry
- Auction room: an empty board's wait starts over when somebody was up or after a pause; random and mock auctions run on every push
- Auction room: checks every 3 seconds where live updates can't get through
- Auction alerts: phones and emails hear when the server comes back paused, or the auction is put back from a backup
- Auction room: a three-day slow auction on the real server, on a clock the test moves (check_auction_days.js)
- Auction mocks: a corrected sale put back up for bids can sell at its corrected price
- Search: words for the Playoff Race and Style guide pages
- Auction pages on a phone: team numbers in a grid, filters on one line, forms inside their cards, 40 px controls
- Staging review: what to keep, join or drop, and notes for building it
- Check every link and button (tools/test/links_check.js); fix a news link to "Player not found"
- agree_check.js: say when a page was rebuilt and a reader no longer sees its numbers
- Auction room: changing "tokens per team" while the auction runs gives every team the difference right away
- Keep the auction picture script in the repository
- Auction docs: how long each kind of auction takes, from 380 mock auctions, and the two new tests
- Flow checks: read the new look's icons and badges, not the old emoji
- Phone search: keep the list on screen when the keyboard is put away
- Fit the header on phones held sideways and small tablets
- Work summary source: the morning report for December 23
- Buy Low / Sell High: the shooting % the projection assumes from here
- Playoff Race, dashboard, Team Hub, matchup, player page, trade finder: line icons, odds on screen on a phone, steadier tables
- Injury line says OUT once; update list: needs me today, one look, the auction test night
- Fit the Matchup page's lineups on small laptops and tablets
- Five pages put away; old links, favorites and buttons open their new place
- Players, Leaderboards and Compare: season totals match the player pages
- Auction server: answers "anything new?" and "did my move count?" for rooms that live streams don't reach
- Auction room: right on bad networks, and quick where live streams don't get through
- Hot & Cold goalies: projected save % at this season's scoring level
- Season Sim, Scenario Builder and Title Path move to the pages that ask the question
- Auction passwords can be shown again, and nobody closes them unsaved by accident
- Work summary source: the one failed-run email that can still come
- Auction rules form: plain words, boxes that don't apply are put away
- Opponent Scouting joins the Weekly Matchup
- Rankings Hub and Elo & Luck join the Power Rankings
- Auction: an announcement reaches everyone, and the prompts start with sensible minutes
- Commissioner page: Start, Pause and the players up come first, the rules are folded
- Auction test pages: page names in the problem reports, a clean Commissioner title
- Auction setup: the form comes first and fits a screen, and a commissioner with a team is signed in as both
- flows_check.js: don't read today's live feed into the test's own data
- Category Outlook joins Category Insights
- Auction: an announcement by a commissioner who also has a team shows too; empty tables and touching cards tidied
- Playoff odds after a win or a loss: one answer on every page
- Season Sim: the projected final record is the Standings' one
- Draft Race joins Draft Picks
- Season value (WAR): say what it covers
- What's new and build notes: season totals and odds after a result
- Tale of the Tape joins Rivalries
- check_proj.js: also reads the category leaders off the Dashboard
- Auction checks: what a commissioner can get wrong on a test night, and the new page order
- Trophy Case and the season review join the Record Book
- Rehearsal: wait for the server's own count of live streams; Playoff Race: no table of "nothing" for a settled team
- Work summary source: what the last failed-run email was
- Ice Time joins the line changes, Shot Quality's numbers go to Buy Low
- Messages use a phone's full width, and the header shows your team right after signing in
- Auction sign-in: your team and its password first; a signed-in phone goes straight to the room
- Auction room on a phone: players on the first screen, two buttons a card, one bar at the bottom
- Auction pages: the site's icons for emoji, team names for codes, a queue without players already sold
- Teams & cap: your own cap first, then every team
- Fantasy playoffs: the real bracket, opponents and results on every page
- After the trade deadline: trade tools stop counting this season
- Trade deadline reminder: name the date instead of "tomorrow"
- No more "−0%": a change that rounds to zero shows plain 0
- Auction rules line: "up per team"
- Playoff bracket: the round being played shows the live chance, as Live does
- Transactions join the League Feed, the Weekly Preview joins The Weekly
- Staging review: tick the awards row
- Auction guides: the steps as they are on screen now, how to fix things during a test, and how to end the evening
- Check the matchup, category and playoff odds against 12 finished weeks
- Auction setup: open the form by itself on a server with no auction yet
- Auction room: a plain link opens the players, "your turn" leads to Nominate on a phone, "player" for "lot"
- Auction checks: the phone's one-part-at-a-time room, bid box, signed-out card and first screen
- Test kit: the site on another day, or with a broken data file
- Auction quick guide: rebuilt with the Commissioner page's new words
- The cards that repeat another page are gone
- Big auction runs: wait for the money line, not a part a phone keeps closed
- Pages for one part of the year leave the menu when there is nothing to do on them
- Pull six rates toward players with the same ice time, not the league average
- Refresh the injury return curves; check goalies' starts and save % again
- File MoneyPuck's shot-quality totals once a week
- A data file that is missing or cut off: every page says so
- Auction sign-in: no server address in a manager's way; a paused player shows the time he has left; network check gives a missed timing one more try
- World Juniors: what our prospects did yesterday, on the page and in "What needs me today"
- Name teams, not Fantrax codes, in Compare, Trade History, the cap calculators and My Page
- Random use of every page as a check (tools/test/monkey_check.js); the three page checks written down
- The offseason has one page
- Say how rough an auction estimate is, in words, where one is shown
- Write up the December 23 model checks
- Auction: fewer nominations mid-auction count right, no test backup into the real auction, and a warning when settings don't go together
- Auction security check: looks for the max bid itself in the download, not its digits inside a time
- Auction room on a phone: the older phone rules for the money line and filters are gone; checks read the new words
- Data gate: hold back the weekly MoneyPuck file with the shot-quality data
- Auction alerts: a copy with the backups, so a lost machine's alerts come back too; guides and pause notes up to date
- Bad data days: an empty roster, no standings, no scores, half a live file
- Live, Playoff Picture, Radar, Draft, World Juniors, records, movers, picks and Weekly: names, order and rows that fit
- Three-day auction test: passes over the alerts copy in the backups folder
- Player page: "his team's lineup", not "tonight's", on days without a game; notes on the new day and data checks
- Hot & Cold draws again when you come back to it
- World Juniors card, quick view and Jump: the shared look
- Code nobody used is gone
- Eight menu sections, and the methods named after today's pages
- Auction room: one note at a time, two news in one message, a max over your room is a warning, "Won" over the players you won
- After the season: free agents and previews say so; before one, a graduated prospect needs his ELC now
- Overnight plan: progress and ideas; morning report brought up to date
- Open a link to a week the season doesn't have on the usual week
- Auction on a phone: Market and Results tables fit, the position line starts under the name
- Tables: the CSV says what the page says, and teams are searched and sorted by name
- Test-night check: position line under the name, Market and Results whole on a phone
- One command for every check: node tools/test/all.js
- Team Hub: the goalie minimum names its week, since the lineup below can be another week's
- Season Grid, Contention Windows, Buy Low, Scorecard, report cards, Alerts, Rules: read well on a phone
- Auction quick guide: new pictures and button names; the "Before you start" list uses the site's icons
- Checks in Safari's and Firefox's engines, and the whole site's checks on GitHub (without emails)
- Auction quick guide: new pictures from the redone phone room
- Auction room notes: how many checks each file has now
- My Page settings: line icons and 40 px rows; a lock icon in the trade finder
- Page checks wait for pages that say "Writing", "Searching", "Scoring", "Rebuilding" or "Sizing up" too
- all.js: the moved pages' check runs with the pages
- Auction room: My plan, a private game plan for each manager
- Scouting notes: a note one line too long is shown whole
- flows_check.js: the keyboard test for sideways tables reads a page that still has one
- Test night: someone who signs in late can put a player up, even if the computer had spent the team's nomination
- My plan: clearer sums, a keyboard keeps its place, the ★ list checked
- Safari: no error when the room starts over; checks never email; the Market table fits every phone
- The live-data check serves the site itself
- Injury list: drop the reason when it's about an earlier absence, and keep the day a player was first listed
- IR card and My Page: the injury date is the day of the news, not of the listing
- Commissioner Checks: the file tools say where an upload is taken back
- Tables: one press on CSV gives one file
- My plan in the auction guide, the quick guide and the news; its check runs with the auction's
- Table and random-use checks: also the pages that are a part of another page now
- The Weekly: league highs name every team that had them, and none under the goalie minimum
- Checks in Safari's and Firefox's engines: the site from a small web server, exact sideways-scroll reports
- The pages that took others in: one clear first card on a phone, the rest behind headings
- Cap space reads the same everywhere: $8.75M, not $8.8M, on the planner, the auction plan, the season card and trade ideas
- Pickups, drops and logged trades carry the Eastern day they were seen, not UTC's
- Commissioner Checks: a trade made on the deadline's evening isn't "after the deadline"
- The auction room asks its own questions instead of the browser's pop-ups
- My plan: its questions are the site's own too
- Tests for the auction room's own questions: focus, clocks behind it, Escape, double tap, leaving the page
- Players, per-game rates: leave out players projected for fewer than 5 games
- Trade machine on a phone: the "sends cap space" button wraps
- agree_check.js and links_check.js after the page merges
- Notes on the checks: failures mark the commit, questions are ui.ask, Safari and Firefox over a small web server
- Overnight, a skater's Corsi covers the same games as the rest of his line
- A check of every number the build publishes against its source, with separate code
- My plan and the site's questions: the same spacing as every page, and both in the Style guide
- A player a team drops and picks up again as a free agent doesn't get his old deal back
- An ELC the contract sheet ends in free agency no longer shows ELC re-sign options
- Staging review: what a manager could miss, and how a merged page really comes back
- The Weekly's league highs: "A, B and C" when three teams share one
- Offseason auction plan and Category Insights on a phone: your part first, rows as tall as what they show
- Offseason Planner and auction room as one path: calls, the space each leaves, targets, My plan
- Docs: how the Offseason Planner and the auction room share calls, targets and figures
- Tables: a cell still being worked out is empty in the CSV; two more checks in the one-command runner
- Test night guide: the Codespace's setup was rehearsed in its own image
- Contention Windows fits a computer screen, Live Scoreboard lines name the teams, and two checks wait for what they test
- Plan: section 9, making the site your own and everyday comfort
- Morning report and progress log, December 23, 05:15 UTC
- Auction room: sounds, a last-ten-seconds signal and a screen that stays on
- Checks: the real cause of a sideways scroll, dropdowns in Safari and Firefox, and the page checks shared between two machines
- My summer: the methods text, a news entry, the after-the-auction line checked; My plan's test runs at night too
- Docs: the summer check has 35 checks
- Playoff Picture: "Run it again" has a space before its status, so the page check waits for the run
- Small leftovers: age on a June 30 birthday, odd page addresses, team names on the simulator, one goal
- Build: --no-fantrax also holds for the lineups the scoreboard's code asks for
- Matchup: no gap inside a single odds line
- Team Hub: playoff odds that haven't moved don't say 0 pts
- My plan's check passes at any hour
- The keyboard keeps its place in tables, and lists open before they pick
- Less motion: pages jump to a card instead of gliding for someone who asked for it
- Headings in order, and names for the last fields and buttons without one
- Start Here: where did it go, the old page names and their new places
- Checks that pass at any hour of the night; phone dropdowns kept inside the page
- Summer check: wait for the page after the calls are made (it failed once on a busy machine)
- Auction room: orange Bid only on players you're after, outbid count, last seconds at the foot of the screen, full roster and paused said once
- Pages open faster on a phone: the window's width is kept, long work starts after the first draw
- Auction: Market shows players first on a phone, contract calls and team tables fit it, one name for the most you can bid, My plan's two totals explained
- Auction: rules say what only you see and use one word for the most you can bid; Results and Bid history without buttons inside sentences
- Auction commissioner page on a phone: a player's buttons in one row, one quiet Take down
- Auction room: messages say player, not lot
- Auction test night: a group message with steps, and the commissioner's page without a link to itself
- A page opened right after closing a panel stays open; the planner tested on a real auction server
- Auction guides walked against the room: button names, My plan, the last ten seconds, sounds; the managers' PDF rebuilt with new pictures
- Auction room on a phone: bigger tap areas for names, bids and the money line; Alerts says once what this server can't send
- Trade Finder: the deal search no longer freezes the page, and odds only for deals you look at
- Weekly Matchup and Season Grid: the page shows first, the simulated odds follow in slices
- Phones draw the pages in half the time: the window's width is asked for once
- Undo after a removal, and league times through one helper
- Settings page: every choice in one place, and a setup you can take along
- My plan's browser check passes at night too, and the last "lot" in the guide says player
- Say why each player's dynasty value moved: week, month, season
- Large text, touch and contrast: what the new look left out
- Two new checks: can everyone use every page, and has a page become slow
- Tables: choose and move columns, save views, a heading row that stays, one Filters button on a phone
- Tables on a phone: the column a page is about stands next to the name
- Back: a page is as you left it, on every page
- Your own tags and notes on players, and the trade tools follow them
- Check runner: a check that was killed no longer counts as passed
- Auction plan: the cards under your plan stay put while it is worked out
- The two new checks say so in Safari's and Firefox's engine, where they don't run
- Overnight plan: what's done by 06:00 UTC, what's next
- Copy for the group chat: a matchup, a lineup, a trade or a player as text
- Previous and next: weeks, teams, and the players of the list you came from
- Draft Center: a Draft day view to follow the league's prospect draft pick by pick
- Auction: a short sales list with a search, and the number that matters first
- Draft day: results for the group chat and a board for a TV
- A check stopped after ten minutes counts as failed; interact_check finishes in five
- Quick view check: the third fastest tap of nine counts, so a busy machine doesn't fail it
- Large text: Settings and the auction tab stay inside a phone; Safari's other order of events
- Morning report brought up to date
- Draft day: this summer's draft even after the site moves to the new season; docs and news
- Design for a draft board shared between devices (nothing built)
- Overnight plan: what's done by 06:45 UTC, what's next
- Settings fits a phone at 200% text; Data & Updates no longer jumps while it loads
- Draft day: build note on tags and notes
- Draft day: pick numbers readable on the highlighted rows in dark mode
- Back: a page still working is judged by its own work; leaving a page stops its scrolling
- Tables your way: notes, a line in What is new, and both checks in the page group
- Auction board: one or two players up fill the screen; practice room and turns tidied
- Checks: name what really sticks out, wait for the history line, and say "not run here" when GitHub's machine holds the port
- Safari: the week list no longer sticks out at large text, and the phone search list stays on screen
- Every table column has a name, and the last small things from the axe rules
- Auction: the board shows the sign-in page as a QR code until the auction opens; the Commissioner page has the link and the code
- Say once which categories you're giving up, and pickups and trade ideas go by the rest
- Two more pages ask for the window's width without a layout
- Check the categories you're giving up on every page that uses them
- Accessibility check: draft day too
- Commissioner Checks opens with one list for the week, with a message for each manager
- Back: only the files a page asked for itself keep it from being put back whole
- Heading that stays: never the one of a table in a closed card; filter chips wrap at large text
- Share pictures: big lines, number tiles, bars and a place-by-week line
- The season so far: the league's year as a story in cards, each one a picture
- review_check: the season in review against the raw files, on three days of the season
- Season so far: the upset comes from odds recorded before the lock, tidier team card
- Every page prints on white: no menus or buttons, a dated line on top; old trade links open
- A page opened as a panel closes can't be undone any more; live odds' old mode runs again
- Season so far: week links sit in a sentence, so they are easy to tap
- Season so far: says how the closest matchup is chosen
- Prospects open in the quick view; the week picker no longer widens the page in Safari; team names in the live odds
- Your categories: each button says how often you win it in the weeks left, and what giving it up is worth
- mycats_check: the win shares are checked for the test's own team
- No chance says 100% or 0% while it can still go the other way; Firefox and Safari read the right test steps
- 34 leftover variables out of the code; plan: the rehearsal of the switch and the next round of comfort
- Staging: what the short names mean, a count on My team, five test steps
- Staging: "Worth to you" follows your categories, reasons in My Page's movers
- Staging: a plain line for the table headings that had none
- Checks: a browser download that hangs is stopped and tried again
- The projection change on staging dates itself the first night it is live
- Morning report and progress log, December 23, 2 AM Central
- A saved older page and newer code (or the reverse) find each other again by themselves
- Settings made on the preview come along to the live site, once
- The offline copy keeps one version of the code, and answers for a bundle that is gone from the site
- The live site loads one minified file; /staging/ opens the live site while there is nothing to preview
- Search: old page names, common words and half-remembered names find their page
- Team Hub on a phone: a view button goes to what it shows and stays in view
- Small stumbles: Radar by age, two players side by side on a phone, playoff percentages, CSV
- What's different: one short note for a manager who knew the old menu
- Habits table: the Radar by age was a stop, not an annoyance
- New on the site: where the pages went comes first for whoever last came before the menu changed
- switch_check: a release on devices that already know the site
- League guide rewritten for the new menu: 7 pages that read on a phone in place of 32
- Auction room: How it went, the auction in cards to share as pictures or text
- Auction results to next season's contract sheet in one click, with a check first; checks and docs for both
- The guide's page names are checked while the page is open
- go_live.sh: check, prepare, switch and back, each worked out here and never pushed
- docs/GO_LIVE.md: how the new site goes live, step by step, and how to go back
- Plan: section 11, the weekly and daily things made shorter
- The home-screen icon: the number of things that need you, and My team, Matchup, Live and Trade on a long press
- Search: "elo" finds its page before Elofsson, "trade block" the Trade Finder, "sell" and a player you don't have finds the player
- Auction server: a stop of a few seconds gives the clocks back, crossed-out moves stay crossed out
- Auction commissioner: refused bids to look up, and a "Bid for a team" that keeps up with the price
- Auction sign-in: what went wrong is said under the password box, messages stay above a phone's keyboard
- Auction room: a silent connection stops saying Live after about 9 seconds, not 13
- My plan: one orange Bid button; Board: old announcements go, no minus spots; small links 40 px to tap
- Auction room on a phone: big-button view, cards that stay put on live clocks, a fairer tap guard
- The auction evening: what people stumbled on and what became of it
- No team chosen: one card with the fourteen to tap on every page about a team; Compare adds players in a tap and keeps a shared list
- The season's last fantasy week keeps its lineups on file, and another week's matchup scores are never filed as this one's
- live_fx_check: wait for a closed panel before the next visit
- Only a device that tried the preview gets the mark that its settings were brought along
- moved_check: a scenario somebody shared in the chat still opens with its picks
- Rivalries and Power Rankings in the playoffs: final standings, the playoff meeting, and where to look next
- flows_check: who last came in November sees where the pages went, then the two newest
- Side menu: page names on one line on a computer; a short title no longer shares its line with the description
- Auction room: a held Bid button stays readable while it's faded
- Try a lineup: put players in and out of next week's lineup and see what it does
- After the switch a returning manager gets one box, not two; tested with a real device's state
- A star keeps the view: a tab, a team or a filtered table, under a name
- How it went fits at the largest text, Compare takes Enter in Safari, Try a lineup checked at every stage of the season
- Your Dashboard: move its cards, hide the ones you never read
- Auction: a crash with short clocks gives back the time to within 2 s; the sound button no longer sits on a phone's bid buttons
- Recap check says what sticks out
- Stars: pressed again they bring their view back; Settings fits 320 px
- A smaller first visit: the auction room's code and the long texts load with their own pages
- The auction ends itself: a few lines in the chat, and a record the site keeps
- Plan: section 12, the log, and an assembly that survives a missing bundler
- Assembling the site in a full clone no longer cuts its history off
- Projection check: its stand-in browser knows the next frame
- The nightly data in two files: what the first page needs, and the rest right after it
- Stars on a player's page, a button two pixels too wide, and tests that fit Safari and Firefox
- Try a lineup takes free agents, and a tried lineup can be sent as a link
- Phone pass: wide tables start at now, the graduation tracker starts with who is next
- Auction room, signed out: each page says what will be on it and from when
- Auction server: news keeps coming after a test is started over, and a lost password doesn't hand the team to the computer
- Auction room: says when a player you were after is sold, a turn runs out or the test starts over; a pause no longer reads "closing"
- Auction room: a way back from other pages, team names on a phone's Results, and plainer words where newcomers guessed
- The auction's quick guide is on the site, says which parts a test skips, and the test night guide follows the evening strangers played
- check_proj runs again: its stand-in browser has requestAnimationFrame
- A data file several cards ask for at once is fetched once
- A damaged data file no longer flashes "Something went wrong"
- World Juniors page: your prospects and the next games first; a page whose code never comes says so
- League rules: a card per subject, found from the search box, with the prices the site itself uses
- The Pickup Planner counts the players its lineup calls up; Try in my lineup from more places
- The Team Hub builds only the open view, and its cards can be arranged like the Dashboard's
- Auction test night: "Things to try" starts above the players on a phone; a team's 15 minutes survive a restart
- A page whose code can't be fetched no longer opens the whole site again on top of saying so
- Team Hub on a phone: what a button shows starts right under it
- Auction: a $1.0M win with a hometown discount costs $0.9M by default, as last summer and on HQ's other pages
- Test night on a phone: "Things to try" is a slim line, so the first player stays on the first screen
- Plan: section 12 mostly done, section 13 added; morning report refreshed
- Plan: right time on the last entry
- Morning report: about one page
- Pickup Planner: what the week looks like without the call-ups
- Auction room: a max typed with a nomination replaces a higher one set before
- Auction room: a nomination queue survives a roster refresh and new bid rules
- Auction room: a bid says which player it is for
- Auction room: the least time at a resume is for the team on the clock to nominate too
- Contracts & Cap: the cap in the column headings, empty seasons left out, calculators side by side
- League Feed: a player who moved on the lines and the power play is named once; pickups use the full width
- Buy Low, Hot & Cold, The Weekly, Free Agents: long lists in two columns instead of half-empty cards
- Shared look on wide screens: long explanations fold, names stay on one line, live scores on one line
- Auction alerts: no hometown alert without a discount, or when a team turned it off
- Auction: short rows on the Market on a phone, team names on one line on the Board
- Server setup script: finds a taken port on a machine without ss too
- Test auction: signing in during a pause clears the computer's maxes on players who are up
- Auction server: a team only a restored backup has can be given a password
- Playoff bracket, Record Book, Rivalries, Report Cards, Scorecard, Contention Windows: columns line up and empty halves go
- Auction commissioner: a team over its cap can be saved from the Teams table
- Largest text: Settings, Weekly Matchup, My plan and the bottom bar fit a phone
- Auction record for the site: without the reasons the commissioner typed
- Auction room: an undone bid's clock follows a new overnight pause
- My Page and Rivalries follow the live score too, not only the morning's
- Team charts drawn at the card's real width; Team Hub's title-odds paragraph folds; My Page widgets read plainly
- Auction room: nominations and passes right after a change of mode or a reopened auction
- Auction room: add the opening and the close of the contract calls to a calendar
- Auction history file: names a player who was kept after bids on him
- Auction room: who has signed in, on the checks before the start, with a reminder for the group
- Keyboard shortcuts: "?" lists them, G then a letter opens a page
- Player page on a wide screen: the longer notes fill the empty half under a short Dynasty outlook
- Commissioner Checks, World Juniors, Prospects, Radar news, Injuries, Rules: no cut-off tables, wrapped toolbars, repeated dates or stray triangles
- Team Hub: Season is made ready while the page is idle
- Copied links to players survive a chat: no stars in them, from any button
- Offline: one visit is enough to open every page without a connection
- Settings: the Enter key's checkbox lines up with its text
- Auction room: a sale put back up can't take a team further over its cap
- Tablets: the CSV button no longer wraps alone beside two filters; live scores on one line from 760 px
- Report a problem from any page
- Auction Market on a phone: a set max fits its button
- Auction commissioner on a phone: a team's Save button sits beside the boxes it saves
- Mock Draft: the board and the copied text use team names; team badges in headings keep the same gap everywhere
- Alerts and the weekly email: team names instead of codes, readable dates, one line per player
- Auction server: a test-night manager keeps their own maxes after signing out and back in, and three alert fixes
- Build notes: what preparing Season costs an early tap
- Cap table: cap space to the cent again, as on every other page; two checks read the new headings
- Offline check: Safari's engine reports a file that isn't saved as a page error; the page itself is checked
- Contract calls from a sheet: say so when the sheet's prices aren't this auction's
- Morning report: the review of the auction's code, the RFA prices question, alerts
- Lineup check: no call-up to a full roster for a wash
- What needs me today: an IR move and a goalie change said as one thing to do
- Back finds the Team Hub as it was again; undoing a bid can't take a team further over its cap
- Plan: section 15, and where the night stands at noon
- Playoff Race on a phone: "over Kalamazoo Kangaroo" no longer runs into the next column
- A week whose games are all played says who won, not "100% to win"
- Injury line and badge: the date in words ("Dec 21"), not 2026-12-21
- Live player lines: an injured starter without a game has his injury badge, not the "playing right now" dot
- World Juniors line: "1 of your prospects was", "1 point"
- Home: "6 of your starting skaters have a game" goes once the night's games are over
- Trade Machine: a counteroffer that costs the giver the deal says so
- Weekly Matchup: opened during a week, it says who this week is against and where its score is
- Header search: on a narrow phone or with large text the box says "Find", not half of "Jump to…"
- Home at 200% text: long team names on the scoreboard cards wrap instead of being cut
- Weekly Matchup with the largest text on a small phone: category bars get the row, the totals go under them
- Auction checks: five minutes of new random auctions with each push, and wait for the server on a busy machine
- Team Hub live odds move by themselves, charts fill their card, plain words on Data & Updates
- Report cards, power rankings and My Page: the lineup weighing a week at a time, not 0.13 s in one go
- Offseason Planner: all seven seasons fit on an ordinary laptop
- Rules, Pickup Planner: the call-up rule as it now is
- Checks: the 200% text test only where the browser lets a test change its text size
- Somebody new, on a phone: all 14 teams on one screen, the tour first, nothing "new" to them
- Weekly Matchup: category labels stay whole in any phone's font at 200% text; checked in a wide font everywhere
- Checks: "back to where you were" measures the place as it stands on the screen; DP_WIDE=1 runs any page check in a wide font
- Checks: Safari's wording for a file it couldn't fetch, with the date in its address
- Morning report: the first visit on a phone
- Cap page: the space left with the same decimals as every other page ($8.75M, not $8.8M)
- On a phone, the column you decide on is on the screen; the trade fit needs both sides
- A trade in short: one line and five numbers per team, on top
- Standings with the week that isn't in them yet
- Plan: section 16
- Auction: HQ's rosters can't come in over a sale whose player HQ has moved to another team
- What's new: a trade in short, standings with this week's score
- The call-up rule and the roster count live in the engine, one of each
- Player card and Trade Machine: the value trend ends at the value the page shows
- Playoff Race, Dashboard and Rivalries: a week that is over shows its results until the standings have it
- Good and bad in blue and red, a choice under Settings; "2G+A" whole at the largest text
- Commissioner Checks: in the playoffs only the teams still in are checked
- A trade in short: salary is not "less long-term value"
- Trade Machine: odds, link, image and text sit under the answer
- A trade counts the roster spots: who has to go when one more player comes in
- A deal opened from the chat on a phone shows its answer on the first screen
- The Weekly: a playoff round that has been played shows its results
- A week scored from estimated lineups stays out of the records everywhere
- Trade Deadline: your own side first, and the list of names one tap away
- Reload and old links on pages that load the rest of the data first
- Plan: progress at 12:50; two search box tests no longer depend on one font
- Team Hub: a contender sees who helps this season, for a small price
- Team Hub: "negative-value contracts" are salaries above this season's market value
- Morning report: a trade in short, standings with this week, blue and red
- Playoff Race: teams with the same record in Fantrax's order, like the standings
- Signing Sim: your own MNR and ELC players sign for next season
- Live rosters: "Check again" keeps what it found before
- Player card: an injured prospect near graduation is flagged all season, by the league's rule
- Schedule Tools: the two-week week comes from the schedule
- Home: a trade is one line in League activity
- Trade Machine: an old link says that the deal went through, or that a player has moved on
- Trade Finder on a phone: Open is on the screen
- Pickup Planner: an old link opens on the next week to lock
- The playoffs, day by day: title odds from the live score, tables and advice that fit the weeks after the regular season
- The day on a note, a star and a printed page is the reader's own
- Hiding a card or starring a player says when the browser didn't keep it
- My Page: broken share links, two tabs, and a browser that keeps nothing
- Summer: the contract calls to make come first, next season's cap room, no lineup view on the Team Hub
- Saved views and columns: three undo and link mistakes
- A star stays with a prospect who signs his ELC
- My Page: the countdowns by the league's day, team names on the moves
- Settings: player pictures as photos, initials or names only; plan section 17
- A picture for the group chat on the day the new version goes live (tools/guide/build_news_card.py)
- Offline copy: also when the site answers with an error
- Two pictures for the group chat: the new version of the site, and the auction's test night
- Trade Machine: wording of the Active + Bench note
- No zero in green or red
- A reload keeps the sorting where a column comes late
- An odd team or week in an address opens the page on the opponents tab too
- The review's leftovers: playoff ties in Fantrax's order, a draft dated on the league's day, a finished week reads "over", an injured starter counted once
- My Page: loads in the season check again
- A deal after the deadline shows next season's cap; Trade History opens with the newest trade on a phone; goalie chances never read 0% or 100%; lists named by their own word
- Buttons that were all called "Open", "Deals", "Draft" or "Copy" say what they are for; plan section 18
- Team Hub: players under 23 apart from the sell list; every trade has its own address; the auction room read out loud
- A win is never shown as worth less than a loss; three lines for What's new; Lines without the owner on every row
- Auction: a new commissioner password and view-only links stand in the history
- On a tablet: the search hint fits its box, five tiles stand three over two; morning report brought up to date
- Odd addresses, a list of the wrong kind and rosters switched off no longer trip a page; the mock draft's date is the reader's own
- Weekly Matchup at the largest text: a little more room for the category's name
- Deals you're working on: keep a trade on the Trade Machine, see what it's worth now and what has happened since
- Auction test night: the list of things to try never covers the players, also on a tablet turned on its side
- A player's page is a third shorter on a phone: later cards start closed with their answer in a line, and what somebody opens stays open
- Commissioner Checks: on a phone the cards under "This week" start as one line each; three checks follow today's changes
- Hot & Cold on a phone: the streak test starts as one line with its answer
- Morning report: kept deals, shorter pages on a phone
- My plan on paper: prices, room to write, budget and the best of the rest on one page
- Settings say so when the browser can't keep a choice; a kept page doesn't hold its height
- Test night: a forgotten one goes quiet, so a Codespace stops by itself; the guide has the 12-hour limit
- Plan: section 20
- League guide with today's screens; its list of moved pages fits its page again, and the builder says when one doesn't
- Dead cap: a traded player's new team pays when it drops him, not both teams
- Past seasons: a finished season is kept whole, and the Record Book shows champions, all-time bests and every team over all seasons
- A trade whose halves reach Fantrax on different nights is one trade everywhere
- Alerts: a trade is one line, and a move is in one morning's message and one Monday email
- Live rosters switched off: the reload waits for the panel to close (Safari dropped it); the check no longer races the clock
- Morning report and plan: past seasons, the printed auction plan
- Morning report: shorter
- Morning report: wording
- Plan: section 20 rows
- Live rosters: a contract dropped since the nightly update leaves its dead cap at once
- A favourite that is behind says why: how many more games it has left
- Kept deals and old trade links: a deal that has gone through no longer leaves its cap space behind
- Kept deals: right when "Trade for" opened them, when a team on the page has no part, when a pick is used or another tab saves
- Closed cards: one heading each, stay open when their heading changes, and "More numbers" says what is in it
- My plan on paper: the team's name in this auction, and no promise of one page
- World Juniors: scores, group standings and how each country finished
- check_tradeday: runs on the live site's code too
- Start Here on a 320 px phone: "Where did it go?" no longer runs off the side
- Changes since the nightly update: a trade is one line, with who got whom
- Plan: sections 20 and 21, progress log
- Traded picks arrive during the day, a long auction plan prints on one page, plainer words on the trade page
- Plan and What's new: this morning's work
- The Dashboard opens without the code of the other pages; a check that every name exists
- The printed auction plan stays on one page in any letters, on Letter and A4
- The printed auction plan: the years stay on one line, so 19 players fit a page in wide letters too
- The search box answers simple questions itself
- Trade History says what became of each piece of a trade
- A script for pictures of today's site and the new one next to each other
- The style guide leaves the menu; plan section 22 and the report brought up to date
- Plan: 22.5 was there already; the log entry has its real time
- A part of the site that came with the second try is saved under its own name
- A part of the site asked for twice runs once
- Slow or lost code of the other pages: taps say so, links keep their place, the Dashboard opens
- firstpage_check: the later code has a new address each time the page is opened
- The search box understands deals and comparisons as people write them
- Plan: the switch rehearsed again, the loading code read afresh, trades typed in the search box
- Speed limits for Draft day and Try a lineup
- An open page whose file is gone from the site opens the version that is there now
- Pickup Planner: each of the best adds is one row on a wide screen
- The morning report fits on one page; the detail has its own section
- Work summary: a shorter overview that says what is true today
- Buy Low / Sell High: the button sits beside the text on a wide screen
- flows_check: the news card shows the newest three; who knew the old menu gets the other box
- The Dashboard is drawn again when the later code comes after its six seconds; until then it says its summer list isn't there
- A table's Copy link button; the next player's page opens at the top
- Lineup check: the best lineup is never below the one that is set, and the gain has one rounding
- Every table's CSV says what the page says, column by column
- Search every team: "Anything" has whatever a narrower choice finds, and a cap problem a team already has rules nothing out
- Player page: signed seasons and the model's next contract look different; the Contract button goes to that table; a negative dynasty value says why
- Trade Machine: "Balance it" only offers what really evens out the deal
- A player on your own team: "Trade away" on his page too, not "Trade for"
- Graduation tracker opens on your team; lock times also on your own clock; alerts, rules and time wording from the errand test
- Trade Machine: a deal opened from further down the page shows from the top
- Trade History: each side says what it got and what it gave, so the letter makes sense
- Auction setup: what you change on the form is kept until the auction is made, and "Try it as a manager"
- Offseason Planner and Strategy: one cap space, one count of contract calls, each saying what it includes
- Strategy: the weakest category says what it measures, with the one from the weeks played beside it
- Injuries: one word per player on every page, day-to-day starters named, the roster's marks explained
- Compare: Full season, Rest of season and So far
- GM report cards: "Roster value" is "Value change", with the date it counts from
- The Weekly's preview: every starter a side misses is named, and the chat text has no page pointer
- Commissioner Checks: IR messages per manager, a note for a team over the cap once IR is back, contract types in This week
- Trade Finder: look for help in one category
- Watch button on every player's page, a way to the list from the message, and the list nearer the front
- Standings say why a lower team can have better odds; next season's cap on a phone's screen; the lock time on the Calendar
- Lock times: the reader's own time right after the league's
- Offseason Planner: the button for the rest of the leaving players is big enough to tap
- On a phone, "Open" is readable in the Trade Finder's list; the tap check leaves the fixed tab bar out
- Table check: the wide table is the whole league's graduation tracker
- Plan: the errand test and the thirteen reviews; news lines for this batch
- Going live: the checks' real mark, a way out of a refused push, and what to do now on top
- The Weekly: no climb or drop in week 1's recap, and say the standings come from Fantrax's official scores
- Live Scoreboard and Dashboard: a finished week shows Fantrax's official score until the next one locks
- Season pages: no 'last week' before one is played, a week that is over isn't 'underway', odds never read 0% or 100% while open
- Best lineup: a dual F/D player fills an empty forward's place
- Signed RFA deals: an overpaid season costs at least its dead cap
- Final standings: teams level on points keep Fantrax's order in the simulation
- Commissioner guide: what to do when, on one page, and today's facts
- Auction: a bid that came too late says so by name, and the bid histories show seconds
- Auction: undoing a bid names it, and putting a sale back up tells everyone
- Checks: the contract's end reads "signed" seasons, the Team Hub's Strategy is waited for, Back says where two states part
- Auction: the pool search knows goalie, defense and forward
- Auction test: a manager who signs in late is told what the computer did for their team
- Test night: what to do now on top, half as long
- The server's setup script prints a link that opens the setup form filled in
- Compare: a link shared on Full season opens on Full season
- What's riding on this week: a matchup one side always wins stays on the list
- Playoff Race and Trade Deadline: a table keeps its sort on a reload after a pick changed the address
- Between weeks and after the season: week-ahead tables start at the next week, not the one just finished
- The Weekly: closest calls leave out matchups Fantrax scored differently, and never read as a tie
- Record Book: small averages get a decimal, and the two-week week says so
- Lines & Ice Time: a player the depth chart spells another way keeps their moves
- New season: empty tables say what they wait for, and the Player Rater shows no league rates before there are any
- Career NHL games run through the same night as the season line
- Text that broke mid-word or covered its neighbor stays whole
- Auction room: odd values in a move are refused, never an error, and a refused move leaves nothing behind
- Auction room: undoing a bid no longer sells the player seconds later
- Auction room: a player sold after leaving the pool can be put up again when the sale is given back
- Auction room: a sale corrected to another team takes its nomination along
- Alerts that didn't go out count as failed, and nothing between two mornings is lost
- Spacing and alignment: the same gap, edge and heading place everywhere
- Your own row keeps the green and red of its numbers
- Cap charts use the colors of the contract pills
- The refresh before the trade deadline starts on time even when GitHub's timer doesn't
- Random auctions check: ties, one step over, money kept for open spots, the clock after an undo, and more
- Only trouble that lasts emails anybody
- Auction checks: use the ports all.js gives them (PORT)
- Staging review: open with what the owner has to do, one table for every page that moved
- Rules & Methods: no more cards that aren't on the site
- Live odds: a goalie's game in progress counts
- Prospects' best recent season: the oldest season counted moves with the season setting
- Checks: the lineup and RFA deal checks don't depend on tonight's rosters
- Auction decisions: the five that are the league's own first
- Ideas: only what is still open, and what each one waits for
- Best lineup: a team short of forwards no longer sits a defenseman while its F/D player holds a D place
- The checks of the app's own numbers fit the whole season
- Auction room guide: what to do now on top, a third shorter, labels as on the screens
- Auction summer: says nothing is due before April, and what happens after a test on the same server
- A check that every file, page, button and setting the instructions name exists
- Start here: My Page has more than 60 widgets, not nearly 50
- Keep this auction: the folder its record goes in exists, and says how
- A check that works the league's facts out from the raw files on its own
- Build notes: the check of the instructions
- Auction: small words that people at a test night tripped over
- A part of the NHL's or Fantrax's data that doesn't come no longer changes anybody's numbers
- Going live: a push GitHub refused no longer blocks the next try
- Trade Machine: no untouchables in a counteroffer, no cap space a team only has while somebody is on IR
- The live site's menu has 69 pages, not 72; the new one 51
- One Daily Faceoff page that doesn't come no longer heals that team's injured players
- Trade links to somebody who has moved, and links that open the same deal
- Category Insights: each need links to the trades that help with it
- Draft Center and Draft Picks: gaps in the data, and the league's last draft when this year's hasn't been held
- Contracts & Cap: dropping an FA contract leaves no dead cap, and the age rule in the league's words
- Playoff Bracket, run it again: a link's settings count only when the page offers them
- The commissioner's guide says which emails come now, and what to do about each
- Prospects: the tracker's two headings follow the page's title
- In the summer an empty source is told once, and the nightly's build step is tried with stand-ins
- League guide: My Page has more than 60 cards; the PDF with today's screens
- check_wjclog reads the nightly's new build step
- Giving-up check: the Team Hub's new sentence
- Season check: a heading may have another class
- Answers: the week in the playoffs, and no opponent once the season is over
- Messages are read out over an open card, and one with a link stays while the keyboard is on it
- Tables: the CSV button works on its icon, names are found with or without accents, and Excel reads a CSV with accents
- What an older version left on the device, or an odd address, no longer stops the site
- A player page without a birth date counts as one that didn't come
- Back: the page a visit starts on comes back as it was left, and Back closes a question with the card under it
- Newer rosters that arrive under an open card or while something is typed are drawn right after
- A page left open says when newer numbers are out
- The nightly skips a check its branch doesn't have
- A shared table link names your team, and a view that has lost a part says so
- A check of what every page stands on (shell_check.js), and a note for the next maintainer
- Auction room: the hometown discount no longer takes a small bid under the lowest salary
- Auction room: a plain bid on a player taken down no longer bids by itself the next time he's up
- Auction board: only bids are listed as bids
- Projections: the preseason number counts for less for players with little NHL history
- Model tests: the weekly odds and playoff odds hold up on far more cases; the ideas left alone
- Trade values: cap space in a deal counts for nothing once the lens leaves this season out
- Two checks follow the new wording of the pages they read
- Market Movers books the new projection step to the model, once when two go live together
- Auction quick guide: the commissioner's page ends with the new contract sheet and the record to keep
- Auction server: nobody is sold while its machine is frozen for seconds or its clock jumps ahead
- The Weekly: a week that ended last night reads (just ended), not (under way)
- Rules & Methods: The Weekly's standings come from Fantrax's official scores, and the World Juniors birth year follows the season
- Auction check: coming back to the room says first what it cost
- Shell check: a page's own global by its full name
- A new season before its first week: no grades for nothing, no message about week 1 in July
- Trade Deadline and Team Hub: a contender's cap room counts its own injured players back
- After the trade deadline and in the summer the trade pages go by next season
- Plan: log entry of 17:50, the helpers' states, the second model change
- Trade log: a traded pick names its team as it is called today
- One minus sign for numbers on every page
- Quick view check: waits for what it looks at, and knows a deal's own address
- Category ranks: a week without a goalie no longer counts as a goals-against average of 0
- Auction: "Last players" ends an evening
- Auction: find a cheap player to nominate in two taps, and an undone bid isn't "outbid"
- Checks: the rules worked out a second way, by hand
- Back check: a player's initials aren't something that was left in a state
- Auction room: every note of the rules and the server gives its time in the reader's own zone, and the opening day stays on one line
- My Page, search answers and the standings with a finished week use Fantrax's score for it, like the Dashboard
- Nightly: data that was built but never reached the site is noted, instead of "the site's data is current"
- Giving-up check: a countdown that moves on isn't a change
- Auction: a second rule book (the referee) that replays auctions and compares, first version
- check_trade knows that trades close at the deadline
- What's new: help in one category, a page left open, ending the auction's evening
- Search answers and My Page: last week in the playoffs is the round just played, and playoff weeks are called by their round
- Morning message: news that came in after a first send that missed one team is told the next day
- Check: the search in the header on the smallest phones
- Alerts: with ntfy down the run ends as failed instead of being cancelled by its time limit
- Auction night check: a tap at the page's edge, not under the floating sound button
- Look: the pages' last round (w-look)
- Shutouts are counted: the category ends level as often as it really does
- A prospect who graduates and isn't worth his contract counts as 0, not less
- Team Hub: the contenders under the strategy lists show their cap room once their injured players are back
- Auction's referee: four times faster
- The look for newer numbers has a mark of its own: in Firefox it could keep the offline copy out of every page load
- Auction's referee: also reads the record from "Keep this auction", and says what's wrong with a wrong file
- Auction room: a locked rule is refused in a sentence that reads right ("to change the a later season...")
- Auction docs: which max gets freed money is the league's to decide; how to keep the referee up to date
- A player on waivers keeps his line inside the column on a phone; the frame check waits for the note
- Auction docs: the wait on an empty board, passes in a row and a reopened sale's clock, as the room does them
- Plan: shutouts counted, section 25
- Playoff Race: the odds in the week column say whom the team beats, and why 10th has better odds than 9th
- Pickup Planner: Best adds follow the category you focus on
- Draft Center: the mock draft is a button on the first screen
- Free agents on the rise after the season, and a level playoff matchup: say what they are
- Start Here: the watchlist in words, not a star sign in the middle of a line
- check_trade: the sums by hand know counted shutouts and that a graduate can be released
- Table check: a page left right after coming back isn't kept, and the heading gets a moment to follow
- Trade Machine: a link with five teams shows what the fifth sends
- Dead-cap calculator: in the summer it starts with next season
- To-do list: a player it says to sit isn't also listed as one to check on
- Dashboard: on a day without NHL games it says so; lineup check: "4 games", not "4G"
- Contracts & Cap: your own space first, and who you can drop for free
- Prospect Radar: free agents apart from picks Fantrax hasn't got yet
- Trade Deadline: the rentals column counts buyers, not only contenders
- Trade Finder on a phone: over-the-cap warnings are on the screen
- Offseason Planner: says when the auction could be cheaper than HQ's call
- Auction room: a late answer no longer closes the next window
- Auction room: the page and its lists stay where they were when somebody bids
- Auction room: every player search takes names without accents, dots or a straight apostrophe
- Practice room: a signed-in manager gets back to the auction without the password
- Auction setup form: nothing typed is lost between a real auction and a test, or with newer rosters
- Player card in the auction: its Bid button asks and answers like the room's own
- Commissioner's minutes are read as typed
- Alerts window: an address or code half typed survives a tick under What to send
- Team Hub: the Roster tab opens with the roster
- Auction board: full screen says when it isn't up to date
- Check: nothing moves, closes or gets lost under a manager's hands (auction_steady_browser_check)
- Work summary: the second round on the auction room, the emails, the model changes
- Category Insights: no 'rest of season' once the regular season is over
- flows_check: wait for the race table's second drawing before reading its sort
- Phone: rows of the World Juniors table keep one height, a number stays with its unit, the search box is as tall as its buttons
- One command scores the preview's saved histories with its own engine
- Market Movers, the Prospect Radar and the season simulation scored with the preview's engine
- The preview says where saved values come from the live site's formulas
- Draft Picks and the pick values follow the number of rounds in the settings
- The rules in the pages' sentences follow the league's settings
- Checks: a tool that plants small bugs and lists the ones no check notices, and more rules worked out by hand
- My plan: the fit of a team with empty starting spots no longer runs high
- Try a lineup: say when the best lineup has no place for the free agent
- Check: My summer reads the free agents' heading in a folded card too
- Contention Windows: the title odds of a playoff round being played start from its score, like the Standings
- Auction checks: ending with players up opens the last-players window; the practice card's way back says where to
- Auction: a team's other device is told when its max changes
- Auction checks: the end of an evening in the browser, alerts and a crash after the last players were called
- Auction notes and guides: Last players, the row above Nominate
- Auction notes: "Last players" in one place
- Auction instructions: how an evening ends ("Last players"), and question 22 with the ones only the league can answer
- Auction's referee: maxes waiting for a player all count from the price he's put up at
- check_trade: the rules worked out by hand follow the counted shutouts and the ELC a team can turn down
- mutate.js: a run over earlier survivors goes on where it stopped too
- Docs: hold the rookie draft before the site moves to the new season
- Lineup check: what a change adds is the difference of the two figures shown
- Live on a wide screen: folded matchups take two rows, not three
- Set up an auction: the form says the setup key isn't kept
- Text at 200% on a phone: nothing runs off the side
- Back after a player's panel: the list is as it was left on a slow phone too
- Notes: the small leftovers of December 23
- Auction room: four small faults (an undo refused, a pause too early, the empty-board wait, the last $0.9M)
- Trade Finder once trades are closed: a team already over next season's cap still gets deals
- Going live: how much the four model changes move the values and odds, measured again
- Checks: more auction and week rules by hand, for planted bugs nothing noticed
- Auction: with nobody up after the last players, the Commissioner page says what can be done next
- Category Insights: in the playoffs the button says Projected, like the note under it
- Saved histories scored with the merged engine; every salary in the planner's sums rounded the same way
- Pages-agree check: the cap page's columns follow the season in the settings
- The facts check also reads nine kinds of pages as drawn
- Lineup regrets: a goalie swapped out takes all of his line with him
- Plan: section 26, the last two days
- Auction server: a move a restored backup took back isn't answered "it counted" when it's sent again
- Teams in the auction: the players a team has won scroll in their own box at 200% text
- Back check: a list left while the player's panel is still loading, in a step of its own
- Commissioner's undo never takes back a bid that came in after the question was asked
- Auction pages on a phone: contract calls read across, one-line notes, seasons stay whole
- Tablet: the Season Grid opens at the week being played, the finder's rows are one line shorter; checks' marks beside their first line
- A player's page after the season: no games left to share out, none counted for the finished final
- Auction's referee: settled 27 differences from 160 new auctions; the fine print has the rules that weren't written down
- The Dashboard's day-by-day line opens the chart itself; the Playoff Picture's odds chart ends on the table's numbers
- Tablet: a player's facts on one line with the buttons under them, the Team Hub's star beside the name
- Auction sign-in: signing out leaves the form there, and a tab that slept doesn't sign the others out
- Auction quick guide: "Last players" ends the evening; today's screens
- Dictionary: the share of a dropped salary comes from the league's settings
- Build notes: the planted-bugs tool and what it is for
- Trade Machine once trades are closed: a deal isn't called not legal for a team that was over next season's cap before it
- GitHub's auction checks: the referee plays 80 new auctions with every push
- Playoff Race's what-if and the side menu: names stay whole in a wide font
- Flows check: the Dashboard's line on a day of the holiday break
- A bid the commissioner entered for a team isn't shown to it as its own private max
- Auction room: a max that answers late leaves time to answer it; an undo isn't refused over a season the bid doesn't reach
- Auction checks: a full list of who moved at a sync, passing overnight, a corrected sale's nomination
- Plan: progress at 2:20 PM Central; What's new: the day-by-day chart in one tap
- flows_check: a day without NHL games counts, and the What-if check waits for its simulation
- Auction with the pool empty: the room stops asking for nominations, and the commissioner is told it can end
- Auction: a slow auction's closing time no longer runs over the player's team and age on a card
- check_trade: the auction's price line fitted again, category wins week by week, strength in the blend
- Work summary: the afternoon's fixes on the live site
- Auction: two arrows tapped quickly in the nomination order both count; no "Can bid" on the board once it's over
- check_trade: the live odds worked out by hand, both teams, with a goalie at work
- Auction's referee: the 16 differences of 320 more auctions settled
- A team renamed in the settings no longer stops the nightly: its old name in the schedule and the trades is worked out
- check_trade: a matchup against a team with nobody in goal, a minor leaguer's price
- Free Agents: the first players are on the first screen
- Checks by name: Python ones without their .py too
- Free Agents: no link to the rising list when it is empty
- Draft picks owned: one line a season
- Commissioner page: the last-players note only beside its buttons
- Page introductions: shorter, without what a reader doesn't need
- A team renamed in Fantrax: Commissioner Checks says so, and where to change the name
- Tags count for pickups and drops too, not only in trades
- Auction server's check: a max of 777 isn't mistaken for the time of day
- Auction rules check: the 200% text part only where a browser can be told
- Auction: a closing time on a card wraps after its day, not before its AM
- check_trade: standings caught between two weeks, the next contract decision
- Plan: what the thirteen helpers finished, and section 27
- Auction quick guide: Last players, new pictures
- Tables keep their sort through any change of a page's address; the auction's history keeps its place in Safari; a card's heading at 200% text
- Player page: the contract by season fits its card on a laptop
- My Page: no hole under a short card
- Checks: win-now weights and title shares worked out again, a listed starter's spread
- Checks: the site's own files with their version aren't "sent somewhere" (Firefox and Safari runs)
- Auction room: in turns, every queue that can act does so at once
- Compare: the message after adding somebody leads there, and free agents get your cheapest drops beside them
- Trade Machine and Prospect Radar open as you left them
- Alerts open for the team you have now
- Docs: what a forced update during an auction does; the README's count of boxes
- Auction's referee: every price in the history counts, also the ones on the way; ten settled auctions stay in the check
- On a phone the answer is on the first screen: Dashboard, Team Hub, Live, Hot & Cold, Injuries
- What's new: tags count for pickups too
- A player's salary in the quick view leads to what he costs each season; checks for the everyday jobs on a phone
- Phone tables: names of two words on one line
- Draft Picks: owned and traded away side by side on a wide screen
- More page introductions shortened
- Laptop: a list of only your players isn't tinted all over, and other small things
- look_check: the tablet in light, cards that touch, text on a card's edge, the auction's pages
- One command makes a short film of the auction room or of the site for the group chat
- Two films for the group chat: how to bid, and what is new on the site
- Two long card notes shortened (trade partners, NHL roster moves)
- Commissioner Checks: a team renamed in the settings first isn't told to change back
- Morning digest: the lineup watch gives the same number as the site
- Tags in pickups and drops: the numbers work without a page around them too (check_season)
- A one-sided matchup next week no longer hides everyone's stakes on the Weekly Preview
- Average week so far: per 7 days, regular season only
- "Last 7 days" of line changes counts back from today, not from the last change
- check_season: the graduation warning in the lineup check, team by team
- A finished week goes by Fantrax's official result in the stakes and the live odds
- Goalies in playoff weeks: weighed against an average week's starts, not week 1's
- docs/BUILD_NOTES.md sorted by topic: 15 headings, a contents list with links
- Films: the script's names are its own; the report links both films
- BUILD_NOTES: 33 older notes say which newer one replaced them, and a table of everything tried and left out
- Auction room: the leading team keeps its place when it changes its max
- Report: Finland's roster is in
- New season: the trades, drafts and old team names of earlier seasons are read from their own folders
- New season half set up: the build stops and names everything that's missing, the site stays as it was
- One floor for call-ups on every page: 0.05 categories, or 0.1 for each player dropped
- Plan: where section 25 to 27 stand
- Auction rules: the last players at a time set before (engine, referee, random auctions)
- Auction's referee: a max no higher than its bid is just the bid; a download can't tell two moves in one instant apart
- Lineup regrets: a player listed at forward and defense fits both
- Checks: what a free agent is worth, and how shutouts are drawn, start by start
- Auction room: redraws don't ask every list for its place (the busy room had long stalls on GitHub's soak)
- The published style sheet works on older phones too (colors, selector lists, card widths)
- Phones without :has(): the auction's bottom bar, toggles and tab rows
- A browser too old for the site gets one plain sentence
- Auction alerts: an iPhone before iOS 16.4 is told so, not sent to the home screen
- check_season runs again: the IR check asks for the reader's team
- Since your last visit: headlines open the watchlist on a device without a team
- parts_check: waits for WebKit's own retries before it reads the page
- Undo: a bid that arrives just before the commissioner's tap isn't undone in place of the one the question named
- Auction server: last players at a set time, with no page open and after an outage (checks); no alert about nobody
- Auction room: Last players at a set time, for the commissioner and in everybody's own time zone
- Auction docs: last players at a set time, and what a pause, the night or an outage does to it
- New season: a test of the whole changeover, half done and done (check_newseason)
- Injuries: the return is in sight on a phone whoever is on the page
- parts_check: both pages get time to fill in, and the first difference is shown
- New season: a test of the whole changeover, half done and done (check_newseason)
- Commissioner Checks: a team with one name in the settings and another in Fantrax: what to do whichever is the new one
- Search box: "cap space" once the season is over is the coming season's
- What's new: the older entries come with the long texts, not with the first page
- Auction's referee: a kept player's price typed by hand is the same call; it notices last players called at the wrong time
- The IR check and the Pickup Planner's list work without the page's state again (check_season.js)
- Work summary: the evening's additions
- Work summary: what the tags really do
- Back puts a page back as it was after a trade, too
- New season: last season's week files go, so the opening week is published
- Nightly checks: a new season's first four weeks don't email false alarms
- My Page: the cards keep their places on the way back
- Auction room: a sale entered at $0 for a team with no open spot asks first too
- Auction room: a max that went with a sale isn't told as cleared on the team's other device
- firstpage_check: "its code comes along, once" counts how often the code runs
- Random auctions: the moves people seldom make; the referee and the room compared rule by rule
- Checks: no season typed into them any more
- Build notes: how many taps a job takes, before and after
- Pickup Planner: when everyone who would help is tagged Not interested, it says so
- Tables on a page Back put back keep their sort through a change of address, too
- Last players at a set time: "your time" doesn't break in two on a phone
- A check that opens the site and the auction room as an older phone sees them
- Plan and work summary: where things stand on the evening of the 23rd
- New season: last season's final is not this season's live score
- BUILD_NOTES: whole again after merges had kept both orders, and a check that notices
- New season: last season's shot quality, tracking and NHL team table are not shown as this season's
- Draft Center: between two draft classes it says so, and never ranks next year's class by this year's board
- World Juniors: last season's tournament is not this season's
- Texts: seasons and dates typed into Rules & Methods, player pages and notes come from the settings
- New season checklist: what to upload, in which order, and what happens when you stop halfway
- The season's line in a shared picture has the colors picked in the Settings
- Older phones: the auction forms' checkboxes stand at the left, above their words
- Buy Low / Sell High: no half-empty "Cold free agents" card beside the targets
- Auction room: a team with no money can't take the lead on a reopened $0 sale
- Checks: the goalie game being played and a matchup between two teams on the line, worked out by hand
- back_check waits for the page, not a fixed time; the notes on a change of season
- Market Movers: "1 night on file" on a new season's first night
- Auction security check: who may do what, guessing, a team's devices, the live stream and starting over
- back_check: says whether the page wasn't kept or was drawn again
- Auction's referee: queues act in the moment the auction opens on schedule; four more settled auctions
- Auction quick guide: last players now or at a set time (printed again)
- Auction's referee: a reminder of the last players doesn't set their time, it has to match it
- Line changes: two players with one name are told apart by team and position
- check_trade: a hurt player may keep his place when a short roster has nobody healthy for it
- The season simulation takes half the time, on the same random numbers
- Auction's referee: a download doesn't say how much time a resume left at least, so a later bid isn't late
- The live odds take half the time, on the same random numbers
- Commissioner page: no hole beside the reported problems
- The builder's style guide isn't offered as a page to open on, a phone tab, a favorite or a My Page link
- Auction server: a bid a restore took back no longer comes back when a phone sends it again after a restart
- mutate.js: the auction server and its alerts as targets, and a hand-picked list of bugs to plant
- Auction's referee: a sale reopened while teams nominate in turns takes no nomination back
- Plan: the last lap (section 28)
- Auction checks: a disk that fails once at each step of a restore, and other bad days nobody had tried
- A roster what-if takes a third of the time, and the site starts sooner
- Auction alerts check: the email limits and leftovers, codes that ran out, own players, a flood, the end
- Auction's referee: a sale entered before the start and HQ's newer rosters: the room asks for the sale back first
- Build notes: planting bugs in the auction server
- Auction's referee: a download has the last pool only, so a sale of a player HQ took out since can have had the discount
- Lineup check: the bench is who is left when the lineup as set is the best one
- A player's age changes on the birthday and stays the same all day
- Auction server: moves of a new auction aren't counted to the restore before it when only a backup is left
- Auction setup: the time for the last players, next to the opening time
- Auction price notes: what was measured on the 2026 auction says so, the rest follows the season
- Auction security check: too many questions from one address wait, and never cost anybody a bid
- The first visit to the Trade Machine: the league's lens a third quicker
- Auction server: one look at the clock for noticing a standstill and for selling; alerts.js sends only from GitHub or with --send
- Lineup advice: every change has to be worth it by itself, and every page names the same ones
- Auction checks: wait for the setup key; on a busy machine the server answers before its first lines arrive
- The foot of every page is one line and two buttons
- Rules & Methods: on a phone every rule but the week is closed, with the rule in its line
- Start Here: steps 2 to 7 are closed on a phone, with the pages they are about
- Player pages on a phone: the past prospects like him and an older player's development curve start closed
- Team Hub: Roster by slot and the IR card are closed on a phone; the Dashboard says the power rank once
- Trade Machine with a deal: the tables under In short are closed on a phone
- World Juniors: the long list of everyone young enough is closed on a phone
- Settings, Contracts & Cap, The Weekly: the last card is closed on a phone; the Pickup Planner starts with 12 names
- Draft Center: "off the board" only once there is a board to be off
- Rules & Methods: the group of buttons has its name for screen readers (a quote was missing)
- Plan: progress at 22:30 UTC
- Work summary: the evening's changes
- Auction room: a phone whose sign-in ended is told which password to use
- Auction files: one column order, words instead of codes, checked in LibreOffice
- Auction room: the test's "started the test over" line doesn't follow you into the real auction
- Buy Low / Sell High and Trade Value Chart: introductions that fit on a laptop without "More"
- Aging Curves: the two charts stand level on a laptop
- Contract by season: normal-size type on a tablet, where the table has room
- Auction room: "Bid for a team" asks which team, and says who still leads
- Auction room: "Set a start time" sits beside the Start button
- Auction room: a pause says nobody can bid
- Auction room: the group message of a test with contract calls asks for them
- Auction alerts: a time for the last players is news on phones too: when it's set, moved or taken back, and about 15 minutes before They came only when it had happened, when nobody could put a player up any more.
- Auction room: "See them" goes to the league's contract calls not made yet
- Auction set-up: "Take bids overnight" is put away when there is no overnight pause
- Auction room: a manager who made a wrong bid is told what to do
- Auction room: the commissioner's page says what comes after the end, and what starting a test over takes back
- Playoff odds worked out on the phone no longer stop it for a second
- Test-night page: a look around without cloudflared, and trying contract calls
- Auction guide: the start time beside the Start button, and what "Bid for a team" says

### Thu Dec 24, 2026

Live site (`main`), 33:

- Work summary and plan: December 23, evening
- Morning message: a prospect near graduation is news when he has played, not every day
- Morning report, December 24: both guides, the shorter menu; the plan until Saturday; the commissioner's PDF, second edition
- Morning report: the commissioner's PDF, final edition; the plan
- The commissioner's PDF: 233 made-up auctions, trades among them
- Odds history: a week that is over counts with its result, also while Fantrax's table is behind
- Weekly scores: a week isn't counted from an NHL report that came back empty
- Morning report and plan, December 24, midnight Central
- Live scoreboard: an NHL report that comes back empty mid-week is asked for again, and the last complete numbers stay
- Live scoreboard: a Fantrax answer about the bench that can't be read leaves the bench out, and doesn't stop the scores
- The preview shows its own season odds and histories; the commissioner's PDF, second edition; morning report
- Morning report and plan: the owner's and the managers' walks are done
- Live scoreboard: an empty NHL skater report no longer turns the finished days' goals into zeros, and the page says when numbers are missing
- Free Agents: whoever is signed during the season is free again in the summer; the page no longer tells teams out of the race to sign for the future
- Morning report: the night's last hours, seven model changes
- Weekly Calendar and "Today": a locked week shows the lineup that locked
- Two nightly checks: a lineup a trade left too long, and a day without games
- Work summary and the commissioner's PDF, December 24, 6:40 AM Central
- Work summary: six pages instead of 57; the history and the commit list are in WORK_LOG.md
- Work summary: links to the log and the plan work in the PDF too
- A player on or off IR since the nightly update: the cap space on the page is the new one
- Win chances never read 100% or 0% while the week can still turn
- Work summary: the auction room's last review, today's fixes on the live site
- World Juniors: what our prospects did yesterday, on the page and on the Dashboard
- All documents about the new site and the auction in one dated folder: docs/2026-12-24-new-site-and-auction
- Decisions for the owner in one dated folder: docs/2026-12-24-decisions-for-you
- Decisions folder: advanced stats, with the short list and what each test said
- Decisions folder: the owner's answers to 1, 2 and 3
- Staging shows its own player numbers: the nightly builds tonight's data once more with the preview's code (only for /staging/)
- Decisions folder: the owner's answers to 4 to 11, and a list for the commissioner
- Staging's own numbers: how the NHL's lines have done, a file only the preview has so far
- New decisions folder: Saturday's switch, five looks for the player card, five questions on the trade pages, the auction rooms to come
- Decisions: the rooms, card looks and draft layout are on staging now; dated folder refreshed

Staging only, 828:

- iPhones on iOS 15: the week picker no longer makes the Live page scroll sideways
- Commissioner page: cards as tall as what's in them, and the sale form beside the players up
- Prospect Radar and Draft Center: the tiles that only counted the lists under them are gone
- Breakout Watch, Buy Low / Sell High, Hot & Cold, Market Movers: shorter lists to start with, the explanations one line to open
- Aging Curves and Model Scorecard: the big tables are closed on a phone, how it's worked out is one line to open
- Commissioner Checks: no tiles that repeat the cards; on a phone the notes nobody has to act on wait behind Show all
- World Juniors check: the list of everyone young enough is closed on a phone
- Plan: progress at 00:45 UTC, December 24
- Review page: what went inside the pages in the second round, with heights before and after, and six more to decide on
- Auction alerts check: the time of the last players at the opening, by email, in another time zone, and when it no longer matters
- One lineup to set on every page: the Pickup Planner starts from it too
- Live Scoreboard: your matchup's categories fill the wide half of the card again
- Board for a TV: letters to read from the couch, and 24 players up without scrolling
- Blue for good: the middle tags are gray, so blue only means good
- Wide screens: lines of text stop where they do on a laptop, long lists in two columns
- The Weekly's preview: both teams have their badge, and it stays with the name
- Work summary: the outage in the real-time auction, shorter pages, one lineup everywhere
- Auction guides: how to come back after the computer restarted
- Auction checks: a frozen server and a turn's clock, quiet hours without backups, a team without a password after a restore
- What's new: one lineup on every page, and the alerts for the last players
- Draft day check: the two-minute clock may have run ten seconds on a busy machine
- Checks: "too wide" is measured against the screen, not innerWidth, which grows with the page in Chromium
- Research: how sure the season odds should be, on five past seasons and our own 12 weeks
- Test-night program: started again after an outage, it says the auction is paused
- Bid history: an auction that opened late says so
- A tablet held sideways: whole names in the menu and the playoff bracket, a table's filters and buttons on one row
- On a phone the chosen tab of a long row is in view when the page opens
- Plan: where the last lap stands
- Auction pages with larger text: buttons on one line, numbers that don't touch, a search box inside its card
- Larger text: names, scores and seasons stay whole, and the menu grows with its words
- Flows check: a card's end is its last visible part, not a button hidden on a laptop
- The league's numbers in your own Google Sheet: files at fixed addresses, and a card with the formulas
- Plan and work summary: the numbers in a Google Sheet
- Plan and work summary: the numbers in a Google Sheet
- No season odds before the auction: one plain sentence instead
- Playoff Race, Trade Machine, Pickup Planner, My Page: the page first, then the rest
- Market Movers: the date in "on file since" stays on one line
- The nightly odds history keeps no odds before the auction either
- Auction prices with hardly any sales on file: last season's price line, or none, never one made up
- New season: a contract sheet without the summer's auction stops the build, one with too little of it gets a note
- Auction: a max answers where the team was just outbid (a setting), instead of where the clock ends first
- Season odds a little less sure: a team can be 6% off its projection all season, not 3.5%
- mutate.js --load: waits a little before it gives up
- Auction: the minimum for an open spot is kept in full while a team leads a hometown player below it
- The arrows beside the week and team lists: looked for by id, not with one long search
- Go-live notes, report and news: the season odds change; a name used twice in the new-season check
- Model changes, section 11: the season odds before and after for all 14 teams
- What if these teams win? with larger text: whole team names on every phone width
- look_check: larger text, a tablet held sideways, a wide screen and the TV board
- Lineup-lock alert: says who has to leave the roster for the changes
- Pickup Planner: on a phone, who makes room stands above the best adds
- Free Agents: no list in the wrong order while the fits are worked out
- Histories scored again with the less sure season odds
- Plan: progress at 01:35 UTC, December 24
- Auction: a phone and a laptop on one team never undo each other
- Auction files: accents in Excel, the kept contracts on paper, one more column order
- Build notes: the taps counted again on the shorter pages
- Auction check: the late sign-in no longer races the computer's teams
- Printed auction guide: what a first evening run from it alone got stuck on
- Build notes: what was slow on a phone in the second round, what was done, what didn't help
- Plan: what is done of the last lap
- Build notes: the second round of speed work
- Files for spreadsheets: a new season before its first game keeps them all
- Auction: an undo no longer refused for a team that led a hometown player with less than the minimum per spot
- Pickup Planner: no free agent passed over when a call-up is left out of the lineup
- What GitHub's round found: the Trade Finder's cards at the largest text, and five checks that the shorter pages and the summer rule had overtaken
- Auction: a max answers at once when a sale frees the money kept with it
- Morning report: one page again
- Morning message: a prospect near graduation is news when he has played, not every day
- Lineup message: when nobody can leave Active + Bench for free, it says how many have to
- Three pages that said something else than the page next door
- Advice that counts what it costs: the best pickup, and call-ups for good
- Auction: an auction from before today's rules plays back to the same auction
- Auction server: two moves in the same millisecond keep their order
- Phone alerts: everything, or only the reminders
- auction_devices check: Safari's words for a phone without a connection
- Auction: a max also answers when the commissioner enters a player for less than the minimum
- Bracket and what-if rows: team names whole in a wide font and at the largest text
- all.js --port=N: the first check starts at N
- look_check and settings_check: measured as Firefox and Safari show it
- Auction: outbid in the night with bids closed, a max answers on the same player first in the morning too
- Tablets: the year in review's charts drawn at the size they are shown at
- Plan and report: what other tools have, and a question about Fantrax's import
- Report: spacing
- Reported problems can be ticked off
- Contract sheet: numbers and years saved as text, or years as dates, are read as what they are
- Market Movers: a re-score in a new season leaves last season's nights out
- Season check: two graduates called up at once, in any order
- The Clock box says how long he has left now
- Free Agents: back at one team's list after another's, the fits stay the first team's
- The backups list marks a test's backups
- Staging's checks: a mark that says when GitHub could not install the browser
- fixup! The backups list marks a test's backups
- Auction results: Print also at the top of the page
- Auction: a max that stops for lack of money says so, and what is kept back reads the same everywhere
- Newer Fantrax rosters: a page opened while they are worked in isn't drawn twice
- Playoff rounds: a page left while the season is simulated isn't kept for Back
- Auction room docs: the money kept for a hometown player, once he's won; the night's bids in the morning
- Auction room: the list and "Since you were last here" catch up after a miss
- Auction room: players up by position, and in another order
- The models: five changes, yes or no, on one page (with a PDF)
- Auction alerts: about an hour left on a player you're after
- Plan: the owner's list of December 23, evening
- Review notes: what is too much and too little, page by page (a plan, nothing built)
- Two devices check: the glance looks for a player on the team's list
- Auction room: "Since you were last here" after a backup is put back
- Auction alerts: quiet hours, for each team
- A notice from the commissioner on top of the site
- What changed in the rules, and when
- The league's own dates in the calendars and on the Weekly Calendar
- New to this team? on the Team Hub
- Easier to find: the Google Sheet formulas and what became of a trade
- New to this team?: the graduation limit said once, shorter lines
- Test night check: the same case every time
- The Commissioner page on a phone: Pause in reach, one tap to each part
- Player page: the "Plays like" list is gone
- Trade Values: a 30 days column instead of the Everyone table of Market Movers
- Breakout Watch: one list; "Ahead of the development curve" is gone
- Auction room: hide a player who's up from your own list
- Auction room: a switch to always ask before a bid
- Hot & Cold: "Do streaks carry on?" is one sentence, and Everyone is a closed card
- Lines & Ice Time: "Free agents moving up" is gone
- Auction: a reminder for nominations nobody uses, off unless it's switched on
- Build notes: two more things tried for speed, and what the Dashboard's first draw is made of
- Auction evening check: the Reports part is a card inside its box
- One page in the menu, one row of buttons: pages that answer the same question share both. First: Settings & Alerts, Rules & Methods
- Auction room: Results is one page: who won whom, how it went, every bid
- Referee: a download with a player sold, given back and then kept is read right
- Auction alerts check: the reminder before the last players is told once, not at every bid after it
- Auction checks: the alerts' names, the Reports part, the spot after a pause
- Auction: a reminder for nominations nobody uses, off unless it's switched on
- Auction room: browser checks for the new switches, and plainer words
- Auction room: the menu shows what there is a use for now
- Board for a TV, once the auction is over: the biggest sales, and what every team won and has left
- Where did it go? leaves out the auction room's pages: the old site had none
- What's New and the plan: tonight's additions; fewer pages is under way
- Auction room: browser checks for the new switches, plainer words, the reminder only where it's set
- Flows check: the Playoff Race's table is waited for before it is sorted
- Auction alerts check: the last players' time reaches a manager who only gets email
- Google Sheet formula: a quotation mark in a team's name
- Auction guide: what the board shows at the end
- The auction room for the league's commissioner: text, steps and checks (pictures follow)
- speed_check: limits for the five heaviest pages follow their new times
- Where did it go? leaves out the auction room's pages: the old site had none
- Auction room: the menu shows what there is a use for now
- Hosting rehearsal: a room that noticed the restart late has time to come back, and the check knows the new wording
- The league's year on Start Here, the next date on the Dashboard; a shorter Start Here, and My Page in the menu once there is one
- Make room, on Contracts & Cap: the cheapest ways to free an amount of cap space
- Call him up or keep him down, with the prospects
- Your picks, on top of the Draft Center
- Search: a page's whole name, or the one it had, comes before an answer
- Trade Values: What moved and Past trades are buttons on it
- Standings: This week's race and Playoff odds are buttons on it
- Power Rankings: Contention Windows joins as This year or later
- Category Insights: one row of buttons; what the numbers go by is a list
- League History: This season, Records, Rivalries and Report cards in one row
- Make room: its checks load it for the IR card and measure the phone's width in the page
- check_season loads the Make room file before the page that links to it
- Three days check: the engine beside the server gives each move its own time too
- Category Insights: the texts say what the list says
- Joined pages: names, links and places that still thought of them as pages of their own
- Auction room: texts that send people to the TV board say where its button is
- Schedule: one page with five buttons (Weekly Calendar, Schedule Tools and Season Grid)
- Free Agents: one page, for next week (the Pickup Planner) or for good
- Players: one page, with Best so far (the Player Rater) and Compare
- Buy or Sell: one page (Hot & Cold, Buy Low / Sell High, Breakout Watch)
- Injuries & Lines: one page (Injuries & Depth, Lines & Ice Time)
- Weekly Matchup: a link to all the meetings of the two teams
- Notes: what the pages of This Week and Players are called now
- Search and news for the league's year
- Call him up or keep him down: no day that is over, whole dates, and the playoffs
- Auction: the nomination reminder names only the teams it got to
- Auction room: "Went to other teams" has the players your max never bid on
- Make room and the call-ups: facts in one piece, and the season choice fits a phone
- Prospects: the Prospect Radar and Prospects & MNR are one page with one row of buttons
- Draft Center: five buttons instead of seven
- Contracts & Cap: without the salary chart, the option calculator closed, one answer on low-value graduates
- Team Hub: what age does to your veterans, in a closed card, and no second chart of the playoff odds
- Buy or Sell: "sell high" is only said of your own players
- Report cards: the shared picture and the browser title use the button's name
- Auction: the reminder's message is one line again (two versions met in a merge)
- Call him up or keep him down: no day that is over, whole dates, and the playoffs
- Make room and Your picks: words in the summer, given-up categories, the average place
- The names pages have now, in the texts and documents; "Where did it go?" and the search have the old ones
- The commissioner's PDF: the room's new menu, the reminder as a question, all lengths of question 21, how it was checked
- The league's guide, new: eight pages by what somebody wants to do, with the thing to tap ringed (text and scripts; the pictures follow)
- Search: the old names of a page's buttons find the button ("goalie planner", "NHL standings")
- Check of the documents: question 21's prices come from the settings
- Morning report for December 24, and the plan's lines on the shorter menu
- Row of buttons: an arrow while there are more of them than fit (a phone)
- Prospects: every star says whose it is, headings in order, team names in the CSV; three checks know the joined pages
- Auction quick guide: one position only, hide a player, always ask, an hour left, quiet hours, Results' three buttons
- Draft Center: its five buttons are in the row under the tabs, like every other page's
- Search: the new cards are found by what somebody would type (make room, call up, send down, my picks)
- Make room: the season "2026-27, IR back" fits a phone
- Checks: the Dashboard's doesn't depend on what happened yesterday; an old name may open a joined page
- Prospect Radar: a re-score keeps to this season's nights and is saved when its time runs out
- Plan: the shorter site is on staging
- The commissioner's PDF: nothing runs over a page's foot, the QR code shows, the questions count from 1; pdf.js stops on both
- Contract calls: each button says the player's name to a screen reader
- Draft Center: the mock draft is on the first screen again; the star column has a name; the agree check knows which tables are gone
- A page's own row of buttons says when it goes on past the side of a phone
- Nightly: the Google Sheet files are checked every night, and the league's facts as a line in the run
- Going live: the guide goes to the group chat, not a film; rehearsed again with the shorter menu
- The league's guide: page 1 works alone, what stays in Fantrax, and the new tools (Make room, Call him up, Your picks)
- The commissioner's PDF, final: every step walked again on the built pages, pictures from today's room
- Make room: no "are injured and could go to an IR slot" when nobody could
- Search: an old page's name finds the button that took its place
- League guide: "Draft day" is a button of the row now, not one on the page
- Free Agents, For next week: the best two and the one who would go, side by side in one tap
- Agreement check: reads What moved's lists and Hot & Cold's closed table
- This week's race: the tables stay while a new score is worked in
- The goalies' table on Hot & cold stays when its saved view is deleted; the referee keeps the maxes after a refused contract call
- Auction, Commissioner on a phone: the row of buttons shows that it goes on
- Table settings check: waits for the browser's scroll message and for a late column
- The league's year: a link's arrow stays with its words
- Older phones: a result's week wraps under its margin instead of running off the screen
- The league's guide: every page fits, pictures end between two lines
- Practice auction, Results: the sales are made up and Fantrax stays as it is, said on top
- Plan: until Saturday 2 PM (section 31)
- Practice auction, Commissioner: no warning about the players up it chose itself
- Practice auction: it stands still while you're away, and one button goes on
- Commissioner's manual: PDFs first, films as an extra; the auction page names the commissioner's PDF
- The practice auction's own link opens that card alone
- Auction, Nominate: "Yours" lists your own free agents, and the search finds the team that had a player
- Aging curves: your veterans are on the Team Hub only; the guide's names for a card; ticks in the plan
- Stars: a page starred is lit by its long address too (rules?view=rules)
- Search: minors, graduate and draft position find the cards that answer them
- Check of old addresses: the guide may name a page's own button (Contracts & Cap: Make room)
- Phone: a link of its own in a line is tall enough for a thumb
- Saved views: Normal and a deleted view stay on the goalies' tables of Hot & cold
- The commissioner's PDF, after a first reader: RFAs of the two auctions side by side, who does what on a test evening, fewer questions
- Morning report: the commissioner's PDF was walked by an outsider
- Plan log, December 24, 03:50
- check_docs knows the commissioner's PDF
- The league's year at 200% text: one column
- Auction room: two teams can trade while the auction is on (rule and engine)
- Random auctions make trades and take them back
- The league's guide as a PDF, rebuilt from the new site: 8 pages, by job
- The league's guide: what the colors on the first page mean, and a smaller file (2.6 MB)
- Test night check: the sale it enters never goes to the phone's own team
- The commissioner's PDF: Yours, Go on and the bid history in the steps, and in the walk that checks them
- Auction checks: a refused undo keeps a longer clock, last players' time after opening early by hand, the clock's next stop, a restore's version
- Auction's referee knows trades while the auction is on; two gaps in the text closed
- Trades: one can't be taken back when the player's sale isn't the one that was traded
- Auction section of the menu: until somebody signs in or starts a practice, only Practice & sign in and My plan
- What's new and "Where did it go?" call every page by its name of today
- Old page names in hints, buttons and widgets, and a widget's link to the standings race
- No empty lists for a team without minor leaguers, without a player to sit or with one contract call
- Every button of a joined page says in its first sentence what it answers
- Auction's referee check: trades worked out by hand, random auctions with trades, planted faults
- Docs: the names of the menu as it is now
- The commissioner's PDF: page 4 says who does what, the pages fit again, pictures from the room with Yours and Go on
- Unused DP.KIND removed
- mutate.js: the auction's faults run against the server check again (it needs its own copy of the site)
- Auction's referee reads the record "Keep this auction" makes again
- Auction room on a phone: the row of filters shows that it goes on
- Draft Center, News: what the headlines are about is said once
- The picture for the group chat: no second edge inside the tiles
- Morning report: second edition of the commissioner's PDF
- Auction room: Enter a trade, one closed line on the Commissioner page
- Trades: both teams are told in their alerts, and the server, file and security checks have some
- Tables on a phone: the heading that stays has each name over its own numbers
- Rivalries: says it starts with this season, and what all-play is
- Past trades: one season's, and the biggest first
- The auction's round trip has a trade in it
- Auction, number boxes: the first tap takes all of what's in one, so typing replaces it
- Auction, Nominate: the filters stay in one row with "Yours", on phones and in the laptop's side column
- Results, "Enter on Fantrax": players bought here and contracts kept in a call are counted apart
- Auction room: six things from the walk through the commissioner's PDF
- Joined pages check: 'auction' runs the auction's section alone
- Auction guides: a trade during the auction, Yours, bought and kept players counted apart
- Trade pages check: the new lines stand before part 6, not inside it
- Auction's referee: a hometown team set by hand is marked on the player in the record too
- Enter a trade on a phone: each team's name stands over its own numbers
- Check of old addresses: a list's choice counts as its words in Firefox too
- Plan: where section 31 stands
- The menu's last section is "Rules & help"; Settings & Alerts stands in it once
- Market Movers: a re-score takes the kept nights only, the newest first, and is saved when its time runs out
- A call-up's two numbers say which is which: the whole change, and his part of it
- Cap space tile: today and with the IR players back; every tile opens the page behind its number
- Players: one list to choose from, and the best contracts with salary, worth and surplus side by side on a phone
- Draft Picks: your card has each pick's worth and the way to who might be there
- "Show all" puts the keyboard on the first row that came
- Offseason: what each player who leaves would cost to win back, with your hometown discount
- Next week's best adds show the salary, the lock reminder says when it comes, and "next" is on the next date
- Notes and checks for the fifteen errands
- Phone: a team's badge and name in a table keep their space (Draft Picks, who gets the top picks)
- Build notes: the fifteen errands
- Practice check: reads the market, the board, how it went and every bid for file names too
- Hot & cold: the number each list goes by comes first, and your own coldest
- Category ranks: the weeks still to come, as the pages say, and which is which
- Players: says why Trade Values has other numbers for the same player
- Auction room: a player let go and then taken out of the pool stays out when HQ's changes come in
- Auction's referee: whoever was taken out of the pool stays out through HQ's changes, his call made or not; three more settled auctions
- Nominate: the filter row stays one row at 360 px in Firefox too
- Commissioner's PDF and quick guide: pictures and words of today's room
- Commissioner's PDF notes: when page 1's count was made
- hub_check: waits for the opened star's cards on a busy machine
- Your categories check: the Team Hub sentence has new words
- Server check: a trade in a backup stands again once the backup is put back
- A window closed while another step back was on its way left the page; the auction room waits for the players' names
- Auction server: --verify says by its exit code whether the record is wrong or a team is over
- Team Hub without the Fantrax short name in its heading; the picture of two teams side by side is called Head to head
- Auction test: the computer's teams nominate when it's their turn
- Auction room: five wordings a commissioner tripped over in a test evening
- Enter a trade: over a later season's cap is said in words before the button
- Commissioner's PDF: page 1 counts the made-up auctions with trades in them
- The league's guide, second edition: pictures of the final screens
- The picture for the group chat, from the final screens: Make cap space is the fourth tile
- Today's site and the new one, side by side, from the final screens
- Before and after: the note it names, by its words
- Plan: where the run stands, December 24, 05:10 UTC
- Test night check: starting over never touches a real auction, not with a setup file left behind, and a start time gone by is off
- A shorter CLAUDE.md, as a proposal for after the switch
- Dashboard: when the lineups lock is said once
- Plan: planted faults, where they stand
- Player page: the scoring chart as wide as its card on a small laptop
- Morning report: words to send with the commissioner's PDF
- A table keeps the order you gave it when a late column or a new score draws it again
- How it went stays in the menu once the site keeps a finished auction
- The practice auction waits while another page of the site is open too
- A cap sheet left open doesn't undo a trade entered meanwhile
- Odds history: a week that is over counts with its result, also while Fantrax's table is behind
- Live scoreboard check: a week worked out by hand, every state of a game, finished weeks and days, the next puck drop, starting the next run
- Fantrax check: a snapshot, the changes between two and the nightly sync written out by hand
- Notes and plan: the odds of a night on which Fantrax is a week behind
- The last regular week and after: no "weeks still to come", no "first clinch"
- Best this week: its lists work when the team has nobody to play
- Weekly scores: a week isn't counted from an NHL report that came back empty
- Live scoreboard check: feeds that answer nonsense, lineups kept from before, Sunday night, a matinee before the evening's games
- Notes on mutate_py.py; the live scoreboard check: no lineups from anywhere, a bare boxscore, records from before Cor was counted
- Availability: a week that has just begun no longer halves the evidence of teams that haven't played in it
- flows_check: a heading of The line is found and pressed in one go
- Test night: a second start shows the link again, and a test started again waits for everybody
- The Weekly and Power Rankings: sentences that don't fit the event beside them
- Buy or Sell shows the real last 14 days; Free Agents names only real weaknesses
- Auction room: a test night's new address, without a password and without a warning
- Auction room: open spots 0 stops a team bidding, as the commissioner's guide says
- Auction room: the commissioner sees what each team can bid when bidding or nominating for it
- Auction room: My team lists its trades, who came and who went
- Auction cap sheet: how much of each season's contracts is only projected
- Auction bad-days check: the last 300 backups are kept, the oldest go first
- Auction trades: taking one back names every season whose money changes
- Fantrax check: a league of 99 and of 100, an answer that isn't matchup scores
- Teams & cap: a team over its cap is red and says so
- Refused bids: the commissioner's own bids for a team are in the list, marked
- Start the test over: "Things to try" and the problems ticked off start again too
- Auction room: "Rats' turn", a message above the last-10-seconds line, a plain "Do it anyway" button
- The Weekly: best-placed pairing, wire to wire by the days played, and "an 8% chance"
- Test night guide: each step says what you see, and what to do when it stops
- Safari: a long choice no longer moves the Commissioner page sideways; the test-night check waits for the screen
- Big-buttons check: the limits in "Put a player up for a team" too
- A day-to-day player to start says so, with one meaning per number; the emails call a coin flip what the preview does
- Data build checks: contracts, dead cap, picks, trades, traded cap space, rosters and availability worked out by hand
- Plan: where the run stands, December 24, 05:45 UTC
- The cap tile says $113.5M, not $114M, once that is the cap
- Test night: the setup link clicked again says the test is there already
- The Dynasty power tile opens a table that has it, in September too
- Trade check: a name two merged branches both used
- Checks: two runs on one machine never share a port; the reminder check waits for its button; one name used by two branches
- Trade check: a name two merged branches both used
- Auction room: a sign-in goes to a new test address only from a test, and only to the same test
- A trade that got no answer but got through empties its form
- Morning report: the odds fix on the live site
- The models: a sixth change, yes or no (a week just begun), with its switch and its note on What moved
- Player page and Trade Deadline: no number said twice, "weakest categories" as many as there are
- Plan: states of section 31, the last walk through the final version
- Trade Machine, in short: category wins that hardly count for a team are called that; the news names the Tuesday fix
- Report cards: nobody "got away" over 0.2 points of value
- The lock message says what a drop costs in dead cap, as the Team Hub does
- Python checks: scores published on every change and again after a failure, one refresh a night, used picks from last season's log, a sheet pasted a season off
- Notes: a week isn't counted from an empty NHL report
- Contracts & Cap says what is left with the IR players back
- Goalie of the week: the best in the four goalie categories, two games at least
- Six sentences the reader doubted: a lane, the noise, best pickups, lineup WAR, two lenses
- Data build check: same contract or not, teams by an old name, a swap plus a one-way leg, no game logs yet
- Morning report: page one fits again
- The Weekly's preview: a team without an edge has "none"; its closest categories are the swing ones, named right after
- Plan: planted faults done, the commissioner's walk under way
- docs/README.md: which document is for whom, and when
- Small doubles: the injury badge's two shares, the report card's letters, a player's 7 seasons
- Plan: the reviewer's part done, two new items
- Season check: the preview's side without an edge reads "none" since 8d099b5e
- Auction checks in Safari's and Firefox's engines: one Chromium-only setting, cards counted before they were drawn, a room read before it was there
- Odds noise: the comment says how many deals it was measured on (six)
- Live scoreboard: an NHL report that comes back empty mid-week is asked for again, the last complete numbers stay, and the page says what is missing
- Live scoreboard: days with a missing report aren't called exact
- Auction room: each change costs a phone less than half the work
- News: the six oldest of the first file go with the older ones, and a check that says when it is time again
- Auction guard check: the reminder step repeats until its message is there
- Plan: log of 06:25
- Plan: the log entry's time
- One category: the order can be read from the number a phone shows
- The hidden app's shared league: a device that joined could stay on "connecting"
- The hidden app's note: what check_shared.js failed on
- Checks: a port something still listens on is passed over, and the bad-network check says when another server answered
- The undo question names the team whose bid it was
- On a phone "Enter on Fantrax" shows the years, and a bid's history its last column
- The practice auction opened from Contract calls goes to the room
- The Commissioner page on a phone has "Top" beside Pause, and a sale says who went where
- Small counts in the auction room that were wrong
- Auction evening check: the end and the phone's message are two lines, with what the phone had
- Docs: Top beside Pause on the Commissioner page
- hub_check: a browser that loses everything is told apart from a page that loses its layout
- Ice time: underused scorers are a record, the points don't usually follow
- Soak check: a room's work is counted, not timed by the clock
- Notes: the auction room on a slow phone; a pointer that led nowhere
- The commissioner's PDF: what a tester with only the PDF asked (if it breaks, what a skipped question means, dates), and fifteen minutes, not ten
- Live scoreboard: a Fantrax answer about the bench that can't be read leaves the bench out, and doesn't stop the scores
- Auction: a leader whose limit a trade put below his bid is told his max can't go higher
- The commissioner's PDF is built by a team's code: the list of teams now shows each one's limit
- Auction pages: who is level is named, and five sentences say what their number is
- The commissioner's PDF, second edition: if the room breaks, what a skipped question means, mistyped bids, dates to settle, fifteen minutes
- The preview's playoff odds are the preview's own
- Going live: one sentence for the yes, and a refused push scores the histories again
- The yes: the same sentence everywhere, and what the preview can't show
- Work summary: 23 auction questions, two pages left to drop, a menu of eight parts
- Playoffs: one chance for a matchup in the bracket and in the table under it; between rounds the Dashboard names the next one
- Tiles: every number stands on the page and the spot it opens, and a check that reads them all
- Season check: how many trades Make room finds is the night's doing
- Round-trip check: a quick machine told to slow down isn't a fault; plan and report
- Trade Deadline: a bubble team nearly sure of the playoffs isn't told to pick a lane
- Settings: the red number of My team no longer lands at the top of the page
- Preview: odds before and after a trade come from the same simulation
- Going live: the check for old histories has its test, and needs no node
- Elo & Luck's old address says where the Elo ratings went too
- Lineup check: the cap before the moves and the cap after them are told apart
- The preview shows its own season odds and histories, worked out at each deploy with its own formulas
- Trade Finder: a goalie "to win more this season" is one who helps this season
- Histories scored with today's formulas; the models' page as a PDF again; the World Juniors card as a patch for the live site; plan and report
- The tab over Contracts & Cap has the page's name
- Take back the preview's exception for the saved season simulation
- Search box on a phone: its word is whole again ("Searc", "Jump to.")
- The guide says where to send a screenshot, like the message for the chat; log entry
- One category: its two tables fit beside each other on a laptop
- Dashboard: this week's score stands right under the title; the first-page check waits until the odds are in
- Dashboard: a day-to-day player to start is named as one who has to be back
- Dashboard: between playoff rounds the title's line says the final score and which round is next
- The review of the new site is one page now; every page's story is in docs/wip/staging-pages.md
- No page's text names a page that is gone any more, and a check keeps it so; "frees no cap" instead of $0.00M
- Auction room: bids the commissioner enters in a closed night are answered in the order they came in
- Team Hub: a team with no lineup set on Fantrax gets its page again
- Live scoreboard: the NHL's main skater report coming back empty is caught like the others
- A team without players opens again, and One category's tables fit in GitHub's wider letters too
- Before-and-after PDF: points to the one-page review
- A bid is 8 KB on a phone instead of 73: the auction room leaves out what the phone has
- Dashboard: the two teams of the playoff final read "season over" after it too
- Team Hub: when the lineups lock is said once
- This week's race asks why a lower team has better odds, and Standings answers it
- My Page: two blocks named after what they show, not after pages that are gone
- Live Scoreboard and Trade Machine stay the same page when they change their own address
- On a phone: an arrow says a value rose or fell, and injuries say what hurts without a swipe
- Contracts & Cap: once the season is over it starts with the next one
- Auction room: "Went to other teams" has a max bid set on the team's other device
- Auction room: a commissioner on a new device is told where the Commissioner page is
- Auction room: everybody a team dropped this season is in the pool, whatever he's worth
- Favorites: two buttons of one page say which is which
- Prospects, stock watch: a move that came from a few more or fewer expected games says so
- Alerts: a message the day before one of the league's dates, for whoever asks for it
- Auction room: "Went to other teams" reads the sales' own word on who had a max (the page's part)
- Auction alerts: one lost because the server stopped goes out at the next start, once
- Two tabs with two teams: the other one says so and offers to go along
- Trade Finder: half of its suggestions have a draft pick in them, as 25 of this league's 28 trades did
- Plan: progress at 08:45 UTC
- Dashboard: the score under the title says when its lineups are estimated
- Trade Finder, "Trade away": a player plus one of the team's picks is a possible return, this league's most common trade
- Auction alerts: a player a team hides from its list brings it no alerts either
- Auction alerts: quiet hours say what they cost before they're switched on, and who would go in them
- Auction alerts: the check that a hidden player brings none, and brings them again after a star or a bid
- Trade Finder, "Trade away" and "Acquire": returns this league's own trades call uneven are left out, or say so
- Alerts: the message about a league date can't go out twice
- Pick your team: with the browser's text at 200% the names stay on a phone's screen
- Trade Finder: Open and what a deal does for both sides are on a phone's screen; tiles check reads chosen teams in every browser
- Draft Picks says what our own trades paid for one; one wording for a week's state; missing NHL numbers are said on the Dashboard and My Page too
- Plan log: the Trade Finder by the league's own trades, what the fresh reader found
- A phone's keyboard: a question's buttons and the message go above it by measuring them, not by the window's height
- League guide: the Trade Finder goes by our own trades
- Past trades: what each team got and gave in picks and cap space, and whom it deals with most
- Review list: who trades with whom is back, as a column of Past trades
- Trade Finder: how often you've dealt with each team, or that it has never traded
- Auction room, after a whole test auction by eye: bid buttons above the keyboard, cards that keep their height, Sales in sight
- What needs me today: what can't wait comes first
- Plan: four more rows
- Plan log in order again, newest first
- Commissioner page: the cards in a stack stand as far apart as everywhere else
- Research: a skater's games next season, asked in the middle of this one
- League Feed: other teams' line changes fold into one line a day; Open whole on the narrowest phones
- Dynasty values: one missed game no longer moves the next six seasons
- The Dashboard shows sooner: two lines no longer hold it up; speed_check counts the lowest of three loads
- Trade pages: one price for a player everywhere, and what our trades paid next to it on the same scale
- One best lineup for the week to set, on every page: the one the Team Hub says to set
- Model Scorecard: the call it keeps for the next lock is the one the pages show now
- A table that no longer fits gets its scroll box back at the next frame; pickup notes wrap on a phone
- Free Agents: the cap after a pickup also says what is left with the IR players back
- Trade Finder: no deal that gives a healthy player for nothing but injured ones
- Strong and weak categories go by the rest of the season on every page, and say so
- What needs me today: a graduating player's line names the lock to act by
- Offseason: a call that costs more than winning the player back says so in words, for every kind of call
- Auction: the rules can be read before signing in; "set up already" stays when newer rosters arrive
- Build notes: the two of w-fast that didn't merge by themselves
- Plan: rows and log of the night's last hours
- Leaving a model change out: 1, 2 and 7 go with one line each, and no page says they are in
- Past trades and Compare: our own trades' prices on the same scale as Trade Values, and in plain words
- Plan: random tapping in the auction room
- Team Hub, Season: the category profile only on Strategy, and only the regrets that flipped a week
- Team Hub: what needs you today whole on This week and one line elsewhere, your own six tiles as plain numbers
- Weekly Matchup: one chance to win up front, both best lineups; the others and the likely scores on a tap
- Playoff odds: who is settled, and the points for it, from the first week in which anything can be settled
- Prospects, Graduation: the ones with no NHL games in sight behind one line
- Rules & methods: 68 chapters in nine groups, closed, and each page's "methods" link opens its own chapter
- Free Agents: the season WAR under Columns, and plain names for the columns
- Signing Sim: the free agents with a projection in the list, the others by name
- Texts for the chat: power rankings a line a team, the week preview two a matchup
- Dashboard of a team that is out of it: its two best picks of the next draft instead of its playoff odds
- Build notes: what a league veteran found too much, and where it stands now
- Plainer words: "Site's pick (★)", "Prospect value", "cheaper to win back at auction"
- Staging's value history and season simulation scored with the engine as it is now; the agreement check's count for category ranks
- All seven model changes measured together, and the owner's pages say seven
- Try a lineup's check measures against the same best lineup as every page
- Merge: one answer where two pages said two things, and a warning when injured players coming back put a team over the cap
- Build notes for the shorter pages; the flows check reads the trade summary's new row names; the summary's PDF builder kept with its source
- Plan: a second reader for the auction's changes, a second tester for the models
- Free Agents: whoever is signed during the season is free again in the summer, and the page says so instead of putting "a future" first
- Plan: log; the matchup check waits for the finished answer
- Morning report: shorter first page
- Wider lineup boxes on a laptop (no more "Matthew…"), and contract and salary on one line in Trade Values
- Team Hub before the auction: your own tiles keep their explanations
- Trade Machine: what this league pays, in the same terms as Trade Values (a pick 2.2 times the model's price, not 4)
- Draft Center: a pick stands at the same place as on Draft Picks and the Dashboard (its average, "About 1.10")
- Decisions: "Site's pick", as on the roster planner
- World Juniors and the methods: dates written like everywhere else ("Dec 23")
- Team Hub: "the site's pick" on a contract call, as on the planner
- Auction alerts: a restart looks from the last look, so nothing is told twice
- Auction alerts: one still on its way at a stop keeps its number, and goes out only if it holds
- Weekly Matchup: "The chance with other lineups" only when there is another one to tell
- Auction server: signing out is written down at once, so a restart doesn't undo it
- Team Hub: the Season and Strategy views stand still while they fill in
- Second opinion on the seven model changes
- Model audit: exact counts for the playoff odds and the injury row
- Models, yes or no: corrected after the second tester's run
- Tables: one clean line under each row, also under the name column
- A trade shows the hour Fantrax has it: feed, Past trades, players' pages
- Plan: the models' second test is in, a trade the hour it is made, two more reads
- Auction rules, signed out: the heading no longer says they are the ones in force
- "In the mix" instead of "Bubble" for a team between contender and out of it
- speed_check waits until a fresh load is complete; three checks no longer depend on the day or the machine
- Team Hub: the Season and Strategy views no longer jump while they fill in
- Morning report: the models' second test
- Rescore staging's stored values with the present engine (texts only)
- Trade Finder: a deal that is better later also says what it does this season
- Dashboard: the line about the next league date opens that date's own page
- Plan log: a real trade, the models' second test
- Methods page: "in the mix" for the Trade Deadline's status too
- Auction room: before a sale goes, the commissioner reads if its team would be short
- Auction sums check: a wrong salary, wrong years, an unknown team, nominations under zero
- "Since your last visit" doesn't tell the same trade twice
- Plan: news told once, trade alerts as an idea
- Build notes: Trade strategy keeps 70% of the screen's height, as the code says
- Team Hub, Strategy: a team nearly sure of the playoffs gets small upgrades, not whom to sell
- Team Hub, Strategy: the sell list names the buyer that really gains most, and every contract that ends this season
- Auction room: a star or a hidden player is no longer lost on a reload or with no signal
- Report a problem, opened on the auction's Results, reaches the commissioner
- A long link in an announcement no longer makes every page wider than the phone
- Team Hub, Roster: the first player is on a phone's first screen; tests that failed only on GitHub
- Past trades: the older ones are drawn when they're asked for
- Practice auction: "the computer" instead of bots, and it says to press Go on
- Auction room: a pause tells the commissioner on every page where Resume is
- Auction clocks on a laptop: the first box is ready to type in
- Commissioner page: a reason is optional, and the Teams box says how a dropped player is entered
- Practice auction: a second round starts from the team you played last
- Checks follow: the Roster view's order, cap space alone in the activity card, the older trades at a click
- Team Hub, Strategy: a team out of the race is no buyer, and cap room alone is no fit
- auction_recap_check.js: today's real trades stay out of its made-up auction
- How it went: a player's card opened while the example is being made no longer takes the example away
- Plan: the auction's second reader is done, the second veteran has read
- Practice check: the clocks box is ready to type in, a paused room links to Resume
- Commissioner's PDF: today's pictures, reading along on one phone, ↑ Top, who sees a max, what it costs, drops while it runs
- Trade Finder: a player to get stands there at his best price
- auction_monkey_check.js: six people tapping at random through a running auction
- Commissioner's PDF: page 1 shows the room without a box half over it
- Checks: the facts check opens the older trades too; the referee knows a sale made by hand before the player's contract call
- Plan: the commissioner's PDF was followed, four more rows
- Two boxes closed one after the other on a slow phone no longer leave the page
- Staging's own scores on today's data
- Plan: the day after the trade; the names check knows History
- Morning report: the PDF was followed, the trade is on the live site
- Strategy: a team on the edge gets a plain lean with its reason, and rows of four short lines on a phone
- Auction: why $0.1M more is kept back, in plain words
- Strategy: a player who needs money back stays on four lines on a phone
- A locked week shows the lineup that locked, and a lineup a trade left too long is said so
- Build notes: the lean of a team on the edge
- Cap sheet on a phone: "On the books" is on the screen too
- Commissioner page on a laptop: the buttons to each part stay in sight, with ↑ Top
- A link to the badges shows them first, so nothing pushes them down
- Commissioner's PDF: who could look up a private max, and which unowned players are in
- Tables name their rows and say what a search leaves
- Scoreboard: who is ahead in a category is said, not only green
- Weekly Matchup by ear: each category is a sentence, a starter taken out is said
- Trade Machine says what each change does to the deal
- The search box gives the keyboard back where it was called from
- Auction room by ear: buttons say on whom, the players up are headings
- What needs me today: a team out of the race is told whom it could sell before the deadline
- The row names' function stands where it belongs
- By ear: the phone's menu, the colors button, folded cards' headings
- ear_check: the main errands by ear alone, and notes
- Make room: no "$0.05M more", and an IR slot before a Minors slot Fantrax may refuse
- Lineup check: after a trade it names everybody who has to leave an Active slot
- IR: nobody is told to go to an IR slot when all three are taken
- The Dashboard draws without the trade pages' code again; the lean comes in when it is there
- Build notes: the site by ear
- A choice made after a reload with a box open outlives the next box
- Staging's own scores on today's data
- Notes and the morning report's text
- Matchup odds read out in the words used everywhere
- Agreement check: reads the opponent on the Dashboard and the title odds in the Strategy sentence again
- Plan: progress
- Team letters over a column are said as the team's name
- Auction room: the line under a bid field is read once, not with every bid
- Work summary's source: a short one and a log
- What needs me today was missing on the Dashboard for teams with players to sell or over the cap
- Docs' index: the work log
- One of a thing is one: trades, veterans, prospects, headlines and players too many
- Names check: the first page asks before it uses code that comes later
- The sample reminder on the Alerts page no longer says "projects 7.6 (optimal 7.6)"
- In the regular season's last week: "the one week left", not "none of the 1 weeks left"
- Call-ups: an injured player on the bench makes room only while an IR slot is open
- Prospects: after a switch of teams the table shows the new team's players, not the last team's
- A cap sheet and the sell rows fit a narrow phone with a wide font; two checks don't mind a real trade or a slow WebKit
- Plan: progress
- Docs check: no PDF links to the folder it was built in; the work summary's builder gives such links their address
- A player on or off IR since the nightly update: the cap space on the page is the new one
- live_fx_check: a real trade of the last hours no longer fails the made-up one
- After Week 1 of a season: "1 week", not "1 weeks", in seven places
- A table's number of rows isn't read out over a card opened meanwhile
- Dashboard: the picks tile says how many more picks there are
- The auction's second rule book plays on from a backup as the server does
- Auction room: an undo on a full roster can't use up what a team keeps for a hometown player either
- Trade ideas: nobody who came by trade days ago, and one rule for whom a team is built around
- agree_check reads the Dashboard's opponent again ("Next: Week 14 vs …" has no dot before it)
- Auction room: of two equal maxes the first still leads once its team takes it off
- Merge: of two equal maxes the first still leads once its team takes it off
- Notes: who came by trade days ago, and whom a team is built around
- auction_monkey_check.js: more bids and maxes, trades and corrected sales among the taps
- Histories scored again with the call-up rule that knows the IR limit
- Plan: what is done, what is open
- The auction server and the data build refuse an option they don't know, and --help only prints; the two-tabs check waits for its note
- Auction room: the keyboard stays where it was after a bid, a call or a pause
- Auction room: a screen reader hears a pause once, and whose turn it is
- Commissioner page: each button says which player or team it is for
- Auction room by ear: that you lead, that your max held, how many a search finds
- Contract calls: a call says the cap space and open spots it leaves
- ear_check: a real auction by ear, on a phone with a server, and notes
- GitHub's checks: every run ends by itself in time and names what it didn't get to
- Trade Machine: the ✕ buttons and the messages name the player again
- go_live.sh switch stops when the histories weren't scored with the new formulas
- A tab left open over midnight: the draft board's 30 days count from today, the Radar reads the latest send-downs
- One of a thing is one: "NYR's last game", "1 game", "1 trade", "the one prospect of ..."
- quick_check: "1 games" on pages with one of everything; a browser that loses everything it kept is told apart from the page
- check_warm.js: a tab left open says what a fresh start says
- Auction room: a leader keeps its place at the price when a max was as high as its bid
- Auction room: ended during a pause, nobody reads "running again"
- Auction server: --help names every option, and a check keeps the list complete
- The pages that read the season odds wait for them instead of standing still after a live roster change
- quick_check: names check_names knows
- ear_check: both devices open their page at once
- Draft Picks says on a phone where the squares are; the mock draft says where a pick lands on average; quieter subtitles
- auction_monkey_check.js: a team's money left is no leaked max when the sum is right
- GO_LIVE: the auction set-up's addresses, later
- Plan and notes: the auction room's last review, by ear, the speed after a live change
- Morning report: the day's newest
- Morning report on one page again
- Plan: the list for the owner's yes, as it is today
- Each of the seven model changes can be left out with one line, and a check tries the four in the engine
- A call-up from IR: "clear cap first" counts the injured player who takes his slot
- My Page, next week's ranges: the opponent's column is said by name too
- Auction room: a phone that hears the last sale, the closing words and the end at once is told first that it's over
- Nightly: a data gate whose answer can't be read leaves a note
- Notes: the build tried without model changes 1, 2 and 6
- Three more places wait for the season odds instead of standing still: Rules & Methods, the report card on a Team Hub, What if
- While the season odds are worked out again, the page on screen stays where it is, and a run that breaks off no longer blocks it
- Build notes: the odds wait on the page being read, and the cap space after a call-up
- The league's season: the weeks ahead fill in cell by cell, not by drawing the table again after every week
- GO_LIVE: any day without games; December 24 and 25 are the best two
- Plan: the owner's message of December 24, and the review's notes
- Plan: the right time
- The ways to run the auction, with and without a server; the report and the plan after the owner's message
- Notes: how fast each page opens, live, last table and new, and what is left for after the switch
- Typing while the season odds are worked out again isn't lost, and the Trade Finder's work waits for them
- Histories scored again with today's engine (numbers unchanged but for rounding)
- Auction room: a sale reopened that had settled an owed nomination takes the team's free one
- The auction's second rule book keeps a player the commissioner added when it starts from a backup
- Where the auction could run: two pages to share; the plan for now is a home PC
- Docs index: the hosting options
- The owner's folder of documents, with dates; the picture book says what happens when they say yes
- Report: the folder of documents, and the auction's home for now
- The referee knows a sale reopened "anyway"; plan: the owner's two messages
- Report: back on one page
- Twelve color schemes to choose from, each in dark and light (Settings, "Color scheme")
- Trade Machine: the result reads top down, with less said twice
- Trade Finder: who goes over the cap is a quiet line under the pieces, shorter text, the player first
- Search every team: pieces no longer touch, Open stays by the team, the long explanation folds
- Deals you're working on: Open and remove stay on the first line on a phone
- Past trades: the grade at the right of each side, league prices once per trade, a shorter legend
- Trade Deadline on a phone: status under the team's name and the price on the screen; shorter hints
- Player page, Trade market: the status stands by the team, so the worth is on the screen on a phone
- GM report cards on a phone: the record under the grade, no longer cut off
- A menu each person can change, four schemes for color blindness and high contrast, and colors of one's own
- quick_check: Firefox may move a redrawn page by the line that got longer above
- Trade Machine: several pending free agents in a deal are one hometown discount line, not one each
- Color schemes: readable on tinted rows and as badges too, calmer surfaces, better steps for Light and dark; league guide names the colors and the menu
- Color schemes: softer rows and cells where a word on them couldn't be read
- Plan and notes: the owner's answers of December 24 (not live yet, gone pages stay listed, yes to the seven model changes)
- Flows check: traded cap space names its sender only in a deal of three teams or more
- Trade Machine: which way a deal leans, over the two sides' size (two contracts nobody wants pointed at the wrong team)
- Color schemes: the red badge in a yellow box on the page is readable too
- Red-green scheme, light: the yellow stays apart from the red
- Shots are projected from every try, not only the ones on goal (model change 8)
- Auction room: 3 players up per team by default, and a team with a full roster is told before the auction opens
- Color schemes: 74 more ready-made looks in three groups (colored menu, hockey, the 32 NHL clubs), and Surprise me
- Every team's share of the shot attempts is filed nightly, with February's test of goalie wins
- Player pages: a closed "Advanced" part, how his line has done and a goalie's team's share of the shots
- The models' page as a PDF on two pages again
- Auction room: a draft room on laptops and larger screens, in three columns that fill the window
- Rooms to try: the same practice auction in 13 different rooms, with things to do, answers to send and a table of everybody's
- Where the auction could run: free cloud computers added, all ways in one table, our usual 24-hour auction as the measure
- Claude's instructions, the shorter version: today's rules, where things are, the owner's answers of December 24
- Player cards in six looks, each person picks one; the rooms to try pass every check
- Auction: no estimate, projection or suggested price on any page
- Rooms to try: on a phone less stands around the room; narrower columns use short names; "Start over" draws the whole page
- Rooms to try: the choices above the rooms are easy to hit on a phone
- Auction tests: the older browser checks in the draft room
- Trade pages: one "Trade" button on a player, two cards shut on a computer too, deals worse for both teams behind "Show the rest"
- Rooms to try: a player's card opened from the bid window no longer stops the room; the random-click test names a page that hangs and leaves full screen before it resizes
- Notes: the draft room and the pool without estimates
- Trade checks: the one button, the way to offers, the deals behind "Show the rest"
- Auction: "Rooms to try" leaves the menu while an auction is open on this device
- Auction: the owner's answers of December 24 written down, three questions left for the league
- Auction: the random-tapping test waits for the draft room too
- Plan: the draft room, the rooms to try, the card looks; what comes next
- Auction: a bid sends only the player it changed, and checks for the time it adds and how fast it gets around
- Auction room on a laptop: three full rows of players at 1366x768, four at 1440x900
- Auction, how it went: names in a sentence are easy to hit on a phone
- What's changing: the preview shows the model changes; World Juniors, 90 looks, card looks, the auction's draft room
- Rooms to try open whichever of their files comes first; the check of the parts tries every order
- Auction room on a laptop: players to nominate on two lines, a pause always in sight, and a guide page about it
- Auction: a forward's points in the lists are his goals and assists, not 0
- The aging table has a style name of its own: the auction's draft room had taken it over
- Checks: a plan without the site's prices, the rooms' code in the offline check, numpy for the goalie study
- Auction: what GitHub's wider letters showed, and a card's bid button that waited for nothing
- Auction PDFs: rebuilt from the new room
- Morning report for December 25; the league guide names the 90 looks
- The commissioner's PDF: thirteen ways the room could look, on page 4
- Trades on a phone: the buttons in two rows, a finish that doesn't change says "stays"; the league guide rebuilt from today's screens
- Settings: the color schemes on the first screen of a computer, one tap away on a phone
- Going live: planned for Saturday morning; eight model changes, how to leave out the eighth, the message for the chat
- Pictures for the group chat from today's screens, no word of a price in the auction's; the page check waits for "Sizing up"
- Auction board: in its own window everything stays on the screen in every browser's letters; two checks that read a page too early
- Plan and work summary brought up to date (December 24, evening)
- Work summary: how long an auction takes, as in the commissioner's PDF
- The room's layout check says after which step a browser stopped answering
- Old and new side by side: Saturday, and the color schemes
- "Good" in blue shows at once with your own background; contract pills readable on older phones; the plain card says "in the minors" only when he is
- What a first-time reader stumbled over: deals that cost a playoff team its season, one number for an injured player, and nine smaller things
- The stat sheet says "all" for the best at his position, too
- Team Hub, Strategy: on a laptop the second list is open instead of leaving half of the card empty
- Auction room: one press bids on one player, and nothing jumps under the next one
- A cell in the table of checks
- Plan: the log at 20:50
- Rules & Methods and the notes say how the Trade Finder treats a team in the race
- The hidden app isn't drawn before its data has arrived
- "Impact by team" stays open on a computer: the owner isn't sure yet
- Rooms to try: a double tap is one bid, and what a bid says is what happened
- The hockey card is cleaned up, and it is the card everybody starts with
- Trade ideas with reasons: every team that could want a player, young stars and haul pickups last
- Graduation: "not projected to graduate this season" with the chance beside it, and no chance at more games than his club has left
- World Juniors: the first day says "Today" and the hour, not "0 days"
- Players who are out don't count as playing: Schedule, the Dashboard's line and the box on My Page
- Draft day says when the draft is and that it is a try-out until then; one place for a pick, its average, beside its place in line
- A table's floating heading stands under the Team Hub's view buttons in a narrow window with a mouse, not over them
- A small part of a stacked bar shows: $1.25M of dead cap was a gap
- An age to one decimal is never the one of the next birthday ("30.0" beside "29y")
- Rules: every category of the week with its full name, no chips that look like buttons; a salary stands in one auction band
- The league's season: the average chance beside a team is called "avg. odds", on a phone and a desk
- Compare says why its chart starts at another WAR than its table; the prospects' value has its own name on a phone; the odds tile's change is the difference of the two numbers shown
- What needs me today: the card behind "who to sell" lists the ones worth more to another team
- The tests that read the name on the open card read it on the hockey card too
- A pick's average place: the function stands with the draft pages that use it
- Contract calls: "site's pick" in the calculator as in the Offseason Planner; an age on June 30 isn't rounded up to the RFA limit
- A goalie's page: his club's shots against from the nearer end; Try a lineup says what the arrows are and that the goalie minimum counts; the chance to graduate on a prospect's page
- Team colors: a page to pick one, a message for the chat, and the answers put together
- Team colors: an unused name removed
- Build your room: the rooms to try open with 18 pieces to put together
- A player's card in pieces: "My own card"
- Notes: what three people with a phone tripped over
- Scores worked out again after the phone fixes; the hockey card's band is a layer of its own
- tables_check: "<1% chance" in a CSV isn't a tag
- Five more looks for a player's card
- The flow test finds the salary link on the hockey card
- Plan: the owner's answers of the evening, and what was built from them
- Build your room and the rooms to try: easier to read, tap and enlarge
- agree_check: how many pages show an injury tag depends on the day's players
- Tag buttons on the hockey card are 40 px high; notes on the phone visits; the Finder's test needs three plain rows, not six
- flows_check: "not projected to graduate" has its chance beside it
- Trade Finder: the player picked last time comes back, one who is probably not for sale too
- Work summary: the morning report for December 25
- Team colors: says so when today's own color is the one that looks like another team's
- A page with all player cards side by side, and "Build your own"
- Pictures of every player card for GitHub
- Trade Machine: the add list's label fits with larger text
- The 13 rooms have an address of their own now: links and documents say it, and the news has the builder and the team colors
- Before and after: the player page's line says what a tap on a name opens now
- Rooms to try: players' names on cards are tall enough to tap on a phone
- Build your room: choose how many side by side, fold the tray, one picture on a phone
- "His last seasons" on a card is the same whatever was open before
- The card builder's styles no longer reach the auction rooms
- The flow test finds the contract link on a card in its own window
- The builder in the notes, the review page and the brief; the brief has the clock's rule right
- Headings in their order on the team colors page and in the rules
- Team colors: the two group names are dark enough to read
- Team colors: the group names have a class of their own
- Why a value moved: "better prospect numbers" is only said about prospects
- "Where did it go?" lists only pages the old site had; the league's guide built from today's screens
- Review page, go-live page and the side-by-side PDF say what the player cards are now
- With a wider font nothing is cut off on the big card and in "Cost against worth"; Team colors has the heading its neighbors have
- The auction room's "turn" buttons no longer set off the player card's flip (two parts used one name for a tap); a check for it
- Plan: what is on staging, and the evening's log
- The put-away app: its league server page fits a phone
