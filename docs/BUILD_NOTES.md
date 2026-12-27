# Dynasty Puck HQ: build notes (working log)

## How to use this file

- One heading for each part of the site, its notes in the order they were written. Look for the part in the contents, or search for a file or function name.
- **The newest statement wins.** A note that was overturned says so in its first line, in bold. When a note and the code differ, the code is right: put the note right too.
- "Above", "below" and "the same day" go by the order in which the notes were written, not by this one: search for the title in quotes.
- Before you try an idea on a model, look at the table under "Tried and left out": what was tested, the result, and where it is written up.
- **A new note** goes at the bottom, under "New notes, not sorted yet": what it's about and the date as its heading, then what the next maintainer has to know.
  When it overturns an older one, put `**Replaced on <date>: see "<title>".**` under the older one's heading. Code comments point here by title, so a title
  keeps its words (`node tools/test/check_docs.js` checks that, and the links below).

## Contents

- **[1. Data in: Fantrax, the NHL and other sources](#1-data-in-fantrax-the-nhl-and-other-sources)**
  [The first decisions, data facts and sources](#the-first-decisions-data-facts-and-sources-2026-09-25) · [2026-09-26: Fantrax sync + contract rules v2](#2026-09-26-fantrax-sync--contract-rules-v2) ·
  [NHL reports, recent form, line changes and career lines](#nhl-reports-recent-form-line-changes-and-career-lines-2026-11-19-to-2026-12-11) · [Shot quality from MoneyPuck.com](#shot-quality-from-moneypuckcom-2026-12-12) ·
  [NHL roster moves](#nhl-roster-moves-2026-12-12) · [Game logs](#game-logs-2026-12-12) · [NHL standings and team stats](#nhl-standings-and-team-stats-2026-12-12) ·
  [Season totals: through yesterday, from the NHL's per-game data](#season-totals-through-yesterday-from-the-nhls-per-game-data-2026-12-12) · [Career games for this season's call-ups](#career-games-for-this-seasons-call-ups-2026-12-12) ·
  [NHL EDGE tracking data](#nhl-edge-tracking-data-2026-12-12) · [Players who changed NHL teams: schedules from the NHL's current team](#players-who-changed-nhl-teams-schedules-from-the-nhls-current-team-2026-12-12) ·
  [Starting goalies](#starting-goalies-2026-12-12) · [Official weekly scores from the Fantrax standings](#official-weekly-scores-from-the-fantrax-standings-2026-12-12) ·
  [The build's "today": the NHL game day, not the UTC date](#the-builds-today-the-nhl-game-day-not-the-utc-date-2026-12-13) · [Cor from play-by-play](#cor-from-play-by-play-2026-12-13) ·
  [Line change log fixes](#line-change-log-fixes-third-data-audit-2026-12-18) · [Fantrax answers that can't be used](#fantrax-answers-that-cant-be-used-2026-12-22-and-23) ·
  [Traded picks in fx.json](#traded-picks-in-fxjson-2026-12-23)
- **[2. The nightly run and its safety](#2-the-nightly-run-and-its-safety)**
  [Workflow hardening](#workflow-hardening-2026-11-10) · [Source check](#source-check-2026-12-11) · [End-of-night data refresh](#end-of-night-data-refresh-2026-12-11) ·
  [Nightly sanity checks that failed Dec 20-22](#nightly-sanity-checks-that-failed-dec-20-22-2026-12-22) · [The data gate](#the-data-gate-2026-12-23) ·
  [The nightly on its own from January to the summer](#the-nightly-on-its-own-from-january-to-the-summer-2026-12-23)
- **[3. The live scoreboard and the week in progress](#3-the-live-scoreboard-and-the-week-in-progress)**
  [Scoreboard and weekly history](#scoreboard-and-weekly-history-2026-11-09) · [Scheduler reality and the live session](#scheduler-reality-and-the-live-session-2026-11-10) ·
  [Live runs and fresh scores](#live-runs-and-fresh-scores-2026-11-10-and-11) · [Day by day through a week](#day-by-day-through-a-week-2026-11-20) · [live.waitHours 14 -> 20](#livewaithours-14---20-2026-12-11) ·
  [Set lineups with F/D players; the goalie minimum in the final live score](#set-lineups-with-fd-players-the-goalie-minimum-in-the-final-live-score-2026-12-12) ·
  [Tonight's lines in the live file](#tonights-lines-in-the-live-file-2026-12-13) · [Live odds: goalies in a game being played](#live-odds-goalies-in-a-game-being-played-2026-12-23)
- **[4. Projections and their backtests](#4-projections-and-their-backtests)**
  [Rest-of-season blend backtest](#rest-of-season-blend-backtest-2026-12-12) · [Goals in the rest-of-season blend](#goals-in-the-rest-of-season-blend-2026-12-12) ·
  [Opponent factors in the weekly projections](#opponent-factors-in-the-weekly-projections-2026-12-12) · [Availability backtest](#availability-backtest-2026-12-12) ·
  [Takeaways: the NHL tracking change](#takeaways-the-nhl-tracking-change-2026-12-12) · [Cor regresses](#cor-regresses-2026-12-12) · [Takeaway and Corsi projections: season weights, backtested](#takeaway-and-corsi-projections-season-weights-backtested-2026-12-12) ·
  [Shots and blocks: the projections' own level](#shots-and-blocks-the-projections-own-level-2026-12-12) · [Projection spread: every category pulled toward its average](#projection-spread-every-category-pulled-toward-its-average-2026-12-12) ·
  [Rest-of-season games: the injury list, then the long-run share](#rest-of-season-games-the-injury-list-then-the-long-run-share-2026-12-12) · [Injuries week by week](#injuries-week-by-week-2026-12-12) ·
  [Normal shooting %: a heavier pull](#normal-shooting--a-heavier-pull-2026-12-12) · [Goalie wins against the opponent](#goalie-wins-against-the-opponent-2026-12-12) ·
  [Model checks on 12 weeks](#model-checks-on-12-weeks-2026-12-23) · [Rest-of-season blend: less preseason weight with little NHL history](#rest-of-season-blend-less-preseason-weight-with-little-nhl-history-2026-12-23) ·
  [Backtests with more than our 84 matchups](#backtests-with-more-than-our-84-matchups-2026-12-23)
- **[5. Week odds, season simulation and playoffs](#5-week-odds-season-simulation-and-playoffs)**
  [Stakes, odds history, scorecard and the precomputed season sim](#stakes-odds-history-scorecard-and-the-precomputed-season-sim-2026-11-20) · [Weekly matchup calibration](#weekly-matchup-calibration-2026-12-12) ·
  [Mid-week odds](#mid-week-odds-2026-12-12) · [No odds before the auction](#no-odds-before-the-auction-2026-12-23) · [Season totals, odds after a result, projected records](#season-totals-odds-after-a-result-projected-records-2026-12-23) ·
  [Shutouts are counts, and an MNR graduate can be released](#shutouts-are-counts-and-an-mnr-graduate-can-be-released-2026-12-23)
- **[6. Prospects, the draft and World Juniors](#6-prospects-the-draft-and-world-juniors)**
  [Prospect model](#prospect-model-2026-11-10) · [Prospect Radar](#prospect-radar-2026-11-10) · [Draft Center and Mock Draft](#draft-center-and-mock-draft-2026-11-14) ·
  [Development curves and Draft Race](#development-curves-and-draft-race-2026-11-21) · [Prospect career odds: age counts](#prospect-career-odds-age-counts-2026-12-12) ·
  [Past prospects like him](#past-prospects-like-him-2026-12-12) · [Goalie prospects: age, and past goalies like him](#goalie-prospects-age-and-past-goalies-like-him-2026-12-12) ·
  [Goalie prospects: odds measured on real drafts](#goalie-prospects-odds-measured-on-real-drafts-2026-12-12) · [Prospect scoring evidence, backtested on real drafts](#prospect-scoring-evidence-backtested-on-real-drafts-2026-12-12) ·
  [Prospect draft-slot prior, measured on real drafts](#prospect-draft-slot-prior-measured-on-real-drafts-2026-12-12) · [Draft pick curve](#draft-pick-curve-2026-12-12) ·
  [World Juniors tournament lines](#world-juniors-tournament-lines-2026-12-18) · [Draft day](#draft-day-staging-december-23-2026) · [World Juniors: scores on the page](#world-juniors-scores-on-the-page-2026-12-23)
- **[7. Player values, aging, auction prices and trades](#7-player-values-aging-auction-prices-and-trades)**
  [Trade Machine counteroffer and the finder's punt lens](#trade-machine-counteroffer-and-the-finders-punt-lens-2026-11-19-and-2026-12-12) · [Market Movers and value trends](#market-movers-and-value-trends-2026-11-20) ·
  [Aging curves, comps, floors and Market Check](#aging-curves-comps-floors-and-market-check-2026-11-21) · [Future seasons: this season's missed games carry over only in part](#future-seasons-this-seasons-missed-games-carry-over-only-in-part-2026-12-12) ·
  [Future seasons: the age curve scales part of the production](#future-seasons-the-age-curve-scales-part-of-the-production-2026-12-12) · [Later seasons: one missed game is one missed game](#later-seasons-one-missed-game-is-one-missed-game-2026-12-24) · [Goalie aging, backtested](#goalie-aging-backtested-2026-12-12) ·
  [Dynasty floor and ceiling, calibrated](#dynasty-floor-and-ceiling-calibrated-2026-12-12) · [Auction prices, backtested: kept as they are](#auction-prices-backtested-2026-12-12-kept-as-they-are) ·
  [Do the dynasty values overreact?](#do-the-dynasty-values-overreact-2026-12-13) · [The trade lens on trades it hasn't seen](#the-trade-lens-on-trades-it-hasnt-seen) ·
  [How far off is an auction estimate?](#how-far-off-is-an-auction-estimate) · [Why a value moved](#why-a-value-moved-2026-12-23) · [What became of it](#what-became-of-it-2026-12-23-staging) ·
  [A trade night, end to end](#a-trade-night-end-to-end-2026-12-23) · [The trade pages: what testers ran into](#the-trade-pages-what-testers-ran-into-2026-12-23)
- **[8. League rules, contracts and cap](#8-league-rules-contracts-and-cap)**
  [Contract rules from the commissioner](#contract-rules-from-the-commissioner-2026-09-26) · [2026-09-26 (later): commissioner answers round 3 + upkeep](#2026-09-26-later-commissioner-answers-round-3--upkeep) ·
  [2026-09-26: commissioner answers round 4](#2026-09-26-commissioner-answers-round-4) · [Traded cap space](#traded-cap-space-2026-11-13) · [Commissioner answers](#commissioner-answers-2026-11-13) ·
  [The goalie minimum as Fantrax scores it: GAA and SV% only](#the-goalie-minimum-as-fantrax-scores-it-2026-12-12-gaa-and-sv-only) · [Cap and contract audit fixes](#cap-and-contract-audit-fixes-2026-12-13) ·
  [The commissioner's list and the graduation rule](#the-commissioners-list-and-the-graduation-rule-dec-23-2026-staging) · [The league rules by subject](#the-league-rules-by-subject-dec-23-2026-staging)
- **[9. Pages and how they are built](#9-pages-and-how-they-are-built)**
  [Category Insights: how it counts](#category-insights-how-it-counts-2026-11-10) · [Quality-of-life pass](#quality-of-life-pass-2026-11-13) · [Offseason Planner](#offseason-planner-2026-11-13) ·
  [My summer: the planner and the auction room as one path](#my-summer-the-planner-and-the-auction-room-as-one-path-december-2026) · [Buy Low / Sell High and The Weekly](#buy-low--sell-high-and-the-weekly-2026-11-14) ·
  [November pages, batch by batch](#november-pages-batch-by-batch-2026-11-19-to-2026-12-12) · [Navigation and declutter](#navigation-and-declutter-2026-12-11-reviewed-on-the-preview-site-first) ·
  [Player page first row](#player-page-first-row-2026-12-11) · [Offseason Planner columns](#offseason-planner-columns-2026-12-11) · [What needs me today, player quick view, jump anywhere](#what-needs-me-today-player-quick-view-jump-anywhere-2026-12-23) ·
  [Fewer pages](#fewer-pages-staging-december-23-2026) · [What the short names mean](#what-the-short-names-mean-2026-12-23-staging) · [Deals typed in the search box](#deals-typed-in-the-search-box-2026-12-23-staging) ·
  [The search box answers questions](#the-search-box-answers-questions-2026-12-23-staging) · [Small things around "your own"](#small-things-around-your-own-2026-12-23-staging) ·
  [A page your way: the Dashboard and the Team Hub](#a-page-your-way-the-dashboard-and-the-team-hub-2026-12-23) · [The Team Hub builds only the open view](#the-team-hub-builds-only-the-open-view-2026-12-23) ·
  [Season in review](#season-in-review-2026-12-23) · [Past seasons](#past-seasons-2026-12-23) · [Try a lineup](#try-a-lineup-2026-12-23-staging) · [The team, lineup and commissioner pages, seen by testers](#the-team-lineup-and-commissioner-pages-seen-by-testers-2026-12-23) ·
  [Small leftovers](#small-leftovers-2026-12-23)
- **[10. Looks, tables, phones, print, access and speed](#10-looks-tables-phones-print-access-and-speed)**
  [Team colors, headshots, share cards, contrast](#team-colors-headshots-share-cards-contrast-2026-11-19-to-21) · [Accessibility sweep](#accessibility-sweep-2026-12-11) ·
  [Page speed on a phone](#page-speed-on-a-phone-2026-12-18) · [Number and date formatting, and the first load](#number-and-date-formatting-and-the-first-load-2026-12-18) ·
  [Everyone can use it, and no page got slower](#everyone-can-use-it-and-no-page-got-slower-2026-12-23) · [Settings, a setup to take along, and Undo](#settings-a-setup-to-take-along-and-undo-2026-12-23) ·
  [Tables your way](#tables-your-way-2026-12-23) · [Stars that keep the view](#stars-that-keep-the-view-2026-12-23) · [On paper](#on-paper-dec-23-2026-staging)
- **[11. Alerts, offline copy, preview, going live and guides](#11-alerts-offline-copy-preview-going-live-and-guides)**
  [League guide PDF (assets/Dynasty-Puck-HQ-Guide.pdf)](#league-guide-pdf-assetsdynasty-puck-hq-guidepdf) · [Guide PDF, the first version](#guide-pdf-the-first-version-2026-11-10) ·
  [Offline copy](#offline-copy-2026-11-19) · [Preview site](#preview-site-2026-12-11) · [A page whose code or data doesn't come](#a-page-whose-code-or-data-doesnt-come-2026-12-23-staging) ·
  [Today's site and the new one, side by side](#todays-site-and-the-new-one-side-by-side-2026-12-23) · [The morning message: what is new](#the-morning-message-what-is-new-2026-12-23) ·
  [The instructions](#the-instructions-2026-12-23) · [A page left open, and what comes late](#a-page-left-open-and-what-comes-late-2026-12-23) · [The two short films for the group chat](#the-two-short-films-for-the-group-chat-2026-12-23)
- **[12. The auction room and the fantasy app prototype](#12-the-auction-room-and-the-fantasy-app-prototype)**
  [Fantasy app prototype](#fantasy-app-prototype-preview-only-2026-12-12) · [Fantasy app rules test](#fantasy-app-rules-test-preview-2026-12-12) · [The auction's second rule book](#the-auctions-second-rule-book-2026-12-23) ·
  [Auction: the commissioner's "Last players"](#auction-the-commissioners-last-players-2026-12-23) ·
  [Auction: one team on two devices](#auction-one-team-on-two-devices-2026-12-23)
- **[13. Tests and tools](#13-tests-and-tools)**
  [How to run the checks](#how-to-run-the-checks) · [November tests](#november-tests-2026-11-19-and-20) · [Days ahead and bad data](#days-ahead-and-bad-data-2026-12-23) ·
  [Pages that disagreed, dead links, random use](#pages-that-disagreed-dead-links-random-use-2026-12-23) · [2026-12-23: the facts checked from outside, and career games a night late](#2026-12-23-the-facts-checked-from-outside-and-career-games-a-night-late) ·
  [What the checks would not notice](#what-the-checks-would-not-notice-2026-12-23)
- **[14. Audits and usability passes over the whole site](#14-audits-and-usability-passes-over-the-whole-site)**
  [In-season sweep](#in-season-sweep-2026-11-10) · [Second usability pass on the HQ](#second-usability-pass-on-the-hq-2026-12-13) · [Data audit fixes](#data-audit-fixes-2026-12-13) ·
  [Fourth usability pass on the HQ](#fourth-usability-pass-on-the-hq-2026-12-18) · [Fifth usability pass on the HQ](#fifth-usability-pass-on-the-hq-2026-12-18) ·
  [Second data audit](#second-data-audit-2026-12-18) · [Fifth data audit fixes](#fifth-data-audit-fixes-2026-12-18) · [Sixth usability pass on the HQ](#sixth-usability-pass-on-the-hq-2026-12-18) ·
  [Sixth data audit: aging curves, comps, Market Movers](#sixth-data-audit-aging-curves-comps-market-movers-2026-12-18) · [Seventh usability pass on the HQ](#seventh-usability-pass-on-the-hq-2026-12-18) ·
  [Seventh data audit: league pages](#seventh-data-audit-league-pages-2026-12-18) · [Eighth usability pass on the HQ](#eighth-usability-pass-on-the-hq-2026-12-18) ·
  [Ninth usability pass on the HQ](#ninth-usability-pass-on-the-hq-2026-12-18) · [Eighth data audit: rankings pages](#eighth-data-audit-rankings-pages-2026-12-18) ·
  [Ninth data audit: forecast pages](#ninth-data-audit-forecast-pages-2026-12-19) · [Tenth usability pass on the HQ](#tenth-usability-pass-on-the-hq-2026-12-19) ·
  [Tenth data audit: the weekly decision pages](#tenth-data-audit-the-weekly-decision-pages-2026-12-19) · [Eleventh data audit: the trade pages](#eleventh-data-audit-the-trade-pages-2026-12-19)
- **[15. Tried and left out](#15-tried-and-left-out)**
  [Opponent factors on power-play goals and PIM, and the first back-to-back test: tried and left out](#opponent-factors-on-power-play-goals-and-pim-and-the-first-back-to-back-test-2026-12-12-tried-and-left-out) ·
  [Daily Faceoff's goalie order in a goalie's availability: tried and left out](#daily-faceoffs-goalie-order-in-a-goalies-availability-2026-12-12-tried-and-left-out) ·
  [Back-to-back goalie starts: tried and left out, again](#back-to-back-goalie-starts-2026-12-12-tried-and-left-out-again) · [Power-play role in the scoring rates: tried and left out](#power-play-role-in-the-scoring-rates-2026-12-12-tried-and-left-out) ·
  [Recent form and recent ice time as predictors: tried and left out](#recent-form-and-recent-ice-time-as-predictors-2026-12-12-tried-and-left-out) · [Aging by category: tried and left out](#aging-by-category-tried-and-left-out-2026-12-12) ·
  [Home ice and arena counting: tried and left out](#home-ice-and-arena-counting-tried-and-left-out-2026-12-12) · [NHL EDGE as a predictor: tried, small](#nhl-edge-as-a-predictor-tried-small-2026-12-12) ·
  [Goalie starts against the opponent: tried, left out](#goalie-starts-against-the-opponent-tried-left-out-2026-12-12) · [Back-to-backs: tried, left out](#back-to-backs-tried-left-out-2026-12-12)
- **[New notes, not sorted yet](#new-notes-not-sorted-yet)**

# 1. Data in: Fantrax, the NHL and other sources

## The first decisions, data facts and sources (2026-09-25)

Decisions made with the commissioner on 2026-09-25 (cloud session):
- Playoffs: 8 teams, no byes. Weeks 25–27 (Mar 22 – Apr 10, 2027). Bracket 1v8, 4v5, 3v6, 2v7; R2 = W(1/8) v W(4/5), W(3/6) v W(2/7).
  Tie in a playoff matchup: higher seed advances (assumption, labeled in app).
- H2H schedule: real Fantrax schedule pasted -> `raw/2026-27/h2h_schedule_fantrax.txt` (24 regular-season periods, period 19 is 2 weeks).
- Team names: ROO=Kalamazoo Kangaroo, TommyG10=TommyG1095, Wags8210, BULLIES=Bethesda Bullies, nbracken=Cake Eaters,
  SPG=South Philly Gravy, BHHC=Book Hockey HC, nebsnave, M.M=Milwaukee Musketeers, mcianfra=mcianfrani,
  btsay45=Worcester Gators, PuckLuck=Beginner's Luck, CGN=Colganites, mertin=Upper Darby Rats.
- Goalie minimum: 2 goalie GP per week; below it the team loses all 4 goalie cats (both miss -> both lose, assumption).
  2026-12-12: Fantrax applies it to GAA and SV% only (W and SHO count as played); the site follows Fantrax, see
  "The goalie minimum as Fantrax scores it" below (`goalieMinCats` in config/league.json).
- Dead cap: 50% salary retention on dropped contracts (applied to each remaining contract year). Commissioner may share existing dead cap later.
- NHL 2026-27 is 84 games (Sep 29 2026 – Apr 10 2027), verified from club schedules.

Data facts:
- Fantrax is the source of truth for rosters + current salary (56 rostered players are newer than the contract sheet).
- Contract sheet supplies multi-year terms. 6 BID $1M signings have no sheet row -> assumed 1 year (listed in build report).
- Cor model: Fantrax Cor ≈ 1.045·SAT(5v5) + 0.103·PPmin − 0.070·SHmin − 0.027·GP (R² 0.975, n=773). Used for
  projections and older seasons; this season's games are counted from play-by-play (see "Cor from play-by-play").
- Tk == NHL takeaways exactly (773/773).

Sources that work from the container: api.nhle.com, api-web.nhle.com, search.d3.nhle.com, tankathon.com (HTML),
dailyfaceoff.com (__NEXT_DATA__ JSON), thehockeywriters.com, lscluster.hockeytech.com (CHL feeds).
EliteProspects returns 403 (bot protection) for both curl and WebFetch.

Trade history (uploaded 2026-09-25): raw/2026-27/league/trades_*.csv -> 17 trades (Nov 2025 – Aug 2026).
- Old team names: Cawlidge Hockey = ROO, Gavitron = M.M, Lsleeves = BULLIES (all confirmed).
- League draft: 3 rounds; picks exist through 2029; each year adds a new row. Ownership replayed from trades
  (each team starts with its own picks). 2026 picks assumed used (2026 draftees are on MNR rosters).
- One team's picks worked out by hand as a test (docs/MM_PICKS_CHECK.md), M.M's: 2027 R1, R2, R2(ROO), R2(SPG), R3(BULLIES); 2028 R3; 2029 R1-R3.
  Confirmed correct (2026-09-25). Draft order: reverse standings, worst = 1, champion = 14 (playoff teams by result). All 2026 picks used. Offered: intro minor-league draft + 2026 rookie draft records (requested).

## 2026-09-26: Fantrax sync + contract rules v2
Fantrax: the league's public read-only API works without login (and sends `Access-Control-Allow-Origin: *`):
getLeagueInfo (teams, divisions East/West, matchups, lock times, roster rules), getTeamRosters (`&period=N` gives the
lineup set for that period), getDraftPicks (future picks with original owner), getStandings, getPlayerIds, getAdp.
- tools/fantrax_api.py writes raw/2026-27/fantrax/snapshot.json and appends night-to-night roster changes to moves.json.
- Build: Fantrax overrides CSV owner/contract/salary and adds lineup slot (A/R/M/IR); future pick ownership from Fantrax
  (all 126 picks for 2027-29 matched the trade-history replay exactly).
- Since 2026-12-16 every request needs the league's API key, which a public page can't hold, so the browser never
  calls Fantrax. The live scoreboard job (which has the key) reads the next lock period's rosters and the standings
  on game days, every 15 minutes while games are on and every half hour while it waits for the first puck drop
  (`fx_refresh()` in tools/scoreboard.py) and publishes them as fx.json next to score.json on the
  live-data branch, only when they changed. assets/js/live.js reads fx.json on each visit and applies the changes when
  it's newer than the nightly build and for the coming lock; otherwise the page stays on the nightly data and the chip
  says "Nightly" (no fx.json yet, nothing newer, or rosters from before the last lock). The page asks for fx.json only
  once a nightly build has read Fantrax with the key (the snapshot's `keyed`, passed on as `DP.league.fantrax.keyed`):
  before that the file can't exist, and asking would put a 404 in every visitor's console.
- Headless Chromium in the cloud sandbox doesn't trust the proxy CA; tools/test/browser_check.js relays
  raw.githubusercontent.com requests (score.json, fx.json) through curl instead of loosening TLS.
  tools/test/live_fx_check.js covers no key yet and the four fx.json cases in a browser and that the page makes no Fantrax requests.

## NHL reports, recent form, line changes and career lines (2026-11-19 to 2026-12-11)

  - NHL stats API: since 2026-11-19 it returns at most 100 rows per request; `tools/nhl_api.py` `get_paged()` pages every
    report (sorted by playerId, checks the total, raises on a partial report). `build_data.py` stops before writing
    data/league.js if this season's stats would cover under 60% of the players the last build had (DP_ALLOW_SHRINK=1).
  - `recent_form()` in build_data.py: NHL range reports for the last 14 days through yesterday (same parsers as the
    live scoreboard) → `p.l14` (skaters in the ytd order; goalies [GP, W, GAA, SV%, SHO, GA, SA]) and `DP.league.form`.
  - Line & PP changes: `tools/research/depth_log.py` (nightly, right after scrape_dfo.py) diffs tonight's Daily Faceoff
    depth.json against the last chart the log took in (log.json "last"; was the committed one, HEAD, until 2026-12-18):
    line (F1-F4, D1-D3), PP unit and goalie order. Ignored as noise: F <-> D listing quirks, shuffles inside the top
    six F / top four D or inside the bottom of the lineup. (Teams whose 'updated' date hadn't moved were skipped until
    2026-12-18; see "Line change log fixes" below.) Two runs on one day merge (start of day -> end of day; an undone move drops). Keeps 60 days in
    raw/<season>/depth/log.json, publishes 30 in data/depthlog.js. `--backfill` rebuilds from every night in git.
    Page: pages-lines.js (`lines`, `DP.lineEvents`, `DP.lineNet` = one row per player and kind over the window, a
    flip-flop nets out; `?all=1` shows each night's change).
  - Older career lines (2026-12-11): `split_career()` in build_data.py moves every `p.car` line before 2023-24
    (`min(20232024, SEASON_ID - 30003)`) into data/career.js (`DP.careerOld`, by player id). They were almost half of
    league.js (2.0 MB -> 1.5 MB; 530 -> 410 KB gzipped on every first load; career.js is ~108 KB gzipped). The value
    model reads only 2023-24 on (`E.nhle`) and the last two seasons (`E.nhleBlend`, `E.goalieForm`), so every engine
    output is byte-identical (checked by dumping DV/WAR/prospect model for all players before and after). Whole careers
    are needed by the player page and popup (`careerCards()` in player-page.js: the Development curve and Career by league
    cards sit in a `.p-career` box, empty until the lines arrive), Breakout's ahead-of-the-curve table and the JSON
    export: each calls `DP.withCareer(done)` (pages-devcurve.js; loads `data/career.js?v=<built>` once, then
    `DP.mergeCareer()` puts the lines back in front of `p.car`; a line goes in only if it is older than the player's
    first line, so an old full-career league.js never doubles). Node tests: check_season loads career.js and checks
    the split and the merge.

## Shot quality from MoneyPuck.com (2026-12-12)
- `tools/research/moneypuck.py` (nightly, after the build) downloads MoneyPuck's season-summary `skaters.csv` and
  `goalies.csv` for the current season (the files listed at https://moneypuck.com/data.htm, "free to use for
  non-commercial purposes", credit required wherever shown) at most once every 12 hours and writes data/mp.js (DP.mp,
  keyed by Fantrax id, players in league.js only; ~50 KB). Field order is in the script's docstring. Robots.txt has no
  rules; the terms ask for approval before scraping anything not listed, so nothing else from the site is read.
- Not loaded with the app: pages that show it load data/mp.js on demand and print "Data: MoneyPuck.com".
- It feeds no model (see "Goals in the rest-of-season blend": expected goals can't be backtested inside a season from a
  season-to-date file, and alone they predict goals worse than shots x normal SH%).

## NHL roster moves (2026-12-12)
`tools/research/nhl_moves.py` (nightly, after the data build) reads the 32 NHL rosters from the NHL web API
(`/v1/roster/{team}/current`, injured players included) and compares them with the night before
(`raw/2026-27/rosters/last.json`). A player new on a roster was called up, claimed, traded for or signed; one off every
roster was sent down, waived, released or retired; one on another team's roster was traded or claimed. The API does not
say which, so the site words it that way. Moves go to `raw/2026-27/rosters/log.json` (180 days) and `data/nhlmoves.js`
(45 days, with Fantrax ids). A night with fewer than 30 rosters loaded logs nothing and keeps the snapshot, so a
failed fetch never looks like a mass send-down; a team missing either night is skipped. A second run the same day
compares with the same previous night again. Shown on Line & PP Changes ("NHL roster moves"), on player pages (moves
in the last 30 days) and in the owners' daily alerts. Tracking started 2026-12-12 (the API has no roster history), so
the first moves appear with the next night's run. Tests: `python tools/test/check_nhlmoves.py`. The snapshots also
give the availability model a roster signal to test once there are a few weeks of them.
Dates (third data audit, 2026-12-18): a move's date is the UTC day of the refresh that first saw it; the roster lists
carry no times. Most refreshes run after midnight Eastern, so an afternoon or evening move usually shows under the next
day. The pages now say "seen <date>" (Line & PP Changes, player pages, the World Juniors "off the NHL roster" note).
Against the game logs, none of the 12 players added to a roster (with a game log) had played for the new team before the move's date.
Update 2026-12-13: the first day's moves were never logged. Every run on 2026-12-12 (four of them) had no night
before to compare with and replaced the day's snapshot, so the six moves made that day (Pitlick to MIN, Harris to
BOS, Danford to TOR, Postava to DET; Ottavainen and Kokko off SEA's roster) vanished. Now a day with no night before
compares with its own first snapshot, which stays the base for the rest of the day; the 2026-12-12 moves were
backfilled into log.json from the snapshots the nightly runs had committed (first 04:01 UTC, last 23:06 UTC), and
`--publish` rewrites data/nhlmoves.js from the log without fetching. Note "a day" is a UTC day: the last run before
midnight UTC (7 PM ET) is the next day's base.

## Game logs (2026-12-12)
`tools/research/game_log.py` (nightly, after the data build) asks the NHL stats API for the same four skater reports and
one goalie report the live scoreboard reads, one game day at a time: over a single date each player's row is one game,
so these are full game lines with every league category in them (the NHL web API's own game log has no hits, blocks or
takeaways). Each day is stored in `raw/2026-27/gamelog/<date>.json` (about 14 KB); the last 3 days are read again every
night so stat corrections land, older days are final unless one still comes (`mend()`, December 27). A day the schedule says had games but whose reports came back
empty is not stored. Published as `data/gl/<NHL team>.js` (each player under his current NHL team, so a player page
loads one file of about 30 KB), with Cor per game from the published Cor model (shot attempts, PP and PK time). Shown
as the Game log card on player pages: newest first, the fantasy week of each game, the last 10 or the whole season.
The browser can't read the NHL API itself (no CORS header), hence the nightly files. Test:
`python tools/test/check_gamelog.py` (each player's games add up to his season line, the NHL's season-to-date totals,
97%+ exactly; teams that played after the last stored day are left out).

Streaks (same night, same script): `streaks()` writes `data/streaks.js` (about 30 KB, loaded on demand) from the same
rows. Skaters: current point streak (a point in each game up to his latest one; games he misses don't end it, as the
NHL counts streaks) with the goals and assists in it, goal streak, games since his last goal and last point, longest
point streak this season. Goalies, Hockey-Reference's definitions (sports-reference.com blog, Dec 2014): a quality
start is a start with a save % at or above the season's league save %, or .885+ on 20 shots or fewer; a really bad
start is under .850. League save % comes from the logs' own goals and shots against (.891 on Dec 10: low, but the NHL's
season report gives the same, 3,039 goals on 27,844 shots); the league quality-start rate was 54%. Shown on player
pages (a line over the game log, QS / RBS per start) and on Hot & Cold (point streaks, free agents on a roll, goal
droughts among one-goal-in-four scorers, your roster; for goalies a quality-start table). Players whose team has
played for 7+ days without them are left off the lists. `check_gamelog.py` recounts every streak and quality start
from the published logs.

Do streaks carry on? (`streak_test()`, nightly; one sentence at the top of Hot & Cold, `streakLine()` in pages-form.js, the
table of it went on 2026-12-24.) Every skater game after his first 10, grouped by
the point streak he brought in, against his preseason projection (P(1+ point) = 1 - exp(-projected points per game))
and his season rate so far. Through Dec 10 (10,939 games):

| point streak | games | point that night | projection | season rate so far |
|---|---|---|---|---|
| 0 | 6,818 | 33% | 32% | 30% |
| 1-2 | 3,175 | 41% | 39% | 42% |
| 3-4 | 613 | 57% | 49% | 58% |
| 5+ | 333 | 62% | 57% | 72% |

A long streak says a little about the player (5-8 points above his projection) and much less than the streak itself
(the season rate with the streak in it overshoots by 10 points). Goal droughts among scorers (a goal in 20%+ of their
games so far): 8+ games without one scored next time 19% (projection 22%, 94 games), so no sign of being "due".
`check_gamelog.py` recounts every bucket.

Splits (player pages, Game log > Splits): worked out in the browser from the same rows. Season, last 10, home / road,
back-to-back (he also played the day before) / rested, and each month; skaters per game, goalies as totals with GAA
from their own minutes and the quality-start rate. Labeled as noisy for small slices.

## NHL standings and team stats (2026-12-12)

**Partly replaced on 2026-12-23: see "Fewer pages".** The NHL Standings page is put away (`assets/js/parked/nhlteams.js`); the data is still made every night.

`tools/research/nhl_teams.py` (nightly, after the game logs) joins three NHL sources into `data/nhlteams.js`: the web
API standings (record, points, regulation wins, last 10, streak, home / road, division and wild-card places), and the
stats API team summary (PP%, PK%, shots and goals per game, faceoffs) and realtime reports (hits, blocks, takeaways,
shot-attempt share). The stats reports name clubs only by full name, so they are joined to the standings by it. A night
where any source returns fewer than 32 clubs publishes nothing (the last file stays). Shown on NHL Standings
(Schedule menu): divisions, wild card, league, and a team stats table with each club's games this fantasy week, next
week and in our playoff weeks (with back-to-backs), and how many of its players our league owns (prospects in the
minors slot counted apart). Test: `python tools/test/check_nhlteams.py` (records add up, wins = losses league-wide,
places 1-8 per division and 1-10 per wild-card race, GP fits the NHL schedule).

## Season totals: through yesterday, from the NHL's per-game data (2026-12-12)
- `p.ytd` (and the rest-of-season projection built on it) came from the NHL's season report. That report can trail the
  NHL's per-game data by a game for hours after a late game: the 06:31 UTC refresh on 2026-12-12 had Kevin Fiala at
  12 games and 3 blocks for the season while the 14-day line (`p.l14`, per-game data) already had the Dec 11 game, so
  the 14-day blocks (4) beat the season's and check_season failed. At 06:40 UTC, 42 skaters and 8 goalies were still
  a game behind in the season report; every player with the same games played in both had every stat equal.
- `season_to_date()` now reads the same date-range reports as `recent_form()` (`SB.range_stats` from Sept 1 through
  yesterday), so the season line always contains the 14-day one and the two always end on the same day. The date-range
  totals carry no team, so the old "evening build already has tonight's game" bump to games played now applies only to
  the old-season test mode; it isn't needed otherwise because the totals end yesterday, the same day `played` counts to.
- qc_sources.js already compares p.ytd with the NHL game logs through the build day or the day before, and
  check_gamelog.py's per-day sums matched the new totals exactly (5497/5497).

## Career games for this season's call-ups (2026-12-12)

**Partly replaced on 2026-12-23: see "2026-12-23: the facts checked from outside, and career games a night late".** Career games are added up from the season lines
(`career_games()`), because the NHL's own total comes hours late.

- The build fetched NHL landing pages (career games, birth date, draft) only for players rostered, on waivers, with
  2025-26 games or a Fantrax projection. Anyone else who has played this season fell back to "career GP = 2025-26
  games" = 0. A local build on 2026-12-12 found 46 such players: rookies (Anton Johansson 31 games, Owen Michaels 34)
  and veterans back in the NHL (Juuso Valimaki 281 career games, Dylan Gambrell 234, Vinni Lettieri 164).
- Now the landing list also takes everyone with a game in this season's date-range report (the same cached report
  `season_to_date` reads), and an estimated career is never below this season's games. It matters for MNR eligibility
  and graduation counts on pickups, the prospect radar (some of them stop being prospects) and the career odds, which
  now count games to the end of the season.

## NHL EDGE tracking data (2026-12-12)
- `tools/research/nhl_edge.py` -> data/edge.js (DP.edge), nightly after the MoneyPuck step, at most every 20 hours.
  The NHL's public EDGE summaries on api-web.nhle.com (`/v1/edge/skater-detail/{id}/{season}/2`, `goalie-detail`),
  one request per player in data/league.js with NHL games this season (902 on 2026-12-12: 820 skaters and 81 goalies,
  one 404 for a player with no tracked games; 4.7 minutes at 0.08 s between requests). A failed request keeps the
  player's previous row; under half the players back keeps the whole previous file.
- Kept: top skating speed, bursts over 20 mph, hardest shot, offensive-zone share of even-strength time,
  high-danger shots on goal and goals, distance skated; goalies: high-danger save % (and shots faced there), goal
  support per game (run support: it drives Wins), share of starts at .900 or better, save %. Each with the NHL's own
  percentile (players at the position) and league average. Season totals (bursts, distance, shots, goals) favour
  players with more games; the pages show them per game next to the percentile.
- Information only: no model reads it. Shown on the staging site (player pages, Shot Quality page).

## Players who changed NHL teams: schedules from the NHL's current team (2026-12-12)
The engine took a player's NHL team for schedules from `p.t`, the team in the preseason Fantrax export, before `p.nt`,
the NHL's current team (player landing, refreshed every night by `build_data.py --refresh`). The export never changes,
so by 2026-12-12 39 players were being projected with their old team's games, 7 of them on league rosters: Hellebuyck
(WPG to NJD), Larkin (DET to MTL), Marchenko (CBJ to TOR), Knies (TOR to CBJ), Schneider (NYR to BUF), Matthew Wood
(NSH to SEA) and Montembeault (MTL to DET). For week 12 that was 3 games instead of 4 for Hellebuyck, Wood and
Montembeault and 4 instead of 3 for Larkin. `prepPlayer` now takes `p.nt` first (the rest of the site already did),
and the team label every page prints (`p.t`) follows it; the export's team is kept in `p.ft`, and the player page shows
"(was XXX)". `check_weekly.js` asserts every player with a current NHL team uses it, also after a second `E.init()`.

## Starting goalies (2026-12-12)

**Added to on 2026-12-23: see "Live odds: goalies in a game being played".** Who is in net during a game, and what his lead is worth, is worked out there.

`tools/research/starting_goalies.py` reads Daily Faceoff's public starting-goalies page (`/starting-goalies/<date>`,
its `__NEXT_DATA__` JSON; robots.txt allows it): one goalie per team with a news strength, Confirmed, Likely or none.
The live job (`tools/scoreboard.py`, `starting_goalies()`) reads it at most every 30 minutes while one of the day's
games is still to start and publishes the day's history in the live file as `live.sg` = {NHL team: [[first seen
(UTC), goalie, "C" / "L" / "", NHL id], ...]}, the last entry current. A team's listing stops changing once its game
has started (the page flips everything to Confirmed after the fact). Names are matched to NHL ids through the published
player list (full name, then team + last name).

**Changed on 2026-12-26: "Likely" and unlabelled listings count too, see the end of this part.** How it was used until then: only a **confirmed** listing changes the live odds (`E.gamesFrom`, `sgStart`). The confirmed goalie
gets a sure start for tonight's game (or the share left of a game in progress), and his team's other goalies get none.
That moves the goalie categories, the goalie GP distribution and the goalie minimum watch. A goalie on the injury list
who is confirmed to start counts as back. "Likely" and unlisted goalies keep the model's share of starts (`p.avail`).
The Live page shows each lineup goalie's listing ("In net tonight") with the source named.

Why not "Likely" too: there is nothing yet to measure it with. Daily Faceoff's pages for past days aren't a test,
because after a game every listing there reads Confirmed. Checked 2026-11-22 to 12-11: 272 of 272 past listings
matched the NHL's actual starter, which says nothing about how they read before the game. So the nightly refresh files
the live file's listings in `raw/<season>/startgoalies/<date>.json` (`--archive`), and
`python tools/research/starting_goalies.py --check` scores them against the game logs. Once a few weeks are filed it
shows how often Confirmed and Likely listings held; Likely can then get a measured probability instead of the model
share. The first day (2026-12-12) was collected by hand every 30 minutes from 16:41 UTC on, the same way.

First check (2026-12-13, one night: 13 games, 26 teams). Every listing a team had before puck drop counts, not only
the last one:

| Listing | Right | Wrong |
|---|---|---|
| Confirmed | 36 | 0 |
| Likely | 12 | 0 |
| None | 22 | 3 |

The three misses were all unlabelled early listings that changed later in the day: Detroit showed Gibson with no
strength at 16:41 and 18:59 UTC before switching to the goalie who started, and Pittsburgh showed Silovs with no strength
at 16:41. Each team's last listing before its game was right (24 Confirmed, 2 unlabelled). One night is far too few to
give Likely its own probability, so the rule stays the same: only Confirmed moves the odds. Rerun the check once a few
weeks are filed.

**Second check (2026-12-26, nine nights: December 12 to 22), and change 11 of [MODEL_CHANGES.md](MODEL_CHANGES.md).** One entry per club, night and goalie, whatever hour it stood there before the game:

| Listing | Right | He had started under 4 of the club's last 10 | 4 to 6 | 7 or more |
|---|---|---|---|---|
| Confirmed | 144 of 144 | 37 of 37 | 64 of 64 | 43 of 43 |
| Likely | 47 of 48 | 12 of 12 | 27 of 28 | 8 of 8 |
| None | 101 of 141 | 24 of 29 | 45 of 69 | 32 of 43 |

So the listing says all there is, and the goalie's usual share adds nothing to it. The one Likely that fell: Stolarz on December 22, on the second of two nights in a row, listed the evening before.
`E.SG_HOLD = { L: 0.95, '': 0.7 }` in engine.js: his chance to start tonight. The club's other goalies share the rest by their usual shares (`sgOther`; those shares don't add up to 1 by themselves: Seattle's three come to 1.34).
A goalie on the injury list who is listed but not confirmed keeps the chance that he is back. Left out one night at a time, over all goalies a club had used in its last ten games: squared miss 0.246 → 0.019 (Likely), 0.263 → 0.184 (none).
Night by night the listings aren't independent (one site, one habit), and nine nights are few: ask again in February with `python tools/research/starting_goalies.py --check`, which now counts this way too.

## Official weekly scores from the Fantrax standings (2026-12-12)

Fantrax's API has no per-matchup scores (getLeagueInfo lists pairings only), but its standings are total category
W-L-T, and each team plays one matchup a week, so the change in a team's standings over a week is its official score
for that matchup.
- `tools/fantrax_api.py`: `archive_week()` files the standings in raw/2026-27/fantrax/standings_weeks.json under the
  number of weeks they cover (every team's W+L+T = 15 a week; the latest snapshot for a count wins, so a stat
  correction posted before the next week is final lands on the right week). `sync()` does it on every nightly run.
  `week_scores()` turns consecutive weeks into scores. Backfilled from the 238 committed snapshots with
  `python tools/research/fantrax_weeks.py` (full clone). A correction posted after the next week is final shows up in
  that next week's change; a week with a negative change is skipped.
- Build: `fx_week_scores()` -> `DP.league.fxWeeks` ({week: {team: [W, L, T]}}), kept only for weeks where both sides
  of every scheduled matchup mirror (all 70 so far).
- Weeks between two snapshots that are more than a week apart (no API key from Dec 16, 2026) can't be told apart in
  the standings. Once Fantrax answers again, `fill_weeks()` asks `getMatchupScores?period=N` for each finished week
  with no score (one request per week, once) and `matchup_record()` reads each team's categoryWins / categoryLosses /
  categoryTies into raw/2026-27/fantrax/matchup_weeks.json, which `fx_week_scores()` adds under the same mirror check.
  Fantrax's page (2026-12-18) names those fields but doesn't show the layout, so the reader takes any object holding
  them with a team id and returns nothing unless every team is there once with 15 results; an answer it can't read is
  saved in matchup_unread.json and not asked again for 20 hours. The scoring period number is taken as the week number;
  a wrong guess fails the mirror check against that week's schedule instead of filing a wrong week.
- `newer_season()` asks `getLeagueSeasons` each night; a newer season's league id goes into the snapshot (`newer`) and
  Data & Updates shows it for the commissioner (config/league.json `fantraxLeagueId`).
- `E.history()`: a matchup with an official score on file uses it as `sa`/`sb` (so `wl`, records, streaks, luck,
  Elo, rivalries, The Weekly and the app's schedule add up to the standings); the categories `r` stay rebuilt, and
  when the two disagree the rebuilt score is kept as `rb` with `off: 1`. `H.check` still compares the rebuilt
  records with the standings (now `wlRb`) and adds `fx`/`off` counts. `E.offGuess(w, g)` names the closest call in the
  rebuild that one category moving would explain; `DP.offNote` shows it on the Live page's finished weeks. The
  day-by-day chart (`DP.matchFlow`) ends at the official result. Lineup regrets shift both scores by the offset.
- Weeks 1-10: 9 of 70 matchups differ by one category; two had the wrong outcome (week 4 ROO-SPG: official 6-8-1, the
  rebuild a 7-7-1 tie; week 6 ROO-CGN: official 7-7-1, the rebuild CGN 7-6-2).

## The build's "today": the NHL game day, not the UTC date (2026-12-13)
- Every "through yesterday" in the build (availability, the 14-day form, season totals, this season's games for the
  landing pages) counted from the UTC date. From 7 PM Eastern the UTC date is already tomorrow while that night's games
  are still being played, so the scheduled refresh that started at 01:58 UTC on 2026-12-13 (8:58 PM ET on Saturday the
  12th) counted the Saturday games as team games played while the NHL's reports didn't have them yet. Every player on a
  team that was mid-game looked like he had missed a game in the week weighted most, and 61 of 422 lineup regulars fell
  under 80% availability (Svechkov 0.51, Mark Stone 0.64, Leo Carlsson 0.70); check_weekly stopped the run. Rest-of-season
  games were short by the same game.
- `league_today()` in build_data.py: the NHL game day (Eastern, rolling over at 4 AM, as the live job and game_log.py
  count it), moved to the next day once every game that night is final (the NHL's /score/<day>). So the refresh the live
  job starts 20 minutes after the night's last final still gets that night's games, and a refresh during the games
  stops at the night before. If the scores can't be read, the night doesn't count. DP_TODAY still overrides it. The
  rerun at 03:45 UTC (9 of 13 games final) built from Dec 11 and passed every check.
- game_log.py now uses the same day (`evidence_day()`): on the plain game day, the refresh started when a night ended
  (before 4 AM Eastern) left that night out of the game logs and streaks until the 10:17 UTC run, while the season lines
  already had it (seen 2026-12-13: Makar's log ended Dec 8 though he played Dec 12). A night read right after the horn
  is read again on the next three days' runs (REFETCH), so a stats report that trails the final catches up.

## Cor from play-by-play (2026-12-13)

Question: Fantrax's Cor isn't the NHL's 5-on-5 SAT. Which count from the NHL's own data comes closest, and is it
better than the stats-API model (1.045·SAT5v5 + 0.103·PPmin − 0.070·SHmin − 0.027·GP) for this season's games?

Test 1, season totals. Every 2025-26 regular-season game of three teams (CAR, EDM, NJD: 246 games), on-ice shot
attempts (shots on goal, missed, blocked, goals) for minus against per skater, under several strength definitions,
against Fantrax's 2025-26 Cor for the 81 skaters who played every game of theirs for that team. Mean absolute
difference per player-season (CAR / EDM / NJD):
- 5-on-5 only: 10.5 / 12.7 / 19.3. All even strength (4v4, 3v3 too): 10.3 / 11.6 / 17.1.
- **5-on-5 plus a goalie pulled at equal numbers of players** (6 skaters vs 5 + goalie, ...): **7.3 / 7.2 / 8.1**,
  bias −0.09 / −0.00 / +0.09 attempts a game, so no scaling.
- Even strength plus pulled goalie: 9.9 / 7.8 / 8.3. The stats-API model on the same players: 11.5 / 11.4 / 16.5.
- No definition matches exactly (0-3 exact players a team): Fantrax's stats provider keeps its own event and
  on-ice records. The model's PP (+) and SH (−) terms were standing in for the pulled-goalie minutes (6-on-5 is
  mostly played by a team that is behind, which is attacking).

On-ice skaters: the NHL's shift charts (api.nhle.com/stats/rest/en/shiftcharts) are **empty for 201 of this season's
523 games** (the report returns `total: 0`, retried days later). The NHL's official HTML play-by-play report
(www.nhl.com/scores/htmlreports/20262027/PLxxxxxx.HTM, allowed by robots.txt, ~42 KB gzipped) lists the skaters on the
ice for every event, so it fills them. The two sources agree closely (2025-26 test above from the HTML: 6.8 / 10.2 /
8.9), and both are kept: shift charts first.

Test 2, the real target: rebuild this season's weeks 1-10 with counted Cor and compare each rebuilt matchup score
with Fantrax's official one (DP.league.fxWeeks). Model Cor: 9 of 70 matchups off. Counted Cor: **2 of 70** (week 4
ROO-SPG and week 7 mertin-ROO, where Cor isn't the near-tie: another category is), from the full build pipeline.

Adopted (tools/pbp_cor.py): finished game days are counted once and stored in raw/2026-27/cor/<date>.json (513 games
through Dec 11, 416 KB; re-read while 3 days old or less), and `count_cor()` in tools/scoreboard.py puts the counted
number on every stats-API row whose games are all counted, for the week in progress, the finished weeks and their
days, season to date (`p.ytd`, so the rest-of-season Cor blend too), the last 14 days and the game logs. A week (and
its days) uses counted Cor only if every game day of it is counted, else the model for everyone, so the days always
add up to the week. Weeks and day files saved before this had no "cor" field and were recomputed once
(raw/2026-27/weekly). The live in-game number is counted the same way (shift charts, or the HTML report when a game
has none), so a player's Cor at the final horn is the number he keeps. The model stays for projections and older
seasons. Checks: tools/test/check_pbpcor.py (strength rules, a made-up game from each source, the stored days).

Rest-of-season Cor blend re-checked with counted Cor on both sides (the evidence to each cutoff and the target after
it; same three cutoffs, prior p.pre, 898 skaters). The current k 50 / pull 0.8 against the best on the grid,
k 40 / 0.8: +0.6%, −0.4%, −0.5% squared error at the three cutoffs, and k 30 / 0.75: +1.5%, −0.7%, −1.1%. No
setting wins all three, so they stay. Pages that said "Cor is estimated" now say how each week was counted
(`hist[].cor`, "pbp" or "model").

Weekly odds re-checked with counted Cor as what happened (tools/research/calib_weeks.js / .py on weeks 1-10, the same
nights and engine): Cor's z variance is 1.25 with the locked lineups (1.19 with the optimizer's), against 1.19 (1.14)
when the actual weekly Cor was the model's. After the fit's shrink that is a variance multiplier of about 1.19 instead
of 1.15, well inside the noise of 70 matchups, so `E.COR_VAR` stays 78.

**Dressed without a shift (2026-12-13).** A skater on a game's roster who never took a shift (Zachary L'Heureux,
Colorado, 2026-10-13) got a Cor 0 entry, so his games counted (4) exceeded the NHL's games played (3) and `apply()`
fell back to the model for his whole season (21.8 instead of the counted 20; the only non-whole season Cor of 186).
Shift-chart games now leave such a skater out, and `apply()` also accepts more games counted than played when the
extra ones are all zeros (days stored before the fix). Checked in `tools/test/check_pbpcor.py`.

## Line change log fixes (third data audit, 2026-12-18)

An independent audit compared the newer nightly feeds with the NHL's own data. The game logs matched across 531
player-games against the players' NHL game logs and 3,539 against 93 boxscores. The one difference was a blocked shot
the NHL added after the fetch, which the three-day re-fetch picks up. The streaks, NHL standings and team stats, and
all 44 NHL roster moves also matched. The Line & PP Changes log (Daily Faceoff, so only checked against itself) had
two faults:

- It compared tonight's chart with the last committed depth.json. A depth.json committed without a run of the log
  hid that night's changes for good. That happened on Dec 18, when Daily Faceoff's team list was fixed by hand: about
  150 moves were missing, and only 8 of 162 were published. The log now keeps the last chart it took in (log.json
  "last", lines, power plays and goalies only) and compares with that. The last commit is used only before the first
  such run.
- It skipped a team whose chart date hadn't moved. Daily Faceoff edits charts without moving the date (a goalie swap,
  a change the same day), so those moves were lost. A move undone the same day kept only its first half. The result
  was 84 power-play and goalie moves in the published log that didn't start where the player's last move ended (362
  over the whole history). An example is Dostal G1 to G2 twice with no move back. Every team is now compared every
  night.

The log was rebuilt from git with `--backfill`: 5,980 events instead of 5,038, Dec 18 back to 162 moves. The 57
old events that are gone were each a move undone the same day, logged without its undo (McGroarty F3 to F2 and back
on Nov 20, Zuccarello PP2 to PP1 and back on Nov 23). `check_depthlog.py` covers both fixes, and checks that every
power-play and goalie move in the published log starts where the player's last one ended.

## Fantrax answers that can't be used (2026-12-22 and 23)

The API key went in on December 22, so the live job and the nightly read Fantrax again. What each does when Fantrax answers
wrong, late or not at all (tools/fantrax_api.py, tools/scoreboard.py, assets/js/live.js):
- **A team missing from the answer** (`missing_teams()`): not used at all, by the nightly, the week's locked lineups or
  fx.json. All 14 have to be there; a team left out would have been logged as about 45 drops.
- **Another week than the one asked for** (`other_period()`): Fantrax names the period it answered for. Another one isn't
  used by the locked lineups, the lineup regrets, fx.json and (since December 23) the nightly's `fetch_snapshot()` and the
  source check. The nightly asks twice: next week's rosters for another week keep the whole last good snapshot; if only the
  week being played is wrong, everything else is used and the last lineups on file stay under their own week. An answer that
  names no period is used as before. Of the 259 snapshots in the repository that name a period, 258 have the one that was
  asked for and the other is from before the code recorded it, so it refuses nothing on a normal night. Which week is next and which is on
  is read once, so a lock passing between two requests can't skip a week. Never seen to happen; not testable against
  Fantrax itself from here (check_fantrax.py uses made-up answers).
- **HTTP 429, too many requests** (`_pause`, `pause_for()`): no Fantrax request until its Retry-After has passed, never
  under 5 minutes or over an hour. Nothing sleeps: the live job goes on with the NHL part. Since December 23 `cached()`
  (player ids, ADP, the league list) goes through `_fetch()` too, so the pause holds there and a 429 isn't tried again;
  tools/qc_sources.js stops asking Fantrax after one. When Fantrax can't be read, `cached()` gives the last good answer on
  file.
- **The week's lineups can't be read** and an earlier run did read them: `kept_lineups()` takes them from the last
  published score.json (lineups are locked for the week). An estimate is never kept that way, and never replaces real
  lineups.
- **Only the standings call fails**: fx.json keeps the last standings with the time they were read (`standingsAt`); the site
  uses them only when they are newer than its nightly build.
- **An error that quotes the request** is logged with the key blanked (`scrub()`).
- **The status dot** shows the date of the last Fantrax read, not "Live", once that read is over 30 hours old.

## Traded picks in fx.json (2026-12-23)
`fx_picks()` in `tools/scoreboard.py` adds Fantrax's future picks to fx.json: the rounds that came whole (one pick for each team) and the picks in them
that another team owns, in Fantrax team ids. When only that call fails, the last ones go on with the time they were read (`picksAt`), like the standings.
Staging's `assets/js/live.js` uses them (a traded pick shows its new owner the same evening); the live site ignores them until the switch.

# 2. The nightly run and its safety

## Workflow hardening (2026-11-10)

- Workflow hardening (2026-11-10): three pushes inside six minutes produced a rejected `git push` in the refresh job
  (main had moved while it was building) and a failed Pages deployment ("in progress deployment": GitHub was still
  finishing the previous one). The refresh job now rebases its data commit onto the newer main and pushes again
  (or skips publishing if the two overlap); both workflows retry a refused deployment once after two minutes.

## Source check (2026-12-11)
- `tools/qc_sources.js` (nightly, after presim) re-fetches the sources and compares them with tonight's data:
  Fantrax standings (W-L-T, rank, games back), Fantrax rosters (every player on every team) and every owned
  player's NHL season totals against his NHL game log (`api-web.nhle.com/v1/player/<id>/game-log/<season>/2`, a
  different feed from the stats reports the build reads). The build only has games that were over when it ran, so
  totals may match through the build's ET date or the day before. Goalie SV% may differ by one save: the NHL's stats
  summary and game logs can disagree (Vladar, Dec 2026: summary 344 saves, log 391 SA - 48 GA = 343).
- Writes data/qc.js (`DP.qc = {at, built, checks: [{k, label, src, n, ok, skip, bad: [{who, site, src}]}]}`); never
  fails the job. First run (Dec 11 build): standings 14/14, rosters 14/14, NHL 424/424. Shown on Data & Updates
  (`DP.loadQC`, `DP.qcHtml` in pages-about.js). Locally behind a proxy: `NODE_USE_ENV_PROXY=1 node tools/qc_sources.js`.

## End-of-night data refresh (2026-12-11)
- The scheduled data refresh was starting 6 to 17 hours late (Dec 8-11 it ran at 16:42, 21:55, 18:58, 00:52, 20:52 and
  03:22 UTC on 05:17/10:17 timers), so a night's stats often reached the site the next afternoon, and the 03:22 run caught
  games in progress. `session()` in tools/scoreboard.py now starts refresh-data.yml itself (workflow_dispatch with the
  job token, like its successor runs) `DP_REFRESH_SETTLE` seconds (default 1200) after every game of the night is
  final, or after the NHL game day rolls over (4 AM Eastern) past a game it saw live. Only a run that saw a game in
  progress does it, once per run; a run short on time sends it early rather than not at all. `DP_REFRESH_WORKFLOW=''`
  turns it off. No loop: the refresh nudges the live job when it ends, but that run sees no game in progress.
- tools/research/fetch_web.py retries a refused (403/429), timed-out or 5xx request once after 8 s: Daily Faceoff
  turned away the first request of the Dec 11 08:28 run, so the depth charts and injuries were skipped that night
  (they came through on the next run). Not yet seen in a run that fails; going by the SB Nation feeds below, a block
  on the whole runner wouldn't clear in 8 s, but a one-off refusal would.
- The 14 SB Nation team blogs in tools/research/feeds.json are refused (HTTP 403) on most nightly runs: Dec 8-11 the
  same run either reads all 14 or none (36/50 sources reachable on 5 of 6 runs; 49/50 on the 08:28 run). Trying them
  again one at a time after a pause recovered none (tested in the real job, Dec 11 08:37), so it depends on which
  runner GitHub hands out, and the scraper was left as it was. The Prospect Radar lists them as unreachable those
  nights; the other 36 sources carry the headlines.
  Update 2026-12-13: it isn't the runner. Those 14 sites moved to another network around Dec 7 (their robots.txt now
  reads "ForFansNetwork"); the old /rss/index.xml addresses forward to /feed/, which answers 403 from outside GitHub
  too, and the runs that "reached" them got 0 entries. Since the new owner refuses automated reads, they're off the
  list (`_dropped` in feeds.json names them); the newest headline any of them gave was dated Dec 3. 36/36 sources reachable again.
- tools/test/check_live.py (21 checks, fake clock, no network) covers the loop: one refresh 20 min after the final,
  none from a late-starting run or a night without games, none before the last of two games ends, a failed pass,
  the 4 AM rollover, out of time while waiting (refresh, then successor), out of time mid-game (successor only), the
  two environment switches, and plan(). It runs in the nightly sanity checks.

## Nightly sanity checks that failed Dec 20-22 (2026-12-22)

The nightly publishes even when a check fails, so these showed only as warnings. Four were real bugs, one was the checks'
week-end blind spot and the site's too. Each was reproduced on the data it failed on before anything changed.
- **"A picked matchup leaves every other team's simulated record unchanged."** In `E.simSeason` a team-week with no goalie
  game returned four random numbers early, shifting every later game and season. Which teams reach the playoffs depends on
  the pick, and a playoff week now comes up empty as often as 7% of the time (BULLIES, week 27), so the pick moved
  unrelated teams. The same noise was in every before/after comparison (trade odds, Title Path). A
  team-week now always takes the same number of random numbers.
- **"TommyG10: the lineup without call-ups is no better than the fix."** The optimizer picks by weekly value at an even
  matchup, so it could call up a player who wins nothing against this week's opponent (Fowler for Sorokin: 9.329 expected
  categories against 9.330 without him) and cost a roster spot. When call-ups go past the Active + Bench limit and don't
  beat staying put by `E.WASH` (0.05 expected categories, since 2026-12-23), `E.lineupCheck` keeps the lineup without them.
  Since later that day one floor for every page (`E.upFloor`: the lineup check, the lineup to beat the opponent, the Pickup
  Planner), with room or without: 0.05, or 0.1 (`E.DROP_WORTH`, set by hand) for each player who has to be dropped.
  Then per change, not for all of them as one (`E.earned`): each start or call-up has to bring that in with the others in
  place, or it is left out, the one furthest from its floor first; players who only pay together stay together. A call-up is
  measured against everybody in an Active or Bench slot, a bench player against the starters he replaces; for a place nobody
  healthy holds he only has to be better than nobody. (Week 14 before: "start Crouse, Hanifin and Hyman", Crouse -0.01.) `E.toSet` picks the
  lineup, tuned to this week's opponent, for the lineup check, the alerts and the Weekly Matchup alike; they each had their
  own, and named different players for 2 of 28 team-weeks on Dec 23 and 4 of 28 at the deadline. The Pickup Planner (and its
  way into Try a lineup) starts from it too since that evening: it had kept a choice of its own, "5.5 expected cats now"
  where the Team Hub said 5.57. A free agent's gain is that lineup against the one `E.toSet` picks with him on the roster;
  when that one doesn't start him or gets no more, the lineup stays as it was and he adds 0.
  Advice read as a manager for all 14 teams (Dec 23): a call-up who can't go back down (`E.upForGood`: an MNR player past the
  graduation limit, or past it by the end of that week) needs 0.1 as well, for he keeps a roster spot for good (Kalamazoo was told
  to call up Perreault for 0.07), and "What needs me today" says so. The best pickup, on the Dashboard and the Pickup Planner, is
  the best for what he costs: his gain less 0.1 per player who has to be dropped for him alone (`r.net`, `r.go`), named only
  when that is more than a wash. (Over the four weeks ahead another player came first for 3 of 56 team-weeks on Dec 23 and 7
  of 56 at the deadline, mostly for a drop less.) The lock alert names who has to leave Active + Bench; a player in an IR slot
  is "taken off IR", not "called up". The IR card lists the ways off the roster in `E.roomMoves`' order, so an MNR player who
  can go back down comes before any drop, and the Team Hub's buy and sell lists start at the Trade Finder's own line
  (`DP.DEAL_MIN`, 0.2 category wins).
- **"Optimal bench: Active/Bench players before Minors or IR."** With fewer than three healthy spares, `E.lineup` filled
  the bench from the Minors, against its own rule. The injured players still in Active or Bench slots sit there now; a
  bench can hold fewer than three. (Rosters frozen since Dec 15, with nobody moved to IR, made this common.)
- **"Lineup regulars with 25+ GP are mostly above 80% availability."** The Dec 22 06:07 UTC build counted Carolina at Vegas
  as played before the NHL's player stats for it were in, so every regular of both teams looked like he had missed it
  (medians 0.82 and 0.80; 0.97 and 0.95 a build later). In a week not settled yet, `availability()` counts a team's games
  only up to the most any of its players has. Replayed on the real reports with that game held back: both teams' medians
  (everyone on them) were 0.755 and 0.698, as published, and are 0.895 and 0.825 with the fix (0.910 and 0.852 once the
  game is in); with every game in, no player's number changes.
- **The burst after a week ends (Dec 14 04:12 and Dec 21 04:05 UTC).** The build that runs when Sunday's games end counts the
  week from the final scoreboard, but the week's files come with the morning build: every Sunday night the day-by-day chart
  stopped at Saturday and the MVP race was a week short of the season log. The chart's last day is now the scoreboard's
  final totals less the days on file (only if no other game day is missing), and the week's player lines come from the
  scoreboard (`DP.scoreWeek`). It has no bench lines, so lineup regrets and the "Clean sheet" trophy wait for the morning.
- **Checks.** check_season.js: the season simulated with one team's goalies gone (in the playoffs, then in two season weeks)
  leaves everyone else's record alone; call-ups past the limit only when they beat staying put; the bench is the active
  roster, healthy first; and the last finished week put back to the night it ended (flow, player lines, regrets; also an
  estimated score, games still on, and a second missing day). check_avail.py: a game whose stats aren't in is nobody's
  missed game, one that is in still counts, and a week that can't be read says nothing (it used to count as missed).

## The data gate (2026-12-23)

`tools/data_gate.js`, the nightly's step before the commit. A source that sends nonsense (no rosters, half the players, all
zeros) builds without an error, and twice that reached the site: November 19 (a report cut off at 100 rows) and
December 16 (no rosters for two days, five builds). The gate compares tonight's files with the published ones (HEAD):
- **Any file the nightly commits**: it has to parse and hold no NaN or Infinity, and no file of `data/` itself may be gone.
- **data/league.js**: at least 100 players on teams, every team with players, real salaries, weeks, and NHL schedules in the
  season. Then counts against the last build: players, each team's players, salaries, season totals in every category,
  standings, schedule, moves, trades, finished weeks. In the season a team can lose half its players and the league 20%
  before it trips; in the summer (contracts run out) 95% and 60%.
- **The other files**: how many players, teams or games each holds, and whether a file is suddenly under 40% of its size.
- **What goes back**: a broken extra (shot quality, EDGE, NHL moves, game logs, NHL standings, line changes, starting goalies,
  draft tracker, Prospect Radar, Market Movers, simulation, source check, aging curves, comps) goes back to its last good
  version alone, with its history in `raw/`, and the rest is published. Anything wrong with the core puts everything back, so
  nothing is committed or deployed and the site stays on its last good day.
- `--inputs` checks the Daily Faceoff injury and line lists before the build (scrape_dfo.py skips a team it can't read), so a
  build goes on with the last good list. `--report` is the job's last step: if anything was held back the run fails and
  GitHub emails, with what and why in the message. alerts.yml counts a failed refresh as one that ran, so it isn't retried.
- **Publish anyway**: a real drop needs the box in Run workflow (`DP_ALLOW_SHRINK=1`, which also skips the older check in
  `write_league()`). It lets smaller numbers through, never a file that doesn't parse, a NaN or empty rosters.
- **Seasons**: counts are compared within one season and one Fantrax league id, so a new season's first build only has to meet
  the minimums. They aren't compared with a published build that fails the minimums itself, so a repair always passes.
- **Replay** (`--replay 400 --limits`, all 305 data commits on `main` after the first, 274 of them nightlies): 6
  held, and all six are the real ones above (November 19 and the five blank builds of December 16). The repair of December 18
  passes. On the nights that passed, season totals never fell under 98.7% of the last build's (limit 85%, or 60% in the
  first weeks), players on teams 99.5% (80%), availability 94.5% (60%) and injury listings 92.4% (30%).
- It takes about 2 seconds. A new data file is covered by the parse, NaN and size checks by itself; one that can fail alone
  belongs in `groups()` (and `extras` for its counts), else it counts as core.
- `node tools/test/check_gate.js`: each kind of nonsense, the summer, a renewed league, a new season, and the whole run in a
  scratch repository (what goes back, what stays, exit codes).

## The nightly on its own from January to the summer (2026-12-23)
- **Who gets an email.** `refresh-data.yml` has two jobs: `refresh` never fails the run (`continue-on-error`; it writes down what went wrong with
  `tools/nightly_health.py note`), `verdict` does, for what lasted (hours per kind in `WAIT`, repeated every `AGAIN` days, `data/health.json` keeps the
  dates). GitHub writes to whoever started a run, and to nobody for one a job started, so only timer and human runs count as "told". From December 12
  to 22 it had sent 35, nearly all for one night's sanity check. `live-score.yml` and `alerts.yml` never fail either; `tools/run_watch.py` looks at
  their last day, from a job that can.
- **The checks after the deploy** (`CHECKS` in nightly_health.py): the ones in `IN_SEASON` stop with the last regular week's lock. Tried on data moved
  to February, March, April and July (`tools/test/day_kit.js`), they failed or stopped: title odds, "worth more this season", the next lock.
  `REPORTS` (check_facts.py) run after them, and what they find is a warning in the run, never an email.
- **`actions/checkout` in the refresh takes `ref: main`**: a run that waited behind another one used to check out the commit it was queued with, build on
  the older data and then couldn't push. `tools/push_main.sh` rebases only when no file changed on both sides.
- **GitHub's timer is three to seven hours late** in this repository. Nothing may count on the minute: the deadline's refresh waits inside its job, the
  live scoreboard is started by `live-wake.yml` (a timer on live-score.yml itself queued behind the running one and was cancelled).
- **Holes in the NHL's data.** `last_build()` in build_data.py: a player page, a team's schedule, the rosters or the draft list that doesn't come is
  taken from the published files (career games plus the games since). scrape_dfo.py does the same for one team's page.
- Growth: a night adds 1.1 to 1.7 MB to the repository (about 200 MB on December 23), so a whole season is far from GitHub's limits; `live-data` is one
  commit, force-pushed.

# 3. The live scoreboard and the week in progress

## Scoreboard and weekly history (2026-11-09)

**Partly replaced on 2026-12-12: see "Official weekly scores from the Fantrax standings".** The result of a finished matchup is Fantrax's; the rebuilt one only fills in.

Scoreboard + weekly history (2026-11-09):
- Bug: the Live Scoreboard was empty all season. `week_scoreboard` looked for weeks whose lock time had passed, but
  lock times were attached to the weeks a few lines later (in `apply_fantrax_league`), so it always returned None.
  Pre-season testing used DP_SCORE_TEST, which skipped that branch. Fixed by `attach_locks` before anything asks for
  the current week; the build now logs `!!` and check_scoreboard.js fails if the season has started with no score.
- tools/scoreboard.py: `scoreboard()` (week in progress) and `history()` (finished weeks -> raw/2026-27/weekly/
  week_NN.json, frozen 3 days after the week ends; data/weeks/wNN.js holds the player lines for the page). When
  Fantrax can't be read at the 3-day re-count (no API key), it runs from the locked lineups the week's own record kept
  (`stored_lineups()`; the record gets `"lineups": "stored"`, slots from each player's position): Weeks 10-11
  re-counted that way matched the Fantrax-slot count exactly (fourth HQ usability test: Week 11 sat "provisional").
  Fantrax's public API returns the locked lineup of any period (`getTeamRosters&period=N`), so a week = Active slots
  x NHL date-range stats. Pt-D counts points from players in D slots. Checked against the Fantrax standings after
  6 weeks: 26 of 1,260 team-category decisions differ (near-ties in estimated Cor).
- 2026-12-24: a week (or a day of it) is only counted when every NHL report came with something in it (`all_reports()`). An empty hits or goalie report
  used to make a week without hits, and three days after the week ended that would have stayed. The last count stays, not final, until the report is there.
- A week whose locked lineups can't be read (Fantrax has refused requests without an API key since Dec 16, 2026):
  `scoreboard()` scores it with each team's last locked lineup the snapshot kept (`last_lineups()`, the snapshot's
  `current.active`) and flags score.json `est: {period, fetched}`. The Live Scoreboard says so at the top, Home's
  tile and My Page tag it "estimated lineups", and `E.history()` never counts an estimated week (not even a finished
  one); `history()` and `week_days()` (the saved weekly history and the day-by-day flow) only use the week's own
  lineups, so such a week is missing from them. check_scoreboard.js expects every finished week that locked before
  the last Fantrax snapshot to be in the history. With no lineups at all the page says the week can't be scored.
- Game day in progress (until 4 AM Eastern): NHL live feeds. Box score = G, A, PIM, SOG, hits, blocks, takeaways,
  goalie lines (all exact vs the stats API on an 11-game night); play-by-play = special-teams points (a goal with
  more players on the ice than the opponent); Cor = counted from the play-by-play like every finished day
  (tools/pbp_cor.py, since 2026-12-13; before that 5v5 attempts x the model's SAT coefficient).
- Neither NHL API sends CORS headers, so the browser can't read them. The "Live scoreboard" Action runs
  `python tools/scoreboard.py --out score.json` every 10 minutes and force-pushes a one-commit `live-data` branch;
  the page polls raw.githubusercontent.com (CORS *) every 2.5 minutes and takes the file when it is newer than the
  build's `DP.league.score`. `DP_NOW=<iso>` pretends it is another time (the output is marked test and ignored by
  the site).
- Engine: `E.gamesFrom(p, wi, d0, today)` counts a game in progress for the share left (goalie GP counts whole games
  only); `E.history()` scores every finished week on the real schedule (category records, all-play, luck).

## Scheduler reality and the live session (2026-11-10)

**Partly replaced on 2026-12-23: see "The nightly on its own from January to the summer".** The timer that starts the live job is `live-wake.yml` now. When the nightly
starts: "End-of-night data refresh".

Scheduler reality + live session (2026-11-10):
- GitHub's cron barely fires here: zero scheduled live-score runs in the first 5 hours, Alerts ("hourly") at 19:46,
  23:47, 06:49, 17:38, 01:37. So `python tools/scoreboard.py --session` covers a night in one run: poll every
  live.everySeconds while games are on, wait up to live.waitHours for the next puck drop (schedule API), exit when
  nothing is within reach, and start its successor (workflow_dispatch with the job token) if it nears the 6-hour job
  limit. Finished games are cached in memory 20 minutes after they go final. refresh-data.yml and alerts.yml dispatch
  it at the end of every run; the session dispatches alerts.yml every 55 minutes (heartbeat).
- alerts.js windows no longer assume hourly runs: lock = first run within 8h (ntfy title dedupe, 12h cache) + "Last
  call" within 90 min when the lineup check still shows a problem; daily = first run 11:00-22:00 UTC; deadline = first
  run 13-24h before; weekly digest = first run on digest day from the configured hour while the previewed week hasn't
  locked, and alerts_email.py skips it if the subject is already in [Gmail]/Sent Mail (if that folder can't be read
  it only sends in the exact hour, as before).

## Live runs and fresh scores (2026-11-10 and 11)

**Partly replaced on 2026-12-11: see "live.waitHours 14 -> 20".**

- live.waitHours 9 -> 14 (2026-11-10): on Nov 10 every run that GitHub started between 06:00 and 14:50 UTC found the
  first puck drop (00:00Z) more than 9 hours away and left, so the evening depended on a later run happening to start.
  A waiting session sleeps in 30-minute steps and hands over to a successor at the job time limit; the repo is public,
  so the minutes are free. While it waits it also nudges the alerts job hourly.
- First full game night watched (2026-11-10, 7 games): the session that had been waiting since 14:48 UTC handed over
  to a successor at 20:05 and was publishing every few minutes by 00:29 UTC (4 games live, scores, clocks, shares
  left, 61 players on the ice). Cor for games in progress stayed flat in the first period: the shift-chart feed had
  0 rows for all four games, so live.corOk was false; the page now shows a note while that is the case.
- The hourly nudges from alerts.yml / refresh-data.yml each queued a live run behind the running session, and each
  was replaced by the next one, which showed as a "cancelled" run every hour. The wake step now checks for a live run
  that is in progress or queued and skips the dispatch.
- Live feed freshness (2026-11-11): raw.githubusercontent.com serves score.json with max-age=300, so on the first
  game night the page trailed the job by up to 8 minutes although the job published every 3. DP.scoreFeed.pull now
  asks api.github.com/repos/<owner>/<repo>/contents/score.json?ref=live-data (Accept: application/vnd.github.raw+json,
  CORS *, about a minute fresh) first. Anonymous visitors get ~60 API requests an hour; the page uses 24 an hour while
  the Live Scoreboard or Dashboard is open. On a refusal or failure it uses the cached file and stays off the API for
  20 minutes. flows_check.js covers API first, fallback, back-off and "never replace newer with older".

## Day by day through a week (2026-11-20)

- Batch 5 (2026-11-20):
  - Day-by-day matchup flow: `SB.week_days()` in tools/scoreboard.py scores each day of a week separately (single-day NHL
    range reports × the week's locked Fantrax lineup, same `team_totals` as the scoreboard) into
    raw/<season>/weekly/days_NN.json (a day is re-read until 3 days old, then kept; days without NHL games have no
    entry). `weekly_results()` in build_data.py refreshes the week in progress and the one before every night, reads
    older weeks from their file (computing a missing one once) and writes data/weeks/dNN.js (`DP.weekDays[n]`).
    Verified: the days add up exactly to every week's totals (0 mismatches over weeks 1-7).
  - pages-flow.js: `DP.loadDays`, `DP.matchFlow(n, a, b)` (cumulative totals after each day -> `E.liveOdds` with
    `sc.hist` so the rest of the week is projected from the locked lineup's own players, `E.restWeek(..., asLocked)`;
    the last day is scored with `E.weekVec` + `E.catResults` like the standings, goalie minimum included; `ok` = the
    days add up to the week), `DP.flowSwing` (the winner's lowest odds), `DP.flowChart` (SVG). Used by the Live
    Scoreboard ("Day by day" on every matchup, finished weeks and the one in progress with a "Now" point) and The
    Weekly (comeback / upset of the week, wire to wire, the chart of the comeback).

## live.waitHours 14 -> 20 (2026-12-11)
- A night's last final is around 05:00-05:30 UTC and the next first puck drop around 23:00-00:00 UTC, 17-19 hours
  later, so with 14 the run that followed the night (and started the data refresh) left, and the next evening depended
  on one of GitHub's timers firing in the afternoon. Dec 8-10 they did (16:46, 18:18, 20:56 UTC), but the scheduled
  live-score runs alone came 17 hours apart on Dec 10-11 (07:44 -> 00:45, after that night's first games had started).
  At 20 the session keeps watch through the day (30-minute naps, a successor every 5.3 hours, free on a public
  repository) and still leaves on days with no game within 20 hours (breaks, the offseason), when the scheduler takes
  over again. The alerts heartbeat now runs about hourly all day in season, which the alerts windows were built for.
  No code change: `session()` already handles long waits (check_live covers "out of time while waiting for tomorrow").

## Set lineups with F/D players; the goalie minimum in the final live score (2026-12-12)
- `E.lineup(roster, wi, {only})` (a lineup already set, e.g. the locked Fantrax lineup): everyone in it starts.
  Forwards and defensemen are placed first, then players eligible at both F and D fill whichever side has room.
  The old code ran the optimizer's "D first" pass, so a dual player started at forward was put at D and the
  sixth real defenseman dropped out of the projection.
- `E.liveScore`: once `odds.final` (the week is over) a team below `E.RULES.goalieMinGP` loses all four goalie
  categories; both short: those categories count for neither team. This is what `E.catResults` already did for
  the standings, so the live box score and the final result now agree. `E.liveOdds` returns `final`.
- Tests: check_weekly (a set lineup with an F/D player at forward projects 12/6/2 with everyone included) and
  check_scoreboard (final week, one or both teams short of the minimum). Both fail on the old engine.
- This season's 70 matchups re-scored: unchanged (optimizer 0.5504, locked 0.5944), so the case
  didn't come up in them.

## Tonight's lines in the live file (2026-12-13)
The live job also publishes every player's line so far tonight, not only the Fantrax lineups' totals: `live.gl` in
score.json = {NHL id: row} in the game-log format of `tools/research/game_log.py` without the day (skaters [team,
opponent, home, g, a, pim, sog, stp, hit, blk, tk, cor], goalies [team, opponent, home, started, w, ga, sa, sho,
minutes]; Cor counted from the play-by-play like everything else live). The staging app scores its own lineups from
it between nightly builds (the nightly game log takes over a day once it has it). A busy night (13 games, ~500
players) adds about 22 KB to the file. Checked in `tools/test/check_live.py` on a made-up game.

## Live odds: goalies in a game being played (2026-12-23)

The rest of a week (`E.restWeek`) keeps two things apart for goalies: the starts still to come (`agg.m`, `agg.gpmf`) and the games they are playing
right now (`agg.on`, from `goalieOn()`): who is in net (the live lines, else the listed starter, else his share of starts), the share of the game
left, his chance of the win from the score, and of the shutout. The live feed gives a goalie's win and shutout at the final horn only, and the draw had
whole starts only, so from puck drop to the horn that night's goalies counted for nothing: on the week's last night a level W category read as a sure tie.
`E.liveOdds` needs `sc.live.games` and `sc.live.gl` for this; without them (old files) it goes by `left` and his usual win share. Not backtested: the
finished weeks (`calib_days.js`) have no games in progress.

# 4. Projections and their backtests

## Rest-of-season blend backtest (2026-12-12)

**Partly replaced: see "Goals in the rest-of-season blend" (2026-12-12: goals lean on shots, k 10) and "Rest-of-season blend: less preseason weight with little NHL
history" (2026-12-23: a smaller k for skaters under 120 NHL games).** The other k's are today's (`ROS_K`, `ROS_K_G`).

- The in-season projection (`season_to_date()`): per category, rate = (k x preseason rate + stat so far) / (k + GP so
  far), so the preseason projection counts as k games of evidence. The old k's were set by hand. Backtest: this
  season's NHL stats split three ways (games to Oct 26 / Nov 9 / Nov 25 as evidence, the per-game rate from then to
  Dec 11 as the target; 575-639 skaters and 62-63 goalies with 3+ / 2+ target games), with each player's Fantrax
  preseason projection (`p.pre`) as the prior. Loss = squared error of the target-period totals divided by its games
  (skaters, W, SHO), shots against for SV%, minutes for GAA. Grid k = 0..500 and "preseason only".
- Result (pooled over the three splits; loss vs the old k): PtD 25 (0.976), G 40 (0.993), A 40 (0.993), PIM 150
  (0.985), SOG 15 (0.982), STP 30 (0.986), Hit 20 (0.995), Blk 45 (0.983), Tk 20 (0.983), Cor 50 (0.998); goalies
  W 15 (0.986), GAA 20 (0.996), SV 10 (0.962), SHO 15 (0.977). The best k was within the same range in each split.
  Adopted the skater values, and k = 20 for all four goalie categories (between the old values and the noisier
  goalie optimum: 62 goalies). Preseason only is 2-18% worse than the blend, season-to-date only 7-170% worse.
  Caveat: the splits overlap (one season); re-run it at the end of the season (the scratch script is simple: fetch
  `SB.range_stats()` for the two windows and grid-search k) before changing these again.
- Found on the way: Fantrax's 2026-27 projection file gives Semyon Varlamov 21 GP, 3.14 GAA and a .000 SV%, so his
  rest-of-season SV% blended to .179 and his value sank. `fill_projected_sv()` now fills a .000 projected SV% from the
  straight line of projected SV% on projected GAA over the other projected goalies (Varlamov: .896; residual SD of
  that line .007), flags it (`p.svFill`), and the player page says so.

## Goals in the rest-of-season blend (2026-12-12)
- Before: goals blended like every other category, rate = (40 x preseason rate + goals so far) / (40 + GP).
- Now (`ROS_G_MIX`, `SH_PRIOR` in `tools/build_data.py`): the goals evidence is 0.3 x goals so far + 0.7 x shots so far x his
  normal shooting %, with k = 10. Normal shooting % = goals / shots over the last three NHL seasons, pulled toward last
  season's rate for his position with 120 shots (the same norm as Buy Low / Sell High; 300 shots from 2026-12-12, see
  "Normal shooting %: a heavier pull"). `p.ytd` keeps the real goals.
- In-season backtest (`python tools/research/ros_goals_backtest.py [end date]`, needs the NHL stats cache or network;
  same three splits as the ROS backtest, 1,828 player-splits to Dec 11): goal error 0.964 of goals-only at k = 40; better
  in each split (0.962 / 0.952 / 0.980), for preseason 30-goal scorers (0.958) and the rest (0.966). Goal weight 0.5
  (k 15) 0.974, shots only (k 10) 0.978. D points (Pt-D) gain nothing from the same swap (0.998), so it is unchanged.
- Year-to-year check on MoneyPuck.com's public season summaries 2018-2025 (prior = the last three seasons' goal rate,
  evidence = one season, target = the next season's goals per game; 2,008 players): goals only best k 65; 0.3 goals + 0.7
  shots x normal SH% 4.8% lower error (k 10); 0.5 goals + 0.5 MoneyPuck expected goals 5.6% lower (k 35); all three
  together 7.4% lower (k 15). MoneyPuck's expected goals are not used in the build (they can't be backtested inside a
  season: the public file is season-to-date only), and on their own they predict next season's goals worse than shots
  x normal SH% (MSE 0.00630 vs 0.00565 per game; personal finishing skill matters), so Buy Low / Sell High keeps its
  shots-based expected goals. Goalies: MoneyPuck goals saved above expected per shot barely predicts next season's SV%
  (r 0.15; the goalie's own SV% r 0.24), so the goalie blend is unchanged.
- Effect tonight: mean |change| in full-season projected goals 1.0 over 820 skaters with games; hot shooters fall
  (McDavid 48.0 -> 39.3: 21 goals on 94 shots, 22% vs a normal 13.8%) and cold ones with shots rise (Reinhart 37.0 -> 40.9).

## Opponent factors in the weekly projections (2026-12-12)

`build_data.opponent_factors()` reads the NHL stats API's per-game team reports (`team/realtime` and `team/summary`
with `isAggregate=false&isGame=true`, through `nhl_api.team_games()`, which pages them sorted by gameId and teamId)
for this season and last, and writes `DP.nhl.opp.t[team]` into data/league.js:

- "against" factors (`SOG`, `Hit`, `Blk`, `G`): what the team's opponents record against it per game, over the league
  average per team-game. A skater facing that team gets that multiplier on shots, hits, blocks, and on goals, assists,
  Pt-D and STP (the goal factor).
- "for" factors (`SF`, `GF`): what the team records itself. A goalie facing it gets them on shots and goals against;
  save % follows from the two, shutout odds scale as a Poisson zero (e^-GA). Wins were left alone until 2026-12-12
  (now the `W` factor: see "Goalie wins against the opponent").
- Each factor = (this season's sum of game ratios + K x prior) / (games + K), prior = 1 + W x (last season's factor - 1).
  K and W per factor are in `OPP_FACTORS` (SOG 20/0.8, Hit 15/0.5, Blk 20/0.5, G 60/1.0, SF 15/0.5, GF 45/0.5).

The engine (`buildOpp()` in engine.js) turns them into per-team, per-week multipliers (`E.om`) and per-day ones for
the week in progress (`E.omDay`, used by `E.gamesFrom`). Each team's multipliers are divided by its season average,
so season totals and values are unchanged; only the week-to-week mix of opponents moves. `E.games()` and
`E.gamesFrom()` return the multipliers as `k`; `addSkater`, `addGoalie` (through `gRates`) and `weeklyValue` apply
them. With no `DP.nhl.opp` (old data, a failed fetch) everything runs as before.

How it was chosen (scratch scripts, data from the same API): every 2025-26 and 2026-27 game, each team's count
predicted from its own rate so far (blended with last season) times the opponent's factor built from earlier games
only. Poisson deviance cut with the coefficient fixed at 1: SOG 5.3%, Hit 5.0%, Blk 4.3%, G 1.0%, Tk 0.1% (dropped),
shots against 7.1%, goals against 1.2%. The 2012-2025 MoneyPuck team game files showed large arena (scorer) effects
for hits and takeaways (arena factor SD 0.18-0.27, year-to-year r 0.75), but the spread fell from about 0.20 to 0.07
from 2024-25 on (the NHL's tracking change), and on 2026-27 an arena term made predictions worse, so there is none.
Fantasy check (this season's 70 finished matchups, data as of each lock, factors as of each week's first day,
locked lineups): weekly mean error down 1-2% for G, A, 2G+A, GAA, flat to -1% elsewhere; matchup log loss
0.5586 -> 0.5552.

## Availability backtest (2026-12-12)

**Partly replaced on 2026-12-12: see "Rest-of-season games: the injury list, then the long-run share" (games left in the season) and "Injuries week by week" (an injured
player's weeks).** The weekly share of a healthy player (`p.av`) still works as below.

Availability = the share of his team's remaining games a player plays; weekly projections are rate x team games x
availability, and rest-of-season games are games so far + availability x team games left. The old rule took the
preseason projected share (GP / 84) as 20 games of evidence plus every game so far, and a player with no NHL games yet
kept his whole preseason projection (Matt Savoie: 0 of EDM's 34 games, still projected for 76). A player sent to the
AHL after 27 games kept about 75% availability for weeks.

New rule (`availability()` in `tools/build_data.py` -> `p.av`; `prepPlayer()` in the engine uses it):
- Evidence by fantasy week: games played / team games, the latest week weighted 1, the week before 0.5, then 0.25 ...
  (goalies 0.9 per week). Weeks a player spent on the injury list (IR/OUT on any night that week) and missed games are
  left out; the injury itself is handled from tonight's list (`E.injuredOut`), so a player coming back is not
  punished twice. Day-to-day listings are not left out (tested: leaving them out was worse, even for players who were
  day-to-day at the cutoff).
- Prior: the preseason projected share counts as 2 games (goalies 5).
- Skaters only: being in tonight's Daily Faceoff lineup (`p.dep.ln`, chart updated within 4 days) counts as one more
  game played; out of it, one game missed. Not used for a player on the injury list.
- Players with no NHL games yet get the same treatment: same per-game rates, games = availability x games left.
- A player the NHL lists with no team (his NHL page was read and has no current team) is an unsigned free agent: no
  games until he signs (`no_team()` in `season_to_date`). Until the fourth data audit (2026-12-18) this held only when
  he hadn't played this season and the availability step had no record of him, so 16 free agents kept small
  projections: a released goalie (Jonas Johansson, 4 GP for OTT: 7.8 more games on TBL, his export team) and players
  whose export team gave them a record (Safonov VAN, Tynan COL: 3.1 each). Now it holds either way, for this season's
  games and the long-run share alike. Their label is unchanged (the export's team): unsigned draft picks have no NHL
  team either, and there the export's team is the one holding their rights. Evander Kane, unsigned all season,
  kept his preseason 74 GP and topped the dashboard's free agents in December 2026. A signing gives him a team, and the
  usual projection, in the next build. The label shows "no NHL team" where Fantrax's export says "(N/A)", and a free
  agent the export had no team for who has signed since shows his new team (engine.js, `p.t`).
- Stored history: `raw/2026-27/avail/weeks.json` (games played per completed fantasy week, from the NHL stats API's
  date-range reports) and `raw/2026-27/avail/injury_days.json` (each night's injury list; backfilled from the nightly
  commits of `tools/research/injuries.json` since 2026-09-26).
- Fourth data audit fixes (2026-12-18). (1) A finished week was stored by the first build after it ended and never read
  again. The build of Dec 14, 04:15 UTC ran before the NHL's report had TBL @ STL from the night before, so week 11
  was stored one game short for those 38 players (16 owned): skaters about 0.06 low (Hedman 0.881, should be about
  0.946), goalies about 0.04 (Binnington). A week is now read again each build until a build three or more days after
  it ended has read it (`AV_SETTLE`, "f" in the file: the date that read it), like the game logs' and Cor's three-day
  re-read; weeks 1-10, read on Dec 12 and equal to the game logs, were marked as settled. (2) A traded player's weeks
  were meant to be measured against the team he played for, but the summary report has no team field (every stored
  week had none), so they were measured against his team now: Braden Schneider, NYR to BUF, 0.931 instead of about
  0.981; other traded players 0.003-0.006. The team now comes from the game logs (`_gl_teams()`: the team in each of
  his games that week; two teams in one week still use his team now). The game logs are written after the build, so a
  week's last night counts from the next build. Every stored week's games played matched the game logs exactly
  except week 11's 38 players. (3) The build worked out 0 for players sent down with no recent games (Cole Beaudoin,
  Zach Dean), but zeros were left out of league.js and the engine fell back to projected GP / 84 (3-5% of their team's
  games a week); a worked-out 0 is now written. Rebuilt with the fixes: 47 players' availability moved (17 owned),
  e.g. Hedman 0.881 to 0.946, Carlson 0.913 to 0.974, Schneider 0.931 to 0.981, Binnington 0.314 to 0.350, matching
  the audit's recount. Checked in `tools/test/check_avail.py` (re-read window, an empty answer, traded players).

Backtest (scratch scripts; NHL stats API weekly games played, injury lists and Daily Faceoff lineups as committed each
night): cutoffs after weeks 4, 5, 6, 7 and 8; target = each player's games over the next week, the next two weeks, and
the rest of the data (to Dec 11); about 1,000 skaters and 85-90 goalies with a projection or a game. Squared error vs
the old rule (average over the five cutoffs, every cutoff better):

| | next week | next 2 weeks | rest of data |
|---|---|---|---|
| skaters, healthy at the cutoff | 0.58 | 0.60 | 0.68 |
| skaters, everyone | 0.74 | 0.75 | 0.80 |
| goalies, healthy at the cutoff (k 5, 0.9/week, no lineup term) | 0.87 | 0.81 | 0.80 |

The grid was k 1-15, weekly weight 0.3-1.0, lineup 0-8 games. The best values moved little between the horizons
(next week liked k 1 and 0.4; the rest of the data k 3 and 0.5-0.6); k 2, 0.5 and one lineup game is within 1-2% of
the best everywhere. A two-speed version (recent availability fading toward a slower long-run one over the weeks
ahead) gained under 1% and was left out. Caveat: the longest horizon tested is seven weeks; a star who misses two
weeks while listed day-to-day (Nikita Kucherov in December) drops to about 45%, which is what this season's data
supports but may be low for March. Re-run the backtest later in the season with the stored files.

## Takeaways: the NHL tracking change (2026-12-12)
Weekly Tk projections ran high every week (actual / model 0.74-0.92, 0.81 overall, in the weeks 1-10 re-score).
The cause is the NHL's 2024-25 change in how takeaways are tracked: league takeaways per skater-game were 0.389 /
0.408 / 0.388 in 2021-22 / 22-23 / 23-24, then 0.267 in 2024-25 and 0.256 in 2025-26 (giveaways went from 0.41 to
0.82 the same year), and this season is lower again (0.223 by Dec 11, 0.87 of 2025-26). `project_tk_cor` blended
2023-24 takeaways at face value (weight 0.6), so a veteran's Tk prior was up to a third too high.

Fix: (1) each older season's Tk is scaled to the 2025-26 league level before the blend (x0.66 for 2023-24, x0.96 for
2024-25; `TK_LEVEL`, published as `league.ros.tk`); (2) in season, the preseason Tk rate is multiplied by this season's
league takeaway level against 2025-26, pulled toward 1 with 500 skater-games (`TK_ENV_K`). Test: the same three
splits as the rest-of-season blend (games to Oct 26 / Nov 9 / Nov 25, target Tk per game from then to Dec 11, skaters
with 3+ games after the cutoff):

| cutoff | old error | era fix only | era fix + this season's level | projected / actual, old -> new |
|---|---|---|---|---|
| Oct 26 | 1 | 0.908 | 0.857 | 1.23 -> 1.08 |
| Nov 9  | 1 | 0.947 | 0.917 | 1.19 -> 1.04 |
| Nov 25 | 1 | 0.970 | 0.955 | 1.14 -> 1.01 |

Shrinking this season's level toward 1 with 3,000 skater-games was worse at every cutoff (0.870 / 0.921 / 0.956), so
the shrink only covers the first night or two. Applying the same in-season level to the other categories: SOG and Blk
about 1% better, G / A / Pt-D 0-1% worse, PIM and STP 2-10% worse (both run high early in a season), Hit mixed; not
used. The remaining small over-projection at the early cutoffs comes from the league's takeaway rate still drifting
down through the fall (0.908 of 2025-26 by Oct 26, 0.870 by Nov 25).

## Cor regresses (2026-12-12)

**Replaced on 2026-12-12: see "Projection spread: every category pulled toward its average".** `ROS_COR_SHRINK` is the `Cor` entry of `ROS_SHRINK` now, still 0.8. This
season's Cor is counted, no longer translated: "Cor from play-by-play".

Weekly Cor projections for locked lineups ran high too (actual / model 0.825 over weeks 1-10). Not the translation:
Fantrax Cor equals 1.045 x SAT + 0.103 x PP minutes - 0.070 x SH minutes - 0.027 x GP to rounding (correlation
0.999998 over 2,463 player-weeks, every week's total within 1). The projection is too spread out: at the three
ROS_K cutoffs, the top quartile by projected Cor per game was projected 2.36-2.46 and did 1.66-1.79 afterwards, and
their season-to-date rate (2.3-2.8) overstated it as much; the slope of actual on projected was 0.73-0.81. A bigger
k alone made it worse (the season-to-date numbers overshoot too), so the blended rate is pulled toward the average
blended rate: `ROS_COR_SHRINK` = 0.8 (squared error per player 4.5% / 1.8% / 1.1% lower; 0.75 about the same, 0.6
worse at the later cutoffs). The level stays a little high (average blended 0.13-0.16 per game against 0.05 after
the cutoffs for the same players); the season-to-date average did not predict that drop, so it is left alone. A
uniform pull toward the mean leaves z-scores (dynasty values, rater) unchanged; it narrows weekly Cor margins.

## Takeaway and Corsi projections: season weights, backtested (2026-12-12)
Fantrax projects neither, so `project_tk_cor` blends the last three NHL seasons (weights 1 / 0.8 / 0.6) with a role
prior counted as K games (Tk 30, Cor 40). Those numbers were set by hand; now tested.
- Takeaways (`tools/research/tk_proj.py`, ten NHL seasons): predict each skater's Tk per game in season s (20+ GP,
  2019-20 to 2025-26, 4,610 player-seasons, GP-weighted) from s-1..s-3 and a role prior fitted on s-1, lag seasons
  scaled to the tracking level of s-1; the break year 2024-25 left out of the totals. Current settings: RMSE 0.1308 per
  game (last season alone 0.1603, prior alone 0.1552). Best on the grid (1 / 0.5 / 0.4, K 40): 0.1298, 0.7% lower and
  worse than the current settings in four of the six seasons. Kept as is.
- Corsi (`tools/research/cor_proj.js`): only 2022-23 to 2025-26 have shot attempts (p.h in data/league.js), so two
  targets: 2025-26 (Fantrax's real Cor, three lags) and 2024-25 (the build's Cor estimate, two lags), 1,289
  player-seasons. Current 1.796 per game; older seasons are worth much less: 1 / 0.3 / 0.1 gives 1.733 (3.5% lower;
  better in both targets; anything from 1 / 0.3 / 0.15 to 1 / 0.1 / 0.1 within 0.3%), the prior's K about the same
  from 40 to 80. Corsi is an on-ice number that follows the team and the linemates, which change from year to year.
- This season as an out-of-sample check (617 skaters with 15+ GP, their Cor per game to Dec 11 against each preseason
  rate): 1.923 -> 1.871 per game (2.7% lower), correlation 0.610 -> 0.633, with K 40 slightly better than 60 here.
- Adopted: Cor weights 1 / 0.3 / 0.1 (`W_COR`), K_COR 40 unchanged; Tk unchanged. `p.tkc[5]` = Cor's weighted games
  (the player page says so). Owned skaters' dynasty-value ranks moved 2.6 places on average (551 skaters); the most:
  Tyson Foerster 175 -> 272 (his 2025-26 Corsi was far below his earlier seasons; projected Cor -13 -> -40). Market
  Movers books it to the 2026-12-12 projection break (tools/value_history.js BREAKS), not to the players.
- In season: the new preseason Cor is the prior of the rest-of-season blend (`ROS_K`, `ROS_SHRINK`). On the same three
  cutoffs as the ROS_K backtest (Oct 26 / Nov 9 / Nov 25, target Cor per game from then to Dec 11, 579-678 skaters),
  the rest-of-season Cor error is 3.3 / 2.8 / 0.5% lower than with the old prior at the current k 50 and pull 0.8.
  Re-fitting both with the new prior gives k 40 and 0.8, 0.04% better on average, so they stay.

## Shots and blocks: the projections' own level (2026-12-12)
A per-category look at the blend's level (actual after each cutoff / blended projection, skaters with 3+ games after):
G, A, Pt-D, Hit, PIM and STP within about 5% once blended; Blk 0.91-0.95 at every cutoff for owned and unowned alike;
A for owned players 1.06-1.10. Correction tested: scale each preseason rate by the ratio of what the projected
skaters did so far to what their preseason rates said over the same games (all skaters with a projection). Per-player
squared error vs no correction at the three cutoffs, full / half weight:

| cat | ratio at cutoffs | full | half |
|---|---|---|---|
| SOG | 0.947 / 0.949 / 0.952 | 0.970 / 0.977 / 0.994 | 0.980 / 0.986 / 0.996 |
| Blk | 0.982 / 0.980 / 0.972 | 0.979 / 0.977 / 0.979 | 0.989 / 0.988 / 0.989 |
| Tk  | 0.898 / 0.876 / 0.863 | 0.940 / 0.967 / 0.984 | (same as the TK_LEVEL route, which is kept) |
| PIM | 1.088 / 1.124 / 1.079 | 1.033 / 1.086 / 1.023 | worse |
| STP | 1.123 / 1.179 / 1.118 | 1.022 / 1.085 / 1.020 | worse |
| G, A, Pt-D, Hit | 0.97-1.06 | 1.000-1.011 | 1.000-1.005 |

So `PROJ_LEVEL` = SOG and Blk at full weight (`PROJ_LEVEL_K` = 500 skater-games at the projected rate added), published
as `league.ros.tk.proj`. The assists gap for owned players is not a level thing (the ratio is 1.02 for everyone) and is
left alone.

Goalies (same night, same splits; goalies with 3+ games after the cutoff): the projected goalies allowed 1.090 / 1.097 /
1.091x the goals per shot their preseason SV% implied (league SV% .890-.891 so far against projections near .900) and
1.025 / 1.033 / 1.028x the goals per 60. Moving the preseason SV% (as goals per shot) and GAA by those ratios before the
k = 20 blend: SV% squared error (shot-weighted) 9.3 / 6.6 / 2.5% lower, GAA (minute-weighted) 1.9 / 1.4 / 0.5% lower;
half weight gave about half. `G_LEVEL_K` = 500 shots / 1,000 minutes at the projected rate; published as
`league.ros.tk.proj.GoalsPerShot` and `.GAA`. W (actual / blend 0.96-0.99) and SHO (too few) left alone.

## Projection spread: every category pulled toward its average (2026-12-12)

**Partly replaced on 2026-12-23: see "Toward players with his ice time".** Pt-D, G, A, SOG, STP and Tk are pulled toward players with his ice time (`ROS_ICE`), no longer
toward everybody. PIM, Blk, Cor and the goalies are as below.

The Cor finding generalizes. Regressing each skater's per-game rate after a cutoff on his blended rate (same three
splits, 580-680 skaters with 3+ games after each cutoff) gives slopes under 1 almost everywhere: Tk 0.72-0.76, G 0.75-0.77
for goals alone (0.89-0.93 with the build's shots mix), PIM 0.75-0.82, A 0.79-0.92, SOG 0.84-0.87, Blk 0.84-0.90, Pt-D
0.82-0.97, STP 0.84-1.00, Hit 0.98-1.05. A slope under 1 means the projections are too spread out. By band, most of it is
the bottom half running 17-21% above projection (Pt-D, A, PIM, STP); the top 5% averaged about 0.90 of projection for
points, assists and shots over the two outer cutoffs (0.97 / 0.83 for Pt-D), about 1.0 after the pull.

`ROS_SHRINK` (rate' = average + s x (rate - average), average = games-so-far weighted blended rate, Pt-D over
defensemen): Pt-D 0.85, G 0.9, A 0.85, PIM 0.8, SOG 0.85, STP 0.9, Hit 1.0, Blk 0.85, Tk 0.75, Cor 0.8 (the per-player
optimum at each cutoff, rounded toward 1). Matchup re-score (calib_weeks with the shrink applied to each lock night's
p26; `SHRINK` / `SHRINKG` environment options of tools/research/calib_weeks.js): log loss /
Brier on 70 matchups: none 0.5586 / 0.1665; Cor only 0.5577 / 0.1661; these values 0.5529 / 0.1636; milder (0.9-0.95)
0.5552 / 0.1648; stronger (0.7-0.85) 0.5509 / 0.1626. The stronger set is past the per-player optimum and 70 matchups
is a small sample, so the per-player values are used.

Goalies (`ROS_SHRINK_G`, 47-70 goalies per cutoff): SV% best s 0.45-0.65, SHO 0.3-0.35, W 0.7-1.1, GAA 1.0-1.1. Used SV%
0.6 and SHO 0.5 (conservative); neutral on the matchup re-score (0.5534), kept so goalies and skaters are pulled alike
(without it the skater-only pull moved value from skaters to goalies).

Dynasty values: future seasons scale from this season's WAR (engine `dynastyOf`), so the pull reaches DV. Top-50 ranks
moved 3.2 places on average; established stars came down against prospects (the replacement level rises with the
fringe, and the top is pulled in), the top player about 13%. `tools/value_history.js` now has model breaks: values and
WAR before 2026-12-12 are shifted by each player's step that night in data/values.js, so Market Movers and the pages
that read it do not show the model change as a crash (history.json keeps the raw numbers).
The breaks live in `tools/model_breaks.js` (2026-12-13) and the Prospect Radar uses them too: data/radar.js shifts each
prospect's stock before a break by his step across it, ranks on the shifted stock and shows the break's note, and
`tools/prospect_radar.js` re-scores its whole history when engine.js changes (an engine hash in history.json), as
value_history.js does. Before that the Radar's 7-day moves disagreed with Market Movers (Martone -23.2 vs -3.1). After,
for the 295 prospects on both pages the 7-, 14- and 30-day moves match (median gap 0, 95% within 0.25; the largest is
Cole Hutson's 30 days, +32.9 stock vs +29.1 value, which are different measures).
The weekly odds' variance settings were re-checked on top of the pull (tools/research/calib_weeks.py --fit on a
calib_weeks.js run with SHRINK/SHRINKG): the refitted multipliers moved by 0.05 or less from the ones fitted before
(Pt-D 1.04 -> 1.09, A 1.07 -> 1.11, SV% 1.13 -> 1.08, the rest within 0.03) and the loadings by 0.03 or less, and every
variant scored better on the pulled projections (locked lineups, multipliers + shared factor: log loss 0.5770 ->
0.5752; optimizer lineups 0.5516 -> 0.5483), so the engine's settings are kept.

## Rest-of-season games: the injury list, then the long-run share (2026-12-12)

**Newer numbers on 2026-12-23: see "Injuries and goalies again".** Same method; the return curves have games to December 21.

- The build's season projection was games so far + `av` x his team's games left (`season_to_date`). `av` is a
  next-few-weeks number (recent weeks weigh most, games missed while day-to-day count, injured weeks left out), and the
  injury itself was only handled week to week (`E.injuredOut`). So a player out for months kept nearly every game left
  (Bedard, OUT with a "Months" listing: 56.6 games), and one who missed a few games day-to-day lost a big share of the
  whole season (Kucherov, day-to-day, `av` 0.45: 50.4).
- `tools/research/injury_return.py`: every nightly injury list in git (77 lists, 2026-09-26 to 2026-12-12; Daily
  Faceoff, `tools/research/injuries.json`) against the NHL game logs: for each listed player, how many of his team's
  games until his next NHL game. Kaplan-Meier means, censored at the last game log; groups by the list's expected
  return, or its status when it gives none. Restricted to 40 games, everyone: day-to-day 4.5, DTD with no estimate
  6.8, week-to-week 13.8, OUT 13.3, IR 18.9, months 24.1. `--write` saves the return curves the build uses
  (`injury_return.json`, players projected for 40+ games before the season: fringe players who heal and go to the AHL
  never "come back" in the NHL logs), kept while 50+ nights are still followed (about 20 games), then the last ten
  games' return rate carries on. Expected games missed of the next 54: day-to-day 4.0, DTD 5.5, week-to-week 10.5,
  OUT 13.1, IR 14.1, months 17.4, season all. A preseason label still on the list in December ("In camp") uses the status.
- `tools/research/ros_games.py`: cutoffs after weeks 3-8, target = each skater's games over the rest of the stored weeks.
  Players on the list at the cutoff (518 player-cutoffs): squared error 48.3 games^2 before (bias +3.9 games), 22.0
  with the expected absence off first and the long-run share after it (bias -0.4); 25.5 if the long-run share still
  counts day-to-day weeks; 29.9 with curves from only the lists before each cutoff (shorter follow-up). Players not on
  the list: 11.73 before, 11.67 with day-to-day weeks left out; the weights (k 2, 0.5 a week back) stay the best of the
  grid for the long run too.
- Build: games left = long-run share x (team games left - expected games missed for his listing). The long-run share is
  `av` with day-to-day weeks also left out and no lineup term (`availability()` returns both; goalies: the same as
  `av`). `p.mis` = the expected games missed (shown on the player page). `p.av` and everything week to week is unchanged.
  `E.remGP` (games left, used for MNR graduation timing and the player page) now reads the build's number (season
  projection - games so far) instead of `av` x games left.
- On the 2026-12-12 data: 106 listed players lose 1,310 games in all. Bedard 56.6 -> 42.4, MacKinnon (IR) 71.8 ->
  58.1, Kucherov 50.4 -> 72.9, Sergachev 51.4 -> 71.2, Demidov 29.5 -> 43.2. Rostered dynasty values: 87 up, 173
  down (the replacement level rises with healthier projections), Kucherov -11.4 -> -0.2, Sergachev 1.6 -> 11.4,
  MacKinnon 4.8 -> -4.4.
- Auction prices: `calibrateAuction` fit the 2026 prices on this season's WAR as it stands, so whoever is hurt this month
  moved every projected 2027 price (this change alone raised the fitted price per WAR 5%). It now values 2026-27 as a
  normal season at this season's rates (`E.futureWar(p, 0)`, the games he usually plays), the way the 2026 bidders saw
  it; the same change of data then moves it 1.7%. The 2026 market's total value rises with it (the unowned pool holds
  more part-timers), so the 2027 scale rose 0.84 -> 0.95; the 60 highest projected 2027 prices +10%. Dynasty values
  don't use these prices. Not backtested: there is one auction so far.
- Value history, the season sim and the Prospect Radar's last night re-scored.

## Injuries week by week (2026-12-12)
- The weekly model (`E.games`, `E.gamesFrom`) gave every player his share of each week's games and left injuries to
  `E.injuredOut`: out for whole lineup weeks (IR/OUT with no estimate: the week being set, week-to-week 2, months 8,
  season all; day-to-day never), then fully back. Only lineups the app picks used it; the live odds (`E.restWeek`) and
  the season sim's lineups (`E.leagueWeeks`) counted an injured player in full.
- Now a player on tonight's list (`E.injGroup`, the build's groups) is back for his team's game j from the list's night
  with chance 1 - curve[j] (`DP.league.ros.inj`, the curves of `tools/research/injury_return.json`) and once back plays
  his long-run share (`p.al` from the build, as the season projection). Games before the list's night count 0. Mean and
  variance use the return time: games n out of the run, E[n] = sum b_j, E[n^2] = sum over pairs of b at the earlier
  game; goalies get the mixture distribution of whole games for the 2-GP minimum (`injGames`).
- `tools/research/injury_weeks.py`: the night before weeks 3-10, every skater on the list (projected 40+ games), his
  games that week and the next. Squared error, the week being set / the week after: old rule 1.63 / 3.11, curve with the
  weekly share 1.25 / 1.94, curve with the long-run share 1.19 / 1.78 (bias -0.1 / -0.1); curves from only earlier
  lists 1.29 / 2.08. The rule's misses were IR/OUT the week after (4.71 / 4.13: counted fully back) and day-to-day the
  week being set (2.9: counted in full).
- Lineups the app suggests still leave out a player the rule has out that week (no lineup advice starts an injured
  player); a lineup already set (Fantrax's, `only`) keeps him with these games. Dynasty values move a little through the
  weekly calibration (58 rostered up, at most +0.6). Season sim re-run.
- Same day, after scoring it on matchups (`tools/research/calib_weeks.js --score --inj --al`, the 70 finished matchups,
  each night's data with today's engine; `--inj` gives older nights today's curves, `--al` their long-run shares from
  `injury_weeks.py --al-out`): the plain curves made the odds worse. Optimizer lineups (what the site shows before the
  lock): log loss 0.5586 (old rule) -> 0.5864; the lineups teams locked: 0.5870 -> 0.6147. The reason is that managers
  know more than the list. Locked lineups, weeks 1-10 (`tools/research/injlocked.js`, the same nights): 99 short-term
  listings (day-to-day, DTD/OUT/IR with no estimate) played 1.46 games a week; the curve had 0.83, full health 2.5; the
  games landed 0.39 of the way from the curve to full health (0.33-0.44 leaving any one week out; squared error 2.35 ->
  2.04 out of sample). Over all listed players the curves are unbiased (-0.1 a week): the managers' choice is the
  information. Listing age and "played since the listing date" added little (stale listings are rare: 54 of ~3,500,
  and those players still missed the next game 78% of the time).
- `E.INJ_ADJ`: in a set lineup (`E.teamWeek` with `only`, `E.restWeek` with the locked ids) each game's chance he is
  back b becomes b + 0.4 (1 - b) for short-term listings; before the lock (the optimizer's ranking, suggested lineups,
  odds for weeks not locked, the season sim) a day-to-day listing counts as healthy (b = 1); IR/OUT and longer
  listings keep the curve, and the weekly rule still leaves IR/OUT out of suggested lineups for the week being set.
  Result: optimizer lineups 0.5549 (vs 0.5586 old rule, -0.004 SE 0.003; vs 0.5864 plain curves, -0.032 SE 0.013);
  locked lineups 0.5980 (vs 0.5870 old rule, +0.011 SE 0.012: within noise; category-level log loss over ~1,000
  category results 0.6332 -> 0.6304 better). Tried: the 0.4 shift on suggested lineups too (0.5772), 0.6 (0.5731),
  day-to-day as healthy everywhere (0.5658 / locked 0.5808: better matchups but squared error in locked players' games
  3.32 vs 2.04, so not used for set lineups).

## Normal shooting %: a heavier pull (2026-12-12)
- `SH_PRIOR` (tools/build_data.py) and `LUCK.shPrior` (pages-luck.js, Buy Low / Sell High): 120 -> 300 shots of the
  league rate in a player's normal shooting %. 120 had never been fitted.
- Year to year (`python tools/research/edge_predict.py`, part A; every skater with 20+ shots in 2022-23 to 2025-26 and
  NHL EDGE rows before, 2,380 player-seasons; target = his goals in season t given his shots in t, norm from t-1..t-3):
  goal error by weight 60 / 120 / 200 / 300 / 400 / 600 / 800 / 1000 = 17.00 / 16.34 / 15.99 / 15.89 / 15.95 / 16.23 /
  16.55 / 16.84. Each held-out half (players by id parity, seasons early/late), relative to 120: 300 = 0.981, 0.964,
  0.953, 0.992; the weight picked on the other half was 250-400.
- In season (`python tools/research/ros_goals_backtest.py 2026-12-11`, now printing the weights; the blend as used,
  goal weight 0.3, k 10): 300 = 0.9937 of 120 (0.9934 / 0.9930 / 0.9951 by split). Heavier weights kept improving in
  season (1500: 0.985) but the four-season test turns against them from about 500, so 300.
- Effect (a local build with the same inputs): full-season projected goals change by 0.25 on average over 530 skaters,
  at most 1.6 (Draisaitl 52.5 -> 50.9: 29 goals on 124 shots); Buy Low / Sell High flags lean less on a player's own
  past finishing.

## Goalie wins against the opponent (2026-12-12)
- `OPP_FACTORS["W"]` = ("against", "wins", K 20, W 0.5): the share of games teams win against that opponent per game,
  over .5 (every NHL game has one winner, so the league rate is exactly .5), blended with last season's like the other
  factors. In the engine (`gRates`) a goalie's win rate per start is multiplied by the week's (or day's) W factor over
  his team's season average, capped at .9.
- NHL games (`python tools/research/opp_wins.py`): fit on a season's first half plus last season, predict each team's
  second-half games from its own first-half win share (what a goalie's win rate carries) with and without the
  opponent: Brier score 0.957 / 0.961 / 0.981 / 0.986 / 0.972 of the base in 2022-23 to 2026-27 at K 20 W 0.5 (log
  loss 0.6728 -> 0.6515 in 2022-23 at the best setting there); K 20 W 0.5 is within 0.3% of the best setting in every
  season.
- This season's matchups (`calib_weeks.js --score --inj --al --opp`, factors as of each lock from
  `opp_wins.py --weeks`; nights before 2026-12-12 have no opponent data of their own): the wins category, optimizer
  lineups, log loss 0.6490 -> 0.6392, Brier 0.1575 -> 0.1530, squared error of the W margin 2.239 -> 2.175; locked
  lineups 0.6595 -> 0.6538, 0.1627 -> 0.1602, 2.233 -> 2.189. Whole matchups: 0.5501 -> 0.5504 (optimizer), 0.5933 ->
  0.5944 (locked), within noise.
- Spread across teams as of 2026-12-12: SD 0.18 (lowest Carolina 0.61 and New Jersey 0.69, highest Toronto 1.23 and
  Vancouver 1.48).

## Model checks on 12 weeks (2026-12-23)

What each means for a manager is in `docs/wip/model-changes.md`. Ranges are 90%, resampling matchups by week, players, goalies,
teams or trades. One rule: a change has to beat today's model on data it wasn't fitted on.

### Were the odds right?

**The season simulation's `noise`: replaced on 2026-12-24, see "How sure the season odds are".** It is `E.SEASON_NOISE` = 0.06 now.

`tools/research/asof.py` rebuilds the season-to-date projection as of any past day from the game logs, the counted Cor and
`p.pre` (its self-check rebuilds tonight's to 0.1% of the rate); `asof_weeks.py` writes rates, availability and opponent factors
at each lock; `calib_weeks.js --score --season --inj --asof` runs today's engine on them; `odds_check.py` scores the result.
- 84 matchups, weeks 1-12. Log loss / Brier: 50/50 0.693 / 0.229; better record so far (fitted on the other weeks) 0.647 /
  0.204; the site's calls as made 0.547 / 0.168, slope 0.76 (0.59-0.98); today's model 0.511 / 0.151, slope 1.15 (0.89-1.50),
  locked lineups 0.523 / 0.154. Weeks 11-12, after December's fits: 0.492 / 0.160 (locked 0.360 / 0.102).
- Scoring the locked lineups with the lineup-already-set injury rule (`locked: true`) in calib_weeks.js corrects the earlier runs.
- 1,260 category calls: slope 1.00 (0.83-1.19). No skill in PIM (0.28) and Tk (0.21), little in G and SHO; A too unsure (1.68,
  1.22-2.34). A steady factor per category wouldn't hold: Pt-D, A and STP ran 4-9% over the projection to week 10 and 4-10%
  under it after.
- Mid-week odds (`calib_days.js`, 497 points): slope 1.11 (0.87-1.41). Blk (1.37) and 2G+A (1.32) are still a bit unsure.
- **Season simulation, tested, not used.** From each lock, the odds of a playoff spot after week 12 and the size of the error in a
  team's category points (`season_noise.py`). The error summed over h weeks grows like 2.3^2 h + 1.05^2 h^2: a lasting error of
  1.05 points a week (0.25-1.51), and `noise` 0.035 in `E.simSeason` stands for 0.43. A value picked on weeks 1-6 (about 0.06)
  described later weeks better, and the odds' Brier went from 0.118 to 0.112, but resampling teams the change is -0.015 to
  +0.001 and it helps 5 of 14. Rerun after the regular season; if it holds, 0.06 is the value to try.

### Toward players with his ice time
`ROS_ICE` in `tools/build_data.py` (published as `league.ros.ice`). The plain pull of `ROS_SHRINK` brought fantasy starters toward
an NHL average full of third-liners: over the locks of weeks 3 on, skaters in locked lineups did 1.07 (Pt-D), 1.09 (A), 1.09 (STP),
1.05 (SOG) and 1.07 (G) times their projection. Now Pt-D, G, A, SOG, STP and Tk are pulled toward a line per position on ice time
and power-play time per game (1.04, 1.06, 1.06, 1.03, 1.05).
- This season (`ros_refit.py`): games after the locks of weeks 11-12, error against the plain pull 0.976 Pt-D, 0.982 G, 0.987 A,
  0.976 SOG, 0.987 STP, 0.990 Tk; strengths fitted on locks 4-9 alone gave 0.966-0.987. Three past seasons (`ros_past.py`, a
  5/4/3 average of the seasons before standing in for Fantrax's projection): 0.90-0.97 over the rest of the season.
- Matchup log loss 0.519 -> 0.511 (-0.013 to -0.003), locked lineups 0.532 -> 0.523 (-0.014 to -0.004).
- Not used: other k's (0.99-1.01 on later weeks); blocks (one past season 0.89, the other two 1.01-1.05); PIM, hits, Cor. In past
  seasons hits wanted k 5-10, this season's locked lineups didn't.
- Values: owned players move 0.4 points on average, Schaefer +7, Drysdale +6. `tools/model_breaks.js` finds the date
  of the first night with it by itself. `node tools/test/check_season.js` needs data from the same build in all files (league, career, sim, values).

### Injuries and goalies again
- `injury_return.py --check`: curves as known on December 11, scored on the 681 player-nights since: 2.49 games missed expected, 2.44
  actual. Against November 1's curves the error is 0.960 (0.925-1.005), against December 1's 1.020 (1.004-1.041): more nights no
  longer help the first ten games, only longer follow-up changes the tail (Months 17.4 -> 21.1 of the next 54). Rewritten with
  games to December 21.
- `goalie_ros.py`: k 5, lam 0.9 for goalies' starts is still the best of 35 settings, over two weeks and to the last game; the ten-week
  window (`AV_WEEKS`) costs nothing (0.996). k 20 and the pulls for W, GAA, SV% and SHO: refits 0.97-1.03 on later weeks and
  0.96-1.03 on held-out past seasons (`ros_past.py --goalies`), every range across 1.

### Shot quality in the goals projection: waiting for data
data/mp.js is in git only since December 12. `moneypuck.py` now files the first download of each week in
`raw/<season>/moneypuck/<Monday>.json` (`--backfill` did the first three from git). With eight or so (early February): add
individual expected goals as a third kind of evidence next to goals and shots x normal SH% in `asof.py`, fit the mix on the early
weeks, and score the goals after the later ones as `ros_refit.py` does.

## Rest-of-season blend: less preseason weight with little NHL history (2026-12-23)
- `ROS_K_NEW` (tools/build_data.py): a skater's preseason number counts as k x (0.25 + 0.75 x his NHL games over the last three seasons / 120)
  games, all of k from 120 on; goalies unchanged. Published as `league.ros.kNew`, said on the Rules page and in the "preseason counts as ..." line
  of a player page (`kShare()` in player-page.js), checked on hits in `check_weekly.js` (the one category with no level and no pull). Test:
  `tools/research/young_k.py [--past]`; numbers in docs/wip/model-changes.md, 7. `asof.py` has the same rule and rebuilds the build's rates.
- A local build without the network needs these in tools/cache first (through tools/nhl_api.py), or it says "no games yet" and stops: the date
  ranges `<Sep 1>_<yesterday>`, the last 14 days, this week so far, and `team_games()` of this season and the last.

## Backtests with more than our 84 matchups (2026-12-23)
- `tools/research/pairs_check.py`: any model change scored on every pairing of the locked lineups (91 a week), ranges over teams and weeks. Use
  it before `calib_weeks.py`'s 84 matchups, which are too few for anything small.
- `tools/research/practice_leagues.py`: made-up leagues of real players' past weeks for `E.simSeason`'s `noise`. `past_weeks.py --fetch` first. The first
  version (0.035 stays) had rosters that never changed. **Replaced on 2026-12-24: see "How sure the season odds are".**
- `tools/research/goalie_shots.py`: GAA = (1 - SV%) x shots faced (his and his team's), better in five past seasons, not in our lineups. Re-run in
  February; `asof_weeks.py --cfg '{"gsa":[20,1,1]}'` then `pairs_check.py` for our own weeks. Everything tried and left alone: model-changes.md, 8.

# 5. Week odds, season simulation and playoffs

## Stakes, odds history, scorecard and the precomputed season sim (2026-11-20)

**Partly replaced on 2026-12-23: see "Season totals, odds after a result, projected records".** The stakes set each matchup both ways in every simulated season; they no longer
count the seasons in which it went one way.

  - Stakes: `E.simSeason` counts, for the first unplayed week, each team's playoff / title outcomes split by winning or
    losing that matchup (`r.stakes` = {wk, pW, poW, poL, chW, chL}); `DP.stakes(sim)` in pages-season.js orders the
    matchups by (playoff swings + 3 x title swings) x 4p(1-p), with live odds while the week is played. Shown on the
    Playoff Picture and the Dashboard (when the swing is 3+ points).
  - The sim also splits the week after (`r.stakesNext`, playoff odds only); `DP.stakes(sim, week)` picks either. The
    Weekly Preview adds "Playoff odds at stake" lines and the matchup of the week (card and chat text).
  - "Since your last visit": `DP.fillSinceLines(root, me)` (pages-lines.js) fills `[data-since-lines]` from data/depthlog.js
    after the Dashboard renders.
  - Odds history: `tools/value_history.js` also runs the season sim for each night (`E.baseSim()` tonight, 800 seasons
    for backfilled nights, only for the nights the history keeps) into `history.odds` / `DP.values.odds`
    ({team: {po, ch}} aligned with dates). A full re-score now takes about 2 minutes. Charts: `DP.teamLinesChart`
    (generic), `DP.teamValueChart`, `DP.oddsChart` (Playoff Picture); Team Hub odds tile adds the 30-day change.
  - `DP.oddsBetween(from, to)` (pages-movers.js): playoff odds on the nights nearest two dates; The Weekly (`#wk-odds`)
    and the Power Rankings lines use it.
  - Standings: "Odds, 30 days" column (`DP.oddsSpark`, fixed 0-100 scale; filled via `tbl.update()` after the history loads).
  - Model Scorecard logging (live from 2026-11-20): `tools/value_history.js` `score()` also records `call` = every
    matchup of the next lineup lock (E.simWeek 6000, optimal lineups with injuries benched; [a, b, win, tie, expected
    cats for a]); `put()` keeps the latest pre-lock night per week in `history.calls` / `DP.values.calls`.
  - Model Scorecard (pages-scorecard.js): `DP.modelCalls()` joins `DP.values.calls` with `E.history()` (favorite's side),
    `DP.modelScore(M)` = Brier, calibration bins, upsets. Weeks still open show their calls (frozen at the lock or still
    updating). Backfilled for weeks 1-8 with `node tools/value_history.js --backfill` (3.5 min locally).
  - Precomputed season sim: `tools/presim.js` (nightly, after value_history) writes data/sim.js (`DP.simPre` = {built,
    day (ET), lw, nw, n, res, alt}); app.js boot sets `E._bsim` from it when all keys match. `node tools/presim.js --check`.
    The nightly runs ~22:30 ET, so the build's own date alone covered only the last hour or two of each day and every
    device re-simulated (~2 s of a slow phone's start-up) the rest of the time. Since 2026-12-11 `alt` also covers the
    next two Eastern days: presim re-runs itself as `--at <ms>` in a child process with only the wall clock faked
    (`global.Date` subclass; `DP.nowOverride` would also move `E.dataDay`), at 12:00 UTC and 03:00 UTC+1 day of each
    (morning / late evening, so a lineup lock in between is covered), dedupes by (day, lw, nw), and stores `res` on an
    alt entry only when it differs from the build's run. Today the result doesn't depend on the clock at all (checked
    across the Dec 14 lock), so the alt entries carry no `res` and data/sim.js stays ~10 KB. `DP.simPreFor(SP)` in
    app.js picks the matching entry (also used by flows_check).
  - Scenario Builder (pages-scenarios.js): `E.simSeason({force: {'week|a|b': 1|-1}})` re-draws a picked matchup until the
    picked side wins (identical random stream without picks). `DP.encodePicks/decodePicks` (`#/scenarios?f=`),
    `DP.runScenario(P, n)`. Goalie minimum watch: `DP.goalieWatch(sc)` / `DP.goalieWatchHtml` (pages-live.js).
  - Season Simulator (pages-sims.js) opens on tonight's run (`E.baseSim()`, n 1500, default settings: instant when
    data/sim.js is current, and the same odds as every other page); "Run again" or any other setting draws a fresh sim.

## Weekly matchup calibration (2026-12-12)

**Partly replaced on 2026-12-23: see "Shutouts are counts, and an MNR graduate can be released".** Shutouts aren't drawn from a curve any more. How good the odds are today:
"Were the odds right?".

The Model Scorecard showed the weekly matchup calls were too sure of the favorite: weeks 1-10, favorites expected to
take 54.5 of 70 matchups took 48; those given 80-90% won 69%.
- Data: `node tools/research/calib_weeks.js out.json [--score]` (needs a full clone: `git fetch --unshallow`). For every
  finished week it loads data/league.js from the last night before that week's lock (git history), scores it with the
  current engine and stores each matchup's category model (means, variances, goalie games) for the optimizer's lineups
  and for the lineups actually locked (week_NN.json), plus what happened (E.history()). `--score` prints log loss,
  Brier and a reliability table of E.simWeek itself. `python tools/research/calib_weeks.py out.json [--fit]` prints the
  z-scores per category, the residual correlations and (with --fit) leave-one-week-out scores of the fixes.
- Findings (70 matchups): most counting categories had about the right spread, but Corsi margins varied 2.7x the model
  (linemates share their on-ice shots, so a team's Corsi is not a sum of independent players), SV% 1.6x, GAA 1.3x, PIM/Hit/Blk
  1.2x, Tk 0.7x; and a team's categories move together within a week (mean residual correlation 0.17; A-STP 0.53,
  A-PtD 0.48, G-STP 0.36). The sim drew every category independently, which understates how often a team wins or
  loses many categories at once.
- Changes in engine.js: DISP PIM 3.6, Hit 1.75, Blk 1.5, Tk 0.9; COR_VAR 78; GA_VAR 1.35 (goalie GA variance); a shared
  factor per simulated team-week (`E.CAT_LOAD`, `E.catZ(nrm)`) in E.simWeek, the live odds and the season sim.
  Leave-one-week-out: log loss 0.568 -> 0.551 (optimizer lineups), 0.601 -> 0.578 (locked lineups). The engine's own
  sim on weeks 1-10: log loss 0.575 -> 0.559, Brier 0.173 -> 0.167, favorites expected 52.1 vs 49 won.
- Side effect, intended: category weights are phi(0) / (sd of a weekly margin), so the new variances re-weight player
  value: Corsi's weight drops a third, SV% and GAA ~15%, PIM/Hit/Blk 7-9%; Tk rises 15%. Mean change in an owned
  player's dynasty-value rank: 5.6 places of 625. E.PROSPECT_MODEL 4 -> 5; the radar, Market Movers and the season
  sim were re-scored with the new engine so their histories show no fake movement.

## Mid-week odds (2026-12-12)

**Newer numbers on 2026-12-23: see "Were the odds right?".** On 12 weeks Blk and 2G+A are still a bit unsure. Goalies in a game being played: "Live odds: goalies in a game
being played".

The Live page's odds during a week (`E.liveOdds`: the totals so far plus a simulation of the rest of the week from
each team's locked lineup) had never been checked against results. `node tools/research/calib_days.js` (full clone)
replays every finished week: for weeks 1-10 it loads the data as of the night before the lock (git history), the
lineups each team locked and the real day-by-day totals (data/weeks/dNN.js), and scores the odds at the start and
after each day against the final result (70 matchups, 413 mid-week points).

- Matchup odds: log loss 0.58 at the start, 0.51 after the first quarter of the week, 0.49 at halfway, 0.39 at three
  quarters, 0.21 before the last day. They are a little too sure in the 50-80% range (favorites at 60-70% won 53%)
  and a little too unsure above 90% (99% won). Widening or narrowing the whole rest-of-week spread (x0.85, x1.2, x1.4)
  only trades one end for the other: log loss 0.4192 / 0.4210 / 0.4259 against 0.4171 now, so it stays.
- By category (calibration slope: 1 = right, above 1 = too unsure): mid-week SV% 1.80 and GAA 1.20, the rest
  0.83-1.44. Cause: the live simulation draws a team's goalie starts, and then drew goals against and shots against
  each with a spread that already included the uncertainty in the number of starts (counted twice), and independently
  of each other (more shots bring more goals, so SV% moves less than two independent draws make it). The weekly
  model before the lock (`E.catVec`) already used the covariance.
- Fix (`E.LIVE_GS`): the rest-of-week aggregate keeps the per-start spread of the goalie totals (`agg.gs`), and the
  live draw uses it, with goals against drawn given the shots against. Mid-week SV% log loss 0.4922 -> 0.4623 (slope
  1.80 -> 1.25), GAA 0.5039 -> 0.4995 (1.20 -> 0.98), wins and shutouts unchanged; matchup log loss the same within
  the simulation noise (0.4171 / 0.4175 mid-week, 0.5836 / 0.5821 at the start). The category odds on the Live page are
  the main gain. Blocks (slope 1.44) stay as they are: before the lock the same category ran too sure (0.51 on 70
  matchups), so there is no single spread to fix.
- Whole-matchup calibration slope with the fix, resampling matchups (300 bootstraps): mid-week 0.98 (90% range
  0.80-1.23), first half of the week 0.99, second half 0.97, start of the week 0.82 (0.54-1.21). The 50-80% bins
  above are within that noise, so no extra tempering. By category only Blk (1.43, 1.11-1.83) and 2G+A (1.29,
  1.04-1.65) sit clear of 1; with 15 categories one or two at that level is about what chance gives. Recheck when
  more weeks are in: calib_days.js prints these slopes and ranges at the end.

## No odds before the auction (2026-12-23)

- With last season's deals run out, September's rosters have 10 to 17 of 20 starting places signed, and the season sim read
  that as strength: on a made-up September 10 (tools/test/newseason_kit.js, today's contracts) four teams were above 99% to make
  the playoffs, and one with 17 places filled was a 50% title favorite. The same in the summer for next season's title share
  (a 65% favorite in July).
- `E.auctionDue(y)` in engine.js says whether a season's auction is still to come: y = 0, this season, only until its first
  lineups lock; y = 1, the next, only once this one is over. It counts the league's starting places (12F/6D/2G a team) with a
  salary signed for that season, MNR players left out, and the auction is to come while that is under `E.AUCTION_FULL` (90%).
  On 2026-12-23 no team had fewer than 19 of 20; for next season the league stood at 162 of 280.
- Pages ask `DP.early(y)` (util.js) and say one of its sentences instead: `DP.earlyText`/`earlyHtml` where odds, projected standings
  or a status would be, `DP.earlyNote` over what is still shown (matchups, category ranks, pickups), `DP.earlyTile` in the
  tiles. `DP.poPct` answers "–" as a safety net. Dynasty power leaves its this-season part out, picks count as the middle of
  their round (`E.slotDist` is null), and the win-now weights are pulled toward 1 by one more step of `E.CONTEND.shrink`.
- The nightly history (tools/value_history.js) keeps no odds for those nights either, or October's odds chart and "30 days ago" would
  start from them. When the engine changes, only the nights of the season in the settings are scored again.
- A new page with a season's odds has to ask too: check_season.js lists the ones that don't.

## Season totals, odds after a result, projected records (2026-12-23)

- **What the projection fields are.** `p.p26` is a whole season at the rest-of-season rates, with GP = games so far + games
  left. It is neither a player's season total nor what he has left, and pages that printed it as one were off (3+ goals for 68
  skaters). `p.r` = those rates per game from here; `DP.finProj(p, i)` = the season total (so far + games left x p.r; a goalie's
  GAA and SV% from his goals, minutes and shots so far plus the games left). WAR stays p.r over all his games on purpose.
- **Check**: `node tools/test/check_proj.js` (a few seconds, no browser) draws Players and its CSV, every player page, Compare,
  Leaderboards, Free Agents, Buy Low / Sell High, Hot & Cold and the Season Sim, and compares the numbers. It fails when a page
  that isn't on its list starts reading `p26`.
- **Odds after a win or a loss** (`stakes`, `stakesNext` in `E.simSeason`): each matchup of the next two weeks is set both ways
  inside every simulated season, with the random numbers a Scenario Builder pick uses (one stream per season, matchup and side;
  the playoffs replayed from the same point of the main stream), so `force`, the stakes and `DP.winCost` agree to the last digit.
  Counting the seasons a team happened to lose in reads low, because a loss also says the season's strength draw was a weak one.
  15,000 seasons, week 14 loss, counted / set: Book Hockey HC 66.9 / 71.1%, Wags8210 26.6 / 28.5%, Kalamazoo 86.6 / 88.0%.
  Played for real (100 drawn week 13s with a loss put in the standings, 300 seasons from each): 76.3, 23.7 and 86.7%, ±0.5; set 76.3,
  24.3 and 87.1%; counted 75.4, 22.0 and 85.8%. Redraws that can't change who is in (or this week, the seeds) are skipped; the
  simulation takes about twice as long as without them (0.6 s against 0.3 s here), and what-ifs (`force`, `weeks`) leave them out.
- **Projected record**: the expected result of every matchup left (`E.expStandings`), on the Season Sim's first view too. The average
  of the simulated seasons can sit a category off it.

## Shutouts are counts, and an MNR graduate can be released (2026-12-23)
- `E.catVec(...).sho` = `{w, p}`: the team's chance of a shutout per start and the chances of 0, 1, 2 ... shutouts in the week (binomial, mixed over
  the goalie-games distribution). `E.matchupProbs` compares two of those exactly; every simulation draws from the same counts with
  `E.shoDraw(sho, starts, z)`: `simWeek`, `simSeason`, `liveOdds`, the sandbox's play-out (fx-season.js). A new simulation must do the same, or
  its tie share won't match the other pages. `E.W8.SHO` and the scouting weights use `E.shoGain` (half of P(level) + half of P(one behind)),
  not φ(0)/σ. `mu`/`va` for shutouts are still there for the expected number. Checks: `check_weekly.js`. Why only shutouts: model-changes.md, 9.
- An MNR player's seasons after graduating never add up to less than 0 (`valueYears`), because his team may release him. `E.costPath`
  still signs him for two years, as teams did with 16 of 17 graduates in 2026, so cap space and the planner count the ELC. Checks: `check_trade.js`.
- **The saved histories on the preview branch.** `check_season.js` (movers, odds history, presim) and `check_radar.js` compare data/values.js, data/radar.js
  and data/sim.js with the branch's own engine. On main the nightly scores them again by itself. On the preview, while its engine.js differs from
  main's, run `bash tools/rescore_staging.sh` after every merge of main's nightly data (or in the middle of it: it settles the conflicts in data/ and
  raw/ with main's side), then commit the five files it names. The matchup calls "as made" (`asCalled`) stay the live site's.
- The published preview still reads main's data files, scored with main's engine, so Market Movers and the value line on a player's page can end off
  the value beside them. `DP.valuesOff()` (pages-movers.js) says so in one line there, only on the preview and only while it is so.

  Until December 24 its season odds were the live site's too (data/sim.js). `own_numbers()` in tools/assemble_site.sh now works them out at each deploy, with
  the preview's formulas on tonight's data, and takes the preview branch's own data/values.js and data/radar.js when they go up to the same night
  (tools/rescore_staging.sh). What `tools/build_data.py` works out (model changes 1, 2 and 6, docs/MODEL_CHANGES.md)
  comes from `tools/preview_numbers.sh`: the nightly job builds the same night once more with the preview branch's code, after the live data is committed
  (no Fantrax, its own settings with the live league's values over them, a check of rosters, contracts and projections against the live file), and
  `own_players()` in tools/assemble_site.sh puts the files that differ into /staging/data/. A deploy between two nights takes them from the published
  preview again when they belong to the same night (data/preview.txt has the sum of the live league.js); if not, the preview shows the live numbers. If
  that second build fails the live site doesn't notice.

# 6. Prospects, the draft and World Juniors

## Prospect model (2026-11-10)

**Replaced on 2026-12-12: see "Prospect scoring evidence, backtested on real drafts" (skaters: K 96, steeper for teenagers) and "Goalie prospects: odds measured on real
drafts" (goalies: the form moves the odds, not the value).**

Prospect model (2026-11-10): E.prospect used the single most recent season with >= 8 GP but ignored it below 15 GP,
so from game 8 to 14 of a new season a prospect was valued on draft slot alone, then jumped to a small-sample pace.
Now E.nhleBlend: every line this season and last in a league with an NHLe factor, weighted by games x recency
(1 / 0.65) x 2 for NHL games; age multiplier min(3.3, 1 + 0.5 per year under 22) for non-NHL lines and
min(2, 1 + 0.12 per year under 25) for NHL lines; shrunk to the draft-slot prior with K = 48 weighted games.
Goalies: SV% vs approximate league averages (E.G_BASE), +45% / -30% at most, full weight at ~40 weighted games.

## Prospect Radar (2026-11-10)

**Partly replaced on 2026-12-12: see "Prospect career odds: age counts" and "Goalie prospects: age, and past goalies like him".** The chance of a career no longer climbs to
85% at 40 NHL games.

Prospect Radar (2026-11-10):
- Pool = E.prospectPool(): rostered MNR + unowned <= 22 with < 82 NHL GP + unowned 2026 NHL draft picks Fantrax hasn't
  added (synthetic players from DP.prospects.draft2026, id/key 'n' + NHL id). "Stock" = dynastyOf(copy as MNR, rem = 1):
  value as an MNR asset with the full season counted, so unowned players get a real number (their DV is ~0 because a
  free agent's future seasons aren't controllable) and nothing drifts as weeks lock. Keys are 'n' + NHL id so history
  survives Fantrax adding a player.
- tools/research/scrape_news.py: NHL.com content API (forge-dapi.d3.nhle.com/v2/content/en-us/stories?tags.slug=
  playerid-<id>; use `headline`, `title` is often a slug) + RSS feeds in tools/research/feeds.json. Feed match = full
  name in the headline, or in the summary under a headline matching RELEVANT (prospects, roster moves, injuries...);
  recaps and game threads are dropped. Google News RSS is not used (its feed terms restrict it to personal readers).
  EliteProspects / EP Rinkside / PuckPedia / FCHockey / Oilers Nation return 403 to scripts: left alone.
  Output raw/<season>/prospects/news.json (45 days, 12 per player).
- tools/prospect_radar.js: runs the real engine in a vm context on data/league.js + data/prospects.js, appends tonight
  to raw/<season>/prospects/history.json (v, g, s, c, e, k per player per date; nightly for 21 days, Mondays before),
  writes data/radar.js (value + rank at every kept date; games/points/NHL GP/projection/model read at now, -7, -14,
  -30 days and the first night). `--backfill` re-scores this season's nightly data commits in git with today's engine (needs a
  full clone), the kept nights only and the newest first. The nightly does the same by itself when engine.js changed, for 240 seconds
  (`SECS`; it is stopped after 300): what isn't done by then goes on the next night from `"from"` in history.json. When the prospect model changes: bump E.PROSPECT_MODEL, run --backfill, commit history.json;
  check_radar.js fails in the nightly sanity step if the models differ.
- Model changes made while building it: goalie "if he makes it" value was a flat 5 WAR (a top-ten starter; a goalie
  picked 40th was worth ~8x a forward picked 40th). Now E.gPeak = mean of max(0, WAR) over the 64 NHL goalies with the
  most projected GP (1.83 today). P(NHL) was a step at 40 NHL GP; now E.careerOdds ramps from the draft-slot rate to
  85% at 40 GP (95% at 82 for skaters), so crossing game 40 is no longer a one-night spike.
- Data fix: two 2026 picks (Kent Sauer #136, Ryan Brown #155) were name-matched to players born in the 1970s. The
  build now rejects a landing page whose draft year isn't 2026 (or birth year < 2003 with no draft record). fix_text()
  repairs team names the NHL API serves double-encoded (BÃ­lÃ­ TygÅ™i -> Bílí Tygři).
- Mock Draft pool now takes unowned prospects from the Radar pool (stock > 0.15) instead of E.P free agents with
  DV > 0.2, which was always empty.

## Draft Center and Mock Draft (2026-11-14)

- Draft Center and Mock Draft, live (2026-11-14; assets/js/pages-draft.js, tools/research/draft_tracker.py):
  - The September boards (tools/research/board_2027-2029.json, make_boards.py) were a one-time build. The 2027 class
    is now read every night from Tankathon's big board: one page with rank, bio and this season's GP/G/A/P plus
    Tankathon's NHLe for ~92 players (the page repeats some blocks: first one per rank wins), and from NHL Central
    Scouting via api-web.nhle.com/v1/draft/rankings/2027/{1-4} (404 until the January midterm list; the site says so).
  - Tankathon shows LAST season's line, labelled "25-26 GP", for a player with no games yet this season (Noah
    Davidson on 2026-11-14). The tracker stores that as `ls` with its season and never as this season's `s`;
    check_draft.js asserts it.
  - raw/2026-27/draft/tracker.json: per player (name key = ascii letters of the name, shared with the site's
    DP.draftKey), rank history [[date, rank|null]] stored on change and dated by Tankathon's update, stat snapshots
    [[date, gp, g, a, pts, nhle]] stored when GP changes, Central Scouting entries. Seeded with the September
    board's Tankathon ranks (dated 2026-09-10), so movement is Tankathon vs Tankathon. data/draft.js = rows + news.
  - Nightly order: draft_tracker.py fetch -> scrape_news.py (now also tracks every 2027-2029 board name, filed as
    d27:/d28:/d29:<key>; a name the Radar already follows stays with the Radar) -> prospect_radar.js ->
    draft_tracker.py publish. Two feeds added for draft coverage: the CHL and Recruit Scouting.
  - A Fantrax player counts as "in Fantrax"/owned for a 2027 prospect only if born in 2008 or later (a name match with
    an older player is ignored). Owned 2027 prospects are left out of the mock pool (none today).
  - Draft Center tabs: 2027 class (live rank, movement since September / 30 days / last board update, this season,
    P/GP vs last season, NHLe, preseason consensus, Central Scouting, projected league pick, curated profile, 📰),
    risers and fallers with the reason, a report per player (#/draft?p=<key>[&y=2028]), a news wire across the
    2026-2029 classes, the 2026 NHL draft with this season and Radar rank/stock, league drafts with each pick's stock
    change this season, 2028/2029 watch lists with reports. Old #/draft?tab=b2027 links open the 2027 class (the tabs' addresses since December 24: `DP.MOVED_PART.draft`).
  - Mock Draft moved here from pages-warroom.js. Queue (localStorage dp_mockq_<team>), odds = 500 drafts from the
    current point for each of your later picks, DP.mockProjection() = 300 all-AI drafts (~0.4 s, cached per engine
    version) for the Draft Center's "League pick". The mock's internals are on DP._mock for check_draft.js.

## Development curves and Draft Race (2026-11-21)

**Partly replaced on 2026-12-23: see "Fewer pages".** Draft Race is a card on Draft Picks now.

  - Development curve (pages-devcurve.js): `DP.devCurve(p)` / `DP.devCurveCard(p)` on player pages (skaters <= 25).
  - Draft Race (pages-draftrace.js): `DP.draftRaceData(sim)` (rows by expected slot from the base sim's `r.slot`,
    `holders` = every 2027 pick valued for its current owner), `DP.slotPickValue(slotOdds, round)` (= E.pickValue for
    2027 picks), `DP.winCost(t, n)` (next matchup forced as a win and as a loss, seed 9091, 1,000 seasons each).
    My Page widget `draftrace`.

## Prospect career odds: age counts (2026-12-12)

**Goalies replaced on 2026-12-12: see "Goalie prospects: age, and past goalies like him".** With all 261 there was an age effect for them too.

Past-prospect comps (below) showed the model's odds well above what similar past prospects did for players past 21 with
a few NHL games. `tools/research/career_age.js` measured it: every 2005-2016 skater pick (nhle_backtest.json.gz) as
the model saw him after each of his first six seasons after the draft, while still under 200 NHL games (13,146 looks at
2,288 skaters), the model's odds against whether he reached 200.
- Old `E.careerOdds` (slot or evidence rate + 30% of the rest phased in over 10 games, then e^(-g/110), no age):
  right for teenagers, too high after: with NHL games, age 22 61% (50% made it), 23 61% (41%), 24+ 59% (33%);
  without any, 23 8% (3%), 24+ 8% (2%). By games: 1-19 41% (28%), 20-59 66% (46%).
- New (skaters): past `age0` 21 (age on Jan 1 of the season, `E.prosAge`), the base rate falls 0.46 in log-odds a year,
  the lift (0.08 of the rest, at the first game) fades e^(-0.35/yr) and tau (60 games) grows e^(0.25/yr).
  -log-likelihood 4952 -> 4670; fit on even draft years and tested on odd (and back) 4674. Every age and games band
  now within a few points (age 23 with games 43% vs 41%; 24+ 34% vs 33%; 120-199 games 88% vs 94%, a little low).
- Goalies keep the old form (lift 0.3 over 10 games, tau 30); too few to measure an age effect.
- The looks were at season end, so a prospect's games count to the end of this season: NHL games so far + `E.remGP`
  (his expected games from here; 0 in the backtest, where projGP is 0). Returned as `pros.gEnd`. Mid-season this
  matters: Wallinder (24, 18 games so far, in the lineup) is 40% with the ~47 he should have by April, 26% on 18.
  Goalies use it too (their 100-game line), so goalie prospects starting in the NHL this season rise a little.
- `E.prospect` returns `ageJ`; the radar's "Chance of an NHL career" row shows the step "X% at his age" for anyone
  past 21. PROSPECT_MODEL 10 (radar history re-scored with --backfill). Owned prospects' total dynasty value -1%;
  the biggest drops are 22-24-year-olds in the minors with a few NHL games or none (Ufko 61% -> 33%, Lysell 63% ->
  25%, Cormier 38% -> 11%); prospects up in the NHL this season rise a little (Ilya Protas 80% -> 90%).

## Past prospects like him (2026-12-12)
`data/pcomps.js` (`tools/research/prospect_comps.js`, rebuilt by hand like injury_return.json): the 2005-2016 skater
picks as the model saw them after each of their first six seasons (age on Jan 1, `E.nhleBlend` peak, evidence games,
main league, NHL games then; 12,588 looks at 2,282 players, 371 KB with each one's NHL id, loaded only on a prospect's player page or radar
report) and what they became (career GP through 2025-26, peak pts/82 at peak ages in today's scoring). `DP.pcompsFor`
(pages-comps.js) takes the 20 nearest of the same position by log NHLe peak (scale 0.25), log draft slot (0.5; undrafted
= 230), age (0.5 years) and log(1 + NHL games) (1), one look per player, and the card shows the 8 closest with what they
became, how many of the 20 became regulars and the regulars' median peak, next to the model's odds. Checked leaving
each draft class out (looks 1-2 seasons after the draft): the regular share of the 20 nearest has log loss 0.45 against
0.49 for the 20 nearest by draft slot alone, so the neighbours carry real signal. A current prospect's NHL games are
matched at the end of this season (so far plus expected, `pr.gEnd`, as the career odds use), since the past picks'
looks are season totals; the goalie card does the same.
- Left out of the comps (2026-12-12): four picks whose careers ended with their death, not their play (Alexei Cherepanov,
  died 2008; Vitaly Anikeyenko, Alexander Vasyunov, Daniil Sobchenko, Lokomotiv Yaroslavl crash 2011). Cherepanov showed
  as a "never played" comp. Now 2,282 players, 12,588 looks; the draft-slot and career-age tables keep them (4 of 2,551).

## Goalie prospects: age, and past goalies like him (2026-12-12)
- Age: `tools/research/goalie_age.js` (run from the folder holding goalie_picks.json) looks at the 2005-2016 goalie
  picks after each of their first six seasons while under 100 NHL games (1,544 looks at 261 goalies, as for skaters
  in career_age.js). The odds were fit on looks 1-2 seasons after the draft (ages ~19-21) and had no age term, so
  older goalies kept a teenager's odds: real vs model, no NHL games: 21 17% / 27%, 22 10% / 29%, 23 7% / 29%, 24+
  6% / 25%; with NHL games: 22 59% / 72%, 23 52% / 70%, 24+ 46% / 66%. Fit: the base falls 0.55 in log-odds per year
  past 20 (E.CAREER.ageG0 / ageBaseG; slower games credit for older goalies didn't help: tau multiplier 0 on all
  looks). Log-likelihood -684.7 -> -581.6 in sample, -592.1 fit on even draft years and tested on odd and back
  (even fit 0.45 / odd 0.70). With it every band is within 4 points except under-21 with NHL games (n 25, 68% real,
  61%). E.prospect passes his Jan 1 age for goalies too (pr.ageJ). E.PROSPECT_MODEL 11.
- Comps: `tools/research/goalie_comps.js` -> data/gcomps.js (39 KB; loaded only on a goalie prospect's page or radar
  report). Each goalie pick's looks after seasons 1-6 (until 100 NHL games): age on Jan 1, E.goalieForm score, its
  weighted games, pro share, main league, NHL games then; plus career NHL GP through 2025-26 and GP-weighted NHL SV%.
  `DP.gcompsFor` takes the 20 nearest (one look each) by log draft slot (scale 0.35), age (1 year), form score (0.35),
  log(1 + weighted games) (0.7), pro share (0.35) and log(1 + NHL games, his to the end of this season = pr.gEnd)
  (1). Held out by draft class (looks 1-2, 379): log-lik with the share who reached 100 games (smoothed toward the
  slot rate, m 4) -173.9, slot alone -184.6, the in-sample odds model -169.7; scales 0.5 / 0.5 gave -176.3, 20 vs 30
  neighbours made no difference. Shown for goalies under 50 NHL games by season's end and 25.5 or younger (the pool
  has 25 looks at 50-99 games and 27 at 25+). The comps are what led to the age term: they had older goalies far
  below the model (Dmitri Gamzin, 23.7, no NHL games: 1 of 20 made it, the model said 51%).
- Arrival (`tools/research/goalie_eta.js`, E.G_ARRIVE / E.gArrive): the 2005-2014 goalie picks who reached 100 NHL
  games, looked at from each Jan 1 age 19-23. With under 10 NHL games by then, their NHL games in the next six
  seasons (scaled to 82-game seasons: 2012-13 48, 2019-20 ~70, 2020-21 56) were 16 / 32 / 52 / 65 / 77 / 85% of their
  own peak workload (36.7 games a season at 26-29, 2005-2012 classes), much the same from every starting age (even
  classes 17-89%, odd 13-78%); with 10-49 games 75 / 93 / 98%. Save % at 20-25 was within .004 of their own 26-29, so
  games are the value. The old rule (arrival at Fantrax age 23.5, ramp 0.55 / 0.8 / 1 times the goalie age curve)
  gave a 19-year-old 1.2 top-64-goalie seasons over the next six (measured 2.8) and a 23-year-old 5.4 (3.6). Now each
  later season = odds x E.gPeak x share x 36.7 / the top-64 goalies' projected games (E.gPeakGP, 42.5 today), also in
  the dynasty range (E.dvRange); graduation timing (E.gradYear) uses the same games (share x 36.7). ETA shown = the
  first season at half his peak: 3 seasons out with under 10 NHL games, next season with 10+. E.PROSPECT_MODEL 12.
- Skaters checked the same way, not changed (`tools/research/skater_eta.js`): the 496 skaters of the 2005-2014 drafts
  who became regulars, from each age 19-23 while under 40 NHL games, grouped by where they played (junior/college,
  Europe, AHL/NHL). Value per later season ~ max(0, a + b x pts/82 in today's scoring) x games/82 (E.ptsWar) as a
  share of their mean at peak ages (ratio of means). The model's eta rule and ramp x age curve give discounted
  six-season sums of 2.42 against 2.31 measured over all groups (junior 19: 1.89 / 1.88, AHL/NHL 21: 2.73 / 2.86;
  the widest gaps, junior 20 2.50 / 2.04 and AHL/NHL 22 2.84 / 2.49, are groups where a few stars swing the ratio).
- Checked, not changed: the value if he makes it (E.gPeak, flat). Among the picks who reached 100 games (43-63 per
  look with 15+ weighted games), the form score barely predicts NHL save % (r -0.11 / 0.15 / 0.13 one, two and three
  seasons after the draft; log draft slot -0.2) and only a little career length (r 0.14-0.38, and recent classes'
  careers are cut off). Too weak on ~50 goalies to move the value.

## Goalie prospects: odds measured on real drafts (2026-12-12)

**Added to on 2026-12-12: see "Goalie prospects: age, and past goalies like him".** The odds fall with age past 20.

- The 261 goalies of the 2005-2016 drafts (landing pages as for skaters; scratch script, same method as
  nhle_backtest.js): share with 100+ NHL GP by slot 1-32 53% (n 17), 33-64 51% (39), 65-96 35% (46), 97-128 18% (40),
  129+ 11% (119). The skater table gave 48-97% / 36% / 22% / 17% / 10%. E.pNHLG: <=64 0.52, <=96 0.35, <=128 0.18,
  else 0.11, undrafted 0.08 (assumption). Log-likelihood (k = 1 and 2 pooled) -262.8 -> -256.2.
- E.goalieForm read only leagues named exactly as in E.G_BASE: older pages' H-East, WCHA, CCHA, ECAC, Sweden,
  Finland, Sweden-2 were skipped. E.gBase resolves through the alias map (H-East / WCHA added to NHLE_ALIASES).
  Goalies with evidence: 177 (k1) / 202 (k2) of 261.
- Within slot bands, terciles of the form score at k2: picks 1-64 27 / 60 / 56%, 65-128 10 / 43 / 43%, 129+
  4 / 4 / 20%. E.goalieOdds: logit P = logit(pNHLG) + rel x (-0.6 + 0.75 x score); -256.2 -> -248.7 in sample,
  -252.2 with each draft class held out of the fit. Quintiles pred/real: k1 7/8 11/13 17/19 33/25 56/58, k2 7/4
  11/13 17/17 34/31 55/58. The old value bonus (1 + 0.3 x score x rel) is gone: the same evidence now acts through
  the odds, which were measured; the goalie's value if he makes it stays E.gPeak (not measured on these drafts).
- Pro leagues: goalies whose readable games were mostly in men's pro leagues (E.G_PRO: NHL, AHL, ECHL, KHL, VHL, SHL,
  Liiga, HockeyAllsvenskan, Czechia, NL) made it 58% (k1, n 12) / 42% (k2, n 31) against 29% / 25% predicted. Joint
  fit with the pro share of his games (raw GP): a -1.0, b 0.9, c 1.8; log-lik -241.3 in sample, -249.1 held out by
  draft class (-252.2 without it). Andreyanov (#20, KHL at 19, SV% below the league bases): 70% -> 31%.
- E.careerOdds(ov, cgp, goalie, base) uses pNHLG for goalies when no base is given. E.PROSPECT_MODEL 9.

## Prospect scoring evidence, backtested on real drafts (2026-12-12)
- `tools/research/nhle_backtest.py` (step 1): the 2,288 skaters of the 2005-2016 drafts with NHL.com player pages
  (api-web landing, seasonTotals, cached as landing_hist_<id>), joined to draft_slot.py's outcomes; writes
  tools/research/nhle_backtest.json.gz (not committed). `node tools/research/nhle_backtest.js` (step 2) runs the real
  E.prospect on each pick as of the end of season k after the draft (k = 1, 2; DP.meta.seasonId set to that season,
  only the lines he had then; age on Jan 1 of that season) and scores it: log error of the regulars' peak pts/82,
  expected peak WAR per pick (busts 0) as squared error and totals, decile calibration. Modes: --lg (bias by main
  league), --odds / --odds2 (evidence vs who made it), --grid / --grid2 (scale, K, age slope), --nhl (NHL-pace growth),
  --top, --final.
- Old pages name NCAA conferences: CCHA, ECAC, NCHC, Big Ten had no factor (their lines were dropped). Added to
  NHLE_ALIASES with Rus-KHL, CzRep, Fin-Jr., Germany, Russia-2 (today's pages say NCAA, so live values barely move).
- Findings (old settings: K 48, age +0.5/yr under 22 cap 3.3, NHL lines +0.12/yr under 25, sigma narrowing with
  evidence, odds from the slot only):
  - Evidence helps the peak: regulars' log error rmse 0.505 on the slot alone -> 0.46 (k1) / 0.45 (k2); corr 0.53 ->
    0.61 / 0.65. But the spread didn't shrink to 0.38 with evidence: keep s0 by slot.
  - Expected peak WAR summed over all picks: 713 (k1) / 984 (k2) vs 1,129 real: the evidence-based peak behaves like a
    median (regulars' mean ratio actual / predicted 1.13 at k1) and the narrowed spread cut the upside. Age slope 0.6
    (cap 4) and K 96 bring the ratio to 1.06 / 1.02; a flat scale on all non-NHL factors fit worse than the age slope
    (k1 and k2 needed different scales: the age term was short for 18-19-year-olds).
  - Teenage NHLers (40+ NHL GP at the evaluation point; 45 at k1, 136 at k2): predicted 7.4 / 5.2 peak WAR vs 5.3 /
    3.8 real, regulars' points ratio 0.90. NHL-pace growth 0.12 -> 0.08 per year under 25: ratio ~1.0, and the
    squared error over all picks drops 5836 -> ~5430 (k1), 5841 -> ~5080 (k2).
  - Who makes it: within slot bands, terciles of ln(evidence peak / slot prior) at k2: picks 1-10 79/95/100%, 11-32
    37/58/76%, 33-64 16/32/58%, 65-128 7/12/35%, 129+ 4/10/21%. Logistic on logit(slot rate) + w(a + b x), w = n / (n +
    Ko): pooled log-lik -2122.3 -> -1973 for any Ko 12-192 (flat); with Ko = NHLE_K = 96: a 1.15, b 3.25. Floor of
    the evidence peak 3 pts (zero-point seasons gave -inf). Odds deciles after the change (pred/real, k2): 2/3 5/6 8/9
    11/11 14/14 20/19 27/27 39/31 59/55 90/88.
  - By main league (regulars, k1; selection-biased, not used to change factors): evidence alone under-reads USHL
    (x1.77), NCAA conferences (x1.4-1.7), BCHL (x1.8), Swedish juniors (x1.5), QMJHL (x1.28), OHL (x1.16), WHL (x1.05),
    over-reads Liiga (x0.81). Conditioning on making it inflates these; the league factors are left as they are.
- Final (E.NHLE_K 96, E.NHLE_AGE {slope 0.6, cap 4, nhlSlope 0.08, nhlCap 2}, E.prosSig by slot only, E.EV_ODDS {a
  1.15, b 3.25, floor 3}, E.evidenceOdds -> E.careerOdds(ov, cgp, goalie, base)): k1 odds log-lik -1062 -> -1017,
  peak WAR SE 6223 -> 5433, total 988 / 1,129; k2 -1025 -> -942, 6108 -> 5083, total 1,120 / 1,129. Remaining:
  top decile at k2 3.47 predicted vs 3.21 real; deciles 7-9 odds 4-8 points high at k2.
- Effect (owned): 129 of 568 dynasty values move by more than 0.5. Up: prospects scoring well against their slot
  (Zharovsky, #34, 42 pts in 59 KHL games at 18: 35% -> 82% career, 6.7 -> 13.0; Surin; Carels; Reid), most
  defensemen prospects. Down: teenage/young NHLers whose value came from the NHL-pace growth (Demidov 25.9 -> 17.9,
  Stenberg 27.4 -> 19.9, Buium 8.4 -> 2.7, Snuggerud 19.9 -> 12.6). E.PROSPECT_MODEL 8.

## Prospect draft-slot prior, measured on real drafts (2026-12-12)

**Partly replaced on 2026-12-12: see "Prospect career odds: age counts" (`E.careerOdds` after his first NHL games) and "Goalie prospects: odds measured on real drafts"
(goalies by draft slot).** The slot table and the points by slot for skaters are today's.

- `tools/research/draft_slot.py`: every pick of the 2005-2016 drafts (records.nhl.com draft list, which carries NHL
  ids; 2,551 picks) against NHL stats API season summaries 2005-06 to 2025-26 (`stats_report`, paged). Peak = points
  per 82 at peak ages (F 24-28, D 25-29, hockey age on Sep 15), each season x (today's league points per skater game,
  2023-26) / (that season's): 2005-06 x1.00, 2014-15 x1.14. WAR from the engine's own points->WAR line (E.ptsWar,
  copied into the script). `DRAFT_LAST=2019` adds three classes with partial peak windows (used for the scoring prior).
- Career (200+ GP, goalies 100+) by pick: 1-3 100%, 4-10 88%, 11-20 70%, 21-32 44%, 33-64 36%, 65-96 22%, 97-128 18%,
  129+ 11% (old E.pNHL 95/85/72/58/35/22/15/10). New: 97/88/70/48/36/22/17/11. Undrafted stays 8% (not measurable here).
- After NHL games (skaters, P(200 | reached g)): rounds 3-7 ~49% at 10 GP, 58-60% at 40, 69% at 82, 79-81% at 120;
  11-32 72% at 40, 80% at 82; top ten 95%+. Old careerOdds: everyone 85% at 40, 95% at 82. New E.careerOdds:
  q + (1 - q)(1 - e^(-g/110)), q = pNHL + 0.3 x (1 - pNHL) x min(1, g/10). Goalies (P(100 | g): 73% at 10, 86% at 40,
  97% at 82): tau 30.
- Peak pts/82 of regulars (2005-2019, n): F #1 96 (10), 2-3 69 (20), 4-5 62 (15), 6-10 54 (39), 11-20 49 (54), 21-32 44
  (53), 33-64 38 (85), 65+ 32-39 (160); D 1-10 ~41 (31), 11-32 32 (45), 33-64 28 (43), 65-128 25 (50), 129+ 23 (32).
  Old prior F 90/80/72/62/52/45/38/33, D = F x 0.6 (54 for #1, 20 for 65+). Log sd among regulars: 0.23 (#1), 0.33
  (2-3), 0.39 (4-5), 0.47-0.53 after; old sigma 0.38 for all. New E.prosSig: 0.30 / 0.40 / 0.48 with no evidence,
  moving toward min(s0, 0.38) by the evidence weight n / (n + NHLE_K); 0.22 at 82+ NHL GP (unchanged). (Superseded the
  same day: the evidence backtest below found no narrowing, so the spread is s0 by slot.)
- Games: at peak ages regulars produced 0.917 of their per-82 WAR (injuries, scratches, seasons in the minors);
  E.PROS_GP = 0.92 multiplies a skater prospect's peak WAR (goalies' base E.gPeak already counts games).
- End-to-end check (2005-2016, expected peak WAR per pick by slot band, F and D, busts 0, picks-weighted squared
  error): 95 now, 362 before. Remaining misses: D picks 6-10 high (3.9 vs 2.2; the 2017-19 classes, Makar/Hughes era,
  pull the D top-ten prior up), F 11-20 slightly high, F 65+ slightly low.
- Effect on owned players: 46 of 568 dynasty values move by more than 0.5. Down: top picks with no pro games (Malhotra
  7.1 -> 3.9), young NHLers from later slots with odds near 95% before (Snuggerud 19.9 -> 15.2: 86% now), top-pick
  defensemen (Levshunov 5.5 -> 2.1). Up: defense prospects (Reid 3.7 -> 5.2, Yakemchuk 6.7 -> 8.1), goalies with a few
  NHL games (Blomqvist 2.6 -> 3.7). E.PROSPECT_MODEL 7 (history re-scored with --backfill).

## Draft pick curve (2026-12-12)

The value of a pick slot (`E.pickCurve` in engine.js) comes from the league's own 2026 rookie draft: each of the 42
picks valued at the drafted player's current dynasty value, then made non-increasing by an isotonic fit. That fit
leaves steps: it pooled picks 5-8 at 5.82 and dropped to 2.71 at pick 9, so trading pick 8 for pick 9 looked like
giving up half the value (a usability tester of the staging app spotted it in the draft room).

The curve is now smoothed after the isotonic fit: a running mean of the log values over half the pick number on each
side (pick 2 averages picks 1-3, pick 10 picks 5-15, the tail more), then the isotonic fit again so it never rises.
The steep head stays steep and the noisy tail is averaged over more picks. Leave-one-out check (fit on 41 picks,
predict the one left out, all 42 in turn), mean squared error:

| Curve | All picks | Picks 1-2 | Picks 3-42 |
|---|---|---|---|
| Isotonic steps (before) | 2.90 | 17.84 | 2.15 |
| Smoothed, half the pick number each side (now) | 2.37 | 11.02 | 1.94 |
| Same window everywhere (±1 to ±4) | 4.76-8.25 | 65-145 | 1.41-1.77 |
| Power law a·k^-b fitted to all picks | 11.86 | | 1.29 |

A fixed window or a power law is better in the tail but flattens picks 1-2 badly (the two elite prospects at the top
of the 2026 draft); the adaptive window is best overall. Curve now: 20.3, 14.8, 10.5, 8.3, 6.5, 5.6, 4.8, 4.1, 3.6, 3.2,
2.9, 2.7, 2.4, 2.2 for round 1, ending near 0.8 at pick 42; the total over all 42 picks is unchanged (123.6 vs 122.8).
The late-pick option-value floor (0.3 × 0.97^k) still applies.

## World Juniors tournament lines (2026-12-18)

**Added to on 2026-12-23: see "World Juniors: scores on the page".** The games have scores and the groups a table now.

- The NHL's player pages (api-web landing, `seasonTotals`) list international tournaments as season lines of their own:
  `leagueAbbrev` "WJC-20" (top division; "WJC-20 D1A" etc. for the lower ones), `gameTypeId` 2, the season of the
  tournament's December. The 2027 Division I A lines were in the pages by Dec 13, the week it was played.
- The build keeps them in `p.car` like any line. The prospect model and the Radar don't read them: `E.nhleFactor` has no
  factor for "WJC-20", so `E.nhle`, `E.nhleBlend` and `E.seasonLines` skip them.
- `landing_age()` in the build: from the day before the tournament to three days after it (`wjc_window()`, from
  tools/research/wjc.json), a player born in the eligible years whose page is on file is read again after 0.9 days instead
  of 7 (14 for draft picks), so the lines are a night old at most.
- **The card at the top of the World Juniors page** (assets/js/pages-wjcday.js, `DP.wjcDay` / `DP.wjcCard`), from the
  nightly's day-by-day log (`data/wjclog.js`, tools/research/wjc_log.py). Nothing before the first game starts; until the first lines are in,
  today's games. Then the newest day with lines ("Yesterday at the World Juniors"; the weekday's name after a day off or
  a failed night, with which day's lines are still missing): yours, the best six skaters and two goalies of the other
  teams, three unowned players, the rest folded away, and today's games (their scores as soon as they are known, below). An
  older day can be picked. 3.5 hours after the final starts it becomes a table by fantasy team. Copy as text and the
  picture show the whole league, not "yours first". Plus-minus is in the tooltip (the league doesn't use it).
- The line in "What needs me today" is `DP.wjcTodo`, with `DP.wjcNews` in front once there are lines from yesterday (or
  today); the file is only loaded from the first game to two days after the final, and the card is drawn again when it's in.
- Playoff games show their countries once `"a"` and `"b"` are filled in in wjc.json (docs/COMMISSIONER.md).
- Test: `tools/test/wjcday_check.js` (browser, about a minute): eleven made-up tournament days with the clock moved, from
  `tools/test/wjc_fake.py`, which runs the real publisher on invented games.
- World Juniors page: `DP.wjcLine(p)` -> the "At the tournament" column and card (skaters GP · G-A-P, goalies GP, W, SV%,
  GAA). Nothing shows before the first games.

### Night by night (2026-12-23)
- `tools/research/wjc_log.py`, nightly right after the build: the pages above only hold a running total, so it files each
  night's totals (raw/<season>/wjc/<date>.json, one file per day with games) and publishes the change between them,
  `data/wjclog.js` (`DP.wjcLog`; every field is in the script's header). No requests of its own: it reads the pages the
  build has just fetched. Skaters: GP, G, A, points, PIM, +/-; goalies: GP, W, L, goals against, shots against, shutouts, minutes.
- It runs from the day before the tournament to three days after it, from the dates and the schedule in wjc.json (start
  times are Eastern); on any other day it says so and stops.
- **Which day.** A reading belongs to the last day whose first game had started. The two scheduled runs (12:17 and 5:17
  AM Eastern, often later) file yesterday's games; one in the evening files today's so far (`full: false`) and the next
  one replaces it. On a day without games, and after the final, a reading replaces the last game day's file.
- **What can go wrong**, all in `tools/test/check_wjclog.py`: a missed night (the next change covers both days, `from`; a
  player whose country played on one of them gets that date, `on`), a page that couldn't be read, a line that comes in a
  day late (the schedule gives it its date back), a correction with or without a new game (`fix`, `x`), a second run on
  one day, a broken file. Playoff games have no countries until NHL.com names them (below); until then a change
  over two playoff days can't be given one date.
- The first night needs nothing before it: the "WJC-20" line of the season is this tournament's, so with no earlier
  reading the whole line is the change (also when the log starts late: then `from` is opening day).
- How fresh the pages are: a Hungarian player's page read on December 11 at 00:54 UTC had his Division I A games of
  December 6, 7 and 9, so they are updated during a tournament, within a day and a half of a game. Whether last night's
  late games are in by the morning run isn't known yet; that is what the late-line handling is for.
- The data gate has it as a group of its own ("World Juniors nights").

**The page (2026-12-23, staging).** In the order a manager asks: your prospects with their next game (`mineCard`), the next day
with games (`gamesCard`, the other days folded), who has done what, the ten countries, everyone young enough. From the first game
on today's games are only in the card on top (`pages-wjcday.js`). How each roster stands, the roster news and the sources are
folded.

### Scores and playoff pairings (2026-12-23)
- `tools/research/wjc_results.py`, nightly before the build and only during the tournament: NHL.com keeps one story with every
  result and pairing in plain lines ("Canada 2, Latvia 1 (OT)", "Quarterfinal 1: Sweden vs. Latvia, Rogers Place, 3:30 p.m. ET").
  One request a night, to the same feed the news script uses. The address follows the year; `"resultsStory"` in wjc.json overrides it.
- `raw/<season>/wjc/results.json` keeps what was read: a story that can't be read, or loses a line, takes nothing away; a
  corrected line replaces the old one. A score is only taken once the game can be over (1.5 hours after its start) and for a
  game that is on the schedule that day. `apply()` puts `s` (goals), `x` ("OT", "SO"), `a` and `b` on the games in
  `data/research.js`; `wjc_log.py` uses it for its dates. Countries typed into wjc.json win.
- A warning on the run says when over four finished games have no score: the story moved or changed its form.
- `tools/test/check_wjcresults.py` reads the 2026 story as it ended (all 29 games, who met whom in the playoffs included) and the 2027 one as it
  stood on December 23 (20 group games, the same as ours).

### Scores the same day: wjc.json (2026-12-25)
- The live scoreboard's job (`wjc_refresh()` in tools/scoreboard.py) starts `wjc_results.py --live=wjc.json` at most every 15 minutes while the
  tournament is on. It asks NHL.com only when a game that began over 2 hours ago (18 at most) has no score in the last nightly or in wjc.json, or
  when the round before the next pairings is over. The file has the form of results.json plus `start`; tools/live_publish.sh puts it next to
  score.json on `live-data`.
- **Nothing in it can hurt the scoreboard**: it is a program of its own, stopped after 8 seconds, started once the pass's own scores are out; every
  failure is one line in the log. It is published by itself only on top of what is out already. live-score.yml doesn't fetch an old wjc.json: a new run
  reads the story again on its first pass.
- While the job waits for the first puck drop it wakes every 15 minutes instead of 30, on tournament days only (so Fantrax is read every 15 minutes
  then too). There are NHL games on every day from December 26 to January 6 and `waitHours` is 20, so the job is up all day by itself.
- The page (`DP.wjcLive` in pages-wjcday.js) asks for the file only on the World Juniors page and only when it can have something the nightly didn't;
  again every five minutes while the page is open. `lay()` checks every value, then changes `DP.research.wjc` in place: newest wins, countries that
  are there stay. How late a score is depends on NHL.com's editors, plus up to 15 minutes, plus GitHub's 5-minute cache.
- The players' lines stay the nightly's. The card says "Today's goals and assists come in overnight" as soon as one of today's scores is in.
- Tests: check_wjcresults.py (`live:`), check_live.py (19 and 20: evenings with every fault, the scoreboard's passes compared), `wjcday_check.js scores`.

## Draft day (staging, December 23, 2026)

`assets/js/pages-draftday.js` (`DP.draftDay`), a tab of the Draft Center: `#/draft?tab=day`, with `&v=results` and `&v=tv`. The draft
runs on Fantrax; this is each manager's own copy to follow it, entered by hand. Nothing is sent or fetched.

- **What is kept**: `dp_draftday_<year>` = `{ y, o: [{ r, f, t, h, x, p }], on, fin, s, lim, u }`. One entry of `o` a pick, in order: round,
  whose pick it was, who has it now, `h` moved by hand, `x` 1 skipped / 2 forfeited, `p` the player `{ k, n, g, m, v }`. `on` the day the
  order was kept, `fin` the day it was set by hand, `s` when the pick on the clock came up, `lim` minutes per pick, `u` the last changes
  for Undo. Nothing is kept until the first change: before it, the order follows the nightly projection. `clean()` checks every field on
  the way in (a damaged copy gives the projection), and the setup code (`DP.SETUP`) uses it too, without `u`.
- **On the clock** = the first pick not made, skipped or forfeited; once only skipped ones are left, the first of those.
- **The order**: the Mock Draft's (`DP._mock.order()`), so a projection until the season is over, and it says so. "Set the order" takes the
  first round by hand, applies it to every round and keeps picks already entered with the slot's team. Owners come from Fantrax's pick
  list. If Fantrax later shows another owner for a pick not yet made, the page offers to take it over and never does so by itself.
- **Not known, so not assumed**: the time per pick (off until somebody sets one; it only counts, nothing happens at zero) and when a pick
  is forfeited (a button).
- **Which draft**: `year()` = next summer's. If the season setting has already moved on but this summer's draft isn't on file and week 1
  hasn't started, it stays on this summer's; last season's finish is gone by then, so the order has to be set by hand. A board started
  before the season ended says so in the summer and offers to start over.
- **The players**: the Mock Draft's pool (this class plus unowned prospects), then any free agent by name, then any name as typed. Stars are
  the Mock Draft's queue (`mockq_<team>`); watched players carry an eye. Tags and notes come from notes.js, so only
  for players Fantrax has: most of a class isn't in there before the NHL draft.
- **The TV view** redraws on the browser's `storage` event, so a second window of the same browser follows; other devices don't
  (`docs/wip/DRAFT_ROOM.md` is the design for that).
- `node tools/test/draftday_check.js` (about 20 s) runs a whole draft on a phone.

## World Juniors: scores on the page (2026-12-23)
- The nightly's part (`tools/research/wjc_results.py`) is under "World Juniors tournament lines" above. The page (staging):
  `DP.wjcVs(g)` writes a game with or without its score; `DP.wjcTable(W, group)` the standings (3 points, 2 after regulation, 1 for
  losing there; level teams by the games between them, their goal difference and goals, then all their games); `DP.wjcOut(W, code)`
  how a country's tournament ended, '' while it's still going or can't be known.
- The groups stay in the announced order until the first score. The card on top lists the day's results, "Copy as text" too.
- `tools/test/wjcscores_check.js`: the 2026 scores have to give the 2026 quarterfinalists in order; then invented scores on this year's
  schedule after two nights, with the quarterfinals known, and at the end.

# 7. Player values, aging, auction prices and trades

## Trade Machine counteroffer and the finder's punt lens (2026-11-19 and 2026-12-12)

  - Trade Machine counteroffer (`counterOffer` in pages-trade.js): extra pieces from the gaining side scored with
    `E.tradeUse` (~2 ms each after the first), shown when they turn the loser's use value to ≥ +0.3.
  - Trade Finder punt lens (2026-12-12, `#/finder?punt=Hit,PIM`, my side only; since 2026-12-23 it starts from the categories
    stored by assets/js/mycats.js, and a link's list still wins): `E.useValue(team, add, remove, L, punt)`
    sums this season's `E.gain(...).byCat` over the kept categories (the lineup optimizer still uses every category:
    a second-order effect), and later seasons use `E.windowStrength(team, roster, punt)`, where each player's positive
    yWar is scaled by `E.puntShare(p, punt)` = 1 - (his punted-category WAR this season / the sum of the sizes of his
    category WARs). That stays in [0, 2]; the plain share of p.war.total blows up for a player near replacement overall
    (0.09 total WAR with -2.5 in PIM and hits gave x28). The other team is valued with every category. Checks in
    check_trade.js (bounds, goalies untouched by skater punts, the kept-category sum, a hitter worth less to a team
    punting hits + PIM); both mutations tried (ignoring the punt, tripling m) fail them.

## Market Movers and value trends (2026-11-20)

**Partly replaced on 2026-12-23: see "Why a value moved".** The reason for a move is worked out at night, part by part.

  - Market Movers: `tools/value_history.js` (nightly, after the Prospect Radar) scores tonight's players with the app's
    own engine (vm context, same as the browser) into raw/<season>/values/history.json (per player id: v = DV, w = WAR,
    o = owner, c = contract + 2026-27 salary; every night for 21 days, Mondays before that) and writes data/values.js
    (values at every kept date; WAR/owner/contract only at the comparison dates `ref` = now, 1, 7, 30 days, first).
    The history records the engine.js hash; when it differs, the script unshallows the checkout and re-scores this season's
    nights from the git history of data/league.js + data/prospects.js (`--backfill` does the same by hand), so old and
    new nights always use the same valuation. It takes the kept nights and each week's last build before the lock, the newest
    first, for 900 seconds (`SECS`; the nightly stops it after 1200): the rest goes on the next night from `"from"` in history.json,
    and until then those nights are missing (`DP.values.half`; the pages say so: `DP.valuesHalf`). Measured 2026-12-24: this season's 88
    nights 148 s (209 s before; on GitHub that took 120 to 264 s), a whole next season to August 31 369 s (586 s before).
    Page: pages-movers.js (`movers`, `DP.loadValues` lazy-loads the file,
    `DP.moverRow` with the reason: owner change, contract change, projection ±WAR, injury; `DP.valueSpark`).
  - Value trends: value_history.js publishes `DP.values.teams` (each team's total on every kept night). Market Movers
    draws it (`DP.teamValueChart`); the Team Hub's dynasty value tile adds the 30-day change (`DP.teamValueTrend`);
    every player card / page gets value and line-move rows (`DP.fillTrends`, loads data/values.js and data/depthlog.js
    on demand).

## Aging curves, comps, floors and Market Check (2026-11-21)

**Partly replaced: see "Dynasty floor and ceiling, calibrated" (2026-12-12, the width of the band), "Goalie aging, backtested" (2026-12-12) and "Fewer pages" (2026-12-23,
Market Check is put away).**

  - Dynasty floor/ceiling: `E.dvRange(p)` in engine.js ({lo, hi, pNhl}, cached per engine version) via `scenarioWar`
    and the shared `valueYears` loop (dynastyOf uses the same loop; values unchanged). Player page `.dvr`, Trade Value
    Chart "Floor – ceiling" column, My Page widget `upside`.
  - Aging curves (pages-aging.js): `write_aging(sk, bios)` in build_data.py -> data/aging.js (lazy, `DP.loadAging`):
    per position and age, the GP-weighted sums of league-relative per-game rates in season 1 and season 2 for each key
    in `AGING_KEYS`. `DP.agingCurves(A)` smooths the log ratios (1-2-1 x pairs, ages with 8+ pairs, longest run of
    consecutive ages), chains them and scales the peak to 1; `DP.agingNext(p, CV)` = the ratio at floor(age). The
    dynasty values still use E.AGE (shown dashed for comparison).
  - Team dynasty range (pages-teamrange.js): `DP.teamRange(t)` ({v, lo, hi, top}) and `DP.teamRangeCard(me)` on
    Contention Windows; players independent, separate downside/upside spreads from `E.dvRange`.
  - Player page age outlook: `DP.fillAgeOutlook(root)` (pages-aging.js) fills `.pc-ageout[data-ageout]` once
    data/aging.js loads (player page and card).
  - Age drift (pages-agedrift.js): `DP.ageDrift(CV)` / `DP.ageDriftCard(CV, me)` on Aging Curves: projected totals of
    each roster with every skater a year older (DP.agingNext ratios), per category.
  - Aging curves read ten seasons: write_aging(sk, bios, gk) merges the nightly four (HIST_SEASONS) with the six in
    raw/nhl-history/<season>.json (fetched once by `python tools/research/aging_history.py 2016 2021`; past seasons
    never change, so re-run only to add older ones). Goalies get A.G with A.gkeys = [w, sv] (wins per game, save %,
    league-relative, first season shrunk toward the league: AGING_G_KSHOTS 3000 shots, AGING_G_KGP 40 games).
    At a season rollover HIST_SEASONS moves up and the season it drops would leave a gap: `fill_history_gaps()`
    (called by merged_history) fetches any missing season into raw/nhl-history once, and the nightly workflow
    commits it (raw/nhl-history is in its git add list).
    Survivor bias: skater ages also carry dn/dw/da/db, the drop-outs (20+ GP, then fewer or none) with season-2 rates
    at replacement level (bottom quarter by TOI/gp, capped at the player's own rate); `DP.agingCurves(A, true)` adds
    them (page option `?surv=1`, cached as A._cs). Everything else (age drift, outlooks) uses the survivors' curves.
  - Historical comps: `write_comps(players, sk, bios, gk)` (build) -> data/comps.js (lazy, `DP.loadComps`):
    {base, seasons, n, names: {nhlId: name}, by: {playerId: {age, pts, gp, c: [[nhl, season, age, pts/gp,
    next, next2, team, dist]]}}}; next/next2 = points per game, -1 = under 20 GP or out, null = not played yet.
    `DP.compsCard(p, el)` / `DP.compSummary(c)` in pages-comps.js; on player pages. Goalies
    (c.g): comps by save % and wins a game (league-relative) and workload, values = save % minus the league's.
    Also used by Breakout Watch (History column), the Team Hub's card on age (Comps fell) and the My Page widget
    `comps` (History says).
  - Market Check (pages-market.js, route `adp`): the build's `apply_adp()` reads Fantrax `getAdp?sport=NHL` (cached a day
    as tools/cache/fantrax_adp.json) through `FX.adp_map()` -> `p.adp` for ADP < `FX.ADP_MAX` (280; above that is
    the undrafted bunch). `DP.marketData()` ranks the drafted pool by ADP (aR) and by p.WAR (wR), gap = aR - wR, and the
    categories where p.war[k] is furthest from the pool mean in SDs (skaters / goalies apart). Players out now are
    left out of the two lists (their projection is cut for missed games). `DP.adpLine(p)` on the player page.

## Future seasons: this season's missed games carry over only in part (2026-12-12)

**Replaced for skaters on 2026-12-24: see "Later seasons: one missed game is one missed game".** Goalies, and what is left of this season, still go by what follows.
**Added to on 2026-12-25: see "Under 20 games this season: the later seasons (2026-12-25)".**
**Added to on 2026-12-12: see "Future seasons: the age curve scales part of the production".** What the last lines leave open is done there.

- `E.projectYears` and `scenarioWar` (dynasty values, the low/high range, next season's WAR for the Offseason Planner,
  the 2027 auction prices) scaled this season's WAR by the age curve for every later season. This season's WAR is built
  on this season's projected games, games already missed included, so an injury this year cut every future season by
  the same share: William Eklund (4 GP, on IR) had -4.0 WAR in each season through 2032-33.
- Backtest (`tools/research/future_gp.py`, 2016-17 to 2025-26 season totals; season length 82, 70 for 2019-20, 56 for
  2020-21): established players (75%+ of games the season before; goalies 45%+), aged 21-32 (goalies 22-34). Next
  season's share / the season before = c - w x (1 - this season's share / the season before). Skaters: w = 0.59
  (n = 2,892; mean squared error 0.0739 vs 0.0831 carrying all of it and 0.0926 carrying none; 0.52 for the younger
  half, 0.64 for the older, 0.61 / 0.57 before / after 2021). Goalies: w = 0.81 (n = 238; 0.0784 vs 0.0811 and
  0.1270), a goalie's games following his role. The shortfall in that data mixes injuries with demotions, which last
  longer, so for an injury alone these are on the high side.
- `E.futureWar(p)`: games = projected games + (1 - w) x (normal - projected games) when he is short of his normal
  season, this season's per-game rates, the same replacement level; seasons after this one start from it. Normal = 84 x
  the larger of his preseason projected games / 84 and `p.avail`. The first version (same day) used 84 x `p.avail`, but
  that is a next-few-weeks number (recent weeks weigh most, games missed while day-to-day count), so a player who is
  day-to-day tonight got too small a normal season (Kucherov 0.45, Sergachev 0.46). Unchanged for anyone at or above his
  normal season. On the 2026-12-12 data 49 rostered players' dynasty values rose (Faber -3.9 -> -0.2, Sergachev
  -3.7 -> 1.6, MacKinnon 1.5 -> 4.8, Pastrnak 2.4 -> 5.2), none fell; players still under replacement per game keep the
  cost of dropping them. The Prospect Radar is unaffected (prospects take the larger of this and the prospect model).
  Value history re-scored (`tools/value_history.js`).
- Filled absences (later the same day, `E.GP_FILL = { S: 1, G: 0 }`): the carried shortfall, c x (normal - projected
  games), was still scored as an empty slot: his totals over fewer games against a replacement's full season (77 GP),
  so a skater above replacement per game could come out far below it (Eklund, 4 GP this season and on IR: -3.2 WAR in
  every future season, +2.0 over a normal one). In this league a long absence goes to IR (no cap hit, roster spot
  free) and the manager adds a player, so `E.futureWar` now adds the replacement's per-game totals x the carried
  shortfall to his counting categories. His normal season's own few missed games (inside a locked week) are not
  filled. Goalies are not filled: their shortfall is mostly role (backup), which IR doesn't cover. Effect on the
  2026-12-12 data: 48 rostered players up, none down (MacKinnon -4.4 -> 1.5, Nikishin 2.0 -> 6.5, Faber -0.3 -> 3.9,
  Pastrnak 1.7 -> 5.4, Eklund's later seasons -3.2 -> +1.7 WAR).
- This season in the dynasty path (same day): year 0 used p.WAR, the season's own count with every missed game an empty
  slot, times the share still to play, so a skater out now added nothing for the rest of the season however good he is
  when back (the playoff weeks included). `E.seasonWar(p)` = `E.futureWar(p, 1)`: all of this season's shortfall
  carried, and filled. p.WAR is unchanged and still drives the season rankings, the Player Rater and the Punt Planner;
  the player page says when the two differ. 86 more rostered values up on the 2026-12-12 data, none down (MacKinnon
  1.5 -> 4.1, Barkov 1.8 -> 4.0, Faber 3.9 -> 5.9, Matheson -0.4 -> 1.6). `value26` (the auction calibration) now asks
  for the normal season directly (`futureWar(p, 0)` for every NHL regular) instead of testing w[0] === p.WAR.
  Checked in check_trade.js: the fill adds exactly the replacement's value of
  the carried games (mutations: half the fill, a per-82-games rate, both fail), carry 0 fills nothing, goalies unchanged.
- Injured goalies (same day): goalies carried 0.81 of any shortfall with no fill, so a starter hurt this season lost
  most of next season too (Igor Shesterkin, 5 GP and on IR since October: 1.3 WAR next season against 5.1 for a normal
  one). The build now stores `p.ig` for goalies: games lost to injury listings this season, i.e. for every week he was
  on a nightly list as IR/OUT and missed games, his long-run share of the team's games that week less the games he
  played (raw/2026-27/avail/injury_days.json, `availability()`), plus what tonight's listing still costs
  (`mis` x `al`). That part of his shortfall (at most all of it) carries and fills like a skater's (0.59, the
  replacement's wins and shutouts per game; his GAA and SV% terms are unchanged by games at the replacement's rates);
  the rest stays a role (0.81, unfilled). 9 rostered goalies up, none down (Shesterkin next season 1.3 -> 4.0,
  Blackwood 6.1 -> 7.3, Gustavsson 0.1 -> 1.5). There is no injury history before 2026-27 to backtest the split, so
  the skater rate stands in (the backtest notes it is on the high side for injuries alone). check_trade.js recomputes
  it independently (mutations: wins only, the goalie rate for injury games: both fail).
  Not done: scaling future seasons' production (not WAR) by the age curve. Today a negative WAR is multiplied by the age
  multiplier too, so a young player below replacement gets more negative as he improves; with the fill, few established
  players are still below replacement per season, and prospects take the larger of this and the prospect model.

## Future seasons: the age curve scales part of the production (2026-12-12)
- `E.projectYears` and `scenarioWar` multiplied this season's WAR by E.ageMult(age + y) / E.ageMult(age). WAR is
  production minus a replacement player's season, so that scaled the replacement part too: a young player just under
  replacement stayed under it however much he improved (WAR x 1.4 is still negative), and a veteran's decline was only
  his surplus shrinking.
- Backtest (`tools/research/age_war.py`; raw/nhl-history + the nightly bulk reports, 2016-17 to 2025-26): value per
  82 games = E.W8 x per-game totals (Cor left out: no shot attempts in the older seasons), replacement = the average
  line of the players ranked just past the starters by season totals (F 169-196, D 85-112), each season its own (F
  15.6-17.4, D 16.7-19.3). Established skaters (60+ GP), age on Dec 31. Target = value above replacement 1, 2, 3
  seasons later with 20+ GP, 0 if he played no NHL games (1-19 GP left out); scored on max(0, .) like the dynasty
  value. Form: (WAR + theta x R) x ratio - theta x R; theta 0 = the old form, 1 = all of the production.
  - Base = Marcel (5/4/3 over three seasons): best theta 0.35 (0.30 / 0.40 in the halves before / from 2021-22);
    error vs theta 0: 0.946, 0.944, 0.913 at 1, 2, 3 seasons. theta 1 is worse than 0 at 2-3 seasons.
  - Base = season s alone (no age bias from older seasons): best theta 0.25 (0.20 / 0.30); 0.985, 0.975, 0.944.
  - theta 0.3 is within 0.2% of the best on both. Calibration, three seasons ahead, single-season base: 30+ actual
    1.30, old 1.91, new 1.28; 23 and under actual 4.47, old 3.45, new 4.01. Still under on average, but a steeper
    growth curve did not score better: with the curve's deviation from 1 scaled by kappa separately for growth and
    decline, the best growth kappa was 0.75 (single-season base) and 1.0 (Marcel), so the curve's shape is unchanged.
- `E.AGE_PROD = { S: 0.3, G: 0 }`, `E.ageWar(p, war, age, m0)`, R = `E.repl[slot].val` (the replacement's season
  against nothing: F 14.7, D 15.5 on 2026-12-12, Cor included). Goalies keep aging the WAR (their value has no
  production-vs-nothing in the same sense; not tested). Year 0 is no longer aged at all: the 0.2 floor under m0 cut
  this season 25% for players past 40 (Ovechkin, Malkin, Burns, Perry).
- Effect on the 2026-12-12 data: 50 rostered players up, 84 down; mean change +0.27 for 23 and under, -0.02 for 24-29,
  -0.10 for 30+ (Schaefer 81.8 -> 92.8, Celebrini 58.7 -> 66.3, Fantilli 16.4 -> 20.9; McDavid 22.9 -> 21.2,
  Draisaitl 17.9 -> 15.7, Kucherov 1.8 -> -1.6). E.PROSPECT_MODEL 5 -> 6 (prospects with NHL games take the larger of
  this and the prospect model); radar, Market Movers and the season sim re-scored. check_trade.js recomputes every
  later season (mutations: subtracting theta x R x ratio, theta on goalies: both fail).

## Later seasons: one missed game is one missed game (2026-12-24)
- **The fault.** Healthy players' dynasty values jumped when they missed a game: Jake Neighbours 7.0 -> 2.8 -> 7.4 on December 13-18 (one game missed of 35), Victor Eklund between 7.7 and 18.9 in ten days
  (he has played every game). `E.futureWar` took his games in the six later seasons from `p.avail` and the games still projected: numbers made for the next few
  weeks, where the last week counts most. One missed game was 5 games off each later season and 8 off his normal season, whose rest nobody filled.
- **Test** (`tools/research/next_share.py`; `--fetch` reads the NHL's weekly reports once, 820 requests): the skaters of 2016-17 to 2024-25, cut after about 20, 36 and 55 team games, 19,182
  player-cuts of 1,575 players. Asked for the share of the next season's games, 0 if he left the NHL; errors after the same age factor for every rule. 90% ranges over players:

| Rule for the next season's games | Error (games of 82) | Squared error against the old rule |
| --- | --- | --- |
| Old: `p.avail` and the games still projected | 24.34 | |
| Season to date alone | 25.62 | +10.8% (+9.1 to +12.5) |
| Season to date + 40 team games at the preseason share | 24.50 | +1.3% (+0.2 to +2.5) |
| **Now**: 0.2 x `p.avail` + 0.8 x that, with a floor under the preseason share | 24.00 | **-2.8% (-3.6 to -2.0)**; the rule picked on the other eight seasons: -2.8% (-3.5 to -2.2) |

  Better in all nine seasons, and for the players who had missed one or two games of the last two weeks by 4.0% (1.4 to 6.5). Hurt earlier and back: level (-0.8%, -2.0 to +0.7).
- **Newcomers.** Fantrax had 1 game for Eklund, which held him down. Skaters with under half a season of NHL in three years who scored more than a replacement (0.42 points a game F, 0.30 D) played 72% to
  94% of the next season, the others 40% to 49%. So the preseason share is at least 0.3, and for a skater who gives more a game than a replacement at least his share of this season so far, up to 0.9.
- **The weeks he misses** go to a replacement (IR, or the bench). His own games plus the weeks he misses whole came to 0.94 of the next season's games for everybody, however often he had played: 0.95 for
  all has an error of 0.071, the old "normal season" 0.157. On the value of the spot (his games x his points + the weeks filled at a replacement's) the two together have 21% less squared error held out
  (18 to 24%; 20 to 22% with the replacement a fifth better or worse). 0.95 alone: 12.5%.
- `E.GP_NEXT`, `E.nextShare`, `E.laterGames`, `E.futureWar`. The age curve moves only his own part of the spot (`part` in `E.ageWar`): the replacement doesn't grow with a 20-year-old.
- **What the test can't show.** Past seasons have no injury lists: a week without a game of a player who had played most of them stands for a week out hurt, so the old rule is a little worse there than with real
  lists, and the 0.2 for the last weeks a little low if anything. Past preseason projections don't exist either: the stand-in from the three seasons before is 14 games off Fantrax's on average.
- **Goalies unchanged.** The same mix is level for them (-0.9%, -4.1 to +2.3). With a floor of 0.3 it won 3.6% held out (1.2 to 6.1), but the old rule can't be built fairly there: it lives on the injury
  weeks (`p.ig`), which no past season has. And no goalie's value jumped.
- **Not changed: the games left this season** (`AV_SK`, `ros_games.py`). Eklund's 74% after 37 of 37 games looks low, but skaters without a preseason projection who had played 80% or more went on to play 81% this
  season (91 player-cuts of 16 players; the model said 73%) and 74% in nine past ones (356 of 157; the model says 70%). A shorter memory of the preseason number (k 1) or a longer one of the weeks (0.7) won neither.
- Effect on December 24: 25 of 622 owned players move by more than 2 (Eklund 15.0 -> 25.5, Bedard -10.9 -> -2.5, Silayev 2.3 -> 8.7, Rantanen -2.5 -> 3.1, Faber 11.2 -> 6.4), the average by -0.1. Regulars
  who play every game lose a little (82.6 games a season were expected, now about 80). On the re-scored nights from December 13 on, jumps of more than 25% in a night (values of 5 and up): 24 before, 7 now, four
  of them an injury, a return or a player missing from one night's data. `value_momentum.py`: no overreaction, as before (next week r +0.11, 0.06 to 0.16; a week later +0.08). Prospects not in the NHL and goalies
  don't move; the auction's price per point of value goes from 0.151 to 0.155.
- Tried and left out: a cap at 0.95 for the ones who never miss a game (2.0% better without the age factor, 1.4% worse with it); 0.9 for every newcomer who outscores a replacement, however few games he has played
  (too high for those in under half the games: 0.60 against 0.46 played); no weight at all for the last weeks (level on the value, 1.2% worse on the games, some 8% worse for players back from an injury).

## Goalie aging, backtested (2026-12-12)

**Added to on 2026-12-25: see "Goalies come back to the pack (2026-12-25)".** The factor c_k below was fitted here and never carried into the engine.

- `tools/research/goalie_aging.js`: the NHL stats goalie summary + bios reports for 2005-06 to 2025-26 (cached by
  nhl_api.py; the bios for 2005-2021 fetched for this). Each goalie season valued with E.warOf against that season's
  replacement (goalies ranked 29-42 by value against the league average; counts scaled to 82-game seasons). Established
  goalies (25+ GP), age on Dec 31, base = Marcel 5/4/3 or season s; target = max(0, value) 1-3 seasons later, 0 if he
  played no NHL games. pred = c_k x max(0, base) x ratio with c_k fitted per horizon (regression to the mean), so the
  ratio's shape is what's tested; horizons weighted 0.85^k.
- Real vs curve (Marcel base, value k ahead / now): 26-28 1.12 / 1.04 / 0.92 vs ~1.0; 29-30 0.77 / 0.64 / 0.45 vs
  0.99 / 0.95 / 0.89; 31-32 0.71 / 0.60 / 0.44 vs 0.94 / 0.86 / 0.78; 35-36 0.70 / 0.34 / 0.20 vs 0.85 / 0.70 / 0.54;
  37+ 0.44 / 0.18 / 0.06 vs 0.84 / 0.74 / 0.71. Young goalies (22-25) grew 1.6-1.7x against 1.1-1.2 (workload; the
  growth kappa was unstable between halves, 0 vs 3, so growth is unchanged).
- Decline kappa (ratio below 1 scaled): best 1.75 on seasons before 2016-17, 2 after, 1.75 on all; held out each way
  it beat the curve as is (28.06 -> 27.86, 35.90 -> 35.68). Own shapes (decline from 28, 29 or 30, exponential +
  quadratic) fit better in sample (31.5 vs 32.2) but not both ways held out. E.G_DECLINE = 2 in E.ageWar (and
  E.ageRatio for the Aging Curves page and the veterans table). Vasilevskiy 9.1 -> 6.3, Ullmark 11.4 -> 9.4,
  Sorokin 6.4 -> 5.5; under 29 unchanged.

## Dynasty floor and ceiling, calibrated (2026-12-12)
- `E.dvRange` runs the valuation on a 10th- and a 90th-percentile WAR path (`scenarioWar`, one z for every season).
  NHL players' later seasons were WAR x exp(z x (0.12 + 0.18 x exp(-career GP / 150) + 0.05 x seasons ahead)).
- Check (`tools/research/age_war.py` rows, Marcel base, aged with E.ageWar's form; the next three seasons summed with
  0.85^k, each season floored at 0 as the dynasty value does; 1,580 established skaters with all three seasons):
  the old band held 47% of the real sums. The spread is about additive: one season ahead, actual - projected ran
  -5 to +4 WAR (10th-90th) for projected 5-10 and 10+ alike, -3 to +4.4 for 2-5; it grows slowly with seasons ahead
  (rms 3.4 -> 4.2 for 5-10 from one to three seasons). Residuals correlate 0.50 (k1-k2), 0.37 (k1-k3), 0.56 (k2-k3),
  so a shared z needs a smaller per-season width than a single season's spread. Young players' sums spread about
  like everyone's (sd-equivalent 7.2 vs 6.3-7.0 for projected 5+), so no age term.
- `E.RANGE = { a: 1.4, b: 0.18, cap: 8, grow: 0.1, newbie: 0.6 }`, `E.rangeSd(mid, y, cgp)` = (a + b x min(cap, mid)) x
  (0.9 + grow x y) x (1 + newbie x exp(-cgp / 150)); later season = mid + z x that. The fit assumed the backtest's
  players' newbie factor at 1.08 (about 300 career GP). Coverage of the 3-season sum with it: 79% (projected 0-2:
  79%, 2-5: 76%, 5-10: 79%, 10+: 81%; below / above 8% / 13%). a 1.3 / b 0.17 gave 76%, a 1.5 / b 0.2 83%.
  The newbie term (players with little NHL history) and seasons 4-6 are extrapolated; goalies use the same width,
  untested. Prospects keep the prospect model's spread.
- Effect: mid-level players' ranges much wider (Fantilli 3.7-31.9, was 8.3-30.0; Kaprizov -3.2-14.4, was 1.3-11.5),
  young stars' narrower (Schaefer 75.8-112.6, was 61.5-151.0: the old band scaled with the 1.8x growth). DV unchanged.
  check_trade.js covers the width's shape and that each value sits inside its range.

## Auction prices, backtested (2026-12-12): kept as they are

`E.auctionPrice` (Auction War Room, the staging app's auction) prices a player at $1M + k x his three-season value,
k fitted on the 2026 auction's BID signings. `node tools/research/auction_backtest.js` (full clone) checks it on the
57 signings still on a roster, leaving one out at a time:
- Everyone at the average price misses by $1.32M on average; the line by $1.03M (log error 0.56 -> 0.42).
- A curve (1 + k x value^a) fits no better: a = 0.95 with today's values ($1.06M), 1.15 with the values of the first
  nightly build, 2026-09-26 ($1.01M against $1.02M for the line on the same values). Prices rise in proportion to value.
- Values as known nearer the auction (the 2026-09-26 build, scored with today's engine) give nearly the same k (0.162
  against 0.169), so fitting on today's data does not flatten the prices.
- By group, what teams paid minus the line: goalies -$0.16M (7), under 27 +$0.39M, 27-30 +$0.23M, 31+ -$0.11M; small
  next to the $1M typical miss, so no separate terms. Rerun after the 2027 auction, which doubles the sample.

## Do the dynasty values overreact? (2026-12-13)
Question: do the values chase a hot or cold week, so that a rise tends to be given back (and a drop recovered)? Test:
`tools/research/value_momentum.py` on raw/2026-27/values/history.json (every kept night since Oct 5 re-scored with
today's engine). For each player worth 0.5 or more, the change in value over the week before a date against the change
over the week starting 7 days after it (a week skipped, so one night's noise can't fake a reversal): 514 players,
4,156 pairs, 9 dates from Oct 5 to Nov 29; 95% intervals from a bootstrap over players.

| | r | 95% interval |
|---|---|---|
| Dynasty value | +0.11 | +0.04 to +0.17 |
| ... two weeks skipped | +0.11 | +0.03 to +0.19 |
| ... with each player's level partialled out | +0.12 | +0.06 to +0.18 |
| ... as percentile ranks | +0.07 | -0.01 to +0.13 |
| Season WAR projection | +0.05 | +0.02 to +0.10 |
| ... two weeks skipped | +0.02 | -0.02 to +0.07 |

No overreaction: moves are not given back. What's left is a slight continuation (about a tenth of a week's move
carries on), all of it in NHL players (prospects: -0.03) and not the season running down (it stays with the level
partialled out and each date's league-wide move removed). It explains about 1% of the next move's variance, so
nothing is corrected: the values move close to the way an unbiased forecast should (changes that can't be predicted
from the last one). Worth a recheck at the end of the season, with 25 weeks instead of 9.

## The trade lens on trades it hasn't seen

(Was part of "Model checks on 12 weeks (2026-12-23)".)
`lens_check.js`, 28 trades, none new since the last fit. Mean squared imbalance per trade: leave one out 0.105 against 0.135 for the model
lens (difference -0.074 to +0.014); fitted before this season, 0.134 against 0.265 on this season's four. Resampled, picks land
on x2-x8 in 84% of the fits and cap on 0 in 84%. `--wide` (this season to x4, no yearly discount) gives 0.095, better by 0.001 to
0.020, but sits at the edge again and nearly doubles the grid a phone has to work through. Not used; rerun after the deadline.

## How far off is an auction estimate?

(Was part of "Model checks on 12 weeks (2026-12-23)".)
`auction_range.js`. The range (`E.auction.lo`/`hi`, the middle half of price / model) was measured on one auction, so it is checked on the
other: the 148 deals of the 2025 auction still on the sheet, valued from the three seasons before it (its own k, 0.357 against
0.152: every team had a whole cap). 52% inside, 84% inside the 10th-90th percentile range. By price (each auction's own spread): 29%
inside under $5M, 84% over $10M. A spread growing with price^0.25 scored better inside the 2025 auction (7.54 against 8.34,
-1.01 to -0.58) and the same inside 2026's, but carried from 2026 to 2025 it held only 22%, so one multiplier stays. The words
come from `E.auctionOff()`; the 2025 deals of one year have run out, so cheap players there are untested.
Second look (2026-12-24, `docs/wip/model-audit.md`): only the width of the range is new to the 2025 deals, their price level is fitted
on those same 148. That gives 59% inside with today's engine; with 2026's price level 21% would be inside, scaled by the league's cap
space as the site does about 30%. So the order of the prices holds from one summer to the next, how much money comes in doesn't.

## Why a value moved (2026-12-23)

Market Movers ("What changed" and the cards), the player page's value box, the quick view and a "why" button in the Trade
Machine say why a player's dynasty value moved in the last day, week, month and since the first night on file:
"Up 4.0 in 8 days: +3.8 from his return from injury (68 games this season, 56 before), +1.0 from more goals and shots,
-0.7 from the rest of the league". Worked out at night (`whyMoved()` in tools/value_history.js, the split in
tools/value_why.js), never in the browser.

- **The split.** The later night's league is held still (replacement level, category weights, market, prospect fits) and the
  player's own numbers are put back to the earlier night's one group at a time (`E.revalue`). Shapley value: each group's
  effect averaged over every order of putting them back, so the parts add up and no order had to be picked. What is left of
  the change shown is "other players getting better" (or worse; "the rest of the league" until 2026-12-24). Groups: **production** (projected numbers per game), **games** (projected
  games, with injuries and availability; his games and his team's so far go back together, `_tg`, or every regular looks as if he had
  missed games then, which said "better prospect numbers" about McDavid until December 24), **contract** (owned or not, type, salary, years), **record** (what the prospect
  model reads: this season's lines in every league, career NHL games, draft, birth date), **calendar** (this season counts
  only for the part still to play, `E.remFrac`). `check_why.js` puts a whole earlier player into tonight's league and gets the
  same value as all groups put back: a field the engine starts to read and no group holds fails there.
- **What can't be a reason.** A model change (today's engine reads both nights). Age (taken as of September). Line and
  power play: the engine doesn't read `p.dep`; they work through the projection. Who owns him: only owned or not matters to
  the value, so a trade in our league is named beside the reasons ("moved A → B") with no number, and so is a new NHL team.
- **Projection updates** (tools/model_breaks.js): the values shown leave the update's step out, so the reasons do too. The
  window is split in two (up to the night before it, and from its night on), each half in its own later night's league. "Then"
  and "now" of a projection don't compare across an update, so those facts aren't quoted.
- **What is said.** Under 0.3 (`WHY.MIN`): "no real change". A part is named from 0.3 and a tenth of the change; the rest
  is "other things" when it is over 0.15. A rookie's NHL games move his projection and his prospect numbers: one reason when
  both point the same way. The numbers in brackets are the player's own from the two nights' files: what he did in between
  against his average before (from 5 games) or his projection, and only when they point the way the value went.
- **"Passing 150 NHL games".** A player under 25 off his rookie deals leaves the prospect model at 150 NHL games
  (`E.projectYears`), a step in value in one night (Mateychuk -2.3 on the way from 147 to 151 games).
- **The old nights** come out of git (`nightFiles()`). The nightly's checkout has one commit, so it makes a temporary copy
  with the commits only and reads the few files it needs: 6 nights in about 5 s. A night counts only when its file gives the
  history's values for 97% of the players; a missing one, or no network, means no reasons for that window (the pages then
  show what they did before) and never a failed build. No new night is started after 60 s.
- **The file.** data/values.js: `why` = { min, j: windows with reasons }, `p[id].y[window - 1]` = [production, games,
  contract, record, calendar (hundredths), then production, games and record facts in short codes (listed above `prodFact`,
  `gamesFact` and `recordFact` in tools/value_why.js), NHL team then]. 213 -> 249 KB (+17%; 49 -> 63 KB as sent). The words are made by
  `DP.whyParts`/`DP.whyLine` in assets/js/pages-movers.js.
- To see it before the nightly has run: `node tools/value_history.js`. When engine.js changed it re-scores the kept nights first
  (about 2.5 min in December, full clone).
- **A gap in old data looks like a move.** The builds of Dec 14 to 17 counted one game too few for 38 TBL and STL players
  (week 11, "Fourth data audit fixes" above) and projected them for about 5 games fewer. The nights' files stay as they
  were, so until Dec 25 the week's reasons say "more games expected" for them (Neighbours +3.2, Carlson +2.7).

## What became of it (2026-12-23, staging)

Each card on Trade History ends with the pieces that moved again (`DP.tradeNext(trade, move)` in pages-trade.js): the first later
trade in which the team that got the piece gives it up, or its drop before that (drops are known since September 28, 2026, when the
nightly log starts). A pick that has been used goes on as the player taken with it. Only the next step is told; the link opens that
trade, which tells the one after. Nothing is added up: a piece that went out in a package has no value of its own. Test:
`tools/test/tradenext_check.js`.

## A trade night, end to end (2026-12-23)
Rehearsed with made-up Fantrax answers (a 2-for-1 with a pick, cap space and an IR player; a trade whose halves came a night apart).
- **Halves on different nights**: `join_halves()` in tools/build_data.py joins a part that goes one way only with the part between the same teams seen
  within two days. The trade keeps the first part's date and `prev`/`seen` window; `rest` = when the last part was seen (Since your last visit).
- **`E.tradeOf(move)`** is the one place that matches a logged move to its trade; `E.tradeCount()` counts a team's trades (it was one per night). A move
  that belongs to a trade is placed against the deadline by the trade's time (`E.htdInfo`), so a half seen after the deadline doesn't cost the discount.
- **Dead cap**: `cap_penalties()` follows a traded contract to the team that has it now. The team that drops him pays, once. A contract dropped since the
  nightly update leaves its dead cap at once on the site too (`owe()` in assets/js/live.js).
- **Alerts**: one line per trade, and a move is in one morning's message and one Monday email (by when it was seen, not its day).
- Tests: `tools/test/check_tradeday.js` (pages and messages), `check_fantrax.py` (joining, dead cap), `live_fx_check.js` (a drop between two builds).

## The trade pages: what testers ran into (2026-12-23)
Test for all of it: `tools/test/tradepages_check.js` (phone), with the sums in `check_deals.js`.
- **One cap rule for trade ideas**, `DP.tradeCap(team, gets, sends)` in pages-trade.js: a deal can't put a team over the cap on the day (`space`), nor leave
  it over once its injured players are back (`low`), unless it is over then without the deal too and the deal doesn't make that worse (`still`). Those stay
  in and say so. "Search every team" and the badges of the other two lists use it; a red badge = over on the day, a yellow one = over with IR back.
  Once a deal can only be for next season (`E.nextOnly()`: trades closed, or the season over) it is next season's cap with the contracts signed for it
  (`y` in the result says which), as the Trade Machine's "In short" has it. Test: `tools/test/tradelate_check.js`.
- **"Search every team" works out every fair deal once** (`pool()` in pages-dealkit.js, `S.all`: 73 to 370 a team, half a second at most on a computer) and each choice picks from
  those. Before, each team's best 14 were taken before the caps were looked at, so "Anything" could say "no deal" where "Draft picks" had two.
- **"Balance it"** (`balancer()`) offers a piece only when the deal with it is Fair by the badge above it (`Fair` = the two sides within 10% of their
  sum); when no single piece does that, pairs (three at most, no piece twice); when no pair does, the closest there is and what is missing. Untouchables
  of yours are left out.
- **Another deal opened while the Trade Machine is scrolled** ("Trade for" in a quick view, the search box, a deal you keep) shows from the top; a change made on
  the page itself (a piece added, a "Balance it" link) leaves the page where it is: `own` in pages-trade.js. app.js only goes to the top for another page.
- **Trade History**: every side says what it got and what it gave (`sides[t].m` and `.gm`; `.l` and `.gl` by the league's lens), the letter comes from those two and the line
  above the list says how. The trade scoreboard adds up the same numbers: in the one three-team trade it used to take off the average of what the
  other two got (Bethesda -10.4 for a deal it came out of at +0.3), which the GM report cards never did.
- **Help in one category** ("Looking for" on Search every team; `want: 'cat:Hit'`): deals that add more than 0.15 expected wins in it over the weeks still to lock, the
  most first. It is `E.gain().byCat`, the number behind "Biggest category changes" in the Trade Machine and its cut-off (`E.useValue` hands it on as `by0`), not a new measure.
  The categories come weakest first by the ranks behind the Team Hub's weaknesses; the ones given up are left out, and all of them once a deal can't help this season.

# 8. League rules, contracts and cap

## Contract rules from the commissioner (2026-09-26)

**Partly replaced on 2026-09-26: see "2026-09-26: commissioner answers round 4".** RFA prices use the 2026 add-ons (1, 1, 2, 3, 4, 5) in 2027 too; the open
questions at the end are answered there and in round 3.

Contract rules from the commissioner (2026-09-26, with screenshots of the constitution):
- Cap: $104M 2026-27, $113.5M 2027-28 (NHL/NHLPA agreement), $127.5M 2028-29 (NHL projection to the Board of
  Governors, reported by Elliotte Friedman; commissioner had heard ~$129M). Held flat after that (assumption).
- Auction bands: 2025 initial ($95.5M) $1-2.49 1y, 2.5-3.99 2y, 4-6.49 3y, 6.5-8.99 4y, 9-12.5 5y, 12.5+ 6y.
  2026 and 2027 offseasons ($104M): 1-2.9 1y, 3-4.4 2y, 4.5-7.4 3y, 7.5-9.9 4y, 10-13.9 5y, 14+ 6y. The six $1M
  2026 BIDs missing from the sheet are therefore 1-year deals.
- ELC up: release, 2y $2.5M, 3y $4.0M, 4y $5.5M, 5y $7.0M, 6y $9.0M, or one more ELC year at $1.75M then UFA.
- RFA up (under 27 on June 30): 2-6 yrs at 1.5x (2-4) / 1.75x (5-6) premium; base can't decrease; offer sheets exist.
- Initial-auction RFAs follow the contract sheet's Offseason Action formula: price = mult x salary + add-on,
  mult [1, 1.5, 1.5, 1.5, 1.75, 1.75]; add-on 2026 [1,1,2,3,4,5], 2027 [1.5,1.5,3,4,5,6].
- MNR graduation mid-season: stays $0, ELC in the offseason; graduated on the active roster = locked to active.
- Open questions sent to the commissioner: 1-yr ELC option (Savoie/Silovs signed 1-yr ELCs in 2026 and the sheet's
  2027 tab prices them with the initial-auction formula, not the ELC menu), offer-sheet rules, bands for 2028+,
  whether divisions matter for playoff seeding, in-season FA pickup contract terms.

2026 auction calibration: 62 BID signings, $147.9M spent out of ~$247M league space. Paid $/projected win: under-27
1.10, 27-31 0.39, 31+ 0.26, so price is modeled on 3-season value. 2027 price level = space ratio / supply ratio.

## 2026-09-26 (later): commissioner answers round 3 + upkeep

**Partly replaced on 2026-09-26: see "2026-09-26: commissioner answers round 4".** RFAs on auction contracts keep the sheet formula every time, not only for the
first deal, and RFA1 drops do count as dead cap.

- ELCs: most are 2 yrs at $1.5M (a 1-yr ELC has been used). Initial-auction players: first RFA deal = sheet formula,
  the next one = constitution premium rule. Auction bands stay at the $104M set (no scaling) until changed.
- Hometown discount exists (a bid can keep a player below band, e.g. Evangelista's 1-yr-band salary on 2 yrs); the app
  trusts the contract sheet's terms. Offer sheets: offers/trade packages for post-ELC RFAs, no set compensation.
- Graduating in the minors: can stay down; promoted after graduating = can't go back. Offseason: ELC or release.
- Division winners are playoff seeds 1-2. Dead cap: only BID (and ELC) drops count; FA-contract drops are free
  (RFA1 assumed to count, to confirm). Penalties: raw/2026-27/league/cap_penalties.csv (Olivier $1.4M confirmed).
- Upkeep: everything automatic on GitHub (nightly + 1 AM ET refresh, hourly alerts) + config/league.json settings file.
- Fantrax's internal API (live scoring, trading block, cap penalties) needs a login, so those are computed instead.

## 2026-09-26: commissioner answers round 4
- RFA1 drops count as dead cap (confirmed). TommyG10's Lundkvist/Buchnevich penalties match Fantrax.
- IR (commissioner, 2026-09-26): a player in a Fantrax IR slot doesn't count against the current season's cap
  (`irCapExempt`). The slot comes from the nightly/live Fantrax sync (`p.fs`); future seasons are unaffected.
  Lineup check + lock alerts warn when activating an IR player would put the team over the cap.
- Hometown discount (HTD): anyone on the team's roster continuously from the trade deadline until he becomes a free agent
  (still on the roster, or released when his contract ran out: a drop on or after `hometownDiscount.freeAgency`, by default
  the day after the fantasy season's last day; a cut before then, a trade, a claim or a drop and re-add loses it); 10% off
  the winning bid, the bid still sets the term (Evangelista: $3.1M bid = 2-yr band, paid $2.79M). Deadline: config
  hometownDiscount.tradeDeadline (2027-01-29 11:59 PM ET; empty = the current owner is assumed eligible). Since Dec 18,
  2026 each change in the nightly Fantrax log (tools/fantrax_api.py sync) carries `prev` and `seen`, the times of the
  snapshot before it and the one that showed it, and a logged trade carries its moves' window. `E.htdInfo` places each
  one: before the deadline (seen <= deadline), after it (prev >= deadline), or unknown (the window takes in the deadline:
  the first run after it, or nights with no snapshot). A trade in such a window counts as before it (trades are closed
  from the deadline until the season is over) unless the window runs into the offseason; an add or drop in it keeps the
  holder and marks it `unsure` (pages show "(unconfirmed)" via `U.htdQ`). Older entries carry only the day seen: trade
  export dates are Eastern (after = later than the deadline's Eastern day), moves log days are UTC (after = later than
  the day after the deadline's UTC day). On the deadline's night `.github/workflows/deadline-eve.yml` starts the refresh
  about 40 minutes before it (tools/deadline_eve.py), so that window is about an hour. league.js keeps the last 400
  moves plus every move from a week before the deadline on, so the discount still sees them at the auction.
- ELCs: $1.5M for 1 or 2 years (Savoie, Silovs signed 1-yr). Model uses 2.
- Zacha's "RFA" cell in the contract sheet is wrong (he's 29); the age rule already sends him to the auction.
- RFAs on auction contracts (BID -> RFA1 -> ...) keep the sheet formula; the constitution premium rule is only for
  post-ELC players. Numbers for 2027 not final; commissioner: base them on this past summer's (+$1M) formula.

## Traded cap space (2026-11-13)

**Answered on 2026-11-13: see "Commissioner answers (2026-11-13)".** The October cap move is confirmed, and a player in a Minors slot is off this season's cap too.

- Traded cap space (2026-11-13). The league trades cap space, and the three-team trade of 2026-11-12 (M.M, nbracken,
  BULLIES) included $4.0M of it; the site treated every team as having the league cap. Fantrax's public
  getTeamRosters response carries `salaryCap` per team (BULLIES $100.0M, PuckLuck $100.5M, btsay45 $107.5M,
  nbracken $108.0M, everyone else $104M on 2026-11-13), which is the league cap plus or minus traded cap.
  - tools/fantrax_api.py saves it as `caps` in the snapshot. diff_moves() turns a change between two snapshots into
    `{"type": "cap", "from", "to", "amt"}` events in moves.json (cap_moves(): equal amounts paired first, then
    largest to largest; a change with no partner is logged one-sided). The league cap is the figure most teams have
    (ties: nearest the average). tools/test/check_fantrax.py covers the pairing.
  - The two cap moves that predate this (PuckLuck -> btsay45 $3.5M, BULLIES -> nbracken $4.0M) were entered in
    moves.json by hand: the amounts and teams are Fantrax's, the dates are the only trade this season between each
    pair (2026-10-14 and 2026-11-12). Each carries a `note` saying so. Confirm the October one with the commissioner.
  - build_data.py: league.capAdj = {team: [$M by season]} (this season only: last season's three cap trades did not
    carry into 2026-27 in Fantrax, so traded cap is treated as one season's). add_logged_trades() puts the cap in
    the trade it belongs to (same day, connected teams). It also used to drop an asset from a logged trade if the
    same asset appeared in any earlier uploaded trade export (a pick or player traded twice): it now matches on
    asset + both teams + within 4 days. That restored the SPG 2027 2nd in the three-team trade and Dragicevic in the
    Oct 24 one.
  - engine: E.capAdj / E.capOf / E.capMoves; E.teamCap(team, roster, dead, capIn) returns cap = league cap + adj
    (+ capIn for a what-if) with `base` and `adj`. Every cap-space number goes through it.
  - Value of cap space: lens cap weight x $M / ($/WAR) x win-now weight x share of the season left for this
    season's cap (`cur`), i.e. the mirror image of how dvWith charges this season's salary. In tradeUse it is also
    multiplied by the team's win-now weight. Cap traded in a past season keeps the unprorated figure in Trade
    History and the league-lens fit.
  - Trade Machine: cap is an asset (`c:AMOUNT:FROM>TO` in the link, one entry per sending team, amount editable in
    place), "Cap space after" per team, a one-click "X sends $Y of cap space" when one team ends up over, cap offered
    as a balancer. Trade Finder flags ideas that leave either team over its cap. Trade History names the sender of
    every asset in 3+ team trades. live.js applies a changed team cap on the visit, before the nightly build.

## Commissioner answers (2026-11-13)

- Commissioner answers (2026-11-13): traded cap is one season only for now (multi-season cap may come later: capAdj
  is already an array by season); the Oct 14 cap move (PuckLuck -> btsay45 $3.5M) was part of the Skinner trade;
  **only the active roster counts against the cap**, so a salaried player in a Minors slot is off this season's cap
  like one on IR. Checked against Fantrax: every team's Active + Bench payroll (plus dead cap) fits under its cap,
  which the old rule (everything but IR) did not (mertin was $1.6M "over"). config `minorsCapExempt` (default true);
  E.offCap(p) returns 'IR' / 'M' / null and E.teamCap uses it for season 0 only (`mn`, `mnP` next to `ir`, `irP`).
  Later seasons still count every contract. The lineup check's "adds $X back to your cap" now covers promotions
  from the minors too.

## The goalie minimum as Fantrax scores it (2026-12-12): GAA and SV% only

A usability test found the weekly results (rebuilt from the locked lineups x NHL stats) off the Fantrax standings for
10 of 14 teams. Fantrax's standings after each week, from the git history of raw/2026-27/fantrax/snapshot.json
(210 category results a week), compared week by week with `E.history()` (12 of 70 matchups off, each by one category):
- The three team-weeks below the 2-GP goalie minimum (week 5 CGN, week 7 BULLIES and BHHC, 1 goalie GP each) are all
  scored by Fantrax with W and SHO as played and GAA and SV% lost. CGN week 5: Fantrax 8-5-2 needs CGN to win W (1-0)
  and tie SHO (0-0); taking all four from CGN gives 7-7-1. BULLIES and BHHC week 7: SHO 0-0 is a tie in Fantrax, not a
  loss. Three of three, each matchup exact once the rule is GAA and SV% only.
- So `goalieMinCats` (config/league.json, default `["GAA", "SV%"]`) sets which categories the minimum decides, and the
  engine reads it as `E.GMIN` everywhere it applied "all four" (standings rebuild `E.catResults`, `E.liveScore`, live
  odds, the season simulation, the matchup odds' goalie-failure mix, records, thresholds, close calls). The goalie
  lineup bonus for reaching the minimum (`E.lg.gMinBonus`) is scaled to the number of categories (0.15 x 2/4).
  The commissioner's note (2026-09-25) says all four; the rules text shows both. Setting `goalieMinCats` to all four
  categories brings the old scoring back.
- Agreement with the standings (`H.check`, team-category results that differ): 34 -> 28 of 2,100. The nine matchups
  still off are each one category: seven have Cor (estimated) as the closest call, one a Cor tie at 54.13 vs 54.14,
  and week 4 ROO-SPG is likely a stat correction (STP 18-17 or W 2-1). Analysis scripts: none kept in the repo
  (scratch only); rerun by diffing consecutive standings snapshots against `E.history().weeks[n].games`.

## Cap and contract audit fixes (2026-12-13)
An independent check recomputed every team's cap from snapshot.json, the contract sheet and cap_penalties.csv: all 14
teams' 2026-27 totals, traded cap, IR and Minors relief, 2027-28/2028-29 commitments, the 12 dead-cap rows, MNR
graduation (84/42, career GP checked against the NHL), the 126 future picks and 30 player contracts all matched. Fixed:
- Offseason Planner, Decisions tab: the 2027-28 cap outlook left out dead cap (Wags8210 $3.30M, BULLIES $2.00M, CGN
  $1.25M), so those teams showed that much more space than the Roster planner and League outlook tabs. It now has a
  "+ dead cap" column and uses each team's own cap line (`E.capOf`).
- Cap page, 2027 offseason action list: the 1yr–6yr prices came from the sheet's "27 Offseason Action" tab, which adds
  $1.5M-$6M to auction-lineage RFAs and prices ELC players like auction contracts. Everything else (Model call, option
  calculator, Planner, player pages) uses `initialAuctionRfa.formula` (+$1M style, commissioner 2026-09-26) and the ELC
  menu, so the row disagreed with its own Model call (Gauthier 4yr $8.35M vs "@ $7.35M"). The columns now come from the
  engine's own options (`E.nextDecision(p).opts`); a player the model can't match keeps the sheet's number, marked *.
  "Matthew Savoie" (sheet) is matched to "Matt Savoie" (Fantrax), as the build does.
- Cap page, dead-cap calculator: a player in a Minors or IR slot is already off this season's cap (`E.offCap`), so
  dropping him frees nothing now; it said "frees $0.50M" (Hinds, Minors) and "Cap saved $8.10M" (MacKinnon, IR).
- Draft Picks: the subtitle said ownership is replayed from the trade history; it comes from Fantrax's pick list (the
  replay differs on 5 of 126 picks and Fantrax wins, `apply_fantrax_league`).
- A contract type Fantrax and the sheet disagree on is now kept (`p.c.sct`, logged by the build) and shown on
  Commissioner Checks. One today: Colby Barlow (Wags8210), BID $0 on Fantrax (below the $1M minimum) and MNR on the
  sheet. The site follows Fantrax, so he shows as a 2027 UFA; which is right is the commissioner's call.
Not changed (rules the repo doesn't settle): the sheet sends Elias Pettersson (D, RFA1 off a BID) to UFA at 24, and 14
under-27 BID deals signed in 2026 end as UFA on the sheet; a second post-ELC RFA deal's "base that can't drop" is read
as the larger of the old base and the ELC-menu price; Drew Doughty's $0.90M BID is below the $1M minimum on the sheet.

## The commissioner's list and the graduation rule (Dec 23, 2026; staging)

`DP.commishWeek(DP.commishChecks())` (pages-commish.js) is the list on top of Commissioner Checks; `tools/test/commish_check.js` makes every
kind of line happen. The graduation rule ("on the active roster when he graduates, or promoted since: he can't go back down") needs to know
where a prospect was on a given day: the nightly sync keeps `raw/<season>/fantrax/minors_slots.json` (`note_slots()` in tools/fantrax_api.py: a
new entry when an MNR player's team or slot changes), and `graduates()` in the build puts `DP.league.grads` = {id: [day he graduated, slot then,
1 if he has been up since, day he was first seen back in the minors]} next to it. `python tools/research/slot_history.py` rebuilds the file
from the snapshots in git's history (full clone, about a minute): `tools/go_live.sh prepare` runs it when this goes live, so the days in between
aren't missing. On December 23 all 19 graduates were fine.

## The league rules by subject (Dec 23, 2026; staging)
The first tab of Rules & Methods was one list of about 25 bullets. It's now a card per subject (`leagueRules()` in assets/js/pages-about.js), with a row of buttons to
jump to one. Every number is read from the league file through `E.RULES`, and the prices after a contract come from `E.resignOptions()`, the function the projections and
the Offseason Planner use, so the page can't say something else than the site does. The subjects, their other names and their longer headings are `DP.RULES` in
assets/js/jump.js: the search box finds them ("dead cap", "how many years", "offer sheet"), after the pages unless the rule's name is typed. A card's address is
`#/rules?view=rules&at=rl-<subject>`. A new rule needs a line in `DP.RULES` and an `add('<subject>', ...)`; `node tools/test/quick_check.js rules` fails if either is missing or
a number isn't the league file's.

# 9. Pages and how they are built

## Category Insights: how it counts (2026-11-10)

Category Insights (2026-11-10): E.catStrength(mode) = z-scores/ranks from E.history() (actual), E.teamCats(null,
E.openFrom()) (rest of season) or a blend (actual weight n/(n+6) weeks). E.partnerFit is rank-based and two-way:
10 x sqrt(get x give), get = sum need(myRank) x spare(theirRank) (until 2026-12-23: min + a quarter of the total,
which put teams with nothing to give first). Player suggestions leave out
the league's 40 most valuable players.
`avg` is the strength in the category's own numbers (the league's average plus z times the blended spread), so its order is
always that of the ranks: One category shows it as "Both" and the league table as the per-week number. It can sit a tenth
outside the two numbers it is made of.

## Quality-of-life pass (2026-11-13)

- Quality-of-life pass (2026-11-13):
  - History entries are numbered (history.state.i, app.js navInit/onHash). An open card pushes its own entry, so
    Back closes the card and stays on the page; before this, Back changed the page underneath and left the card up.
    Following a link out of a card closes it, and the card's leftover entry is stepped over in either direction.
    Back / Forward to a page restores its scroll position (retried while the page finishes rendering, dropped as
    soon as the reader touches anything); a new page starts at the top. U.setQuery keeps the entry's state.
  - Search finds pages (by name, group and the PAGE_WORDS aliases in app.js; word starts only) and teams as well as
    players; an empty box lists the six players opened last (localStorage dp_recent).
  - Phones (<= 860px): bottom bar (Home, My team, Live, Trade, More = the full menu); a tap outside the open menu
    closes it; in a table that scrolls sideways the name column stays in view (ui.table marks it `stick`: the first
    column that isn't a rank; hand-built tables use the first column; --tbg carries the background behind it).
  - Tables: "Show all N" next to "Show more" when more than one page is left.
  - Dashboard "New on the site" card from DP.NEWS in pages-info.js (dismissed per device: dp_newsSeen); full list on
    Data & Updates. Add an entry at the top of DP.NEWS when something worth announcing ships.
  - Trade Finder opens on the player picked last on this device, or in "Acquire" on the best player two of
    the team's assets could match (it used to open on the league's most valuable player, which never returns a
    package). The data build time is shown in the reader's time zone ("data updated Nov 12, 8:33 PM").

## Offseason Planner (2026-11-13)

**Partly replaced on 2026-12-23: see "Fewer pages".** Five views now: Decisions, Auction plan and Signing Sim came in from pages of their own.

- Offseason Planner (2026-11-13, assets/js/pages-planner.js; route `offseason`, three tabs):
  - E.costPath(p, war, plan) takes an optional plan: `elc` (years of the ELC an MNR signs: 2 by default, 1, or 0 =
    released) and `dec[y]` (years to re-sign at the decision in season y, 0 = let go). Without a plan it returns
    the model's path exactly (check_trade.js asserts this for every rostered player). Each decision also records
    `model`, the model's own pick.
  - Roster planner: DP.planFor(team, plan, targets) -> rows (cost and status by season per player) and yrs (signed
    deals, new ELCs, re-signs, auction targets, dead cap, cap, space, roster count, F/D/G, MNR count). Season 0 is
    Fantrax as it stands (Active + Bench = the 23; IR and Minors off the cap) and must equal E.teamCap; later seasons
    count every contract and every contracted player as a roster spot.
  - League outlook: cap space by team x season (with the site's picks, or signed deals only), what comes off the
    books each summer (DP.contractEvent: UFA / RFA / ELC up / ELC to sign), and every event for a chosen summer.
  - Decisions, Auction plan, Signing Sim (staging, December 2026): `DP.decisionTables` (pages-cap.js), `DP.auctionPlan`
    (pages-warroom.js) and `DP.signingView` (pages-sims.js, plans in `dp_sign_<team>`), see "Fewer pages".
  - ELC length: the contract sheet's Term column already says whether a signed ELC is 1 or 2 years (16 ELCs on
    2026-11-13: 13 with two seasons left, 2 with one, 1 marked UFA after). Shown as "2y" next to the contract and
    it sets when the ELC-up decision falls. New ELCs default to 2 years (config elc.years).
  - The "New on the site" card now remembers the newest entry dismissed by title (dp_newsTop), so entries added
    the same day as a dismissal still show; the old date key is read once as "seen up to Traded cap space".
  - Test note: Chromium drops localStorage for file:// pages on reload, so persistence of a plan across reloads was
    checked over http (python -m http.server), not in flows_check.js.

## My summer: the planner and the auction room as one path (December 2026)

  - My summer, one path (December 2026): calls -> the space each choice leaves -> targets -> the auction room.
    - Calls: `dp_plan_<team>` = {_s: the season they are for, pid: {elc: years} or {dec: {1: years}}}, 0 = let go. Read
      it with DP.planOf(team) only: it drops other summers' calls and players who left, and puts calls really made in
      the auction room (DP.roomCalls, pages-auctionplan.js) over the picks. First decisions of later summers can be
      tried in the season table.
    - Targets: the auction room's My plan and nothing else (`dp_aur_plan_dp-<season>_<team>` until the auction exists,
      pages-auctiongame.js; DP.myPlan = {of, won, btn, add, href, watch}). "Win him back" is a target like any other.
    - Cap space, open spots, money per open spot and the most on one player: DP.auctionMoney(team, plan), in the auction
      core's cents, drawn by DP.auctionTiles. My plan takes the same calls through AU.hqSetup({paths: DP.planPaths(t)}).
      `tools/test/summer_check.js` holds both, and the calls made one by one in a room, to the same figures for all 14 teams.
    - The room's Contract calls page suggests the picks (dashed button, "Your planner: 2 yrs"); one button makes them all
      after a question. Nothing goes to the server before that. The auction HQ sets up never sees them.
    - The "Next:" line (stepOf in pages-planner.js) picks the one thing to do now from the calls, the plan, the date and
      the room's status.

## Buy Low / Sell High and The Weekly (2026-11-14)

**Partly replaced on 2026-12-12: see "Normal shooting %: a heavier pull".** The norm carries 300 shots of the league's rate, not 120.

- Buy Low / Sell High and The Weekly (2026-11-14; assets/js/pages-luck.js, assets/js/pages-weekly.js):
  - DP.luck(): per skater with 15+ shots this season, expected goals from his normal Sh% (last three completed
    seasons' goals / shots from p.h, shrunk toward last season's league rate for F or D with 120 shots); per goalie
    with 4+ GP, goals saved vs his normal SV% (1,500 shots of league weight) on shots against estimated from
    GAA x GP / (1 - SV%) (p.ytd has no shots against). Flags at |goals| >= 3 (goalies 6) and |z| >= 1.5. "Projection
    assumes" = (p26 G - ytd G) / (p26 SOG - ytd SOG), blank when p26's full-season total is below what he already
    has (a few players: the projection's GP sits under games already played).
  - On 2026-11-14 the projection blend already expects most hot shooters to cool (Lehkonen 15.1% vs his 15.2%
    norm), but not all (Bouchard 9.0% vs 7.6%).
  - The Weekly: DP.weeklyData(n) from E.history() (results, all-play, standings before/after rebuilt from the
    games), the roster log (trades by date, adds dated up to the morning after the week), players of the week
    from data/weeks/wNN.js (loaded on demand), and for the latest week only the Radar, draft tracker, luck flags
    and the next week's marquee/closest by E.matchupProbs on the baseline. "Copy for the chat" gives plain text.
  - Team Hub gets a "Luck check" card (DP.luckTeamCard); the dashboard links both pages.
  - tools/test/check_weekly.js (2,619 checks: the luck math and flags against the formulas, every week's results,
    margins, standings and players of the week against the raw lines); in the nightly sanity step.

## November pages, batch by batch (2026-11-19 to 2026-12-12)

**Partly replaced on 2026-12-23: see "Fewer pages".** Many of these pages are part of another page now or put away: `DP.MOVED` in assets/js/app.js says where each went.
Menu: "Navigation and declutter". What the Dashboard and the Team Hub show, and in which order: "A page your way: the Dashboard and the Team Hub".

- Design pass and in-season tools (2026-11-19):
  - Dashboard: `.hero.yw` (your week: record, next lock, live score from `DP.liveOdds`/`E.liveScore`, to-do list from
    the lineup check, `DP.irTodo`, graduation watch, deadline), six tiles, `.mini-board` of every matchup this week.
  - Team Hub: `.hero` header (official record and place from `E.actual()`), sticky `.jump` section bar (`DP.jumpNav`,
    IntersectionObserver marks the section in view), "Season so far" (`DP.seasonRows`/`DP.seasonStrip` in pages-weekly.js:
    place after each week rebuilt like The Weekly, result chips linking to each recap), IR card (`DP.irCard`).
  - Menu: NAV regrouped (Overview, Players, Trades, Simulators, League, Cap & Contracts, Prospects, Schedule, About);
    groups fold (`dp_navFold`, the current page's group always shows); `FAMS` = related pages sharing the `#famtabs` row
    above `<main>` (index.html wraps main in `.mainwrap`). Weekly Preview left the menu (tab row + search via PAGE_EXTRA).
  - pages-season.js: `DP.irCheck` / `DP.irCard` / `DP.irTodo` / `DP.irLeagueHtml` (Injuries page), `DP.lineupUsage`,
    Trade Deadline (`deadline`, `DP.htdValue` = 10% × model 2027 price × term, `DP.pendingUFA`), Playoff Picture
    (`playoffs`, `DP.playoffMath`: eliminated / clinched / division / points to clinch alone), Commissioner Checks
    (`commish`, `DP.commishChecks`), World Juniors (`wjc`, `DP.wjcRows` from `DP.research.wjc` = tools/research/wjc.json).
  - pages-scout.js: Opponent Scouting (`scout`), `DP.tunedLineup` (category weights × exp(−z²/2) at the projected
    margin, floor 0.1, two passes via `E.withWeights`, keeps the better lineup), `DP.scoutData`.
- Batch 3 (2026-11-20):
  - pages-pickup.js (`pickup`, `DP.pickupData`, `DP.faSalary`), pages-form.js (`form`, `DP.formOf`, `DP.formBadge`,
    `DP.formLine` on the player card), pages-rivals.js (`rivals`, `DP.raceData`, `DP.bumpChart` also on Standings,
    `DP.allPlayH2H`), pages-records.js (`records`, `DP.recordData`, `DP.playerRecords` over `DP.loadWeeks`),
    pages-me.js (`DP.watch` in `dp_watch`, Radar Watchlist tab and stars, `DP.noteVisit` / `DP.sinceCard` with
    `dp_visitAt` / `dp_visitSince`). Dashboard to-do adds the best pickup when it's worth 0.15+ expected cats.
- Batch 4 (2026-11-20):
  - Lazy pages (movers, lines) render into a `.lz` box so the router's footer survives the async fill.
  - Tale of the Tape: pages-tape.js (`tape?a=&b=`, `DP.tapeData` lines with a better side and the edge count,
    `DP.tapeMeetings` = real meetings, all-play, next scheduled meeting simulated 3,000 times; trade fit from
    `E.partnerFit`; share as image).
  - Start Here: pages-tour.js (`tour`, `DP.tourSteps`), linked from the Dashboard when no team is picked.
- Batch 6 (2026-11-20):
  - pages-wire.js: Transactions (`moves`, `DP.transactions(details)`, `DP.valueAt(id, date)`, `DP.startsFor(id, team,
    from, details)` = finished weeks in that team's locked lineup since the add with the summed lines). Trade History
    (pages-trade.js) fills `.h-since` per trade after `DP.loadValues` (players only).
  - Record Book: `DP.dayRecords(weekDays)` best single-day team totals (counting categories) from data/weeks/dNN.js.
  - Compare: value through the season (`#cmp-vt`, C.lines over `DP.values` dates).
- Batch 7 (2026-11-20):
  - pages-power.js: Power Rankings (`power?w=`, `DP.powerAfter(n, proj)` = 45% season all-play + 25% last 3 weeks + 30%
    rest-of-season projection rank percentile (E.teamCats z over the weeks left), `DP.powerBlurb`). The older blended
    rank from `DP.teamSummary` (55% expected win % / 35% DV / 10% prospects) is now labelled "dynasty power".
  - Dashboard: your matchup's win chance day by day (`[data-ywf]`, DP.matchFlow on the week in progress).
  - Player page: `DP.playerSeasonLog(p, details)` + `seasonLog()` in player-page.js (weeks in a locked lineup, from the week
    files, plus the week in progress from `DP.league.score`).
  - `DP.closeCalls(w)` / `DP.closeTxt` in pages-weekly.js: decided categories ranked by margin / that week's league SD
    (ties and goalie-minimum forfeits excluded). Used by The Weekly (top 3) and the Record Book (top 8, two per cat).
  - Similar players (Compare's "Like ..." buttons; the player page's own list went on 2026-12-24): `DP.similarPlayers(p, n)` in player-page.js (z-scored per-game rest-of-season rates within F / D /
    G regulars with 20+ projected GP, Euclidean distance; cached per engine version).
  - Record Book MVP race: `DP.mvpRace(weeks, details)` (category units = a starter's weekly number / that week's SD of
    the 14 team totals; goalies W, SHO and 2 x goals saved above the week's league SV%). Team Hub week chips carry a
    day-by-day sparkline (`DP.fillWeekFlows`, `[data-wf]`).
  - Pickup Planner `?cat=` focus (column + sort on `r.by[cat]`); "since your last visit" adds the newest Power Ranking
    after a finished week.
  - `E.liveOdds` returns `left` (per side: scheduled skater games still to play, expected goalie starts); the Live
    Scoreboard shows it. Player cards: `DP.nextGames(p)` (team games in the next 7 Eastern days, B2B marked).
  - Trade Machine: `DP.fillValueTrends(root)` fills `[data-vt]` with the 30-day value change. Free Agents: "Last 14 days"
    column from `DP.formOf` / `DP.formBadge`.
  - Lineup regrets: `tools/scoreboard.py` `add_bench()` stores each finished week's bench and minors lines
    (`period_bench` reads Fantrax `getTeamRosters?period=N`, statuses RESERVE and MINORS; `bench_lines` scores them like the starters) in
    raw/2026-27/weekly/week_NN.json and data/weeks/wNN.js (`bench`, `minors`), backfilling saved weeks that lack them.
    `DP.lineupRegrets(n)` (pages-regret.js) tries every bench/minors-for-starter swap at the same position (F/D/G),
    rebuilds the week totals with the real lines and re-scores with `E.weekVec` + `E.catResults`; `gmin` marks swaps
    that reach the goalie minimum. Shown on The Weekly (`#wk-regret`), Team Hub (`#tj-regret`), Record Book (`#rb-regret`).
  - GM Report Cards (pages-grades.js): `DP.gmReport(details)` (needs data/values.js + week files) builds Results
    (all-play), Lineup calls (`DP.lineupRegrets`), Waiver wire (`DP.transactions`), Trades (`DP.tradeNets`, exposed from
    pages-warroom.js with `DP.luckMeter`) and Value change (`DP.values.teams`, last night minus the first on file); letters by rank (`grade()`), overall =
    mean points. Team Hub `#t-grade` line. Player page: `DP.playerMoves(p)` + `movesCard()` in player-page.js.
  - `DP.catStreaks()` (pages-records.js): per team and category, the run of W or L still going and the best W run, from
    `E.catResults` week by week. Record Book `#rb-cstreak`, Team Hub category card. Prospects & MNR: "In the NHL now"
    tile, Slot and Last 14 days columns, NHL filter (`?nhl=now`), from `p.l14`.
  - My Page (pages-mypage.js): widget registry `DP.WIDGETS` (reg(k, {name, ic, cat, desc, team, anyTeam, ns, n, size,
    link, render(box, o, t)})), presets `DP.MYPAGE_PRESETS`, layout in localStorage `dp_mypage` ({v, w: [{k, s, o}]}),
    share links `DP.encodeLayout` / `DP.decodeLayout` (URL-safe base64 JSON in `#/mypage?l=`), start page option
    (`dp_startPage`, read in app.js before the first render). To add a widget: one reg() call.
  - Title Path (pages-path.js): `DP.pathCandidates`, `DP.pathBase(n)`, `DP.pathEval(t, p, base, n)` (E.weeksFor + E.simSeason
    with a fixed seed). NHL Team Stacks (pages-stacks.js): `DP.stacksData(all)`.
  - League Feed (pages-feed.js): `DP.feedItems({values, lines})`, `DP.feedFilter(items, {team, kinds, since})`,
    `DP.feedHtml`, `DP.loadFeed(cb)`. Extra My Page widgets in pages-mywidgets.js via `DP.regWidget` and
    `DP.myWidgetHelpers` (pages-mypage.js redraws with `reload()`: the router only redraws when the hash changes).
  - Trophy Case (pages-trophies.js): `DP.trophies(details)`, `DP.trophyGroups`, `DP.trophyHtml`, `DP.loadTrophies`.
    Trade grades: `DP.tradeGrades(card)` in pages-trade.js (net / deal size). Category carriers (pages-carriers.js):
    `DP.carriers(t, details)`, `DP.carriersHtml`. Team Hub `#t-troph`, `#tj-carry`.
  - Season Grid (pages-grid.js): `DP.gridData()` (cached per engine version; E.simWeek 1000 per future pairing).
    Menu favorites (`dp_favs`, `DP.favs/setFavs`, a Favorites group + ☆ per item in app.js navHtml) and the phone tab
    bar (`dp_tabs`, `DP.tabRoutes/setTabs`), both editable in My Page → Customize. Widgets magic, rounds, random.
  - Weekly Calendar (pages-calendar.js): `DP.calendarData(t, wi)`. Player Rater (pages-rater.js): `DP.raterData()`.
  - Elo & Luck (pages-elo.js): `DP.eloData()` (K 32, category-share score), `DP.eloExpect(a, b)`. Breakout Watch
    (pages-breakout.js): `DP.breakoutData(depthLog)`, weights in `DP.BREAKOUT`. Player Rater rows carry `projPg` and
    `vs` (value per game minus the preseason projection's, p.p26).
  - Trade network (pages-network.js): `DP.tradePairs()`, `DP.tradeNetworkSvg(me)`,
    `DP.tradeNetworkCard(me)` on Trade History. Live Scoreboard "Up for grabs" line (`.lv-swing`) in card().
  - Ice time (pages-usage.js): the build writes `p.ice` = [TOI/gp, PP/gp, last season TOI/gp, PP/gp, GP] (minutes;
    last season only with 10+ GP) in `season_to_date()` and `p.i14` = [TOI/gp, PP/gp] in `recent_form()`, from the
    NHL "timeonice" report that `skater_rows()` already reads. `DP.iceOf(p)`, `DP.iceLine(p)` (player page),
    `DP.usageData()`, `DP.mmss(min)`, page `usage`, My Page widget `ice`, Hot & Cold "TOI" column. Breakout Watch adds
    0.75 x clip(ΔTOI vs last season / 2, -1, 1) (`DP.BREAKOUT.w.ice`).
  - Category correlation map (pages-catmap.js): `DP.catCorr(pos)` (Pearson on projected per-game rates, top 12 F / 6 D
    per team by WAR), `DP.catCorrCard(pos)` on Category Insights (`?ccpos=D`), `DP.pearson(x, y)`.
  - Menu: group "Models & Sims" (was Simulators) holds Aging Curves; unique icons (🥇 Leaderboards, 🪟 Contention
    Windows, 🎁 Awards, 👋 Start Here); every page heading carries its menu icon.
  - Compare: dynasty floor/ceiling and ice-time rows.
  - What wins each category (pages-thresholds.js): `DP.catThresholds()` (percentiles of the 7-day-scaled team-week
    totals, `.team(t)` = a team's average and the share of team-weeks it beats), `DP.catThresholdCard(me)` on
    Category Insights, `DP.pctile(sorted, q)`.
  - Punt Planner (pages-punt.js): `DP.puntValue(p, keys)` = p.WAR minus the punted parts of p.war (E.warOf's
    per-category split), `DP.weekWin(ps)` (Poisson-binomial chance to win the week, 8+ of 15, half for 7.5),
    `DP.puntWeek(ps, idx)` (weekly cost with the punted categories at 0 and the uniform uplift that restores it,
    by bisection) from `DP.outlookData(lockWeek)`. Route `#/punt?p=Hit,PIM`. `DP.puntSwaps(team, keys, n)`: swap
    ideas (give one of your six biggest punted-category producers, get a player within the Trade Finder's p.DV band;
    g = your WAR gain without the punts, h = their full-WAR gain, score = min(g, h) + 0.25(g + h), two per player).
  - Linemates (pages-lines.js): `DP.linemates(p)` = skaters with the same NHL team and p.dep.ln (line / pair) and the
    same p.dep.pp unit from the Daily Faceoff depth chart; `DP.mateLine(p)` on the player page.
  - Ice Time per 60 (pages-usage.js): `DP.per60(p)` = {p60, g60, sog60, phys60} from p.ytd and p.ice[0] (10+ GP);
    `DP.underused()` = P/60 >= the group's 75th percentile (F or D) and TOI/gp < the group's median, by P/60.
    The card said "if the minutes go up, the points usually follow" until 2026-12-24. They don't (tools/research/underused_after.js,
    by hand): of 100 cases this season 79 scored fewer points per 60 in the next three weeks (2.52 -> 1.87), 28 of the 37 with a
    minute a game more too, and 24 of those 37 fewer points a game. The numbers are in the models page, section 59.
  - Weekly Preview (pages-extras.js) waits for `DP.loadDepthLog` and adds a "Waiver watch" line (top three free
    agents by `DP.breakoutData(L, {maxAge: 99, fa: true})`, score > 1) for the current and next week only.
  - My Page widget registration: a file loaded before pages-mypage.js must not call `DP.regWidget` directly (it
    doesn't exist yet); use `(DP.regWidget || function (k, s) { (DP._wq = DP._wq || []).push([k, s]); })(key, spec)`
    and pages-mypage.js registers the queue when it loads. Read `DP.myWidgetHelpers` inside `render`, not at load.
    (Before 2026-11-21 the Ice Time and Draft Race widgets silently never registered in the browser because of this.)
  - pages-mywidgets2.js: widgets breakout, elo, rater, tonight, agedrift, wins, range, underused, market.

## Navigation and declutter (2026-12-11, reviewed on the preview site first)

**Partly replaced on 2026-12-23: see "Fewer pages" and "A page your way: the Dashboard and the Team Hub".** The hubs, tabs and views work as below; some of the pages named are gone.

- Menu = eight hubs (nine until December 2026; Models went into About, which is called "Rules & help" since December 24: somebody new looked for the rules everywhere but there), `DP.HUBS` in app.js: `[key, icon, name, [[tab label, [routes]], ...]]` (Home, My Team, This Week,
  Players, Trades, League, Prospects, Rules & help). `PAGES` is the page registry (route, icon, title) and `PG` maps a
  route to it; `DP.NAV` is derived from the hubs so search, favorites, My Page and the phone bar keep working.
  `HUB_OF` / `TAB_OF` map a route to its hub and tab; player pages belong to the Players hub.
- (since December 24 see "One page, one row of buttons" too) `#famtabs` above `<main>`: `.tabs1` = the hub's tabs (the first route of each tab is the link); `.subtabs` = a
  second row when the current tab holds more than one page (e.g. Values: Trade Values, Market Movers, Market Check).
- Side menu (`navHtml`): Favorites, then one row per hub, then the league guide and Settings & Alerts (always in sight there, so not a second time in their hub). The hub you are in is always open; others open with
  their arrow (`.hubx[data-hub]`, remembered in `dp_navOpen`).
- Long pages in views: `ui.views(views, hsh.q.view, storeKey, label)` returns `{cur, html, wire(el)}`; cards carry
  `data-tv="key"` (several keys separated by spaces) and `wire` hides the others with `.tv-off`. Used by Team Hub
  (`teamView`), Contracts & Cap (`capView`: Cap space / Next summer / Calculators & dead cap) and Record Book
  (`recView`), Category Insights (`catsView`: League / My team / One category; a category link opens One category)
  and Leaderboards (`leadView`). `?view=` in the address picks one.
- "Show all": rows or cards with class `xrow` stay hidden until a `[data-xrows]` button is pressed; the button adds
  `.xall` to the nearest `[data-xbox]`, else its `.card` (handler in app.js). Used by Category Insights (top 5 trade
  partners) and GM Report Cards (your card; the other 13 on demand).
- Folded content: `details.card.fold` (Injuries depth notes, IR list), `details.msec` (Rules & Methods sections with
  a search box and Open all / Close all; `#/rules#find=word` prefills it), `details.fold-in` (What's New: newest 6,
  the rest folded; `DP.newsHtml(since, max, from)`).
- Dashboard: the bargains, toughest contracts, graduation and category-leader cards moved to Leaderboards (or are
  linked from "More around the league"); League activity shows 6 moves. League Feed shows 60 items then "Show more".
  Trade History shows the newest 6 trades. Injuries & Depth: depth notes are one compact table, filtered to teams
  with your players unless "All 32 teams" is picked (`dp_depAll`).
- Phones (<= 700px): `ui.table` shows at most 25 rows to start (`PS` in ui.js; 60 on wider screens unless the
  table sets `page`), with Show more / Show all. The Live Scoreboard shows your matchup in full and the others as
  their score line (`.lv-card`, `.lv-body`, toggle `[data-lvtg]`). Tab rows scroll the current tab into view.
- Phones: a page intro (`.page-head .sub`) longer than about four lines is clamped to three (`clampIntro` in app.js,
  `.sub.clamp`), with a "More about this page" button that opens the rest.
- View switches (`.seg.tviews`) are outlined pills, unlike option toggles (`.seg`) and the page tabs above them.
- Round 3 (phones): `ui.xm(i, n)` / `ui.xmore(total, n, what)` in ui.js = the "Show all" above for phones only
  (`.xrowm` items, `.xm` button; desktop shows the whole list). Hiding uses `:not(.xall *)` with `!important`, so an
  opened item keeps its own display (flex rows stay flex). Used on Draft Center risers/fallers (4), Hot & Cold lists,
  Market Movers risers/fallers, Prospect Radar's stock-watch cards (5; headlines 4) and Ice Time's lists (5). Rules &
  Methods has its views in the row under the tabs (`?find=` opens the methods; see "One page, one row of buttons"). League Feed starts at 25 items on a phone, Trade History at 3 trades, Start Here 3 pages per step (all of
  step 1), a player's "Plays like" and "seasons like his" 4 rows (the per-game cell drops "per game"; the header says
  it), the contract-decision options the model's pick plus the best three by surplus, Scorecard's biggest upsets 4 and
  its Every call table 14 rows a page. Record Book has a fourth view, Single days (`records?view=days`); the My Page
  widgets link to the view they summarize (`?view=runs`, `?view=teams`). Tallest pages at phone width after this:
  player pages ~7-8 screens, the Record Book 4.9 (the worst before was Draft Center, 9.7). `clampIntro` now decides by character count (0.52 x the window
  width, about four lines) instead of reading `scrollHeight`, which forced a layout of each new page before its first
  paint. Source check card on Data & Updates (see "Source check" below).
- Round 5 (phones, the dashboard): the week's matchups start at three plus yours ("Show all 7 matchups") and the
  power table at its top six plus your team (`rowCls` hides by row position, so a re-sort keeps the top six of the new
  order). The phone dashboard went from 5.7 screens to 5.0; desktop is unchanged. flows_check checks both. The two
  news wires (Prospect Radar, Draft Center) start at 20 headlines on a phone (18.2 and 14.8 screens before, 3.5 and
  3.3 after) and 50 on desktop (10.5 and 8.2 screens before, about 4 after): `ui.xm2(i, nPhone, nAll)` /
  `ui.xmore2(total, nPhone, nAll, what)` mark items past nAll `.xrow` (hidden at every width) and the ones between
  `.xrowm`, with one button that shows only where something is hidden. Text columns in sideways-scrolling tables get a minimum width (`td.cw-m` 150 px, `td.cw-l` 260 px in
  app.css) so their rows stay a few lines tall: the 2026 NHL Draft tab averaged 472 px a row on a phone (15 screens,
  now 5.6), the 2028 board 158 px (now 4.4 screens), the Injuries depth notes 232 px and Draft Picks 214 px (both
  about 3 screens now), and the same on the Offseason Planner's league tab (8.8 -> 6.1), the Pickup Planner's free
  agent table (6.0 -> 4.2; "Replaces" no longer wraps) and the injury report's source column. flows_check: 2026 draft
  rows under 200 px. The minimums apply up to 1300 px wide: at 1360 they pushed Draft Picks 71 px past its card, and
  without them every one of these tables fits at 1360+ with short rows (at 1180 Draft Picks' rows would be 190 px).
- Live Scoreboard: with a team picked, the other matchups start as their score line on every screen size (was phones
  only; `.lv-fold` on the box around the cards), finished weeks included, and "Open all matchups" in the controls
  opens or folds them all. Desktop 6.1 -> 2.1 screens (a finished week 5.4 -> 1.8; on a phone 6.5 -> 2.4). With no
  team picked, desktop still shows every matchup open. flows_check checks the fold and Open all. Wider than 900 px the
  folded matchups sit two to a row (`.lv-fold` is a grid; yours, opened ones and notes span both columns): 1.9 screens.
- Prospects & MNR, Team pipelines: each team's top three on a phone (five on desktop; the card's "All N" link has
  the rest). 6.5 -> 4.8 phone screens.
- Player pages: "This season in Dynasty Puck" shows the last five weeks on a phone ("Show all N weeks"; the total row
  stays). It grows every week, so this keeps the page from getting longer as the season goes on (7.6 -> 7.0 now).
- Fewer tabs: Models had six tabs and three of them were one tool (Season Sim, Scenario Builder, Title Path all run
  the same simulator), so they share the Season Sim tab with sub-tabs (6 -> 4 tabs). Players: Compare sits under
  All players (Players | Compare), 7 -> 6 tabs. HUBS in app.js; the menu still lists every page.
- Draft Center, The class: no Central Scouting column until its first 2027 list is out (it said "Jan" on every row;
  the intro already says when it comes). The other columns get the room: rows 92 -> 72 px on desktop, 6.4 -> 5.7
  screens.
- Long notes in table cells: `ui.clampTxt(html, cls)` shows three lines (`.tclamp`, a CSS line clamp). After the page
  paints, `clampCheck()` in app.js (run with focusScrollers) adds a "more" button (aria-expanded) after each one that is
  cut off; it toggles `.open`. It re-runs after every change and resize (a note that only gets cut off when the screen
  narrows gets its button then); rows behind "Show all" are checked when shown; print shows the whole note. Used on the 2026
  NHL Draft's scouting notes (desktop about 8.5 -> 6.9 screens, phone 5.6 -> 3.5; its Style column no longer wraps,
  so the table fits a desktop card) and the 2028 board's fantasy notes (its Profile column is `cw-l` now: tallest
  desktop row 131 -> 94 px). A scan of every table at 1360 and 390 px found no other rows over 120/150 px.
- The contention badge's column (dashboard power table, Trade Deadline) is "Title window", not "Status": it comes from
  title odds, so a team at 82% to make the playoffs and 1% to win it reads "Not contending", which under "Status"
  looked like a mistake.
- Offseason Planner, Decisions & auction: the pricing rules under "Decisions for summer 2027" (ELC up, the RFA
  formulas, hometown discount, UFA age) sit in a "How each option is priced" fold; the explanation was 14 lines on a
  phone (266 px, now 103). A scan of every card hint at phone width found this the only one worth folding: clamping all
  hints would save under 1% of page height.

## Player page first row (2026-12-11)
- On desktop (1024-1360 px) the stat table ("2026-27 so far vs projection") was 25-40 px wider than its half of the
  row, so the percentile numbers sat past the card's edge, out of view. Its headers are shorter ("25-26", "So far",
  full names in the tooltip), the percentile bar is narrower on this table (`.t.pstat`), the outlook's season table
  has 6 px cell padding (`.t.pout`), and under 1350 px the two cards stack (`.g2.pgrid`). Checked on 80 players
  (the 40 highest-paid, goalies, MNR prospects, free agents) at 1351-1440: nothing scrolls; flows_check covers it.

## Offseason Planner columns (2026-12-11)
- From Dec 2 to Dec 11 the Roster planner's season columns stacked on top of each other (rows up to 227 px on
  desktop): its cells were `td.pc`, and the player-chip rule `.pc { display: inline-flex }` (ui.js `ui.plink`) also
  matched them, so they stopped being table cells. The cells are now `td.yc`. A scan of all 125 routes at 1360 and
  390 px found no other `td`/`th`/`tr` with a non-table display. flows_check checks the planner's cells, and
  browser_check now flags any table cell or row whose display isn't table-cell/table-row on every route (it flags the
  old planner code, not the fixed one). It also flags internal links (`#/...`) to a page that doesn't exist or a player
  or team that isn't in the data: 0 of about 20,900 links on the 125 routes today. Keep short
  class names off table cells, or scope them (`table.x td.y`) and check `.y` isn't a global rule.

## What needs me today, player quick view, jump anywhere (2026-12-23)
- **assets/js/needs.js**: `DP.needs(team)` → { items, notes, next }, `DP.needsCard(team)` (your own team only; first card on the home
  page and, under the header, on your Team Hub; also a My Page widget). Reads `E.lineupCheck` (kept by `DP.lineupChk` while no
  slot changes), `DP.irCheck`, `E.teamCap`, `E.graduation`, `DP.wjcTodo` and score.json's `live.sg`. `items` are decisions, most
  urgent first (rank); `notes` are facts nobody can act on now (past the graduation limit, World Juniors). A line with `sec` opens
  the Team Hub on that card, whatever view was used last. The week in progress is locked, so it is never on the list. The home
  page's hero keeps games today, the best pickup and the deadline (the old to-do list is still there if the card can't be made).
- **assets/js/chat.js**: the same thing as text for the group chat (plan 9.6). `DP.chat.player/lineup/matchup/trade` build the lines from the
  objects the page already has, `DP.chat.card(spec)` turns any `DP.shareCard` picture's rows into text (give the picture its own with `spec.chat`),
  `DP.chat.btn(kind, arg)` is the button and `DP.chat.make[kind]` the page's own text for it. Team names, never codes; a player's link has `%2A` for `*`,
  because chats read `*...*` as bold. `U.copy` does that to every address in what it copies (`U.noStars`), so all "Copy link"
  buttons have it. Test: `tools/test/chat_check.js`.
- **assets/js/step.js**: one step at a time (plan 9.10). `DP.steppers()` (called by the page observer in app.js) puts a ‹ and a › beside the
  selects in `LISTS`; the neighbour is by number, because some week lists run newest first. A tap on a player's name remembers the list it was
  in (its column in a table, else its list or card; only rows on the screen) in sessionStorage `dp_trail`, and `DP.trailBar(p)` draws
  "‹ name, 3 of 48, name ›" in the quick view and on the player page. The full page steps with `location.replace`, so Back goes to the list.
  Arrow keys only when nothing else uses them; a sideways swipe on the quick view, never from the screen's edge. Test: `step_check.js`.
- **Prospects in the quick view:** any `a.plink` leading to `#/radar?p=<key>` or `#/draft?p=<key>` opens the panel (`DP.prosId(a)` in quick.js reads the link, so a page needs
  nothing but the ordinary link). What it shows comes from `DP.quickFor.radar` (pages-radar.js) and `DP.quickFor.draft` (pages-draft.js), built from the full reports' own
  functions. In step.js such a prospect's id is `radar:<key>` or `draft:<key>`. Watch lists of later drafts (links with `&y=`) go to the report. Test: `quick_check.js pros`.
- **Safari and dropdowns:** Safari counts a dropdown's longest choice as part of the page's width. A label around a select, and `.stepper`, are clipped sideways on phones for
  that reason (`overflow-x: clip` in app.css); a new wrapper around a select needs the same, or the page scrolls sideways there and nowhere else.
  iOS 15 doesn't know `clip`: the same two are `overflow: hidden` in the block "Phones without overflow: clip". Which element makes a page too wide, and
  what would cure it, is worked out by `tooWide()` in tools/test/page_kit.js (monkey_check.js and oldphone_check.js print it).
- **Closed cards on a phone** (`data-fold="what is inside"` on a card, `foldCards()` in app.js, `[data-fold]` in app.css, 700 px and under): what
  somebody opens is kept in `dp_folds` (page and heading without its badges and small print, or the card's id; the last 40), so a card opened on one player's page is open on the next one's. A card
  that is drawn again needs `removeAttribute('data-fw')` first. `DP.unfold(el)` opens one for a link into it without keeping it. The line
  should be the card's answer where there is one. Test: `folds_check.js`. Before adding a card, a tile or a paragraph to a page: `docs/wip/staging-pages.md`,
  "Inside the pages", says what was taken out and why. Closed on a phone is whatever isn't the page's own question; a row of tiles that only counts the
  lists under it isn't worth its place; how something is worked out goes behind a `details.fine` line; a table with something under it starts short (`phPage`).
- **assets/js/deals.js**: trades somebody keeps on the Trade Machine (plan 19.1), in `dp_deals` on this device only: the address's own `t` and `a`, who
  had each piece, the day and what it was worth to the team then. `DP.deals.now(x)` says what is still to be made of it and what has happened since;
  `DP.deals.news(team)` gives the to-do list its line when one can't be made any more. Worth is `E.tradeUse` under the model lens, worked out one deal
  at a time after the page is drawn. Test: `deals_check.js`.
- **assets/js/notes.js**: your own tags and notes on players (plan 9.4), in `dp_notes` on this device only. `DP.notes.tag(p)` gives a
  tag only while it fits who owns him (untouchable / would trade: yours; target / not interested: anyone else's), so a trade never leaves
  an old tag at work. `DP.notes.off(p)` is what every trade idea asks before it offers or suggests a player: the Trade Finder both ways,
  "Search every team" (`DP.dealSearchUi`, whose "players I won't offer" are these tags now), the Team Hub's buy and sell lists (your own
  page only). New trade tools should ask it too, and say how many were left out (`DP.notes.leftOut`). The same tags count where the site names
  somebody to pick up (`DP.pickupData().good` is the list without them; `rows` has everybody) or to drop: call `DP.roomMoves(team, wi, keep)`
  on a page, not `E.roomMoves`, and your own untouchables come after everybody else. `DP.notes.mark(p)` is the sign in
  `ui.pcell`, `DP.notes.box(p)` the buttons in the quick view and on the player page, `DP.notesList` the table. Test: `notes_check.js`.
- **assets/js/mycats.js**: the categories a team gives up on purpose (plan 9.5), `dp_mycats` = { team: [category keys] }, five at most (the
  four goalie ones and one more). `DP.mycats.on(team)` is what counts: the list for your own team, [] for any other, so no league-wide
  number can pick it up. `DP.mycats.line(team, o)` is the line every page shows where it takes effect, with the picker and the off switch in it.
  The sums are the ones the punt lens had (below, "Trade Finder punt lens"), not new ones:
  - Trades (Trade Finder both ways, "Search every team", the Team Hub's buy and sell lists): `E.useValue(me, ..., punt)` on my side only.
    A link's own `punt=` wins over the stored list. `E.tradeUse` and the Trade Machine count all 15.
  - Free Agents: the kept categories of `E.gain` (`DP.mycats.kept`), as `E.useValue` counts this season.
  - Pickup Planner (and the home page's best pickup): the same, with both lineups chosen by `E.withWeights` at 0 for the given-up ones.
    Without that, a scorer who only starts once hits don't count showed no gain. The expected categories now and the win chances
    stay on all 15, so they agree with the other pages.
  - The lineup to beat an opponent (`DP.tunedLineup`, `opts.punt`): weight 0, and the best lineup by the kept categories. Its odds count all 15,
    so they can be lower than the page's own number: that is what giving the category up costs.
  - Category Insights: not a "Need", and your rank in it counts as average at worst for trade partners (`mySide`).
  - Left on all 15: the Fantrax lineup check (Team Hub, What needs me today, alerts), because the alerts are sent from the server, which
    doesn't know a choice kept on a phone, and both have to name the same players; it says so on the Team Hub. Also the Trade Value Chart.
  - No "matters most" level: no tested method says how much extra a category should count, and the league counts them all the same.
  Test: `mycats_check.js`.
- **assets/js/quick.js**: `DP.quickOpen(id, event)` is what a tap on a `[data-pid]` name calls (app.js); `DP.quickView` draws the
  panel, a class (`qv`) on the site's own dialog, so Escape, Back, the focus trap and `inert` are `ui.modal`'s. Its numbers come
  from functions shared with the player page in player.js: `DP.seasonLine`, `DP.catFmt`, `DP.injLine`, `DP.dvRankText` (place in
  dynasty value among all players and at the position, new on the player page too), plus `DP.formLine` and `DP.nextGames`.
  Settings: `dp_quick` panel | card | page, `dp_quickEnter`. `DP.watchKey(p)`: the Radar's key for a prospect, the site id for
  anyone else (the Watchlist tab has its own table for NHL players, with the dynasty value on the day they were starred).
- **assets/js/jump.js**: the header search, moved out of app.js. `DP.jumpFind(text)` returns what the box lists; page names come
  from the menu, their other words from `PAGE_WORDS` (app.js) and `MORE` (jump.js: add what people type here). A match in the name
  beats one in the other words; letter slips (`DP.jumpSlips`: 1 for 4 to 6 letters, 2 for 7 or more) only count when fewer than
  two things match as typed. Orders: "compare a and b", "trade for a", "watch a", "switch to a team".
- Test: `node tools/test/quick_check.js` (parts `needs`, `view`, `jump`; about a minute).

## Fewer pages (staging, December 23, 2026)

`docs/STAGING_REVIEW.md` says what and why; `docs/wip/staging-pages.md` where each page is now and how to get it back.

- **Old addresses**: `DP.MOVED` in `assets/js/app.js`, one line per old route: a function of the query and argument that gives
  `[new route, query, argument]`. `render()` swaps the address in place (`replaceState`, so Back skips the old one). A query
  key `at=<element id>` scrolls to that card, opens it when it is a closed block, and is taken out of the address.
- **Saved names**: `DP.favs()`, `DP.tabRoutes()` and My Page's quick links go through `DP.routeNow()`/`DP.nowList()`, so an old
  page saved on a phone shows the page it is now.
- **Search**: `DP.SPOTS` (a page that is now part of another one) and `DP.OLD_NAMES` (a page put away) keep the old names findable.
- **Put away**: `assets/js/parked/` holds the code of the dropped pages. Not loaded; `index.html` lists them. With its script line
  back, `PARKED` in app.js puts the page in the menu and the search again, and its old address stops redirecting.
- **A part that moved** (a tab or view of a page that still exists): `DP.MOVED_PART`, the same functions by route; null means it
  stayed. `DP.linkNow('moves?team=SPG')` gives the new address of an old link (the update list's "Open" links use it).
- **One time of the year**: `DP.inSeason(route)` hides Trade Deadline, World Juniors and Mock Draft from the menu, tabs and tour
  outside their weeks; their addresses and the search always work. The playoff weeks open up the same way (so did the season review until it became the Record Book's first tab).
- **Offseason**: compared player by player before the merge (December 23, 2026). The contract sheet's list of next summer's
  decisions (`DP.offseason.act27`) and the planner's own (`E.nextDecision`) named the same 20 players, and the cap outlook, the
  War Room's budgets and the planner's cap space were equal for all 14 teams, so one of each is left. `DP.sheetCalls()`
  repeats the first comparison, and Commissioner Checks shows a note when the two lists differ. The War Room's own sale tracker
  (`dp_auction27`) is gone: sales belong to the auction room.
- **Smaller pieces**: `DP.starterGames()` (Season Grid's closed block, once a Schedule Tools tab), `DP.dataTools` (Commissioner
  Checks, once on Data & Updates).
- **Methods**: the notes on Rules & Methods are named after the page they are about now, and renumbered (the notes on NHL Team
  Stacks, the Rankings Hub, the category pairs and the Punt Planner are gone with their pages; a page that comes back needs its
  note back). Texts elsewhere say "section N": change them together.
- **Unused code taken out** (December 23, 2026): functions, styles and local names nothing read, and from the build
  `DP.offseason.hist26` and four rule notes (`irNote`, `deadCapNote`, `minorsNote`, `goalieMinCatsNote`: they stay in
  config/league.json, where they explain the settings). Kept: `legacy/`, the fantasy app (`fx-*.js`), `fa/`, `prospects/` and
  `shinylive-sw.js` (they catch old links).
- **Test**: `node tools/test/moved_check.js [route]`. Every key of `DP.MOVED` and `DP.MOVED_PART` needs a line in its CASES.

### What's different: for a manager who knew the old menu (December 23, 2026)

In `assets/js/pages-tour.js`; what a regular stumbled over is in `docs/wip/habits.md`.

- **Who**: `DP.noteOld()` runs before `DP.noteVisit()` at the start of every visit. A device with a `visitAt` from before gets
  `newlook: { at }`, a new one `{ fresh: 1 }`, for good. `DP.newLookDue()` is true until "Got it" or for three days, then `{ at, ok: 1 }`.
- **The note**: `DP.newLook()` puts it under the heading of the page the site opens on (Home, or the start page). Five lines
  (`fiveThings`), and the starred pages and phone tabs that have another name now. While it is due, Home leaves out "New on the
  site" and "Start here"; reading it also marks the updates so far as seen (`newsTop`), so nobody gets a second box.
- **Later**: the same five lines and "Where did it go?" are a card on Start Here (`#/tour?at=tour-went`, the list alone
  `?at=went-list`). The menu links the list for everybody and for good (the owner, December 24: it "needs to be kept"), and so does the search. Don't take it out.
- **Old addresses**: `DP.sayMoved()` says "Season Sim is part of Playoff Picture now." once per old page (`went`).
- **Search**: an old name typed in full (`WENT` in pages-tour.js) comes first; for a page put away the row says "instead of
  Market Check".
- **Team Hub**: its view buttons stay under the header on a phone (as the old jump bar did), and a tap goes to what it shows
  when that starts below the screen (`ui.views`). `ui.headH(t)` = how much of the top is taken; use it when scrolling to something.
- **Test**: `node tools/test/newlook_check.js`.

## What the short names mean (2026-12-23, staging)

`assets/js/words.js` holds the site's dictionary (`DP.WORDS()`): the word, a sentence or two in plain words, other names people type,
and where to read more. Numbers in it (graduation line, ELC salary, discount, goalie minimum) come from the league settings. Three ways
in: "Words on this page" at the foot of every page (`DP.wordsHere`: words found in the page's text plus the tables' headings that
carry a `title`; nothing is looked for until it's opened), the search box (kind `word` in jump.js: an exact word or name comes before
teams and players, "what is ..." looks wider), and a finger held for half a second on anything in the page with a `title`, which
until now only a mouse could read. The tap that would follow is swallowed, so a held heading doesn't sort its table. A new short
name on the site needs a line here; a new table heading needs its `title`. Test: `tools/test/words_check.js`.

## Deals typed in the search box (2026-12-23, staging)

`chat(q)` in jump.js reads "A for B", "A vs B" (or "A or B") and "trade with TEAM". A side is cut at "and", "plus", "with", "+", "," and
"&"; each piece is a player by name (exact words only, no guessing at slips), a pick ("a 1st", "2028 R2", "Gators 2027 2nd": the team's own
pick first, then the earliest) or cap space ("$2M"). Every piece of a side must be held by one and the same team; deals with your own team come
first, three at most (three players called Hughes give three deals). A side of picks or cap alone can only be yours unless a team is named.
Tests: `tools/test/answers_check.js`.

## The search box answers questions (2026-12-23, staging)

`assets/js/answers.js` (`DP.answers(typed)`) gives the answer itself, above the other results, to a simple question: week locks, the
trade deadline, the playoffs' dates, first place, most cap space; for a team (or "my"): opponent this week, next week or in a given
week, last week's result, cap space, record, playoff and title odds, draft picks; for a player: whose he is, contract, injury, value,
next games, age. `WHAT` is the list: the words that name the subject, what it is about, the function that answers. A line is only given
when **every** word typed is understood (the subject, a team or player found by name, a small word), so page names and half sentences
stay with the search as it was. The numbers come from the functions the pages use (`E.teamCap`, `DP.standPlace`, `DP.poPct`, ...), and
nothing is simulated for it: without tonight's precomputed season the odds line stays away. A last name shared by several gives a line
each (three at most, not the ones nobody has or would want). With nothing typed, the list ends with three examples. Test:
`tools/test/answers_check.js` (every team by its name and by one word of it, 150 players, 30 things it must leave alone).

## Small things around "your own" (2026-12-23, staging)

- **The number on My team** (phones): the red and orange lines of "What needs you today" (`DP.needs`, `DP.needBadge` in needs.js). It
  is kept from the last time the list was made for your team; when no page has made it, it's worked out once the phone is idle, and again
  when the rosters or the day change. Grey lines (nice to do) don't count. Test: `quick_check.js needs`.
  The same number goes on the app's icon when the site was opened from the home screen (`navigator.setAppBadge`; iPhones show it only
  when notifications are allowed, Android doesn't). A long press on the icon offers My team, Matchup, Live and Trade: `shortcuts` in
  manifest.json, icons `assets/shortcut-*.png` drawn from `ui.icon`.
- **"Worth to you"** on the Trade Value Chart leaves out the categories you're giving up (`E.useValue`'s last argument), like the Trade
  Finder's own side. The market columns don't move. Test: `mycats_check.js`.
- **My Page's Market movers** name the biggest reason for each move (`DP.whyParts`), the first one that goes the same way as the move.
  Reasons come with the nightly's value history, so they show once staging's nightly tools are live.
- **No team chosen**: a page about one team shows `ui.teamAsk(what, any)` (ui.js), the fourteen teams to tap (`data-myteam`, handled in
  app.js: it becomes your team and the page fills in where you are). `any` = the page also has a list to look at a team without making it
  yours. Don't write "Pick your team" sentences of your own. Test: `quick_check.js noteam`.
- **Compare**: `DP.recentPlayers(n)` (jump.js), your watchlist and `DP.similarPlayers` give one-tap suggestions. A list opened from a link
  (`?ids=`) becomes your own list with the first change.
- **Sideways overflow in tests**: compare `scrollWidth` with `document.documentElement.clientWidth`, never `innerWidth`: with `isMobile`
  Chromium zooms the page out when something sticks out, `innerWidth` grows with it, and the overflow isn't seen.

## A page your way: the Dashboard and the Team Hub (2026-12-23)

`assets/js/dash.js`. A page declares its cards once, `DP.dash.page(route, { key, name, cards })`, or `views: [[view, name, cards], …]` for a
page in `ui.views`, and gets the whole thing: arrows, dragging, Hide, Done, undo, Back to normal, its line in Settings and its place in a
setup taken along (`DP.SETUP`, one key a page). Kept as `{ o: the cards' order, h: the cards put away }`, nothing while it is as it comes:
`dp_dash` for the Dashboard, `dp_dash_team` for the Team Hub with one of those per view, `{ season: { o, h } }`, the same for all 14 teams.
`?arrange=1` shows the cards cut to their top with arrows, a handle and Hide; with views it is the open one's (`&view=`).
- **Ask `P.on(key, view)` before working anything out for a card**, also in what runs after the draw. The Dashboard's your-week card reads
  every matchup's odds for its goalie line and the stakes, so without the league board they still come a matchup per turn.
- **A new card**: a line at its normal place in the page's declaration (`HOME` in pages-overview.js, `HUB` in pages-team.js), then `if (on('key')) C.key = …` on
  the Dashboard, or `CARD.key` (its HTML, `''` when there is nothing in it) and, for what goes in afterwards, `FILL.key` on the Team Hub.
  Somebody who arranged the page before gets it after the card it follows normally (`DP.tset.order`, the columns' rule).
- **A new page**: declare it, put `P.edit(…)` in place of its cards when `q.arrange` is set, `P.html(…)` or `P.keys()` + `P.foot()` otherwise,
  then `P.wire(…)`; add `arrange` to `DROP` in stars.js.
- Not cards: "What needs me today" (always first), the note about the new look, the tour's invitation (`pin`: under your week, or first when
  that is hidden); on the Team Hub also the header, the tabs and the six numbers, which belong to all four views.
- `DP.dash.pair(grid)`: a half-width card left without a neighbor takes the whole row (`.dz-w`).
- **Checks**: `dash_check.js`, `hub_check.js`.

## The Team Hub builds only the open view (2026-12-23)

Its four views used to be built in one go and hidden with CSS. Now `build(view)` in `DP.pages.team` makes a view's cards when its tab is first
opened, and they stay for the rest of the visit. The text and the HTML of every card were compared before and after: 14 teams, four views, as
one's own page and as somebody else's, no difference.
- **A card is only in the document once its view has been opened.** A link to one goes through `ui.bring(id)` (at=, "What needs me today"): it
  asks the page (`main._bring(id)`), which builds the view, and opens its tab. A card its reader has put away is there for that visit and says
  so. A check that reads all four views opens the tabs first (agree_check.js).
- The category profile was in two views, Season and Strategy; since December 24 it is on Strategy alone (`tj-cats`; a link to `tj-cats-season` still opens it).
- Your own team (December 24): "What needs me today" is whole on the first view and one line (`DP.needsLine`) on the others; the six tiles are the numbers alone
  (`.stats.slim`), "More on these numbers" brings back what stands under them. Another team's page has the full tiles.
- On paper only the open view prints, as before.
- **Season is made ready ahead of the tap** (`ahead` in pages-team.js): 1.2 s after the page is up, one card or one fill per
  `requestIdleCallback`, out of sight. A tap in the middle does the rest at once (`steps`). Not when the browser says to save data
  or is on a 2G line, not once the tab is hidden or the person has gone on. On a phone (CPU at a quarter), from the tap until the
  view is complete: 0.59, 0.47 and 0.48 s before, 0.09, 0.12 and 0.08 s after (medians of three series); the longest piece of work
  while idle 0.07 s. Somebody who taps within the first second gains nothing: 0.61 s before, 0.71 s after (15 runs each on a busy
  machine), because the report card's work now leaves gaps for the page. Strategy and Roster are not prepared: their taps have less to
  wait for.
- `U.dataFile(src, done)` (util.js): a data file several cards ask for at the same time is fetched and run once. The Season view asked for each
  week's file twice and for data/values.js up to three times. Use it for new files.
- Speed, script and layout time until every card is filled in (middle of five runs, old and new code on the same machine): opened on This
  week 664 → 182 ms, on Season 753 → 641 ms, another team's Season 364 → 276 ms. **The first tap on Season after This week costs more
  than before, 211 → 436 ms**: its work is done then and no longer up front (the two together 875 → 618 ms). Elements on the page 2,900 →
  760 to 1,380; This week no longer fetches the finished weeks' files. `speed_check.js` can stop before the last Season card is
  filled in, so its number for that view swings (2 to 12 units); measure it to the last card before saying it got faster or slower. Its work
  budget is still the old one (5.4, up to 9.6; 6.8 in a full run).

## Season in review (2026-12-23)
`records?view=review`, the first tab of the Record Book (assets/js/pages-review.js; the old `#/awards` address goes there).
It replaces the "Season review" card, which only showed one team from March on. The tab reads "The season so far" until the
regular season is over, then "Season in review"; the Record Book opens on it by itself once then (`recYear` in the
browser's storage), after that on the tab last used.
- **A card is a list of rows** `{ id, title, sub, rows, note, links }`. `rows()` draws it on the page, `DP.review.picture()`
  hands the same list to `DP.shareCard`, and `DP.chat.card` makes the text from it, so the three can't differ
  (review_check compares them). Row kinds added to share.js for it, free for any other picture: `lead` (a big line with a
  badge), `nums` (tiles), `item` (label, line, small print), `bars` (both ways from 0) and `path` (place week by week).
  Words are strings or parts (`{ p: player }`, `{ t: team }`, `{ w: week, s: words }`): links on the page, plain in the picture.
- **Order:** the year; one team's year (yours, or the champion's/leader's when no team is picked); final table and playoffs
  when there are any (`E.poSeeds()`, `E.poWeeks()`, `E.champion()`); month by month; weeks to remember; moves; players;
  schedule luck; totals. The first card needs no extra files; the rest wait for data/values.js and data/weeks/wNN.js and are
  added one at a time from the top, so nothing on screen moves.
- **Where the numbers come from:** results, all-play and schedule luck `E.history()`; the table after each week
  `standingsAfter()` (The Weekly); the closest matchup = won by the fewest categories, then the smallest `DP.closeCalls` z
  (matchups with `g.off` are left out: which category decided them isn't certain);
  the upset = the last odds recorded before the lock (`DP.modelCalls`, never the re-scored ones); players of the year = the MVP race
  (`DP.mvpRace`), for a team over its own lineups; best pickup = value gained + 0.6 per week started (as in the League Feed);
  the trade that moved most = the widest gap between the sides' change in dynasty value of what they received, players and
  the players taken with used picks, from the first night on file on or after the deal (the history starts in late September,
  so summer trades count from there; the card names the date). Months: a week belongs to the month its fourth day is in.
- **A team's headline** is the first that fits: champion, finalist, 1st place, five or more wins in a row, up five places or
  more, first in a category, three in a row, up three places, top three, a better record against the whole league than its
  own, and otherwise its best week. Always a fact, never a dig at anyone.
- The review reads the season that is loaded. When config/league.json moves to the next season it starts over
  (docs/COMMISSIONER.md, new season checklist).

## Past seasons (2026-12-23)
- `tools/season_book.js` (nightly, after the value history) files a season in `raw/seasons/<season>.json` once its regular season is
  over (`E.poSeeds()`), again every night until a week after the final (stat corrections), then the book is closed: trades and
  pickups made in the summer belong to the next season. `--again` files it once more, `--check` only builds it. A file that knows more
  weeks, or the champion, is never replaced by one that doesn't.
- What is in it: the review's own cards as rows (`pack()`: players as id + name, teams as code + name, week links as words, "4.3 now"
  as "4.3 at the end"), all 14 team years, names / colors / letters as they were, table, playoff teams, champion, final, and each
  category's best week; and the auction price line (`auction`), which the next season's prices go by until its own auction is on file. 43 KB for a whole season, built in half a second without a browser.
- `data/seasons.js` = a few lines per season (loaded by the Record Book's "Past seasons" view); `data/seasons/<season>.js` = the
  cards (loaded when a season is opened, `DP.bookView`). `DP.meta.past` (build_data.py, from the file names) says whether there is a
  season to show, so nothing is asked for that isn't there. The data gate has them as their own group.
- `U.asTeams(teams, fn)`: team names, colors and letters as of then while `fn` draws. Picture and chat text are made inside it.
- Before week 1 the Record Book shows the past seasons in place of its empty tables. `node tools/test/pastseasons_check.js`.

## Try a lineup (2026-12-23; staging)
`matchup?view=try` (assets/js/pages-trylineup.js), a view of the Weekly Matchup page, not a page or menu entry of its own.
Ways in: a button on your own matchup while its week is open, one under the Team Hub's lineup check, one at the end of the
"Lineup to beat" card, "Try in my lineup" on the Pickup Planner, the Free Agents page and a player's quick view, a link somebody
sent, and the search box.
- **Same numbers as everywhere:** a lineup is scored by `E.teamWeek` + `E.matchupProbs` and simulated by `DP.weekSim`. Both best
  lineups give the Weekly Matchup's default, both as set in Fantrax its "Lineups as set in Fantrax". "Against" is a choice of its
  own, so the starting points are always compared against the same lineup.
- **Starting points:** `set` (Fantrax), `best` (`E.baseline`), `beat` (`DP.tunedLineup`, only shown when it isn't the best
  lineup). Each keeps its own list of swaps `[out, in]`; undo takes the last one off. A link says where to start (`from=`, `vs=`);
  a lineup already being worked on comes back instead, except for a link to the lineup to beat them.
- **What can't be done** is decided in one place, `DP.tryLu.no(list, out, in, week, team)`, which returns the reason: 12F / 6D / 2G
  with an F/D player in either place, an NHL game that week, a projection, nobody from another team. Minors and IR players can go in.
- **A free agent** (from "Try a free agent", from the panel for one spot, or from the Pickup Planner) is a swap like any other whose
  player isn't on the roster; his id is kept in `fa`, so somebody the team drops later never turns into a pickup by accident. The
  list is the Pickup Planner's pool (`DP.faPool`), each tried in every spot he can take and ranked by what that does to the
  expected categories. In or out of the lineup is all that counts: taken out again, he isn't an add any more.
- **Who makes room** (`S.room`): `DP.lineupRoom(team, week, ids)` in pages-pickup.js counts players on Active + Bench plus free
  agents plus call-ups, against `E.rosterLimit()`, and the cap after `DP.faSalary` and the salaries that count again. The Pickup
  Planner uses the same function for the best lineup with each free agent in it: "Making room" is for its best add, "Cap after"
  for each one's own spots and cheapest moves. (It used to count the pickup alone: for 8 of 14 teams the best lineup also calls up
  one or two players from Minors or IR slots, so 2 or 3 have to go, and "Cap after" was up to $3.9M too high.) A free agent the
  best lineup has no place for is counted on the bench there, while "Try" puts him in a starter's spot. All of them, the Team Hub's
  "Roster room" (`E.lineupCheck`) too, count with `E.spots`; check_season.js holds them together, for every team. One too many, or a cap below zero: it asks who goes, from `E.roomMoves`
  (IR, Minors slot, then the cheapest drop, with `DP.deadText` for the dead cap), nobody who starts. A graduated prospect is named
  as not offered. The pick is the swap's third item (`[out, in, goes, ...]`), so one Undo takes both back; it only counts while a
  spot or cap is short. Closed without an answer, the page keeps the question open. For a call-up of your own the page only says
  so, with a button. Dropping somebody never changes the week's numbers.
- **From the Pickup Planner** (`DP.tryLu.href`: `add=`, `from=best`, and the opponent's lineup the planner counts) it is the best
  lineup with that player in it, so the win chance is the planner's "win a → b". Free Agents and the quick view use the same link
  through `DP.tryLu.link(p, team, icon)`, which is '' unless a team is chosen, he plays in the week still to lock, isn't out hurt
  and isn't on another team. For your own player there is no `from=`: he goes in where he's worth most, on top of the swaps already
  made; one who starts already reads "Try without him" and opens with who could go in for him. Swaps already made there are put aside, with a
  button to bring them back.
- **With or without the call-ups** (`DP.pickupWeek`, 2026-12-23): when the best lineup with the free agent in it calls up the
  team's own Minors or IR players, the best one from Active + Bench plus him is scored too (`exclude`, as `E.lineupCheck` does with
  its `stay`). It is the one suggested, everywhere (gain, spots, cap, win chance, "Try in my lineup"), when it is at most 0.005
  expected categories behind: over five weeks that was 202 of about 1,500 such pickups. Otherwise "Making room" says in one sentence what it would get, its
  spots and its cap; and when the call-up alone beats the free agent alone, it says to do that one first. The week without
  anybody new is chosen the same way, so a free agent never gets credit for a call-up left alone.
- **A link** ("Copy link"): `team`, `w`, `from`, `vs`, `lu` (the starters), `add`, `drop`; ids without their stars, about 240
  letters. It carries the lineup, not the numbers: they are worked out on opening, the same as the sender's while the data is the
  same. A lineup from a link lives in the address, changes too, and never touches `dp_trylu`; "Use my own" goes back, "Keep this
  one" (your own team only, with Undo) stores it. With no team chosen it offers "Pick your team" and stays open after that, as
  does a Weekly Matchup link (one line above the odds; with a team, "My own matchup" beside the buttons). Players who have moved are left out and named, their spots empty.
- **Kept** in `dp_trylu` per team and week. Dropped when read: weeks that have locked, another season, a swap whose player left
  the roster or, a free agent, signed elsewhere (the page names him), one made in Fantrax since. When the week locks while the page is open, the next tap says so.
- The copied text is always the way from the lineup set in Fantrax, whatever the starting point, adds and drops first; with none set
  it's the whole lineup.
- "Your categories": the ones given up are left out of the ranking of players, never out of the odds or expected categories.
- Speed: everything but the odds is drawn at once; the odds follow one simulation at a time (`U.inTurns`).
- Test: `tools/test/trylineup_check.js` (compares with the Weekly Matchup page and with sums made from the engine alone).

## The team, lineup and commissioner pages, seen by testers (2026-12-23)
- **The best lineup is never below the one that is set.** `E.lineupCheck` weighs the lineup as set like any other: where it projects more against
  this opponent than the one the weekly values pick, it is the best one (`opt`, and `room.eStay`, "without calling anyone up"). `E.lineup` with
  `injuries`: a place nobody healthy is left for goes to an injured player who is in it already (his chance of being back beats an empty place);
  one on the bench or IR is never put in. Bethesda's "without calling anyone up" had two empty places and read 3.4 beside 3.5 as set.
- Expected categories that are compared (as set, best, the difference) have two decimals everywhere: 3.5 and 3.7 beside "+0.1" and "0.15" was one number.
- **Next season's cap space says what it counts.** `DP.callsIn(t)` (pages-planner.js) is the one count of a team's contract calls next summer (its RFAs,
  ELCs that are up, ELCs to sign: the planner's own cards) and `DP.callsNote(t)` the sentence with it, under the planner's figures: how many calls are
  still HQ's (★), what they add, and the space with only the contracts signed today (`E.teamCap(t)[1].space`). Strategy on the Team Hub has the
  same space, the same count and a link; it had $41.0M and "2 players on the action list" beside the planner's $37.95M and four calls.
- "Also leaving" in the planner is in order of salary, with the amounts; the ones past five open with a tap (`#pl-gone`). "Start" (`toCall()`)
  brings the first open player's choices between the header and the bottom bar and marks them for a moment (`.pl-here`).
- **Two weakest categories, two measures.** Strategy's list is the projection (how many of the other 13 teams this team's best lineup would beat in a
  category); Category Insights' all-play share is the weeks played. Both are right and can name different categories (Bethesda: G projected 14th,
  GAA lowest so far), so Strategy says which it is and adds "Weakest so far" (`#t-sofar`, from `E.history().ap`).
- **What needs me today** also has a line under "good to know" for starters who are day-to-day (`k: 'dtd'`): set in Fantrax, with a game that week and
  not counted out by `E.injuredOut`. The lineup line names everybody who comes in and everybody who goes out (one of two sitters was missing where
  the other was named on a line of its own).
- **One word for one injury.** `ui.injWord(p)` is IR, OUT, DTD or HOLD as the injury list has it, and every badge uses it (IR was "OUT" on most pages).
  The Fantrax slot reads "IR slot" where it stands beside a name (`DP.fsTag`), so the two can't be mixed up.
- Roster by slot (Team Hub) has the badge on every slot, and `marks()` under it (`#t-marks`) explains the marks that are there: "~2.4", "27%", ▲▼.
  Only the kinds on the page are explained; a phone has no pointer to hold over them.
- The report card's fifth grade is "Value change" (with "since Sep 26" on the Team Hub, from `DP.values.dates[0]`): it grades how much the roster's
  dynasty value moved, not how high it is, and read "Roster value B-" beside "14th in league".
- **The Weekly's preview names everybody a side misses.** `DP.missing(t, wi)` (pages-extras.js): players `E.injuredOut` counts out who would be in the
  team's best lineup that week if healthy, best first, starters and IR alike. It went by season WAR over 2, which named 3 of the 16 for week 14. The
  pointer to Commissioner Checks (the goalie risk of the goalies actually set) is once under the cards, not in the text for the chat.
- **Commissioner Checks, "This week".** Healthy players in an IR slot are a line and a message for each team (they were one line without a message, left
  out of "Copy for the chat"). A team that is under the cap only while somebody is on IR gets a note, not a violation: the amount is
  `E.capWithIR(t).low`, the Trade Deadline's "with IR back". A contract type that Fantrax and the contract sheet have differently
  (`DP.typeClash()` in pages-cap.js, from the build's `p.c.sct`) is in the list too, and Data & Updates counts it as a fourth check beside the
  nightly three (`DP.qcHtml`), so it no longer says "all match" while Commissioner Checks names one.

## Small leftovers (2026-12-23)
- **Auction, My plan's fit** (`AU.fillSpots`, pages-auctiongame.js): the starting spots a team has nobody for are filled with real players at
  replacement level (WAR nearest 0, which HQ prices at the minimum salary) before a target is added. With the spots empty, the first goalie or
  defenseman was worth the whole spot, whoever he was.
- **Large text**: `@media (max-width: 17em)` answers the browser's own text size, not a font size set on `html`. A part that has to change with
  either (Weekly Matchup's bars) asks its card: `container-type: inline-size` and `@container` in rem. A table on an auction page goes in `.tbl-wrap`;
  `auction_rules_browser_check.js` opens every fold of those pages at 200% text and looks for anything off the side.
- **The saved copy (sw.js) doesn't grow**: `prune()` keeps one version of each file. 200 nights of new data files in the real sw.js: 237 copies,
  13 MB, as after the first night.
- **Two opposite waiver claims** between the same two teams within two days read as one trade (`join_halves`), on purpose: Fantrax's rosters say who
  has a player, not how he got there, and a claim keeps the contract like a trade does. Trades whose halves reach Fantrax on two nights are real.
- **Back after a player's panel** (app.js, `pageFiles`): a page isn't kept while a file it asked for is on its way, but one asked for with a panel open
  is the panel's. `back_check.js` holds the files back 0.7 s and asks that the page left is among `DP.keptPages()`.

- `node tools/test/check_radar.js` compares the stored Radar history with the live engine: after an engine change that moves values it fails until the
  nightly (or `node tools/prospect_radar.js --backfill`) has scored the history again.

# 10. Looks, tables, phones, print, access and speed

## Team colors, headshots, share cards, contrast (2026-11-19 to 21)

  - Team identity: `config/league.json` teams[].color / .abbr → `DP.meta.gms` → `U.teamColor`, `U.teamAbbr`, `U.teamBadge`
    (square with letters), `U.teamLabel` (dot + code), `U.teamChip` (badge + name, `{ link, b, code, size }`). Colors were
    picked for 4.5:1 white-letter contrast (checked in check_season.js).
  - Headshots in lists: `ui.pcell(p, { pos: 1 })` wraps position chip + 24px headshot (`DP.headshot(p, 24)`, cropped to
    the face) + name in `.pc` (inline-flex) so the name wraps beside the picture. `opts.av === false` leaves it out.
  - Share as image: `assets/js/share.js` `DP.drawCard(spec)` (1080px canvas: head / game / team / text rows, and the season review's lead / nums / item / bars / path) and
    `DP.shareCard(spec, file)` (preview, Download, Share on phones). Buttons on The Weekly, Live Scoreboard, Trade Machine.
  - Accessibility (2026-11-21, axe-core WCAG 2 AA scan of every menu page in both themes: 6,379 + 1,987 contrast
    failures down to under 10): `--faint` raised (#868f9b dark, #5f6773 light), light-theme status colors darkened,
    dark `--bad` #ff6b63, `--on-accent` for text on orange, heat text by step in `C.heatInk`, capped heat mixes,
    underlined text links (`#main a:not([class])`), `.seg` toggles are role="group", labels on unlabeled controls.

## Accessibility sweep (2026-12-11)
- axe-core (WCAG 2 A + AA rules) over all 125 routes in browser_check's list, dark and light, 1360 and 390 px wide.
  Two findings, both fixed: (1) tables that scroll sideways with nothing focusable inside couldn't be reached from the
  keyboard (21 routes on a phone, 2 on desktop). `focusScrollers()` in app.js gives such a `.tbl-wrap` tabindex=0,
  role=region and its card's heading + " (scrolls)" as its name; it runs 500 ms after `#main` changes (a
  MutationObserver) and on resize, so the page has painted before `scrollWidth` is read. (2) The grey MNR tag on your
  own highlighted row was 4.1:1; it uses `--ink2` there. Also: the mini star buttons (Prospect Radar) are 24 px, the
  smallest tap target WCAG 2.2 allows. flows_check checks the scroll regions on Standings at phone width.
- Cross-page consistency (same day): every team's record and playoff odds read the same on Team Hub, Standings, Season
  Sim and Playoff Picture (checked for all 14 in a browser); flows_check now checks Standings, Season Sim and Playoff
  Picture for every team on each run.

## Page speed on a phone (2026-12-18)

Every page was timed at phone width with the CPU slowed four times (Chrome's throttling, about a mid-range phone),
measuring the longest stretch the page could not respond to a tap. Seven pages froze for most of a second or more.
The fixes change no numbers: a before/after comparison of the simulations, trade lens, lineup regrets and match flows
gave identical results, and the text of every changed page is the same as before.

| Page | Before | After | What it was |
|---|---|---|---|
| Draft Race | 3.9 s | 0.09 s | "What a win costs" simulates the season twice (1,500 each) in one go: `E.simSeason({ then })` now runs the seasons a slice at a time (the same random stream, so the same numbers) |
| Team page | 1.4 s | 0.3 s | lineup regrets worked out for every team to find one team's; the recommendations and strategy cards in one turn |
| The Weekly | 1.2 s | 0.2 s | seven matchups' day-by-day odds in one turn: now one per turn, and a finished week's are kept |
| Trade | 1.0 s | 0.2 s | each player's value re-read every lock date (`E.lockTime`): parsed once per schedule, `E.remFrac` kept |
| Trophies | 1.0 s | 0.15 s | the same lineup regrets, 14 times: each team-week's is now kept (`DP.lineupRegrets` cache) |
| Season Grid | 0.9 s | 0.1 s | 63 week-ahead matchups simulated in one turn: `DP.gridWarm` does a week per turn |
| War Room (your team) | 0.7 s | 0.2 s | each pool player's fit (the rest of the season re-optimised with him) in one turn, and again after every sale logged: kept per team and data, worked out a few per turn |

Everything else stays under half a second (Draft Center 0.4 s the first time, its mock projection is kept after).
Tested: `check_season.js` checks the sliced simulation against the one-go form and that it stops when the page has gone.

The buttons that run simulations were timed the same way (the longest freeze after pressing them):

| Button | Before | After |
|---|---|---|
| A Scenario Builder link (it simulates as it opens) | 4.8 s | 0.26 s |
| Trade: "season odds" (1,000 seasons twice) | 1.7 s | 0.18 s |
| Season Sims: Run again | 1.1 s | 0.08 s |
| Title Path: each player checked (500 seasons) | 0.6 s | 0.2 s |

They use the same sliced simulation; pressing the button again while one runs starts over. The results are the same
as before (compared on the page, and `check_season.js` checks the sliced Title Path and Scenario Builder against the
one-go forms).

A page drawn a little later than its first turn (the War Room's pool, once the fits are worked out) still gets its
table back as it was left on Back/Forward: the page keeps `ui.restore` from when it was opened and sets it again while
it draws. Once the fits are known (a sale logged, Back to the page) the War Room draws in one go, so it keeps its
scroll. `flows_check.js` checks both.

## Number and date formatting, and the first load (2026-12-18)

`U.fmt` and `U.date` called `toLocaleString` / `toLocaleDateString` with options, which builds a new locale formatter
on every call: 15 µs a number and 40 µs a date on a desktop (four times that on a phone), against 0.4 µs with the
formatter kept. Every table goes through them, so they now keep one `Intl.NumberFormat` per number of decimals and one
`Intl.DateTimeFormat` (the same text: checked over 24,000 numbers and 800 dates, and on every page). `E.htdInfo` keeps
the trade deadline's Eastern date instead of working it out for each player. Over all 127 pages at CPU 4x the longest
freezes add up to 6.3 s instead of 8.2 s (Live 0.24 s to under 0.05 s, the league's offseason tab 0.23 to 0.08 s, Cap
0.19 to 0.14 s); the text of every page is unchanged.

The live odds (`E.liveOdds`, 3,000 simulated rest-of-weeks a matchup) work out each category's spread once per team
instead of on every draw: 20% faster, the same random draws in the same order, so the same odds. The Dashboard used to
work out all seven matchups' odds before it drew anything. The score doesn't need them (who leads each category now:
`E.liveNow`, checked in `check_scoreboard.js` to give the full odds' score for every matchup, either order, live and
final), so it draws the scores at once and adds the odds a matchup per turn (`DP.liveNow`, the same cache as
`DP.liveOdds`), your matchup's line first, the card at the top and the week's stakes once they are all in. A final week
needs no odds at all now. First load of the Dashboard at CPU 4x:

| | Before | After |
|---|---|---|
| Content on screen (no team chosen) | 1.9 s | 1.6 s |
| Longest freeze (no team chosen) | 1.46 s | 0.90 s |
| Longest freeze (team chosen) | 1.40 s | 0.95 s |

What's left in that freeze is `E.init` itself (about 0.6 s: the 2 calibration passes over every team-week, the dynasty
values), which every page needs before it can draw.

The Team Hub was the heaviest page after that (first visit at CPU 4x: a 0.46 s freeze, 1.9 s of freezes in all). Its
jump bar read `scrollWidth` in the middle of the render, which laid out the whole page early and again once the rest
went in: it now checks its edge fade in the next animation frame. The Prospect Radar card goes in a turn after the page
(the first one builds the whole radar). The free-agent targets, the trade strategy's buy and sell shortlists and the
punt check work through their candidates a slice at a time (`U.inTurns`: about 40 ms, then the page gets a turn, in the
same order, so the same answers), and the trophy case asks for this team's badges only (the other 13 teams' lineup
regrets were worked out just for their clean-sheet badges). Now the longest freeze is about 0.2 s and they add up to
about 1 s; the text of all 14 Team Hubs, the Dashboard and the Trophy Case is unchanged. `check_season.js` checks
`U.inTurns` and that one team's trophy case matches the full set.

The same for the two next-heaviest pages. The Weekly Preview simulates each matchup's week 3,000 times: it did all
seven in one go (0.44 s at CPU 4x) and now does one a turn (each is seeded by its week and place, so the same numbers);
the lineup watch and waiver watch go in a turn of their own after. The Draft Center's League pick column comes from 300
simulated league drafts, which it ran before drawing the class table (0.43 s): the table now draws at once with "…" in
that column, the pool is built a turn later and the mocks run a slice at a time, then the column fills in (the result is
kept, so a second visit draws it straight away; the player report still works it out in one go). Longest freeze: Preview
0.44 s to 0.08 s, Draft Center 0.43 s to 0.08 s, the same text on both. `check_draft.js` checks the sliced projection
against the one-go one.

The league-lens fit (`E.fitLeagueLens`, behind the Trade Analyzer's "League-implied" lens) tries 900 lens settings on
every real trade, and valued every player in those trades again for each one. A player's value only moves with three of
the four settings (lam, disc, now) and a pick's with two (disc, pick), so each asset now keeps its value per setting it
depends on and the 900 tries reuse them: the same fit (same lens, same error), about 2-5x faster (desktop: 60-83 ms to
11-39 ms), and the Trade Analyzer's first draw at CPU 4x went from 0.20 s to 0.17 s. The kept values live on that
call's own asset list, so a data change can't leave old ones behind.

A matchup's day-by-day flow (`DP.matchFlow`) is one simulated week per day (the start and each finished day), and the
Weekly's seven matchups still took 0.10-0.19 s a turn each at CPU 4x. With a callback it now works out a few days per
turn (`U.inTurns`) and hands the flow back at the end; each day's odds are seeded by the week, so it is the same flow.
The Weekly's comeback card, the scoreboard's "Day by day" charts, the Team Hub's week chips and the dashboard's
sparkline use it: longest turn after the Weekly's first draw 0.19 s to 0.06 s, freezes in all 1.1 s to 0.4-0.65 s, the
same HTML for all of them (four Weekly recaps, two Team Hubs, fourteen scoreboard charts, the dashboard).
`check_season.js` checks the sliced flow against the one-go flow, the kept copy, and that it stops when the page goes.

`E.simSeason({ then })` first ran a fixed 100 seasons a turn, which on a phone-speed CPU is 0.13-0.18 s a turn (Draft
Race's "What a win costs" had six of them, the first inside the page's own draw). It now runs seasons until about
40 ms have passed and then gives the page a turn: the same seasons in the same order from the same random stream, so
the same numbers (`opts.step` keeps a fixed count for tests). Draft Race's longest freeze at CPU 4x went from 0.21 s
to 0.08-0.09 s, and freezes in all from 1.04 s to under 0.1 s. Title Path, the Scenario Builder, Season Sims and the
trade page's playoff odds use the same call. `check_season.js` runs it on a fake clock against the one-go result.

With a team chosen (2026-12-18). The phone-speed timings above were taken without a team, so work the site does only
for your team went unmeasured. Timed again with one: the Trade Value Chart's "Worth to you" column worked out 40
assets a turn (0.15-0.26 s each) and kept running after you left the page (it checked the page's frame, which stays
when another page is drawn; it now checks its own table); the Free-Agent Finder's exact fits ran 60 players a turn
(0.14-0.17 s each); the Pickup Planner ran six 2,500-week simulations inside its first draw; Records worked out the
whole season's lineup regrets in one go. Now: about 40 ms of work a turn (`U.inTurns`), and the Pickup Planner's win
chances fill in after the page is drawn (seeded by the week, so the same numbers). Pickup Planner's first draw 0.24-0.30
s to 0.16-0.19 s, Records 0.18 s to 0.11 s, Free Agents' longest turn 0.17 s to 0.14 s (its final redraw), and nothing
runs on after the Trade Value Chart. The settled text of each (Trade Value Chart, Free Agents, three Pickup Planner
views, Records, Grades) is the same as before. Left as is: Breakout Watch's first draw (0.11-0.16 s with a team chosen).
A player page's trade market card (what he's worth to each of the other 13 teams) did all 14 teams in one turn about
0.3 s after the page was drawn (0.10-0.16 s); it now does a few teams a turn (at most 0.05 s), with the same text. The
Trade Value Chart worked out every player's floor and ceiling (E.dvRange, ~600 players, 0.15 s) inside its first draw on
a first visit; when they aren't kept yet they're now filled in after the table is drawn, a few per turn. First draw 0.25-0.49
s to 0.18-0.21 s (most of the rest is the league-lens fit, once a visit); the settled text is the same, sorted by floor
and ceiling or not.
Team Hub with a team chosen (traced at CPU 4x, `devtools.timeline`): the first draw is 0.16-0.20 s of script spread
over many cards, then the browser's first layout of the ~3,900-element page, 0.22 s (style 0.04 s, layout 0.15 s),
read by the jump bar's edge check in the next frame. A turn later the trophy case, the GM report card (every team's
grades, 0.12 s) and the lineup regrets ran in one turn, 0.15 s; the trophy case and the report card now get a turn
each (that turn is gone; the report card's own is 0.10-0.13 s), and the three fill the boxes this render made, so a
quick switch to another team's page can't get this team's numbers. Same text. Tried and left out: `content-visibility:
auto` on cards cut that layout to ~0.06 s but gives cards not yet drawn a stand-in height, so Back would restore the
scroll position to the wrong place on a long page.

## Everyone can use it, and no page got slower (2026-12-23)

**`a11y_check.js`** opens every page and a running practice auction on a phone and a computer, in both themes. What it and axe
found after the new look:
- **The keyboard lost its place** after sorting a table or "Show more" (back to the top of the page). In Chrome and Edge an arrow
  key on a closed list picks at once: on the Trade Machine the first press added whoever came next. app.js opens the list instead.
- **Headings**: player pages had no h1, the Pickup Planner two, nine pages skipped a level. A My Page block's name is a heading.
- **Text at 200% on a phone** pushed 13 pages sideways: the page's own text size was fixed in pixels, and long buttons never
  wrapped. `body` is in rem now; the block at the end of app.css (`@media (max-width: 17em)`, em there = the reader's text
  size) lets them wrap. Normal text never gets that block.
- **Less motion** (the device's setting) stops every animation and transition in the stylesheet; `U.glide()` is how a page scrolls to
  a card.
- **Tapping**: team names in dense rows were 19 px high; they answer to 24 px and more (`::after`), main buttons to 44 px.

**`speed_check.js`** measures work as the processor time the page itself used, from Chromium's trace, divided by a fixed piece of
work done next to it: at a load of 25 on four processors the numbers moved a few percent, where wall-clock times doubled. Phone, a
team chosen, this version against the live site:
- `window.innerWidth` makes a phone lay out the whole page before it answers. The "More" buttons asked at every change of the page:
  0.2 s of 0.3 s on Hot & Cold. **Ask `U.vw()`, never `innerWidth`, while a page draws.** Player Values, Movers, Buy Low / Sell High and seven more
  took two to three times the work of the live site's; now they take less.
- The Trade Finder's search froze the page once at the end; `DP.dealPick(S, f, then)` works in slices. Its odds run only for the
  deals that have been on the screen. The Matchup page's and Season Grid's simulations moved behind the first look.

**A check that all.js stops after ten minutes now counts as failed.** `interact_check.js` was one: it needed twenty-five, was stopped at page
41 of 66 every time and shown as passed. It waits for each page to finish now instead of a fixed time (all 66 pages in five minutes).

## Settings, a setup to take along, and Undo (2026-12-23)

- **Settings** (`#/settings`, `assets/js/pages-settings.js`): every choice about the site. It adds no second copy of anything:
  the ☾ button, the star in the menu, My Page and the quick view read and write the same keys (`U.store`).
- **The look** is set by a few lines at the top of `index.html` (`dpLook`), before the stylesheet, so nothing is drawn in the
  wrong look first. They stay inline: a script in the head would be left out of the bundle. They put `data-theme`,
  `data-text` (l, xl), `data-rows` (c, r), `data-calm` and an inline `--accent` on `<html>`; `assets/app.css` does the rest.
  Text size moves the root font size, so **new CSS uses `--fs-*` or rem**; letters inside SVG charts keep their size, because
  their places are worked out in px. Table and list rows take their height from `--row-y`.
- **Good and bad in blue and red** (`data-gb="b"`, 2026-12-23): `--good` turns blue. Green and red are 2.7 (dark) apart for the most
  common kind of color-blindness, where 8 is the least a pair should have; this blue and the red are 20 and more in both themes. A text
  that names the color says it with `U.hue('green')`. The shared pictures keep green: they are read by others.
- **Your team's color as the accent**: `DP.tint()` makes the color from `config/league.json` lighter (dark theme) or darker
  (light) until it has 4.5:1 on all three backgrounds. What means something must not use `--accent`: use `--good`, `--bad`,
  `--warn`, the series colors or a team's own color.
- **League times** (lineup locks, the trade deadline, World Juniors games) go through `U.leagueTime()`: Eastern, or the
  reader's zone if they choose that. Every other clock time on the site was in the reader's zone already.
- **Take it with you**: `DP.SETUP` lists what a setup holds, one line a key, with a check of its value. It is the only way in
  and out: a key that isn't there is never sent and never read. Never add the auction room's keys (`aur_*`), tokens or push
  subscriptions. A new feature that keeps something worth taking along adds its line, and `settings_check.js` then asks for
  an example of it. The code is `DP1z` + the squeezed JSON (or `DP1j`, plain, in old browsers) + a checksum; the link has it
  after the #, so it reaches no server, and it leaves the address bar as soon as it is read. What a code or "clear lists and
  plans" replaced is kept for two weeks (`setup_prev`) with a button on the page.
- **QR codes**: `assets/js/qr.js`, `DP.qr(text)`, up to 1,732 bytes. Sixteen test codes of all sizes were read back with
  ZXing, straight and tilted; `settings_check.js` holds the prints of three that OpenCV read as well.
- **Undo**: `U.undo(message, back)` after a removal, in place of "are you sure?": 8 seconds, on hold while the pointer or the
  focus is on it, Ctrl/Cmd+Z too, and read out by screen readers. `back` puts the exact old value back.
- `node tools/test/settings_check.js [choices contrast code undo wide]` (about 45 s) tests all of it.

## Tables your way (2026-12-23)

Every sortable table is drawn by `ui.table` (ui.js); `assets/js/tables.js` (`DP.tset`) holds what a manager can change about one.
Somebody who changes nothing has nothing stored and sees the table as the page draws it.
- **Columns** (`dp_tcols`, by `route|element id`): a Columns button on tables of seven columns or more. A choice is the order
  (`o`, only once something was moved), the hidden keys (`h`) and the optional ones shown (`s`), read against the columns the
  site has that day: a key that is gone is passed over, a new column shows after its neighbor on the left. **So a column's `k`
  is its name for ever: change its heading or place freely, not its key.** `off: true` = offered in the panel, not shown at
  first; `lead: 1` = the name column when it isn't the first; `ph: 1` = next to the name on a phone; `variant` on the table =
  one place that shows tables with different columns (Players' four parts). The CSV has the columns shown; the panel gives all.
- **Saved views** (`dp_tviews`): the page's own address options, filters (by their label), search, order and columns under a
  name. While one is open, changes belong to it until "Keep changes" or another chip. The link carries it readably in `tv=`.
- **The heading row** stays by CSS on a table that fits (`.tbl-wrap.fits`, over 860 px wide). Elsewhere the table sits in a
  scroll box of its own, so `DP.tset.heads()` lays one fixed copy (`.fhead`) under the site's header while a table passes it:
  out of the page's flow, hidden from screen readers, a press on it presses the real heading. The first column sticks at
  every width (`.wide`: the table doesn't fit). The copy's columns are sized from the cells that are shown: a column a phone
  hides (`.fxc-ph`) took up a place of its own and moved every name after it over the wrong numbers ("Who to cheer for", until
  December 24).
- **Phones**: search and one Filters button on a line, the choices behind it, the ones in use as chips (`.tbl-tools.tf`).
- **Back to where you were** (app.js, `keepPage`): the page you leave is kept as its own elements (the last five) and put back
  whole, so a page needn't remember anything itself: open cards, "show more", typed text, sideways scroll, the focused name.
  Not kept: the scoreboard, the auction room, a page still working (`U.working`, a "Loading…" text, a data file on its way).
  Thrown away when a stored setting changed (`U.onStore`: a star, the compare list or a kept deal only where it is listed, a card opened only on its own kind of page), the data, the
  team, the theme or the width did, or after 20 minutes; then the page is drawn again with its tables as they were
  (`ui._tstate`, also after a reload or when a phone dropped the tab: `dp_here`). A page that works for a while should use
  `U.inTurns`, and say "Loading …" while it waits, or it may be kept unfinished.
- A table drawn again into the same place with the same columns and order keeps its search, filters and sort.
- **Checks**: `tableset_check.js` (columns, views, links, headings, a phone's filters), `back_check.js` (sets things on a page,
  opens a player, comes back, compares; `all` = every page).

## Stars that keep the view (2026-12-23)

`assets/js/stars.js`. `dp_favs` (menu) and `dp_tabs` (a phone's bar) hold pages (`"feed"`, as always) and views of them:
`{ h: "feed?view=moves", n: "Transactions" }`. An older copy of the site passes over the second kind. Nothing about a page's
state is stored anywhere else: **the address is the state.** `DP.viewNow()` reads it off the page: the address's own options,
`view=` from the open tab (`ui.views`), and `tv=` for each table that doesn't stand as this address opens it (`DP.tset.now`,
the words a saved view's link uses; several tables are joined with `~~`). Options in one order, so two views are the same when
their addresses are.
- **A page is starrable as it stands when its choices are in the address, in a `ui.views` tab or in a `ui.table` with an id
  and seven columns.** A choice kept anywhere else is lost: put new ones in the address (`U.setQuery`).
- Left out (`DROP`): `at`, and the week (`w`) on pages about a week, so a star doesn't go stale. The panel says so.
- One light in the menu and one in the bar (`at()`): the same view; else the star the page was opened by, while only its table
  was changed; else the same tab; else the page's own star.
- `DP.favs()` / `DP.tabRoutes()` still give plain page names; `DP.stars()` / `DP.tabList()` give everything. Write with
  `DP.setFavs` / `DP.setTabs`, never from `DP.favs()` alone (the views would be gone).
- The star button (`.pg-star`) goes in after the title of every page but the Dashboard and the auction room's; `DP.starMark()`
  runs after each draw, tab or table change, once a frame. With no view starred and no title it stops at two lookups.
- **A sortable list** (`DP.tset.sorter(ul, moved)`): arrows, dragging and focus, for the Columns panel and Settings → Favorites.
- Pressing a star in the menu or bar whose address is already open brings its view back as it was starred (a tab or a table
  can have changed since without a new address); a page that draws its own heading again gets its star back (`DP.starMark`).
- "The site opens on" (`dp_startPage`) can be a starred view too: `DP.startStar()` gives it as a star, `DP.startPage()` just its page. An older
  copy of the site opens the Dashboard then.
- **Check**: `stars_check.js`.

## On paper (Dec 23, 2026; staging)

`assets/js/print.js` listens for the browser's beforeprint and afterprint: it switches to the light look, puts one line on top (page, team, day printed, date
of the data) and writes each dropdown's chosen value as text; the "On paper" block at the end of `assets/app.css` hides what only a screen
needs. Something that shouldn't print gets the class `noprint`; a list folded on the screen that belongs on paper gets `<details data-prt>`. `tools/test/print_check.js` prints seven pages and reads them back.

# 11. Alerts, offline copy, preview, going live and guides

## League guide PDF (assets/Dynasty-Puck-HQ-Guide.pdf)
Rewritten 2026-12-24 for a manager who has never opened the site and gets the PDF in the group chat: eight tall pages (6 x 14 in,
the same look as the auction guides), by what somebody wants to do, not by page. Rebuild it after a change to the menu, the rules or
the look: `python3 tools/guide/build_guide.py` (about two minutes; `--work DIR --no-shots` for the text only, `--draft --out FILE` to try).
- Text: `tools/guide/guide.html`. `{{go:pickup}}` writes the way there in the menu, in the site's own words, as a link;
  `[[weekly|The Weekly]]` is a link in a sentence. The build stops if a link, a name or a button isn't there (`tools/guide/names.js`),
  and `moved_check.js` checks the links on every push.
- Pictures: `tools/guide/shoot.js`, a part of the site each, 360 px wide, up to `h` pixels and cut where no line is cut through, with an orange
  ring around the thing to tap (`mark`; the build stops if it isn't there). `node tools/guide/shoot.js <dir> space drop` takes only those.
- "Before and now" (page 7) takes its old pictures from the site before the new menu: the tag `before-new-site`, or main while that is
  still the old one (`--old REF` for another).
- Rules, dates, the number of pages in the menu and the list of moved pages come from the site (`facts.json`), so a change in
  config/league.json reaches the guide with the next build.

## Guide PDF, the first version (2026-11-10)

**Replaced: see "League guide PDF".**

- Guide PDF (tools/guide): 15 pages, new Category Insights and Prospect Radar pages, the Live Scoreboard shot is the
  real week in progress (the demo hack in shoot.js is gone). Needs Pillow built for the running Python
  (python3 -m pip install --force-reinstall pillow), segno, and an Inter woff2 (npm pack @fontsource-variable/inter).
  - Guide PDF: tools/guide/shoot.js has a `pick` option (a JS expression run on the page that returns a player id)
    and `layout` (a My Page layout put in localStorage before the page loads).

## Offline copy (2026-11-19)

  - Offline: `sw.js` (network first, saved copy after 4 s or offline; same-origin GET only), registered only on https;
    deploy.yml and refresh-data.yml copy it into the site.

## Preview site (2026-12-11)
- `tools/assemble_site.sh` builds `_site/` for both Pages workflows: the live app from `main`, and `/staging/` from the
  preview branch (`PREVIEW_BRANCH`, default `claude/happy-lamport-cxojhx`) via `git archive`, with `main`'s data copied in.
- `DP.STAGING` (util.js) is true under `/staging/`: `U.store` writes `dps_` keys and falls back to reading the live
  `dp_` ones; app.js shows `.staging-bar` and skips the service worker; sw.js ignores `/staging/` requests.
- `BUNDLE` in assemble_site.sh (none | staging | all, default all since December 23): both sites load the ~95 app scripts as one
  terser-minified `assets/app.min.js?v=<hash>`, and app.css carries its hash too (`stamp_css`). sw.js caches network-first at
  runtime; its `prune()` keeps only the newest copy of a `?v=` file so the offline copy
  doesn't grow with every release. The browser suites take `DP_ROOT=<built site>` to test the bundle.
- **Parts (2026-12-23).** `tools/bundle_site.py` (called by assemble_site.sh) puts the scripts between `<!-- part:name -->` and
  `<!-- /part:name -->` in index.html into `assets/name.min.js`, fetched with the first page that needs it (`partOf`, `DP.loadPart` in
  app.js). `auction` = the auction room (151 KB on the wire), `about` = Rules & Methods, Data & Updates and the older news
  (pages-about.js, 60 KB). In a checkout everything still loads as separate scripts. Rules: nothing outside a part may need
  what is in it, except behind a check (`if (DP.AU)`); a page of the app that needs a part is named in `USES` in app.js (the
  Offseason Planner). A part fits only the app it was built with: after a release it reloads an older page, once. Test:
  `node tools/test/parts_check.js`. New news goes on top of `DP.NEWS` in pages-info.js; move the last ones to pages-about.js now and then.
- **Without a connection** (`sw.js`, `DP.offlineOn` in app.js): the worker only sees what is asked for once it runs, so on a first visit the page
  hands it its own files eight seconds later, out of the browser's cache, plus the parts not opened yet (not on a device that saves data). One visit is
  then enough for all 64 pages. Only on the live site (https, not /staging/). Test: `node tools/test/offline_check.js`.
- **Data in two files (2026-12-23).** Where index.html has the comment `<!-- data: ... -->`, bundle_site.py also publishes the nightly data
  as `data/start.js` (343 KB on the wire: what every page and the value model need) and `data/more.js` (281 KB: the Radar's history and
  headlines, the draft class, last summer's draft, and players' season lines, career lines, Tk/Cor details, height and weight). The app
  fetches more.js right after its first page, as the part `more`; pages that read any of it are listed next to `USES` in app.js and wait for
  it, a player card or prospect panel opened in that second waits too. Career and season lines of players under 26.5, MNR and ELC1 stay in
  start.js, because `E.prospect` values them. The separate files stay published, and tools, tests and the auction server read those.
  A new page that uses `DP.radar`, `DP.draft`, `p.h`, `p.car`, `p.tkc`, `p.slug`, `p.ht` or `p.wt`: add its route there. Test:
  `node tools/test/moredata_check.js` names every read that comes too early, and compares pages and values with the whole data.
  A first visit on a slow phone (1.6 Mbit/s, a quarter of this machine's speed): live site 8.7 s, with the code in parts 7.7 s, with this 6.2 s.

- **The Dashboard first (2026-12-23).** `<!-- part:rest -->` in index.html holds the page files the Dashboard doesn't use (63 of 98, 298 KB on
  the wire; the app itself is 215 KB). The app fetches it 100 ms after the first page, then `more`. Every route but `home` needs `rest`
  (`partsOf` in app.js); opened on a link to another page, a few lines in the page's head (`early` in bundle_site.py) ask for it along with the app.
  The Dashboard itself waits for it when the season is over, with deals kept, or when a week has ended since the last visit (`homeRest`).
  What is needed outside pages (a player's card, the quick view) waits with `DP.waitParts(['rest'], fn)`: it says so after 0.4 s, only the
  last tap counts and only while its page is open. When the file can't be had, the Dashboard and the quick view open without what needed it,
  the next tap asks for it again, and other pages say so with Try again. A page waits for all its parts at once (`fetchPart`), and nothing
  draws it before that (`waits`: newer rosters did, and a link's `at=` was lost). A part asked for twice runs once (`dpRan` in bundle_site.py). A new page's file goes between
  those two comments; what the Dashboard, the top bar or the search needs goes above them. So the big files were cut in two: pages-overview.js
  (Dashboard) and pages-team.js (Team Hub), player.js (a player in short) and player-page.js, pages-season.js (the math) and pages-deadline.js,
  pages-playoffs.js, pages-commish.js. Test: `node tools/test/firstpage_check.js` compares 21 Dashboards on nine days with the whole site's,
  word for word. A first visit on a slow phone went from 6.6 s to 5.0 s (the same machine, minutes apart).
- **Names (2026-12-23).** `node tools/test/check_names.js` (ESLint, no browser) finds a variable, or a `DP.`, `U.`, `E.` or `ui.` helper, that is used and
  defined nowhere, in every script of the site and of tools/. Run it after moving code between files.

### Releases and devices that already know the site (2026-12-23)
- **Going live and back**: `docs/GO_LIVE.md`, `tools/go_live.sh check | prepare | switch | after | back` (works in this checkout, prints the push,
  never pushes; `LIVE_BRANCH=other` to rehearse in a copy). `after` finds the preview's address and branch by itself in every file that isn't in its list
  `STAYS`; a sentence that has to read differently is one `say_now` line there, and `check_golive.py` fails when its words have changed. `back` also merges the way back into the preview branch with the new
  code kept: a plain merge from `main` afterwards would delete it there.
- **`/staging/` without anything to preview** (index.html, manifest.json and assets the same as the live site): `assemble_site.sh` writes
  one noindex page that opens the same address on the live site.
- **A page and its code belong together.** index.html sets `window.dpShell = 1`. Newer code on an older page (`DP.oldShell` in util.js; the
  offline copy on a slow connection) fetches the page until it has the mark, then reloads; app.js doesn't start meanwhile. An
  older page whose bundle is gone: the error listener in index.html fetches the page again, once a minute at most, and sw.js answers a
  404 for a `?v=` file from its copy. If index.html changes in a way older code can't handle, raise the number and the test for it.
- **Old and new scripts mixed.** A browser keeps each file its own ten minutes, so right after a release an older page can have its older util.js (no
  `DP.oldShell`) with newer scripts after it: it stayed at "Loading". bundle_site.py puts `tools/old_page.js` in front of every separate
  script it leaves published (not util.js): on a page without `window.dpShell` it fetches the new page and opens it. Nothing on the site asks for those files.
  To see this in a test, the certificate must be trusted (`--ignore-certificate-errors-spki-list`): with `ignoreHTTPSErrors` Chromium keeps no cache at all.
- **The watchlist's "Since starred"** compares two nights of the Radar's history (both in today's formulas), not the number stored with the star: the old
  site's formulas gave other values, and a prospect starred that day read "+10.6".
- **Settings made on the preview** (`dps_`) are copied to `dp_` once per device (`dp_previewIn`), only where the live site has nothing. Not `aur_link` or `dr_link`: the
  preview has the auction room in its menu, so having been in it there isn't having been sent a link (`DP.auctionQuiet`).
- **A page of the site before December 26, 2026 that was left open** asks nobody whether there is a newer version (`lookNewer()` is only in the new one): all 71 pages go on working
  on the new site's data files until it is opened again. A reload gives the new site at once, a new tab after GitHub's ten minutes. Playwright's `route()` turns the browser's cache
  off: to test this, block other hosts with `--host-resolver-rules` instead.
- **Kept names stay.** What the live site wrote must stay readable: `tools/test/fixtures/kept_live_2026.json` is a device as that site
  left it. `node tools/test/switch_check.js` (40 s, in `all.js pages`) opens the site on it: first and second visit, offline, a
  slow phone, a version back, the preview's settings, and what the assembly publishes.
- **A model change that waits on staging** goes into `tools/model_breaks.js` with a `key` and a test on the league data instead of a date;
  the first nightly that has it sets the date (`raw/<season>/values/model_breaks.json`).

## A page whose code or data doesn't come (2026-12-23, staging)
`DP.loadPart()` fetches the auction's code and the later half of the nightly data. A page that waits for one says "couldn't be
loaded" after `DP.partWait` (25 s) without an answer, and still opens by itself if it comes after that; a card on a page just keeps
waiting. "Try again" asks with an address of its own (`&try=1`): on GitHub's Safari engine a second request for an address that
had failed was never answered, neither loaded nor failed, so the page stayed empty for good. Test: `tools/test/parts_check.js`.

## Today's site and the new one, side by side (2026-12-23)

`tools/guide/before_after.js <checkout of main> <built or plain copy of staging, with main's data> <out.pdf>` takes the same pages in
both (a phone and a computer, Kalamazoo Kangaroo, light) and lays them out next to each other, with the measured page lengths and
what would be gone. It is for the go-live decision: docs/BEFORE_AND_AFTER.pdf on main. Not needed after the switch.

## The morning message: what is new (2026-12-23)
GitHub starts the hourly alerts job only every few hours, so the daily message goes out anywhere from 11:00 to 22:00 UTC. Injuries, line changes
and NHL roster moves carry a day but no time: by day alone most were in two messages running. `lastDaily()` in `tools/alerts.js` asks GitHub for the
run that sent the last one, reads the data files of that run's commit, and tells only what wasn't in them (a day without a run is made up). When
GitHub doesn't answer it goes by day, as before. `DP_HAD=<folder named like a date>` stands in for that commit in `tools/test/check_alerts.js`.

## The instructions (2026-12-23)
- `node tools/test/check_docs.js` (under a second) holds the owner's documents and the two guides to the code: links, files, routes, config keys, server
  options, workflow names, and every bold label after "press", "tap", "open" or "→". Rename a button and it names the line of the text to change. A
  label that belongs to GitHub, Fantrax or a phone goes in its `ELSEWHERE` list, a file that will only exist later in `LATER`.
- `setup-vps.sh` ends with a link that opens the setup form with the server and key filled in; it is built from `AUCTION_SITE_URL` in `.env`, so change
  that after going live.
- `raw/auctions/README.md` is there so the folder exists on GitHub; the build only reads `.json` files in it.

## A page left open, and what comes late (2026-12-23)
- **A tab or a home-screen app open since yesterday** asks, when somebody comes back to it or opens another page, whether the published page names
  another `data/start.js?v=` than its own (`lookNewer()` in app.js, once an hour at most: `DP.lookEvery`). Then every page says "There are newer
  numbers" with a "Show them" button (a reload, which keeps the place). It asks with `cache: 'no-store'`, and sw.js leaves such requests alone: a
  newer index.html in the saved copy without its files would break the site offline. Use the same for any request that must not be kept.
- **`DP.renderSoon()`** draws the page on screen again once no dialog is open and nothing is being typed (newer rosters, the device's day and night,
  code that came late). Use it instead of `DP.render()` for anything the reader didn't do. A page left before that isn't kept for Back.
- **`U.store.get(name, [])` and `(name, {})`** give the default when something of another kind is kept under the name. One wrong value under
  "recently opened" stopped the whole published site, since the app is one file.
- **A table whose last column comes late** ("The line" on This week's race is drawn without "Odds, 7 days", then again when `data/values.js` is there;
  Buy Low, Sell High the same with MoneyPuck's columns) keeps what somebody did to it in between: `ui.table` takes the order, search and filters over
  when the table opens the same way and one drawing's columns are the other's plus a few. Sorted by the column that isn't there yet, the order waits
  for it, also through a reload. Somebody typing in its search box stays there. Until December 24 the second drawing started from the page's own order
  (GitHub's Firefox met it, the other browsers were too quick).
- **`ui.tableStay(old, box)`** puts the old table itself into the page drawn again until its new numbers are worked out. A copy of its HTML
  looked the same, but its headings did nothing.
- **"Copy link" on a table** writes your own team by name (the Team Hub's address, a filter that lists the teams). Where a filter only has "My team",
  the message says that it means the team of whoever opens the link. A view that asks for a filter or a column the table doesn't have says so.
- Test: `tools/test/shell_check.js`.

## The two short films for the group chat (2026-12-23)
- `tools/guide/build_video.js auction|site` takes a picture of the real pages at every step and cuts them together with ffmpeg (1080 x 1920, H.264,
  no sound). The words are in its `snap()` calls, `\n` starts the second line; `--keep DIR`, then `--from DIR`, tries new wording or timing in
  `DIR/film.json` without opening a page.
- The page is 390 x 609: what a browser's bars leave of a phone, so the bar at the bottom and every pop-up is whole under the words.
- Only teams with a real team name (a space in it) are bidding, trading or playing in them. The trade shown is legal and costs neither team; when no
  week is left to set a lineup for, the site's film can't be made (Try a lineup is in it).
- They age with the pages: make them again after a change to the room's cards, the Dashboard, Try a lineup or the menu.

# 12. The auction room and the fantasy app prototype

## Fantasy app prototype (preview only, 2026-12-12)
Hidden since 2026-12-22, the code kept (`tools/app-server/apppage.js`, docs/APP_GOING_LIVE.md). The preview site had a menu section "Potential fantasy app replacement" (routes `app`, `app-team`, `app-match`,
`app-players`, `app-trades`, `app-league`, `app-off`, `app-auction`, `app-draft`, `app-commish`, `app-plan`). It asks
what running the league on our own app would look like, next to Fantrax.
- Files: `assets/js/fx-core.js` (sandbox state and rules: slots, cap with IR/minors exemptions, adds, drops with dead
  cap, waiver claims in reverse-standings order, trades, settings), `fx-pages.js` (home, team, matchup, players,
  standings), `fx-trade.js` (trade builder, AI answers, trade block offers, history), `fx-off.js` (Offseason Center,
  auction room, prospect draft room), `fx-admin.js` (commissioner tools, the Fantrax comparison).
- Everything is a sandbox in the visitor's browser (localStorage key `dp_fxapp1`), seeded from the real rosters,
  contracts and Fantrax slots of the nightly data. Re-sync starts over from the latest data. Nothing writes to Fantrax.
- Real numbers: rosters, contracts, cap, schedule, live scores, standings and history come from the same data as the
  HQ. The other 13 teams are model-driven: trade answers use the trade engine (value to that team and market value),
  auction bids use the HQ auction model, draft picks use the Mock Draft's pick logic.
- Auction room: CouchManagers-style (nominate in turn, several lots open, each bid resets the clock, proxy max bid,
  max bid keeps the minimum for every other open spot, the bid sets the term, hometown discount at payment). AI
  valuation = model price x live price level x positional need x team taste (FX.AU.scale 0.58, spread +/-0.22 in
  log terms). Sim-to-the-end check (106 sold): top 20 at a median 1.04x the model price, all at 1.11x, total
  spend 1.06x.
- Dates in the offseason timeline are marked proposed: the league's real dates are the commissioner's call.
- Rules lab (`fx-lab.js`, route `app-lab`, under Commissioner; added 2026-12-12): this season's finished weeks from
  `E.history()` (the weekly team totals, the same numbers as the scoreboard) scored under other rules: any subset of the
  15 categories, four formats (ours: category W-L-T; one win per matchup; all-play against all 13 teams each week;
  rotisserie on season totals, 14 points down to 1 per category, ties share, GAA/SV% from the summed goalie totals),
  4/6/8/10 playoff teams (division winners seeded first, as in config). Shows the standings next to ours, who moves
  and who gets in or out, and for each category what leaving it out alone would do (places moved, biggest gainer and
  loser, playoff swaps). `FX.labScore(fmt, on)`; check_app.js checks that our format reproduces E.history's category
  records and that the other formats add up (one result per matchup, 13 x 15 all-play results a week, every rotisserie
  point handed out). Nothing it shows changes the league or the sandbox.
- Schedule maker (`fx-sched.js`, route `app-sched`, under Commissioner; added 2026-12-12): draws next season's regular
  season. This season's Fantrax schedule (checked from `DP.meta.h2h`) is one full round robin (13 weeks, circle
  method) and then the first 11 rounds again, every repeat exactly 13 weeks apart; "Like this season" does the same with
  the teams shuffled. "More division games" (two equal divisions from the Fantrax divisions): d division round robins
  (7 weeks each for a 7-team division; the team sitting out in each division plays the one sitting out in the other)
  plus cross-division weeks (A_i plays B_(i+s)); the shifts s are dealt in order so cross pairs meet evenly and a
  division cycle's round order is turned by at most a few rounds against the last one, keeping every rematch 6+ weeks
  apart. "Rivalry finish" puts the last division cycle at the end (each team then plays 6 division games in the last 7
  weeks). "Balanced" keeps the fairest of 300 draws: the smallest spread in average opponent strength, strength = next
  season's projected lineup WAR from today's rosters (`E.windowStrength(t)[1]`). At 24 weeks the luck of the draw gives a
  spread around 6-9 WAR (this season's real schedule: 8.1 on the same strengths), balanced about 2-3. No dates: the NHL
  publishes its 2027-28 schedule in the summer. check_app.js checks every format at 20/24/28 weeks (a full set of
  matchups every week, pair counts, rivalry finish, repeats 6+ weeks apart, no back-to-backs) and the save.
- Players page views (`app-players?v=`, added 2026-12-12): Overview, or every category for skaters (Pt-D, G, A, 2G+A,
  PIM, SOG, STP, Hit, Blk, Tk, Cor) or goalies (W, GAA, SV%, SHO) as this season's NHL totals (`p.ytd`), the last 14
  days (`p.l14`), projected per game (`p.r`; only players with an NHL team and 10+ games this season or projected, so
  one-game samples stay out) or projected for the lock week (rate x `E.games` expected games x the opponent factors,
  as in `addSkater`; goalies through `E.gRates`). Status filter "Available prospects" = unowned MNR or Fantrax rookies
  with no NHL games (they sign at $0), not graduated.
- Commissioner tools (`fx-cmtools.js`, route `app-cmtools`, under Commissioner; added 2026-12-12): the overrides a
  commissioner makes by hand today in Fantrax and the contract sheet. Player: any team or free agent, any slot (a
  skater can't take a goalie slot or the other way round; everything else is allowed and the team's health check shows
  what's now out of line), contract type and salary by season with "then RFA/UFA", fill-ins from the rules (ELC $1.5M
  x 1/2, MNR $0, FA at the app's FA salary, the real league's contract, and an auction win whose term comes from the
  bands, with RFA/UFA from his age on June 30 when it ends). Releasing charges the league's dead cap (50% of every
  remaining BID/ELC1/RFA1 year) unless unticked. Cap penalties: add one for up to four seasons, or waive any sandbox
  dead cap (real penalties from the sheet are listed, not editable). Picks: move any 2027+ pick (`s.pk`). Every change
  needs a reason and goes to `s.log` as kind `commish` (team = one team or both), the message board, League activity
  (its own filter) and the teams' notifications. Each entry keeps the before/after state, so it can be undone while
  nothing has touched the same player, penalty or pick since (undo newest first). Player cards in the app link to it.
  check_app.js: a move between teams shifts the salary between caps, contract edit, release with dead cap, refusals,
  undo order and full restore, penalty/waive/undo, pick move/undo, notifications, and a save from the page itself.

## Fantasy app rules test (preview, 2026-12-12)

`node tools/test/check_app.js` (Playwright) loads the preview in a browser and checks the app prototype's league rules
end to end: a fresh sandbox matches HQ's rosters and cap space for all 14 teams (this season and next); slot rules
(position, IR only when injured, a graduated MNR can't go back down, full slots need a swap, the optimizer leaves no
slot over its limit); adds (full roster needs a drop, FA contract at the minimum, the pickup takes the dropped
starter's slot), drops (dead cap 50% of each remaining year of BID/ELC/RFA1); waivers (worst team first, rolling
priority that carries over between runs, `s.wprio`); trades (players and picks change hands; a trade whose player
or pick moved on while it waited for review fails instead of going through, `FX.tradeStale`); auction terms by
bid and the 10% hometown discount; a seeded season playout (champion, same seed same season, full draft order).
Writing it found and fixed two bugs: rolling waiver priority reset on every run, and a trade in commissioner review
still executed after one of its players had been dropped. Main has no app, so the nightly does not run it.

Phone usability test (2026-12-12 evening): a tester drove the app at 390x844 through seven jobs (set a lineup, claim a
waiver player, propose a trade with a pick, read the matchup, offseason RFA/auction/draft, commissioner undo, find
two rules). Two real bugs: the claim dialog called `FX.canAdd` without its claim flag, so a full roster could never
claim anyone; and the same player could be accepted in two trades. Now `FX.acceptTrade` closes every other pending
offer that shares a player or pick (status `expired`) and `FX.tradeHeld` blocks any trade with an asset already in a
deal under review. Every add, drop, claim and trade logs a `rev` record (each player's sandbox state before and
after, dead-cap entries, pick owners; an add with a drop is one record), and `FX.reverse` (commissioner tools)
puts them back when nothing in them has changed since (ownership, contract and waivers; lineup slots may differ).
The waiver run now clears the old waiver period before awarding claims, so a player dropped for a winning claim
starts his own. The rest was layout: actions next to the name on phones, 40px tap targets (`body.fxapp`), messages
at the top of the screen (`FX.toast`, with an action button for Undo/View), the lock time in ET on the lineup, the
app's own menu. `check_app.js` has 12 checks for these (`ux:`).

## The auction's second rule book (2026-12-23)
- `tools/test/auction_referee.py` has the auction's rules once more. A new move or rule in `auction-core.js` has to go in there too (`do_...` is one
  method a move), written from `docs/AUCTION_ROOM.md` and not copied from the room's code, or `check_auction_referee.js` fails on the first auction that uses it.
- When the two differ, read the page first: the room is wrong, the referee is wrong, or the page doesn't say ("The fine print" there).
  `check_auction_random.js --dump <folder> --from N --count 1` writes one auction down; `auction_referee.py -v <file>` shows every difference.
- What is compared after each move is `answers()` in `auction_trace.js` and in the referee: add a new public answer to both.

## Auction: the commissioner's "Last players" (2026-12-23)
- Move `cm.last {end: 1|0}` (1 when left out), taken back with `{off: 1}`; only while the auction runs, paused or not. State `S.last = {at, end, t}` (t: a team was on
  the clock to nominate), in the view `last: {at, end}`; log `{k: 'last', cm: 1, end, n: players up}` or `{k: 'last', cm: 1, off: 1}`. The same one twice is refused ("Nothing changed").
- While it's on: no `nominate`, no queue, no turn (`S.turn` is null; `cm.turn` is refused), no hand-out of nominations on an empty board. `cm.nominate` still works. Clocks, maxes,
  tokens and the money kept for open spots are as always.
- With `end: 1` the auction ends at the tick that finds nobody up: log `{k: 'end', x: 'the last players are sold'}` (the commissioner's own `cm.end` logs `cm: 1`); not while paused.
  A player taken down counts as gone. `cm.reopenAuction` keeps it on with `end: 0`. Taken back in turns mode, the team that was on the clock is on it again.
- At a set time: move `cm.lastat {to: ms, end}`, changed by sending it again, taken back with `{off: 1}`; before the start too. State `S.lastAt = {at, end, told}`, in the view
  `lastAt: {at, end}`, absent when none is set. `A.tick` does it (sales up to that moment first, then the call, then turns and queues) and logs `{k: 'last', auto: 1}` with the set time as
  its `at`; `cm.resume` does it when the time went by in the pause. Log `{k: 'lastat', to, end, was | off | soon | past}`. No timer anywhere: `A.nextDue` says when it's next needed.
  The setup can bring it: `setup.lastAt = {at, end}`, the same limits (`A.lastAtErr`), counted from the opening.
- `check_auction_random.js` sets such times from dice of their own; `--plain` leaves them out, so the auctions `check_auction_referee.js` keeps by number stay what they were.

## Auction: the menu follows the auction (2026-12-24)
- Until a device is in an auction (`in`: signed in, watching or practising) the menu has Practice & sign in and My plan only: every other page is a door then, Auction rules
  too. After that Contract calls, Commissioner and Practice & sign in come and go (the rules: `DP.MENU_WHEN` in app.js). A section's own line in the menu opens the first page it
  shows now (`hubFront`). What they go by is `aur_menu` on the device, written by
  `menuNow()` (pages-auctionroom.js) each time the auction's state changes: pages outside the room don't load the room's code, so app.js can't ask the room itself.
  A page that is out of the menu still opens by its address, so alerts and links to the contract calls keep working after they're closed.

## Auction: number boxes and the practice's own pause (2026-12-24)
- **Number boxes** (`numB` in pages-auctionroom.js): on every `#/auction-` page and in its windows, the first tap in an `inputmode="decimal"` or
  `type="number"` box selects what is in it, the next one places the cursor. A focus that comes from a redraw (`DP.keepFocus`) never selects: the
  next digit would replace a half-typed number. New boxes get this by having one of the two attributes.
- **Away in a practice auction** (`practiceAway`): `P.seen` is the last moment the page was in sight. Hidden for 4 s, or a gap of 15 s on opening and
  30 s between two ticks (a computer that slept, not a slow phone), pauses it **as of `P.seen`** (`cm.pause` with that time, then `P.paused.away`), so no clock and no bot has moved. The
  engine takes any time for an action and never sorts its log: always use the later of `P.seen` and the last log entry.
- The practice's own numbers bring no warnings (`P.n0`, `cautHtml`), and no page of it names a file or a folder: `auction_practice_browser_check.js`.

## Auction: one team on two devices (2026-12-23)
- `queue` can carry `was`: the queue as that device had it before the change. The engine (`mergeQ`) then keeps what the team's other device did meanwhile: added and
  taken out on either side counts, and the order, an opening bid and the switch are the one's that changed them. Without `was` the list replaces the old one, as before.
- The ★ list isn't part of the auction (alerts.js keeps it), so no version moves with it: `view.wn` does, in the team's own view and tag only, and the page then fetches the list.
- "Since you were last here" on a page left open (`drawSince`): worked out only once the server has answered since the page came back (`AU.woke`), and only after a minute away or more.

# 13. Tests and tools

## How to run the checks

Tests (run before pushing; the browser ones need Playwright via PW_PATH):
- **All of them:** `node tools/test/all.js` runs what the changes since the last push call for, several at once, one line each.
  `all.js numbers` (the rules and data, about a minute), `all.js pages` (every page in a browser), `all.js auction`, `all.js all`, or single
  names. The ones that need Docker, the full-size auction and the hidden fantasy app's run only by name.
  `--browser=webkit` or `firefox` runs them in Safari's or Firefox's engine (tools/test/other_browser.js); GitHub does that and the rest on
  every push to staging (.github/workflows/site-checks.yml).
  Two runs at once on one machine never share a port: each check claims its hundred in /tmp/dp-ports for as long as it runs. A port that something else still listens on is passed over too, and the run says so.
- **A failed check never sends an email.** Both check workflows ("Site checks", "Auction room checks") always finish green; what failed is
  a mark on the commit ("checks: 2 of 21 failed"), a warning and a table on the run's page (.github/actions/say). Only the nightly
  refresh, the deadline snapshot and a deploy still fail loudly, because the site is out of date then.
- **Questions to the user** ("Drop him?", "Bid $5M?") are `ui.ask(message, okLabel, options)` in assets/js/ui.js, never the browser's own
  confirm() or prompt(): those stop the page's clocks, and some phones block them. It gives back a Promise: `true`, the typed text, or
  `null` for no. `{careful: true}` puts the keyboard on "Cancel"; `{careful: 'anyway'}`, for a yes that goes against a rule, also takes the orange off it. In a browser test, `require('./ask_kit')` answers them.
- **Safari and Firefox** open the pages from a small web server that tools/test/other_browser.js starts, not from files: they refuse
  the site's own live data on `file://`. `DP_BROWSER=http` does the same in Chromium.
- `node tools/test/check_trade.js`: assertions for contention weights, use value, in-season proration, IR cap, picks.
- `node tools/test/check_scoreboard.js`: the scoreboard is not empty once a week has locked, weekly history adds up
  and stays within 5% of the Fantrax standings, category strength / partner fit, live-day fractions.
- `node tools/test/check_engine.js`: engine diagnostics (prints, no asserts).
- `node tools/test/browser_check.js`: every route at desktop + phone width; page errors, sideways scroll, and
  oversized widgets (a badge once inherited the page-layout `.wrap` class and grew 850px tall).
- `node tools/test/flows_check.js`: multi-step flows with expected results (trade machine, finder, signing sim,
  mock draft, auction tracker, search, team picker, theme, CSV upload + reset, phone menu). Eight parts, three at a time
  (about 3 minutes); `flows_check.js 4` runs part 4 alone.
- `node tools/test/interact_check.js`: fuzz; uses every select / tab / slider / button / sort on every route and
  flags page errors, render failures and junk text (NaN, undefined, [object Object]). About five minutes; all.js runs it in four parts.
- `node tools/test/a11y_check.js`: can everyone use it? Contrast in both themes, names, headings, focus rings, things to tap,
  200% text and the main jobs with the keyboard alone, the practice auction included. `--phone`, `--desk` and `--keys` are its three
  parts (under a minute each); `AXE=path/axe.min.js` adds the axe rules (axe isn't in the repository).
- `node tools/test/speed_check.js`: a budget for every page (tools/test/speed_budget.json) of elements, layouts, work, longest
  freeze and jumps, counted so that a busy machine gives the same answer. After a change that is meant to cost something:
  `--write`. `--all` prints the numbers, `DP_ROOT=path` measures another copy (the live site's checkout, say).
  Kilobytes of the site opened fresh (since 2026-12-25): what a visit fetches. The checkout loads the parts that come with a page of theirs (auction, rooms, draft room, about: 1.6 MB) as plain scripts too; those no longer count.
  Dashboard 5,809 KB, Team Hub 6,454 KB (6,302 and 6,949 the old way). The draft room, badges and card pictures cost 86 KB of it: badge.js 21 (the Dashboard draws badges), app.css 21 (17 the draft room's rules),
  card-picture.js and pages-colors.js 30 (in `rest`, after the first page), the shared files 14.
- `node tools/test/check_monkey.js --hq [--steps 2000] [--seed 4] [--width 390|1360|both]`: monkey test; random
  clicks, typing, options and dialogs in long sequences over every page, with the steps that led to any script error
  and any page wider than the screen. Without `--hq` it runs the staging app's pages. 2026-12-13: 2,000 steps at each
  width, no errors, nothing too wide (~10 min a width).
- `node tools/test/agree_check.js`: do the pages agree? The same fact read off every page that shows it (see "Pages that
  disagreed" at the end), 2-3 minutes. `links_check.js`: every link and button on every page, about 4 minutes.
  `monkey_check.js`: a minute of seeded random use of the HQ pages, each finding with a line that replays it. All three
  share `page_kit.js`; `DP_ROOT=path` tests another copy. `tables_check.js` (30 seconds): every table's CSV, search box and
  owner column say what the page says. `look_check.js` (a minute or two; `all` = every page): a phone (also with
  "Larger" text), a tablet upright (dark and light) and sideways, a laptop, a 1,920 px screen, and the auction's pages with a
  practice auction, its TV board included (while it runs, and once it is over with about 100 sales). It looks for cards that touch, text on a card's edge, text that runs into the next
  column, a name broken mid-word or cut off, a heading beside its colored cells (`th.hc` over `td.hc`), your own row without
  its green and red, a menu name on two lines, a card empty on one side, a chart drawn far from its own size, lines over 175
  letters, a page that scrolls sideways, and letters on the TV board under 1.1% of the screen's width.
- Pages attach click handlers to their container; app.js gives each render a fresh `<main>` so they never stack
  (stacked handlers made one Mock Draft click take two picks and crash at the end of the draft).

## November tests (2026-11-19 and 20)

  - Tests: tools/test/check_season.js (also in the nightly sanity step); new flows and routes in the browser suites.
  - Tests: check_season.js grew to cover pickups, form, race, all-play, records and the last-visit digest.
  - Tests: check_season.js covers the value history (alignment, tonight = the app's own DV and owner, change math, team
    split), line nets, the tape (symmetry, edges, meetings) and the tour links; tools/test/check_depthlog.py covers the
    diff rules, same-day merges and the published log (also in the nightly sanity step).

## Days ahead and bad data (2026-12-23)

- **The fantasy playoffs.** Fantrax's schedule stops at the regular season, so the site works out the rest: `E.poSeeds()` (the
  final standings, division winners in seeds 1-2; null until every regular week is in), `E.poPairs(wi)`, `E.poScore`,
  `E.poWinner` (level goes to the higher seed: our assumption, Fantrax has the official result), `E.champion()`. `E.weekGames(n)`
  gives any week's matchups, playoffs included: use it, not `DP.meta.h2h`. `DP.poStatus(team)` says how a season stands in
  words; `E.poOut(team)` is true for a team with nothing left to play (no lineup advice, no lock reminders). The season
  simulation starts from these results; before the playoffs its numbers are unchanged (`presim.js --check`).
- **After the trade deadline** a deal can't help this season: `E.nextOnly()` is true until next season's data, and
  `E.tradeL(lens)` drops this season's value from a lens.
- **A file that didn't load**: `DP.dataNote()` in app.js puts a note on every page when one of the first files is missing or cut
  off, a part of data/league.js is gone (a roster, the standings, the finished weeks), or the last refresh is over 30 hours old.
  Files a page asks for itself are listed in `LAZY` there: add a new one, and its failure is named on the page by itself.
- **Checks**: `node tools/test/days_check.js` (the browser's clock and the data moved to the days ahead: locks, a day without
  games, deadline night, the playoffs, the summer, the next season, three time zones) and `node tools/test/baddata_check.js`
  (each file missing, cut off, empty, old, or with a part gone). Both take the parts to run as arguments and need Playwright.

## Pages that disagreed, dead links, random use (2026-12-23)

Three checks read the pages as a member sees them, not the data behind them.
- **`agree_check.js`** reads about 94,000 values off the rendered pages (all 14 teams, 60 players on their own pages and in
  Compare, every player in the tables) and compares 16,700 facts shown on two or more pages. Two numbers agree when both can
  be one value rounded; two different numbers with the same decimals don't. `MUST` holds on how many pages each main fact is
  read: when a page is rebuilt and its reader goes blind the check fails; `--where` shows which pages it reads.
- **`links_check.js`** presses each kind of button once a page and opens every different place the links go.
- **`monkey_check.js`** starts every page from fresh browser data and its own seed, so one line replays a finding.

What they found, fixed at the cause:
- **One matchup, several win chances.** The Matchup page drew 6,000 weeks, the Preview 3,000, Scouting 4,000, Pickups 2,500
  and Elo 1,000, each with its own seed: 38% and 40% for one pair of lineups, 29% and 32% side by side for another. Every
  page goes through `DP.weekSim()` now (`DP.WEEK_SIMS` weeks, the Preview's seed, in the schedule's order), and so does the
  Model Scorecard's nightly record.
- **Two teams in 7th.** Home and the Team Hub gave exact ties the same place; `DP.standPlace()` keeps Fantrax's order.
- **Values rounded twice** (4.345 kept as 4.35, shown as 4.4): `DP.valueNow()`.
- **Cap space** rounded up to $8.8M where the team has $8.75M; a lineup fix worth "+0.1 (7.7 → 7.7)"; Cor as "11.0".
- **CSV files with numbers nobody has**: a column sorts by a number or word of its own, and for a missing value that is a
  stand-in (-99 ice time change, 199.5 wins to clinch, "zz" for a free agent). `ui.table`'s CSV now has what the page shows
  there: its words, or nothing for a dash. Teams are sorted, searched and exported by name; "Kalamazoo" in the search box
  used to find nobody, because the rows carry the Fantrax account.
- **CSV and page say the same** (Dec 23): a tester's file had 4 where the page said "31 RFA". Many columns sort by something that
  only stands in for what they show (a record by its win %, a seed by its negative). One answer for each column now (`csvCol()` in
  ui.js): the exact number, when that is the first number its cells show (rounded, as a share, in millions, as minutes), otherwise
  the words on the page. A column nothing sorts by has its words too. `tables_check.js` compares every CSV with its page.
- **Copy link** next to Save view (tables.js): shown as soon as a table isn't as the page opens it. The address bar has never known
  the filters, so a copied address opened 911 players instead of the eight on screen.
- **Links**: a "%" that isn't a code left the site on "Loading"; a team not in the league broke the Signing Simulator; a
  news note led to "Player not found"; a week the season doesn't have (w=0) broke four pages.
- **Sideways scroll**: the header between 521 and 720 px, the phone's search list once the keyboard was put away, and the
  Matchup page's lineups between 861 and 1280 px. Measure it on a phone as `scrollWidth` against the width that was set:
  with Playwright's `isMobile`, `innerWidth` grows with the page and hides it.

## 2026-12-23: the facts checked from outside, and career games a night late

- `tools/test/check_facts.py` (in the "numbers" group, a few seconds, no network) works the league's facts out from `raw/`
  and `config/` with its own code and compares them with the site's (`facts_site.js` runs the data files, the engine and the
  page functions in Node): schedule, standings, weeks, streaks and head-to-head, rosters and contracts, cap by season, career
  games and graduation, picks, trades and drops, every game log line, totals and leaders. ✗ = the site shows something else
  (exit 1). ! = two raw sources disagree or a file is missing: read it, it isn't a failure. `check_facts.py --pages` (the "pages"
  group) reads Standings, Weekly Report, Contracts & Cap, Draft Picks, Trade History, Players, Rivalries, the Live Scoreboard and the
  team pages as drawn; a page whose columns are renamed fails with "rows this check could read".
- It shares no code with the build on purpose. When a league rule changes, change it there too, from the rule, not by copying.
- Matchups Fantrax scores differently from the NHL's numbers (4 of 84 so far, one category each): most likely the NHL's
  corrections of shots and takeaways, which go on for up to two days, after Fantrax has scored the week. The site shows Fantrax's.
- Career NHL games (`p.cgp`) were the player page's career total, which the NHL updates hours after the season lines: on
  Dec 20, 37 players were a game short and Michael Misa graduated on the site a night late. Now `career_games()`: the season
  lines before this season plus the games in his season line here.

## What the checks would not notice (2026-12-23)
- `node tools/test/mutate.js engine|auction` plants one small bug at a time in a copy of `engine.js` or `auction-core.js` (a `<` for a `<=`, a dropped
  term, the next season's index, a missing roster test), runs the quick node checks and lists the bugs every one of them let through. By hand, not in
  `all.js`: 1 to 30 seconds a bug. After a bigger change in either file: `--fn='^E\.theFunction$' --n=0` tries every bug it can think of there.
- `mutate.js server|alerts` does the same to the auction server (`server.js`, `alerts.js`): each try starts real servers, so 10 seconds to 4 minutes a bug.
  Pick them: `--list` writes every bug it can think of, `--only=FILE` plants the lines you kept. A server stopped dead leaves no coverage, so every check
  in `--checks` is tried. Which check a hole belongs in: who may do what `check_auction_security.js`, disks, restarts and restores `check_auction_crash.js`,
  what teams are told `check_auction_alerts.js`, the rest `check_auction_server.js`.
- `python tools/test/mutate_py.py scoreboard|fantrax|build` does it to the live scoreboard, the Fantrax sync and the data build (same options), with no
  network at all: 1 to 5 seconds a bug, so a whole function or file is quick (`--n=0`). Holes go into the "by hand" parts of `check_live.py` (a made-up week,
  its feeds also down or answering nonsense), `check_fantrax.py` (snapshot, sync, contracts, caps, picks, trades) and `check_avail.py`.
- A survivor is a hole only if somebody could see the difference. For a hole, work the answer out a second way (by hand, or by trying every
  possibility) on made-up data, not from the engine's own functions: checks of the kind "the sum equals the engine's parts" let most of them through.
- That is what the "by hand" blocks at the end of `check_trade.js` and `check_auction_core.js` are. They swap settings, rosters or the schedule for made-up
  ones and put them back in a `finally`. They have to pass on any date: run them with a made-up one after changing them (after the deadline, in the
  playoffs, in summer).
- Fantrax's order of teams level in category win %: in 53 different standings we saved, the team with more category wins was first every time; with the same
  wins too, the order changed from night to night.

# 14. Audits and usability passes over the whole site

What people and checks found on one day, and how it was fixed: read these for the reason behind a line of code, not for how a page looks today. Pages that
are gone or renamed since: `DP.MOVED` in assets/js/app.js.

## In-season sweep (2026-11-10)

In-season sweep (2026-11-10), bugs that only showed once weeks had been played:
- E.injuredOut(p, wi) compared the absolute week index to "weeks out" (wi < 2 for week-to-week), i.e. it counted from
  opening night. From week 3 on only season-long injuries were ever treated as out, so the lineup check, lock
  reminders and lineup watch suggested IR players as starts and never flagged an injured starter. Now counted from
  E.lockWeek(): a player on tonight's list misses the week in progress and the next `weeks` lineup weeks.
- E.graduation(p) added expected games from week 1 against the games still needed, so mid-season it showed
  graduation weeks that had already passed ("73/84 GP, ~wk 4" in week 7). Now it walks the NHL games on or after the
  data build day (E.dataDay()); the probability uses the games left.
- E.gradYear(p) asked whether the full-season GP projection covers the games still needed, but career GP already
  holds the games played, so it double counted them. Thirteen prospects (McKenna, Stenberg, Hagens ...) were priced as
  graduating this season when they project to fall a few games short, which starts their ELC a year early. It now
  uses E.remGP(p) (availability x team games from the data build on). Prospect model version 4; history re-scored.
- Weekly Preview for the week in progress now links to the Live Scoreboard and to the week being set (where the
  lineup watch lives). check_trade.js covers all three.

## Second usability pass on the HQ (2026-12-13)

A fresh-eyes walk through the HQ as an owner turned up twelve problems. What changed, and the reasoning:
- **Contract sheet signed years.** Six rows (Crouse, Hart, McMann, Fehervary, Heineman, Podkolzin) carry a number like
  71.06 in Contract Signed: a spreadsheet value, not a year. The loader now takes Contract Signed only when it is a whole
  year from 2000 to 2100. Otherwise, for a BID contract with no 2025-26 salary and a 2026-27 salary, it uses 2026 (the
  2026 auction); any other case is left blank. Each case is logged in the build report. These six were dropping out of
  the count of 2026 BID contracts, so that count is no longer hard-coded on the Cap page (`E.auction.n`).
- **Final projection on player pages.** The column was "Season proj", a full season at rest-of-season rates, so a
  player's projected PIM could be below what he already has. It is now "Final proj": what he has so far plus his
  projected games left at the rest-of-season rates (`p26[i]/p26[0]` per game). Games keep the projected total; GAA and
  SV% keep the rest-of-season rate (a weighted final rate would need minutes, which the projection doesn't carry).
- **Expected categories with the goalie minimum.** Matchup previews showed the other side as 15 minus this side. Under
  the goalie minimum, when both teams miss it both lose GAA and SV%, so the two sides can add up to less than 15. Each
  side is now `E.matchupProbs()` from its own seat (Weekly previews, Simulations header and the All-matchups table, which
  also uses the same injury and set-lineup settings as the matchup above it).
- **Pickup Planner pool.** The candidate list was the top 80 by weekly value, which left out goalies and most
  defensemen. It is now the top N plus the best max(10, N/4) defensemen and goalies, said in the table's hint.
- **Opponent Scouting start/sit.** It compared the tuned lineup against the best lineup for the whole league, so it could
  tell an owner to start a player already in their set lineup. It now compares against the lineup as set in Fantrax (the
  best-vs-league lineup only when none is set), with a note that the Team Hub's check aims at the whole league. (Since
  2026-12-23 both are the same lineup, `E.toSet`.)
- Also: graduated MNR players are counted with the projected ones in the ELC notes (Team Hub, Prospects); Needs never
  shows a negative; the War Room's Fit for one's own players is what the lineup would lose without him, and one's own
  players are not offered to nominate; day-by-day odds no longer ask for week files that don't exist (404s); the
  Planner shows "N over" instead of a negative count of open spots; Home's Today link opens this week's calendar (the calendar on its own opens on the week being planned).
- Phones: a table with more columns off to the right fades at that edge (`edgeFade()` in app.js, class `more-r`;
  only the right edge, because the name column stays put on the left), and the matchup page's take-out ✕ is
  34 x 32 px on touch screens (was 23 x 21); the player links in those lineups are 33 px tall there (were 19; the
  row stays the same height).

## Data audit fixes (2026-12-13)
An audit checked numbers on the HQ against the NHL's own reports. Seven fixes came out of it:
- **Goals a game (NHL Teams, player pages).** The standings' goalFor/goalAgainst count a shootout win or loss as a goal; the
  NHL's team summary (goalsFor/goalsAgainst) doesn't. `tools/research/nhl_teams.py` now keeps the summary's figures as `gfs`/`gas`,
  and goals a game are worked out from them. The GF/GA columns still show the standings' figures and say so.
- **Goalie save % in the game logs.** A goalie row now carries saves (the NHL's `saves`, column 11, `SV` in the header), and the
  log, totals, splits, last five, quality starts and really bad starts use saves/shots, as the NHL does. 1 − GA/SA isn't the same:
  a goal isn't always a shot on goal, so saves + goals against can be more than shots. Older days were patched with one goalie
  report each (`patch_saves()` in `tools/research/game_log.py`); rows without saves fall back to shots minus goals.
- **Ice time in the game logs** is kept to the second (minutes to two decimals), not rounded to the minute.
- **Labels.** Regulation wins are "the first tiebreaker between clubs level on points and games played"; SAT% is described as the
  share of shot attempts in the club's games as the NHL's team reports give it. Confirmed 2026-12-13 that it is 5-on-5:
  for all 32 clubs the realtime report's `satPct` equals `satFor / (satFor + satAgainst)` from the 5-on-5 shooting report
  (`team/summaryshooting`, whose `satFor` is below the all-situations attempts: Dallas 1,261 vs 1,649), so the label says 5-on-5; the percentile hint on player pages says it ranks the projected rate, not what he has done so far.
- **Ice Time page:** the last-14-days columns show "–" for a player with fewer than 2 games in that span.
- **Line & PP Changes** counts changes, players and night-to-night moves separately.
- **Ties.** Records' individual weekly highs say "+N more tied" when others share third place (earlier week first among ties),
  and Trade History's "Most active" includes every team tied at the cutoff.

**Weekly save % from saves (the same day).** The scoreboard (`tools/scoreboard.py`) keeps the NHL's saves for every goalie line
and adds `SVx` to each team's totals: saves minus (shots − goals against). Save % is 1 − (GA − SVx)/SA, which is saves/shots;
totals without it (older files) count it as 0. Finished weeks saved before were re-read once (`"svx"` in week_NN.json) and
the day files got it from one goalie report a day (`"svx"` in days_NN.json); nothing else in them changed. Only 6 of the
season's first 1,112 goalie games had saves + goals against different from shots, and two team-weeks moved (week 4 SPG,
week 8 nebsnave, each by one save). That is what Fantrax does: the staging app's own scoring, which reads the game logs,
matched Fantrax's official matchup records in 69 of 70 matchups with saves and 68 of 70 with 1 − GA/SA (week 7 mertin–ROO
is the one left, 7-6-2 vs Fantrax's 8-5-2). The live odds' simulation uses the same formula, so a finished week's odds end
at its result. Still on 1 − GA/SA: the records page's single-goalie week save % (the week lines carry no saves) and the
build's model internals (league save %, projections), where the difference is far below the model's error.
Each goalie's own week line (`pl`) carries his SVx as a 7th field when it isn't 0 (2026-12-13), and every page that
shows a goalie's week save % or saves (Record Book, Weekly, Wire, Lineup Regrets, Category Carriers, player pages) goes
through `U.gSv(l)` / `U.gSaves(l)` in util.js, so a single goalie's save % is saves / shots like the team's. Lines saved
before then have no 7th field and read as 1 - GA/SA (none of them is in a Record Book top list).
The projections keep 1 - GA/SA: over this season's 1,112 goalie games (game logs, 2026-12-13) saves differ from shots
minus goals in 6 games, 6 saves on 28,598 shots, so league save % is .89118 by saves vs .89097 by 1 - GA/SA (0.0002).

## Older phones (2026-12-23, staging)
The site is meant to be read and used, the auction room included, from iOS 15.0 and Chrome 95 on (an iPhone 6s, 7 or first SE stays on iOS 15,
an 8 or X on 16). The scripts are no problem: they are written in the JavaScript of 2009, and whatever newer they ask of the browser they
ask for first. The style sheet was. Which browser knows what comes from MDN's browser-compat-data (8.1.14, read December 23, 2026).
- `assets/app.css` is written for today's browsers. `tools/bundle_site.py` runs it through `tools/old_css.py`, which adds what older ones need
  behind each rule. Today's browsers skip it or see the same rule twice; the file grows by 2 KB zipped. Nothing to think of when writing a rule:
  - `color-mix()` (iOS 16.2, Chrome 111): with a variable in it an older browser doesn't skip the line, it empties the property, so an
    earlier plain line is no help. The step adds the rule again in `@supports not (...)` with `rgba(var(--accent-n), .17)`; `--accent-n` is the
    theme color in numbers, which the step makes from every `#rrggbb` variable.
  - `:has()` (iOS 15.4, Chrome 105) or `:focus-visible` in a list of selectors takes the whole rule down: such lists are split.
  - `@container` (iOS 16, Chrome 105) is said again with the screen's width.
- By hand: a color mixed in a script is `U.tint(name, pct, over)`, a team's hero `U.heroTc(code)`. What only works with `:has()` and matters (a
  toggle's state, the room's bar at the bottom) has its plain form in the block "Phones without :has()" in `app.css`.
- Notifications on an iPhone need iOS 16.4: the room's Alerts window says so instead of sending people to the home screen.
- Before iOS 14.5 or Chrome 87 `index.html` shows one sentence (update, or use another device) and reads nothing more; "Open it anyway" tries.
- Test: `tools/test/oldphone_check.js` (pictures: `--shots=<folder>`). `pages --all` goes through every page and lists two
  differences that are fine: the week's score in the Season Grid is a lighter orange, the words next to the auction's checkboxes a lighter gray. `tools/test/old_phone.js` makes Chromium such a phone: names it shouldn't know are
  misspelled in the style sheet, newer objects are deleted. It is no real iPhone: WebKit's own faults don't show there.

## Fourth usability pass on the HQ (2026-12-18)
A test run through the holiday week on a phone, with the Fantrax copy three days old. What changed, and where:
- **Ages.** `p.age` is the age on Sep 16, 2026 (`age_on()` in the build): the models' season-start age, and it stays that
  way. What the pages print is `U.ageNow(p)`, today's age from the birth date (falls back to `p.age`). The player page's
  by-season row is labelled "Age on Sep 16".
- **Projected record.** Standings' "Proj final" is `E.expStandings` (the real record plus the expected categories in the
  weeks left), as on the dashboard and Team Hub. It used to be the season sim's average, which differed by a category from
  Monte Carlo noise. The sim still gives the seed, playoff and title odds.
- **Trade deadline days** on the dashboard count Eastern calendar days to the deadline's day (was hours / 24, rounded up).
- **Team labels.** `U.teamLabel()` (every "Owner"/"Team"/"GM" column) shows the team's badge with the full name for screen
  readers, not the Fantrax code; free text uses `U.teamName()`. Chips that print the code next to the name (`opts.code`)
  are left as they are.
- **Locked lineups.** Once a week locks, the Calendar and the dashboard's "Today" line count the starters in Fantrax's
  Active slots (`E.setLineupIds`), not the projected optimal lineup. `DP.idleDays(wi)` lists days with no NHL games.
- **Weeks Fantrax can't give lineups for** (no API key): `history()` in tools/scoreboard.py re-counts a week from the
  starters stored in raw/2026-27/weekly/week_NN.json once it is 3 days past its end (`rec["lineups"] = "stored"`).
  Weeks 10 and 11 re-counted this way match the Fantrax-slot counts exactly.

## Fifth usability pass on the HQ (2026-12-18)
A test run that moved the clock to deadline day, finals week and the offseason (`page.clock.setFixedTime`), plus a sweep
for Fantrax codes printed as text. What changed, and where:
- **When trades are closed.** `E.tradesClosed()` is true from the trade deadline until the end of the last week in
  `E.weeks` (`E.seasonEnd()`, 11:59 PM ET on its end date). After that the trade pages show the offseason note (trades
  are open; the hometown discount needs the player held since the deadline) and the dashboard header reads "season over".
  The Commissioner Checks' "late trades" only count trades up to the season's end.
- **Deadline day.** `DP.deadlineNote()` adds a note in the last two days ("in 8 hours 59 minutes", with a link to the
  Deadline hub); the dashboard passes `noSoon` since it has its own countdown. The Deadline hub's countdown shows hours
  and minutes on the last day (it showed "0 days 0 hours").
- **Pending free agents** (`DP.pendingUFA`) leave out RFAs and ELCs whose first contract decision is next summer: the model
  lists them as UFA only because its pick is to let them walk. Players 27+ (the age rule) still count.
- **Commissioner's action list** (`DP.actionTable`) uses each player's current team (`p.gm`), not the contract sheet's, and
  leaves off players on no roster with a note naming them.
- **Graduation week.** `E.graduation` projects the crossing when expected games reach the games still needed minus half a
  game (rounding a fractional projection), but only when the season has that many games left, so the contract model's
  "graduates this season" agrees with it (check_trade).
- **Records** print through `U.wlt()`, which rounds wins and losses and takes ties as the rest, so the three always add up
  to the categories played.
- **Team names.** Traded picks (`E.pickLabel`), Fantrax transaction labels (`U.fxLabel`, which swaps a trailing "(CODE)"
  for the team's name), the wire, trade history, the week preview, the feed and the draft pages name teams in full or by
  badge. Team filters list names, not codes. The GM handle shown faintly beside a full team name stays.
- **Phone header.** Below 520 px the Fantrax button drops the word "Fantrax", and below 430 px the team button shows only
  the badge, so the search box went from 18 px to 144 px wide on a 390 px phone.

## Second data audit (2026-12-18)
An independent check of the numbers the 2026-12-13 audit didn't cover, against their sources: prospects' league lines
(26 prospects across the OHL, WHL, QMJHL, AHL, ECHL, NCAA, KHL, MHL, SHL, Liiga and NL: all match the NHL player pages
the build reads; four Liiga lines also match Liiga's own feed), NHLe and the Radar (reproduced by hand), NHL EDGE
(16 players) and MoneyPuck (17), the World Juniors rosters and schedule, Fantrax ADP (all 281 match the saved file),
and two categories of the aging curves (recomputed from raw/nhl-history exactly). One real error, fixed here:
- **Sweden's renamed junior leagues.** From 2025-26 the NHL's player pages call J20 Nationell "U20 Nationell" (and J18
  Region "U18 Region"). Neither name had a factor, so those lines were left out of NHLe, the prospect model and the
  Radar: 34 lines in 2025-26 and 15 so far in 2026-27, for 10 rostered prospects and 18 unsigned 2026 picks. The engine
  now maps the new names to the old (`E.NHLE_RENAMED`, also in the build's `NHLE_ALIASES`), same factors (.05, .02).
  Prospect model 13; the Radar history and Market Movers were re-scored on every night (`--backfill`), so the change is a
  new level, not a fall. Biggest moves: Alexander Command 1.65 → 0.76 (#87 → #146), the 2026 pick n8486057 1.21 → 0.63.
  Still without a factor, on purpose: international tournaments, J18 Nationell / U18 leagues other than the two above,
  and US youth leagues (no factor in the public NHLe studies the table comes from).
- **EDGE goal support:** the league average is kept to two decimals (it was rounded to one, so "3.00" showed for 3.03).
Two labelling points on the staging preview's shot pages went to the preview branch (MoneyPuck's "high-danger" counts
unblocked attempts, EDGE's counts shots on goal; both lines now say which, and when the figures were fetched).

## Fifth data audit fixes (2026-12-18)

A fifth independent audit checked the streaks, the NHL standings and team stats, the injury and depth data, the
draft tracker, and the weekly results and records against their sources. The standings, team stats, streak numbers,
draft picks and boards, weekly results, Records and Rivals all matched. These were fixed:

- **Goalie "last played" on player pages** read the last field of the goalie's streak row, which is his saves in his
  last five starts, not the day he last played (index 8, as for skaters). Nine goalies showed a wrong date and 35
  idle goalies showed none (`player.js`). Hot & Cold's quality-start table now says it keeps goalies who haven't
  played in 7+ days and marks them with their last game. The skater lists still leave them out.
- **Vancouver's two Elias Petterssons.** The forward and the defenseman share a Fantrax name. The build matched Daily
  Faceoff names by club and name, so the forward's line, PP1 and day-to-day listing all went to the defenseman, and
  the injury history mixed the two. The forward's availability came out 0.758 when it should be about 0.94. Every
  Daily Faceoff name now goes through one resolver, `dfo_matcher()` in `build_data.py`, which tells same-named
  players apart by DFO's position group (F/D/G). The group comes from the listing or from depth.json's new `pos` map,
  and a name it still can't place matches nobody instead of the wrong player. The scraper fills `pos` from the lines
  and the goalies. For other players on the page it uses goalie stat lines, then last night's chart, so a player who
  drops onto injured reserve keeps his position. The positions of the 58 players injured on Dec 18 were seeded from
  the last 90 committed charts; 22 long-term absences still have none. The injury history (raw/2026-27/avail/
  injury_days.json) now stores the group as a fourth field and is keyed by player, not by name.
  `tools/research/ros_games.py` reads both the old and new forms. research.js now carries each injury's player id,
  and the ids of depth-chart names that more than one player has, so the Injuries & Depth page no longer matches by
  name alone.
- **Names.** A few names are spelled differently by the NHL, DFO and Fantrax. Those now normalize alike: Bo / Benoit-Olivier
  Groulx, Jack / John St. Ivany, Atley / Atlee Calvert, Bokondji / Boko Imama, Nico / Nicolas Daws, and "Elias Nils"
  Pettersson. Letters that NFKD drops are folded first (ø to o, æ to ae, ł to l, and so on), so Oscar Fisker Mølgaard
  matches. Groulx and St. Ivany get NHL ids and their game logs. Imama and Mølgaard get their line credit.
- **Expected-return labels.** Season-ending listings ("will miss the remainder of the 2026-27 season", "Season Ending
  Injury Reserve", "sidelined for the rest of the season") read as no estimate or "Months"; they are "Season" now
  ("avoided a season-ending injury" is not). A bare "month" ("before the end of the month") no longer means
  "Months". It now takes a number of months, "several months", "at least a month" or month-to-month. The injury text
  ignores a bare position marker ("Pettersson (F) left ...") and accents ("Šmits (upper-body)").
- **Draft Center "Last 30 days"** counted back from the board's last update, which reached before the November board
  and made it the same as "Since September". It counts from today now.
- **Season SV% in the league history** (Category Insights' "So far") divided goals by shots. The weekly numbers use
  the NHL's saves, as Fantrax does. It uses saves now, which moves M.M from .8911 to .8919.

The injury return curves (`tools/research/injury_return.json`) were fitted on the old labels, so a few listings now
fall in different groups (Season instead of Months, no estimate instead of Months). Rerun
`python tools/research/injury_return.py --write` in a full clone once a few weeks of new labels are in.
`tools/test/check_dfo.py` covers the labels, the injury text, the names and the resolver, and `check_avail.py`
covers the same-name injury history.

## Sixth usability pass on the HQ (2026-12-18)

A tester played the last-place team (Bethesda Bullies) a week before the trade deadline. Their questions were "am I
out of it?", "whom do I sell, and to whom?" and "what does 2027 look like?". The first and third were quick. The
second ran into disagreeing numbers. Fixes:

- **Playoff Picture bracket.** Seeds now follow the projected standings (win % in the 1,500-season sim, then average
  seed). When `divisionWinnersTopSeeds` is on, each division's projected leader takes a top-two seed. The bracket had
  been seeded by a different order than the table beside it.
- **Trade Machine odds.** "Before" is the same 1,500-season sim every page shows (E.baseSim, the nightly presim when
  it matches). "After" uses the same random draws with the trade made, so the gap is the trade and not sampling
  noise. It used to run its own 1,000-season "before" with another seed: a team at 12.0% read 14.8% there.
- **Team dynasty value counts bad contracts.** Team value is now the plain sum of a roster's dynasty values,
  negatives included, on every page (it had floored them at 0 on the Dashboard and Team Hub only). BID/RFA1 deals
  that are under water cost dead cap if dropped, so they belong in the total. Four teams moved by 16-31 points.
  Rules section 26 says so.
- **Value Chart.** The filters and sort survive a lens switch (ui.table's new `o.state` / `api.state()`). Age is
  age today, and "Worth to you" names the team. A note explains the 100-point scale: the top asset is 100, and other
  pages show dynasty value itself, which shows when you hover a cell.
- **Sell candidates (Team Hub).** The list ranks by the use-value gap over every season he is signed or projected,
  and each line now splits that gap into this season and later. The strategy text says why young regulars show up:
  a team projected to be out next season too (win-now weight under 0.9 in 2027-28) values both seasons below a
  contender, so "players whose value comes in those two seasons" fetch more than they add. It used to say "veterans
  on short deals" above a list led by 22-year-olds. Rentals point to the Deadline hub.
- **Trade partners.** A team in no category's top third gets a sentence (no category-for-category swap; sell for
  picks and prospects) instead of three partners that "need: –". Elsewhere an empty "need" reads "nothing you're
  strong in".
- **Injuries in the Trade Machine.** The asset cards carry the IR/OUT/DTD badge, and the share image puts it after the
  name (`ui.injWord`).
- **Minor-leaguers' schedules.** The build marks players with an NHL id who are on none of the 32 current NHL
  rosters (`p.nros`, from the snapshot `tools/research/nhl_moves.py` saves in raw/2026-27/rosters/last.json, with
  its date in `meta.nrosDate`; not used when more than three days old). Any NHL roster move seen after the snapshot
  wins (`DP.offNhl`). Their player cards say "Not on SEA's NHL roster: playing for Michigan State Univ. (NCAA)"
  instead of listing the NHL club's games (`DP.clubNow`: this season's last non-NHL line, tournaments left out).
- **Negative WAR from missing games.** Season WAR is a total against a replacement-level regular's games (about 77),
  so a prospect projected for 1.6 NHL games shows about -15 and a part-timer on 31 games about -10. `ui.warCell(x, p)`
  works out his WAR over a replacement's games at his projected rates (`E.warOf` on `E.seasonTotals` with that many
  games). When the missing games cost at least 2 WAR, the cell gets a †, the hover gives both numbers, and the color
  follows the rate (Mrtka: -14.9 for the season, +4.5 over 77 games; Hinds: -10.6 and -3.3). Any table with a † gets
  a footnote, since phones can't hover. 486 of the 736 players below zero are marked; 110 of them are owned.
- **Phones: the deciding columns first.** ui.table columns marked `ph` move next to the name column at widths up to
  600px: the Trade Finder's For you / For them / Mutual fit / open button, the Value Chart's value and Worth to you,
  the Deadline's WAR, 2027 price and hometown discount. On the Draft Race the #1 pick, Top 3 and Pick value columns
  now come right after the team at every width.
- **Team codes.** The Trade Machine's verdict ("Leans …"), needle legend, other-lens line, multi-year cap rows and
  the Finder's over-cap badge, the Radar's team picker and the Planner's 2027-28 cap rows show team names.
- **Deadline.** "Sellers' chips" numbers say WAR (with injury badges). "Buyers with room" only shows when it
  differs between rentals; when every rental fits every buyer, one line under the table says so.
- **World Juniors.** The page counts calendar days to opening day, as the dashboard does; the exact time is in the
  tooltip. Its "Yours" tile counts your prospects on a roster or camp list, as the dashboard does, rather than every
  eligible prospect you own.
- **Phone tap targets.** The Dashboard's quick links under the team card and the "New on the site" Open links are at
  least 32px tall on touch screens.

## Sixth data audit: aging curves, comps, Market Movers (2026-12-18)
An independent check of data/aging.js, data/comps.js, data/pcomps.js, data/gcomps.js and data/values.js against the raw
history files and the NHL API (19 requests). What matched:
- five aging-curve cells recomputed to 4 decimals;
- all 6,184 comp rows;
- the whole 2012 and 2014 draft classes in the prospect comps;
- ten landing pages;
- all 659 "now" values in Market Movers.

What was wrong, and the fixes:
- **Ages a year too old for Jan 1 birthdays.** `age_on()` rounds to 2 decimals, so `int(age_on())` made 24.997 into 25.
  The aging curves and the comps now group by `years_old()`, whole years by the calendar. Four comp headers move (Savoie
  22 → 21, Perfetti 24 → 23, Middleton 30 → 29, Vaakanainen 27 → 26), with 36 comp rows and 38 of 7,509 aging seasons.
- **Age outlooks one curve-age too young for fall birthdays.** The curves group players by age on Dec 31 of the season,
  but `DP.agingNext` used `p.age` (Sep 16). It now looks up the Dec 31 age, which affects 127 rostered players: Makar
  "from 28" goals −2.5% (was 27, −4.5%).
- **Past-prospect comps showed the season before's league.** `prospect_comps.js` took the last of `E.nhleBlend`'s
  seasons, which are listed this season first. It now takes this season's main league: 4,562 of 12,588 looks change,
  e.g. Kerfoot 2017-18 NHL (was NCAA).
- **Players drafted twice could count twice** among a prospect's 20 nearest (Alan Quine for Lombardi). The rows now
  carry the NHL id (pcomps index 7, gcomps index 6), and `DP.compsOnce` keeps each player's nearer entry.
- **Goalie comps' NHL save % included 2026-27.** It now covers careers through 2025-26, like the games (22 of 252
  move by .001-.003; Grubauer .908).
- **Market Movers' team table left out players dropped since.** It counted only players scored tonight, so a dropped
  player now worth under 0.5 fell out of "Then". data/values.js now carries every player a team owned on one of the
  comparison nights, and the table matches the chart for every team and window (Wags8210, 30 days: then 205.5, change
  −17.4, moves +5.9; was 209.8, −21.7, +1.6).
- **Window labels.** "30 days" starts at the kept night at least 30 days back. Past three weeks the history keeps only
  Mondays, so that can be 32 days, and "1 day" was 3 days after the lost Dec 16-17 nights. The player value row, the
  Team Hub tile, the chart tips and the Standings odds column now print the real span (`DP.valueWin`). The window
  buttons keep their names, with a * and a tooltip giving the night they start from.
- **Labels.** The comps' "median" says it counts the comps who played 20+ games the next season, when some didn't. The
  aging note says dropouts fall to the next season's bottom quarter, capped at their own rate.

## Seventh usability pass on the HQ (2026-12-18)

A tester played Wags8210, a bubble team (36% playoffs, 5.3% title), a week before the deadline. The questions were
"buy, hold or sell?", "can I afford Matthews?" and "how much does this week's matchup matter?". Fixes:

- **Cap room once injured players return.** `E.irBack(p)` gives the week an IR-slot player is projected back: the
  first week his expected games reach half of a healthy week (`E.games`, the injury return curves), or the next lock
  if he isn't on the injury report. `E.capWithIR(team)` takes each returning salary off this season's cap space in
  that order and returns the lowest point. The Deadline page and the Trade Machine's impact table show "$X with IR
  back" under cap space. When a deal is legal today but not once they return, "In short" says so, with the
  player and the week ("Legal today, but not once injured players return"). The tester's Matthews deal: $12.9M of
  room after the deal, -$10.4M once its three IR players are back (MacKinnon alone, back by week 17: -$3.34M).
- **This week's live score in the playoff odds.** The season sim still plays the current week from its pre-week
  projection (so the nightly presim and phone load stay as they are), but it now records each team's playoff chance
  if it loses the week (`stakes[].pL`, beside pW/poW/poL). `DP.liveMix` re-weights the sim's playoff odds with the
  live scoreboard's win/tie/loss chances for the team's own matchup (`DP.poLive`). Hub, Home, Playoff Picture and
  Standings show "X% with week N's live score" beside the sim's number, and `DP.midWeekNote()` says the sim replays
  the week in progress from its pre-week projection. Wags: 36.2% from the sim, 32.9% with the live score. An old
  data/sim.js without pL shows only the sim's number.
- **The playoff round being played.** From the first lock of a playoff round until its result is on file, `DP.getSim` runs the
  season simulation with `opts.round` = each matchup's live chance to go through (level goes to the higher seed), so title
  odds, the bracket, the standings and the draft order all start from the score so far (`DP.liveRound()` says whether there
  is such a round, `DP.roundOpt()` hands the same to a run of one's own). It takes about as long as the four live matchups.
  `U.wk(w)` names a week everywhere ("Week 14", "Playoffs round 2", "Playoff final").
- **One answer to buy or sell.** The Deadline's sellers list no longer offers a contender's or a bubble team's
  players as sales without saying so: chips read "buying" or "pick a lane". "Weakest categories" everywhere are the
  rest-of-season projections (rank of 14), and the Hub lists strengths only above the league average and weaknesses
  only below it. Category Insights' all-play column is called "All-play" and the thresholds page's "Avg beats", each
  with a tooltip, instead of two "Beats" columns.
- **Why a prospect tops the sell list.** Buy and sell candidates say which season drives the gap and the win-now
  weights behind it ("mostly 2027-28: weighted ×2.12 for A, ×0.90 for B"). Win-now weights show two decimals
  everywhere (`E.winNowWeights`, lifted out of `E.contention` with identical numbers).
- **Trade Finder.** When no package in the range helps both teams, it says so instead of listing deals that cost you.
  The odds button also says when the deal moves either team's win-now window.
- **Phone.** The deciding numbers (playoff odds, records, cap space by season, each team's total in a trade) are in
  the first columns or in a phone-only summary line (`.ph-only`).
- **Smaller fixes.** Team names instead of codes in the Trade Machine verdict. Live odds for a pairing are worked out
  once and flipped for the other side, so Home and Live agree (11% vs 12% before). Title Path shows the site's own
  baseline and measures each player against its own run (it showed 5.5%/34% vs 5.3%/36% elsewhere). No red LIVE badge
  when the newest numbers are 40+ minutes old (`feed.fresh()`; "⏸ Not live · 2 h ago" instead). Negative WAR on the
  trade card gets the † note. The Hub says what "dynasty power" ranks (now + dynasty + prospects) and what the dynasty
  value rank counts.
- **Five win chances for one week.** Opponent Scouting and Pickups pit your lineup against the one the opponent has
  set in Fantrax; the Weekly Preview, Matchup sim and Scenario Builder start both best lineups. That basis is now in
  the headline, not the fine print, and Scouting and Pickups also show the Weekly Preview's number itself
  (`DP.bestOdds`, the same 3,000 seeded weeks: `DP.bestWeekSim`). The tester's week 13: 76% on all three.
- **Checks.** tools/test/check_season.js now checks the IR-back cap room (return order, the low point), that the sim's
  own chances fed to `DP.liveMix` give back its playoff odds, that an old data/sim.js without pL shows only the sim's
  number, that this season's win-now weights are `E.winNowWeights` of the title shares, and that `DP.bestOdds` is the
  Weekly Preview's seeded run from either side and the number Scouting shows. data/sim.js was regenerated with
  `node tools/presim.js` on the same build so the presim comparison holds (the nightly redoes it).

## Seventh data audit: league pages (2026-12-18)
An independent check of the league pages (Power Rankings, Elo & Luck, Category Insights, Rivalries, Tale of the Tape,
Standings, Season Grid, Trade History, Transactions, Picks) against the Fantrax files on disk and the weekly results:
about 1,400 numbers. The all-play %, Elo ratings, schedule luck, all 210 category records, the 182 rivalry cells, the
154 grid cells, the standings and every trade row matched. What was wrong, and the fixes:
- **"Playoff odds X → Y over the week" counted the week before too.** The window started at the last nightly run on or
  before the Sunday before the week. That run is before Sunday's games, so the previous week wasn't booked yet: Wags'
  week-10 drop (74 → 37) showed again as week 11's "70 → 37". `DP.oddsBetween(from, to, fromAfter)` can now start at
  the first night on or after the week's Monday (that run comes after the week before is booked and before Monday's
  games). Power Rankings and The Weekly use it. Week 11 now reads nebsnave 90 → 99 (was 66 → 99), and Wags shows no move.
- **Separate trades on the same night were one trade.** Fantrax's trade export has no trade number, and the build joined
  every team that moved an asset on a date. `split_trades()` in tools/build_data.py now groups by date, period and
  objection count (Fantrax counts objections per trade), then by connected teams. A hub (one team swapping with two or
  more others that send each other nothing, each swap going both ways) is split into its swaps. A real three-team deal
  sends something between the other teams too, or has a one-way leg, and stays whole: the Nov 12, 2026 deal is one
  trade. The nightly-log trades use the same rule. The exports go from 17 trades to 24 (Jul 24, 2026 and Dec 18, 2025
  differ in objections; Nov 21 and Dec 31, 2025 and Feb 2, 2026 are hubs). The history goes from 21 to 28, and KK is in
  13. The Trade History page says how same-night trades are told apart. This shows after the nightly rebuilds
  data/league.js.
- **Tale of the Tape: the rank beside "per week so far" was the blended rank.** Each number now has its own rank, from
  the so-far numbers alone (Wags G 10.2 14th, not 13th). The bars and the highlight stay on the blended strength, and the
  hint says so. The meeting card shows the week being played with the live odds and the score so far, as on the Live
  page, instead of the pre-week projection.
- **Category Insights.** "Rebuilt record" printed the official record, so it now says "Record". The check note counted
  each flipped result twice: a flip moves one team's W and L by one each. It now says "4 of 2310 team-category results"
  (was 8). Exact ties share a rank: four teams with no shutouts are all 11th, not 11th to 14th in config order. This
  covers the strength ranks (`E.catStrength`) and the so-far ranks shown (`H.rankT`). `H.rank` stays a strict order
  for sorting.
- **Smaller.**
  - Buy Low / Sell High's "Normal" tooltip said 120 shots; it now reads the model's `LUCK.shPrior` (300).
  - Season Grid's column is "Matchups W-L-T" (the standings count categories).
  - The race charts on Rivalries and Standings say their places come from Fantrax's official weekly scores.
  - Transactions' date column is "Date seen".
  - Power Rankings for an older week no longer end each line with a "Next:" projection made from today's rosters.
- **Checks.**
  - check_fantrax.py tests `split_trades` on hubs, a three-team deal with a one-way leg, a cycle and separate swaps.
  - check_scoreboard.js checks that strength ranks follow the strengths with exact ties shared, that the shown so-far
    ranks share exact ties, and that the check note counts whole results.

## Eighth usability pass on the HQ (2026-12-18)
A test run as the first-place team (mcianfrani) getting ready for the playoffs, on desktop and an iPhone 13. Its
questions: why are my title odds only 3rd, who are my likeliest playoff opponents, which of my players play most in the
playoff weeks, and who would most raise my title odds for the cap room I have. What was wrong, and the fixes:
- **Clinch math ignored the division seeds.** Playoff Picture's "clinched" and "clinch on its own" counted a top-8 finish
  as safe only with 7 or fewer teams able to pass it. With division winners in seeds 1-2, a team can be passed by more
  than 7 and still miss, or fewer and still make it. `DP.missAbove(t, divs, nPO)` works out how many teams can finish
  above a team before it can miss (8 in this league: two divisions of 7). check_season.js brute-forces 400 random final
  orders with the real seeding and checks that "in" and "out" never contradict the top 8.
- **Weekly Preview "Edges" named categories a team was losing.** Each side now lists only the categories it is favored
  in; with none it says "none (closest in ...)".
- **"Weakest categories" differed between Team Hub and Trade Deadline** (z-score order vs rank order). `DP.weakCats` and
  `DP.strongCats` (bottom or top half by rank, then by z-score) are used by both.
- **Why the title odds trail the standings.** New `DP.poStrength()`: each team's all-play in the playoff weeks
  (expected categories a week against every other team's projected optimal lineup, E.baseline), with `DP.titleWhy()`
  putting it in one sentence on Team Hub and Playoff Picture: the standings only set the seeds, the title is three
  one-week matchups, where this roster projects 6th of 14; a final against the favorite is 20% to win (E.simWeek).
- **The projected bracket crowned the wrong team.** It moved on the likelier team of each pair, so the 3rd favorite
  ended as "Champion" with the favorite out in round 2. The last column is now "Title odds", the three likeliest
  champions wherever they sit, with a note when the favorite isn't carried to the final.
- **Likeliest opponents.** The season sim now counts who each team meets in each playoff round (`opp[round]` in its
  result, no random draws added, so every other number is the same). Playoff Picture's "Your path" lists the seed
  spread and the three likeliest opponents per round, as shares of the seasons in which you get there. The
  precomputed data/sim.js carries them from the next nightly run.
- **Per-player games in the playoff weeks.** Playoff Picture has a table of your players' NHL games in rounds 1-3 and
  the total, ★ for the final week's optimal lineup.
- **Start advice and the Minors slot.** The Dashboard to-do and Opponent Scouting's Start list now say when a player to
  start is in a Minors slot (move him up first) and, for an MNR player, his career GP against the graduation line and
  the lock (`DP.minorsNote`, `DP.gradText`; Team Hub's graduation watch uses the same text, which also fixes a crash
  when the graduation week was unknown).
- **Title Path.** Each row shows his salary this season and whether it fits the cap space ("fits" or "$X over"), and the
  8 best players on other teams whose salary fits the cap space are checked too. The title-odds column sits next to
  the name (it was cut off on a phone), a change under half a point reads "no change", and the footnote says the old
  team's number is a change and why the Trade Machine can read a point or two apart (its own 1,500 seasons).
- **Phones.** Title odds (and the playoff-week Total) are phone columns on Standings, Season Sim, Playoff Picture,
  Trade Deadline and the Dashboard table, so they show without scrolling sideways.
- **Smaller.**
  - The Trade Machine's playoff change is the difference between the two numbers shown (no more "1% → 1% (-1 pts)").
  - The Dashboard's league-activity card says when Fantrax data is old and later moves are missing.
  - Live says "On the ice at the last update, 7 h ago" instead of "now" when the feed is old.
  - Team Hub's lineup check shows the Fantrax time in the same format as the banner (it was UTC).
  - Weekly Preview's opponent expected categories come from the same probabilities (it used 15 minus ours).
  - Weekly Matchup in a playoff week says a tie goes to the higher seed (the site's assumption, as in Rules).
  - Season Sim and the My Page widget call the 53% "Round 2", as Playoff Picture does (was "Semis").
  - The Calendar no longer gives NHL games to prospects who aren't in the NHL (it matches E.games).
  - The playoff-week schedule says its counts include the goalies' games (the Calendar counts skaters).
- **Checks.** check_season.js: the clinch brute force, `DP.missAbove`, playoff opponents adding up to each round's odds,
  no team meeting itself, the playoff-week all-play range, the title-odds sentence, and Title Path's affordable extras.

## Ninth usability pass on the HQ (2026-12-18)

A test run as Bethesda Bullies, a team out of the playoff race planning its summer on a phone: the 2027 draft, the
contracts that end, the 2027 auction and a deadline sale. The draft, auction and sale questions were answered; the
contract question mostly; the phone only partly. What changed:

- **Ages for next season.** The UFA auction preview ("Age next fall") and the War Room pool rounded `age + 1`, so a
  26.4-year-old showed as 27, the RFA cutoff (Korczak, Lohrei). Both now show the age on June 30, 2027 to one decimal
  (`E.ageJune30(p, 1)`), the date the 27-and-over rule is checked.
- **Hometown discount before the deadline.** The Decisions hint, the War Room heading ("you pay 90%"), the planner's
  win-back option and the player pages read as settled 41 days before the trade deadline it depends on. `U.htdIf()`
  adds "if he is still on the roster at the trade deadline (Jan 29, 2027, 11:59 PM ET)" (or "if kept through the
  deadline") until the deadline passes; the Decisions hint states the rule (from the deadline until he becomes a free
  agent). UFA player pages now show the hometown price too, and the War Room names teams instead of Fantrax codes.
- **Trade Machine.** A pending free agent in a deal before the deadline gets a note: his hometown discount moves to
  the team that has him at the deadline, with its size at the model's price.
- **Trade Finder.** "Most of his value is in later seasons" was printed for a player whose value is negative now and
  zero later (Binnington); a negative-value player now gets "moving him usually means adding a pick or a prospect". The
  From column (who is offering) and the Open button are phone columns; the two use-value columns are not.
- **Team Hub sell candidates.** The best fit is now the buyer that gains most among those with the cap room for him
  once their IR players are back (`E.capWithIR`); all six had pointed at a team that would be over the cap. When no
  buyer has the room, the line says how much salary has to come back.
- **Draft Race "What a win costs"** uses the first week whose lineups aren't locked (it used the week in progress).
- **Contract labels.** Team Hub's Thru column says "ELC up" for an ELC that ends (it said "RFA"); the auction preview's
  "Why" says "deal ends, no RFA rights" / "FA deal ends" with a hover note instead of the sheet's raw "UFA | BID".
  Rules: auction-contract RFAs are the 2025 initial auction's BID deals (and RFA1 deals signed off them); the contract
  sheet ends deals won at the 2026 auction in the UFA auction, even under 27 (counted: 14 such deals for players under
  27, all signed in 2026; 26 of the 27 RFA-ending BIDs were signed in 2025), and the site follows the sheet's mark.
- **Hometown under the minimum.** 10% off a $1.0M bid is $0.90M, under the $1M minimum. The rule as written allows it,
  so the site keeps it and the Rules page now says so (the commissioner's call).
- **Draft rules text.** Playoff teams pick by the round they went out in; pick ownership is Fantrax's own list (the
  trade replay only shows how picks moved); 2028 and 2029 picks are valued halfway and three quarters of the way to
  the middle of the board (`E.expSlot`).
- **Phones.** The planner's decision dropdown sits next to the player (before "Now"); the Decisions tab's Model call
  and If auctioned are phone columns; the 2027-28 cap table leads with Space and Total; the Contracts & Cap action
  list's 1y-6y prices come right after the player.
- **Smaller.** The War Room lists the hometown players past the top 8 by name; Draft Race's column is "Picks value,
  R1-3" (and says the Value Chart rescales it to 100); the 2027-28 table's first column is "Signed deals" (Team Hub's
  "committed" also counts dead cap); the planner shows "UFA" after an FA contract; a graduated MNR's player page says
  "already past 84 career NHL games" instead of "projected to have passed"; Market Check links to the War Room.
- **Checks.** check_season.js: Draft Race's win cost is for the first week whose lineups aren't locked.

## Eighth data audit: rankings pages (2026-12-18)
An independent audit of the Player Rater, Awards & Wrapped, Trophy Case, Breakout Watch, GM Report Cards and Model
Scorecard: every number rebuilt in Node and checked against the browser and the NHL API (785 rater rows exact; awards,
badges, all-play and the scorecard's headline numbers matched their own data). What it found and what changed:
- **Player Rater "vs preseason" was against the in-season projection.** It used `p.p26`, which the build blends with
  this season's stats once a player has games; the preseason projection is `p.pre`. Now `DP.raterPre` reads `p.pre`,
  at this season's scoring level (`DP.league.ros.tk`: the SOG/Blk projection levels, the takeaway environment, the
  goalie goals-per-shot and GAA levels the rest-of-season projection uses), so the comparison is like for like. The
  column's spread went from 2.3 to 3.6 (MacKinnon +0.1 to −4.9, Seth Jones +6.7 to +11.3); the 55 skaters without a
  projection now show the "*" (measured against the average regular). Breakout Watch's production part follows; its
  ±2.5 clip now binds for 32 of 269 rows (was 8), left as documented.
- **Luck meter judged past weeks with today's rosters.** It used `E.baseline`, built from current rosters. It now uses
  each week's pre-lock call (`DP.weekCall`, below); BHHC went from +12.5 (2nd luckiest) to −2.0.
- **Trade grades valued every 2026 pick at 0.** The picks were traded in July-August, before the rookie draft. A used
  pick is now the player taken with it (`U.draftee`, from `DP.league.drafts`; all 24 used picks in the trade log
  match): BULLIES' Jul 24 net +1.45 to +6.53, ROO's −0.83 to −6.69, so GM Report Cards' trade grade moves (ROO A- 3rd
  to C 9th, BULLIES B 6th to A- 3rd, mcianfra C to B). Same in the Trade History cards (the player is
  named) and the weekly recap's trade line; the league-lens fit (engine) keeps its mid-round value, as a pick was
  priced when traded.
- **Model Scorecard: the calls were re-scored with today's model but called "before the lock".** `tools/value_history.js`
  now keeps two records: `calls` (re-scored with each engine change, as before) and `asCalled` (the call as the site
  made it: tonight's build with tonight's engine, never re-scored). Weeks 1-12 were rebuilt from git: the last
  `data/league.js` commit before each lock, scored with the `engine.js` live at the lock (`fillAsCalled()`, runs by
  itself in a full clone; `--as-called` redoes them). They match the auditor's own rebuild exactly. As called:
  favorites 51 of 70, 54.5 earned where 59.6 was expected ("too confident"), Brier .1668 (skill 33%); today's model:
  53 of 70, Brier .1567. The page defaults to as called with a toggle; heists (9 badges, were 5) and the Luck meter
  use as called.
- **Calls came from the day before the lock.** The backfill kept the newest commit per day, which on a lock day is
  after the lock. It now also scores the last commit before each lock (weeks 3, 7, 10, 11 and 12 moved; week 12's call
  is the Dec 14 12:06 build, not Dec 13).
- **Team Wrapped's best categories were projected ranks.** Now this season's (per-week averages, `E.history().rankT`)
  once a week is final.
- **Breakout's role trend** counted a return from "out" as a promotion. `DP.lineNet(evs, all)` measures a window that
  opens with a return from where he was before he went out (Sennecke 6.48 #1 to 4.98 #11).
- **Smaller.** Breakout's "25 and under" uses today's age (seven 26-year-olds were in); Scorecard's Chance column is win
  + ½ tie, the number the buckets use; tied category records are shared (record book and badges); the waiver-wire
  score counts a re-added player's weeks once (`DP.startsFor` stops at the drop); Luck card says "category points";
  Wrapped's "Roster moves" counts trade pieces and says so, "Graduations" splits past the line / projected, and "Top
  prospect" skips graduated MNRs; GM Report Cards' footnote gives the real rank cut-offs (ranks 1-2 A of 14); the
  Rater's hint gives the goalie thresholds.
- **Checks.** check_season.js: as-called calls valid and before each lock, the page's source per week, luck adds up to
  matchups × 15, rater uses `p.pre`, return-from-out rule, every used pick resolves, trade nets sum to 0, re-adds
  counted once, tied records.

## Ninth data audit: forecast pages (2026-12-19)
An independent audit of the Season Sim, Playoff Picture, Draft Race, Scenario Builder, Contention Windows and Buy Low /
Sell High: the sims re-run in Node, the settled rules brute-forced, the regression flags rebuilt from the NHL API. What it
found and what changed:
- **Goalie shots against were estimated.** Buy Low / Sell High and the Player Rater used GAA x GP / (1 - SV%), which
  assumes 60 minutes a game: up to 34% high for goalies pulled or in relief (Postava 125 vs his real 93), and 3 of 73
  goalie flags came from it. The build now publishes this season's real shots against (`p.sa`, from the NHL goalie
  summary it already reads); both pages use it and mark an estimate with "~" only when it is missing. Takes effect with
  the next nightly build. The Rater's league GAA is now Σ GAA·GP / Σ GP.
- **Settled spots ignored the head-to-head games left.** Clinched / eliminated was points-only: a team whose last game is
  against a rival it has to pass can be out even when its maximum still reaches 8th. `DP.poExact` now checks every way
  the remaining games can go (a max-flow test of whether the others' results fit under a cap; up to 4,000 combinations of
  which teams finish above, otherwise left "alive"). In the auditor's week-24 case Wags is out, nbracken and mertin stay
  alive, PuckLuck is in. Sampled soundness: 60 random late-season standings at each of two seeds, 372 eliminated and 588
  clinched calls, none contradicted by 3,000 sampled finishes each. At most 6 ms.
- **Other playoff formats in the sim** (Rules lab, commissioner what-ifs): with 6 teams the draft slots were never filled
  (the page showed pick #0.0), and with 4 teams nobody reached "round 2" (it was counted only when a round had 4 games).
  Both fixed; the bracket now comes from `DP.meta.playoffs.bracket` (config) instead of a hard-coded 1v8, 4v5, 3v6, 2v7.
  The 8-team sim is unchanged byte for byte.
- **Scenario noise.** A picked matchup was re-drawn from the main random stream, so every later draw moved and teams not
  in the picked game changed by up to 1.7 points of title odds. Forced games now draw once from the main stream (so it
  stays in step) and re-draw from a second stream: the other teams' simulated records are now identical with or without
  the pick, uninvolved teams' title changes fell to 0.2-0.4 points (SD over 10 seeds), and the Draft Race win cost's SD
  fell from 1.37 to 0.94 points. The Scenario Builder with no picks is now exactly the Season Sim (it used another seed);
  the notes give the remaining noise (about 1 point, 2 for the teams in a picked matchup), and the Draft Race win cost is
  shown to the whole point.
- **Wording that didn't match the model.** The bracket hint and Rules section 16 said seeds come from the average seed;
  they come from the projected category win % with each division's projected leader in seeds 1-2. "The pre-week
  projection, so its numbers don't move during the week" was wrong: the nightly sim plays the whole week in progress
  from that night's projection (not the score so far), so it moves with each nightly update (Rules, Standings, Playoff
  Picture, dashboard tooltips). The Season Sim said "full 24-week season" and showed played weeks as projections: it now
  says it starts from the real standings and shows played weeks' real W-L-T; its seed hint says playoff seed, not
  standings place; its "Run again" no longer changes the odds on other pages.
- **Tiebreak.** The sim splits exact ties by more category wins, then a coin flip; Fantrax doesn't publish its tiebreak
  (it lists nbracken above nebsnave at 87-59-19). Now a labelled assumption on the Rules page, and the Standings
  division cards keep Fantrax's order for exact ties (they used the projection).
- **Contention Windows labels** came from unstated z-score cut-offs ("Now; core ages out fast", "Core peaks vs league
  ..."). The Window column is now the seasons whose projected title share beats an average team's 1 in 14, as ranges
  ("2026-27 to 2028-29", "2030-31 on", "Every season shown"), with the rule in the page header.
- **Re-checked, no change:** the weekly odds' calibration (today's model, weeks 1-11: 57.3 favorite wins expected,
  56.5 earned, Brier .157, best temperature 1.05).
- **Checks.** check_season.js: the week-24 case, a sampled soundness check of settled spots, 6-team slots sum to 1 per
  team and per slot, 4-team round 2 = final, a pick leaves other teams' records unchanged, no-pick Scenario = Season Sim,
  goalie luck uses `p.sa`, Windows labels.

## Tenth usability pass on the HQ (2026-12-19)
A test run as a new manager taking over an orphaned team (Milwaukee Musketeers) a week before the holiday break: learn
the league, find out what the team owns, make a plan and set week 13, on a desktop and a Pixel 7. The numbers agreed
across pages; these were the problems and what changed:
- **The lineup fix broke the roster limit.** The week 13 "4 changes" called up two minor-leaguers, which made 25 players
  on an Active + Bench of 23, and the optimal bench took a third player from the Minors (a graduated MNR player, who can't
  be sent back down once promoted). `E.lineup` now fills the bench from the active roster first. `E.lineupCheck` adds
  `room` when the call-ups go past `E.rosterLimit()` (Fantrax's maxTotalPlayers): how many players have to go and the
  cheapest moves from `E.roomMoves` (an injured player to IR, an MNR player not yet graduated to a Minors slot, else the
  drop that costs least), the cap space after them, three other options and what the best lineup without call-ups
  projects. The Team Hub lineup check, the compact check and the Dashboard to-do show it. An IR move for a player listed
  day-to-day says it depends on Fantrax letting him into an IR slot. The note on promoting an MNR player says a graduated
  one stays on the active roster for good.
- **"Cheapest to drop" ignored dead cap.** The IR card and the Pickup Planner sorted by dynasty value, which put a $1.40M
  dead-cap drop ahead of a free one and the team's two starting goalies first (each contract season's value is floored
  at what dropping him would cost, so an overpaid player's dynasty value is about minus his dead cap: the lowest on the
  team). `E.dropCost(p)` = dynasty value + the dead cap a drop leaves in each season, in wins at that season's price,
  discounted like the dynasty value; for those goalies it comes to about 0, so ties are common. Drops are ordered by
  `E.dropKey`: drop cost (since 2026-12-25 with `E.dropUp`, see the end) in half-win steps, then total dead cap, then how often he starts, then dynasty value.
- **The Trade Finder's cap check ignored injured players' return** while the Team Hub's sell list counted it, so the two
  disagreed on whether a buyer had room. Both now use the space once the IR players the projection brings back this
  season return; the badge says when a deal fits today but not then.
- **Rules page:** contract types defined (from the roster legend), the roster slots (23 Active + Bench, Minors and IR
  outside it), when lineups lock (when the Fantrax period starts), team names instead of Fantrax codes for traded cap, a
  plainer goalie-minimum line (what the site does first: Fantrax's scoring, GAA and SV% only), and a contents list for the
  70 methods sections with a jump bar to the four parts of the page.
- **Words a newcomer can't hover on a phone:** the Team Hub explains WAR and dynasty value under its tiles; free-agent
  targets say what "+1.5 category wins" means; the win-now weight says ×1 is an average team's; the waiver badge reads
  "waivers" (a "W" read like the Wins category); "market" now means only the trade value (the roster's "Market" column
  is "Worth $", the cap dollars his WAR is worth, and the sell list says "dynasty value").
- **Smaller fixes:** the Offseason Planner shows the seasons left on a deal, not the original term ("3y" for a deal with
  two seasons left); the Weekly Preview's goalie-minimum risk says it assumes each team's best two goalies (Opponent
  Scouting and Commissioner Checks use the goalies actually set); the hometown discount prints one amount at one
  rounding; dead cap is named on the Dashboard and Team Hub cap tiles; the Team Hub and Draft Picks page list the picks a
  team owns and the ones it traded away in words; the Dashboard shows "Start here" to a manager with a team picked until
  the tour is opened or hidden; on a phone the Offseason Planner puts the contract before the decision column, the Team
  Hub roster drops the owner column and brings salary, contract end and dynasty value next to the name, and Contention
  Windows shows the season heat map first; the Trade Value Chart lists the asset before its tier and notes a pick
  weight above ×1.5.
- **Left as is:** four different win chances for one matchup (each one is labelled: the matchup page's own simulation,
  best lineups on both sides, a tuned lineup against the set one, the Pickup Planner's after a pickup).
- **Checks.** check_season.js: roster room for every team whose call-ups go past the limit (the count, no player the fix
  starts, no graduated MNR sent down, IR then Minors then drops, drops in cost order, the note names each move), the bench
  from the active roster, drop cost never below dynasty value and equal to it with no dead cap, the IR card and Pickup
  Planner in cost order, the picks summary lists every pick, dead cap named in the tile.

## Tenth data audit: the weekly decision pages (2026-12-19)
An independent auditor recomputed week 13 (Dec 21-27, build of Dec 18) on the Weekly Matchup, the Team Hub lineup check,
the Weekly Preview, Opponent Scouting, the Pickup Planner, the goalie planner and the Weekly Calendar from the data and
the NHL schedule. Most numbers matched exactly: all 7 matchups in both lineup modes (category means, win/tie/loss,
expected cats, goalie-minimum odds; largest difference 3e-16), each week-13 schedule against the NHL clubs' own (9 of 9),
every team's optimal lineup (legal, injured players out, greedy-optimal), the roster-room notes for 12 of 14 teams, every
Preview line, Scouting for 3 teams, the Pickup Planner's gains for 16 free agents and P(2+ goalie GP) for 14 teams in
weeks 13 and 14. Fixed:
- **The lineup check scored the two lineups under different injury rules.** The suggestion used the before-the-lock rule
  (a day-to-day player counts as healthy) and the lineup as set used the locked-lineup rule (each game moves 40% of the
  way from the return curve to certain), though nothing had locked. The same goalie started in both counted 1.44 games
  on one side and 1.04 on the other, so nebsnave's "left on the table" read 1.01 categories where swapping lineups gained
  0.58, and its goalie-minimum risk 44% as set against 22% for the same two goalies suggested (CGN 0.64 for 0.47, mertin
  0.72 for 0.48). The locked-lineup rule was fitted on lineups that had locked (docs above, "Injuries week by week"), so
  it now applies once the week has locked (`E.weekLocked(wi)`; `opts.locked` forces it for research scripts). Before
  that a lineup as set is scored like a suggested one, the same as the matchup odds for weeks not locked. This reaches
  the lineup check, its alerts (a fix flagged at 0.3 categories), the matchup page's "as set" mode, Opponent Scouting and
  the Pickup Planner's view of the opponent.
- **The Weekly Preview gave the second team 15 minus the first team's expected categories** (BULLIES-mcianfra 4.4-10.6,
  should be 10.5). When both teams can miss the goalie minimum, both lose GAA and SV%, so the two sides don't add to 15.
  `E.matchupProbs` now returns `bl` (both lose) with each category and `E.flipProbs` the other side's view; the Preview,
  the War Room's luck meter, the season projection's second team (`E.expectedStandings`, at most 0.1 category wins a
  team over the season) and the matchup page's bars (a grey "both lose" band) use it. The weekly calls kept by
  tools/value_history.js now store both sides' expected categories (`DP.callExB` reads older calls as 15 minus).
- **The baseline lineups (Weekly Calendar, home page, season projection) kept players the injury rule has out.** The
  Calendar and Team Hub listed Chychrun (IR, no estimate) as a BHHC starter while the lineup check said to move him to
  IR; home showed BHHC at 5.9 expected categories, the matchup 5.8. `E.leagueWeeks` now uses the injury rule for weeks
  not locked, as the matchup pages do.
- **A defenseman-listed dual F/D player was never placed at forward.** The forward pass skipped every D-listed player,
  so Ian Moore (0.565 of weekly value) sat in week 14 while Kulich (0.465) started. The forward pass now takes dual
  players left out of D.
- **Pickup Planner and Team Hub disagreed on making room.** The Pickup Planner had its own status-only injury test, so
  Lindholm (day-to-day / week-to-week) was a drop there and an IR move on the Team Hub, and the Minors candidates could
  come in another order. It now uses the Team Hub's list (`E.roomMoves`) with the same "if Fantrax lets him into an IR
  slot" note, and shows a drop's dead cap this season and over the deal.
- **Labels:** Opponent Scouting's category column showed the win chance plus half the tie chance as "your chance to win"
  (shutouts: 53% shown, 20% to win and 65% to tie); it now shows the win chance with the tie chance under it, and the
  tags say they go by the expected result. The Pickup Planner's "Δ win" and Moves columns say the same. The goalie
  planner's start share is the availability the model uses (recent starts with the preseason share mixed in), not
  "proj GP ÷ 84"; its header uses the goalie's current NHL team. Rules 21 says drops go by what they cost to lose (dynasty
  value plus dead cap), not "least dynasty value". "Optimal lineup by games played" (Calendar, Rules 41 and 52, Model
  Scorecard, the tour) now reads "by weekly value (games × per-game value)": the optimizer ranks by category value, and
  15 benched skaters in week 13 had more games than a starter. The Known limits line on injuries was out of date (the
  season projection has used tonight's injury list since 2026-12-12).
- **Checks.** check_season.js: before the lock the suggestion set as is scores exactly as the suggestion (every team),
  the suggestion never scores below the lineup as set, `E.flipProbs` equals the matchup from the other side and the two
  sides add to 15 less the categories both lose, the expected standings count each team from its own side, no baseline
  starter the injury rule has out in a week not locked, no benched D-listed dual player worth more than a starting
  forward (and a built roster where he must start at F), the Pickup Planner's room list equals the Team Hub's, the
  weekly calls' second team, and the wording. check_weekly.js: a locked lineup counts a short-term listing's games up, a
  lineup as set before the lock does not.

## Eleventh data audit: the trade pages (2026-12-19)
An independent auditor rebuilt the trade pages from the data with its own code (build of Dec 19): WAR, market value and
surplus for 1,054 players, the dynasty paths and value for 1,314, the replacement levels, $/WAR (0.78543), the share of
the season left (0.51007), the league-implied lens fit (28 trades; best setting cap 0, discount 5%, picks ×4, this season
×2, error 2.547 against 3.965 for the model lens), all 126 future picks on both lenses, the win-now weights and tiers,
seven Trade Machine deals, the Trade Finder in both modes, the Deadline page (hometown discount for 8 players), two
player-page trade markets, three Compare pairs and Market Check (281 rows). Every value, price, probability and rank
matched. Fixed:
- **Counteroffers tried only the 36 cheapest pieces inside the limit.** In three of four test deals the best
  counteroffers were outside them, so the Trade Machine printed "no single extra piece … makes this a gain" where four
  pieces did (Gauthier for Sanderson + Cozens: Sergachev, Eklund, Tkachuk or Clarke). A team has at most about 46 pieces
  worth trying and each re-score takes 1-2 ms, so the cut is gone. The limit itself (market value up to 3 × the losing
  side's use-value shortfall + 2) was stated on the Rules page as "about three times the gap in market value"; the
  wording now matches the code.
- **The Value Chart's floor and ceiling on the league lens were the model lens's range moved by the difference.** That
  kept the model's 15% discount and cap weight in the spread (Lane Hutson 40-63 where the bad- and good-case paths
  valued on the league lens give 37-83; 56 of the top 306 ceilings off by 5+ points). `E.dvRange` now keeps the two
  scenario paths and `E.dvRangeWith(p, L)` values them with the lens (`E.dvWith`); on the model lens it equals
  `E.dvRange` exactly.
- **The Trade Machine's projected standings compared an injury-adjusted "before" with an unadjusted "after".** Since the
  tenth audit the baseline leaves out players the injury rule has out in weeks not locked; `E.weeksFor` (Trade Machine,
  Title Path), `E.seasonCatWins` (use value) and the signing planner's "after" didn't, worth +0.1 to +0.2 expected
  category points with no roster change (nebsnave's playoff odds 98.4 → 98.6). All of them now take `E.weekOpts(wi)`,
  the one rule for a week the site picks a lineup for.
- **Labels:** the Trade History scoreboard said 2026 picks count as an average pick in the round; a used pick counts as
  the player drafted with it (the lens fit does use an average pick in the round, now stated in Rules 5 with the grid's
  ranges and which edges the best setting sits on). The Trade Finder's cap badge read "$0.0M over cap" for $0.04M.
  Compare's age row showed the Sep 16 age rounded to whole years (McDavid 30, today 29.9); it shows age today to one
  decimal like the other pages. Rules 4 now says a season below replacement counts as 0 WAR.
- **Checks** (check_season.js): counteroffers equal a brute-force search over all the giver's pieces in seven lopsided
  deals, `E.dvRangeWith` on the model lens equals `E.dvRange` and keeps the value inside its range on any lens, rebuilt
  weeks with no roster change give the baseline standings exactly and an unchanged roster gains nothing in use value,
  and the wording.

# 15. Tried and left out

Tested and dropped. Don't do it again without new data; "again" says when it could be worth it. Below 1 or a minus = less error than today's model. The longer list
for managers is in [wip/model-changes.md](wip/model-changes.md), section 8.

| What was tried | Result | Written up in |
|---|---|---|
| **Goalies** | | |
| Fewer starts for a No. 1 in back-to-backs | goalie games per week: error 0.7435 -> 0.7421 | [Back-to-back goalie starts](#back-to-back-goalie-starts-2026-12-12-tried-and-left-out-again) |
| Daily Faceoff's goalie order in his availability | error +0.3% to +4% | [Daily Faceoff's goalie order](#daily-faceoffs-goalie-order-in-a-goalies-availability-2026-12-12-tried-and-left-out) |
| No. 1s saved for strong opponents | log loss x 0.998 to 1.002 | [Goalie starts against the opponent](#goalie-starts-against-the-opponent-tried-left-out-2026-12-12) |
| GAA from save % and shots faced (again: February 2027) | 0.979 in past seasons, 1.004 on our lineups | wip/model-changes.md, 8 |
| Goals saved above expected (MoneyPuck) for next season's save % | r 0.15; his own save % 0.24 | [Goals in the rest-of-season blend](#goals-in-the-rest-of-season-blend-2026-12-12) |
| A goalie prospect's form in his value, not only in his odds | r -0.11 to 0.15 with NHL save % | [Goalie prospects: age](#goalie-prospects-age-and-past-goalies-like-him-2026-12-12) |
| **Skaters: rates and games** | | |
| The last 14 days counted extra | 0.1-0.2% less error at best | [Recent form](#recent-form-and-recent-ice-time-as-predictors-2026-12-12-tried-and-left-out) |
| Rates scaled by recent ice time | within 0.1% | [Recent form](#recent-form-and-recent-ice-time-as-predictors-2026-12-12-tried-and-left-out) |
| Power-play unit and minutes (again: a full season) | later weeks: A -0.8 to -1.2%, STP +2.0% | [Power-play role](#power-play-role-in-the-scoring-rates-2026-12-12-tried-and-left-out) |
| Tracking data (NHL EDGE) for next season | 1-3%, only testable across seasons | [NHL EDGE as a predictor](#nhl-edge-as-a-predictor-tried-small-2026-12-12) |
| Shot locations in the normal shooting % | 0.2-0.7% less error | [NHL EDGE as a predictor](#nhl-edge-as-a-predictor-tried-small-2026-12-12) |
| MoneyPuck's expected goals alone (again: February 2027, as a third ingredient) | 0.00630 against 0.00565 for shots x normal SH% | [Goals in the rest-of-season blend](#goals-in-the-rest-of-season-blend-2026-12-12) |
| Other season weights for takeaways | 0.7% less error, worse in 4 of 6 seasons | [Takeaway and Corsi projections](#takeaway-and-corsi-projections-season-weights-backtested-2026-12-12) |
| This season's league level for PIM and STP | 2-10% more error | [Takeaways](#takeaways-the-nhl-tracking-change-2026-12-12) |
| The ice-time pull for blocks | one season 0.89, two 1.01-1.05 | [Toward players with his ice time](#toward-players-with-his-ice-time) |
| Two speeds of availability | under 1% | [Availability backtest](#availability-backtest-2026-12-12) |
| Day-to-day as healthy in a locked lineup | games: error 2.04 -> 3.32 | [Injuries week by week](#injuries-week-by-week-2026-12-12) |
| **Weeks and matchups** | | |
| Back-to-backs for whole teams | matchup log loss 0.5504 -> 0.5528 | [Back-to-backs](#back-to-backs-tried-left-out-2026-12-12) |
| Home ice | matchup log loss 0.5501 -> 0.5524 | [Home ice and arena counting](#home-ice-and-arena-counting-tried-and-left-out-2026-12-12) |
| The arena's own way of counting hits and takeaways | 0-3% worse since 2024-25 | [Home ice and arena counting](#home-ice-and-arena-counting-tried-and-left-out-2026-12-12) |
| Opponent factors on power-play goals and PIM | 0.3-0.5%; 1.5% in one split of three | [Opponent factors on power-play goals and PIM](#opponent-factors-on-power-play-goals-and-pim-and-the-first-back-to-back-test-2026-12-12-tried-and-left-out) |
| A harder pull toward the average | matchup log loss 0.5529 -> 0.5509, but past each player's best | [Projection spread](#projection-spread-every-category-pulled-toward-its-average-2026-12-12) |
| Wider or narrower rest-of-week odds | 0.4171 -> 0.4192 to 0.4259 | [Mid-week odds](#mid-week-odds-2026-12-12) |
| A steady correction per category | Pt-D, A, STP: 4-9% over to week 10, 4-10% under after | [Were the odds right?](#were-the-odds-right) |
| Counting wins, Pt-D and the rest one by one, like shutouts | 1.0048 -> 1.0044 | wip/model-changes.md, 9 |
| A `noise` in the season simulation that follows the weeks left | held-out seasons -0.0086, one size -0.0087 | [How sure the season odds are](#how-sure-the-season-odds-are-2026-12-24-staging) |
| **Values and prices** | | |
| An aging curve for each category | error 5.886 -> 6.045 | [Aging by category](#aging-by-category-tried-and-left-out-2026-12-12) |
| A correction for values that chase a hot week | none needed: r +0.11, moves aren't given back | [Do the dynasty values overreact?](#do-the-dynasty-values-overreact-2026-12-13) |
| A curve instead of a line for auction prices (again: after the 2027 auction) | typical miss $1.06M against $1.03M | [Auction prices, backtested](#auction-prices-backtested-2026-12-12-kept-as-they-are) |
| A wider grid for the league's trade lens (again: after the deadline) | 0.001 to 0.020 better, at the grid's edge | [The trade lens](#the-trade-lens-on-trades-it-hasnt-seen) |
| Other smoothing of the pick curve | error 4.76-11.86 against 2.37 | [Draft pick curve](#draft-pick-curve-2026-12-12) |
| **The site** | | |
| `content-visibility: auto` on cards | faster, but Back lands in the wrong place | [Number and date formatting, and the first load](#number-and-date-formatting-and-the-first-load-2026-12-18) |

## Opponent factors on power-play goals and PIM, and the first back-to-back test (2026-12-12): tried and left out

Tried and left out (same night, same kind of test): an opponent factor on power-play goals (0.3-0.5% less error, too
small to carry), an opponent factor on PIM (about 1.5% squared-error gain in one split, none in the others), and a
back-to-back term for goalie starts (NHL goalie game logs, 2,624 regular-season games 2024-25 to 2026-27: 60%+ starters
start 33% of second nights vs 75% otherwise, backups under 40% start 44% vs 24%; about 1% gain in a team's weekly
goalie GP when the starter's share is known, about 0% with the shares the model has). The back-to-back numbers are
shown as a note in the Goalie planner instead.

## Daily Faceoff's goalie order in a goalie's availability (2026-12-12): tried and left out

Tried and left out (2026-12-12): Daily Faceoff's goalie order (G1 = usually last game's starter, from the git history
of tools/research/depth.json, 77 nights) as a "lineup" term in goalie availability, like the skaters' one. Squared error
in goalie GP over the next week rose 0.3% / 1.1% / 4% with a weight of 0.5 / 1 / 2 games, more over longer horizons:
recent starts (lam = 0.9 by week) already carry what it knows. Goalies keep lineup = 0.

## Back-to-back goalie starts (2026-12-12): tried and left out, again
`node tools/research/b2b_goalies.js --lock` (full clone) re-ran the earlier test (see "Tried and left out" above, 2024-26
logs) on this season's game logs, Dec 11:
- The pattern is real: in 129 back-to-back pairs the main starter (50%+ of starts) started leg 1 64% of the time, leg 2
  33%, both legs twice (1.6%): 0.98 starts per pair against 1.34 for two other games.
- With each goalie's actual share from the other weeks, a split helps: for a team's top two goalies (85%+ of the games
  between them), each back-to-back leg's start chance moved 45% of the way toward 50%, the other games rising to keep the
  season total. Weekly starts RMSE 0.692 -> 0.687 (790 goalie-weeks); starters' bias in back-to-back weeks -0.22 -> -0.14.
- With the model's own shares on each lock night, which is what the site has, it is a wash: goalie games per week RMSE
  0.7435 -> 0.7421 (947 goalie-weeks), better for No. 1s in back-to-back weeks (0.806 -> 0.788) and No. 2s in other weeks,
  worse for No. 1s in other weeks (bias -0.025 -> -0.076) and No. 2s in back-to-back weeks (-0.002 -> -0.067). The
  availability shares come from recent weeks, which already hold their back-to-backs. In the matchup model (calib_weeks
  --score, weeks 1-10) log loss went 0.5586 -> 0.5556 but the teams' projected wins got a little worse (RMSE 1.102 ->
  1.106 locked lineups, 1.094 -> 1.101 optimizer's). Too small and too mixed to carry: the engine keeps share x games,
  and the Goalie planner keeps the back-to-back note. (It was in the engine for about an hour on 2026-12-12; the radar,
  Market Movers and the season sim were re-scored back.)

## Power-play role in the scoring rates (2026-12-12): tried and left out
`python tools/research/pp_role.py` (full clone): weekly cutoffs Oct 20 - Nov 24, every skater with 8+ games before the
cutoff and 6+ after it (2,968 player-cutoffs, 596 players). Each one's Daily Faceoff PP unit that night (the committed
tools/research/depth.json), PP minutes per game so far (game logs), last season's (`p.ice`), and the model's
rest-of-season G / A / STP rates rebuilt with today's rule (ROS_K, ROS_G_MIX with a rough normal shooting %,
ROS_SHRINK; no level terms). Target: the residual (per game after the cutoff - the rate), weighted by games after.
- The unit does say where his PP minutes go: PP minutes after = 0.12 + 0.60 x minutes so far + 0.90 (PP1) + 0.43 (PP2).
- Residuals, cross-validated by player (5 folds): PP minutes so far cut squared error 4.5% for assists, 3.3% for STP,
  0.8% for goals; the unit adds nothing beyond the minutes; the unit against his minutes so far ("he just moved up")
  is worth nothing or less; PP minutes against last season's is 2.5% for A.
- Fit through the Nov 3 cutoff and tested from Nov 10, the gains mostly go: assists -0.8 to -1.2%, goals -0.6%, STP
  +2.0% (worse). Overlapping after-windows and a rebuilt rate that isn't exactly the published one make the
  player-grouped numbers optimistic. Not adopted; worth re-running with a full season of cutoffs (a new PP1 player is
  the case it would help, and the Line & PP Changes page already flags those).

## Recent form and recent ice time as predictors (2026-12-12): tried and left out
`python tools/research/recent_form.py` (the stored game logs, no network): for each fantasy week from week 4 (Oct 19)
to week 11 (Dec 7; 457-556 skaters with 2+ games in the week), the rest-of-season rate rebuilt from the game logs as
the build makes it (ROS_K blend with p.pre, ROS_SHRINK pull; goals as plain goals), then three additions, each scored
on that week's per-game stats (per-category squared error of the week's totals / its games):
- The last 14 days counted extra (0.25-2x): at most 0.1-0.2% better summed over categories. Hits about 1% better at
  1-2x, goals 1-4% worse, the rest within 0.5%. The same in the first four weeks and the last four.
- All rates scaled by ice time over the last 14 days / season so far (power 0.25-1): within 0.1% overall; blocks and
  shots 0.2-0.5% better, Pt-D and hits worse.
- Assists and STP scaled by the same ratio of power-play time: 0.3-4% worse (in line with the PP-role test above).
The season blend already holds what the last two weeks know about next week. Not adopted; the Hot & Cold page now
says so.

## Aging by category: tried and left out (2026-12-12)
- Question: hits, PIM and blocks fall off on different schedules from goals and assists (Aging Curves page), so
  should each category age on its own strength of the curve? `tools/research/age_cats.py`, same setup as age_war.py
  (ten seasons, 6,476 pairs of an established skater and his value 1-3 seasons later, theta 0.3): pred = sum_c W_c
  x_c r_c - R - 0.7 R (r - 1), r_c = 1 + kappa_c (r - 1), kappa_c split into growth and decline (20 values), fitted
  on one half of the seasons and scored on the other.
- Worse held out both ways: 5.886 -> 6.045 and 7.512 -> 7.605 (decline only, growth kept: 5.886 -> 6.001, 7.512 ->
  7.559). The fitted strengths don't agree between halves (PIM decline 2.75 vs 0.25, STP 0 vs 1.75, goals' decline
  0 vs 1.5): the category mix of a player's value is too small a share of what happens to him to fit 20 numbers on.
  On the survivors' per-game rates alone every category follows the curve less than fully (kappa 0.25-0.75 mostly),
  which is the survivor bias the value test corrects by counting players who leave as 0. One curve stays.

## Home ice and arena counting: tried and left out (2026-12-12)
Hits, blocks, takeaways and giveaways are counted by each arena's off-ice officials, and home teams do better in
general, so two refinements to the weekly projections were tested on the NHL's per-game team reports
(`python tools/research/venue_factors.py`, 2021-22 to this season; a multiplicative model per team-game: league rate x
what the team records x what its opponents record against it x the arena).
- Arena: through 2023-24 the rink mattered a lot and held from one season to the next: arena factors with a spread
  (SD) of 15-20% for hits, 23-27% for takeaways and 26-33% for giveaways, odd vs even games of a season r 0.82-0.92,
  season to season r 0.5-0.8 (Tampa Bay and Pittsburgh counted ~1.4-1.5x the hits, Los Angeles half the takeaways).
  Fitted on a season's first half, the arena term cut second-half error for hits 8-15%, takeaways 10% and giveaways
  11-16%. From 2024-25 (the NHL's tracking change: takeaways per team-game 7.0 -> 4.8, giveaways 7.3 -> 14.7) the
  arena spread fell to 4-11% with odd/even r -0.3 to +0.2 and the term made predictions 0-3% worse. Blocks and shots
  never had a stable arena effect. So there is no arena term; it only matters for seasons before 2024-25.
- Home ice is steady: home teams record 3.5-5.5% more shots on goal than road teams every season, 1-5% more hits,
  2-5% fewer blocks (the road team shoots less), score 4-11% more goals and win 52-56% of games; takeaways had a 21-24%
  home edge until 2023-24 and none since. A home factor measured on the seasons before cut second-half team-game error
  a little (shots 0.2-1.5% in all four test seasons; hits, blocks, goals, wins in three of four).
- On the weekly matchups (`node tools/research/calib_weeks.js --score --inj --al`, the 70 finished matchups, each
  run with and without the change in engine.js): home ice applied per game in the opponent multipliers (home x (1 + d),
  road x (1 - d), over the team's own average; d shots .022, hits .020, blocks -.017, goals .035, goalie wins .075)
  made the odds slightly worse: log loss 0.5501 -> 0.5524 (optimizer lineups), 0.5933 -> 0.5962 (locked lineups);
  skater part alone 0.5510, goalie part alone 0.5514. A week's home/road mix moves a team's totals by about 1%, less
  than the noise in 70 matchups, and the variance settings were fitted without it. Left out.

## NHL EDGE as a predictor: tried, small (2026-12-12)
- Data: `python tools/research/edge_history.py` (one request per player-season to the same public EDGE summary
  nhl_edge.py reads nightly; every skater with 20+ GP, 2021-22 to 2025-26: 3,553 rows, 0 failures) ->
  tools/research/edge_hist.json.gz (106 KB). EDGE locates about 78% of shots on goal (high-danger 27-29%, mid 28-29%,
  long 21-23%); goals per shot on goal there: high-danger .18-.20, mid .10-.12, long .03-.04, unlocated .05-.06.
- A. Shot locations as the normal shooting %'s prior (instead of the league rate): on top of the tuned weight, 0.2-0.7%
  lower goal error in each half (lambda 0.25-0.5 of the way from the league rate to his location-implied rate). Too small
  for another nightly dependency; not used. The weight itself was the finding (above).
- B. Next season's per-game goals, assists, points, shots and fantasy value, linear by F/D on his Marcel rate, age and
  age^2, then with last season's EDGE (offensive-zone share at even strength, high-danger shots per game, bursts over
  20 mph per game, top speed, hardest shot, miles per game), fitted on one half and scored on the other (players by id
  parity, seasons early/late; 1,446 forward and 719 defense player-seasons). Forwards: 0.4-9% lower error for every
  target in all four halves, but most of it is miles per game, a stand-in for ice time; with TOI in the base model the
  gain is 0-5% (goals 1.015 in one half). One at a time: high-danger shots per game 1-2% (value 0.980), hardest shot
  1.5% for value (D 3%), bursts a little for players 25 and under (correlation with what the base model missed +0.12 to
  +0.16), offensive-zone share and top speed nothing (1.000). Speed did not flag the veterans' decline (30+: r -0.04 to
  +0.04). The projections already come from a third-party projection blended with this season, which uses ice time;
  a 1-3% signal that can only be checked across seasons is not added. The EDGE numbers stay on the player pages as
  context (staging).

## Goalie starts against the opponent: tried, left out (2026-12-12)
- Question: do coaches save their No. 1 goalie for strong opponents (and start the backup against weak ones)? If so, a
  No. 1's expected starts in a week would depend on who his team plays, not only on his share of starts (p.av).
- `python tools/research/goalie_opp_starts.py` (NHL goalie games since 2022-23, cached): for each team game after the
  team's 10th, the No. 1 is the goalie with the most starts in its last 20 games; a logistic fit on logit(his share),
  back-to-back, the opponent's win share so far (20 games of weight at .5) and home ice.
- Raw rates: No. 1 starts vs opponents winning under 45% / over 55% of their games: .533 / .576 (2022-23), .508 / .614,
  .549 / .614, .562 / .584, .605 / .581 (this season so far).
- Fitted on all five seasons: +0.116 ± 0.030 on the log-odds per .1 of opponent win share (about 3 points more starts
  against a .600 team than a .500 team); home +0.21 ± 0.04 (with back-to-backs in the model); back-to-back -1.19.
- Held out one season at a time, the opponent term changed log loss by 0.9981 / 0.9978 / 0.9983 / 1.0007 / 1.0018 of the
  base (2022-23 to 2026-27), home 0.9974 / 1.0004 / 0.9969 / 0.9980 / 0.9997. In a fantasy week that is at most a
  tenth of a start or two. Left out.

## Back-to-backs: tried, left out (2026-12-12)
- `python tools/research/rest_effect.py` (NHL team games 2021-22 to now, team rate x opponent factor taken out):
  relative to games where neither team played the day before, a team in the second game of a back-to-back gets
  shots x0.964, goals x0.916, blocks x1.028, takeaways x0.937, hits x0.997, wins x0.811; against a team on a
  back-to-back: shots x1.040, goals x1.078, blocks x0.971, takeaways x1.050, wins x1.185. Same sign in nearly every
  season (goals 0.85-0.95 own, 1.03-1.13 against).
- Held out one season at a time (`--heldout`, factors from the other seasons, season totals kept), per-game Poisson
  deviance with / without: shots 0.990-0.996 every season, goals 0.994-0.999, blocks 0.997-0.999, takeaways mixed
  (worse in 2024-25 and this season).
- Fantasy matchups this season (shots, goals and blocks per game, goalie shots and goals against the other way,
  folded into the opponent multipliers so season totals don't move): optimizer lineups log loss 0.5504 -> 0.5528,
  Brier 0.1628 -> 0.1637; locked lineups 0.5944 -> 0.5957. Category by category on locked lineups: Pt-D +0.003,
  2G+A +0.002, SOG +0.001, Blk -0.001, GAA -0.001. A back-to-back moves a player's week by about 2%, under the
  noise of 70 matchups. Left out, like home ice ("Home ice and arena counting").

## How sure the season odds are (2026-12-24, staging)
`E.SEASON_NOISE` (engine.js) is how far a team can be from its projection for the rest of the season: each simulated season draws one push
per team that lasts. **0.06, was 0.035.** The Season Sim's played-out season (fx-season.js) and the "medium" of "Run it again" read the same
setting. A single week's odds (`E.simWeek`, `DP.weekSim`) have never used it and don't move. Playoff, title and draft-pick odds do.

- **Our 12 weeks** (`season_sure.py`: every lock's rosters with today's model against every later week). A week's luck runs 1.3x the
  simulation's variance and the lasting part fits a noise of 0.105 (90% 0.060-0.175); without any one team 0.065-0.125, so two teams (one far
  over its projection, one far under) carry much of it. Between a lock and a week's own lock a team's expected points move 0.6 a week two weeks
  ahead and 1.2 eight weeks ahead, about half of it rosters.
- **Practice leagues** (`practice_leagues.py`, 120 leagues, five past seasons and this one). Without roster moves 0.035 is best and
  0.06 is worse (that was the first test, and why it stayed at 0.035 on December 23). But rosters do change. With swaps set so that expected points move as much as
  they did in our league (3.5 a week, up to the trade deadline; not fitted on the odds), 0.06 is best, whichever season is held out:

| 0.06 against 0.035 (90% range, below 0 is better) | Log loss | Brier |
|---|---|---|
| Practice: who finishes ahead of whom, 6 of 6 seasons better | -0.0087 (-0.0126 to -0.0051) | -0.0013 (-0.0020 to -0.0006) |
| Practice: a top-8 place, 4 of 6 seasons better | -0.0101 (-0.0177 to -0.0034) | -0.0015 (-0.0030 to -0.0002) |
| Practice: each later week's matchups | -0.0016 (-0.0023 to -0.0008) | -0.0005 (-0.0008 to -0.0002) |
| Our weeks (not used to choose): who finishes ahead of whom | -0.037 (-0.070 to -0.008) | -0.0063 (-0.0116 to -0.0007) |
| Our weeks: a top-8 place after week 12 | -0.024 (-0.064 to +0.013) | -0.0075 (-0.018 to +0.002) |
| Our weeks: each later week's matchups | +0.001 (-0.005 to +0.006) | 0.000 (-0.002 to +0.002) |

- What came true in practice when the odds of a top-8 place said 12 / 30 / 50 / 70 / 88 / 99%: with 0.035 19 / 34 / 50 / 68 / 84 / 97%, with 0.06
  15 / 29 / 48 / 71 / 88 / 98%. Finishes inside the simulation's middle 80%: 72% and 82%.
- **A size that follows the weeks left: no.** The fitted size hardly moves (0.062 before week 1, 0.055 after week 12, 0.047 after week 20: what is known
  better by then is made up for by what can still change), and a size per number of weeks played did no better on held-out seasons (-0.0086 against
  -0.0087; top-8 place -0.0070 against -0.0089).
- Our own weeks alone would ask for 0.10. On practice leagues that is worse than 0.06, and it rests on 14 teams. Look again when the regular season
  is over: steps at the top of `season_sure.py`, about 15 minutes.

## Speed on a phone, second round (2026-12-23)
The simulations had become slower on staging than on the live site (the stakes are re-decided exactly there), and some pages held up the screen for half a second
on a phone. Processor time in ms, old and new in turns in one process (15 pairs, medians) or one browser, a fresh load each time; a slow phone takes about four times these. "Longest" = the longest
single piece of work after the tap: the screen doesn't answer meanwhile.

| Engine | Before | After | What it was |
|---|---|---|---|
| 300 seasons with the stakes | 120 ±11 | 54 ±1 | numbers kept in closures (stored anew at every draw), a new array for every team-week and score, the whole bracket played again for every changed seed |
| 300 seasons without (a trade, a scenario) | 55 ±2 | 28 ±1 | the same |
| One matchup's live odds | 7.4 ±1.1 | 4.0 ±0.4 | what doesn't change from draw to draw worked out in every draw |
| 100 roster what-ifs (`E.useValue`) | 48 ±2 | 17 ±1 | a player's week added up again for every lineup of every roster tried; ids as object keys |
| `E.init` | 106 ±20 | 73 ±15 | the same |
| The league's lens, first time in a visit | 69 ±4 | 47 ±10 | a player's seasons weighed again for each of 900 lenses |

| Page (phone width) | All the work, before | after | Longest, before | after |
|---|---|---|---|---|
| Playoff Race | 1104 ±58 | 472 ±49 | 107 ±9 | 42 ±2 |
| Playoff Bracket, "Run it again" | 466 ±12 | 244 ±22 | 40 ±1 | 39 ±2 |
| Trade Machine, a deal opened | 174 ±9 | 114 ±12 | 130 ±12 | 44 ±7 |
| ... its playoff odds before/after | 371 ±24 | 195 ±23 | 40 ±0 | 41 ±1 |
| Trade Finder, the search | 1704 ±17 | 800 ±48 | 45 ±6 | 40 ±1 |
| Pickup Planner | 197 ±18 | 173 ±20 | 69 ±8 | 31 ±5 |
| Free Agents | 499 ±39 | 291 ±15 | 41 ±3 | 38 ±1 |
| Trade Value Chart | 787 ±83 | 434 ±37 | 46 ±7 | 36 ±2 |
| Power rankings | 818 ±16 | 400 ±6 | 49 ±5 | 45 ±5 |
| The Weekly | 346 ±28 | 222 ±17 | 51 ±6 | 41 ±5 |
| Dashboard | 214 ±6 | 147 ±7 | 72 ±2 | 55 ±3 |
| Team Hub | 129 ±5 | 114 ±3 | 62 ±5 | 58 ±2 |
| My Page | 89 ±11 | 82 ±6 | 45 ±6 | 34 ±2 |

The first, third, sixth and last from 15 pairs, the others from 6. The text of every one of these pages is the same as before, letter for letter (but for the seconds "Run it again" says it took).
Without the engine's part (15 pairs, the engine the same on both sides), what drawing the page first did to the longest piece: Playoff Race 59 ±5 to 40 ±1, a deal opened 67 ±5 to 34 ±4,
Pickup Planner 52 ±14 to 26 ±5, My Page 38 ±4 to 30 ±1; the work itself stayed the same, within the noise, but for My Page's (74 ±6 to 63 ±2).

How it hangs together, for whoever changes it:
- **The random numbers stay in their order.** `stream`, `normals`, `drawWeek` and `weekScore` (engine.js) draw what `E.rng`, `E.normalSampler` and `E.catZ` would, a row at a time.
  `tools/presim.js --check` and check_season.js fail when a draw moves.
- **`WEEK[number of the player]`** (`weekOf`) keeps his games, his share of the team's totals and his value for every week. It is dropped when anything it comes from is another
  object or number (his rates, share of games, injury, NHL team, the schedule, the category weights, `E.version`). Something new that `skaterPart`, `E.games` or `weeklyValue` reads
  has to be added to that list. The number comes from his id, so a page's changed copy of a player shares it and the entry is worked out again when the two take turns.
- **`MARK`** says who has a place in the lineup being made. `benchOf` reads it, so whoever calls it puts the starters in first (`take`, as `E.toSet` does for the lineup as set). That second
  caller was missed at first: a starter stood on the bench, and only after thousands of other lineups. Compare old and new in one process that has done other work too.
- **`DP.getSim(cb)`** runs the season in slices when the nightly simulation doesn't fit, once for all who ask; after a move `live.js` waits for it before it draws the page again.
  `E.baseSim()` still answers at once and runs in one piece: only for what can't wait.
- **`DP.warmOdds(then, alive)`** before anything that wants all of a week's live odds (`DP.stakes`). **`U.hold()`** marks a page as waiting for something, so it isn't kept half done for Back.
- `U.inTurns` runs its first slice at once. Called while a page is being drawn, that slice belongs to the first draw: put it in a `setTimeout`.
- A search for ten ids in one selector (`#a, #b, …`) reads the whole page (0.1 to 0.2 ms); `getElementById` ten times doesn't. The ‹ › buttons (step.js) did it after every change on a page:
  a few ms, too little to see in a page's total.

Tried or looked at, and left:
- One small object per player and week for what is kept: `E.init` got no faster, the memory clean-up ate it. One array per player did.
- Not done: keeping the opponent's side of a what-if (about 3% of one, by the profile), and reusing a team's week when its starters stay the same (not measured). Each is one more thing that can go stale.
- Reusing the projection `E.init` made in `E.prospectPool` (it makes each prospect's a second time): the same numbers, 45 to 33 ms the first time in Node, nothing on
  the Dashboard (15 pairs: work 157 ±8 to 157 ±11, longest 68 ±4 to 73 ±6), where the function has already been run hundreds of times by then. Taken out again.
- The Dashboard's first draw was still one piece (about 70 ms on December 24, 0.3 s on a slow phone), most of it the World Juniors line and "Best pickup". Done the same day: "The Dashboard's first look".
- `E.init` still makes 36 MB of small objects (season totals and values against replacement, twice a player); a fifth of its time is cleaning up.
- The Trade Finder is now mostly the 1,500 seasons for each deal it shows, in slices; only fewer seasons would make it quicker.

## Trades and League: pages that joined (2026-12-24, staging)
How the buttons work: "One page, one row of buttons". What is particular to these pages:
- **Trade Values** = Values, What moved (`#/movers`, it was Market Movers), Past trades (`#/history`). The table "Everyone" went: `values` has the change of the last 30 days, in percent
  because the page's scale is 0-100 and depends on the lens (`DP.moverRow(id, 3)`, the same change the player's card gives in points). It comes with data/values.js, asked for after the table is drawn.
- **Standings** = Table, This week's race (`#/race`), Playoff odds (`#/playoffs`). "What if these teams win?" is a closed card that simulates only once it is opened: a check that reads it has
  to open it first (`agree_check.js` does).
- **Power Rankings** = Ranking, This year or later (`#/windows`, it was Contention Windows).
- **League History** = This season (`#/records?view=review`), Records (`#/records`), Rivalries, Report cards. `pages-records.js` draws only what is open: the season, or the kind of record picked in
  its list (`view=teams`, `days`, `runs`, `players`, `past`: the addresses its buttons had). `view=badges` opens the closed card on "This season" (`DP.MOVED_PART`).
- **Rivalries**: who has whose number, with every pair, is a closed card above the two teams (`view=all` opens it). The pair's card says which season its meetings start
  with (`DP.sy(0)`, and where the seasons before it are once there are some) and what all-play is. The search opens a pair: "bethesda rivalry" (`chat()` in jump.js).
- **Past trades** can be one season's and the biggest first (`season=`, `sort=big`: by what all sides got, today's values).
- **Where a team ranks in a category** has two bases, and each place says which: the weeks still to come (`DP.teamSummary().rank`, the same as `E.catStrength('proj')`: Team Hub,
  Trade Deadline, Free Agents, the finder's categories, and Category Insights and the two teams side by side unless you pick something else: `DP.catMode()`)
  and so far. Category Insights used to open with both weighed together: a team's goals, 2nd so far and 8th from here on, were its strength there and a weakness
  everywhere else (66 of the 210 verdicts differed in week 13). Until December 24 `teamSummary` counted all 24 weeks, the played ones
  too, against what those pages said: a team was 11th in SV% in the Trade Finder and 8th on Category Insights' "Rest of season".

## This Week and Players: fewer pages (2026-12-24, staging)

Notes above and below still say the names the pages had. What each is now (the routes haven't changed, how a join works:
"One page, one row of buttons"):

| In the notes | In the menu | Button | Route |
|---|---|---|---|
| Weekly Calendar | Schedule (This Week) | My week | `calendar` |
| Schedule Tools | Schedule | NHL games, Goalies, Opponents | `schedule`, `?tab=goalie`, `?tab=opp` |
| Season Grid | Schedule | The league's season | `fixtures` |
| Pickup Planner | Free Agents (This Week) | For next week | `pickup` |
| Free Agents, Free-Agent Finder | Free Agents | For good | `fa` |
| Players, Player Rater, Compare | Players | All players, Best so far, Compare | `players`, `rater`, `compare` |
| Hot & Cold, Buy Low / Sell High, Breakout Watch | Buy or Sell (Players) | Hot & cold, Buy low, sell high, Breakouts | `form`, `luck`, `breakout` |
| Injuries & Depth, Lines & Ice Time | Injuries & Lines (Players) | Injuries, Line changes, Ice time | `injuries`, `lines?view=moves`, `lines?view=ice` |

- One row of buttons: what these pages switched with buttons of their own is a list box now, `ui.choice(id, label, [[value, text]],
  value)`: the season grid's order (`#fx-sort`), the opponents' weeks (`#op-span`), the line changes' days (`#ln-days`), the
  columns of Players (`#pl-view`), the seasons of Compare (`#c-span`), totals or per game on Best so far (`#rt-per`), skaters or
  goalies on Hot & cold (`#fm-k`) and Buy low, sell high (`#lk-k`; its old "Show" is "Signal").
- Free Agents opens on "For next week" while a lineup lock is still to come this season (`E.lockWeek()`), then on "For good".
- Gone from these pages: "Do streaks carry on?" (a sentence in Hot & cold), "Ahead of the development curve" (Breakouts), "Free
  agents moving up" (line changes), "Plays like" (a player's page; `DP.similarPlayers` stays for Compare's "Like …" buttons).

## New notes, not sorted yet

(Add a note here: `## What it is about (date)`, then what the next maintainer has to know.)

## One page, one row of buttons (2026-12-24, staging)

Pages that answer the same question are one page in the menu. Nothing moves for that: each keeps its file, its `render()`
and its address, and only the one that is open runs. The page is one entry in `HUBS` (app.js), with its buttons:

    ['Free agents', [['pickup', 'For next week'], ['fa', 'For good', function () { return !lockToCome(); }]], 'Free Agents']

- `[tab, buttons, name in the menu]`; a button is `[address, what it says, when()]`. An address can be a view of a page
  (`schedule?tab=goalie`). `when()`: true while this is the button the menu opens; otherwise the first one.
- `DP.JOINED` lists these pages. The menu shows each once, the tabs too, and `famTabs` draws the buttons (`.subtabs`), the
  same row for every part. The button that is on is the one that names most of what the address has (`button()`).
- Heading: `'<h1>' + DP.pageHead('fa') + '</h1>'` (the name in the menu, and its picture). `DP.viewName(route, q)` is the
  long name, "Free Agents: for good": the window's title, favorites, the choices in Settings, the search.
- In a text, `DP.pageName(route)` is the name in the menu, `DP.pageFront(route)` the address the menu opens, and
  `DP.pageNames(route)` every name it may go by (the league guide is checked against it).
- `PAGES` keeps the name a part had as a page of its own. It ends up in `DP.PAGE_WAS`: the search finds the part by it, and
  Start Here lists it under "Where did it go?". `DP.MOVED` is only for a page whose address is gone.
- One row, never two: `ui.views()` draws no buttons when the page's `view=` is in the row (`DP.inRow('view')`), and goes by the
  address then, not by the view kept on the device. A page with tabs of its own asks `DP.inRow('tab')` the same way. A card in
  a view that isn't open (`?at=`) still opens it, and the address and the row follow.
- Buttons that don't fit on a phone (Schedule, League History, Rules & Methods at 360 px): an arrow at the end of the row says there are more and
  brings them (`.famnext`, shown while the row has `more-r`). It is for fingers only: the keyboard and a screen reader have the buttons.
- `DP.inSeason(route)` takes a part out of the row and the menu while it has nothing to say; `DP.MENU_WHEN[route]` is the
  place for another reason ("My Page" once there is one), `DP.menuDraw()` draws the menu again when that changes.
- To take a join back: the entry in `HUBS` becomes `[tab, [route]]` entries again, and the headings follow by themselves.
- On a phone a row that doesn't fit fades at the side where it goes on (`rowFade()` in app.js: `.more-l`, `.more-r`) and has an arrow at its end that brings the next buttons (`.famnext`). A page's own row
  gets the same from `ui.moreRow(row)`: `ui.views()`, the Offseason Planner, Draft day, the chips of a player's page. A choice of a few (`.seg`) should fit 360 px: short labels; when it doesn't, it fades.
- Test: `node tools/test/joined_check.js [page]` goes through every button on a desk and a phone, and taps the arrows at 360 px. `look_check.js` names a row that goes on without saying so.

## The league's year (2026-12-24, staging)

`DP.leagueYear()` in league-notes.js: every step of a season with its day, what is due and the page for it, drawn on top of Start
Here (`#/tour?at=league-year`); `DP.nextLeagueDate()` is the line about the next one on the Dashboard. The days come from
`E.weeks`, `E.RULES.tradeDeadline`, the World Juniors file and `dates` in config/league.json. A date there with "calls" (or ELC, RFA),
"auction" or "draft" in its name is the day of that step, the next one still to come if there are several; every other date gets a line
of its own. Without one the step says "no date set yet". Tests: check_season.js "The league's year".

## How many taps a job takes (2026-12-23, staging)
Sixteen jobs of a normal week, done by a script on a 390 px phone with the published version, from the Dashboard with a team picked: seven for a
contender (C), six for a rebuilding team (R), three for somebody who looks in once a week (W). A screen is what fits between the header and the
bottom bar. "Before" is the version of December 23, 20:19 UTC (5b91351b); "after" was counted on the 24th, on top of the shorter pages of that night.

| Job | Taps, before → after | Screens scrolled, before → after | |
|---|---|---|---|
| C: my score, and what is still open this week | 1 → 1 | 1.4 → 0.3 | |
| C: next week's lineup from the suggestion, on to Fantrax | 1 → 1 | 0.9 → 0.1 | |
| C: two free agents beside the player I'd drop | 17 → 10 | 1.2 → 0 | |
| C: best pickup for next week, and who makes room | 1 → 1 | 1.6 → 0.8 | |
| C: is this offer from the chat good for me? | 2 → 2 (23 letters typed) | 0 → 0 | same |
| C: a trade with the team I dealt with last time | 7 → 5 | 0 → 0 | |
| C: next week's opponent, category by category | 1 → 1 | 1.2 → 0.4 | |
| R: how my prospects did last week | 4 → 2 | 0 → 0 | |
| R: what a player costs over the next seasons | 3 → 3 (5 letters typed) | 2.6 → 0 | |
| R: who would trade for my veteran | 4 → 4 | 1.2 → 0.7 | |
| R: who on my team is hot or cold | 3 → 3 | 1.9 → 0.2 | |
| R: follow a player, and look at the list | 4 → 4 (5 letters typed) | 0 → 0 | same |
| R: my watchlist, a week later | 3 → 3 | 0 → 0 | same |
| W: what changed since I last looked | 0 → 0 | 2.0 → 1.1 | |
| W: last week, my result | 1 → 1 | 0.9 → 0.8 | the shorter pages |
| W: who is hurt on my team, and until when | 3 → 3 | 0 → 0; sideways twice → once | |

- Counted a third time on December 24, with the joined pages (base1 at 4181e132 and the two changes named here). Fewer: the two free agents
  **10 → 4 taps, 0.3 screens**: "Free Agents, For next week" has a link that puts the best two and the one who would go side by side (`#pk-cmp`), so nobody has to
  collect them. Picked by hand from "For good" it is 11 now, one more than before, for the button. Who is hurt: no sideways swipe any more. A little further down: the best pickup 0.8 → 0.9,
  what changed since the last visit 1.1 → 1.2 (longer lines on the Dashboard), who would trade for my veteran 0.7 → 0.8 (the Team Hub's roster). Everything else as in the table.
- Counted in between, before the shorter pages: 0.5 for the score, 0.6 for the lineup, 0.2 for the two free agents, 0.5 for the opponent and 1.2 for
  what changed. The rest of those five is the shorter pages' doing; no card that starts closed on a phone costs one of these jobs a tap.
- The two versions were not walked by the identical script: where a new way was made (the message after "+ Compare", the salary in the quick view,
  "vs <team>" on the Dashboard), the "after" run takes it. Somebody who goes the old way still needs what they needed before.
- "Two free agents beside the player I'd drop" is 10 taps when the player is one of the four suggested; anybody else has to be typed or starred first.
- Waiting was measured too, and says nothing: the same job on the same version took from 1.1 to 1.5 s or from 1.7 to 4.9 s, depending on what else
  the machine was doing.
- **Free Agents has no list before it has an order** (pages-players.js). The table was drawn before the fits were worked out, in the order the data
  file has them, and drawn again: 1.4 to 5 s on a slowed phone with the wrong five names on top, and a tap in that moment was lost. The rows are out
  of sight (`.fa-wait`) until the fits are in, somebody searches, filters or sorts, or 8 s have passed. `DP._faFits` keeps the fits for a
  team, the data (`E.version`), the next lock and the categories given up. How it was found: the script's own tap missed, twice; a longer wait
  for the tap didn't help, because the name it was going to press had been replaced.
- **Kept, and how to get back.** `tradeWith` (the team of the last deal in the Trade Machine; Clear forgets it) and `radarShow` (whose prospects on the
  Radar's Stock watch and News; "All prospects" is a choice like the others). An address that names a team or a group wins over both. They are in
  `DP.SETUP`, so they travel with a setup and go with "Back to normal". On staging "forget" stores the normal value: a deleted key would fall back to
  the live site's.
- **On a phone, a table's box is narrower than the window.** The first try at the injury table made the owner a badge and was checked against the window's
  width: it passed while "Return" was cut off, as one long status ("Game-time decision") on the first page widens the column. Now the status is the
  short word there (`ui.injWord`), and part 5 of `flows_check.js` puts the long one on the page and measures against the box.

## The change to a new season (2026-12-23)
- `check_setup()` (tools/build_data.py) runs first, on the settings and the files alone: folder, exports, contract sheet, schedule (every team once a week,
  dates in the season), cap, deadline, pick years, playoff weeks, team names. Anything missing ends the build with one sentence naming all of it, before a file in
  data/ is touched; `nightly_health.py` puts that sentence in the note and the email.
- Trades, league drafts, old team names and used picks of earlier seasons are read from their own `raw/<season>/league/` folders (`league_files`, `earlier`
  in tools/team_names.py), so nothing is copied forward. A summer's draft can be the Draft day tab's CSV.
- data/weeks/dNN.js of a season that is over goes with the first build of the next one: the gate took the opening week's small file for a broken one and
  held back every nightly from the first game on.
- The nightly checks that need games played (`YOUNG` in nightly_health.py) wait until `EARLY` = 4 weeks are finished.
- Files the season before left behind (score.json on `live-data`, data/mp.js, edge.js, nhlteams.js, wjc.json) are told apart by their own season or dates and not shown.
- The draft board: Tankathon goes on showing the class just drafted for some weeks. `tankathon()` compares the median birth month with the class
  the season needs and keeps out another one; until ours is up the board carries `"ranked": false` and the pages show our own early order (`pre`).
- **A contract sheet without the auction** (2026-12-24). A new season's sheet with no contract won at that summer's auction (`auction_deals()`: BID, a team, signed in the
  season's first year, as the price model counts) stops the build; when 95% of its rows are the season before's it is named as that sheet saved again. With 1 to 27 the
  build goes on with `meta.fewSales` = [n, 28], shown by `DP.fewSales()` on Commissioner Checks and Data & Updates. The limit is two a team (`MIN_SALES`, `E.minSales()`): under
  half of the only normal summer on file (62 sales in 2026), and where the price line stops meaning much. Drawing n of those 62 sales at random (with repeats) 4,000 times and fitting the
  line again, 90% of the draws land within 0.67 to 1.33 of the full line with 28 sales, 0.48 to 1.52 with 12.
  The sheet is read whatever kind of cells it was saved with (`cell()`, `year_cell()`): numbers and years kept as text count as numbers, a day under Contract Signed as its year.
- **The price line with too few sales.** `calibrateAuction()` counts the sheet's and Fantrax's sales. Under `E.minSales()` it doesn't fit them (12 minimum-price sales made every player $1.0M) but
  goes on with `meta.lastAuction`: the line filed under `"auction"` in the last season's book (raw/seasons/, `priceLine()` in tools/season_book.js: summer `y`, `k`, the spread, that
  summer's cap space and value on the market), scaled to the new summer's space and supply like any other. `E.auctionOff()` says which auction the prices go by. With no line on file
  `E.auction.none` is set, `E.auctionPrice()` returns null and the pages say there are no price estimates yet.
- Checked by `tools/test/check_newseason.js` (with `newseason_kit.js`, a scratch copy moved on by a season: the numbers in it are 2026-27's under next season's names).
- Files for spreadsheets (2026-12-24): `tools/sheet_feeds.js` writes sheet/*.csv into the site while it's put together (`tools/assemble_site.sh`), from the
  same data files and engine as the pages; nothing is committed. Rules: a column keeps its place and name (new ones at the end), and no MoneyPuck numbers.
  Each deploy starts from an empty folder, so a file that isn't written is gone from its address: a table with nothing in it yet (skaters and goalies before
  a season's first game) gets its header row, and one with a fault is left out alone, with a warning on the run. The page's list is `DP.SHEETS` (pages-about.js). "Only my team" uses FILTER, not QUERY: QUERY
  gives each column one type and empties "UFA" among the salaries. Google's own help says an import looks for updates every hour while the document is
  open and that an editor has to press "Allow access" once ([Import functions](https://support.google.com/docs/answer/12188454)). The formulas haven't been tried in a real sheet yet: the addresses exist from the switch on.
  Checked by `tools/test/check_sheetfeeds.js`: salaries and dead cap add up to each team's cap, the weeks to the standings.
- Auction, money for one of two maxes (2026-12-24): `settings.outbid`. 'same' (the default): after a bid, the player just bid on settles before the others
  (`resolveAll(…, just)`), so the team that led him answers there with its own max before the money the bid set free goes to its max on another player.
  'clock': the player whose clock ends first, as before; an auction whose settings lack the key keeps that, so older records play back the same. Only a typed
  bid needs it: when a max takes the lead, the old leader's max has already answered as high as its money goes.
  Why a max doesn't answer is said in one set of words, `A.maxHeld()`: on the card ("waiting"), in the pop-up and in the alert with the room closed.
- Auction, the minimum kept for open spots (2026-12-24): a team leading its hometown player for less than the minimum bid ($1.0M costs $0.9M) could spend the
  other $0.1M, be outbid on him, and then miss $0.1M for its last open spot. `A.room().low` is that gap, kept by `capInfo` until he's won. Found by
  `check_auction_mocks.js --table 20 --seed 101` (3 of 380 auctions); the one-a-setup run never met it, so run the table after any change to the money rules (about 2 minutes).

## Notice, rule changes and the league's dates (2026-12-24, staging)
`notice`, `ruleChanges` and `dates` in config/league.json are read by `tools/league_notes.py`, never by the page itself: what can't be used is left out or cut, each time with a sentence in
`DP.meta.setNotes` (Commissioner Checks, and a warning in the GitHub run), and nothing there can stop a build. They are in `DP.meta` only when there is something in them, so the pages
(`assets/js/league-notes.js`) have to work without. How to fill them in: docs/COMMISSIONER.md.
- A day in `until` counts to its end in Eastern time. "Hide" keeps the text itself on the device (dp_noticeOff), so a new text shows again.
- A date's event id in the feeds is its name, not its place in the list: a date that moves takes the event in people's calendars along, a renamed one is a new event.
- An empty `dates` writes the same feeds to the letter (`check_gate.js`, which also puts feeds with odd names in them through the gate). The rest: `quick_check.js notes`, `check_newseason.js`.
- The day before a date `doDates()` in tools/alerts.js writes to `<ntfyPrefix>-dates`, a topic of its own that the Alerts page names only while there are dates. The window is 9 AM to 8 PM
  Eastern because ntfy.sh keeps 12 hours of messages, which is how a run knows that an earlier one has sent it. Test: `check_alerts.js`.
- Not in `ruleChanges` because the repository has no sure date, or no decision of the commissioner's: the 2026 auction bands, the ELC price list, the RFA formulas, the hometown discount and
  the goalie minimum's categories.

## New to this team? (2026-12-24, staging)
A closed card under the roster in the Team Hub's Roster view (`assets/js/pages-newteam.js`, `#/team/<team>?at=tj-new`), for somebody who takes a team over. It works nothing out: each number is what the
function behind its own page gives, and `hub_check.js` compares them for all 14 teams. A new line there should come from such a function too. The Team Hub's list of contract calls is
`DP.callNames()` now, used by both.

## Make room, Call him up or keep him down, Your picks (2026-12-24, staging)
Three cards that answer a question other pages only raised. None of them has a number of its own: they put functions together that exist.
- **Make room** (`assets/js/pages-makeroom.js`, a view of Contracts & Cap: `#/cap?view=room&need=5&for=back`, for = back / now / 1 / 2). `DP.makeRoom.steps()` lists every single move that frees
  salary in a season, `deal()` the one trade worth naming for a player, `pick()` puts them in order (single moves, pairs, else a set). Cost = dynasty value lost (`E.dropCost`) or category wins the
  lineups lose (`E.gain`), whichever is more: counting only dynasty value put trades first that cost two category wins. A page that says "clear X first" links to it with `DP.makeRoom.href(team, short)`.
- **Call him up or keep him down** (`assets/js/pages-callup.js`, on top of the Graduation list). The verdict for the next lock is `DP.lineupChk()`'s, never a second opinion; `DP.callUp.KEEP` (half of
  the weeks left) is the one limit set by hand, for players about to graduate while they are up.
- **Your picks** (`assets/js/pages-yourpicks.js`, on top of the Draft Center's class). `DP.mockProjection()` keeps each prospect's slots in its 300 drafts now (`by[key].at`, sorted), so the share still
  there at any pick is a count and needs no run of its own.
- **Checks**: `check_season.js` (every move against `E.teamCap`, every trade against `E.tradeUse`, all teams and seasons), `check_draft.js`, `makeroom_check.js` (in a browser).

## Prospects, the Draft Center, Contracts & Cap and the Team Hub after the cuts (2026-12-24, staging)
- **Prospects** is the Prospect Radar and Prospects & MNR in one row of buttons (HUBS): Stock watch, Rankings, News and Watchlist are `pages-radar.js` (`radar`, `?tab=`), Graduation and Teams
  `pages-prospects.js` (`prospects`, `?tab=pipes`). Neither draws tabs of its own. The name "Radar" is gone from the pages; the code, the data file and the addresses keep it. `prospects?tab=rank` goes to
  `radar?tab=rank` (`DP.MOVED_PART`).
- **Draft Center**: five buttons in the row (HUBS). "Past drafts" holds our own drafts (`?tab=league&d=<year>`) and the NHL's last one (`&d=nhl`), "Later classes" the two after the next (`?tab=later&y=<year>`),
  each with a choice on top. No button's address names a year; the old ones (`c27`, `nhl26`, `b2028`) go to these (`DP.MOVED_PART.draft`). Mock Draft has a place of its own in the menu while it is in season, so the Draft Center has one row of buttons.
- **Contracts & Cap**: the chart "Salary vs value" is gone with `C.scatter` (Players has the best and the toughest contracts); the contract option calculator is a closed card. A graduate worth a little less
  than his ELC reads "Sign ELC, a close call": every cap number counts him as signed, and "Borderline" said something else.
- **Team Hub**: the odds chart in "Season so far" is gone (the Playoff Picture has it). New at the end of Roster, closed: what age does to the team's players of 27 and older (`DP.agingCard()`, `#tj-age`),
  the same rows as on Aging Curves (`DP.agingVets()`), fetched when it is opened.

## Guides as PDFs: when a build stops (2026-12-24)

- Every guide's build ends in `tools/guide/pdf.js`. It writes nothing and stops with an error when text, a picture or a box on a page (`section.page`) reaches below the top of
  the page's foot line (`.foot`) or past its right edge, or when a picture didn't load. It names the page, how far, and what. Cut words or crop a picture; the type size stays.
- An SVG made by `DP.qr()` has no `xmlns`, so it shows inline but not as `<img src>`. The commissioner's PDF puts it in the page.
- The PDF for the commissioner counts its questions from 1. The number in `AUCTION_DECISIONS.md` is `data-decision` in `auction_commissioner.html`, and that document's second column has the
  PDF's number: `check_docs.js` compares the two lists.

## Names after the joining: What's new, "Where did it go?" and first sentences (2026-12-24, staging)

- What's new keeps its older entries as they were written. `DP.sayNow` (pages-tour.js) puts what a page is called today behind
  the first mention of its old name, "Punt Planner (gone now)", from `WENT` and `DP.PAGE_WAS`, so a page renamed later needs its
  old name in one of the two and nothing else. New entries say the names of the menu.
- `DP.nameAt(link)`: what an address opens is called, button included ("Injuries & Lines: ice time"). Use it wherever a link's
  words come from its address; `DP.pageInfo(route)[2]` is the name of the page's file and says the wrong button for a view.
- The buttons of one row share the page's title, so the first sentence under it (`.sub`) is what tells them apart: each
  button has its own, and on a phone only its first two lines show.

## Fifteen errands in the shorter menu (2026-12-24, staging)
Somebody who had never seen the site did fifteen errands on a phone as one of the teams. What came of it on the pages of This Week, Players and the tiles:
- **A call-up's two numbers** (+0.19 on the Dashboard, +0.12 on "Call him up or keep him down?") answer two questions, so each now says which: "vs the lineup set now" is the
  whole change next to the starters in Fantrax (`DP.lineupGain`), "vs the best lineup without him" is what he alone adds (`DP.callUp.week`): somebody already on the Active + Bench
  would have brought part of the change. His card has both. All 14 teams are compared in check_season.js.
- **Tiles are links** (`DP.statTile(…, href)`, `DP.tileTo(which, team)`): each opens the page behind its number. A tile is one link, so nothing inside it may be a link of its own (the 30-day lines were).
  The number has to stand there, in the team's own line, column or box, on a phone's first screen: `node tools/test/tiles_check.js` reads all of them off the pages for the 14 teams (45 s;
  `--at=` another day of the season). A new tile on the Dashboard or the Team Hub is in it by itself. Standings and Playoff odds start with the team's line (`DP.oddsLine`), "Roster by slot"
  with what its starters add up to (`DP.starterSum`, the same lineup as the tile's: `DP.bestWeek`).
  `DP.capTile(team)` is the cap tile of the Dashboard and the Team Hub: the space today and, when it differs, with the IR players back (`E.capWithIR`). It opens Contracts & Cap, or
  Make room when they wouldn't fit.
- **Players has one list, "Show"**: the ready-made orders (`?first=`) and the views (`?view=`) in one, instead of a second list behind Filters on a phone. Best and toughest contracts
  have salary, worth and surplus beside the name there (`o.ph` of `DP.rosterTable`) and the owner under it. With that `ui.table` has no `extra` any more.
- **Draft Picks**: your own card has each pick's worth and "Who might be there" (`DP.picksSummary(team, true)`).
- **Offseason, who is leaving**: each with what it would cost to win him back, the hometown discount taken off where this team has it.
- **Lock reminders**: the page said "about 3 hours before". They go out on the first run of the alert job in the 8 hours before a lock (`doLock` in tools/alerts.js), so it says that now. The calendar's
  own reminder is the one at `lockReminderHours`.
- **The league's year**: "next" stands on the first date still to come, whatever it is (it left out the weekly lock and the World Juniors, so it stood on the third line). The Dashboard's line
  still names the next one something is due on (`DP.nextLeagueDate`).

## One thing, one answer (2026-12-24, staging)
A dynasty veteran read the site from the screen as two teams and found the same thing said two ways on two pages. Each has one helper now; a page that says it goes through the helper,
and the `oneway` part of quick_check.js reads the pages of all 14 teams against each other:
- **The best lineup for a week**: `DP.weekLu(t, wi, out)`. For the week still to set it is the lineup check's (`DP.lineupChk(t, wi).opt`, the Team Hub's), IR and Minors players only where activating
  them pays and fits; Weekly Matchup had started a goalie in an IR slot on the season projection's lineup (`E.baseline`). Later weeks still use `E.baseline`, as the season odds do.
- **What is left with IR back**: `E.capWithIR` and `DP.irBackNote`; after a pickup's moves `DP.roomIR`; the week it takes a team over the cap `DP.irBackOver` ("What needs me today", four weeks ahead).
- **A strong or weak category**: the rest of the season (`DP.catMode()`, `DP.weakCats`).
- **The last day to send a graduating player down**: the lock of the week he gets there in, `DP.lockDay(week)`.
- **Cheaper to win back at the auction**: `DP.cheaperBack(p, price, team)`, for an ELC, a re-signing and the ELC year alike.
- **Luck** is the schedule's (Power Rankings). The report card's number is "Vs projections".

## Odds of a night on which Fantrax is a week behind (2026-12-24)

The odds history (data/values.js, `odds`) takes the season sim of each night's last build. From December 16 to 22, 2026 Fantrax gave no answer, so on
December 21 its table ended with week 11 although week 12 was over, and the sim played week 12 again from its projection: Wags8210, who had lost it
3-10-2, stood at 54% between two nights at 42%. The Weekly and the Power Rankings compare exactly that night (`DP.oddsBetween`, the first one
after the week). `bookLate()` in tools/value_history.js now adds such weeks as the site scored them before the night's sim, up to the last but one regular
week (the final seeds come from Fantrax's table). The pages themselves still say it in words while it lasts (`DP.midWeekNote`) and show the odds with the
week's result beside them. Checked in check_why.js.

## Availability in the first days of a week (2026-12-24)

`availability()` weighs the weeks by age (each one half of the next for skaters). The week in progress counted as a whole week from its first day, also for
teams that hadn't played in it, so every Tuesday morning the evidence of some 20% of the skaters moved by 0.05 or more without a game: Victor Eklund's
value went 16.6 -> 7.7 -> 13.8 on December 14-16, and The Weekly's "Prospect of the week", the Risers and the League Feed told it as news. The week in
progress now ages the earlier ones by the share of the team's games played in it. Tested on every morning from October 20 to December 16, his games over
the next 7 days, players on the injury report left out: squared error 8% lower on Tuesdays (0.549 -> 0.504), 4% on Wednesdays, level from Friday to Monday,
2% over all days; goalies 0.1%. A finished week weighs what it did. The nights on file before this (data/values.js) keep their bumps until the 7- and
30-day windows have passed them.

## The auction room on a slow phone (2026-12-24, staging)
`auction_soak.js` had a red mark now and then on GitHub: the slowed phone's page stood still for over 200 ms more than five times. Measured with one recorded auction (the soak's own, 1,042
changes as one team was sent them) played to each version in turn, the same change to every copy before the next one. Processor time in ms for each change, the median of 60 from the busiest part
(± the median distance from it), on a machine that was busy with other work:

| | December 24, 03:15 (81764a8f) | 04:11 (a71634d6) | before this | now |
| --- | --- | --- | --- | --- |
| a phone, the players | 48 ±7 | 52 ±10 | 40 to 51 ±3 to 10 | 14 to 21 ±2 to 4 |
| a phone, Nominate / My team / Chat | | | 15 ±3 / 13 to 15 ±3 / 21 to 22 ±3 | 6 ±1 / 5 to 6 ±2 / 9 to 10 ±2 |
| a wide screen | | | 49 to 65 ±7 to 11 | 21 to 29 ±3 to 5 |
| other pages on a phone (24 changes): Commissioner / Market / Board / Every bid | 24 ±6 / 20 ±4 / 36 ±4 / 34 ±5 | | 23 ±5 / 19 ±3 / 32 ±3 / 36 ±6 | 16 ±2 / 16 ±2 / 17 ±2 / 30 ±3 |

So nothing measurable that came after 81764a8f made it slow; the machine's day did. What took the time, and what was done:
- **One CSS rule made the browser work out the style of every element again at every change to the page**, anywhere on the site: `main:has(.aur-door) #aur-bar ~ *`. With `:has()` high up and
  "everything after it" at the end, any text that changed (a clock, each second) could matter to everything. `paint()` now puts the class `aur-shut` on `#aur-bar`. Four more
  rules that ended in "+ *" or "~ *" did the same inside a list. 1,110 elements at each change became 70 to 300.
  Every other page of the site gains too: one small change to Free Agents or Trade Values cost 2.1 and 2.5 ms, now 0.3 (Home 0.8 to 0.1). **A rule that ends in `~ *` or `+ *` needs a class on what comes before it.**
- **All the cards were made again at each bid.** `paintRows()` makes only the rows that changed (the players up, the latest activity). A button that stays isn't replaced under a thumb either.
- **A phone draws only the part of the room that shows** (`sees('bids' | 'nom' | 'team' | 'chat')`); the others when they're opened. A check that reads one of them on a phone has to open it first.
- **The ring around a card in its last ten seconds** was an outline that faded: drawn again 60 times a second by the page's own thread. It is a box of its own whose opacity changes, which costs the page nothing.
- What has to look where things stand on the screen (`AU.nightMark`, the arrow of the filter row) waits for the next frame (`soon()`), so the page is laid out once for a change and not in the middle
  of it. `live()` counts that frame too when it works out how often this device can keep up.
- A team's own bids are read from the history once for each new line (`bidsOf`), not a few times for every card. A clock's words change only when they are different (`setTxt`).

The same after each of 70 changes, old and new side by side with the clock held still, letter for letter: the players, Nominate, My team and Chat on a phone, and a wide screen twice.

**The check** no longer goes by the clock. Chromium's trace gives the processor time of each piece of work (`tools/test/work_kit.js`), and it is told in units: a fixed piece of work done on the same page every few
seconds. So what else the machine is doing and its speed are mostly out of the number. Looked at: the 21st longest piece in the busiest 40 seconds (right after the restart).

| the 21st longest piece, in units | limit | a good room | `SOAK_SLOW=1` |
| --- | --- | --- | --- |
| a phone | 1 | 0.79, 0.53, 0.69; then 0.80, 0.77, 0.78 | 1.24, 1.29; then 1.40, 1.19 |
| a wide screen | 2 | 1.24, 1.23, 1.36; then 1.07, 1.52, 1.00 | 1.88, 0.96; then 1.58, 1.47 |
| the phone slowed to a quarter | 2 | 1.05, 1.16, 0.84; then 1.07, 1.09, 1.18 (slowed to an eighth) | 1.15, 1.00; then 1.26, 1.50 |

The first numbers of each set the limits; those after "then" are new runs with other seeds, and all five came out right: the good room passed as it was, with four busy programs beside it (the old count: 126 tasks
over 200 ms on the slowed phone) and with the phone slowed to an eighth; the slow room failed twice.

- **Only the phone that isn't slowed tells a room twice as slow from a good one.** The wide screen and the slowed phone overlap: their limits (2) only catch something much worse. The commissioner's page is the same.
- The sixth longest was tried first, with 1.2 for the phone and 1.8 for the wide screen: a good room failed it (1.85 on the wide screen, which had read 1.48 and 1.63 before). The longest few change by a quarter
  from run to run, so of them only the very longest is looked at: 10 units, about half a second on the slowed phone. (It was 6 in those five runs, and one piece on the wide screen came to 5.5 with the machine full.)
- `SOAK_SLOW=1` plants a room that does its drawing twice; the check has to fail then. After a change to the check or to `live()`, run both. The long tasks by the clock are still printed, but nothing is
  decided by them.

Looked at and left: the other rules with `:has()` on `body`, `main` or `html` (without them a change costs 1 to 2 ms less). Each change still sends the whole auction to each room, 62 to 83 KB in that auction, of which some 60 KB
are every team's cap sheet and the contract calls, mostly the same as a moment ago: reading it takes 0.3 ms, but the live stream isn't compressed, so that auction was 73 MB for one phone.
- **The Trade Finder suggests deals the way this league makes them (2026-12-24).** 25 of the league's 28 trades on file had a draft pick in them, and one of its suggestions in ten did
  (11 of 112 over the 14 teams): a pick is worth the same to both sides, so it adds nothing to the fit the list is ranked by. When most of the league's trades have one
  (`DP.tradesWithPick`), deals without a pick now fill no more than half of the list as long as there are others (54 of 112); the best deal stays first and the order is the fit's.
  Not when looking for help in one category (there the most help comes first) or for picks. Test: `check_deals.js`.
  "Trade away" got the same league's most common deal, a player for a lesser player and a pick (10 of the 28): of the other team's picks the one that suits both best, the two together within 15% of his
  value. Each player is on the list once, alone or with the pick. Test: `tradepages_check.js` works every row out again with `E.tradeUse` from its Open button's link.
  "Trade away" and "Acquire" asked only for even value on the model's lens; "Search every team" asks for the league's own lens as well. That one prices a pick at four times the model's (in 91% of the
  resamples at twice or more, `lens_check.js`), so on 30 lists tried only 91 of the 233 returns among the first eight were even by what this league pays: two first-round picks for Gabe Perreault stood on
  top, where its trades say one. Both lists now hold to both lenses (25%, as the search); fewer than five such returns and the others are listed too, with "more than trades pay" or "less than trades pay" (until 2026-12-25 "than usual here").
- **One price for a player on every trade page (2026-12-24, after a dynasty veteran read the site).** Trade Values opened on the prices fitted to our own trades, on a scale of
  its own (100 = the most valuable), the Trade Machine and the Trade Finder on the site's model: Bedard was 9.7 on one page and -10.9 on the next. Now all three open on the
  model, the number on the player's own page. Trade Values has no menu any more: `DP.ourPrices()` (pages-dealkit.js) puts the prices our trades paid on the model's scale (the
  typical owned player worth 3 or more is the same at both), and the column "Our trades paid" shows them next to his value; `DP.pickPremium()` is the same scale for a pick
  (2.2 times). `?lens=league` in an old link opens the page sorted by that column. Why the model and not the trades by default: each of the 28 trades left out in turn, the
  fitted prices came closer to calling it even on 14 and were further off on 13 (17 to 11 before model change 7), and the gap of the typical trade was no smaller (0.31
  against 0.27 of the deal). Repricing only the picks was no better (12 to 10). The Trade Machine still judges a deal by either; the names are "The site's model" and "What our
  28 trades paid" (`DP.lenses`), and "market value" is "trade value" on these pages, because Players has a market value in dollars.
- **League Feed: other teams' line changes of a day are one line that opens** (`DP.feedFold`), when the whole league and every kind is shown. 19 of the 25 newest lines were
  those. The own team's and free agents' lines stay open.
- **"What needs me today": red and orange lines first**, then the rest, each by its old order.
- **The Trade Finder names no deal that gives a healthy player for nothing but injured ones** (`DP.hurtOnly`: every player of a side still out the week after the next lock, no pick
  with them): even on paper, and nobody says yes to it. In all three lists. 76 of the 2,334 possible deals over the 14 teams were that, 2 of the 112 shown.
- **The auction's rules can be read before signing in** (`#/auction-rules`): below the sign-in card, from the league's settings as they would be set up today (`AU.hqSetup`), and
  the card says they can still change. Test: `auction_testnight_browser_check.js`.
- **The test night's setup link opened a second time lost its "set up already" note** a moment later, on any evening Fantrax's rosters were newer than the night's data: the setup
  form is drawn again for them (`AU.fresh`), and the note was in the old one. A commissioner who then pressed "Create" would have replaced the test. `auction_testnight_browser_check.js` failed on it.

are every team's cap sheet and the contract calls, mostly the same as a moment ago: reading it takes 0.3 ms, but the live stream isn't compressed, so that auction was 73 MB for one phone. (Not any more: next section.)

## A bid on a weak phone signal (2026-12-24, staging)

The room sent the whole auction to every phone at every change. Measured on a recorded full-size auction (1,042 changes, 71.5 KB each): the cap sheets were 42.6 KB of it and never changed, the contract calls 15.9 KB and never
changed, the sales 6.6 KB and changed 104 times. Now a page says which of those three it has, each by a hash of its text, and the server leaves out the ones that are the same, puts a 0 where they were and names them
(`left`). The page works its hashes out itself, from the text it keeps, compares again before it puts a part back, and takes over nothing of an answer that doesn't fit: it asks for the whole auction. After the third time it
only asks for whole ones until it is reloaded, and a problem report says how often it happened. The code: `A.fromServer`, `A.leave` in `assets/js/auction-core.js`; `push`, `newsFor` in the server; `HAVE` in `pages-auctionroom.js`.

| | before | now |
| --- | --- | --- |
| a change, sent to one phone (soak check, 988 changes) | 73.1 KB | 7.6 KB |
| that auction, sent to one phone | 70.5 MB | 7.3 MB |
| a change is on the phone after, at 400 kbit/s (median of 25) | 1.54 s | 0.23 s |
| at 1,000 kbit/s | 0.65 s | 0.13 s |
| at 1,600 kbit/s | 0.44 s | 0.11 s |
| processor time a change, phone at a quarter of its speed (40 changes) | 86 ms (±16) | 78 ms (±19): no difference to speak of |

The weak signal was made by letting the stream's bytes out at that pace, plus 75 ms on the way. (Chromium's own network throttle does nothing to a stream that is already open: it gave 19 ms for 60 KB.)

**A wrong number can't come of it.** `tools/test/view_kit.js` holds every auction a page takes over against the whole one at the same number, letter for letter:

- `check_auction_random.js` (no browser; messages lost, doubled, held up, reconnects), `check_auction_server.js` (14 teams and the commissioner through a crash, a restore and sales taken back: 6,453 compared),
  `auction_soak.js` (17,723, of them 2,907 in four browsers) and `auction_network_check.js` (2,200 to 2,700 on 19 phones a run, four runs, with streams held, cut, late, mute, doubled, a message swallowed and a hash spoiled): none wrong.
- Each has to notice a planted fault, a page that keeps an old part under the new hash: the first two do it in every run, the soak check with `SOAK_STALE=1` (1,604 wrong) and the network check with `STALE=1` (1,333 wrong).
- A page from before says nothing and is sent everything; a server from before doesn't look at what the page says and leaves nothing out. Both pairs were run for real with the version before this one, two phones each.
- What a team may not see is taken out of its auction before anything is left out, and the hashes are of that team's own auction.

**The stream still isn't compressed.** Caddy's documentation says it passes a compressed event stream on as it is written, but whether Safari and Firefox hand over each message at once couldn't be tried here (only Chromium can),
and a bid that sits in a buffer is worse than 7 KB. The Caddyfile keeps the stream out of `encode`.

Looked at and left: the players up now (2.4 KB) change with nearly every bid, so they are always sent.

## The Dashboard's first look (2026-12-24, staging)

What runs before the site shows anything when it is opened on the Dashboard (phone, a team chosen). A trace says it isn't the 98 script files: reading and running those is about a quarter of it with separate files and a
sixth in the published bundle. `boot()` is the rest: `E.init` (150 ms) and drawing the page (113 ms), where two lines took half:

- **The World Juniors line** valued every prospect there is (`DP.radarView`) to list one team's own, and did it even before the tournament, only to find that it hadn't begun. `DP.wjcMine(team)` values that team's players and
  gives the same rows in the same order; `DP.wjcOn()` says whether the tournament is on without any rows.
- **"Best pickup"** tries some sixty free agents. It comes after the first look now (`U.afterLook`: a frame, then a turn), in a place kept for it: two lines, or the last answer. When nobody helps enough the line goes.

The score line under the title keeps the place of its odds too: when they came it went from one line to two on a phone, and the first card down 21 px (four of five teams tried; one of five now).

| Before the first look, in turns | before | after |
| --- | --- | --- |
| the published bundle, 25 loads | 270 ms, 7.2 units | 240 ms, 6.6 units |
| separate files, 30 loads (a quieter machine) | 272 ms, 8.7 units | 220 ms, 7.2 units |
| `speed_check.js`, Dashboard, five runs | 7.3 to 7.5 | 6.0 to 6.3 |
| `speed_check.js`, Team Hub, five runs | 6.8 to 7.1 | 5.9 to 6.4 |

The text is the same, letter for letter: 14 teams, Dashboard and Team Hub, on four dates (now, in the group games, at the semifinals, after the final).

**`speed_check.js` opens the site fresh three times and the lowest work counts**, for the budget as for the check. A single load of one version read 6.1 to 7.9; the lowest of three read within 5% of each other, and told these two versions apart
in every run. With other programs taking the processor (load 9 to 14 on four cores) it still spreads: 5.9 to 6.9, single loads up to 9.8. It prints the number when it passes too: GitHub's machine had never said what it measured. The limit is the budget times 1.3 times 1.12. 1.3: GitHub's machine read 9.6 and 10.0 for a commit (a5b53988) that takes
7.2 to 7.6 here. 1.12: room to grow. That is 8.9 for the Dashboard (it was 9.1) and 9.2 for the Team Hub (11.1). Whether 1.3 holds is one commit's word: compare the numbers it prints there.

A fresh load is measured until it is complete: the Team Hub starts on its next view 1.2 s after the page is there, and the check, which stops when nothing happens for a moment, ended before it or in the middle (824, 1,352, 1,400
elements for the same page). It waits past that now and gets 1,583 every time; the elements, the work and the kilobytes of that line in `speed_budget.json` went up for this reason, not because the page grew.

**The Team Hub's Season and Strategy views no longer jump while they fill in.** Since "What needs me today" is one line on them their cards stand higher, and what came late moved what was on the screen: the report card and the
trophy case pushed the season's graph down (0.04 to 0.13 on a phone, all 14 teams), the finished Trade strategy pushed the category profile off the screen (0.29; 0.13 to 0.18 on a computer). The report card and the trophies stand
under the graph now, and Trade strategy keeps 70% of the screen's height for itself until it is there (`.wait-tall`; it is longer than that for every team). After, measured with 90%: 0.004 at most on a phone, 0.05 on a computer. `speed_check.js` had found it.

Tried and left: dividing by a "cold" piece of work, fresh code read and run once like a first load, in the hope that machines differ less in it. Its readings spread as much as the present unit's or more (30 loads each).
Nothing to gain: the first date written in Eastern time costs 15 ms (the browser loads its time zones), and whoever is first pays it. What is left is `E.init`, which every page needs.

## Less on each page: a league veteran's read (2026-12-24, staging)

Somebody who knows dynasty leagues read the whole site as two of the teams and listed what was too much. What stands where now:

- **Weekly Matchup**: one chance to win up front, both best lineups. The chances with other lineups are worked out when their line is opened (`DP.scoutMore`, `DP.scoutOdds`), so the
  page doesn't run those simulations by itself. Try a lineup shows "To beat them" only against the lineup they have set: it is chosen against that one, and against their best
  it could read lower than the site's own pick.
- **Playoff odds**: "Settled" and "Points that guarantee a place" are off (under Columns) until a week in which the math can settle something for anybody: `DP.firstSettle`
  (pages-race.js), the earliest week if one team wins everything and the others nothing. Never a typed week.
- **Graduation**: the prospects with no NHL games in sight (`E.graduation` says "not projected") are a line under the table; All under Status has their rows.
- **Free Agents**, both pages: the season WAR is under Columns. It measures against a replacement player's whole season, so the best pickup of the week read -1.8.
- **Signing Sim**: the list has the free agents with a projection; the others by name.
- **Rules & methods**: the 68 chapters in nine groups (`MGROUPS` in pages-about.js). A chapter keeps its number as its address (`rules?view=methods&at=m-16`), the number isn't shown, and
  "section 16" in a text becomes that chapter's name and a link. `DP.methodOf(route, query)` is the chapter of a page: the "methods" link at its foot. A new chapter goes into a group,
  or it ends up in the last one; a new page into `MOF`.
- **Texts for the chat**: a line a team (`DP.powerChat`), two a matchup (`DP.weekPreview`): who is favored and the one thing that matters most. The page has the rest.
- **Dashboard of a team that is out of it** (playoff odds under 1%): where its two best picks of the next draft are expected (`DP.picksTile`, "1.02" = round 1, 2nd pick) in place of the odds. Draft Picks
  shows the same numbers.

## Alerts at the next start of the auction server: what it must not say (2026-12-24, staging)

At a start the server compares the auction as it was at `alerts-out.json`'s version with the auction now, and tells what it finds (`begin()` in tools/auction-server/alerts.js).
That is only right when the version is the one last looked at. It used to move only when a notification was waiting, so a start could look back over hours:

- a team with email only got its wins again by email after every restart;
- a team that had bid on a new player itself was told "your max bid leads";
- a team that had taken a lead unseen and lost it as the server went heard nothing.

Now every look writes its version down while any team has a device or an email on (`mark()` at the end of `scan()`). A pause found by that look is told by it alone: it came twice.
`stops()` at the end of `check_auction_alerts.js` plays each of these with a kill and a start.

An alert still on its way as the server stops goes out again at the start:

- **with the same number** (`n`), so a phone that had it already shows it without a second buzz (assets/push-sw.js). It got a new number, and buzzed;
- **only if it still holds** (`fresh()`): not a win whose sale was taken back or corrected since, not a pause that is over. The same goes for the lines waiting for a team's next email.

## Signing out is written down at once (2026-12-24, staging)

`POST /api/logout` dropped the sign-in from memory only. `access.json` still had it, so the server's next start (an update, a crash) let that device in again:
"Sign out everywhere", for a lost phone, held only until then. It saves now, like a new password always did. Anything else that takes a sign-in away has to call `saveAcc()` too.

## A trade shows the hour Fantrax has it (2026-12-24, staging)

Found with a real one (nebsnave and Bethesda Bullies, seen in the live roster feed at 09:28 UTC): rosters and caps were right at once, but the League Feed, Past trades, the players' pages and
"since your last visit" read the nightly log, so the trade was missing there until the next build, and its cap space stood on lines of its own.

- `live.group()` (assets/js/live.js) puts the changes since the build together: assets going both ways between two teams are a trade, cap space too. Fantrax gives each team's cap, not who sent it: a team up by
  exactly as much as one other team is down got it from that team; anything less clear stays a line of its own.
- `live.log()` writes them into `DP.league.trades` and `DP.league.moves` as `add_logged_trades()` will tonight, marked `live: 1`, with the time window they were made in (`prev`/`seen`: the two reads around them).
  Everything that reads the log works as it is: grades, hometown discount, trophies, a team's cap note.
- **The prices "our trades paid" leave it out** (`E.fitLeagueLens`) until the next build: a price list that moves in the middle of a day would move every page with it.
- A trade's address holds its date. One seen late in the evening is dated the next day by the build: Past trades finds it by the same teams within two days.
- `live_fx_check.js` plays it: a player, a pick and cap space, one line, one trade in the log, on all the pages.
- `liveTold` (localStorage): when this device first had each live move (`live.toldAt`, kept five days). "Since your last visit" leaves out what it had on an earlier visit:
  the nightly build brings the same moves with a later time, and a daily visitor was told every trade and pickup twice.

## Tables: `border-collapse: separate` (2026-12-24, staging)

With collapsed borders a column that stays put (`position: sticky`) draws its row lines double, or not at all, depending on the browser and the screen's density, and gets no shadow. Every cell of `table.t` now has
its own line (`border-spacing: 0`). The line beside the name column shows only on tables that scroll sideways (`.tbl-wrap.wide`).

## Auction room: a sale going that leaves its team short (2026-12-24, staging)

A hometown player won for $1.0M costs $0.9M, and the $0.1M that was kept for his spot is free to spend. When it has been spent and that sale goes (back up for bids and lost, given back, moved to another team),
the team has $0.9M for a spot that needs $1.0M, and `A.capFor` leaves it nothing to bid.

- `A.backShort(S, id)` works it out: `{t, name, short, spots, min}`, or null when the sale going leaves its team no worse off. The question before "Back up for bids", "Back to the pool" and another team in "Correct the sale"
  says it (`shortTxt()` in pages-auctionroom.js), with what helps: that much more budget, or an open spot less.
- **It is only said, never refused.** Old auctions are replayed through `A.apply`: a refusal there would change them.
- A corrected price, and the team a player moves to, were covered already (`assignBad()`: "over ...'s max bid"). Undoing a bid from before such a spend is refused, as before.

## Auction room: what `A.audit` looks at (2026-12-24, staging)

The auction's check of its own sums (`--verify`, the soak, the mock auctions) now also finds a sale with a wrong salary or wrong years, one to a team that isn't in the auction, one that differs from its line in the history,
and nominations that are under zero or not a whole number.

- **A sale is compared with its last "sold" line in the history** (team, bid, salary, years). One older than the history that was kept is only checked for a salary over its bid and a discount that isn't noted.
- **Salary and years are worked out again from the winning bid** only when no setting changed after the sale: a new discount or other bid ranges count from then on, and the sales before keep theirs.
- Quiet on what the commissioner may do: a corrected price or team, a sale entered by hand (under the minimum too), a sale put back up, a trade.
- `check_auction_core.js` plants each fault, and does each of those.

## Auction room: a ★ or a "hide him" that got lost (2026-12-24, staging)

Two ways the room lost one, both found because `auction_manager_browser_check.js` failed now and then on a busy machine:

- **The list came before the auction.** The room asks for the team's list and for the auction at the same time after a load. The list belongs to an auction and a team, so one that came first had nowhere to go, and was dropped but counted as
  read. A device whose own copy was older then kept the old list until the next change. Now it's held (`wantHeld`) until the first view.
- **The page gone right after the tap** (phone locked, page reloaded, no signal). The change was only in the request on its way, and the server's list then replaced this device's copy at the next load. Now each change also stays in this device's
  memory (`aur_sent_<auction>_<team>`) until the server has answered, and is sent again (`wantSend()`, `wantAgain()`): at the next load, with the next news, or 16 seconds later, for up to a day.
- A tap with no signal used to jump back with "your list wasn't changed". It stays now, and the message says it's kept and sent later. Only a refusal by the server (a full list) puts it back.
- **A browser may end a request with an error while the page is closing**, and the code after it still runs. Nothing on that path may throw the change away.
- `/api/alerts` takes stars or hidden players in one request, never both: two requests, one after the other.

The check's other failure ("a player hidden from his card") was the check: it looked 0.4 seconds after the tap. It waits for the line now.

## Trade Finder: a target stands there at his best price (2026-12-24, staging)

"Search every team" shows a player to get once, one of your pieces in two deals at most, and no more than half of the list without a draft pick. The last two rules could leave out the best deal for a player and list a much
worse one for him: "Faulk + a second for a first" (+0.3 for TommyG1095) with Garand for Faulk (+2.7) named nowhere. `DP.dealPick` now swaps the best one in when it is worth 0.5 more to you (`CLEAR`; in one category: `CAT_MIN`).
Over 14 teams and 24 searches each: 41 of 1,697 deals change, no piece is in more than three. 43 of the 112 deals on the first screens have a draft pick in them (51 before): refilling the list to reach half threw out
+2.4 deals for +0.5 ones, so it isn't done. Test: `check_deals.js`.

**The week that locked is the lineup that locked (2026-12-24).** The Schedule page's "My week" and the Dashboard's "Today: N of your starting skaters" took the starters of a locked week from the Active slots in
Fantrax. From the lock on those hold the *next* lineup: after a trade in the middle of the week (Hagel and Broberg, on a Thursday) the new players stood there as starters and Broberg, who counts for his old team
until Monday, didn't. `DP.lockedWeek(team, wi)` (pages-calendar.js) reads the live scoreboard's locked lineup, and the week's own file for a week that is over (`DP.loadWeek`, fetched when such a week is opened);
players who have left since stay in the table ("left, still counts"), and a past week shows the players it was played with, not today's roster. Checks: check_season.js, "a locked week".
**A lineup that doesn't fit its spots.** A trade puts the new players straight into the lineup, and Fantrax then holds 14 forwards and 5 defensemen for 12 and 6 spots. `DP.lineupShape(team)` (util.js) says so on the
Dashboard and the Team Hub, in the commissioner's checks and in the lock reminder (which also counts as a reason for a last call). `E.lineupCheck` now lists the players over the spots among the ones to sit;
they were in neither lineup, so nobody was told about them.


## A team on the edge leans one way, and the Strategy view goes by it (2026-12-24, staging)

A team in the mix and under 85% for the playoffs (`DP.strategy` key `decide`) was only told "Pick a lane". Now it has a lean, `st.lean`, with the numbers in the sentence (`onTheEdge()` in pages-trade.js). No model number changed.

- **buy** (small upgrades, no first-round pick): the playoffs are likely (60% or more) and next season isn't clearly better. **sell** (what ends this season, keep the young ones): they are less likely than not, and the trade deadline is at
  most six weeks away (`U.DEAL_SEASON`, 42 days). **even**: anything between, with what this week's result would tip (`stakes` of the season sim), or 60% and more with next season clearly better, or under 50% with the deadline still far off.
- "Clearly better" is half as much title share again and 3 points more: both numbers move by a point or two from one night to the next.
- `st.short`, `DP.laneText` (Trade Deadline) and `DP.leanText` (the deadline's line on the Dashboard and in "What needs me today") are the same lean in fewer words. `DP.leanText` is '' until the season sim is there (`DP.oddsReady`), and the page
  fills it in after `DP.getSim`: nothing on the Dashboard may start the sim in one piece.
- **Strategy view.** Leaning to small upgrades: "Help for this season" open. Leaning to selling: the contracts that end this season open. Level: both lists. The other lists are behind a line (`.st-late`) and are worked out when it is opened. A
  team out of the race has the contracts that end this season and the ones signed for longer beside each other, a contender what it had.
- **Rows.** Four short lines on a phone (seven before): name, club and age, whose he is or who gains most, the rest. The status badge, "mostly next season" and the reason money has to come back are for wide screens. The win-now weights, who buys
  and sells, and what a value gap is are in "Who else buys and sells, and how this is worked out".
- Tests: `check_season.js` (each lean's sentence), `tradepages_check.js` 9c (what is open, that the rest fills in, the same lean on three pages).

**A link to a card can put it first (2026-12-24).** `DP.atNow()` (app.js) is the card the address in the bar was opened for (`at=`), and null on every other visit. League History uses it: a link to the badges
draws them first and the story of the season after them. Below that story they were pushed down once or twice while it filled in, just after the page had scrolled to them.


## "What needs me today": who to sell before the trade deadline (2026-12-24, staging)

A team out of the race (`E.contention()` tier `out`) gets "10 contracts end this season and the trade deadline is in 36 days: who to sell", as something it could do (no color, not on the menu's number). It opens the sell list on the Team
Hub. `toSell()` in needs.js has the conditions:

- from six weeks before the deadline (`U.DEAL_SEASON`); in the last two weeks it is part of the deadline's own line, so there is one line and not two;
- not for a team in the race, not before the auction, not once trades are closed; players marked Untouchable aren't counted, and with nobody left who is worth something this season there is no line;
- only when the season sim is there. The card asks for it (`odds()`) and is drawn again when it has come.

Tests: `quick_check.js` ("needs: out of the race"), `days_check.js` (`BUY`: not a word of it on the days after the deadline).


## A team has three IR slots (2026-12-24, staging)

The site told every team with an injured player on Active or Bench to put him on IR, also the ones whose IR was full: nebsnave, with three on IR, read "Brandon Hagel could go to an IR slot: that frees 1 roster spot and $8.10M"
on the Dashboard and "Room for any of them: Brandon Hagel to IR" in the Pickup Planner. Fantrax's public answer doesn't give the number of slots. In the nightly snapshots from September 26 to December 24 a team had three on IR
328 times and four never, and 144 of those 328 times an injured player sat on the roster beside them; so it is three, as `irSlots` in `config/league.json` (the commissioner can change it).
- `DP.irOpen(team, keep)` (util.js) = the slots open once the players in `keep` have left theirs (called up, or traded away). `DP.roomMoves` and `DP.lineupRoom` send no more players to IR than that, the highest salary first;
  one without a slot goes to the minors if he can, or is a drop like anybody else.
- `DP.irCheck`: `toIR` = the ones there is a slot for, `noSlot` = the others, `swaps` = who could make way for whom (a healthy or day-to-day player in a slot). "What needs me today" has one line for the two of them.
- `E.upFloor` counts it as well since later that day: an injured player on the bench makes room for a call-up only while an IR slot is open, or when the call-up is himself coming back from IR. For the 14 teams that changed one lineup
  (Upper Darby Rats, week 14: activate Kuemper, whose slot Rakell takes) and the order of a few pickups for two teams. Still without the limit: `E.roomMoves` and `E.lineupCheck(...).room` (`DP.lineupChk` puts the right moves in).

`E.lineupCheck` also lists everybody who has to leave an Active slot when those hold more players at a position than a lineup has places (see "A lineup that doesn't fit its spots").
Test: `check_season.js` ("full IR").


## By ear: whole errands with a screen reader (2026-12-24, staging)

Eight errands were done with only what a screen reader says and where the keyboard is (to-do list, next week's lineup, a trade, a pickup, the search box, the scoreboard, a practice auction, the settings), at laptop
and phone size. `a11y_check.js` looks at a page as it stands; what was missing came between two pages or after a press. `tools/test/ear_check.js` holds it (Chromium only).

- **Say what a press did.** A page that draws itself again after a press says nothing by itself. `U.say()` says it in one line, after the page is drawn: "<piece> added. Trade value: Fair. Everybody fits the cap" (`tell`
  in pages-trade.js; `results()` returns the second half), "<name> is out. <team> 41% to win" on Weekly Matchup, "12 rows" after a table's search or filter, "3 results, first ..." in the search box (both only once the typing stops).
- **A row is named by its player, team or category.** `ui.table` gives its name column `role="rowheader"`; `rowNames()` in app.js does it for tables a page writes itself (the first of the first two cells with a word in it).
- **Ten buttons with one name** ("Nominate", "Remove", "Bid $1.1M") each say on whom in their `aria-label`. The words on screen stay the start of it, so that voice control finds them ("Nominate <name>").
- **Colors and team letters**: a leader shown by a green number has " (ahead)" in `.sr-only` behind it, `U.teamShort(code)` shows the letters and says the name.
- **The keyboard after what was pressed is gone**: a page reached by a press gets the focus on its heading, even when the button is no longer there (`U.acted`). Refresh on the scoreboard is `aria-disabled` while it looks, not
  `disabled`: a disabled button drops the keyboard. The search box remembers where it was called from (`came` in jump.js), and gives it back when it is left or the card it opened is closed.
- **Not too much either**: the line under a bid field ("At $4.5M: 3 yrs ...") is written again with every bid that redraws the card, and was read out each time. It is `aria-live="off"` then, `polite` while somebody types
  (`hintFor()` in pages-auctionroom.js). The clocks are in no live part at all: "One minute left on ..." and "Ten seconds left on ..." are said instead.
- **A phone's menu**: closed it is `visibility: hidden` (it was only pushed off the screen, and could be walked into); open it has the keyboard, and Escape gives the button back (`menu()` in app.js).
- A card's heading with a button in it needs an `aria-label` of its own, or the button is read as part of the title. Cards that fold (`foldCards()`) get theirs there.

**The auction room in a real auction (2026-12-24).** The same with a server, a manager on a phone, a rival and the commissioner (`ear_check.js room`, about 20 s of the check's 35; it starts its own server on `PORT`, and answers questions by
keyboard, not with `ask_kit.js`: Enter only counts 300 ms after a question opened, for the double tap).

- **Every press that waits for the server lost the keyboard**: the button is `disabled` meanwhile. `act()` in pages-auctionroom.js remembers where it was and gives it back with the answer: to the button, to the one in its place ("Set a max"
  after a bid, "Resume" after "Pause"), else to the first button of its card. Only when nothing else has taken it.
- **`#aur-bar`, the line at the top, is not a live part any more.** It is drawn again with every bid and was read out from start to end, and a pause was heard twice. What stands there and comes in no message is said by `saySt()`, once a second at most:
  the overnight pause, a server that can't save, a newer version of the page, a sign-in that ended, and a pause for people without a team. Something new in the bar that matters needs a message or a line there.
- **Said now**: "Max bid set: $2.5M. You lead at $1.1M", "Your max held <player>: $2.1M, you lead", "On the clock to nominate: <team>" ("Next to nominate" while the board is full; your own turn is a message), "23 players found" after a search,
  "You go in with $16.0M of cap space and 7 open spots" after a contract call, "Bid undone: now $2.6M, <team> leads" for the commissioner.
- A line under a field in a window (`sayLine()`) is written only when it says something else: these windows look again at every bid in the room.

  history, and `U.setQuery` writes on the entry that is there: an address written later than the press that asked for it has to wait until `U.entry().dpModal` is gone.
- **A choice made after a reload with a box open was taken back when the next box closed** (a team picked on How it went, a tab of the room on a phone that had
  dropped the page). The box's history entry survives the reload without its box, and the next box took it for its own. `U.setQuery` writes through `U.entry()`,
  which makes such an entry the page's; so must any other `history.replaceState` with a new address.

**The first page asks before it uses later code (2026-12-24).** `check_names.js` reads `index.html`'s `part:` blocks and fails when a first-page file calls something only a later part defines without asking whether it is there. Two such
calls on one day: the lean on the deadline's line stopped the Dashboard, and `DP.pendingUFA`/`DP.makeRoom.href` left five teams without "What needs me today" on the published site (its files come in parts; a local copy has everything at once).
What is fine without asking is listed there with its file (`OK`).

**The auction by random taps, December 24, continued.**

- **The referee was wrong about an auction that goes on from a backup** (the server was right): it took a plain bid in the file for a max somebody had chosen,
  didn't know the queues kept before the opening, nor which sales had cost nobody a nomination. `check_auction_referee.js` plays every third of its auctions from the
  middle on as well now, with the room's file at that moment as all it gets of the first half.
- **Two equal maxes, and the leader takes his off** (found by playing random auctions through both rule books): with maxes of $5.0M from two teams the one set first leads, but
  clearing it handed the player on to the other team at the same price, which docs/AUCTION_ROOM.md says can't happen. The room now keeps when the leader's max was set (`_from` on the
  player: private, not in the pages' view or the download; an auction already under way goes by the old moment until the next bid).
- **An undo on a full roster** could put a team back in the lead without the $0.1M it keeps on a hometown player it leads for $0.9M (only counted with an open spot left). Refused now, with the sum.


**The tile with the picks of a team that is out of it** shows the two best and says how many more there are ("and 1 more"). Test: `check_season.js` ("picks tile").


## Who came by trade days ago, and whom a team is built around (2026-12-24, staging)

nebsnave's first three deals in the Trade Finder gave up the star it had got that morning, one of them back to the team that sent him; two of the Bethesda Bullies' sell candidates had come in the same trade. And Milwaukee's first two gave up the one
player its Strategy view keeps "only for an offer you can't refuse". Two rules, each in one place:

**Came by trade** (notes.js, from `DP.league.trades`, where live.js puts the trades seen since the nightly too)
- `DP.justGot(p)` = the trade that brought him to his team, `{d, from}`, for `DP.GOT_DAYS` = 21 days; after that null. One of your own marked "Would trade" is on offer all the same.
- `DP.sentBack(a, team)` = the player (or pick) would go back to the team that sent him, in those 21 days or in the same season (from July 1). `DP.notFor(p, team)` = either of the two.
- Used by "Search every team" (what I give and what I get), the packages and the returns of the Trade Finder, the Trade Machine's "Balance it" and counteroffer, the Strategy view's lists, Make room's trades, the sellers' chips on the Trade
  Deadline page and "Sell high on your roster". `DP.leftNew(list, n)` is the line that names them ("Left out: ..., who came by trade on December 24."); in a list it names only the ones who would have been on it.
- A search that names him works; `DP.cameText(p)` says when he came, and no return is listed from the team he came from.
- Why 21: ten players on file were traded twice within the site's record. Two were passed on within three days, the next went after 27 and 30 days, the other six after three months or more. So three weeks hides nothing this league has done
  but passing a player on at once, and a rental bought at New Year can still be sold before the deadline.

**Built around** (pages-dealkit.js)
- `DP.core(p)`: under 23, trade value `DP.CORE` = 5 or more (a first-round pick of a good team is worth 3 to 4), his team not a contender, not marked "Would trade". A contender is no part of it: its Strategy view keeps nobody back, and paying for this
  season with the future is what it does.
- `DP.noRefuse(v, l, gain)`: at least 10% (`DP.CORE_PAY`) more trade value back, no less by the prices of the league's own trades, and a category win or more better off. The search lists no other deal with such a player in it, on either side; one that
  is that good stands after an about equally good one without him (0.5 of mutual fit). The packages for a player you named keep such deals, after the others, marked "you build around him".
- The Strategy view's "Under 23, and worth more to a team ahead of you" goes by `DP.core` too and says what the offer has to be (`DP.noRefuseText()`).

Thirteen of the 14 teams still get eight deals, Wags8210 seven (it had eight). Tests: `check_deals.js` (both rules worked out again for every deal, and by themselves on made-up trades), `check_season.js` (Make room), `tradepages_check.js` 9b2.

**Options with a slip in them (2026-12-24).** `tools/auction-server/server.js` and `tools/build_data.py` print their usage with `--help` (both used to start), and stop with one sentence at an option they don't know or one without its value.
`--help` of the auction server ends with every option there is; a new one goes into `TAKES` (with a value) or `ALONE` at the top of server.js, or the server refuses it. Test: `check_auction_server.js`.


## A tab left open (2026-12-24, staging)

The site keeps what it has worked out (`E._hist`, `DP._ts`, `DP.liveOddsCache` and many more). Each is right as long as everything it was worked out from is still the same, and a tab lives through a trade, a lineup
lock, a newer score. `node tools/test/check_warm.js` (no browser, about 20 s on a quiet machine) looks for one that lives too long:

- One process is the tab. It loads the published parts in their order (start.js and the Dashboard's code, then the rest), asks every function of `DP` and `E` that takes nothing, a team, a player, a week, a pick or two teams (about 390,
  read from the source, so a new one is in at once), and then goes through 15 changes, each by the site's own way in: `DP.live.start()` with an fx.json, `DP.scoreFeed.pull()` with a score.json, `DP.mycats.set`, the clock.
- After each change it asks everything again, and a second process that starts with the changed data is asked the same. Every answer has to be the same, to six decimals.
- `PLANT` is a value kept for good on purpose: a run that doesn't find it after a trade, a drop, a change of slots or a new season fails.

The changes: the later code and data arriving after the Dashboard, another team chosen, a trade with a pick and cap space, a second trade and a drop, both trades taken back and the dropped player claimed elsewhere, only slots, contracts and
standings, a newer score, settings and tags, those taken back, the lock, the deadline, another night's numbers, the summer with the rookie draft done, the next season's first day. The last three replace the data in place, which the site
itself never does (a tab that finds newer numbers says so and opens again).

**What may differ** (`MAY`), both only after the clock has moved in an open tab, and gone with the next change of rosters or a reload: a player's floor and ceiling take the part of the season left when they are first asked for, his value the part
left when the page was opened; and the fit to our own trades is worked out once.

**What it found**: with only a slot changed, `DP.teamSummary` kept the old cap space (Team Hub, New to this team?, Tale of the Tape; fixed the same day, before this check: the code of the day before fails it); the draft board's "last 30 days" kept counting from the day the tab was opened; the Radar's list
of send-downs was read once.

A cache needs a key made of everything that goes into it: `E.version` for rosters, contracts, standings; the day or `E.openFrom()` for what the clock decides; the object itself (`cache.D === D`) for a data file. What a change of slots alone
decides has no version: `live.js` clears `DP._ts` by hand.

## Two notes on the checks (2026-12-24, staging)

- **A browser that loses everything.** Once or twice, on a machine doing far too much, everything Chromium had kept for the site was gone after a reload, which reads like a choice the site didn't save. It saves in the press itself
  (`U.store.set`); `quick_check.js notes` reads it back right after the press. `keepsStorage(page, lost)` in page_kit.js leaves a mark of its own before every reload: gone as well, and the check (in quick_check.js, the part) starts once more.
- **"1 games".** `quick_check.js ones` draws the pages with one trade in the log, one prospect a team, a week with one game and one game left. A count next to a word needs its "one" form even where today's number is 295.

## The season odds before the pages that read them (2026-12-24, staging)

`data/sim.js` fits only while the rosters are last night's. After a live roster change, with data older than three days or with What-if edits the season is simulated on the device. Most pages did
that a slice at a time (`DP.getSim`); the ones that read `E.contention()`, `E.pickValue()` or `E.expSlot()` while they draw did it in one piece: 1.7 to 2.6 s on a slowed phone, 8 s in the Trade Finder.

- `ODDS` in app.js lists those pages. `partsOf()` names 'odds' for them like a part of the code, so the page waits the same way ("Working out the season odds with the newest rosters…"), and `DP.simFirst`
  runs both simulations they may need (`E._bsim`; from the first finished playoff week also `E._osim`). It joins a run that is under way, and after one try per `E.version` nobody waits again.
- A part of a page that comes a moment later: `DP.withOdds(fn)` (the player page's "worth to each team").
- Test: `quick_check.js once` raises `E.version` before each of 16 pages and fails when `E.simSeason` runs without `then`. A new page that reads the odds while it draws belongs in `ODDS`.

**A false alarm in `auction_monkey_check.js`** (2026-12-24): "another team's max in the stream", seed 9912, was that team's money left, which everybody may see: $106.95M less $12.1M paid and $7.56M led is $87.29M, by chance one of the
amounts the check gives as secret maxes (a hometown price doesn't end in 0 or 5). The check does that sum itself now and leaves such a number out. A list of maxes by player outside a team's own part is noticed by its name too. `--plant=leak` and `--plant=shown` are still found.

**Leaving out one of the seven model changes** (2026-12-24, staging): the owner may say no to one, so each has a line that turns it off: `ROS_ICE = {}` (1), `ROS_K_NEW = (1, 120)` (2), `AV_PART = False` (6) and, since the eighth, `ROS_SOG_ATT = None` (8) in build_data.py,
`E.SHO_COUNT` (3), `E.FREE_GRAD` (4), `E.SEASON_NOISE = 0.035` (5) and `return null;` at the top of `E.nextShare` (7) in engine.js. `check_switches.js` starts the engine once per switch and looks that the old behavior is back and nothing else moved.
The three in build_data.py were each built once on December 24 with the line changed: every build ran through and moved the players it should. With one off, that check and the ones written for the change fail: take those lines out with it. The two switches can go a season after the site is live.

## After the fifth review (2026-12-24, staging)

- **The odds wait on the page being read.** `fetchPart()` empties `#main`, which is right for a page somebody opens and wrong for a redraw of the one on screen (new rosters while it is open, a piece taken out of a deal, a pick in the Mock Draft):
  that left it at its top. `render()` now sends a redraw that waits for the odds and nothing else to `oddsHere()`: the page keeps standing, says so in a toast after 0.4 s, and is redrawn in place. Another view of the same page still goes to its top.
- **A simulation that breaks off.** `DP.simFirst(fn)` calls `fn` after `DP.partWait` at the latest, so an error in a run draws the page with what there is.
- **Pages that read the odds without looking like it**: Rules & Methods (`E.fitLeagueLens()` prices the picks in our trades), the GM report card on Team Hub's Season (`DP.withOdds`), What if in the Playoff Race (`DP.runScenario` takes `E.baseSim()` only
  when it is there). Found by raising `E.version` before each of the 88 routes, now and in a playoff round, and noting every `E.simSeason` without `then`. All three are in `quick_check.js once`.
- **`DP.callUpCap(team, chk)`** is the cap space with the call-ups in and the Roster-room moves made. Every "clear $X of cap first" uses it (What needs me today, Team Hub, the Dashboard's to-do list): `chk.irCap.space` alone leaves out the injured
  starter who goes to the IR slot that opens.

## How fast each page opens, on a quiet machine (2026-12-24, staging)

62 pages of the menu on a phone (390 px, processor slowed 4 times, 10 Mbit/s and 60 ms, empty cache), three times each, 14:46 to 15:41 UTC, 522 loads without a page error: the live site (b966f162), the version of the last table (189265fa) and bd9f2742.

| Seconds, middle of the pages | Live | Last | New |
|---|---|---|---|
| Opened fresh: something to read | 2.75 | 2.05 | 2.13 |
| Opened fresh: nothing moves any more | 2.89 | 2.18 | 2.30 |
| Longest freeze while it opens | 1.19 | 0.82 | 0.92 |
| Another page tapped from there: nothing moves any more | 0.40 | 0.32 | 0.35 |

The ten slowest opened fresh, until nothing moves any more (live, last, new): Trade Finder 2.8, 5.9, 6.5 (the live one has no search that runs by itself; something to read after 2.1); The league's season 9.3, 5.5, 5.5; Trade Values 6.5, 5.7, 5.0; Free Agents 5.2, 4.0, 3.9;
a player's page 5.0, 5.0, 3.8; Records, the year in review –, 3.3, 3.5; Team Hub 7.6, 3.6, 3.5; The Weekly 5.0, 3.3, 3.3; grades 3.4, 3.2, 2.9; Dashboard 4.1, 2.6, 2.9. Of the 50 pages both have, 45 are done more than 10% sooner than live; only the Trade Finder is later.

- **Against the last table** a page opens about 0.1 s later: the code at the start grew by 38 KB, the style sheet by 13 KB, the rest by 66 KB (packed: 14, 3 and 24), and the longest freeze with it.
- **The season odds**: with `data/sim.js` in place none of the 22 pages opened first that read them waits for a simulation or starts one (`E.simSeason` counted; only the Playoff Race runs its own, as always).
- **Fixed**: The league's season drew its whole table again after every week it had worked out. `DP.gridWarm`'s `step` now replaces only the cells that got their number (`td[data-w]`); the table is drawn twice instead of 8 to 10 times and ends as the same HTML. Tapped from another page,
  old and new in turns on a busy machine: 3.7, 3.3, 3.7 s before, 2.5, 2.2, 2.2 after. `flows_check.js` part 4 counts the tables.

**Tried, left for after the switch** (none of it is in the site):

- The published style sheet without its comments (`bundle_site.py`): 62 to 47 KB packed. Every deploy runs that file, so it waits. To check: the browser's `cssRules` with and without are the same, `parts_check.js`, `oldphone_check.js`, light and dark.
- Trade history tapped runs 50 ms more script (processor not slowed) than in the last table: `DP.ourPrices` prices every owned player three times, each time it is asked. Keep the answer per `E.version`, `E.openFrom()`, `E.nextOnly()` and the fitted lens.
- Trade Finder: the search writes its percentage after every slice of 30 ms; steps of 5% are enough. The exact pass over 73 to 370 deals a team stays the bulk of it.
- Trade Values: draws its 100 rows again after every 200 assets; after the first 100, after 400 and at the end is enough.
- `DP.poExact` counts each team's games left some 40 times; once does (Playoff odds, 10 ms of script).
- Team Hub tapped: 1.8 s in the table, 0.5 to 1.7 when measured again. Something arrives late now and then; not looked into. Free Agents tapped (1.5 to 2.0) neither.
- `speed_check.js`'s limits were not lowered: the machine wasn't quiet any more.

**The referee and a backup with an added player** (2026-12-24, auction 1400092 from its middle on): the room's file says `hand` for a player the commissioner added and `hh` for a hometown team set by hand; the referee has other words for both and
didn't translate them when it starts from a file. HQ's rosters brought in later took the added player out of its pool. The room was right (docs/AUCTION_ROOM.md: players you added stay). Test: that auction, always from its middle, in `check_auction_referee.js`.

**A sale reopened that had settled an owed nomination** (2026-12-24, random auction 1300002): the number per team went from 4 to 1 while team C had two players up, so C owed one. Both were sold: the first gave none back, the second did. With the
first one reopened, C had a nomination free next to the player who was up again, one more than the number per team. Now the free one goes, and comes back when he's sold; only a team with none free owes it again (`cm.unsell` in auction-core.js, the
referee the same). The two books had picked a different one of the two to settle it, as both clocks ended in the same second: the documents didn't say, the referee follows the room now, and "The fine print" in docs/AUCTION_ROOM.md has a line.
Tests: `check_auction_core.js` ("fewer nominations, same second"), a rule after every reopening in `check_auction_random.js`, the auction itself in `check_auction_referee.js`.

**A sale reopened "anyway"** (auction 1500143): the room takes `force` when he would cost his team more than it has now, the referee refused. No page sends it, only a move made by hand can; the referee allows it now.

**Three players up per team, and teams with a full roster** (2026-12-24, the owner's answers): `A.defaults().nomPerTeam` is 3 (the practice room keeps 2: its clocks are two minutes). A team whose contracts alone fill its roster can't nominate or bid until it
has a spot, as before; new is that it is told before the auction opens (`stuck()`/`fullIn()` in pages-auctionroom.js, "Who could go?" = `AU.spotHtml` in pages-auctionplan.js: dead cap only, nothing of what a player is worth), and so is the commissioner. A nomination without
a bid would have needed a lot nobody leads, through the whole engine, for nothing: five full teams make it 5.4 days instead of 5.2 (the last three setups in `check_auction_mocks.js`). As the rosters stand on December 24 no team would be full, not even if it kept every call.

## The menu your way (2026-12-24, staging)

The owner: "customizable sidebars for people … if they want to remove something they can as well. Anything that they may remove can just end up in a sidebar that mentions that it's there."

- `assets/js/menu.js`. "Change this menu" (bottom of the menu, Settings, the search) turns the menu itself into its own editor, on a phone too: an eye beside every page and section, arrows for the order of the sections and of the favorites, "Add a page…" (that is a favorite, `stars.js`), Done, Back to normal with Undo. A page change ends it.
- Kept as `dp_menu` `{ hide: [keys], order: [sections] }`, only what differs from normal. A key is a page's first address (`DP.menuKey`: a page of several buttons is one line), `h:players` a section, `x:guide` and `x:went` the two lines that are no pages. `DP.menuClean` lets nothing else through; Settings can't be hidden, the way back is there.
- What is hidden stands under "Hidden N" at the bottom of the menu, still a link, with a + that puts it back. Hiding changes the menu only: every page opens from links, the search and its address as before, and the row of buttons on a page keeps all of them.
- A new page or section shows up for everybody: only what somebody hid is kept, not what they see.
- It goes along in the setup code (`DP.SETUP`, group "you"). Test: `node tools/test/menu_check.js` (computer and phone).

## Color schemes, color blindness, colors of one's own (2026-12-24, staging)

- **Twelve schemes** (`DP.SCHEMES`; the first is the site as it is). `tools/schemes.js` holds one line for each (hue, how much of it, accent) and writes the block between `schemes: start` and `schemes: end` in `assets/app.css`; never edit that block by hand. Good, bad, warning, contracts, categories and charts are the same in all twelve.
- **Four that are easier to tell apart** (`DP.CLEAR`): Red-green (deutan and protan), Blue-yellow (tritan), Light and dark (no color at all), High contrast (7 to 1). Here the colors with a meaning are others too. They were looked for by calculation: the distance between two colors (100 x OKLab) as those eyes see them, after Machado, Oliveira and Fernandes 2009. Site colors, good against bad: 3 for deutan eyes in the dark theme, 6 in the light one. In Red-green 27 and 29, Blue-yellow 32 and 29, Light and dark 16 and 15 (without any color only the lightness is left, and it has to stay readable). `check_schemes.js` holds the limits. `U.hue('Green, red')` writes the words in the colors that are on ("Blue, orange"): use it whenever a text names a color.
- **Colors of one's own**: `look.accent` (`team` or a color), `look.page`, `look.menu` (`s` = the scheme's color, or one's own). `DP.paint(look)` works out every variable for both themes, moved until each word has 4.5 to 1; kept as `dp_paint` so that `dpLook` (index.html) can set them before the first paint. The menu's are `--m-*`, read by `.top`, `nav.side` and `.tabbar` under `:root[data-menu]`. While the browser's color picker is open the page tries the color on (`DP.applyLook(look)`), nothing is kept until it closes. Choosing a scheme takes own colors off, with Undo.
- **Readable everywhere**: words and meaning colors are measured on the page, a card, a box in a card, and on your team's rows (9% of the accent, `--mine`); the four's meaning colors as a badge on 10% of themselves too, which is why their tints and `--mine` are softer. A scheme's surfaces are never lighter than the site's own (never darker in the light theme), so the colors that stay the same read as well on them.
- The arithmetic is in `assets/js/paint.js` (no page in it), for the site and for `tools/schemes.js`.
- Paper is white in every scheme; the four keep their meaning colors on it.
- Tests: `check_schemes.js` (contrast, distances, one source), `settings_check.js`, and `DP_SCHEME=ice node tools/test/<any browser check>.js` runs that check in a scheme (`a11y_check.js --phone` was run in all 16).

## All shot attempts in the shots projection (2026-12-24, staging)
- `ROS_SOG_ATT = (0.5, 200)` (tools/build_data.py): the evidence for a skater's shots is half his shots so far, half all his attempts so far x his share on
  net (his own, pulled toward his position's with 200 attempts). `None` turns it off. The attempts are `totalShotAttempts` of the NHL's realtime report,
  which the build reads anyway (`att` in `skater_rows()`, tools/scoreboard.py); the NHL has none before 2022-23. `p.ytd` keeps his real shots.
- **Fallback**: `on_net_share()` wants attempts for 95% of the skaters who shot, never fewer than their shots, and a believable share on net. Else the night's
  projection is the one from shots alone, to the byte, the build log says "Shot attempts not used tonight (...)", and `league.ros.sogAtt` is null, so the Rules page
  and the player pages don't claim it.
- Test: `tools/research/shot_attempts.py [--past]`. Matchups: `asof_weeks.py --cfg '{"att":null}'` against `asof_weeks.py`, then `pairs_check.py --cats`:
  1,092 pairings, matchup log loss 0.5243 -> 0.5241 (-0.0007 to +0.0004), shots category 0.5538 -> 0.5492 (-0.0106 to +0.0011).
- `asof.py` needs the attempts of every past day: the game logs keep them as the last column of a skater's row. Days filed before get them from one report each, 8 days
  a night (`patch_att()` in game_log.py), so the backtests above say "shots alone" for about ten nights after this goes live.
- Goals: the same idea gave 0.988-0.994 over past seasons and nothing this season (1.000-1.003), so goals keep his shots.

## How his line is doing (2026-12-24, staging)
- `tools/research/mp_lines.py` (nightly, after moneypuck.py, same rules: the listed season file `lines.csv` only, at most every 12 hours, the last good file stays) -> data/mplines.js
  (`DP.mpl`, 14 KB): lines and pairs with 100+ minutes at 5 on 5, most minutes first, by NHL ids; the page puts our names to them. Credit "Data: MoneyPuck.com".
- Shown in "Advanced" at the end of a player's numbers (`DP.advBox`, `DP.fillAdv` in pages-shots.js): a closed line of its own, on a phone the last part of the closed card "More numbers".
  Nothing is loaded before somebody opens it. The expected goals and NHL EDGE lines stay where they were.
  Since December 25 those two are small tables with bars in the card "More numbers" (on a page of his own always: under the Dynasty outlook when that is short and the window wide, else across both cards, on a phone closed) (`DP.shotTable`, `DP.edgeTable`, `data-as="table"` on the box); as one line they stay on the quick cards (`DP.shotLine`, `DP.edgeLine`).
- Why it says "little about what comes next": 543 forward lines with 100+ minutes in two seasons in a row (MoneyPuck, 2008-2025): the quarter that scored most went from 4.32 goals an hour to 3.20,
  all of them scored 2.94. Next season's goals correlate .31 with this season's goals and .30 with the expected ones (pairs .27 and .33). No projection reads it.

## His team's share of the shot attempts, for goalie wins: waiting for February (2026-12-24, staging)
- `nhl_teams.py` files every team's average share of the shot attempts at 5 on 5 as it stood each morning: `raw/<season>/teamshots/share.json`, a line a day, filled in from the first game day on. A day on file
  isn't touched again. The build has fetched the same per-game report just before, so it costs no request.
- Test: `python tools/research/goalie_share.py` (stored files only), `--past` for the nine seasons. Past: wins 0.967 (0.939-0.995) in the season left out, better in 6 of 9, +0.84 wins a game for each 1.00 of
  share (a team at 55% instead of 50%: 0.04 a game); goals against 0.985 (0.966-1.004). This season to December 22: wins 0.994 (0.927-1.065), goals against 0.976 (0.932-1.015).
- **The rule for putting it in** stands at the top of that script, set with the games to December 22 seen and the rest not. Then: `season_to_date()` in the build (`w_r`), `goalie_rates()` in asof.py, a key in model_breaks.js, and pairs_check.py.
- A goalie's "Advanced" line shows his team's share and its place, and that his projection leaves it out.
- Tests of all three advanced stats: `check_advanced.py`, `advanced_check.js` (Playwright).

## Rooms to try: 13 drafts of the auction room, to compare (2026-12-24, staging)
- Asked for by the owner: many formats people can click through and say what they think. `#/try-rooms?all=1` (gallery), `?r=<room>` (one room), `&t=live` (the one-evening auction). Part `rooms` in index.html, needs the part `auction`.
- `pages-rooms.js`: one practice auction on the real rules (`auction-core.js`, teams from `DP.AU.hqSetup()`, computer teams from `auction-bots.js`), $45M and 9 open spots for every team, starting 37 hours in, always from the same seed. It lives in the
  page only: nothing is sent or kept, and it stops while the tab is hidden. `rooms-kinds.js`: the rooms, each a `draw(c)` that returns HTML; what `c` offers is at the top of pages-rooms.js. The styles are in pages-rooms.js, added when the page opens.
- The five things to do are the same in every room and timed: who closes next, bid, who has the most money, notice being outbid (the room makes another team do it), put a player up. The arena only has the two to look up.
  Answers stay on the device (`dp_rooms`); "Copy my answers" makes a text, `DP.rooms.read()` reads many of them back into a table.
- No projected price or value in any room; a player's line is his real season so far. `rooms_check.js` looks for the words.
- When the owner has picked: the parts people liked go into the real room, and this page, its two files, its test and its two documents go.
- Tests: `rooms_check.js` (every room on a laptop and a phone), and a11y_check and look_check walk the rooms too.

## Build your room: the auction room out of pieces (2026-12-24, staging)
- The owner looked for "puzzle pieces" to put together live and send back as a screenshot, so `#/try-rooms` opens with a builder now, and the 13 rooms stay behind it as examples.
- `pieces.js` knows nothing about auctions: a board that is split into rows and columns (a tree; `{d: 'R'|'C', w, k}` or a piece), dragging, tapping, keys, resizing, undo, the code and the words. `rooms-build.js` has the 18 pieces (each draws with the same `c` as a room
  in pages-rooms.js), the formats, the four starts, "Try it", the note and "Copy it all". Another page can use `pieces.js` with pieces of its own.
- A layout is one short code in the address (`?l=R250C325f0…`): R or C and how many parts, each part's share in two digits, a piece as its letter and the number of its style, `w6` for six side by side. **Codes that are out there have to go on opening**: letters are never given to
  another piece, styles are only added at the end.
- What somebody builds is kept on the device (`dp_rooms_built`). Below 900 px the pieces are under each other, and "Fit it all in one picture" shrinks them into one screen.
- Its styles are in `pieces.js` (`.pz-…`) and `rooms-build.js` (`.rb-…`), not in app.css. The card builder had used `.pz` as well, and its boxes showed up in the rooms' chat; it is `.cz` now, and check_names fails when app.css and a page's own styles share a class.
- **How large a new piece is**: every piece has a size it likes (`want` in `PIECES`, in pixels). A new one gets that share of the row or column it lands in, who has more than it likes gives first, and
  the frame while dragging shows it. Without `want` as a function (`P.add(t, leaf, spot, [w, h])`) it is half and half as before.
- **For a TV** the big player, the players up and the league board each have a look "TV": no buttons, whole cards only, and all the teams of the board in the width there is (nobody scrolls a TV).
- Test: `rooms_check.js build` (the builder alone, about two minutes).

## The looks of a player's card (December 24, 2026)
The owner answered "how the player cards should look" with "unsure yet, I was thinking more about the visual", so the five looks of the decisions folder (number 13)
are built, and each person picks one: at the bottom of any card ("Another look for this card") or in Settings, "Player names". Kept as `dp_cardLook`. The owner then picked B ("phenomenal start", with the lines and the fit to be cleaned up): **the hockey card was the
look for everybody who never chose one**, for a day (since December 25: `hat`, below). `classic` is the card from before; the '' it was kept as until then becomes `classic` when the page loads, so who had gone back to it keeps it.
- `quick.js` makes the parts once (`C.head`, `C.own`, `C.inj`, `C.tiles`, `C.why`, `C.season`, `C.form`, `C.games`, `C.btns`, `C.notes`, `C.set`); `card-looks.js` (in the "rest" part) puts
  them in another order, and adds a banner, bars or a table. A new fact on the card goes into a part, and every look has it. Until that file is there the card is the classic one.
- The hockey card (and the same one with bars) has one grid (`.hc…` in app.css): four columns. Team and contract, and the two values, take two each; the season is full lines of
  four numbers (a forward's points stand with our categories for that, a defenseman's are one); below, a word in the first column and what it says in the other three. A line only between
  blocks, no boxes but the buttons. A new row goes through `row(word, html)`. `cards_check.js` measures that the columns line up.
- The bars: `DP.catRank(p)`, this season per game against the players of his position with 15 games or more (goalies 8), "better than x%". GAA counts turned around. Three
  shades (from 67%, from 34%, below), with the number beside each bar, so the color is never the only sign.
- The banner takes his club's two colors from `PAINT.PRESETS` (as the color schemes do): his picture stands in front of the second, his name on the first, in white or dark, whichever can be read
  on it. The NHL's pictures are see-through around the player and cut straight at the bottom, so they stand on the banner's edge. Without one: his initials.
- "My own card" (`assets/js/card-parts.js`): the card as pieces that fit together. `DP.CARD_PARTS` lists them (key, name, one line about it, size, `draw(p, C, S)`): a half (`h`, two stand side by
  side), a line (`r`, a word and what it says) or a block (`f`). They all stand on the hockey card's grid, so every order works; one with nothing to say about a player returns '' and leaves no hole. What
  a person chose is `dp_cardOwn` (`{ v, top, rows, lines, parts, faces }`), made safe by `DP.cardOwnClean` wherever it comes from (this device, a setup code). Who never built one has the
  pieces of `hat`. A new piece is one row in the list; `cards_check.js` then tries it on every kind of player by itself.
- Five more looks in the same file, each for one thing: `card` (a trading card with a back, in cream in both themes), `deal` (what he costs against what he's worth), `team` (would he start for you),
  `board` (a scoreboard, dark in both themes), `glance` (three facts, the rest folded). The first and the fourth have colors of their own; the check measures that everything on them can be read.
- A piece that needs the value history leaves a place as high as itself (`data-cpw`), filled by `DP.fillCard(root)`: call it wherever a card is put on a page.
- The page `#/try-cards` (`assets/js/pages-trycards.js`): all looks side by side for any player, with thumbs, a note each (`dp_cardSay`) and "Copy my notes" as Markdown; `?view=build` puts one's own card
  together from the pieces, `?card=top.rows.lines.piece-piece` (`.tabs` at the end: with tabs) shows a card somebody sent. In no menu (as the style guide): the foot of a card and Settings lead there, and the search. `DP.CARD_DESIGNS`
  there has each look's letter (A to L, for talking about them), what it is for and what it gives up: a new look needs a row. The letters stay with their looks.
  The buttons on the sample cards are only to look at (`inert`). Its classes are `.lk-…`, `.cf` and `.cz-…`; `.pz-…` belongs to the room builder, whose styles are its own (`check_names.js` watches that app.css and a page's own `<style>` share no name).
- `node tools/guide/card_pictures.js <folder>` makes a picture of every look and one of all the pieces, for GitHub: with a drawn figure instead of the NHL's photos, which aren't ours to keep in the repository.
- `tools/test/cards_check.js` (only the page: `... page`): eleven kinds of players in every look, phone and computer: the same facts and buttons, the bars counted again, 32 clubs, every piece alone and all together, text at 200%.
- **"Hat trick" (`hat`, letter L, December 25) is the look for everybody who never chose one.** The owner: "Initial thought on player cards is F. Basically figure out how to utilize the card format/imagery of B, F, and 'my own card'". It has no code of its own: it is
  the first row of `DP.CARD_STARTS`, a card from pieces with `faces: true`. Then the halves stay on top, every other piece stands behind the tab of its subject (`FACES` in card-parts.js: Season, Contract, Lately, My team; a new piece needs its key there, or it stays above the tabs), and a tab without pieces isn't there.
  All tabs lie in one grid cell, those not in front `visibility: hidden`: the card is as high as its highest tab and nothing moves. `DP.fillCard` fixes that height before it fills in what came late. Two other versions were built and looked at first: the centered picture of "My own card" above the same tabs
  (90 px higher: three bars in sight on a phone instead of seven), and everything on one page, in two columns on a laptop (twice a phone's height, and on a laptop the panel covered the list it was opened from).
- `.co-str`, its top, must stay a plain block: the panel's ✕ is a float, and a flex or grid box beside a float gets narrower. The last name's size comes from its own width (`--n`, measured with a canvas) and the room beside the picture (`cqw`), so no name breaks and none is smaller than it has to be.
- **"Save as a picture"** (`assets/js/card-picture.js`, beside "Copy for the chat" on every look): Hat trick as an image, preview and buttons by `DP.shareCard` (`spec.draw`). It asks the pieces of `DP.CARD_PARTS` for their HTML and draws what they say, so it makes
  no number of its own: change a piece's markup and its reader there has to follow (`tools/test/card_picture_check.js` fails then). It follows dark, light and the color schemes.
  - **No photo on it, only his initials.** assets.nhle.com sends no `Access-Control-Allow-Origin` (looked at on December 25, 2026, with curl and in Chromium): with `crossorigin` the picture doesn't load, without it the canvas can't be saved any more (`SecurityError`).
    The ways around that, a proxy or keeping the photos ourselves, are out: they aren't ours.
  - No jersey number either: the data has none (`pbp_cor.py` only sees them while it counts a game).
  - `DP.canDraw()`: a browser that blocks canvases, or hands out noise instead of what was drawn, has no such button.
  - "Copy for the chat" was compared with the card for every owned player: it left out the season of one without NHL games, and what a negative dynasty value means. Both are in it now, and the same check compares them.

## The auction room on a computer: a draft room (2026-12-24, staging)

- `assets/js/pages-auctiondraft.js` puts the room together over 860 px of width; phones keep `phoneRoom` in `pages-auctionroom.js`. A room is blocks (`AU.BLOCKS`, one part of the
  room each, drawn from `AU.ctx()`) and a row of `AU.LAYOUTS` that says which block stands where: another layout is another row, and the menu for it appears by itself.
- A card there has a price and one button. Every other amount, a max, the bids so far and the commissioner's buttons are in the window a click on the card opens
  (`bidModal`, the phone's bid box with more in it). Only the tabs in front are drawn; a look at a tab counts as having seen it.
- What a person opened, folded or dragged is kept per device in `aur_desk`. Without a choice of its own the strip starts folded under 960 px of height (`LOW`), and more than one notice (or a long one) is
  one line (`sum()` in `BLOCKS.notes`).
- The board (`#/auction-board`) opens in its own window from the room with `?alone=1` (`body.bdalone`): nothing of the site around it.
- **What a bid sends**: with 42 up, 4.1 KB to each page; it was 10.3 KB, and the whole view is 71 KB. Of the players up only the changed ones go over the line (`lots.less`/`lots.more` in
  `auction-core.js`), and the page checks the hash of the list it puts together; anything odd and it asks for everything. The server keeps the last 40 lists for it.
- **How fast it is there**: `auction_speed_check.js` with 15 browsers and 15 more connections, everything on 4 busy cores. On one network a bid is on the other screens after about 0.1 s (slowest
  0.2 to 0.4 s; ten bids in one second: up to 0.75 s, a phone slowed to a quarter 0.9 s). With 80 ms each way about 0.3 s, with 250 ms each way about 0.7 s. So it depends on the line between each
  person and the server (twice its one-way delay), the upload of the place where the server stands, and each device's drawing. The server's own part is 30 to 40 ms.
- **The time a bid adds**: `auction_clock_check.js` works it out by hand for 11 clock settings on 42 players and holds the server, the history, a phone, a laptop, the board and a reload to it, to the second.
- Tests: `auction_layout_browser_check.js`; the room it looks at is `auction_busy.js` (42 up; `--port` keeps one open to look at). `room_kit.js` opens, types and presses
  in the window. Pages don't know HQ's estimates any more ("Nothing in the auction says what a player is worth" in docs/AUCTION_ROOM.md): a check that wants dear or cheap players
  takes them from `prices()` in `auction_bots.js`.

### One press, one player (Dec 24, 2026)
- After a one-tap bid the button is gone ("Set a max" stands there), and `focusBack()` (app.js) looked for any control sharing one `data-` value with it: `data-amt` is an amount, so the next player at the same price got
  the cursor, and the page scrolled to him; the next Enter or click was a bid nobody meant. Now an amount or a direction (`data-amt`, `data-cbid`, `data-qmv`) never decides whose control it is, a bid's button is never matched by
  its text, and after a bid by mouse or finger the page doesn't scroll (`m.bid`, `m.kb`). In the room, two presses on two players within 0.6 s are one bid; the second is asked for again (`quickBid`).
- `defY()` in pages-auctionplan.js: "the default for the N left" follows the league's rule for a call nobody made (kept them all before, also under "let go").
- Test: `auction_onetap_browser_check.js` (11 of its 20 checks fail on the code before).

### Trade Finder: no deal that costs a team in the race its season (Dec 24, 2026)
- `LOSES` (1.5 category wins, pages-dealkit.js): "for you +0.3" stood over a deal that took 3.8 category wins and 7 points of playoff odds from a team at 87%, because later seasons paid for it. A contender, or a team in the
  mix at 60% or more, is now sent into no deal that costs it more than that this season, on either side; with the aim "Build for later" the user's own side may. Every team still gets eight deals. Test: `check_deals.js` (`stays`).
- An injured player's games in Try a lineup are the Team Hub's "~1.8" (`DP.avTag`), not the engine's "if he's back" number.

## Trade pages: one button, one card shut, deals nobody wants out of the way (December 24, 2026)

- **`DP.tradeBtn(p, cls)` (ui.js)** is the one "Trade" button on a player, in the quick view, on his page and in the Prospects list: your own
  player opens the Trade Finder with what he could bring, anybody else's the Trade Machine with him in the deal. A deal with one player coming
  and nothing going back has a link to the Trade Finder's offers for him (`.tr-one`). The search box still takes "trade for" and "trade away".
- **`fold-w`** on a card with `data-fold`: it starts shut on a computer too, not only on a phone. In the Trade Machine: "How this
  league values things". ("Impact by team" stays open: the owner isn't sure yet.)
- **Trade away and Acquire** leave out the deals that are worse for both teams as the page rounds them (`worse()`), with "Show the rest" under
  the list. When every deal is like that they're all shown, with the warning that was there before.

### Trade ideas with reasons (staging, 2026-12-24)
- The owner: "it shows Cutter Gauthier for me as a trade candidate, he's young and has team control i am not selling him … I have a few potential suitors for Timo Meier and it only
  recommends trading him to one team"; then "you don't have to block players, but sometimes the context has to be taken into account as potentially not a thing. I traded for Buium but I sent a haul to do so".
- **Probably not a thing** (`DP.core(p)`, `DP.holdSay(p)` in pages-dealkit.js): under `DP.HOLD_AGE` (25) with trade value of `DP.HOLD` (3) or more (`DP.HOLD_C`, 10, on a contender) and his team's
  past this season; or got since July for a haul (`DP.paid`: what his team sent at today's trade values, less the others that came with him, at least 1.5 times him and `DP.HOLD`). Nobody is blocked:
  such deals come after all others and only when the offer is one his team can't refuse (`DP.noRefuse`; for a haul, at least the haul). "Would trade" on a player of yours puts him with the others,
  "Untouchable" takes him out. The Strategy tab has them in a list of their own with the reason; the Trade Finder's "My player" list has them at the end and never opens with one.
- **Who could want him** (pages-suitors.js): `DP.fitSay(team, gets, gives, use)` = the reasons for and against, every one from numbers the site has (category ranks 8th or worse, depth chart by projected
  WAR, race, age, contract against the market, cap); `DP.suitors()` = every other team in order; the card stands on top of "Trade away". "Search every team" shows the same reasons on each deal, two for and
  one against a side. `tools/test/check_suitors.js` works every sentence out again.
- "Balance it" and the counteroffers leave out pieces that put a team over the cap (`capRoom`), and say how many.
- Over the cap once your own injured are back, deal or no deal: said once over the list (`DP.capMine`), no longer on every deal.

### Team colors: ask the league (staging, 2026-12-24)
- `#/team-colors` (assets/js/pages-colors.js): the owner didn't know whether clubs had colors and thought of a survey. The fourteen in config/league.json were the site's own pick. A manager picks a first and a second
  choice and the letters, sees them on dark and light (badge, list, matchup bar, a real line chart) and copies one line for the chat. Nothing is sent; the pick stays on the device (`dp_teamcolor`).
- `DP.readColors(text)` finds the answers in a pasted chat (a team's name with a color after it on the same line), `DP.sortColors(list)` gives them out (first come first served; two colors nearer than `SAME`, 5 in
  OKLab x 100, count as alike; a team without an answer keeps today's or gets the plain color furthest from all), `DP.colorLines(R)` writes the block for config/league.json. Test: `tools/test/teamcolor_check.js`.

## What three people with a phone tripped over (December 24, 2026)

- **Graduation**: `DP.gradSay(p, g)`, `DP.gradText(g)`, `DP.gradOdds(g)` and `DP.gradCant(p, g)` (pages-overview.js) are the words for `E.graduation()` on every page:
  "not projected to graduate this season (29% chance)", and "can't" (with "up and down all season") only when he needs more games than his club has left, plus 4 for a
  trade. `E.graduation` gives no chance to more games than are left: the curve went past them (41% for 47 games of the 45 there were).
- **Who plays today**: `DP.calendarData()` leaves out who is out (`E.injuredOut`, the lineups' rule) from today on: `perDay`, `starts` and `plays(row, day)`. `n` on a row
  is still his club's games.
- **Draft day before the summer** says when the draft is (`DP.leagueDay('draft')`, the commissioner's date) and that the page is a try-out. The teams stand in line there and in the
  Mock Draft (the 6th worst picks 6th); every other page has a pick's average place (`DP.pickAt`). `DP.pickAvg(orig, i)` is the "1.10 on average" beside a place that differs.
- **Ages to one decimal** (`U.ageNow`, `E.ageJune30`) never round up to the next birthday: "30.0" stood beside "29y".
- **`DP.war0Note()`** (player-page.js): why a chart of WAR by season starts elsewhere than the season's WAR; on his page and on Compare.
- **`ui.headH()`** goes by where the Team Hub's row of buttons sticks (`--top-h`), not by the header's edge: with a mouse the header is 51px high and that place is 53.
- **Prospect value** is called that on a phone too, with a line on what it isn't (the Players list's Dynasty value).
- Tests: `quick_check.js eyes`, and in `check_season.js`, `check_draft.js`, `check_trade.js`, `draftday_check.js`, `wjcday_check.js` (`dec26-morning`), `tableset_check.js`.

### One's own layout in the real auction room (staging, 2026-12-24)
- `assets/js/pages-auctionmine.js` (`DP.myRoom`), a row `mine` of `AU.LAYOUTS`: the arrangement from "Build your room" (a code of `pieces.js`, kept in `dp_aur_desk` as `mine: { l, n }`, or `#/auction-room?layout=mine&l=CODE&n=TEXTS`)
  drawn with the room's own blocks (`OLD`); the pieces the room had nothing for are functions in `NEW`. Bids only go through the room's buttons and its form: `AU.bidBox(box, lot)` is the bid window's form that stays open.
- It comes with the site part `rooms`, so `partsOf()` in app.js asks for that part when the auction room is opened in this layout (`ownRoom`).
- `AU.lotMoved` / `AU.lotHold` hold a tap where another player has just come to stand; every list in the file that can shift uses them (`moved()`).
- `AU.redraw()` can wait when drawing is slow (a busy room), so nothing may give the keyboard to a piece right after it: `him(id)` leaves the player in `aim` and the bid box takes the keyboard once it is about him; `land()` does the same for a drawer.
- "Use it in the auction room" in the builder (`#rb-use`, computers only) keeps the layout with `AU.deskKeep('mine', …)` and opens the room; a device that knows no auction gets a practice one (`AU.practice`).
- The TV looks (`amy-s4` of Players up, `amy-s1` of the League board) show whole cards only, in CSS: rows with `auto-fill` share the height and the rest is 0 high; in a team's column what doesn't fit wraps into a line beside it, out of sight.
- Test: `tools/test/auction_ownroom_browser_check.js`.

### A hometown team set by hand stays (auction, 2026-12-24)
- Set by the commissioner for a player who had been let go in his contract call, it went back to HQ's team with the next "Bring in HQ's rosters", without a word. It is kept on the call as well now (`hh`, `handHtd()` in auction-core.js).
  The referee had the same gap for players not sold yet; one auction in about 450 with a sale in between made the two differ (random auction 3400155, now in its list of settled ones).

### Cards against pages, and one range for "about the same value" (2026-12-24)
- `tools/test/check_cardpage.js` reads a player's card and his own page as text and compares every number on both, for every owned player and the better free agents (16,872 on the day it was written). A text that changed so that nothing is found any more fails too.
- `DP.nearValue(v)` (pages-trade.js): from what to what a return counts as about even in the Trade Finder, within a quarter of the larger value or 1.5. The same from both sides, so a deal one manager finds under Trade away is there for the other under Acquire.

### A practice room to judge a layout by (Dec 25, 2026)

- `AU.practice(team, { each, openSecs, ahead })`: `ahead` seconds are played before the room opens (`A.tick` + `A.botStep` with past times, about 50 ms of work). Left to themselves the bots answer each other's bids and seldom nominate, so during that stretch a second, forgetful `botStep` lets only nominations through: about 36 players are up, nobody is sold yet, the first clock has about half a minute.
- "What needs me" in the real room: `data-letgo` takes somebody you were outbid on off that list (`aur_gone` in the store, this device only; a new bid on him puts him back).
- Suitors: `needs(deal)` writes how much cap space a deal is short, from the same `DP.tradeCap` the list below uses. Where nothing fits, the second offer is the one closest to fitting, if that at least halves the gap.
- A box that should get the keyboard after `AU.redraw()` may not be there yet in a busy room (`h.live` waits up to twice the last drawing's time): look for it again (`toSearch` in pages-auctiondraft.js, `aim` and `land` in pages-auctionmine.js) instead of once.

### A first visit as the owner (Dec 25, 2026)

- "Change my layout" in the room's menu opens the builder with the layout on the screen when that one came with a link (`link` in `desk.mine`, or `?layout=mine&l=`); one's own opens as before. "Use it in the auction room" keeps an own layout first (`keep()` in rooms-build.js).
- `DP.fitSay`: a team for which nothing else speaks, but whose gain is 70% or more in later seasons (`u.later`), gets "He would help them most from <next season> on": no card is without a reason (`check_suitors.js`). From 90% playoff odds it is "Likely to make the playoffs", below that "Fighting for a playoff spot".
- "Who wins when?" is the players' own value whoever starts, so it can show a season as a gain for a team that loses category wins in it ("Impact by team"). The hint says so.
- Names beside a team's badge in a sentence stand in the middle of the line (`vertical-align:middle` on `.rm-who`): on a phone a player's name is a 24 px box, and with `bottom` the team's name sat 4 px lower than the rest.

### A review of the week's new pages (Dec 25, 2026)
- A text field whose `change` draws its part of the page again loses the press that left it: the button under the finger is a new one by the time the finger lifts, so "Copy my answer" on Team colors did nothing the first time. Take the value on `input`, and change only the texts that show it.
- `DP.holdSay()` is HTML already (names are escaped in it): never through `U.esc` again, in a tooltip either.
- `DP.PO_IN` (pages-trade.js): from which playoff odds a team is "in", for the Team Hub's advice and for the reasons beside a deal.
- A player worth less than nothing has a range below zero (`DP.nearValue`): under Acquire nothing of yours has to match it, and the page says so instead of naming a range.

### The trade reasons against the league's own trades (Dec 25, 2026)
- All 29 trades on file were held against `DP.fitSay`; this season's five with the site's data of the day before (`git show <commit>:data/league.js` and `prospects.js`, `DP.nowOverride` = that day), the older ones only
  by contracts, ages and the season-end export in `legacy/`. Two things kept coming back and were never said, so they are now, in words only (no score, order or list changed):
  a hole ("He would fill a hole: only 4 defensemen worth starting for 6 spots": healthy players worth more than a free agent when they play (`E.seasonWar()` above 0) at least a sixth fewer than the spots, playoff odds of 10% or more, and the deal takes none of them away), and
  cap space sent along ("No cap room: … or you send cap space": when the sender has that much left once its own injured are back, the Trade Machine's rule for its one-click cap space).
- Left out on purpose: a surplus at the position given up (7 of 21 trades with NHL players, about what chance gives), more games in the playoff weeks (none of the five), two for one (one trade), and what the deal's own lines say
  already (next season's cap saved, a contract that ends, "better from next season on" for picks).

### "Could it work?" under Acquire (Dec 25, 2026)
- `DP.partSay(t, p, u)` (pages-suitors.js) is the seller's side of `DP.fitSay`: u is what the team loses with him (`E.useValue(t, [], [p], L)`), so its numbers are negative. Somebody the team is built around (`DP.core`) never gets
  "not contending" or "adds little" as a reason to go. "In their best lineup" counts healthy players by projected WAR; a player at or below a free agent has no number there.
- When nothing under Acquire helps both teams, only the three deals that come closest are shown, those that are worse for both last; the rest are one press away. check_suitors.js works every sentence out again for all 379 players worth something.

### Before the launch: what is private, and text from outside (Dec 25, 2026)
- `tools/test/foreign_check.js`: every free text in data/ gets a tail that starts a script where a page doesn't escape it, and every page is opened with such values in all its address parameters. A page that shows a new field from a source needs `esc()`: a
  club's name from Tankathon had none in the Draft Center. `check_docs.js` looks for e-mail addresses, keys, folders of somebody's computer and names of people in the league in every file; it says the place, never the text (its output is public).
- The people in the league's draft sheets are matched to teams by fingerprints (`PEOPLE`, `person_key()` in tools/build_data.py). Since Dec 25, 2026 the two sheets under raw/2026-27/league say the team instead (the owner's answer to decision 16); the names are only in the repository's history. `person_team()` takes either. Two managers of the 2025 draft had left: their picks stand under the team that holds most of them today, as the build worked it out until then.
- Errors that go to a job's log can hold a subscriber's address (Gmail quotes it): `no_addresses()` in tools/alerts_email.py.

### Columns that line up (Dec 25, 2026)
- A number that has something behind it (a rank and its value, a record with its place and move) gets a slot of its own in `em`/`ch`: `.rkhub .rk-v`, `.rkhub .gr`, `.st-pl`, `.st-mv` in assets/app.css. The widths fit the wide font too (`DP_WIDE=1`), and `look_check.js` measures them.
- `.rk-n` is used twice: in the Prospect rankings on a phone (9rem wide) and in Power's "Every ranking side by side". The second one undoes the first one's width; a third use should take another name.
- From 1000 px the side menu is 236 px wide, so a page has about 740 px on a tablet held sideways, less than one in portrait. `look_check.js` opens every page at 1024 for that reason.
- In a `.lineup .slot` the opponent arrow is drawn before the games by `order` in app.css, though it comes after them in the markup, so the games of all rows end at the same place. A new mark in a slot goes in front of `.gms` or gets `order: 1` as well.
- A `.list-plain li` is a flex row: text with links in it is broken into columns. A list of sentences needs `display: block` (as `.mvlist`, `.st-no`), or one `<span>` around each sentence. `look_check.js` looks for both.
- "This week around the league" on the Dashboard has seven matchups: the visitor's own takes the empty place of a row (`@container` rules at `.mini-board`). With another number of teams in the league those rules do nothing.

## Sentences read team by team (December 25, 2026)
What each page says to all 14 managers was read once from start to end. What stays checked: `quick_check.js oneway` (every team, also another team's Team Hub seen by a visitor), `check_season.js`, `check_suitors.js`, `check_deals.js`.
- A player's place on a depth chart ("No. 13 of forwards", "their No. 2 defenseman", "worth starting") goes by `E.seasonWar()`: his season with the games he missed filled by a free agent. By `p.WAR`, which counts those games against him, a No. 2 defenseman back from a long injury was eighth, and one defense "with only 5 worth starting" had seven. "Wouldn't start" is still never written beside a gain for this season (`u.g0`).
- `DP.strategy(t)` and the Team Hub's strategy card are read by other managers too: "you" only when `t` is the visitor's own team.

### Numbers checked against the raw files (December 25)
- `DP.outNow(p)` (player.js) says whose next game it is: a hurt player's club plays, he doesn't. Use it wherever games ahead are shown.
- The Trade Machine's "In short" names the money only when the team's own cap room (IR back) moves the same way; the money part of the model
  also moves when a salary and the cap space that pays for it change hands together.
- The World Juniors page knows a drafted player only if he is in `DP.players`; a few who are playing aren't, so its list of drafted players nobody has is
  "of those the site rates".
- The cap space for the summer (planner, My plan, auction setup) has HQ's expected contract calls in it until a team makes them. In the room a one-year call
  takes out what HQ expected for the seasons after it, so 2028-29 can differ from the planner by that one contract.
- `U.m` has no nudge for half cents on purpose: with one, a $10.85M salary read $10.9M there and $10.8M where `toFixed` is used by itself.
  Contract prices are whole cents where they are worked out instead (`cents()` in engine.js: `E.resignOptions`, `E.extPrices`, `E.htdPrice`), half a cent up like `c100` in the auction room.

### Papers and pictures of the auction room (Dec 24, 2026)
- No check reads a picture: the 40-second film showed "HQ estimate" for a day after the estimates left the room. After a change to what the room shows, rebuild all four: `build_auction_commissioner.py`, `build_auction_guide.py`, `build_video.js auction`, `build_news_card.py` (the picture for the chat; all in tools/guide), then the owner's dated folder on `main` (`docs/wip/worksum/folder.py`), which holds copies.
- The picture under a link in a chat (`og:image` in index.html) showed the site of November, 69 pages in the menu, until December 25: `node tools/guide/build_link_card.js` takes today's screens. Another look of the site:
  build it again under a new file name, since chats keep the old picture by its address.
- In `act()` (pages-auctionroom.js) a button pressed inside the dialog never hands the keyboard on by its name: every team has a "Save", and the page slid to the first one.
- `test-night.js` prints only the way to get cloudflared that works on the computer it runs on, and uses a `cloudflared` lying in the project's folder first. `check_auction_testnight.js` plays Windows and both kinds of Mac.

## Ideas no manager would send (December 25, 2026)
All 112 deals of "Search every team" were read for the 14 teams and held against the league's 29 trades on file. What came back again and again is held back in `DP.dealPick` (pages-dealkit.js); no value, projection or price changed.
- `d.late`: such a deal comes after the others and only while the list has fewer than `ENOUGH` (5) without it, so a list can be shorter than eight. In it: somebody on either side who is probably not for sale (`DP.core`); a first-round pick each way with
  only prospects beside them (none of the 29 trades; still there under "Draft picks"); a team that isn't contending getting mostly players of 28 and up for its own player under 28, 3 years younger; a team in the race giving a regular for a prospect or a pick and losing 0.3 category wins or more this season (your own side may with "Build for later").
- One piece of yours goes to one team once and is in three deals at most. With a category chosen the most help comes first, but a deal with somebody who is probably not for sale, or with little in it for the other team now, still stands after the others (your own side's reasons don't count there).
- `check_deals.js` works all of it out a second way for the 18 choices of "Looking for" and "Aim". A new rule in `rank` or `late` has to be written there too (`late`, `why`).
- `DP.fitSay`: "Building for later" is the first reason of a team that isn't contending (a card shows two a side); a hurt player's place in the lineup is "once he is back", and nothing for one whose season is over; "comes too early" only when half of his projected value is in by the end of next season.
- Team Hub, Buy targets: players who are probably not for sale stand at the end, two at most, and say so.

The same rules on the other pages that name a player to add, drop or buy (read the same day, about 30 deals and all 14 teams):
- `DP.tooSoon(p, t)` (pages-dealkit.js): 28 or older, or gone after this season, for a team that isn't contending. With `DP.core` it is what "Balance it", the counteroffer (`notAdd` in pages-trade.js) and Make room's trades leave out. When only such a piece would do, the line names it and says why it is probably not a thing.
- Counteroffer: `gap` (what the deal costs the losing side now) is also the most a piece may cost the side that adds it.
- Make room: `M.pick` gives every way there is, `M.best` what the page lists: nobody worth `DP.HOLD` or more, nor a core player worth 1 or more, is dropped or left unsigned; a trade that costs as much only when nothing cheaper is enough. Nothing left: `R.dear` and the "Not without trading somebody good" box (mostly for large amounts in later seasons).
- "Which one player would help most?" leaves out `DP.core` too and counts the cap with the injured players back, as the rentals above it do.
- Every deal under "Build for later" brings something of what was asked for that is still there after this season (`isNow` in `DP.dealPick`).
- check_deals.js and check_season.js have their own copy of these limits; the names tell which: `lasts`, `dumb`, `built`.

### The list of December 25, played through (Dec 25, 2026)
- A practice auction keeps how it was started (`P.o` in `AU.practice`; null for "Try it as a manager"), so "Start a new one" can make another like it. The button stands in the money line once the roster is full or everybody is sold: Milwaukee has two open spots, and two wins were the end of the room.
- `P.format` (pieces.js) puts the first piece of the fullest pile into a big place nobody else is at home in. `fit()` keeps the height of a piece that needs 80 pixels or less when a room is too small for all: the others give.
- `.co-big` (a card with the big picture) centers with a fixed margin, not `auto`: the ✕ of the quick view floats, and a grid or a picture with `auto` keeps clear of it.

### The auction read by a stranger (Dec 25, 2026)
- A max's `at` and a lead's `_from` (auction-core.js) are when it counts as made, not always the record's time: `madeAt()` puts a bid after every one already on that
  player, so a clock put back between two equal bids doesn't turn them round. The referee does the same (`made_at`). The records and the history keep the server's time.
- `node tools/test/check_auction_core.js` has every pair (max, typed bid, nomination) from 5 seconds apart to 50 seconds back in time, both ways round the team order.

### The auction room before the league is told (Dec 25, 2026)
- The owner wants no word about the offseason auction in Saturday's message to the league. So the site doesn't bring it up either: `auctionRoom` in config/league.json is `"link"` (`DP.auctionQuiet()` in util.js, `DP.meta.auctionRoom`; missing counts as "link"). Then the section isn't in the menu, the search, What's new, the words or the texts, and "My plan" stands under My Team. Opening any of its pages by a link sets `dp_aur_link` on that device and starts the site once more; from then on it has the section. The preview (`DP.STAGING`) always shows it. `"menu"` gives it to everybody.
- A new text that names the auction room outside its own pages asks `DP.auctionQuiet()` first. Test: `node tools/test/joined_check.js auction` reads 14 pages as a device nobody has sent a link to (`quiet: true` in page_kit.js; every other check has the section).

### The newest pages on other days (December 25, 2026)
Read on Dec 26, 27, 28, New Year's Day, the days around the World Juniors final and the trade deadline, in the playoffs, in July, in a season set to 2027-28, and offline.
- `DP.scoreOld(sc)`: a score that never became final and whose week is over by eight hours or more (no refresh came through, or the copy kept offline). Such a score is "last score
  seen" (`U.wkIs(name, final, old)`), without odds. `DP.weekPast(n)` alone is too early for it: Sunday's late games end after midnight.
- Between a lock and the first live score, `score.json` still holds the week before. The Dashboard then names this week's opponent itself (`data-note="noscore"`).
- A week is named with `U.wk(E.weeks[i])`, never `'Week ' + n`: in the playoffs that is "Playoffs round 1". `E.lockWeek()` is null in the week of the final; `DP.lockWeekNo()` is
  the last week then.
- After the trade deadline `DP.fitSay` says nothing about this season, so a card can end up without a reason; the last lines of the function see to that.
- Playwright's moved clock replaces `performance.getEntriesByType` too, and `DP.offlineOn` saves nothing then: for an offline test make the visit first, move the clock after it.

### Small things that were left (Dec 25, 2026)
- `DP.poWithScore(po, live, words)`: the second number beside a team's playoff odds (with this week's live score) is shown only where it reads differently from the first, and always with what it is.
- A table with a cell over two rows gives its name column `class="stick"` and itself `hasstick`: on a phone the first cell of a row stays put, and in the second of the two rows that is another column.
- Build your room: which way of building (dragging on one screen, or pieces under each other) goes by the window, 900 px, and the board is told (`narrow`). It decided by its own width before, and from 740 to 860 the pieces lay over the words below.
- In a playoff round the season is simulated again after every new score: `oneRun()` in pages-overview.js lets the pages that ask meanwhile wait for the same run.

### Make it yours: the palette button and the page of all choices (Dec 25, 2026)
- The owner never found the 90 schemes in the right column of Settings. The button at the top right (`#themebtn`) now opens `DP.colorPanel()` (pages-yours.js, in the part that comes right after the first page): the quick view's dialog with the class `pal`, under the button on a wide screen, from below on a phone, nothing dimmed. Without that code the button does what it did before (`DP.flipTheme()`, also the search's "Dark mode").
- `DP.lookUi` is what the panel, the page `#/yours` and Settings share: choosing (`set`, `undo`, `plain`, `any`) and the pieces (`tiles`, `dots`, `part`, `gb`, `themeSeg`). Undo keeps only the colors and dark or light, so an import or another text size in between isn't taken back.
- A tile is the site in small (`.mz`). A scheme of the style sheet needs its two attributes only; a made one is worked out in 2 to 3 ms, so `LK.fill` does them for 7 ms a frame. Shown one group at a time: 180 at once were 0.4 s on this machine.
- The page follows a choice in place (`DP.pages.yours.fresh`): what depends on the colors by CSS needs nothing, the rest is marked or redrawn, no `DP.render()`. Another page behind the panel is drawn again once the choosing pauses (charts and words like "green").
- "As a color-blind eye sees them" is an SVG filter with paint.js's own matrices (`PAINT.EYES`): `feColorMatrix` works in linear light, as they do.
- `DP.NO_MENU` (app.js): pages by address and search only. The team colors survey is there since the owner said "can be a future addition"; take it out of that list and give it a tab in `HUBS` to bring it back.
- Settings has the short version of Look; its ids (`set-scheme`, `set-clear`, `set-own` and so on) stay, texts link to them. Pictures for the owner: `tools/guide/color_pictures.js`. Test: `node tools/test/yours_check.js [panel schemes page wide place]`.

### The roster next season, spot by spot (Dec 25, 2026)
- `assets/js/auction-roster.js` (`DP.nextRoster.mount(box, o)`) is the one piece behind the builder's piece 16 (letter `s`), the same piece in one's own layout, "Spots" and "Seasons" in the draft room's roster bar and "Roster next season" on a phone. It counts nothing: money, spots and the most one bid can
  be come from `A.room`, `A.capFor` and `A.seasonRoom`, contracts from `A.tradable`. "What if I win him" is a copy of the auction in which he is led by me at that price (`NR.then`), read by the same functions, so it can't disagree with the room either.
- The league's roster count is by spots, not positions. `NR.place` puts the dearest into the lineup's places, whoever is only led on after them, the rest on the bench, and an open spot where the lineup is short by the largest share.
- Its own buttons draw only itself, at once: `AU.redraw()` waits in a busy room.
- The builder's practice auction starts from the real rosters and caps now (`make(kind, me, real)` in pages-rooms.js, `hqSetup`), the example rooms from made-up ones as before. The other managers there fill at most half of their open spots before you come.
- "Build your room" starts with it in place of Rosters (`STARTS` in rooms-build.js, and one's own layout when it has none of its own, pages-auctionmine.js). Its tiles stand three across from 265 px on, so that forwards, defense and goalies are in sight at 1366x768 while building; the rows take
  spare height with flex, not `fr`: one name on two lines made every row as high as itself.

### One player, big, and the bell on one player (Dec 25, 2026)
- `assets/js/auction-big.js` (`DP.bigOne`): who stands there (`aur_one` on the device, `aur_big` until December 26: closes next, newest, one player) and the bell, for the builder and the room. `sel(c)` in both rooms can now give a player without a lot (`off`): the bid box and "Bids on him" say so and never fall back to somebody else.
- The server keeps the bell in the same `alerts.json` (`tell: {pid: {up, out, hour}}`) and asks `goes(t, kind, it)` wherever it asked `kindsOf(t)[kind]` before. So there is one list of alerts, with the same rules for doubles, quiet hours and what is no longer true; every alert about a player carries his `pid` for it.
- The star a bell sets goes with the bell (`s` on the entry), one somebody set by hand stays; a star taken off takes the bell along.
- `tools/auction_invite.py` reads the weekly email's list with `read_list(imap, look=True)`: reading it the usual way marks new sign-ups as seen, and their welcome email would never go out. `already_emailed()` doesn't count a message that begins with "[Test]" any more.

### After a fresh review of those three (Dec 25, 2026)
- `DP.applyLook()` returns false when the browser's storage refuses the worked-out colors: they show for this visit, and whoever called it says that they won't be kept.
- The page behind the color panel is drawn again with `DP.renderSoon()` while something half typed stands on it (a chat message, a setup code), else at once.
- Whatever leaves players out has to say so in its other sentences too: "nothing he has closes the gap", "only X would do" and "no single move frees that much" were written when nobody was left out. `check_deals.js` works the first two out for itself, `M.most` (pages-makeroom.js) is the most a set of moves can free.
- `DP.core` is remembered per lineup lock: over a lock an open page and a fresh one disagreed about who is probably not for sale (`check_warm.js`).
- A counteroffer of two pieces is only looked for when no single piece that may be named does it (`pairs()` in pages-trade.js, the 40 pairs that promise the giver most); each of the two has to count.
- A copy whose week is over but whose score is from the middle of it shows no odds (`DP.oddsGone(sc, odds)` in pages-live.js): they were for games played since.
- "In the minors, not counted" leaves out whoever is in the picture already: 45 prospects who graduated (13 of the 14 teams) stood in a spot and in that list too. Spots and money were right. `rooms_check.js build` counts all 14 teams.

### Ten small leftovers (Dec 25, 2026)
- Chances: `U.odds` (win), `DP.poPct` (playoffs, title, seed, draft place), `DP.catPct` (a category: exactly 0 or 1 is certain there, a team without a goalie). `U.pct` is for shares and records only. `check_season.js` reads the pages for it.
- Live from 1280 px: one's own matchup left, the others and the goalie minimum watch right of it (`two()` in pages-live.js). "Open all matchups" (`.lv-all`) stacks them as before.
- A chart in a card of half the width is drawn at `C.half()`, not at a fixed 560: the drawing shrinks with its card, and its letters with it (6.5 px at 1024).
- `DP.oddsGone(sc, o)`: the score is older than the last day of its week, and that week is over by the clock. The odds of that day are left out then, the score stays with its date.
- `DP.getSim(cb, no)`: `no` is called when a season simulation breaks off (`opts.fail` of `E.simSeason`), so a page never waits for a result that isn't coming.
- The counteroffer looks for one piece first, and only when none does it for two (`pairs()` in pages-trade.js), by the same rules about who may be named.
- Make room doesn't offer "salary for salary" (a dear player out, a cheaper one back). On December 25 only two of the 14 teams were short in any of the three seasons, both once their injured players are back, and both had cheap ways out already: too few cases to tell whether its ideas would be good ones. The Trade Finder does it.
- Two words that belong together (an initial and its name, a number and its unit, a pick's year and round) stand in a `.nw`. On a phone a link alone in a `.nw` grows to a thumb's height; in running text use a no-break space inside the link instead.

### What a nightly check must not take for granted (Dec 25, 2026, the switch rehearsed up to Monday's lock)
A check in `CHECKS` (`tools/nightly_health.py`) that fails for 72 hours is an email to the owner, so it has to hold on every day of the week and on the day of a switch. Found by running the refresh with the clock on December 26, 27 and 28:
- Take tags out with `/<(?=[a-z/!])[^>]*>/gi`: "<1% chance" is text, and `/<[^>]+>/g` eats the sentence up to the next tag.
- On a Monday before the lock the next week's lineups are the ones to set (`DP.weekLu`), not `E.baseline`.
- Two teams short of the goalie minimum both lose GAA and SV%, so both can have lost a week (none of the first 84 matchups). A week's result is read with `E.seat(g, t)`, never from `g.sa.L`: see "Ten small wishes" below.
- A projection update dated tonight, or 7 or 30 days ago, takes that window's reasons on What moved with it (`tools/model_breaks.js`).
- `go_live.sh prepare` stops when a document changed on both branches. After the merge by hand it goes on from there; it used to refuse that commit.
- In a script, never let a loop that changes the index read straight from `git diff` (`git diff ... | while read f; do git checkout ...`): `git diff` may hold the index until it has
  ended, and the loop stops with "index.lock: File exists". It hit `prepare` 8 times out of 12 with a document changed on both sides. Take the whole list first.
- `back` keeps the preview's files, so a fix made straight on `main` after the switch and not yet brought over by `prepare` would be in neither version: it lists them.

Then all checks on the real data of ten nights from December 19 to 25 (a commit's `data/` and `raw/` laid over the code, the clock ten minutes after its build). What a check has to expect there:
- **Fantrax out of reach for days**: its table is a week behind the calendar (`E.actual().done` under the weeks that are over). Power Rankings, Weekly Results and Records count such a week themselves, the
  standings wait for it. A note about old data stands above every page, so "the first line of the page" isn't the page's own; alerts have another text after a day.
- **Monday from the last game to 2 PM ET**: the score is final (a card says so in capitals) and there is no chance to win. After the lock the stored values are of the week before until the next refresh.
- **A refresh while games are on**: a goalie's start of tonight still counts as left, a season line can lack tonight's game, ice time may include it.
- **Rosters change**: an injured starter goes to IR instead of being dropped, somebody healthy stands in an IR slot. A check that needs an ordinary team makes it up (`trylineup_check.js`).
- **An evening in the league is already tomorrow in Greenwich**: the nightly files its values under the UTC day, so the League Feed's newest day can stand above a trade made that same evening.
- **After the trade deadline** a deal counts from next season: next season's cap, no "win more this season", no IR question (`E.nextOnly()`, `E.tradeL`).
- **Counts**: "more than 5 of these today" was 5 or 6 on several nights. Ask for more than none, and make up the case that has to be found.
- **The World Juniors**: from the first morning with results the real tournament's scores are in `data/research.js`, so a check with invented scores starts from an empty one, built at its own time.
- **Things that grow**: the data files by some 5 KB a day, the World Juniors page by a quarter with all its results, the line changes by a third in a full week. A budget (`speed_budget.json`) is
  written from the fullest night, not from today's.
- **Chance**: `monkey_check` takes its seed from the day, so every day's walk is a new one (`--seed=20270115` tries a day ahead). Simulated odds need enough seasons for what is asked of them: 300 were too few to see one round's effect.

### Pictures in Safari's and Firefox's engines (Dec 25, 2026)
`tools/test/eyes.js webkit <folder>` photographs 19 places on a phone, some of them again in light, on a small phone, a tablet and a laptop, from a small web server of its own. A check says
whether something is cut off; only a look says whether a page is right. "Site checks" makes them on every push to the preview (the two `room` jobs) and keeps them for a week as
`pictures-webkit` and `pictures-firefox` in the run's files. They fail nothing.

### The league's room: one setting (Dec 25, 2026)
- `auctionLayout` in config/league.json is read by `room()` in tools/league_notes.py (code, link, or the whole copied text) and becomes `DP.meta.auctionLayout = {l, n}`, only when there is a layout in it; `DP.leagueRoom()` in util.js gives it to the pages. `tree()` there knows the shape of a code, not the pieces; `P.read` does. `check_season.js` holds the two against each other.
- Settings changed on the preview branch start no nightly run. So `own_numbers()` in tools/assemble_site.sh writes this one into /staging/'s data at every deploy (`league_notes.py --into`): the preview's own, or the live site's when it has none. That script runs from main, so it works from the day main has it; until then the preview gets the setting with the next nightly run.
- `AU.LAYOUTS.league` (pages-auctiondraft.js) is `mine` with another tree. `layoutKey`: the address, then this device's pick, then the league's room, then the draft room. The code of "Build your room" is fetched before the first drawing only where it is needed (`ownRoom` in app.js): not when the setting is empty, not on a phone, not for who picked the draft room (`parts_check.js` counts it).
- The checks open the draft room whatever is set: `ask_kit.js` takes `auctionLayout` out of the data as it arrives. A check of the league's room puts it back after the data (`auction_ownroom_browser_check.js`).

### The draft room (Dec 25, 2026)

- `#/draft-room` (`pages-draftroom.js`) runs `draft-core.js` (`window.DPD`): in the browser for practice, on `tools/auction-server/server.js --room draft` for the league. What it does and what is open: docs/wip/DRAFT_ROOM.md.
- It is quiet like the auction room: `draftRoom` in config/league.json ("link" or "menu", `DP.meta.draftRoom`; missing = "link"), read by `DP.draftQuiet()` in util.js. While that says yes it is in no menu, search, news or page (Draft day's link too: `roomLine`). Opening `#/draft-room` sets `dr_link` on the device, and from then on that device has it. A news entry about it has to link to `draft-room` as its page, or it isn't held back. Checked by `ONLY=4 node tools/test/draftroom_check.js`. The first visit opens the
  site anew once (the menu has to change), as with the auction room: a check that goes from page to page needs `dp_dr_link` on its device beside `dp_aur_link` (page_kit.js and day_kit.js set both).
- Its three scripts are a part of the bundle of their own (`draftroom` in index.html). `DP.draftRoom`, `DP.draftBell` and `window.DPD` exist only once it is there: other pages go through `DP.waitParts(['draftroom'], ...)`. A device that is signed in to a draft gets it four seconds after the start of the site, for "it is your turn" on every page.
- The players' countries are written out in the list (`LAND`): the class has "Sweden", the NHL's lists "SWE". Players drafted this June whom Fantrax doesn't have yet (ids `n<NHL id>`) have no player page: their link goes to the Prospect Radar's report.
- `draft-core.js` has the functions the server calls on `auction-core.js`, under the same names (`create`, `apply`, `tick`, `view`, `logAfter`, `leave`, ...): a new call in server.js needs both. `lots`, `done` and `maxes` in a draft's state are empty and only there for the server. `A.say` turns the server's sentences ("auction") into the draft's.
- A server folder knows its room: one with an auction in it isn't opened with `--room draft`, nor the other way round.
- Players are ordered by where they go in the NHL draft (`A.slot`), public numbers only: a Tankathon rank next to the same pick of the last draft. No model value is sent to the room or shown in it (the pool keeps a fixed list of facts, `check_draft_core.js`).
- Messages: `alerts.js` sends for both rooms. `draft-alerts.js` is its `kit` for a draft (which kinds there are, what each says, what still counts after a quiet night); without a kit every line runs as the auction's always did. One key per pick, so "still your turn" replaces "your turn" on the phone.
- The commissioner's own alerts (a team has been up for a day) are the record `'*'` in alerts.json, beside the teams' and only in a draft: `whose()` in server.js picks it for a sign-in without a team, or with `cm` in the request for one that is both. One browser has one push address for both records: subscribing under one leaves the other alone when it is the same sign-in, and `web.also` tells the page not to unsubscribe the browser when only one of them is switched off.
- How long a team has been up is `DPD.waited(S, at)`, never `at - S.turn.at`: a resume moves `turn.at` (the second message counts from there), `turn.from` and `turn.off` keep the real start and the time that doesn't count.
- The page's push subscription is registered under `assets/drpush/`, the auction's under `assets/aupush/`: one device can have both.
- `--passwords-from <folder>` reads the hashes in an auction's `access.json` at setup (`otherKeys()` in server.js). They are copied, never followed.
- An outage: with a clock running the server pauses (`cm.pause` with `back`), without one it only says so (`cm.away`; `S.away` until the turn changes).
- On a phone the notes about the draft itself (no connection, paused, away) stay with the sticky top line, on a computer they have a line of their own (`stateHtml`). Nothing is drawn in the half second after a tap wakes the sound: a line that vanished there moved the page under the finger.
- Draft day's "Take over the picks" (`fromRoom` in pages-draftday.js) marks the board `rm: 1`, so the line above it says where it came from.
- Tests: `node tools/test/check_draft_core.js` (rules, 200 random drafts, two moves at once), `check_draft_server.js` (14 teams, a crash in the middle, the auction's passwords, an outage), `check_draft_alerts.js` (what is sent, to the stand-ins), `draftroom_check.js` (Playwright: a practice draft on a laptop and a phone, then a real server with three browsers and a TV), `draft_drill.js` (Playwright, about 3 min: 15 browsers draft all 3 rounds while two phones lose their line and the commissioner changes things). `check_draft_random.js`, `check_draft_days.js`, `check_draft_deploy.js`, `draft_network_check.js` and `draft_mischief_check.js`: the table in docs/wip/DRAFT_ROOM.md.
- The rules are written down three times on purpose: docs/wip/DRAFT_ROOM.md "The rules, exactly", `tools/test/draft_books.js` (from the document) and `draft-core.js`. `check_draft_random.js` holds the last two against each other: a rule changed in one only is a failure with a seed.
- The server keeps a move under a key made of the sign-in and the move's id (`moveKey()`), never under the id itself: a check that looks one up in `records.jsonl` has to make the same key (`keyOf()` in draft_network_check.js).
- `ui.closeModal()` leaves the closed dialog's words in the page: a check has to ask whether a button can be seen, not whether it is there.

### Teams' own badges (Dec 25, 2026)
- `assets/js/badge.js` (`window.BADGE`, also for node): 12 shapes, 12 patterns, two colors, one to three letters, a drawing, or both (16 drawings in there, 86 more in badge-art.js): nothing close to a club's or a company's logo goes in there. One code says it all,
  `shield-stripe-0b2a5c-f2b632-crown`, in config/league.json (`teams[].badge`), in a manager's answer and in a link (`#/team-colors/SPG?badge=...`). `BADGE.read` is strict: anything else is null and the team keeps its square.
- `U.teamBadge` draws it (`U.badgeOf`); the share pictures paint the same paths (`BADGE.paint`). Under about 30 px (every size but `lg` and `xl`) a pattern the letters can't be read on is left out, and the second color goes around the edge.
  The letters are paths, not a font. Patterns are cut to the shape by arithmetic, so no drawing needs an id or a clipPath.
- A drawn badge keeps the team's letters underneath, unseen (`.tbadge.drawn > i`), so it takes the room the square took and stands on the same line. Don't take them out: the rows move.
- A new shape, pattern or drawing also goes into the lists in `tools/league_notes.py`; `check_badge.js` compares them. A name of four letters or more is a drawing, three or fewer are letters. Never rename one that is in the settings file.
- "Use it on my device" is `dp_mybadge` (`U.tryBadge`): that team's badge on that device until the settings have another one for the team than they had then.
- One of the badge's two colors is always the team's color (`teams[].color`, charts and bars). `DP.sortColors` changes it in the badge when a team gets its backup color.
- An auction shows a team's badge only while the team has the color it had when the auction was set up (`U.roomBadge`).
- Tests: `check_badge.js` (code, drawing, contrast, nothing changed without one), `badge_check.js` (the page, and nine others with fourteen badges), `teamcolor_check.js`.
- **More logos (Dec 27, 2026; the owner: "If there are other options for team logos would be cool as well").** `assets/js/badge-art.js` is written by `tools/badge_art.js` from [game-icons.net](https://game-icons.net) (CC BY 3.0: free to
  use and to change with the authors named; they are, under the drawings on Team colors and on Data & Updates. Keep both lines). It is 47 KB packed, so it comes with the page Team colors only (`part:badges` in index.html). A badge in the settings
  brings its one drawing along (`art` in data/league.js, `league_notes.badge_of`), one tried out on a device keeps it in `dp_mybadge`, and a page that meets one it hasn't got fetches the file once (`fetchArt` in util.js).
- `free` is a logo without a frame: the drawing or the letters with a thick outline in the team's color, and with `ring` a second one. What is inside has 4.5 to 1 on the outline, so one of the two shows on any page. Other patterns do nothing there.
- Letters after a drawing (`…-gator-WG`) stand on a ribbon, on the large badge only: in a table they would be 3 pixels high.
- "Made for" a team: the drawings whose words (`LIST` in tools/badge_art.js, `WORDS` in pages-colors.js) are in its name; a name that says nothing gets others than the next team. It follows a team's new name by itself.
- Left out: a keystone (at any size it looked like a T-shirt next to the sweater), and a picture file of a team's own (it needs somebody to put it on GitHub, and most pictures people have belong to a club or a film).
### What the message to the league promises (Dec 25, 2026)
`node tools/test/yours_check.js first` holds the site to it. Two pages that change nothing on the site (`ASIDE` in jump.js: the team colors survey, the style guide) come last in the search unless their whole name is typed.
The color-blind before and after takes your team's average week only when it has a good and a bad number in it, else the first team's that has both (`both()` in pages-yours.js; the text names the team).

### The advice, read as a long-time manager (Dec 25, 2026)
- `E.projectYears` has a floor of 20 projected NHL games: a veteran under it (past the prospect model's age) gets 0.0 WAR for every later season, not a low number. Tonight that is one star, Igor Shesterkin (5 games, out for the season). Without the floor he stands at 3.0 next season; his dynasty value is -9.2 both ways, because at $12.2M dropping him is the cheaper path either way. `DP.laterNote` says it on his page. A later model change should let such a player use `E.futureWar`.
- `M.deal` (Make room) holds its price against two lists: dynasty value, and what our own trades paid (`DP.ourPrices`). A star on a big contract is close to nothing on the first (Cole Caufield 1.1) and not on the second (8.9).
- The IR card on the Team Hub offers a Minors slot only under the graduation limit (`minors: 0` otherwise), as Make room does.

### Seven managers' pages against the raw files (Dec 25, 2026)
- `E.teamCats(weeks)` without a second argument counts from week 1. What a page shows as a category rank is over the weeks to come: `E.teamCats(weeks, E.openFrom())`, the words for it are `DP.catsOver()` (the Signing Sim had other ranks than the Team Hub).
- `DP.callUp.list(t).none`: minor leaguers who graduate this season and are in no lineup still to come. They get no row and no verdict, only a line (`noneText`), because "What needs me today" names them and leads to that card.
- A pickup shown as somebody's best needs `DP.pickupGone(a)` beside it: the value counts on after the team dropped him.

**The auction room against the raw files, team by team (2026-12-25).** All 14 teams' next-season sheets, contract calls, pool, bid window and
exports were worked out again from raw/ and config/ and compared with the text on screen. Who is in the minors is counted in one place,
`DP.nextRoster.minors(S, team)` (auction-roster.js): a graduate with a contract call never counts there. With today's contracts bids alone can't
put a team over a later season's cap (each team has more room in every later season than next season), so that warning is only seen after trades,
other contract calls than the defaults, or with a lower cap.

### Seventy players and 25 trades against the raw files (Dec 25, 2026)
- A player who is dropped keeps his old contract type in the data (`p.ct`, 13 players tonight), which the projections of a next deal use. A page that names a contract asks `ui.ct(p)`: "FA" for anybody without a team. His value history stops on the night he left (`null` from there on), so a "now" beside it is `p.DV`.
- `p.cgps` with no `p.cgp`: his NHL page was never read (13 free agents, all with NHL games behind them). Show a dash, not 0.
- MoneyPuck's `d` and `gsax` (`DP.mpRows()`) are taken from the expected goals as shown, with one decimal, so the two numbers and their difference agree on every page.

## The order to drop in counts what he may still become (2026-12-25)
mcianfrani's list had Denton Mateychuk (22, $3.8M for three seasons, $5.7M of dead cap) before Tye Kartye (no dead cap). `E.dropCost` = dynasty value + dead cap, and a bad contract's value stops at its dead cap (he
can always be dropped later), so for all of them it is about 0 whoever they are: the chance that he turns out well was nowhere. An average over the paths is worth more than the path of the average.
- `E.dropUp(p, y)`: his value over the floor, expected and ceiling paths of `E.dvRange` at 0.3, 0.4 and 0.3 (the usual weights for a 10th, 50th and 90th percentile) less the expected path alone, never below 0.
  `E.dropKey` puts it on top of the drop cost before the steps of 0.5; less dead cap, fewer starts and less dynasty value follow as before. Mateychuk 0.2 + 1.4, Kartye 0.9 + 0.
- Only the order: `E.dropCost` and the "dynasty value lost" on the pages are what they were. Make Room says "more if he still turns out well" from 0.5 on.
- It is 0 for anybody whose contract ends this season, and for the old: Sergei Bobrovsky (37, $19.2M of dead cap) stays near the top, because keeping him costs twice that.

## "Probably not for sale" stays at under 25 (2026-12-25)
Asked when Matt Boldy (25, worth 17.3) stood in ideas for two veterans: should `DP.HOLD_AGE` fade (full until 24, gone by 27), or go by age and value? Not by this league's own trades (`node tools/research/hold_age.js`):
- Players worth 3 or more and signed past the season, traded in the 29 trades on file: up to 23, 6 of 73; 24, 2 of 11; **25, 4 of 9** (LaCombe, K'Andre Miller, Cozens, Broberg); 26-27, 2 of 15; 28 and up, 6 of 47.
- Log score of a rule against none, each player tried on the others: under 24 +0.3, under 25 -0.1, under 27 -0.9, the fade -0.3, by age and value -0.5; by the league's own prices 3.2, 1.4, 0.6, 1.4, 1.1.
  Under about 2 it is luck, so nothing beats "under 25", and under 24 would only offer more of them.
- The return: a signed player under 28 went for mostly players of 30 and up in 1 of 10 real trades (Laferriere, by today's values); in the ideas 3 of 15. Too few to tell apart.
- The fade would swap 6 of the 70 first ideas (five a team) and leave Boldy's in: his team contends, where the line is 10, and 17.3 fades to 7.4. A flat line at 27 swaps 9, his three among them, against what the league does.

- Last season's games are read from `p.s25`, not `p.h`: the published site sends the season lines after its first page (tools/bundle_site.py), and values that wait for them jump. `moredata_check.js` found that.

## Goalies come back to the pack (2026-12-25)
A manager asked why Jesper Wallstedt (23, $0, 20 wins in 32 games) was the 5th most valuable asset of the league, above Cale Makar.
- `node tools/research/goalie_keep.js`: 21 NHL seasons, 339 goalies; the value the site would have given at the end of a season (the build's own mix of preseason and season) against what the goalie
  gave 1 to 6 seasons later (0 if he left the NHL). `goalie_aging.js` had fitted a factor per horizon before comparing curves, so it never saw that the level was too high.
| Goalies with 20+ games | +1 | +2 | +3 | +4 | +6 |
| --- | --- | --- | --- | --- | --- |
| Worth 4+ now (268): real | 5.1 | 4.4 | 3.7 | 3.0 | 1.9 |
| ... the age curve alone, until now | 6.7 | 6.3 | 5.8 | 5.0 | 3.6 |
| ... with `E.G_KEEP` | 4.6 | 4.3 | 4.0 | 3.5 | 2.5 |
| 22-25, first season of 4+ (24): real | 3.8 | 5.8 | 4.9 | 4.9 | 3.0 |
| ... until now / with `E.G_KEEP` | 6.7 / 4.8 | 7.2 / 5.2 | 7.5 / 5.4 | 8.0 / 5.7 | 8.2 / 5.7 |
| Under a replacement (381): real | 1.0 | 1.0 | 1.1 | 1.1 | 0.7 |
| ... until now / with `E.G_KEEP` | 0 / 0.9 | 0 / 0.8 | 0 / 0.8 | 0 / 0.7 | 0 / 0.6 |
- The rule: a goalie's later seasons start from 3 + 0.45 x (his WAR now - 3) (`E.G_KEEP`, in `E.ageWar`), then the age ratio as before. Squared error 11.12 -> 8.94 (x 0.80, 0.76 to 0.85 over goalies);
  fitted before 2015 and scored after 10.73 -> 8.78, back 11.68 -> 9.71, odd and even years the same. Looked at from the middle of a season (`--mid`, game logs of four seasons, 188 looks): x 0.79 (0.70 to 0.88).
- All goalies, not only the young ones: 26-28 and 29-31 were as far off (4+ now: real 6.1 and 5.0 next season, the curve said 7.2 and 7.0). A plain cut (x 0.7) gets 58% of the gain: it leaves the backups at nothing.
- The spread (`E.RANGE`) stays. Around the old values 27% of the goalies worth 4+ ended under their floor and 2% over their ceiling, now 14% and 14% (72% inside; all goalies 83%, 80% wanted).
- It agrees with money, too: the 2026 auction's goalie prices are $0.89M off the price line on average, $1.03M before (8 signings), and the league's own trades fit a little better (`E.fitLeagueLens` error 2.29 -> 2.21).
- Not changed: this season (WAR, rankings, odds), a goalie prospect's value if he makes it (`E.gPeak` is an average already), skaters (level without a pull in `age_war.py`).
- Effect on December 25: 22 owned goalies move, 13 by more than 2. Wallstedt 38.2 -> 23.3 (5th -> 18th), Oettinger 17.0 -> 6.1, Hellebuyck -3.3 -> -7.7, Ullmark 7.6 -> 3.3; up Commesso 3.1 -> 7.1, Murashov 2.5 -> 6.3.
- `share: 1` leaves it out. E.PROSPECT_MODEL 14 (goalie prospects already in the NHL move): `check_radar.js` fails until the histories are scored again (tools/rescore_staging.sh).

## Under 20 games this season: the later seasons (2026-12-25)
`E.projectYears` gave a veteran projected for under 20 games 0.0 WAR in every later season (Igor Shesterkin: 5 games, out for the season). 0.0 stood for "no forecast", but every sum took it for "worthless".
- What such players gave (`python tools/research/short_season.py`: skaters with half the games in one season and 1 to 19 in the next, 2017-18 to 2024-25; `node tools/research/goalie_keep.js --short`):
| Age | Skaters | Gone the season after | Real value, one and two seasons later | The normal path said | Goalies: real | The normal path said |
| --- | --- | --- | --- | --- | --- | --- |
| Under 26 | 82 | 27% | 0.39, 0.54 | 0.24, 0.27 | (9) 0.69, 1.23 | 1.32, 1.43 |
| 26-27 | 44 | 41% | 0.05, 0.18 | 0.18, 0.18 | (11) 0.58, 1.12 | 1.22, 1.22 |
| 28-30 | 50 | 38% | 0.15, 0.26 | 0.38, 0.35 | (32) 0.90, 0.55 | 1.62, 1.65 |
| 31-33 | 36 | 47% | 0.10, 0.07 | 0.23, 0.15 | (15) 0.09, 0.34 | 1.11, 0.90 |
| 34 and up | 24 | 88% | 0.12, 0.00 | 0.47, 0.31 | (18) 0.00, 0.00 | 1.00, 0.61 |
- The rule (`E.SHORT`, `E.nhlPath`): a regular of last season (41 games, goalies 25) keeps his normal later path up to 26 (age on January 1), then a fifth less of it with every year, nothing from 31 on. Squared error over six
  seasons, skaters: nothing 1.87, the whole path 1.59, the rule 1.44 (x 0.77 of nothing's, 0.59 to 1.00 over players; x 0.90 of the whole path's, 0.77 to 0.96); goalies 2.28, 2.28, 1.72. A handful of players (Werenski
  2022-23, Lehtonen, Price) make most of the difference to nothing, hence the wide range. How the ages were picked, and what stood here first: "Changes 9 and 10 looked at by a second tester" at the end.
- Old seasons have no injury lists: the retired and the ones nobody wanted are in these numbers. For somebody hurt and under contract the rule is a little low if anything.
- Left as it was: one with 0 projected games (no rates to go by: `p.r` is null; nobody owned today).
- **No jump at 20 games** (`E.SHORT.join`): with a hard edge one more projected game moved a value by up to 13.7 (298 owned players set to 19.9 and 20.1 games; 101 of them by more than 1). Three causes, all in
  `E.nhlPath`: the share of the path, a goalie's games (his normal season under 20, less what he missed above) and this season (0 under 20). Now all three grow from 10 to 20 games, for everybody, also without a full
  season before; the largest step from 19.9 to 20.1 games is 0.4. Error against the hard edge: skaters x 1.00 (236 regulars) and x 0.99 (727 others), goalies 1.723 -> 1.716 (85) and 3.770 -> 3.631 (542) (`short_season.py --few`, `goalie_keep.js --short`).
  A fourth: a regular under 25 with under 20 games was handed back to the prospect model (Will Smith 10.0 with 19 games, -3.7 with 21). Not any more while he has his whole NHL path (`stillProspect`). Nobody owned moves today.
- `value26` (the auction's price line) takes such a player's normal season too, as its comment always said.
- Effect on December 25: no owned player's value moves by more than 0.02. Shesterkin is 31.0 on January 1, so his later seasons stay at 0.0 (goalies of 31 to 33 gave 0.4 in all six; at $12.2M he is at the dead cap of dropping him,
  -9.2, either way). It counts for the next one to be hurt: with 12 games this season Matt Boldy would have gone from 17.3 to -8.0, now to 5.2; Quinn Hughes from 23.9 to -13.3, now 2.7; Sidney Crosby (39) to nothing, as before.
- `DP.laterNote` on the player page ("the 0.0 means unknown") shows only where the later seasons are blank, so it leaves such a player by itself. For a regular of 31 and up 0.0 does mean something:
  "Regulars of 31 and up who played that little gave next to nothing in the seasons after".

## Skaters of 34 and up with 20 to 41 games: tried, left out (2026-12-25)
They looked valued far too high (real value 3-5% of the model's), so a fade for them was tried like the one under 20 games (`python tools/research/short_season.py --few`, ten seasons, regulars of the season before).
- 40 of them, six with a model value over 0.5. Five gave nothing; Evgeni Malkin (41 games in 2021-22) gave 12.8 and 7.9 where the model said 5.5 and 4.0. The "3-5%" came from a line drawn at 40 games, which left Malkin out.
- Nothing for them: 2.4 times the error of the whole path. Growing from nothing at 20 to all of it at 41 games: x 0.95 for 34 and up with 20 to 59 games (0.66 to 1.00), but with the end at 45 or 50 games
  1.03 and 1.15: it hangs on where Malkin falls. Fitted on one half of the seasons and scored on the other: x 0.99, 1.00, 1.02, 0.99. (Six seasons ahead; with two it was 2.5, 0.94, 1.03, 1.16 and the same halves.)
- Goalies of 34 and up with 20 to 29 games (26) gave 0.05 next season, the model says 0.63; with 30 to 44 games (40) 0.88 against 0.94. Too few to fit, and small.
- Little at stake: the six such skaters projected on December 25 are worth 0.4 at most.

## A change of the formulas is named on What moved (2026-12-25)
Changes 9 and 10 (`gkeep`, `short`) are in `RULES` of `tools/model_breaks.js` beside the four of December 26. How that works: "A projection update names its players" below. They have keys of their own, so the night they
go live is their date, and the page has one block for them and one for December 26. That is why Wallstedt suddenly stands at 23.3, and the page says so.

- `E.weeksFor(rosters, teams)` (odds after a trade, Title Path) keeps `E.baseline`'s weeks up to `E.openFrom()`: a locked week can't be changed by a move. An independent recount of twelve deals (category wins, use
  value, cap, IR) and a season simulation written from scratch agreed with the Trade Machine to the shown digit, the odds within the noise of 1,500 seasons.
- **Browsers that hold something back** (`node tools/test/blocked_check.js [drawing|storage]`): some block the canvas, notifications, the clipboard or all storage. `getContext('2d')` can be null: ask before using it. Every page, the search, a card and an auction are opened that way.

## A projection update names its players (2026-12-25)
`tools/value_history.js` scores every night again when engine.js changes, so a change of the formulas is in nobody's move on What moved, and until now nothing said why a value stood somewhere else than the day before.
- `tools/model_breaks.js` has a second list, `RULES`: the formula changes (3, 4, 5, 7, 9 and 10 of [MODEL_CHANGES.md](MODEL_CHANGES.md)), each with a pattern that finds it in engine.js (`on`), code that takes it out (`off`) and
  its sentence. No step is shifted. The first nightly on the live site that has one is its date, kept in `model_breaks.json` beside the others.
- With the four `off`, the new engine gives all 1,314 players the old site's value (same data, `git show origin/main:assets/js/engine.js` against ours, December 25). The one exception is Alex Laferriere, by 0.005:
  the next price is $7.33M now, rounded as on the league's sheet, and was $7.325M. Change 5 moves no value, only odds.
  With all six `off` (9 and 10 came after): the same, one player by 0.01.
- `updates()` in value_history.js names the owned players a point or more off, up to 80 (`V.rules[].moved`). On a night the build's projections changed too, the two can't be told apart, so it is what the site said the night before
  (that night's files from git with the old formulas, `from`) and what it says that night. Without git, or for a formula change alone: tonight's value without it and with it.
  An update that goes live later is left out of both of an earlier block's numbers: December 26 keeps saying what the site said then, once 9 and 10 are live too.
- `DP.updateNotes` (pages-movers.js) writes one block a night for both lists: four names, up to four more of one's own roster, the sentences folded. The Prospect Radar has the block without names. The watchlist's table of NHL
  players keeps the value of the day of the star, so it says when the projections were updated since.
- The next formula change: one entry in `RULES`, its words without a semicolon (the page splits there). `check_why.js` tries each switch.
- `tools/rescore_staging.sh` sets `DP_PREVIEW=1`: the preview shows the note with its own night, but writes no date down.

## The color schemes by eye (December 25, 2026)
- All 90 schemes looked at on four pages, dark and light. `check_schemes.js` now also measures every pair of schemes (menu, page and accent): two that nobody could tell apart fail. Fifteen got another page tint or
  accent for it (Lagoon, Fresh ice, Frozen pond, Red line, Overtime, Zamboni, The old barn, Blackhawks, Flames, Panthers, Canadiens, Devils, Red Wings, Rangers, Lightning); keys and names stayed.
- **A club's row in `P.PRESETS`**: change only its light accent and how much page color it has. Its menu color and its dark accent are the player card's banner too.
- **A bar in the middle** (`.meter` without good, warn or bad) is blue, and gray wherever "good" is blue (Blue and red, Red-green, Light and dark).
- **A page color of one's own on the dark side** is never lighter than 0.23 (OKLab): at 0.29 every word could be read, but the red had to go so far for it that it was nearly white (`yours_check.js` measures it).
  Make it yours says when the page can't be as light or dark as the color picked, and when an accent looks like good or bad.
- **What only a color says** in the site's own scheme: nothing any more in the bars of "Category by category" (the names stand on their sides, the side ahead has the bold number) and on Aging Curves
  (`ends: true` of `DP.C.lines` writes each line's name at its right end instead of a legend, 13 px apart at least; ice time, which often ends where Hits or Blocks do, is dotted).

## Ten small wishes for the version after the switch (2026-12-25)
- **Clock times** stay in one piece: `U.tie` (util.js) puts non-breaking spaces between a time, its AM or PM and its zone. `U.leagueTime`, `U.ownTime`, `U.fxText`, `U.builtText`, the World Juniors times, the auction
  room's and the draft room's clocks go through it, and a new one should too. So a check that looks for "2:00 PM ET" on a page needs `\s` in its pattern, not a space. `look_check.js` finds a time on two lines.
- **A simulation that breaks off.** A place that waits for the season simulation is written with `DP.simWait(text, quiet)`. When a run breaks off, or gives no sign of life for `DP.partWait`, `DP.simNo()` turns
  every such place on the page into one line with "Try again" (`quiet`: a second place on the same page, only a dash). The button forgets the run and draws the page again. A place that isn't on the page's
  main part (the Dashboard's stakes) still gets the line at the foot of the screen. Checked in `quick_check.js once`.
- **Names in "What needs me today"** open the player card (`nm()` in needs.js, `ui.plink`). A link can't stand in a link, so a line with players in it (`li.nd`) has its own link lying over the whole row
  (`.nd-go`) and the names over that; a line without players is one link, as before. `DP.wjcTodo(team, true)` gives the World Juniors line with links. Checked in `quick_check.js needs`.
- **Who won a week.** The league counts categories, a week has no official winner. The site gives it to the team that won more categories, on every page: `E.seat(g, team)` has the matchup from that team's side
  (won, won by the other, level). When both teams miss the goalie minimum the standings add a loss for GAA and SV% to both (5-6-4 and 4-7-4); the week is then "won 5-4-4", and The Weekly says that both lost those two.
- **"Your team's colors"** (scheme `team`, no key of the 90 and not counted with them): `P.team(color, second)` in paint.js makes a row like those of `P.PRESETS` out of the team's color, `teamLook()` in look.js puts it
  into that table while the team has a color. Where the color comes from, first one wins: the answer to the color survey on this device (until the settings have a badge for the team), the badge's two colors,
  `teams[].color`. The color is the menu; the accent is the badge's second color, else a paler or deeper tone of the first, and white or black when all of them are too near good, bad or a warning.
  `check_schemes.js` measures fourteen made-up teams, `yours_check.js schemes` the tap, another team, a badge, the survey and no team.
- **A summer's draft from a CSV**: `tools/draft_file.py` reads the Draft day page's file and both of the draft room's, found by their names in the season's raw folder, its `league/` and the seasons' before. Several
  of them: the one with the most picks. A bad line used to stop the whole nightly (`int()`); now it costs that line and is a sentence in `DP.meta.draftNotes` (Commissioner Checks). Change a column in
  `A.resultsRows` (draft-core.js) or the Draft day page's CSV, and `check_draftfile.py` has to pass.
- **A deal in the making isn't lost** when somebody looks something up and comes back by the tab "Trade": `dp_tradeLast` (deals.js, an entry like a kept deal's) is offered in the hint's place on the empty Trade
  Machine. Not one that is kept, nor one that can't be made any more; Clear and taking the last piece out forget it. Checked in `deals_check.js`.
- **"Set it in Fantrax"** also stands on Weekly Matchup's lineup card, when there is a change to make, as in the Team Hub's lineup check.

### The new build with an answer of Fantrax that has changed (December 25, 2026)
- The nightly trial on staging leaves Fantrax out, so what the new `sync()` does with a real change was only known from its tests. Tried by hand: the whole
  build with an answer made from the last snapshot (one trade of two starters, a drop, a call-up; nobody asked), then the later steps of the nightly and the gate.
  All of it went through, the changes stood in the log of moves, and no two pages disagreed (75,883 values).
- Five checks were red on that data. Four of them asked for more than the page's own rule: the calendar check took the lineup before the lock as the one after it (a
  trade in between makes them differ), counteroffers counted the link in "Left out: ..., who came by trade", Trade away had the old 30% band, and Balance it called
  a deal at 10.0% fair that the page rounds the other way. One was the page: "our own trades paid about 3 times that for a pick" came from next year's picks alone.
  It is now the middle one of all picks (3.2 to 4.1 times, by the year of the draft).
- The size limit of Rules & Methods went from 1,500 to 1,608 elements: "What changed in the rules, and when" appears with the first refresh after going live (13 more), and
  about 140 of the elements counted are the script tags in the page's frame, which were fewer when the limit was set. Its work stayed where it was.

### A read of the version after the switch with fresh eyes (December 25, 2026)
- **The draft room's front page** puts the league's sign-in before the practice for whoever comes by the commissioner's link or was signed in before (`url` in `doorPage()`), the practice first for everybody else.
- **A goalie's outlook** falls from this season to the next at ages where the curve is flat (`E.G_KEEP`), and nothing on his page said why. `DP.packNote(p)` (player-page.js) says it there and on Compare; the
  Aging Curves and the age outlook say "for age alone" beside the model's percentage. `check_proj.js` has the case.
- **The last label under a line chart** ends with the chart where it would run out of it (`C.lines` in charts.js); the others stand under their points.
- `draftroom_check.js`: the room looks at the clock once a second and draws when it sees a change, so a check that moves the clock has to wait a second first, or the change is never seen.

### Show me around, and the video (Dec 25, 2026)
- The owner asked for two lines in the menu that teach the site. `DP.MENU_MORE` in menu.js has them (`x:show`, `x:film`); app.js puts them at the very top until the tour was seen once (`toured`), afterwards they stand
  with the League guide. Links for the chat: `#/tour?show=1` and `#/tour?film=1`.
- **The tour** is `assets/js/showme.js`, a part of its own (`part:show` in index.html), fetched on the first press. It goes over the real pages with the visitor's own team: fourteen steps, one for each section of the menu (fifteen where the menu has the auction room). The list
  of pages comes from the menu itself; only the sentence for each page is in the file (`FOR`, a line under 65 letters). **A new page in the menu needs its line there**: `showme_check.js` says which one is missing.
- The page behind the box can be read but not used, except for what is ringed: a ringed tab or section takes the tour along. For the browser the whole tour is one step, so Back leads to where it was started. The player's card in
  it opens without a step of its own. While the team is being picked, the tour is hidden and then goes on with it.
- **The film** is the same tour, recorded: `node tools/guide/build_video.js tour-phone` and `tour-laptop` write `assets/film/`. Every page is opened from the tour's own list, drawn figures stand in for the photos, the team is only
  an example. Record both again when the tour's words or the menu change. The service worker leaves films alone (a phone asks for them in pieces, and they would fill its storage).
- **Low and narrow screens.** The tabs a step talks about are never under its box: `place()` measures the room below them (`--room`) and the list of pages scrolls when it is longer. On a screen at most 480 px high (a phone held
  sideways, a browser at 200%) the box is low and wide, its list in columns. On a phone the menu step rings “More” as well and the box stands above that bar. Not solved: 568x320 and smaller sideways, where the box covers part of what is ringed.
- `inMenu()` scrolls the side menu to the section a step talks about: with eight starred pages, or in a window 600 px high, it was below the edge and had no ring.
- The two lines in the menu are links to Start Here (`#/tour?show=1`) only until the rest of the code is there, and for the chat. After that the press is caught in pages-tour.js: the tour and the film start on the page somebody is on, so Back
  leads there. When the tour's file takes over 0.6 s and somebody has gone on to another page or opened a card, they get a message, not the tour.
- After the season's last lineup lock (`E.lockWeek()` is null) eight lines are other ones (`SEC2` and `FOR2` in showme.js), because the pages say something else by then. The film has the season's lines.

### A press while the room is drawn anew (December 25, 2026)
- A press takes a tenth of a second or more. When another team bid on the same player in that moment, his card was drawn anew, the button under the finger was a new one, and the browser counted no click: "I pressed and nothing happened".
  `paint()` in pages-auctionroom.js now lets the one region under the finger wait until the press is over (at most 1.5 seconds) and draws it right after; every other region goes on. The clicked button acts as always, and the server
  still refuses a bid that is no longer high enough.
- Found by a room check that failed once on GitHub's slow machine. `auction_onetap_browser_check.js` holds a button down while somebody else bids (fails without it).

### An error that isn't the page's (December 25, 2026)
- A page that is still loading when an error happens says "Something went wrong on this page" (`stuckError`, app.js). It did so for any error in the window, a browser extension's too. Now only errors in the site's own files count.
  Opened from a folder (`file://`), a browser hides whose an error is: there every one without a file name counts, and the checks that open the site that way rely on it.

### New scores under an open menu (December 25, 2026)
- The live feed drew the page again as soon as new scores came, about a second after the site was opened on a game night. Drawing a page shuts a phone's menu, so the menu snapped shut under the thumb. The feed now
  uses `DP.renderSoon()`, and that waits for an open menu (`#nav.open`) as it does for an open card or a field being typed in. Before, scores that came under an open card weren't drawn until the next change.
  Check: `shell_check.js late`. The tutorial film stops with an error if the phone's menu isn't open in the menu step (`build_video.js`), which is how this was found.

### A page drawn again by itself (December 25, 2026)
- When newer scores or rosters come, the page is drawn anew (`DP.renderSoon`). Everything opened on it fell shut each time: the matchups unfolded on the Live Scoreboard with every goal of the evening, folded parts on 20 pages, the
  calculators of Contracts & Cap. `again()` in app.js now opens what was open (`details`, "More", a table's filters and folded cards on a phone), puts back the controls marked `data-keep` and what was scrolled sideways, and holds the page's height for a second, so it doesn't jump. The
  scoreboard keeps its own matchups (`cats` in pages-live.js) as long as the address is the same. It waits while My Page's list of widgets is open. Only for drawing by itself: a page that draws itself after a tap decides for itself.
  A list somebody lengthened with "Show all 7" (`data-xrows`) stays long too, since the evening of that day. Not kept: other buttons that go away when they are used. Check: `shell_check.js late`.

### Not into somebody's hands (December 25, 2026, in the evening)
- **When a page waits to be drawn again** (`hands()` in app.js): something is held down (a card being dragged), the page is still gliding, words are being marked, a list is open, a field was typed in less than two minutes
  ago. Each only for a while. Marked words are looked up at that moment: Safari doesn't always tell when a selection changes. After a glide it looks again in half a second, else in a second and a half. Before, a list or field that merely had the keyboard was enough, with no end: whoever had looked at last week on the Live Scoreboard got none of the evening's scores after that, under a line that said "just now".
- **The keyboard stays where it was**, in the side menu and on controls that have neither an id nor a `data-` name (`focusMark` takes their label and the how-manieth they are: `nth`), also when they come a moment later. Once only, and not when the reader has done something since: put back on a list they had just left, it took away the words they were marking (Safari). The page's scroll isn't touched.
- **Left open over midnight or a lineup lock**: `newDay()` draws the pages in `DAILY` once more, within a minute or when the tab is looked at again. They said "locks in 4m" for hours. A new page that says "today" or "locks in" belongs in that list.
- **Scores the feed refuses** (`DP.scoreFeed.better`): a week the season doesn't have, a night without a list of games, a team without its totals. With the first the scoreboard said "Something went wrong", with the second the Dashboard too. A request is given up after 25 seconds.
- The red LIVE goes when the numbers have grown too old for it (the job has stopped), and the line above the scores dates the numbers that are on the page, not newer ones waiting under an open card.
- Fantrax rosters (`fx.json`) were still read only when the site was opened; a tab left open reads them again too now (see "Leftovers put right"). Checks: `shell_check.js late`, `wjcday_check.js scores`, `check_scoreboard.js`.

## Changes 9 and 10 looked at by a second tester (2026-12-25)
`python tools/research/audit_later.py league|goalies|short`; results at the end of [wip/model-audit.md](wip/model-audit.md). `E.G_KEEP` holds (error x 0.79 from the end of a season, x 0.78 from New Year, better in every season). For `E.SHORT`:
- The first test (544 skaters, 132 goalies, all of the path up to 28 and nothing from 34: x 0.55 of nothing's error for skaters) counted 308 skaters who played no game in the short season. With 0 projected games `p.r` is null and
  `E.nhlPath` gives nothing with or without the rule, so they don't belong in it (Kucherov 2020-21, one of the two stars it leaned on, is one of them). It also scored two seasons ahead; the dynasty value counts six. With 1 to 19
  games and six seasons that rule came to x 0.79 for skaters (0.60 to 1.05), and gave those of 28 to 33 0.76 where they gave 0.28 (x 1.45 of the error of nothing).
- **So the fade now runs from 26 to 31.** Against 28 to 34: x 0.96 for skaters (0.90 to 1.00 with the ages picked on the other seasons), the same for goalies with the ages the skaters pick, and the other way round. 26 to 30, 26 to 32 and
  27 to 31 are as good within a point; 26 to 31 was picked most often. Very steep fades (27 to 28 and such) win on some halves of the seasons and lose on goalies elsewhere (1.06 to 1.09), so only fades of four years or more were
  weighed; with every fade allowed the goalies' held-out gain is gone (1.02). The first test's code agrees (skaters x 0.95, goalies x 0.91). `join` (0 to 20 lie within 3 points) and `was` for skaters (30 to 60): nothing plainly wrong. `gp` and the goalies' `was` weren't tried.
- `short_season.py` and `goalie_keep.js --short` now count players with a game and look six seasons ahead. All tables: `audit_later.py short`.

## The auction's code read once more by somebody who hadn't written it (2026-12-25)
- **Two servers on one folder** (`waits()` in server.js): the second one finds out within 11 seconds, by the first one's `alive`. Until then its clocks stand still, unless the process named in `alive` is known to be gone (a crash on this
  machine). Whatever starts working by itself in the server has to ask `waits()` too. Without it a player sold in those seconds stood in the records twice, and the next start played the last move a second time.
- **A move sent again** (`resend()` in pages-auctionroom.js) goes out only under the sign-in it was made with: the `storage` event switches an open tab to another team in the middle of it.
- Tried, and nothing found: 36,000 odd moves by a manager straight at the rules, 900 odd requests to the server's POST addresses (not the ones for signing in and passwords), distinctive numbers for every private thing looked for in every answer, 45,000 views with parts left out on a line that loses,
  doubles and delays them, 597 sales each corrected six ways, overnight pauses over four changes of the clocks in three time zones.

## Leftovers put right (2026-12-25)
- **Day-to-day, but out for weeks.** Daily Faceoff can list a player as DTD with "Week-to-week" as his return (Hampus Lindholm, December 20 to 22). The lineups count him out, and nothing said that an IR slot may be open to him. `DP.irCheck(t).irMay` has
  those players now, for slots nobody who is OUT or on IR needs, and the card and "What needs me today" say it with an "if": Fantrax goes by its own list. In the 277 stored readings of our rosters from September 26 to December 25, 45 of the 104 players
  put into an IR slot were DTD in Daily Faceoff's list that night, so it often works. A plain DTD gets no line: most of them play again within days.
- **Rosters in a tab left open.** `live.js` reads `fx.json` again when the tab is looked at after half an hour (`live.every`), through `live.start()` like the first time, so the page is drawn by `DP.renderSoon`. A read already used, one for another week, or no answer
  leaves the page and the "Live" chip as they were, without a message (after no answer it may ask again in two minutes). Not in the auction and draft rooms. Check: `live_fx_check.js`.
- **A page that is drawn again by itself keeps what is being read where it was** (`heads()` and `hold()` in app.js), also when something new has come in above it: on a phone the scoreboard moved down 87 px with a night's first games. It
  goes by the headings on the screen, by their words without numbers and brackets. At the very top of a page nothing is moved, and not once the reader has moved the page. Check: `shell_check.js late`.
- **Show me around in very low windows** (`flat` in showme.js: under 300 px, 300% zoom on a laptop): the list of steps and all buttons are in one line. There a ring as large as the menu can't be free of the box; it lies where it covers the least.

### Show me around the auction room (December 25, 2026)
- `#/auction-room?show=1` (`DP.showRoom` in pages-auctionroom.js) loads the part "show" and calls `DP.auctionTour()` in `assets/js/auction-tour.js`: ten steps over a practice auction that is on. The address loses `show=1` at once, so a reload
  doesn't start it again. Every amount, time and percentage in the words comes from the auction's settings; the check changes some and looks.
- **One engine for both tours**: `DP.showTour(T, k)` in showme.js. The site's tour is `SITE`, this one is `ROOM`; what a tour and a step can have stands above the function. With `room: true` the box never lies on what is ringed (else the ring
  ends where the box begins), a step can wait for something (`done`), and a window the reader opens makes the box one line beside it.
- **Time stands still, it isn't paused**: `AU.hold(true)`. A pause locks the bid buttons and takes the money line away. `pNow()` is the practice auction's clock; `stood` is where it stands (not `held`: that name is taken further down in the same
  function, and a second `var` of it let the clocks run). `AU.hold(false, 45)` lets go: the engine's own pause and resume move every clock, with 45 seconds left at least. `AU.put(team, action)` is a move of one of the computer's teams: the bid
  in "Somebody bid more". Whoever hasn't bid by then gets a bid made for them, or there would be nothing to see.
- **Never the real auction.** Somebody signed in is asked, `AU.toPractice()` keeps the sign-in (`conn.was`), and every way out of the tour ends in `AU.offPractice()`. A practice auction that is there is used if it has something to show;
  one that is over or full is only replaced after a question.
- `choose()` takes the first player up whose leader has no secret max above his price, so that the reader's bid leads.
- Search box: "how do I bid" and the like are in `SAID` (jump.js), only where the room is known (`DP.auctionQuiet()`). The site's own tour is found by its name there as well, else "show me around" would only have found this one.
- A film of it: `build_video.js` has no kind for it yet. It would open the link, press what `#showme` asks for and take a picture at each step, as its kind `tour-phone` does.
- Check: `auction_tour_browser_check.js` (names of screens after it run only those).

## The auction from three phones (2026-12-25)
Three days of a slow auction played by touch, on a real server with the other teams bidding. What a later change should know:
- **`Pt-D` in a skater's line is points by defensemen**, so 0 for a forward. The auction's player card printed it as "P": 0 points beside 14 goals. Points are goals plus assists there (`season()` in pages-auctionplan.js, `lastLine()` in pages-auctionroom.js).
- **One mark, two listeners**: "Copy a reminder for the group" and the button that sends the commissioner's reminder were both `data-remind`, and `check_names.js` had that down as meant. The copy is `data-remindcopy` now.
- An alert about one player links to `#/auction-room?lot=L12` (`tools/auction-server/alerts.js`); the room opens his card once it is up to date, at most 8 seconds later, and takes `?lot=` out of the address (`fromAlert()`).
- `ui.modal` gives the keyboard to its ✕ 30 ms after opening, which scrolls the window back to its top. Whoever wants it to open further down moves the focus there first (`goTo()` in the Alerts window).

### Draft room: one browser, more than one of everything (Dec 26, 2026)
- `send()` in pages-draftroom.js tries again only for the room it was called in (`r.call`, `R === r`): another team may have signed in on the same computer meanwhile, and the server would count the move for that one.
- A sign-in that ended isn't deleted when the browser keeps a newer one from another tab: `signedOut()` goes on with that. Only "Sign out" (`out`) throws it away. The auction's page does the same.
- `look.to` (the pick the commissioner has open) is let go of when that pick changes, `look.was` being the player it had when it was opened: comparing with "is there a player" closed "Change the player" before it opened.
- "Let others go first" sends the number of the pick the question was about. Setup pressed again with the same contents sends the same `mid`: the passwords are in the answer and nowhere else.
- A commissioner's change of player that is taken back restores the queues like a pick that is taken back (rule in docs/wip/DRAFT_ROOM.md, the core and the books).
- The auction tour sets a phone's "Big buttons" aside while it is on: `pagehide` puts the setting back.
- The practice auction and the practice draft in a second tab: a tab nobody looks at takes over what the other one saved when somebody comes back to it (`takeP()` in pages-auctionroom.js, the `storage` listener in pages-draftroom.js), and never writes its older one.
- Checks: `ONLY=mixed node tools/test/draft_network_check.js`, `auction_practice_browser_check.js`.

## Show the commissioner around (2026-12-26)
- `#/auction-admin?show=1`: the steps are in `assets/js/auction-tour-admin.js`; starting, holding the clocks, ending and the way back to a real auction are `auction-tour.js`'s, handed over as `KIT`. The box is `showme.js`'s. A third tour of the room would be one more list of steps.
- Pausing is the reader's own act on an auction whose clocks the tour already holds. Whoever leaves the step or the tour in between gets the auction going again (`goOn()`), so a practice auction is never left paused by the tour.
- "Undo last bid" can be answered with a no, or be undone at once by somebody's max. `undoable()` tries it on a copy and picks a player with whom it works.
- What is ringed may be a button itself: `inRing()` in showme.js only looked inside, and Tab never reached it.
- A name in “quotes” in these steps has to stand on the page: `auction_tour_admin_browser_check.js` looks for each, on the real commissioner's page for what practice hasn't got. Rename a button and it fails.
- In a check, `cm.nominate` takes `amt`, not `bid`: the managers' tour's check had nobody up in its real auction and didn't notice. Both share `tools/test/tour_kit.js`.

## Seven small things in the auction room (2026-12-26)
- **The team whose manager runs the auction** is kept by the server (`acc.runs`, set at the first `/api/elevate` from a device signed in as a team; a new setup or a new commissioner password empties it). Only that team's view has `me.r`, and with
  it "Commissioner" is in the menu on its other devices. It opens nothing: the page still asks for the password.
- **"Find a player" on a phone** (`upq` in pages-auctionroom.js, null while the box is shut) looks among everybody who is up: position, "My bids" and hidden players wait until it is over. `#aur-find` stands beside `#aur-filter`, not in it: a box
  inside a region that `paint()` draws again shuts an iPhone's keyboard.
- **The arrow of that row of buttons** stays at the end, turned round, on a strip of its own (`.aur-chips::after`). The strip is always there: added only at the end it would move the row under the thumb.
- **Messages on a phone** (`#toast`) are at the top on the auction's pages, over the site's own line. Not with a window open and not with big buttons, which have places of their own (`body:has(.aur-tabs a)` in app.css).

### The site after the first release, read as one piece (Dec 26, 2026)
- `again()` in app.js (a page drawn again by itself) turns the browser's own scroll anchoring off for a second. It holds an element that is taken away and moves the page by up to 157 px; `heads()` / `hold()` already do that work.
- One player's salary goes through `U.sal` (to the cent), sums and rooms through `U.m`; a team's name with an 's through `U.poss`. `check_season.js` reads the page files for both.
- What a device keeps about its team's look (`teamcolor`, `mybadge`) is in `DP.SETUP`, so "Take it with you" and "Everything back" have it; `U.badgeAgain()` draws the badges again after either.
- A past week's score is `E.seat()` on every page, Trophies too: a week in which a goalie minimum was missed isn't the raw category count.
- Text for the whole league (copied on Commissioner Checks) has league time only: "your time" is the time of the one who copies. `commish_check.js` copies from three time zones.
- `DP.capTradeNote()` gives HTML: don't escape it again. `links_check.js` looks for `&amp;#39;` and the like in every text, title and label.
- A check that compares with "New on the site" asks `DP.news()` (what this visitor may see), not `DP.NEWS`.
- `look_check.js` looks at 320 px (normal and largest text) and 360 px too. The styles for it are the two blocks after `.uslist` in app.css.

### The auction's pages read cold, with every fault tried on the real page (Dec 26, 2026)
- **`paint()` leaves a part of the page alone while a list of choices in it is open** (`listOpen()` in pages-auctionroom.js; `put()` in auction-roster.js asks it too), and it is drawn once the list is shut. Without `:open` in the browser
  it goes by the tap, for 15 seconds at most. So no bid button may stand in the same painted part as a `<select>`: it would show an old price that long.
- **"Tap again if you mean it" takes no answer in its first half second** (`asked.at` in `bidWire()`), as `ui.ask` does for 0.3 s. A check that presses twice waits in between (`press()` in tools/test/room_kit.js).
- **`AU.findOff()`** takes away what leaves players out (the name typed in "Find a player up", the position): for every link or button that promises to show one player or all of them.
- **A window with settings sends only what was changed in it**, against what it showed when it opened (`s` in `clocksModal()`), not against what is saved by then: another device's change was put back.
- **When another tab signs in as another team**, the `storage` listener closes this tab's window and question: they belong to the team before (`lastFor`), and the button would have bid for the new one.
- What is kept for one auction in a variable of the page needs its id beside it (`seenIn()` in pages-auctiondraft.js, `draft` in pages-auctionroom.js): a practice auction and the real one take turns in one page.
- **What is read further down a page stays put** (`inPlace()` in pages-auctionroom.js, on Every bid and the Commissioner page): by the first heading or line in sight, in the column the mouse is over. Chrome does part of it by itself, iPhones nothing.

### The auction on somebody's own computer (Dec 26, 2026)
- `tools/auction-server/home.js` runs the real auction at home, `test-night.js` a test. Its folder is `DynastyPuck/auction-<summer>` in the user's own folder: a new download of the code must find the auction again, and a cloud folder must not hold the live files.
- **`--check-address`** (server.js, "can anybody reach the room?"): `sure` is up to when people could bid, and no clock runs out after it. The address alone proves nothing (with Tailscale a computer reaches its own name without the internet), so the server also knocks
  at two public DNS servers; a request from a public address counts as proof too. The pause is written once the contact is back: its alert couldn't leave before. While it is gone nothing is recorded, so nothing is later than the pause.
- **The copy is `state.json` under a backup's name** (`-now`), so it goes through `restoreTo()`: with the plain state file, open rooms would hold a later version than the new computer. `host.json` beside it says whose copy it is; the other computer doesn't start.
- Windows has no `sh`, and refuses to replace a file a virus scanner holds (`swap()`). `auction_fault.js` plays both (`win`, `busy`). No check runs on Windows or a Mac.

### A whole auction run from the Commissioner page by somebody who hadn't seen it (Dec 26, 2026)
- **A new pool comes after the answer to the button that changed it** (the view says `pv`, the page then fetches `/api/pool`). So `poolSearch()` is called from the page's `draw()`, never from the button's `.then()`: there it drew the old pool, and
  "Add by hand", pressed again, put one player in twice. The boxes in that list carry `data-keep`, with the search in the key, so a redraw keeps what is typed.
- **A sale entered by hand always asks** (`#aur-assign`; it is final at once and every team is told). `cm.assign` sent by a script doesn't. A check that presses the button needs `ask_kit.js`.
- **"Reports (1)"** at the top of the page and the line in `saidHtml()` count `v.reports`, those not ticked off. `v.rep[0]` counts all of them.
- **Copied one by one or all at once** are two things in the password window: `p.sent` marks a row (that team has its message), `p.all` only says that the passwords are safe.
- The commissioner's own generated password has 16 characters, a team's 8: `variants()` in server.js takes both without dashes and in small letters.

### The draft room, used by four people who had never seen it (Dec 26, 2026)
- **Nobody on the list by what was typed**: `nobody()` in pages-draftroom.js says why, in this order: another position is pressed, a team has him (from the site's rosters: the server's own list isn't in the view), he went, a name on the
  list whose last name begins with the same four letters (`alike()`). Only the page asks for a first and a last name; the rule in draft-core.js is unchanged, and refuses only a whole name a team has.
- **A new number on a tab** (`.drr-n`: the queue, unread messages) makes that row wider. Both at once fit from 345 px up, and at 861 to 1199 px beside the board, by the rules with `:has()` in app.css. `draftroom_check.js`, part 5, measures it.
- **What was read in the chat** is kept on the device (`dr_chat`, beside `dr_visit`). Lines the server writes itself (`note`) don't count as messages.
- **A link with `watch` and `v=tv`** is drawn as the room when the screen is under 861 px, whatever the address says. "Board for a TV" in the menu stays the board on any screen.
- **"To the room" after the setup asks** while the list of passwords wasn't copied or saved: a check that sets a draft up on the page presses `#dr-cp` first.
- **The view a device gets after "I run this draft too" brings the server's time** (`r.skew`): a check that has put the page's clock on has to do it again after it.
- **The page's own errands (`/api/pool`, `/api/log`) are repeated until they are answered** (`more()`, every 3 s; in the auction room `lack` in `fill()` and `beat()`, part "errand" of auction_network_check.js): in a draft over days the next change, which used to bring what was missing, can be a day away. A check that wants one answer
  lost puts an error page there (`L.drop` in draft_network_check.js): a GET whose line breaks is sent again by the browser itself. Two tabs of one phone share its line.

### Three things a commissioner missed on an auction night (Dec 26, 2026)
- **A message taken off the chat** (`cm.msg`) stays in the history as a line without name and text; what it was is kept in that entry's `_o`, which `noG()` cuts from everything that leaves the server. An open page hears of it by a
  history line of its own, kind `msg`, with the message's new form in `now`: it is never shown (`A.shownLog()`), only applied (`addLog()` in pages-auctionroom.js). A restore carries what was taken off since over to the restored auction (`A.keepOff()`).
- **A max the commissioner enters** (`cm.max`) is news for the team it's for, not for who sent it: `A.apply` gives back whose it is (`t`), and the server's `commit()` tells only that team's rooms. The max carries `c: 1` until the team types
  another number; the bids it makes are `auto` lines with `cm: 1`, and the team's own view lists it in `my.mc`.
- **`cm.unsell` with `open: 1`** opens an auction that is over again and puts the sale back up, in one move: the server refuses both or does both.
- `check_auction_random.js` makes these moves from dice of their own (`Q5`), but not with `--plain`, nor in a dump (`--dump`) without `--more`: the seeds the referee keeps play the same auctions as before.
- **A button whose words are written again while the finger is on it isn't pressed** (Chrome sends no click when the text under it was replaced). A box's `change` comes at just that moment, when it is left for the button: write only what differs (`sayLine()`).

### Known leftovers cleared (Dec 26, 2026)
- **`late.jsonl`** (moves crossed out after a stop) is read back 5,000 lines deep, as many as the server keeps in memory: with 500 a move crossed out before 500 others counted after a restart. A start shortens it once it is over 10,000 lines and
  no move is waiting. A last line cut off part way is closed first, or the next crossed-out move was glued to it and forgotten.
- **Started on another machine after a hard kill** the server waits up to 11 seconds before it sells anybody, to be sure nobody else runs on the folder (`taking` and `waits()` in server.js). Nobody loses by it: away for more than 3 seconds, every clock gets at least 15 seconds back, and a bid
  in the meantime counts. Away for less, the clock's end holds and only "Sold" comes late.
- **A practice auction in two windows**: one runs it, the other follows (`runHere()` / `elsewhere()` in pages-auctionroom.js, kept under `aur_run` and `aur_also`). A move in the one that follows takes the running over.
- **The sign-in and "Change my password"** are drawn again whenever the server's answer changes; `keep1()` puts back what was typed and ticked. A new field there needs an id, or it is emptied.
- **The draft**: what is changed after its end (another player at a pick) and taken back leaves it over. `undo()` opens it again only when the end came after the change that is taken back.
- **A number in a tile** (`.stat .v`) may break anywhere, so on 320 px with the largest text it did ("$8.48" / "M"): the size there follows the width (`min(..., 5.9vw)`), and look_check.js looks for it.
- **The scores as a picture** (share.js): as soon as one line under a score reaches below a team's name, all names stand on the score's line. A canvas has no layout: `under()` measures it.
- **What comes up once a summer has its own check** (`auction_once_browser_check.js`): the pool by hand, the calls' deadline, the view-only link, a new commissioner password, the
  bid rules' presets and rows, the files. It found that a move's answer brings the new auction but not the new player pool (`AU.pv` is behind `AU.v.pv` for a moment): a list of
  the pool drawn on the answer shows the old one. `poolAgain()` draws it once more when the pool is here.
- **"Download everything" can be put back** (`--restore <file>` on a new server), without the max bids and queues, which are never in that file: the room says so to everybody. The draft's download too: it came back
  as a room no team's page opened in (no `nq` and `mn`), which `restoreTo()` puts right.

### The night's auction changes read once more, together (Dec 26, 2026)
- **A message taken off, over several restores**: a backup older than the message doesn't have it, and one taken after it was sent does. `A.keepOff()` therefore keeps the removed ones the restored backup lacks in `offs`
  ([number, time] of each), for the next restore: put back to an older backup first and then to a newer one, the message was on every page again.
- **"That's the auction: …" is read from the last `end` line whatever the status** (`annHtml()`): read only while the auction is over, it came up as news on every page once a sale was put back up after the end.
- **`keep1()` remembers which server the sign-in form was drawn for** (`formAt`). Another address typed: the form starts empty, or a password typed for one server stood ready to go to another.
- **"Make the sheet" works the sheet out again when the file is asked for**, and shows the check once more if anything is different: the window can stand open while a sale is corrected on another device.
- **The draft: a pick emptied or opened again after the end, and that taken back, leaves it over too** (`goOn()` in draft-core.js, `u.over`; the second books have it as well). One the commissioner had ended early went on, with a team on the
  clock and a message to it; a full one ended a second time in the history.
- **A stream asked for without `seq` begins with the first 500 lines of the history** (the page always sends its own): check_auction_server.js counted what a page had got before a message was taken off as a leak, or didn't, by a few moves more or
  less before it.
- **Two tabs of one browser, one signing out and in as another team**: the other tab hears of it twice, from the browser (`storage`) and from the server ("not signed in", 401), in either order. Both ways go through `signedAs()` in
  pages-auctionroom.js, which closes a bid window of the team before. `signedOut()` writes only over its own sign-in: over an empty place it wiped the one the other tab was just keeping (the draft room threw it away the same way).
  In a check, a listener that has to stop the page's own `storage` listener goes in with `addInitScript`: Chrome calls those on `window` in the order they were added.

## Checks of the auction must not lean on the day (December 26, 2026)
- Checks that play a made-up auction take their teams and players from the day's data and run at any hour. Six stumbled over that without a fault in the
  site: a team whose roster was full that day (no bid buttons), one that had won and lost nobody yet, quiet hours that began where they ended at 8 AM. So a
  check looks for a team that fits what it wants to do (`spotsLeft`, `maxNow`), says "if it has won somebody", and sets hours that can't fall together.
- "Do it anyway?" is asked once: `act(a, ok, btn, true)` keeps the same words from coming up behind the question as a message as well.
- A list of choices in Safari can keep the end of a press to itself: a press counts as over after 1.5 seconds, and once something is picked.
- "Something wrong here?" is on the auction's pages as well, except in an auction on a server, which has its own report to the commissioner. In a practice
  auction the message says where that auction stands.

### The summer of 2027, rehearsed a second time (Dec 26, 2026)
- **The summer rehearsed a second time (December 26, 2026)**, whole, with the clock set forward. What the room needs a home for longer than the auction: "Enter on Fantrax" checks the contracts only once HQ is on the new season,
  so its server stays until September (AUCTION_SUMMER.md; check_docs.js holds the order of the rows). `home.js` takes the summer from the HQ settings of the folder it was downloaded in: a new download on the next season
  looks for the next auction, unless this one is still live.
- **What the auction runs from names `main` and the live site** (`home.js` `--site-url`, `setup-vps.sh`, the zip in AUCTION_AT_HOME.md), on the preview branch too: `go_live.sh after` had put it right on `main` once, and the next
  merge from the preview would have brought the preview back. check_docs.js refuses it.
- **An outage's end carries its day in the server's note when it is another UTC day** (`spanUtc()`: "2027-07-13 23:45 to 2027-07-14 00:10 UTC"). `myTime()` on the page and `pauseItem()` in alerts.js read both forms: older auctions have the short one.

### The draft room: players side by side, offers of picks (Dec 26, 2026)
- **An offer never moves the public number `v`**, or everybody would see that something happened. It moves the private ones of the teams concerned (`S.mn[t]`, `S.mn['*']` for the commissioner) and `S.ov`, which only the server reads.
  Such a move comes back with `own` and `who`, and the server sends new views to those streams alone. Anything else private that is added to a view has to go through `A.view()` and into the private part of `check_draft_random.js`,
  which reads the views of all the others after every such move.
- **A refused move may not give an offer away** either: a team that isn't part of one gets the same answer as for an offer that doesn't exist.
- **`DP.keepFocus` does nothing while a window is open**, so a window that follows the draft is drawn by `goAlong()` in pages-draftroom.js. It redraws only its middle part and puts the focus back by `data-a`; what is typed stays outside of that part.
  When the focused button is gone (the offer ended) the focus goes to one that is left in the window.
- **What became of an offer is written once**, in draft-core.js (`offerSay()`, `movesTxt()`, `swapTxt()`): the room and the messages to phones say the same.
- **Class names in app.css are shared by the whole site**: `.went` was a list in two columns already and split "Went to ..." in half, and `.drr-cl` already hid the club in the players' list. Look a new name up first.
- `page_kit.js` ignores `size` with `phone: true` (always 390 wide): for 320 call `page.setViewportSize()` after `K.open()`, as `draft_trade_check.js` does.
- **A stream on the server keeps a copy of who it belongs to** (`{ t, c, w, sid }`). What changes a session's rights has to change its open streams too: `/api/elevate` didn't, so a manager who turned
  on "I run this draft too" lost the commissioner's buttons again with the next news (December 26, 2026; the auction room starts a new stream and never showed it).

### The draft room: an offer sent back changed, and what its first users stumbled over (Dec 26, 2026)
- **"Change it and send back" is one move, `offer.counter`**, not a no and a new offer: two requests could leave both open, or neither when the second one was refused. In `newOffer()` everything is checked before the old offer is touched.
  The new one has `re` (which offer it answers), the old one `ctr` (it was answered by another one); `ctr` keeps draft-alerts.js from sending "no" and the new offer as two messages. Both are left out of the commissioner's view, or the
  commissioner would see that there was an earlier offer.
- **A check that waits for a message to go away** has to look at the box itself: `U.say()` leaves the last text in a hidden line for screen readers, and `innerText` of the page has it.
- **A button that isn't the form's own goes outside the form.** Several checks (and people with a keyboard) take the first button of `#dr-in` as "Sign in".
- **"Start the draft" asks first now**: a script that starts one by the button has to answer the question (`begin()` in draftroom_check.js); `/api/act` with `cm.start` doesn't ask.
- Playwright's Firefox and WebKit have no push service and, without a sound card, an `AudioContext` that never runs: tools/test/quiet_audio.js is the stand-in for the sound, shared with the auction's check. Only Chromium can freeze a page (`newCDPSession`).

## The draft at home, beside the auction (December 26, 2026)
`tools/auction-server/home.js --draft` (paper: `docs/DRAFT_AT_HOME.md`, check: `check_draft_home.js`). One program for both rooms: everything that differs hangs on `DRAFT`, and the auction's words are the same as before, letter by letter.
- **Two rooms on one computer** need two public ports. Tailscale Funnel has three (443, 8443, 10000: its documentation, December 2026), each with a line of its own: the auction keeps 443 to 8810, the draft always gets 8443 to 8811,
  also on a computer without an auction, so there is one line to type. `tailscale funnel reset` takes both off, the line with `off` behind it only its own. Read, never tried: no real Tailscale has run this yet.
- **An address that leads to the wrong room** is its own answer (`look()` in server.js, 3), apart from "another computer has it" (2).
- **Without a time per pick a draft that was away isn't paused**, however long: only one with a clock running, or put back from a copy, waits for "Go on". The program's texts ask `ticking()` before they promise either.
- The page takes the setup key from the link (`&key=`), puts it into the form and out of the address. A second draft on the same server needs its commissioner signed in, a new key and START OVER (the server's 409).
- **An open room empties its history when a copy is put back** and fetches the other one a moment later (up to 0.7 seconds): a check that looks at once sees none.

### The draft room's paper for the commissioner (Dec 26, 2026)
`tools/guide/build_draft_commissioner.py`, described in `docs/wip/DRAFT_ROOM.md`, "The paper for the commissioner".
- **The computer's teams pick at random on the server**, so the pictures differ a little from one build to the next. The queue in them is filled from further down the list, or it's half empty by the time it's photographed. Leave some
  room at the bottom of page 2: `pdf.js` refuses a page that has grown over its foot line.
- **A server started without `--vapid-subject`** (or an https `--site-url`) has no "Turn on for this device" in the bell's window, only the sound. A try-out on one's own computer looks like that, `home.js --draft` doesn't.
- **A name on the screen is written `<b class="k">` in the template.** `check_docs.js` looks for it in the room's three files only; the older check of the guides takes any text of the whole site.

## The draft room, read by an outsider (December 26, 2026)
- **An answer can be older than the draft on the screen.** After a backup was put back (or a try-out started over) a view with another key, a lower `v` and an earlier `now` is from before it: `take()` in pages-draftroom.js answers false and `send()` asks the
  server what became of the move. A lower `v` made later is a server whose folder was put back to an older one: the page goes with it (the auction's does too). `/api/log` has no key of its own, so `lines()` remembers for which draft it asked. Anything new that fetches something and keeps it needs one of the two.
- **The queue's moves of one page go one after the other** (`send()`): each says "on" or "off", not "the other one", so two in the wrong order leave the wrong one standing. Picks, skips and undos name what they are about and don't need that.
- **A checkbox keeps what was pressed**: the page is only drawn again when its HTML changes, and a refused move changes nothing. Whoever adds one has to put it back when `send()` says false.
- **`{ F: ..., D: ..., G: ... }[x]` is true for "constructor".** What comes from a request is looked up with `own()`.
- In draft_network_check.js `L.turned` is a move that never arrives (an error page on the way): one whose line only breaks (`L.never = 1`) is sent again by the browser itself, and the page never knows.

### The home programs on GitHub's real Windows and Mac (Dec 26, 2026)
`.github/workflows/home-checks.yml` (Windows, with every push that touches them), `mac-checks.yml` (by hand), `tools/test/check_home_pc.js`, `tools/test/windows.js`.
- **No Mac in a workflow that starts by itself.** GitHub had none to give for 15 minutes, dropped the job ("not acquired by Runner") and called the run failed, `continue-on-error` or not: the owner got the email all the marks are there to avoid.
  `mac-checks.yml` starts by hand only, one test at a time (asked for four Macs at once, it got one), and its job "Enough Macs" stops the run before the 15 minutes are over. A job that runs into its own `timeout-minutes` counts as cancelled: put the limit on the steps.
- **Windows has no signals.** `kill('SIGINT')` there ends a program at once, so what it does at Ctrl+C was never tried by it. `windows.js` opens a console window as a double click does and presses Ctrl+C in it; a program without a window of its own
  gets it as a message (`W.spawn`). `SIGSTOP` is NtSuspendProcess there.
- **Whoever is started by a program that ignores Ctrl+C ignores it too.** GitHub's steps do; the helper takes that off before it opens a window. The first run hung on it: the check went on bidding until the server stopped, and it never did.
- **On Windows a program's children end with it** (Node puts them in one job): a home program that is killed takes its server along, elsewhere the server lives on and the next start finds it.
- **A computer that wasn't ours to look at** says little: `check_home_pc.js` runs by itself in its own step, ends after six minutes whatever hangs, and prints what every window said.
- **Changes that can't be read any more pause the room.** With `state.json` lost and a line of `records.jsonl` damaged, the server goes back to just before that line (`isTorn`, `tornStop` in server.js). It used to go on by itself, with bids or picks
  gone that somebody had been told count. Now it is treated like a restore to that moment: paused with the reason, a new `rid` so that every open room starts over, and a move sent again from after it is refused with a word. The clocks stand where they stood at that line.

## The auction room, tried for the draft room's nine faults (December 26, 2026)
- **An answer can be older than the auction on the screen** here too. `setView()` answers `'late'` for a view of another stretch with a lower `v` and an earlier `now` (from before a backup was put back or a test was started over), and nothing of it is
  used; `act1()` then asks the server what became of the move, and `take()` asks how the auction stands. The answer to a question asked after the page got what it shows is the newer one whatever the clocks say (`asked`, `gotAt`): with the server's folder on another computer, five minutes
  slow, a page showed the old board for five minutes. The draft room does the same (`take()` with `asked`, `standing()`). `/api/log` and `/api/pool` say nothing about which auction they are from: `stretch` counts the resets, and an answer asked for in an earlier one is thrown away and asked for again.
- **After a reset the page has no history and no names until its one question is answered.** If that gets lost, `lack` has `beat()` ask again in seconds; it was the next change before, hours away in a slow auction.
- **Moves that set the same thing go one after the other** (`about()`, `inTurn()`): a max of $90M lost on the way and sent again stood in the place of "take it off". A new kind of move that says what something is to be needs a key in `about()`; one before
  it that got no answer at all is crossed out first (`/api/moved`). Everything about a team's alerts goes through `alPost()` for the same reason.
- **No answer isn't "nothing was changed".** `api()` gives `http: 0` then. Alerts are asked for again and shown as they stand; for a password, signing out everywhere and the like the page says that it isn't sure. The draft room's bell, a new password for a team, a restore and a try-out started over do the same.
- **`{}[x]` as a store of what was looked up before is true for "constructor".** It passed as a time zone of the overnight pause, and from then on every move and clock was a server error. Such stores are `Object.create(null)`.
- **Names are compared with `A.plain()`** (auction-core.js; `DP.jumpNorm` on the page): `normalize('NFD')` alone leaves ø, ł, đ, æ and ß as they are.
- In auction_network_check.js the part `turn` loses or holds one of two moves, and `stale` holds answers over a restore. `stale` puts backups back, so it runs alone, and leaves the auction running.

## Taps in an iPhone's Safari on GitHub's Mac (December 26, 2026)
- **The driver's own click is a long press there.** On an empty page's bare button it selected the text and pressed nothing. A W3C touch of 40 ms (`finger('touch')` in iphone_check.js) presses the bare button and ours. The check tries both on the bare button first and goes on
  with the one that works; if none does it clicks from inside and says so. So a tap that does nothing is only the site's fault when the bare button takes the same one.
- **A tap into a field that has the cursor gives no click** in iOS: it places the cursor. The bid box puts the cursor into the amount when it opens, so that tap says nothing about the page.
- **On a scrolled page the driver's finger lands too high, by the scroll**, and what it types arrives in no field. The check scrolls up before it taps, and writes from inside what didn't arrive. A real phone's keyboard is still to be tried by hand: it never came up in the simulator.
- **A check that runs while a World Juniors game is on sees another Home** (moredata_check.js went red at 1 PM Eastern on December 26): the tournament's log is asked for at once, and with it data/more.js. What a check holds back itself must not keep it waiting: `domcontentloaded`, not `load`.

## A filter tapped far down a page (December 27, 2026)
- **What is drawn again after a tap stays at its scroll position, and the browser must not correct that.** `render()` puts the same page in again; the Draft Center's tables fill a moment later (90 px between "Your picks" and the class), and Firefox's scroll
  anchoring moved the page by 54 px for it. `overflow-anchor` is now off for that second, as `again()` already did for a page that redraws itself. Off only there: a new page, an address with `at=` and a kept page (Back) are left alone.
- quick_check.js measured it all along, but its limit was in the way of the real thing: `eye` is how far the text under the reader's eye moved, and that is what has to stay under 45 px. A bigger limit for the scroll alone had made the check pass and the fault stay.
- check_nightly.py wants a time limit on every job, or on each of its steps that runs something: a job that reaches its own limit is a cancelled run.
- **Long odds on a folded matchup** (Live Scoreboard, two to a row) take a second line when they don't fit beside the "Categories" button: `flex: 1 1 auto` on `.lv-tag` keeps the line breaks as they were, and only a badge that is alone on its line and
  still too long wraps. With `nowrap` alone it ran under the button between 1000 and 1190 px, on a week with "6 more games left" in it. flows_check.js puts the longest line in itself, so it no longer waits for such a week.
- **In the Group chat room a whole last name is that player**: "1.7 ek" asked whether Eriksson Ek or Ekblad was meant (`find` in rooms-kinds.js). A first name or a beginning that fits two still asks.
- While the World Juniors are on, Home's line about yesterday comes with the later part of the data (`loadWjcLog`): moredata_check.js leaves that line out. rooms_check.js knows a full board (ten players up): the button is grey then and says why.
- **A stat correction that comes late reaches the game lists too.** The NHL moved a hit of December 22 from Marcus to Nick Foligno five days later. The season lines and the week's matchups are read again anyway and had it; the game log reads only
  the last 3 days again. `mend()` in game_log.py now sees that a player's games don't add up to his season line, reads the days he played again, the newest first, and stops when they do (at most 20 days a run). Players who are off only since this
  run read the last days are left for the next one: their correction is newer than the season line. check_gamelog.py moves a hit itself and looks whether it's found.
