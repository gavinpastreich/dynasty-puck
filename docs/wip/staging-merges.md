# Staging merges: notes for whoever builds them

Goes with `docs/STAGING_REVIEW.md` (the owner's version). Written against staging commit `fa8c16d`; line numbers are from there.
Nothing here is built, and nothing should be built before the owner has said yes to the review. The auction room
(`auction-*`) is out of scope. `auction` without a dash is HQ's old War Room and is in scope.

Count: 72 menu pages now. 5 dropped (`nhlteams`, `leaders`, `stacks`, `punt`, `adp`), 17 merged (`rankings`, `elo`, `scout`,
`season`, `scenarios`, `path`, `outlook`, `usage`, `shots`, `draftrace`, `tape`, `trophies`, `awards`, `moves`, `preview`, `signing`,
`auction`), 50 left. The Models hub disappears: `aging` and `scorecard` go to About.

## Order, value, effort, risk

Effort: S = up to half a day's work for a person, M = about a day, L = more. Value = what a manager notices.

| # | Step | Value | Effort | Risk | Why there |
|---|---|---|---|---|---|
| 0 | Redirect table | none alone | S | low | Everything below needs it |
| 1 | Drop `stacks`, `leaders`, `nhlteams`, `adp`, `punt` | high | S | low | Only deletes; 5 menu entries |
| 2 | `season` → `playoffs`, `scenarios` → `race`, `path` → `deadline` | high | M | low | Six copies of one table become three |
| 3 | `scout` → `matchup` | high | M | medium | Two lineups, two sets of odds to reconcile |
| 4 | `rankings` + `elo` → `power` | high | S | low | |
| 5 | `outlook` → `cats` | medium | S | low | |
| 6 | `draftrace` → `picks` | medium | S | low | |
| 7 | `tape` → `rivals` | medium | S | low | |
| 8 | `trophies` + `awards` → `records` | medium | S | low | |
| 9 | `usage` → `lines`, `shots` → `luck` | medium | M | low/medium | MoneyPuck credit has to follow the numbers |
| 10 | `moves` → `feed`, `preview` → `weekly` | medium | S | low/medium | Links to `preview` leave the site (calendar files) |
| 11 | Single cards | high | S | low | One line each |
| 12 | Show only in season | medium | S | low | |
| 13 | `cap` "Next summer" + `signing` + `auction` → `offseason` | high | L | high | Last: money rules, and the auction work must be settled first |
| 14 | Unused code | none | S | low | |

## 0. Redirects and the menu

`render()` in `assets/js/app.js:257` sends an unknown route to the home page with a "There is no page called" note, so a removed
route needs an entry first.

- Table in `app.js`: `DP.MOVED = { old: function (q, arg) { return [route, arg, query]; } }`. At the top of `render()`, before
  `DP.pages[h.route]` is read: if the route is in it, `history.replaceState(history.state, '', U.hash(...))` and parse again. That
  fires no `hashchange` (tested in Chromium on a `file://` page, which is how the tests open the site), so nothing draws twice.
  Keep `history.state`: `app.js:165` numbers the entries.
- **Old routes are also saved on people's phones.** `DP.favs()` and `DP.tabRoutes()` drop what `pageInfo()` doesn't know, and
  `tabRoutes()` puts the *whole* phone bar back to its default when one of its four pages is gone. Map both through `DP.MOVED`
  when reading, and drop doubles.
- `DP.HUBS`, `PAGES`, `SHORT` (`app.js:99`), the texts and links in `pages-tour.js` (`STEPS`), the numbered notes in Rules & Methods
  (`pages-info.js:184-276`: 16, 17, 28, 34, 45, 47, 54-55, 57-58, 61, 63, 67-68, 71 name pages that move).
- `DP.NEWS` (`pages-info.js:423`) links old routes; the redirect covers it.
- Many page scripts call `DP.go('<own route>', ...)` from their own controls. After a move, change the route **and keep the host
  page's own query** (view, team), or a control on the moved card resets the page around it.
- Cheap pattern for a page that moves whole: the Offseason Planner already hosts one (`pages-planner.js:116-117`: render the other
  module into a box, then remove its `.page-head` and `.controls`).

Tests to change once, for every step:
- `tools/test/browser_check.js:7`, `interact_check.js:9`: route lists. `browser_check` also calls a link dead when
  `DP.pages[route]` is missing: leave that strict, so links inside the site get updated and not only redirected.
- `tools/test/flows_check.js:232-244`: hub and tab names, `#/values,#/movers,#/adp` and `#/season,#/scenarios,#/path` word for word.
- `tools/test/check_season.js:10-20`: a fixed list of script files; a deleted file has to leave it, and `index.html`.
- `tools/guide/shoot.js` and `guide.html`: pictures and pages of the PDF guide.
- New test worth adding: every key of `DP.MOVED` opens a page without the "no page called" note, with its query carried over.

## 1. Pages that go

| Route | Redirect | Delete | Keep, because it is used elsewhere | Links to change | Tests besides the lists |
|---|---|---|---|---|---|
| `stacks` | `schedule` | `pages-stacks.js` | nothing | none outside the tour | `flows_check:481-482`, `check_season:751-755`, `shoot:72` |
| `leaders` | `players` | `DP.pages.leaders` (`pages-players.js:182-228`) | nothing | `pages-overview.js:328` | none |
| `nhlteams` | `schedule?tab=` the Opponents tab | `DP.pages.nhlteams` | `DP.loadNhlTeams` (`player.js` shows his club's record) and the nightly `data/nhlteams.js` | `player.js:587` | `shoot:92`; `check_nhlteams.py` tests the data only and stays |
| `adp` | `values` | `DP.pages.adp` (`pages-market.js:43-83`) | `DP.marketData`, `DP.adpLine` (player page, My Page widget `market`) | `pages-market.js:87`, `pages-mywidgets2.js:26`, tour | `flows_check:242`, `430-431`, `shoot:82`; `check_season:1156-1181` stays |
| `punt` | `cats?view=mine` | `pages-punt.js` | nothing (`weekWin`, `puntValue`, `puntSwaps`, `puntWeek` are read by tests only) | `pages-overview.js:449` (guarded by `DP.pages.punt`), `pages-trade.js:455` | `flows_check:432-437`, `check_season:1109-1126` |

Before `leaders` goes, give the Players table ready-made sorts for contract surplus and dynasty value (both columns exist).
The Trade Finder's punt lens (`pages-trade.js`, `q.punt`) stands on its own and can stay.

Why `punt` can go: the Team Hub's punt check run for all 14 teams (one category's weight at 0, every week still to lock
re-optimized) gives a best gain of 0.00 to 0.12 category wins on season totals of 51 to 98.

## 2. Playoff odds

- **`season` → `playoffs`** (`pages-sims.js:119-205`). Move the controls (`s-n`, `s-po`, `s-noise`, `s-run`), the table `#s-table` and
  "Seed distribution" (`#s-seeds`) into one closed block at the bottom, "Run it again with other settings". The extra columns
  (1st place, last, expected pick) can go into "Odds by round" (`pages-season.js:418`). Keep the rule in `run()`: first view =
  `E.baseSim()`, a fresh draw stays in its block. Drop "week by week" (`#s-weeks`): the Season Grid row has it. Lost: skater
  games per week. Redirect `season?n&po&noise` → `playoffs` with the same keys, block open. Links: `pages-sims.js:83`, `199`;
  `fx-season.js:130` belongs to the hidden app: leave it to the redirect.
  Tests: `flows_check:605-607` compares rows on `standings`, `season`, `playoffs`; `check_app.js:1210`.
- **`scenarios` → `race`** (`pages-scenarios.js:41-76`) as the last card, "What if". `DP.scenarioWeeks`, `encodePicks`, `decodePicks`,
  `runScenario` stay as they are (`check_season:788-791`, `1331`). Redirect `scenarios?f=` → `race?f=`; `set()` at line 60 must
  keep `team`. `race` returns early once the regular season is over (`pages-race.js:137`), which suits this card too.
  Tests: `flows_check:459`, `shoot:66`.
- **`path` → `deadline`** (`pages-path.js:47-103`) as a card with its Run button; it must not start by itself (about 20 s here).
  Redirect `path?team&n` → `deadline?team&n`. `DP.pathCandidates`, `pathEval`, `pathBase` stay (`check_season:778-786`).
  Tests: `flows_check:243-244`, `340`, `483`, `shoot:67`.
- Dashboard: remove "Dynasty power & projected standings" (`pages-overview.js:324`).

## 3. `scout` → `matchup`

Host: `DP.pages.matchup` (`pages-sims.js:34-106`). From `DP.pages.scout` (`pages-scout.js:50-103`):
- Move: "Lineup to beat ..." (79-87, needs `DP.scoutData`), "Their season, category by category" (88-93), and from "Their lineup"
  only the lines "Injured but active in Fantrax" and the goalie-minimum risk (99-100).
- Drop: "Category battle" (74) and the rest of "Their lineup this week" (95): the Matchup page has both. Move the
  safe / lean / swing tag into its category table.
- Show the moved cards only when side A plays side B that week and the week isn't locked: `DP.scoutData(me, wi)` knows real opponents only.
- One headline chance: both best lineups (`DP.weekSim`). Under it, as smaller lines, "with your lineup tuned" and "against
  their lineup as set in Fantrax", using the words in `DP.bestOddsNote` (`pages-season.js:393`).
- Drop Matchup's "All Week N matchups" (`pages-sims.js:82`): the Season Grid and the preview have it.
- Redirect `scout?team=X&w=N` → `matchup?a=X&w=N`. Links: `pages-mypage.js:52`, `pages-overview.js:299`, `pages-pickup.js:64`, tour.
- Tests: `flows_check:263`, `check_season:175`, `1242` (`scoutData`, stays), `shoot:50`.

## 4. `rankings` + `elo` → `power`

- On top of `DP.pages.power` (`pages-power.js:64`): the Rankings Hub table (`pages-rankings.js:27-56`). It needs the sim, the values and
  the week files and fills in late: reserve its height, or the list below jumps.
- Below the list: "Schedule luck" (`pages-elo.js:51-53`).
- Drop the Elo ratings, the Elo chart and "Elo vs the model". `DP.eloData` stays: it holds the luck numbers and feeds the
  widget `elo`, `rankingsData` and `check_season:886`, `1175`. If the Elo column leaves the table, `DP.rankingsData`
  averages three ranks, not four: change its text and `check_season:917`.
- Redirect `rankings`, `elo` → `power`. Links: `pages-rankings.js:43-44`, `pages-mywidgets2.js:43`, `pages-warroom.js:201`, `fx-sched.js:241`
  (hidden app), tour. Tests: `flows_check:381`, `400`, `shoot:64-65`.

## 5. `outlook` → `cats`

- Fourth basis in `MODES` (`pages-cats.js:9`): "Next week". `E.catStrength(mode)` doesn't know it, so in that mode the League view
  draws the table from `DP.outlookData(wi)` (`pages-outlook.js:22-52`) with its week picker.
- `DP.outlookData` stays (`check_season:924`). Redirect `outlook?w=N` → `cats?v=next&w=N&view=league`. Link: the widget at `pages-mywidgets.js:34`.
- Tests: `flows_check:398`, `check_season:1112` (goes with `punt`), `shoot:68`.

## 6. `draftrace` → `picks`

- The slot-odds table (`pages-draftrace.js:81-88`) goes on top of `DP.pages.picks` (`pages-trade.js:675`) and fills in after `DP.getSim`.
- "Who holds the tickets" goes: "Pick inventory & value" lists the same picks by owner for all years.
- "What a win costs" goes, and with it `DP.winCost` (`check_season:1051`, `1073-1074`).
- `DP.draftRaceData` and `DP.slotPickValue` stay (My Page widget `draftrace`, `check_season:1045`); the widget's link becomes `#/picks`.
- Redirect `draftrace` → `picks`. Tests: `flows_check:440`, `shoot:79-81` (three pictures).

## 7. `tape` → `rivals`

- `DP.pages.tape`'s body (`pages-tape.js:74-136`) goes first on `rivals`, with `a` and `b`; then "Who has your number", "Whose number you
  have" and the all-play grid (`pages-rivals.js:73-90`).
- Drop "The standings race" (`DP.bumpChart` stays: Standings and My Page draw it) and "Your real meetings" (the Tape's "Head to head").
- Redirect `tape?a&b` → `rivals?a&b`. Links: `pages-tape.js:121`, `133` (share link), `pages-mypage.js:262`, `pages-extras.js:126`, tour.
- Tests: `flows_check:275`, `508`, `check_season:375` (`tapeData`, stays), `shoot:58`.

## 8. `trophies` + `awards` → `records`

- Two more views in `ui.views` (`pages-records.js:155`): "Badges" (`pages-trophies.js:83-103`) and "Season review" (`wrapped()` in
  `pages-warroom.js:209-232`, plus "Rookie of the year").
- Drop from Awards: MVP race (Record Book has one by results), Contract, Trade and Pickup of the year, Luck meter card.
- **`DP.tradeNets` and `DP.luckMeter` live in `pages-warroom.js` and GM Report Cards needs them.** Move them to
  `pages-grades.js` before that file is touched. The season review also waits for `DP.loadValues`.
- Redirect `trophies` → `records?view=badges`, `awards?team=X` → `records?view=review&team=X`.
- Links: `pages-overview.js:496`, `pages-mywidgets.js:60`, `pages-elo.js:51`, `pages-warroom.js:205`, `231`.
- Tests: `flows_check:373`, `check_season:715-716`, `1252`, `shoot:37`, `63`.

## 9. Players

- **`usage` → `lines`**: two views, "Moves" and "Ice time". Ice time keeps the table (`pages-usage.js:96-119`), "Rising in the last 14 days"
  and "Underused scorers". Drop "Free agents on the power play" (a table filter) and "Young players ..." (Breakout Watch uses it).
  All exports stay (`mmss`, `iceOf`, `per60`, `underused`, `iceLine`, `usageData`: seven other files read them).
  Redirect `usage?sort&owner` → `lines?view=ice&sort&owner`. Links: `pages-usage.js:65`, `123`, `pages-mywidgets2.js:20`.
  Tests: `flows_check:407`, `shoot:77`, `84`.
- **`shots` → `luck`**: from `DP.mpRows`, two columns in the skater table (expected goals from chances, and the difference) and
  one for goalies (goals saved above expected), filled after `DP.loadMP`, blank without it. Drop the cards and the "Speed &
  zone time" view (`renderEdge`, `pages-shots.js:174-232`): the backtest found those numbers add almost nothing.
  **"Data: MoneyPuck.com" (`DP.mpCredit`) must stand under any table that shows them.** `fillShots`, `fillEdge` and what they
  call stay (player page, hidden app). Redirect `shots` → `luck`, `shots?k=G` → `luck?k=G`. Links: `pages-shots.js:96`, `140`, `168`.
  Tests: only the route list.

## 10. News

- **`moves` → `feed`**: views "Everything" and "Moves". Move "Best pickups", "The ones that got away" and "Every move"
  (`pages-wire.js:83-110`); drop "GM activity". `DP.valueAt` (Trade Machine) and `DP.transactions` (GM Report Cards) stay. Redirect
  `moves?team=X` → `feed?view=moves&team=X`; `nav()` in `pages-feed.js` has to keep `view`.
  Links: `pages-me.js:68`, `pages-mypage.js:254`, `pages-overview.js:206`, `330`, `pages-trade.js:611`.
  Tests: `flows_check:487-488`, `shoot:57`, `check_season:472-480` (data only, stays).
- **`preview` → `weekly`**: both already take `w`. A finished week draws the recap (`pages-weekly.js:231`), any other the preview
  (`pages-extras.js:174-255`); one week picker, plus "Last week" and "Next week" buttons. Redirect `preview?w=N` → `weekly?w=N`, and
  `preview` → `weekly?w=` the next lock (`DP.lockWeekNo()`). Links: `pages-live.js:130`, `pages-weekly.js:241`, `273`, `pages-extras.js:181`, `240`.
  **Leave `tools/build_data.py:2947` alone**: that link is inside calendar files people have subscribed to, and it must work on the
  live site too. Tests: `flows_check:317`, `shoot:18` (picture `lineupwatch`).

## 11. Single cards

| Page | Card | Where |
|---|---|---|
| `home` | power table, top free agents, link list | `pages-overview.js:324`, `325`, `327` |
| `team` | punt check, luck check, cap by season | `pages-overview.js:457` and `594-608`, `456`, `452` |
| `team` | free-agent targets, complementary partners | `recs()`, `pages-overview.js:628`, `640` |
| `schedule` | "Best pickups by week", "Fantasy schedule strength" | tabs in `pages-info.js:13-95` (keep "Starter games by week", 47, on Season Grid) |
| `form` | hot free agents and four of the five streak cards | `pages-form.js:49-97`, `133` |
| `movers` | team value list | `pages-movers.js:196` |
| `history` | roster log, what the history says, network map | `pages-trade.js:611`, `607`, `pages-network.js` (My Page widget `network` uses it too) |
| `standings` | division tables, one "Division" column instead | `pages-extras.js:165` |
| `cats` | which categories come together | `DP.catCorrCard`, `pages-catmap.js` (`flows_check:411`) |
| `windows` | dynasty range | `pages-teamrange.js` (My Page widgets `ranges`, `range`) |
| `scorecard` | this week's and next week's calls | `pages-scorecard.js:64` on |
| `draft` | fallers with no rank now | `pages-draft.js:138` |
| `data` | four commissioner cards, to `commish` | `pages-info.js:592-597` and their handlers down to 672 |

The Team Hub gives each card a view by its heading (`VIEW_OF`, `BY_HEAD`, `pages-overview.js:464-465`). Rename a card and it lands in the wrong view.

## 12. Show only in season

One function, `DP.inSeason(route)`, read by the tabs, the menu and the tour. The route itself always works. Dates from the data, never typed:
- `deadline`: `DP.meta.rules.tradeDeadline`.
- `wjc`: `start` and `end` in `tools/research/wjc.json`; `DP.wjcTodo` (`pages-season.js:681`) already has the two-week window.
- `mock`, the auction view: after the last week in `DP.meta.weeks`. There is no league-draft or auction date in
  `config/league.json`, so an end date needs a new setting.
- Playoff-week cards: a number of weeks before `DP.meta.playoffs.weeks[0]`.

A favorite or phone-bar page that is out of season should stay: the person chose it.

## 13. The offseason

Do this last, and only when the auction helpers are done.
- `offseason` tabs become: Roster planner, Decisions, League, Auction plan (`auction`), Try a move (`signing`).
- From `cap` (view `summer`): the action list (`DP.actionTable`, `pages-cap.js:167`) replaces "Decisions for summer ..." or joins it. The
  first comes from the contract sheet, the second from the model: **compare them player by player before dropping either.** The
  bands table (`DP.bandsTable`) and the market text (`DP.marketHtml`) go to Auction plan. The timeline goes ("Every contract event" has it).
- `DP.offseasonTables`: drop the cap outlook and the UFA preview; keep decisions, and graduations and ELCs.
- War Room (`pages-warroom.js:34-139`): keep Budgets, Plan and Player pool. Drop the tracker (`data-sell`, `data-unsell`, `au-reset`,
  store key `auction27`) and the live price factor. Saved sales on somebody's device are then ignored.
- Signing Sim (`pages-sims.js:208-287`): move whole. Plans are saved under `sign_<team>`: keep the key.
- Redirect `auction?team` → `offseason?tab=auction&team`, `signing?team` → `offseason?tab=try&team`. `auction` must match the whole route, never `auction-room`.
- Links: `pages-market.js:47`, `pages-warroom.js:62`, `pages-sims.js:214`, `226`.
- Tests: `flows_check:136`, `534`, `545`, `check_app.js` and `check_trade.js` (cap), `check_fantrax.py`, `shoot:33`, `guide.html`.

## 14. Code nobody uses

Searched in `assets/js`, `index.html`, `sw.js`, `tools`, `.github`, `config` (comments left out).

- **Functions and exports with no reader at all:** `DP.simPreHit` (`app.js:478`), `DP.bootMs` (`app.js:556`), `E.oppK` (`engine.js:202`),
  `E.recomputeDynasty` (`engine.js:1457`), `E.puntAnalysis` (`engine.js:1804`), `DP.AGING_LAB` (`pages-aging.js:15`), `DP.ELO` (`pages-elo.js:12`), `DP.jumpNav`
  (`ui.js:277`), `U.debounce` (`util.js:44`). `DP.mpCredit` is only read inside its own file.
- **Local variables set and never read:** `RANK` (`pages-breakout.js`), `nextStatus` (`pages-cap.js:8`), `names` (`pages-dealkit.js`), `LBL`
  (`pages-form.js`), `assetName` (`pages-trade.js:150`).
- **Styles no page uses** (`assets/app.css`): `.ink2` (38), `.kpi-up`, `.kpi-down` (288), `.scroll-x` (291), `.teamtag .tdot` (433), `.rm-toc` (1708-1709), `.linklike` (1710).
  Classes put together in code (`gr-A`, `feed-trade`, `s-BN`, `n2`, `k-chat`) look unused in a search but are not.
- **Data sent to the browser that no script reads:** `DP.offseason.hist26` in `data/league.js` (11 KB), and the rule notes `irNote`, `deadCapNote`,
  `minorsNote`, `goalieMinCatsNote` (written at `build_data.py:3001-3005`). The notes in `config/league.json` explain settings to the
  commissioner: keep them there. Every file in `data/` has a reader.
- **Folders:** `legacy/` (3.6 MB, the old R apps) and `tools/legacy_scripts/` (2 files): nothing reads them, and neither is published
  (`tools/assemble_site.sh`). `fa/`, `prospects/` and `shinylive-sw.js` look old but must stay: they catch old links and clean up old browsers.
- **The hidden fantasy app (put away on purpose, don't touch):** 15 files `assets/js/fx-*.js`, 860 KB (largest: `fx-off` 153, `fx-net` 142,
  `fx-pages` 119, `fx-trade` 98, `fx-core` 77 KB); `tools/app-server` 226 KB; its own tests about 500 KB; `fxp` in `data/league.js` 29 KB, read by it alone.
  `index.html` doesn't load it.

## Wrong today, whatever happens to the pages

1. **Buy Low's "the projection assumes X% from here" is wrong** (`pages-luck.js:38-41`, shown by line 59; also in the Team Hub's luck check through
   `DP.luckWhy`). It takes `(p26 goals − goals so far) / (p26 shots − shots so far)`, but `p.p26` is a full season *at the rest-of-season
   rate*, not "so far + rest" (see `player.js:148`). Right: `p.r.G / p.r.SOG`. Luke Hughes: page 1.4%, really used 8.4%. Average of
   the 31 hottest shooters: page 8.4%, really 13.8%; of the 12 coldest: page 16.1%, really 10.8%.
2. **Players → "2026-27 projection" (and its CSV) and Leaderboards → Category leaders show the same raw `p26` totals**
   (`pages-players.js:32`, `215-216`) where the player page uses `DP.finProj`. Leon Draisaitl: 50 goals in the list, 58 on his page.
   68 of 832 skaters are 3 or more goals off, and 122 cells sit below what the player already has.
3. **Elo & Luck simulates week 14 a third time** (`pages-elo.js:58`, `E.simWeek` with its own draws), so it shows 74% where the Preview says
   77%. It should call `DP.bestOdds`. Goes away with step 4.
4. **Tied teams get two places.** The Dashboard and the Team Hub count teams strictly ahead (`pages-overview.js:253`, `421`: 7th); the
   Standings, Rankings Hub, My Page and Tale of the Tape use the row number (`pages-tape.js:19`: 8th).
5. **The same loss costs two amounts:** week 14, lose → 67% on the Preview (the sim's own losing runs, a few hundred) and 72% on Draft
   Race (`DP.winCost`, 1,500 forced runs). Goes away with step 6.
6. A typed season in `pages-players.js:189-210` ("2026-27" on Leaderboards). Goes away with step 1.
