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
  [Mid-week odds](#mid-week-odds-2026-12-12) · [Season totals, odds after a result, projected records](#season-totals-odds-after-a-result-projected-records-2026-12-23) ·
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
  [Future seasons: the age curve scales part of the production](#future-seasons-the-age-curve-scales-part-of-the-production-2026-12-12) · [Goalie aging, backtested](#goalie-aging-backtested-2026-12-12) ·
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
  [Auction: the commissioner's "Last players"](#auction-the-commissioners-last-players-2026-12-23)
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
- Old team names: Cawlidge Hockey = ROO, Gavitron = M.M (commissioner's own team, confirmed), Lsleeves = BULLIES.
- League draft: 3 rounds; picks exist through 2029; each year adds a new row. Ownership replayed from trades
  (each team starts with its own picks). 2026 picks assumed used (2026 draftees are on MNR rosters).
- Told the commissioner M.M's picks: 2027 R1, R2, R2(ROO), R2(SPG), R3(BULLIES); 2028 R3; 2029 R1-R3.
  Awaiting confirmation + draft-order rule (assumed reverse standings, no lottery).
- Commissioner confirmed M.M picks are correct (2026-09-25). Draft order: reverse standings, worst = 1, champion = 14 (playoff teams by result). All 2026 picks used. Offered: intro minor-league draft + 2026 rookie draft records (requested).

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
night so stat corrections land, older days are final. A day the schedule says had games but whose reports came back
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

Do streaks carry on? (`streak_test()`, nightly, shown on Hot & Cold.) Every skater game after his first 10, grouped by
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

How it is used: only a **confirmed** listing changes the live odds (`E.gamesFrom`, `sgStart`). The confirmed goalie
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

**Settled on 2026-12-23: see "Backtests with more than our 84 matchups".** On 120 practice leagues the season simulation's `noise` of 0.035 holds (0.05 did as well, 0.07 worse).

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
- `tools/research/practice_leagues.py`: made-up leagues of real players' past weeks for `E.simSeason`'s `noise`. 0.035 stays (5% as good,
  0% and 7% worse). `past_weeks.py --fetch` first.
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
  the value beside them. `DP.valuesOff()` (pages-movers.js) says so in one line there, only on the preview and only while it is so. Its words name the
  shutouts: change them when another formula is what differs.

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
  -30 days and the first night). `--backfill` re-scores every nightly data commit in git with today's engine (needs a
  full clone). When the prospect model changes: bump E.PROSPECT_MODEL, run --backfill, commit history.json;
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
    change this season, 2028/2029 watch lists with reports. Old #/draft?tab=b2027 links open the 2027 class.
  - Mock Draft moved here from pages-warroom.js. Queue (localStorage dp_mockq_<team>), odds = 500 drafts from the
    current point for each of your later picks, DP.mockProjection() = 300 all-AI drafts (~0.4 s, cached per engine
    version) for the Draft Center's "League pick". The mock's internals are on DP._mock for check_draft.js.

## Development curves and Draft Race (2026-11-21)

**Partly replaced on 2026-12-23: see "Fewer pages".** Draft Race is a card on Draft Picks now.

  - Development curve (pages-devcurve.js): `DP.devCurve(p)` / `DP.devCurveCard(p)` on player pages (skaters <= 25).
  - Ahead of the curve: `DP.devLeaders()` (pages-devcurve.js), second table on Breakout Watch (`#bo-dev`).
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
  teams, three unowned players, the rest folded away, and today's games (by the schedule and the clock: no scores). An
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
    The history records the engine.js hash; when it differs, the script unshallows the checkout and re-scores every
    night from the git history of data/league.js + data/prospects.js (`--backfill` does the same by hand), so old and
    new nights always use the same valuation. Page: pages-movers.js (`movers`, `DP.loadValues` lazy-loads the file,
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
    `DP.compsCard(p, el)` / `DP.compSummary(c)` in pages-comps.js; on player pages after "Plays like". Goalies
    (c.g): comps by save % and wins a game (league-relative) and workload, values = save % minus the league's.
    Also used by Breakout Watch (History column), Aging Curves (Comps fell, your veterans) and the My Page widget
    `comps` (History says).
  - Market Check (pages-market.js, route `adp`): the build's `apply_adp()` reads Fantrax `getAdp?sport=NHL` (cached a day
    as tools/cache/fantrax_adp.json) through `FX.adp_map()` -> `p.adp` for ADP < `FX.ADP_MAX` (280; above that is
    the undrafted bunch). `DP.marketData()` ranks the drafted pool by ADP (aR) and by p.WAR (wR), gap = aR - wR, and the
    categories where p.war[k] is furthest from the pool mean in SDs (skaters / goalies apart). Players out now are
    left out of the two lists (their projection is cut for missed games). `DP.adpLine(p)` on the player page.

## Future seasons: this season's missed games carry over only in part (2026-12-12)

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

## Goalie aging, backtested (2026-12-12)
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

## Why a value moved (2026-12-23)

Market Movers ("What changed" and the cards), the player page's value box, the quick view and a "why" button in the Trade
Machine say why a player's dynasty value moved in the last day, week, month and since the first night on file:
"Up 4.0 in 8 days: +3.8 from his return from injury (68 games this season, 56 before), +1.0 from more goals and shots,
-0.7 from the rest of the league". Worked out at night (`whyMoved()` in tools/value_history.js, the split in
tools/value_why.js), never in the browser.

- **The split.** The later night's league is held still (replacement level, category weights, market, prospect fits) and the
  player's own numbers are put back to the earlier night's one group at a time (`E.revalue`). Shapley value: each group's
  effect averaged over every order of putting them back, so the parts add up and no order had to be picked. What is left of
  the change shown is "the rest of the league". Groups: **production** (projected numbers per game), **games** (projected
  games, with injuries and availability), **contract** (owned or not, type, salary, years), **record** (what the prospect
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
- To see it before the nightly has run: `node tools/value_history.js`. When engine.js changed it re-scores every night first
  (about 3.5 min, full clone).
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
  - Trade Finder opens on the player picked last on this device, or in "Acquire a target" on the best player two of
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
  - League outlook: cap space by team x season (with HQ's calls, or signed deals only), what comes off the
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
  - Player page "Plays like": `DP.similarPlayers(p, n)` in player-page.js (z-scored per-game rest-of-season rates within F / D /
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
  - Weekly Preview (pages-extras.js) waits for `DP.loadDepthLog` and adds a "Waiver watch" line (top three free
    agents by `DP.breakoutData(L, {maxAge: 99, fa: true})`, score > 1) for the current and next week only.
  - My Page widget registration: a file loaded before pages-mypage.js must not call `DP.regWidget` directly (it
    doesn't exist yet); use `(DP.regWidget || function (k, s) { (DP._wq = DP._wq || []).push([k, s]); })(key, spec)`
    and pages-mypage.js registers the queue when it loads. Read `DP.myWidgetHelpers` inside `render`, not at load.
    (Before 2026-11-21 the Ice Time and Draft Race widgets silently never registered in the browser because of this.)
  - pages-mywidgets2.js: widgets breakout, elo, rater, tonight, agedrift, wins, range, underused, market.

## Navigation and declutter (2026-12-11, reviewed on the preview site first)

**Partly replaced on 2026-12-23: see "Fewer pages" and "A page your way: the Dashboard and the Team Hub".** The hubs, tabs and views work as below; some of the pages named are gone.

- Menu = eight hubs (nine until December 2026; Models went into About), `DP.HUBS` in app.js: `[key, icon, name, [[tab label, [routes]], ...]]` (Home, My Team, This Week,
  Players, Trades, League, Prospects, About). `PAGES` is the page registry (route, icon, title) and `PG` maps a
  route to it; `DP.NAV` is derived from the hubs so search, favorites, My Page and the phone bar keep working.
  `HUB_OF` / `TAB_OF` map a route to its hub and tab; player pages belong to the Players hub.
- `#famtabs` above `<main>`: `.tabs1` = the hub's tabs (the first route of each tab is the link); `.subtabs` = a
  second row when the current tab holds more than one page (e.g. Values: Trade Values, Market Movers, Market Check).
- Side menu (`navHtml`): Favorites, then one row per hub. The hub you are in is always open; others open with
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
  Methods is three views (`rulesView`: League rules / How the numbers are made / Data sources; `?find=` opens the
  methods). League Feed starts at 25 items on a phone, Trade History at 3 trades, Start Here 3 pages per step (all of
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
- **Closed cards on a phone** (`data-fold="what is inside"` on a card, `foldCards()` in app.js, `[data-fold]` in app.css, 700 px and under): what
  somebody opens is kept in `dp_folds` (page and heading without its badges and small print, or the card's id; the last 40), so a card opened on one player's page is open on the next one's. A card
  that is drawn again needs `removeAttribute('data-fw')` first. `DP.unfold(el)` opens one for a link into it without keeping it. The line
  should be the card's answer where there is one. Test: `folds_check.js`.
- **assets/js/deals.js**: trades somebody keeps on the Trade Machine (plan 19.1), in `dp_deals` on this device only: the address's own `t` and `a`, who
  had each piece, the day and what it was worth to the team then. `DP.deals.now(x)` says what is still to be made of it and what has happened since;
  `DP.deals.news(team)` gives the to-do list its line when one can't be made any more. Worth is `E.tradeUse` under the model lens, worked out one deal
  at a time after the page is drawn. Test: `deals_check.js`.
- **assets/js/notes.js**: your own tags and notes on players (plan 9.4), in `dp_notes` on this device only. `DP.notes.tag(p)` gives a
  tag only while it fits who owns him (untouchable / would trade: yours; target / not interested: anyone else's), so a trade never leaves
  an old tag at work. `DP.notes.off(p)` is what every trade idea asks before it offers or suggests a player: the Trade Finder both ways,
  "Search every team" (`DP.dealSearchUi`, whose "players I won't offer" are these tags now), the Team Hub's buy and sell lists (your own
  page only). New trade tools should ask it too, and say how many were left out (`DP.notes.leftOut`). `DP.notes.mark(p)` is the sign in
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

`docs/STAGING_REVIEW.md` says what and why; its "Built on staging" table says where each page is now and how to get it back.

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
  `?at=went-list`). The menu links the list for 60 days, the search always ("Where did it go?").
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
- The category profile is in two views and is built for each, with an id of its own in Season (`tj-cats-season`).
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
  category's best week. 43 KB for a whole season, built in half a second without a browser.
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

## Player page first row (2026-12-11)
- On desktop (1024-1360 px) the stat table ("2026-27 so far vs projection") was 25-40 px wider than its half of the
  row, so the percentile numbers sat past the card's edge, out of view. Its headers are shorter ("25-26", "So far",
  full names in the tooltip), the percentile bar is narrower on this table (`.t.pstat`), the outlook's season table
  has 6 px cell padding (`.t.pout`), and under 1350 px the two cards stack (`.g2.pgrid`). Checked on 80 players
  (the 40 highest-paid, goalies, MNR prospects, free agents) at 1351-1440: nothing scrolls; flows_check covers it.

## live.waitHours 14 -> 20 (2026-12-11)
- A night's last final is around 05:00-05:30 UTC and the next first puck drop around 23:00-00:00 UTC, 17-19 hours
  later, so with 14 the run that followed the night (and started the data refresh) left, and the next evening depended
  on one of GitHub's timers firing in the afternoon. Dec 8-10 they did (16:46, 18:18, 20:56 UTC), but the scheduled
  live-score runs alone came 17 hours apart on Dec 10-11 (07:44 -> 00:45, after that night's first games had started).
  At 20 the session keeps watch through the day (30-minute naps, a successor every 5.3 hours, free on a public
  repository) and still leaves on days with no game within 20 hours (breaks, the offseason), when the scheduler takes
  over again. The alerts heartbeat now runs about hourly all day in season, which the alerts windows were built for.
  No code change: `session()` already handles long waits (check_live covers "out of time while waiting for tomorrow").

## Offseason Planner columns (2026-12-11)
- From Dec 2 to Dec 11 the Roster planner's season columns stacked on top of each other (rows up to 227 px on
  desktop): its cells were `td.pc`, and the player-chip rule `.pc { display: inline-flex }` (ui.js `ui.plink`) also
  matched them, so they stopped being table cells. The cells are now `td.yc`. A scan of all 125 routes at 1360 and
  390 px found no other `td`/`th`/`tr` with a non-table display. flows_check checks the planner's cells, and
  browser_check now flags any table cell or row whose display isn't table-cell/table-row on every route (it flags the
  old planner code, not the fixed one). It also flags internal links (`#/...`) to a page that doesn't exist or a player
  or team that isn't in the data: 0 of about 20,900 links on the 125 routes today. Keep short
  class names off table cells, or scope them (`table.x td.y`) and check `.y` isn't a global rule.

## Rest-of-season blend backtest (2026-12-12)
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

## Weekly matchup calibration (2026-12-12)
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

## Shot quality from MoneyPuck.com (2026-12-12)
- `tools/research/moneypuck.py` (nightly, after the build) downloads MoneyPuck's season-summary `skaters.csv` and
  `goalies.csv` for the current season (the files listed at https://moneypuck.com/data.htm, "free to use for
  non-commercial purposes", credit required wherever shown) at most once every 12 hours and writes data/mp.js (DP.mp,
  keyed by Fantrax id, players in league.js only; ~50 KB). Field order is in the script's docstring. Robots.txt has no
  rules; the terms ask for approval before scraping anything not listed, so nothing else from the site is read.
- Not loaded with the app: pages that show it load data/mp.js on demand and print "Data: MoneyPuck.com".
- It feeds no model (see "Goals in the rest-of-season blend": expected goals can't be backtested inside a season from a
  season-to-date file, and alone they predict goals worse than shots x normal SH%).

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

Tried and left out (same night, same kind of test): an opponent factor on power-play goals (0.3-0.5% less error, too
small to carry), an opponent factor on PIM (about 1.5% squared-error gain in one split, none in the others), and a
back-to-back term for goalie starts (NHL goalie game logs, 2,624 regular-season games 2024-25 to 2026-27: 60%+ starters
start 33% of second nights vs 75% otherwise, backups under 40% start 44% vs 24%; about 1% gain in a team's weekly
goalie GP when the starter's share is known, about 0% with the shares the model has). The back-to-back numbers are
shown as a note in the Goalie planner instead.

## Availability backtest (2026-12-12)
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
night so stat corrections land, older days are final. A day the schedule says had games but whose reports came back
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

Do streaks carry on? (`streak_test()`, nightly, shown on Hot & Cold.) Every skater game after his first 10, grouped by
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
`tools/research/nhl_teams.py` (nightly, after the game logs) joins three NHL sources into `data/nhlteams.js`: the web
API standings (record, points, regulation wins, last 10, streak, home / road, division and wild-card places), and the
stats API team summary (PP%, PK%, shots and goals per game, faceoffs) and realtime reports (hits, blocks, takeaways,
shot-attempt share). The stats reports name clubs only by full name, so they are joined to the standings by it. A night
where any source returns fewer than 32 clubs publishes nothing (the last file stays). Shown on NHL Standings
(Schedule menu): divisions, wild card, league, and a team stats table with each club's games this fantasy week, next
week and in our playoff weeks (with back-to-backs), and how many of its players our league owns (prospects in the
minors slot counted apart). Test: `python tools/test/check_nhlteams.py` (records add up, wins = losses league-wide,
places 1-8 per division and 1-10 per wild-card race, GP fits the NHL schedule).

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

## Future seasons: this season's missed games carry over only in part (2026-12-12)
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

## Prospect career odds: age counts (2026-12-12)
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

## Career games for this season's call-ups (2026-12-12)
- The build fetched NHL landing pages (career games, birth date, draft) only for players rostered, on waivers, with
  2025-26 games or a Fantrax projection. Anyone else who has played this season fell back to "career GP = 2025-26
  games" = 0. A local build on 2026-12-12 found 46 such players: rookies (Anton Johansson 31 games, Owen Michaels 34)
  and veterans back in the NHL (Juuso Valimaki 281 career games, Dylan Gambrell 234, Vinni Lettieri 164).
- Now the landing list also takes everyone with a game in this season's date-range report (the same cached report
  `season_to_date` reads), and an estimated career is never below this season's games. It matters for MNR eligibility
  and graduation counts on pickups, the prospect radar (some of them stop being prospects) and the career odds, which
  now count games to the end of the season.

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

## Goalie aging, backtested (2026-12-12)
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

## Rest-of-season games: the injury list, then the long-run share (2026-12-12)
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
`tools/research/starting_goalies.py` reads Daily Faceoff's public starting-goalies page (`/starting-goalies/<date>`,
its `__NEXT_DATA__` JSON; robots.txt allows it): one goalie per team with a news strength, Confirmed, Likely or none.
The live job (`tools/scoreboard.py`, `starting_goalies()`) reads it at most every 30 minutes while one of the day's
games is still to start and publishes the day's history in the live file as `live.sg` = {NHL team: [[first seen
(UTC), goalie, "C" / "L" / "", NHL id], ...]}, the last entry current. A team's listing stops changing once its game
has started (the page flips everything to Confirmed after the fact). Names are matched to NHL ids through the published
player list (full name, then team + last name).

