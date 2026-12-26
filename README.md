# Dynasty Puck HQ

The website for **Dynasty Puck**, a 14-team Fantrax dynasty hockey league:
**https://gavinpastreich.github.io/dynasty-puck/**

One fast static app (plain HTML/JS, no server, no R). Rosters, contracts, lineups and standings come live from our
Fantrax league; NHL stats, schedules, lines, injuries, prospects and values refresh nightly. Every model number is
explained under **Rules & Methods** in the app, and the **league guide PDF** (`assets/Dynasty-Puck-HQ-Guide.pdf`)
walks through the main pages with screenshots. Main areas:

- **Your team**: Dashboard, My Page (build your own from more than 60 boxes), Team Hub (lineup check against Fantrax, needs,
  prospects, trade strategy), alerts (phone, calendar, email; opt-in).
- **This week**: Live Scoreboard (category score during games, projected finals, win odds by day), Weekly Matchup (your
  chances in every category, the lineup that beats this opponent), Free Agents (for next week, for good), Schedule (your players night by
  night, games per week, goalies, opponents, the league's season), The Weekly (a preview before the week, a recap after it; copy for the chat).
- **Players**: Players (all of them, the best so far, side by side), Buy or Sell (hot and cold, buy low and sell high with
  shot quality, breakouts), Injuries & Lines (injuries, line changes, ice time).
  Every player page: projections, this season, dynasty value with a floor and ceiling, contract path, NHL history,
  development curve, linemates, Fantrax ADP, historical comps (similar seasons at his age and what
  happened next), season log in our league, moves.
- **Trades**: Trade Machine (2-4 teams, picks, cap space), Trade Finder, Trade Values (values, what moved and why, past
  trades with grades), Draft Picks (who gets the top picks, who owns what), Trade Deadline (in season).
- **League**: Standings (the table, this week's race with who to cheer for and what-ifs, playoff odds), Power Rankings (and
  who is built for this year or later), Category Insights, League History (this season with badges, records, rivalries, report
  cards), League Feed (with every pickup and drop).
- **Contracts & Cap**: Contracts & Cap (dead cap, IR and minors relief, the cheapest way to make room, option calculator), Offseason Planner (your
  contract calls and the space each leaves, auction targets, decisions, Signing Sim).
- **Prospects**: Prospects (who is rising and falling, rankings remade nightly, who is about to graduate at 84 / 42 career NHL GP
  and whom to call up, every team's group, headlines, your watchlist), Draft Center (your picks, the live board of the coming
  class, draft day), World Juniors and Mock Draft (each at its time of the year).
- **Rules & Methods**: the league's rules, how the numbers are made, data and updates, how good the odds have been, aging
  curves (ten NHL seasons, goalies included).
- **Start Here**: the league's year (what is due, when, and the page for it), and what each page is for.
- **Make it yours**: 90 color schemes (four easier to tell apart for color-blind eyes) or your own colors, the player card's look, your own menu,
  Dashboard and columns. Tap any player's name for his card.
- **Auction room**: the league's own live auction, for the summer (docs/AUCTION_ROOM.md; to review it: docs/AUCTION_REVIEW_BRIEF.md).

What changed and when is listed under **What's new** under Rules & Methods, Data & updates; how it is built is in
`docs/BUILD_NOTES.md`, and upkeep for the commissioner in `docs/COMMISSIONER.md`.

## Updating the data

1. Drop new Fantrax exports / the contract sheet into `raw/2026-27/` (trades and league drafts in `raw/2026-27/league/`).
2. Run `UPDATE_DATA.bat` (or `python tools/build_data.py`). NHL API responses are cached in `tools/cache/`.
   The run writes `data/*.js` and a sanity report in `tools/build_report.txt`.
3. Commit and push to `main`. GitHub Pages redeploys automatically.

During the season anyone can also drop Fantrax CSVs on the app's **Commissioner Checks** page (Files, export and rebuild) to refresh their own view.

## Layout

```
index.html, manifest.json      the app (hash router, works from file:// too)
assets/app.css, assets/js/*    UI, model engine (engine.js), charts, pages
data/*.js                      generated data (window.DP = {...})
raw/2026-27/                   Fantrax exports, contract sheet, H2H schedule, league trades & drafts
tools/build_data.py            data pipeline (+ nhl_api.py cached client, research/*.json)
tools/auction-server/          the auction room's server (Node, no packages)
tools/test/                    the checks (node tools/test/all.js runs them all)
docs/                          the documents: docs/README.md says which is for whom
legacy/                        the retired R/shinylive apps
```
