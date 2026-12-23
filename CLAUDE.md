# Dynasty Puck: instructions for Claude

This repo powers the website for **Dynasty Puck**, a 14-team Fantrax dynasty hockey league:
https://gavinpastreich.github.io/dynasty-puck/ (deployed by GitHub Pages from `main`).

## Ground rules
- **Only work in this repository.** Do not read, clone, fork, or modify any other repository.
- When a piece of work is done and verified, **commit and push to `main`** so the league sees it.
  Don't leave finished work unpushed. End commit messages with a Claude co-author line that names the model
  doing the work, e.g. `Co-Authored-By: Claude <model name> <noreply@anthropic.com>`.
- The owner wants you to **go the extra mile without being asked**: research anything missing on the
  public web, add features you think a serious dynasty league would love, and polish them. Ask questions
  only when a decision is genuinely theirs (league rules, schedule, preferences). Otherwise pick a
  sensible default, label it in the app, and keep moving.
- **Never invent stats.** Every number shown must come from the raw files, a public source, or a
  documented model. Label projections and estimates as such.
- Verify before pushing: run the data build, open the site in a browser, click through every page,
  check the console for errors, and test at phone width.

## Current mission
**Overnight runs until Christmas 2026: work through `docs/OVERNIGHT_PLAN.md`** (its progress log says where things stand; new things stay on staging). `docs/NEXT_TIME.md` has the state at the December 22 pause. Delete this line and both files once done.


Build **Dynasty Puck HQ**: one fast static HTML/JS app that merges and replaces the old R/shinylive FA
app (`fa-app/`) and Prospect app (`prospect-app/`). The full plan, verified data definitions, and tested
data sources are in **`docs/REBUILD_PLAN.md`**. Read it first. The feature checklist and "extra mile"
list are in **`docs/FEATURE_CHECKLIST.md`**. Work through all of it.

