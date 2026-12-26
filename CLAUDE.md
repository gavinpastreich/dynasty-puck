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

## Where things are
- The site is static HTML and JS: `index.html`, `assets/js/` (one `pages-*.js` file per page or part, `app.js` holds the menu and routes, `ui.js` the
  shared pieces, `engine.js` the models), `assets/app.css`. The data files in `data/` are written by the nightly run, never by hand.
- The nightly: `.github/workflows/refresh-data.yml` -> `tools/build_data.py` and the scripts in `tools/` and `tools/research/`. The live scoreboard:
  `tools/scoreboard.py`, the `live-data` branch. Phone alerts and email: `tools/alerts.js` (**only with `--dry` outside GitHub**: it writes to 14 teams).
- **`docs/BUILD_NOTES.md`**: how each part works and why, sorted by part, with a table of ideas that were tested and left out. Read a part's notes before you
  change it, and add a new note at the bottom. `docs/COMMISSIONER.md`: upkeep, settings, "A run failed", the new-season checklist.
- The auction room: `docs/AUCTION_ROOM.md` (rules, server, hosting), `docs/AUCTION_TEST_NIGHT.md`, `docs/AUCTION_SUMMER.md`. Server: `tools/auction-server/`.
  Rules: `assets/js/auction-core.js`, and once more in `tools/test/auction_referee.py`: a change to a money rule goes into both.
- New or changed looks go to the preview branch first (`claude/happy-lamport-cxojhx`, shown at `/staging/`), and live only when the owner says yes. Wrong
  numbers and broken pages: live, once tested. Merge `main` into the preview, never the other way: the switch is `tools/go_live.sh` (`docs/GO_LIVE.md`).
- What was done in December 2026 and what is still open: `docs/OVERNIGHT_PLAN.md`. What waits for the owner: the dated folders in `docs/`, on `main`
  (the owner may write answers there: fetch before you change one).

## Rules of the code
- The season is one setting (`season` and `rawFolder` in `config/league.json`): never type a year or a season into code or labels. JS: `E.Y0`,
  `DP.sy(k)`, `DP.yr(k)`; build_data.py: `sy(k)`, `sid(k)`.
- One matchup has one win chance on every page: `DP.weekSim()` / `DP.bestOdds()`. Chances are written with `U.odds`, never `U.pct`.
- NHL stats API: reports only through `get_paged()` in `tools/nhl_api.py`, filters from `season_exp()` / `date_exp()`.
- MoneyPuck: only the listed season-summary files, "Data: MoneyPuck.com" wherever shown. Daily Faceoff: only the pages already read.
- Questions to the user: `ui.ask()`, never `confirm()`.
- After a change to `engine.js` that changes stored numbers, or after merging the nightly's data while the two branches' engines differ:
  `bash tools/rescore_staging.sh`. After a change to the prospect model also raise `E.PROSPECT_MODEL`.

## Before every push
- `node tools/test/all.js` runs the checks the changes call for; `numbers`, `pages` and `auction` are whole groups (`--list` shows them). GitHub runs all of
  them on every push, in three browser engines: the mark next to the commit counts, not the Actions page.
- Look at the changed page yourself, on a phone's width too.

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
  Every ELC that ends can be extended by its team, whatever his age. After that extension he's an RFA if he's under 27, else a UFA.
  Post-ELC RFA up (under 27 on June 30): 1.5x (2-4y) or 1.75x (5-6y) premium on a base that can't drop; 27+ = UFA.
  RFAs on auction contracts (BID, and RFA1 deals signed off them) use the sheet formula instead (mult x salary + add-on).
  RFA rights are for players who came up through a team's own minors: a player won in an auction goes back to the auction when his deal ends, whatever his
  age (owner, 2026-12-24). Only the deals from the first auction, in 2025, are different: the sheet formula above.
  Hometown discount: the team that held the player continuously from the trade deadline until he became a free agent (E.htdTeam; the playoffs count) pays
  10% less than its winning bid (the bid sets the term), also when it dropped him itself in the summer. ELCs are $1.5M for 1 or 2 years. Dead cap: BID/RFA1/ELC drops only.
  A bid that puts a team over a later season's cap is allowed, with a warning.
  The auction's usual form: 24 hours a player, 3 players up per team. No projected prices or values in the auction room (owner, 2026-12-24).
  The minor league draft has no time limit per pick. Three IR slots per team. Players in a Fantrax IR slot don't count against the current season's cap (future seasons still do).
- League settings live in `config/league.json` (commissioner edits it on GitHub; the site rebuilds itself).
- Fantrax league `cbufqc8umo5xrjzu`: public API at `https://www.fantrax.com/fxea/general/` (tools/fantrax_api.py). Since 2026-12-16 it needs an
  API key (GitHub secret `FANTRAX_API_KEY`, docs/COMMISSIONER.md); without one every build keeps the last good snapshot.
  The site never calls Fantrax: the live job publishes rosters and standings as fx.json on `live-data` on game days (every 15 min while games are on)
  (`fx_refresh()` in tools/scoreboard.py), read by assets/js/live.js (test: `node tools/test/live_fx_check.js`).
- Raw data: `raw/2026-27/`. Fantrax's "+/-" column is roster-% change, not plus-minus.