How it is used: only a **confirmed** listing changes the live odds (`E.gamesFrom`, `sgStart`). The confirmed goalie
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

## Mid-week odds (2026-12-12)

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

## Tonight's lines in the live file (2026-12-13)
The live job also publishes every player's line so far tonight, not only the Fantrax lineups' totals: `live.gl` in
score.json = {NHL id: row} in the game-log format of `tools/research/game_log.py` without the day (skaters [team,
opponent, home, g, a, pim, sog, stp, hit, blk, tk, cor], goalies [team, opponent, home, started, w, ga, sa, sho,
minutes]; Cor counted from the play-by-play like everything else live). The staging app scores its own lineups from
it between nightly builds (the nightly game log takes over a day once it has it). A busy night (13 games, ~500
players) adds about 22 KB to the file. Checked in `tools/test/check_live.py` on a made-up game.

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
  best-vs-league lineup only when none is set), with a note that the Team Hub's check aims at the whole league.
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

## World Juniors tournament lines (2026-12-18)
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
  teams, three unowned players, the rest folded away, and today's games (by the schedule and the clock: no scores). An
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

## A page whose code or data doesn't come (2026-12-23, staging)
`DP.loadPart()` fetches the auction's code and the later half of the nightly data. A page that waits for one says "couldn't be
loaded" after `DP.partWait` (25 s) without an answer, and still opens by itself if it comes after that; a card on a page just keeps
waiting. "Try again" asks with an address of its own (`&try=1`): on GitHub's Safari engine a second request for an address that
had failed was never answered, neither loaded nor failed, so the page stayed empty for good. Test: `tools/test/parts_check.js`.