In-season pieces added in November 2026 (how they work is in `docs/BUILD_NOTES.md`, upkeep in `docs/COMMISSIONER.md`):
the live scoreboard (`tools/scoreboard.py`, the `live-data` branch), Category Insights, the Prospect Radar
(`tools/research/scrape_news.py`, `tools/prospect_radar.js`), traded cap space, the Offseason Planner, and the draft
tracker behind the Draft Center and Mock Draft (`tools/research/draft_tracker.py`). Added 2026-11-19: team colors/badges
(`config/league.json` teams[].color/abbr), the offline copy (`sw.js`), share-as-image (`assets/js/share.js`), and
`assets/js/pages-season.js` (IR check, Trade Deadline, Playoff Picture, Commissioner Checks, World Juniors from
`tools/research/wjc.json`; tournament lines = the NHL player pages' "WJC-20" season lines, `DP.wjcLine`, read nightly while it's on: `landing_age()` in the build) and `assets/js/pages-scout.js` (Opponent Scouting). Added 2026-11-20: pages-pickup.js, pages-form.js (last 14 days =
`p.l14` from `recent_form()` in the build), pages-rivals.js, pages-records.js, pages-me.js (watchlist, last visit). Added later on 2026-11-20: Market Movers
(`tools/value_history.js` -> data/values.js; re-scores the whole history itself when engine.js changes), Line & PP
Changes (`tools/research/depth_log.py` -> data/depthlog.js), pages-tape.js (Tale of the Tape), pages-tour.js (Start Here), pages-flow.js (day-by-day win odds from
`SB.week_days()` -> data/weeks/dNN.js). The NHL
stats API caps responses at 100 rows: always fetch reports through `get_paged()` in `tools/nhl_api.py`, and since 2026-12-17 it only answers nhl.com-shaped filters: build them with `season_exp()`/`date_exp()` there. If you change the prospect model in
`assets/js/engine.js`, bump `E.PROSPECT_MODEL` and run `node tools/prospect_radar.js --backfill` in a full clone.
Nightly also runs `node tools/presim.js` (precomputed 1,500-season sim -> data/sim.js; regenerate it after a local data build) and `node tools/qc_sources.js` (re-checks standings, rosters and every owned player's NHL totals against the sources -> data/qc.js, shown on Data & Updates). Added 2026-11-21: Ice Time (`p.ice`/`p.i14` from the build, pages-usage.js) and Aging Curves (data/aging.js from
`write_aging()` in the build, pages-aging.js; ten seasons: the six oldest in raw/nhl-history from `tools/research/aging_history.py`, goalies included). Also: pages-draftrace.js (Draft Race), pages-teamrange.js, pages-catmap.js,
pages-thresholds.js, pages-agedrift.js, pages-market.js (Market Check: Fantrax ADP `p.adp` from `apply_adp()` in the build), pages-comps.js (historical comps on player pages, data/comps.js from `write_comps()`). NHL EDGE tracking (skating and shot speed, zone time, high-danger shots and goals, goalie high-danger save % and goal support): `tools/research/nhl_edge.py` -> data/edge.js (DP.edge), nightly, one request per player with NHL games, at most every 20 h. Shot quality (expected goals, high-danger chances, goalie goals saved above expected): `tools/research/moneypuck.py` -> data/mp.js (DP.mp), nightly, from MoneyPuck.com's listed season-summary CSVs only (non-commercial, credit "Data: MoneyPuck.com" wherever shown; no other MoneyPuck pages). Availability (share of team games a player plays: `availability()` in the build -> `p.av`, history in raw/2026-27/avail/; docs/BUILD_NOTES.md "Availability backtest"). Official weekly matchup scores: the change in each team's Fantrax standings over a week (`archive_week()`/`week_scores()` in tools/fantrax_api.py -> raw/2026-27/fantrax/standings_weeks.json, backfill `tools/research/fantrax_weeks.py`) -> `DP.league.fxWeeks`; weeks a snapshot gap leaves unscored come from Fantrax's getMatchupScores (`fill_weeks()` -> raw/2026-27/fantrax/matchup_weeks.json); `E.history()` uses them as the matchup result (`g.off`/`g.rb` when the rebuilt categories disagree). The goalie minimum's categories come from `goalieMinCats` in config/league.json (Fantrax: GAA and SV% only). NHL roster moves: `tools/research/nhl_moves.py` -> data/nhlmoves.js (nightly; call-ups, send-downs, trades). Game logs: `tools/research/game_log.py` -> data/gl/<NHL team>.js (nightly, one NHL report per game day, raw/2026-27/gamelog/), plus data/streaks.js (point streaks, goal droughts, goalie quality starts). NHL standings and team stats: `tools/research/nhl_teams.py` -> data/nhlteams.js (nightly; pages-nhlteams.js). Starting goalies: `tools/research/starting_goalies.py` (Daily Faceoff's public page, read by the live job into score.json `live.sg`; only a confirmed starter moves the live odds; nightly `--archive` files the day's listings in raw/2026-27/startgoalies/, `--check` scores them against the game logs). Cor for this season's games: counted from NHL play-by-play (`tools/pbp_cor.py` -> raw/2026-27/cor/<date>.json; on-ice shot attempts at 5-on-5 and with a goalie pulled, shift charts or the NHL's HTML report), used by the scoreboard, weekly history, season to date and game logs; the stats-API Cor model is the fallback and stays for projections. A player's NHL team for schedules is `p.nt` (the NHL's current team), not `p.t` (the preseason Fantrax export). Hometown discount timing: each nightly Fantrax change carries the snapshot window it happened in (`prev`/`seen`), placed against the trade deadline by `E.htdInfo` ("(unconfirmed)" when the window takes in the deadline); on the deadline's night `.github/workflows/deadline-eve.yml` starts a refresh 40 minutes before it. Injury absences in the season projection: `tools/research/injury_return.py --write` -> tools/research/injury_return.json (return curves by injury listing, read by the build; rerun by hand in a full clone every few weeks, backtest in `tools/research/ros_games.py`). Past-prospect comps on prospect pages: `tools/research/prospect_comps.js` -> data/pcomps.js, goalies `tools/research/goalie_comps.js` -> data/gcomps.js (both by hand, from the draft backtest data; prospect career odds by age are checked with `tools/research/career_age.js`, goalies' with `goalie_age.js`). The guide PDF is rebuilt with tools/guide (shoot.js, then build_guide.py). The season is one setting (`season` and `rawFolder` in config/league.json): never type a year or a season into code or labels, use `E.Y0`, `DP.sy(k)` ("2026-27" + k seasons) and `DP.yr(k)` in JS, `sy(k)`/`sid(k)` in build_data.py (docs/COMMISSIONER.md "New season checklist"). One matchup has one win chance on every page: `DP.weekSim()`/`DP.bestOdds()`. Moves first seen across a gap in the Fantrax record are dated with `U.moveSpan()`/`U.moveDate()`. Checks to run before pushing: `node tools/test/check_trade.js`, `check_scoreboard.js`, `check_radar.js`,
`check_draft.js`, `check_weekly.js`, `check_season.js`, `python tools/test/check_fantrax.py`, `check_pbpcor.py`, `check_avail.py`, `check_dfo.py`, `check_depthlog.py`, `check_nhlmoves.py`, `check_gamelog.py`, `check_nhlteams.py`, `check_live.py`, and the browser runs in `tools/test/` (they need Playwright): `agree_check.js` (the pages agree with each other), `links_check.js` (every link and button), `monkey_check.js` (seeded random use; each finding prints how to replay it), `flows_check.js`, `browser_check.js`. Auction room (staging, docs/AUCTION_ROOM.md): `node tools/test/check_auction_core.js`, `check_auction_server.js`, `check_auction_alerts.js` (alerts with the room closed: Web Push and email, against the stand-ins in `auction_test_fakes.js`), `auction_browser_check.js` (Playwright, 15 browsers), `auction_rules_browser_check.js` (Playwright: bid rules, cap, results exports), `auction_manager_browser_check.js` (Playwright: a manager's side on a phone: tap guard, since-last-visit, pauses, overnight), `auction_plan_browser_check.js` (Playwright: contract calls, live clock changes, the queue, the market), `auction_guard_browser_check.js` (Playwright: over-cap warnings, jump bids, sale corrections, the view-only link), `auction_entry_browser_check.js` (Playwright: the "Enter on Fantrax" list), `check_auction_container.js` (needs Docker), `check_auction_https.js` (Docker: the compose file + Caddy over HTTPS), `check_auction_setup_script.js` (runs tools/auction-server/deploy/setup-vps.sh here; ports 80/443 free), `auction_https_rehearsal.js` (Docker + Playwright: a whole mock auction in 15 browsers through Caddy, with an outage, a restart and a restore), `auction_soak.js` (Playwright, about 4 min: a full-size auction, 14 bot teams, a slowed phone, limits on memory, answer time and stalls). Hosting setups: tools/auction-server/deploy (docs/AUCTION_ROOM.md "Hosting").

## League facts (quick reference)
- 15 weekly H2H categories. Skaters: Pt-D, G, A, 2G+A, PIM, SOG, STP, Hit, Blk, Tk, Cor.
  Goalies: W, GAA (lower wins), SV%, SHO. Season standings = total category W-L-T.
- Lineups lock **weekly**: 12F / 6D / 2G starters + 3 bench. MNR-contract players can be started.
- Cap follows the NHL cap: $104M (2026-27), $113.5M (2027-28), $127.5M projected (2028-29).
  Contracts: BID, RFA1, ELC1 ($1.5M), MNR ($0), FA.
- MNR graduation uses **career** NHL GP: 84 skaters / 42 goalies (commissioner, 2026-09-26; was 82/41). A player who graduates mid-season stays at $0
  and signs his ELC (or is dropped) in the offseason; if he's on the active roster when he graduates he can't be
  moved back down to the minors. One not graduated by the end of the regular season can stay at $0.
- Auction: winning bid sets the term (2026/2027 bands: $1-2.9M 1y, $3-4.4M 2y, $4.5-7.4M 3y, $7.5-9.9M 4y,
  $10-13.9M 5y, $14M+ 6y). ELC up: 2y $2.5M / 3y $4M / 4y $5.5M / 5y $7M / 6y $9M / 1-yr ELC ext $1.75M then UFA.
  Post-ELC RFA up (under 27 on June 30): 1.5x (2-4y) or 1.75x (5-6y) premium on a base that can't drop; 27+ = UFA.
  RFAs on auction contracts (BID, and RFA1 deals signed off them) use the sheet formula instead (mult x salary + add-on).
  Hometown discount: the team that held the player continuously from the trade deadline until he became a free agent (E.htdTeam) pays 10% less than its
  winning bid (the bid sets the term). ELCs are $1.5M for 1 or 2 years. Dead cap: BID/RFA1/ELC drops only.
  Players in a Fantrax IR slot don't count against the current season's cap (future seasons still do).
- League settings live in `config/league.json` (commissioner edits it on GitHub; the site rebuilds itself).
- Fantrax league `cbufqc8umo5xrjzu`: public API at `https://www.fantrax.com/fxea/general/` (tools/fantrax_api.py). Since 2026-12-16 it needs an
  API key (GitHub secret `FANTRAX_API_KEY`, docs/COMMISSIONER.md); without one every build keeps the last good snapshot.
  The site never calls Fantrax: the live job publishes rosters and standings as fx.json on `live-data` on game days (every 15 min while games are on)
  (`fx_refresh()` in tools/scoreboard.py), read by assets/js/live.js (test: `node tools/test/live_fx_check.js`).
- Raw data: `raw/2026-27/`. Fantrax's "+/-" column is roster-% change, not plus-minus.