## Older phones (2026-12-23, staging)
The site is meant to be read and used, the auction room included, from iOS 15.0 and Chrome 95 on (an iPhone 6s, 7 or SE stays on iOS 15,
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
- Test: `tools/test/oldphone_check.js` (pictures: `--shots=<folder>`). `tools/test/old_phone.js` makes Chromium such a phone: names it shouldn't know are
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

### Line change log fixes (third data audit, 2026-12-18)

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


### Fifth data audit fixes (2026-12-18)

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

### Sixth usability pass on the HQ (2026-12-18)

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

### Sixth data audit: aging curves, comps, Market Movers (2026-12-18)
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

### Seventh usability pass on the HQ (2026-12-18)

A tester played Wags8210, a bubble team (36% playoffs, 5.3% title), a week before the deadline. The questions were
"buy, hold or sell?", "can I afford Matthews?" and "how much does this week's matchup matter?". Fixes:

- **Cap room once injured players return.** `E.irBack(p)` gives the week an IR-slot player is projected back: the
  first week his expected games reach half of a healthy week (`E.games`, the injury return curves), or the next lock
  if he isn't on the injury report. `E.capWithIR(team)` takes each returning salary off this season's cap space in
  that order and returns the lowest point. The Deadline page and the Trade Machine's impact table show "$X with IR
  back" under cap space. When a deal is legal today but not once they return, the team context says so, with the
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

### Seventh data audit: league pages (2026-12-18)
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

### Eighth usability pass on the HQ (2026-12-18)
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

### Ninth usability pass on the HQ (2026-12-18)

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

### Eighth data audit: rankings pages (2026-12-18)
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

### Ninth data audit: forecast pages (2026-12-19)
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

### Tenth usability pass on the HQ (2026-12-19)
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
  `E.dropKey`: drop cost in half-win steps, then total dead cap, then how often he starts, then dynasty value.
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

### Tenth data audit: the weekly decision pages (2026-12-19)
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

### Eleventh data audit: the trade pages (2026-12-19)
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

### Nightly sanity checks that failed Dec 20-22 (2026-12-22)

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
- **Closed cards on a phone** (`data-fold="what is inside"` on a card, `foldCards()` in app.js, `[data-fold]` in app.css, 700 px and under): what
  somebody opens is kept in `dp_folds` (page and heading without its badges and small print, or the card's id; the last 40), so a card opened on one player's page is open on the next one's. A card
  that is drawn again needs `removeAttribute('data-fw')` first. `DP.unfold(el)` opens one for a link into it without keeping it. The line
  should be the card's answer where there is one. Test: `folds_check.js`.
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

### Fantrax answers that can't be used (2026-12-22 and 23)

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

### The data gate (2026-12-23)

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

### Season totals, odds after a result, projected records (2026-12-23)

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

## Fewer pages (staging, December 23, 2026)

`docs/STAGING_REVIEW.md` says what and why; its "Built on staging" table says where each page is now and how to get it back.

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
  `?at=went-list`). The menu links the list for 60 days, the search always ("Where did it go?").
- **Old addresses**: `DP.sayMoved()` says "Season Sim is part of Playoff Picture now." once per old page (`went`).
- **Search**: an old name typed in full (`WENT` in pages-tour.js) comes first; for a page put away the row says "instead of
  Market Check".
- **Team Hub**: its view buttons stay under the header on a phone (as the old jump bar did), and a tap goes to what it shows
  when that starts below the screen (`ui.views`). `ui.headH(t)` = how much of the top is taken; use it when scrolling to something.
- **Test**: `node tools/test/newlook_check.js`.
## Model checks on 12 weeks (2026-12-23)

What each means for a manager is in `docs/wip/model-changes.md`. Ranges are 90%, resampling matchups by week, players, goalies,
teams or trades. One rule: a change has to beat today's model on data it wasn't fitted on.

### Were the odds right?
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

### The trade lens on trades it hasn't seen
`lens_check.js`, 28 trades, none new since the last fit. Mean squared imbalance per trade: leave one out 0.105 against 0.135 for the model
lens (difference -0.074 to +0.014); fitted before this season, 0.134 against 0.265 on this season's four. Resampled, picks land
on x2-x8 in 84% of the fits and cap on 0 in 84%. `--wide` (this season to x4, no yearly discount) gives 0.095, better by 0.001 to
0.020, but sits at the edge again and nearly doubles the grid a phone has to work through. Not used; rerun after the deadline.

### How far off is an auction estimate?
`auction_range.js`. The range (`E.auction.lo`/`hi`, the middle half of price / model) was measured on one auction, so it is checked on the
other: the 148 deals of the 2025 auction still on the sheet, valued from the three seasons before it (its own k, 0.357 against
0.152: every team had a whole cap). 52% inside, 84% inside the 10th-90th percentile range. By price (each auction's own spread): 29%
inside under $5M, 84% over $10M. A spread growing with price^0.25 scored better inside the 2025 auction (7.54 against 8.34,
-1.01 to -0.58) and the same inside 2026's, but carried from 2026 to 2025 it held only 22%, so one multiplier stays. The words
come from `E.auctionOff()`; the 2025 deals of one year have run out, so cheap players there are untested.

### Days ahead and bad data (2026-12-23)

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

### Pages that disagreed, dead links, random use (2026-12-23)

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

### Everyone can use it, and no page got slower (2026-12-23)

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
  every width (`.wide`: the table doesn't fit).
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
needs. Something that shouldn't print gets the class `noprint`. `tools/test/print_check.js` prints seven pages and reads them back.

# 11. Alerts, offline copy, preview, going live and guides

## League guide PDF (assets/Dynasty-Puck-HQ-Guide.pdf)
Rewritten 2026-12-23 for the new menu: seven tall pages (6 x 13.3 in, like the auction guide) that read on a phone, in place of
32 Letter pages. Rebuild it after a change to the menu, the rules or the look: `python3 tools/guide/build_guide.py` (about a
minute; `--work DIR --no-shots` for the text only).
- Text: `tools/guide/guide.html`. `[[race|Playoff Race]]` is a link to that page. The build stops if the site has no page of
  that name there, and `moved_check.js` checks the same on every push.
- Pictures: `tools/guide/shoot.js`, one card of the site each, at a phone's width, cut to `h` pixels from `y` down. After a change
  of a card's layout look at the bottom edges once and move `h` to the end of a row. `node tools/guide/shoot.js <dir> race cap`
  takes only those.
- Rules, dates and the list of moved pages come from the site (`facts.json`), so a change in config/league.json reaches the guide
  with the next build.

## Guide PDF, the first version (2026-11-10)

**Replaced on 2026-12-23: see "League guide PDF".**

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
- **Going live and back**: `docs/GO_LIVE.md`, `tools/go_live.sh check | prepare | switch | back` (works in this checkout, prints the push,
  never pushes; `LIVE_BRANCH=other` to rehearse in a copy). `back` also merges the way back into the preview branch with the new
  code kept: a plain merge from `main` afterwards would delete it there.
- **`/staging/` without anything to preview** (index.html, manifest.json and assets the same as the live site): `assemble_site.sh` writes
  one noindex page that opens the same address on the live site.
- **A page and its code belong together.** index.html sets `window.dpShell = 1`. Newer code on an older page (`DP.oldShell` in util.js; the
  offline copy on a slow connection) fetches the page until it has the mark, then reloads; app.js doesn't start meanwhile. An
  older page whose bundle is gone: the error listener in index.html fetches the page again, once a minute at most, and sw.js answers a
  404 for a `?v=` file from its copy. If index.html changes in a way older code can't handle, raise the number and the test for it.
- **Settings made on the preview** (`dps_`) are copied to `dp_` once per device (`dp_previewIn`), only where the live site has nothing.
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
- `check_auction_random.js` sets such times from dice of their own; `--plain` leaves them out, so the auctions `check_auction_referee.js` keeps by number stay what they were.

# 13. Tests and tools

## How to run the checks

Tests (run before pushing; the browser ones need Playwright via PW_PATH):
- **All of them:** `node tools/test/all.js` runs what the changes since the last push call for, several at once, one line each.
  `all.js numbers` (the rules and data, about a minute), `all.js pages` (every page in a browser), `all.js auction`, `all.js all`, or single
  names. The ones that need Docker, the full-size auction and the hidden fantasy app's run only by name.
  `--browser=webkit` or `firefox` runs them in Safari's or Firefox's engine (tools/test/other_browser.js); GitHub does that and the rest on
  every push to staging (.github/workflows/site-checks.yml).
- **A failed check never sends an email.** Both check workflows ("Site checks", "Auction room checks") always finish green; what failed is
  a mark on the commit ("checks: 2 of 21 failed"), a warning and a table on the run's page (.github/actions/say). Only the nightly
  refresh, the deadline snapshot and a deploy still fail loudly, because the site is out of date then.
- **Questions to the user** ("Drop him?", "Bid $5M?") are `ui.ask(message, okLabel, options)` in assets/js/ui.js, never the browser's own
  confirm() or prompt(): those stop the page's clocks, and some phones block them. It gives back a Promise: `true`, the typed text, or
  `null` for no. `{careful: true}` puts the keyboard on "Cancel". In a browser test, `require('./ask_kit')` answers them.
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
- `node tools/test/check_monkey.js --hq [--steps 2000] [--seed 4] [--width 390|1360|both]`: monkey test; random
  clicks, typing, options and dialogs in long sequences over every page, with the steps that led to any script error
  and any page wider than the screen. Without `--hq` it runs the staging app's pages. 2026-12-13: 2,000 steps at each
  width, no errors, nothing too wide (~10 min a width).
- `node tools/test/agree_check.js`: do the pages agree? The same fact read off every page that shows it (see "Pages that
  disagreed" at the end), 2-3 minutes. `links_check.js`: every link and button on every page, about 4 minutes.
  `monkey_check.js`: a minute of seeded random use of the HQ pages, each finding with a line that replays it. All three
  share `page_kit.js`; `DP_ROOT=path` tests another copy. `tables_check.js` (30 seconds): every table's CSV, search box and
  owner column say what the page says. `look_check.js` (a minute; `all` = every page; the tablet in light too, and the auction's pages with a practice auction): cards that touch, text on a card's edge, text that runs into the next column, a
  name broken mid-word, a heading beside its colored cells (`th.hc` over `td.hc`), your own row without its green and red.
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
  best-vs-league lineup only when none is set), with a note that the Team Hub's check aims at the whole league.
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
  back" under cap space. When a deal is legal today but not once they return, the team context says so, with the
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
  `E.dropKey`: drop cost in half-win steps, then total dead cap, then how often he starts, then dynasty value.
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
| Other `noise` in the season simulation | error 0.317 now, 0.318 at 5%, 0.326 at 7% | [Backtests with more than our 84 matchups](#backtests-with-more-than-our-84-matchups-2026-12-23) |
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

## New notes, not sorted yet

(Add a note here: `## What it is about (date)`, then what the next maintainer has to know.)

## How many taps a job takes (2026-12-23, staging)
Sixteen jobs of a normal week, done by a script on a 390 px phone with the published version, from the Dashboard with a team picked: seven for a
contender (C), six for a rebuilding team (R), three for somebody who looks in once a week (W). A screen is what fits between the header and the
bottom bar. Jobs not marked "same" are the ones that were changed.

| Job | Taps, before → after | Screens scrolled, before → after | |
|---|---|---|---|
| C: my score, and what is still open this week | 1 → 1 | 1.4 → 0.5 | |
| C: next week's lineup from the suggestion, on to Fantrax | 1 → 1 | 0.9 → 0.6 | |
| C: two free agents beside the player I'd drop | 17 → 10 | 1.2 → 0.2 | |
| C: best pickup for next week, and who makes room | 1 → 1 | 1.6 → 1.6 | same |
| C: is this offer from the chat good for me? | 2 → 2 (23 letters typed) | 0 → 0 | same |
| C: a trade with the team I dealt with last time | 7 → 5 | 0 → 0 | |
| C: next week's opponent, category by category | 1 → 1 | 1.2 → 0.5 | |
| R: how my prospects did last week | 4 → 2 | 0 → 0 | |
| R: what a player costs over the next seasons | 3 → 3 (5 letters typed) | 2.6 → 0 | |
| R: who would trade for my veteran | 4 → 4 | 1.2 → 0.7 | |
| R: who on my team is hot or cold | 3 → 3 | 1.9 → 0.2 | |
| R: follow a player, and look at the list | 4 → 4 (5 letters typed) | 0 → 0 | same |
| R: my watchlist, a week later | 3 → 3 | 0 → 0 | same |
| W: what changed since I last looked | 0 → 0 | 2.0 → 1.2 | |
| W: last week, my result | 1 → 1 | 0.9 → 0.9 | same |
| W: who is hurt on my team, and until when | 3 → 3 | 0 → 0; sideways twice → once | |

- The two versions were not walked by the identical script: where a new way was made (the message after "+ Compare", the salary in the quick view,
  "vs <team>" on the Dashboard), the "after" run takes it. Somebody who goes the old way still needs what they needed before.
- "Two free agents beside the player I'd drop" is 10 taps when the player is one of the four suggested; anybody else has to be typed or starred first.
- Waiting was measured too, and says nothing: the same job on the same version took from 1.1 to 1.5 s or from 1.7 to 4.9 s, depending on what else
  the machine was doing. No page was made faster here.
- **Kept, and how to get back.** `tradeWith` (the team of the last deal in the Trade Machine; Clear forgets it) and `radarShow` (whose prospects on the
  Radar's Stock watch and News; "All prospects" is a choice like the others). An address that names a team or a group wins over both. They are in
  `DP.SETUP`, so they travel with a setup and go with "Back to normal". On staging "forget" stores the normal value: a deleted key would fall back to
  the live site's.
- **On a phone, a table's box is narrower than the window.** The first try at the injury table made the owner a badge and was checked against the window's
  width: it passed while "Return" was cut off, as one long status ("Game-time decision") on the first page widens the column. Now the status is the
  short word there (`ui.injWord`), and part 5 of `flows_check.js` puts the long one on the page and measures against the box.
