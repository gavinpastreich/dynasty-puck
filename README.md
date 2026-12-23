# Dynasty Puck HQ

The website for **Dynasty Puck**, a 14-team Fantrax dynasty hockey league:
**https://gavinpastreich.github.io/dynasty-puck/**

One fast static app (plain HTML/JS, no server, no R). Rosters, contracts, lineups and standings come live from our
Fantrax league; NHL stats, schedules, lines, injuries, prospects and values refresh nightly. Every model number is
explained under **Rules & Methods** in the app, and the **league guide PDF** (`assets/Dynasty-Puck-HQ-Guide.pdf`)
walks through the main pages with screenshots. Main areas:

- **Your team**: Dashboard, My Page (build your own from more than 60 boxes), Team Hub (lineup check against Fantrax, needs,
  prospects, trade strategy), Weekly Calendar, alerts (phone, calendar, email; opt-in).
- **This week**: Live Scoreboard (category score during games, projected finals, win odds by day), Weekly Matchup (your
  chances in every category, the lineup that beats this opponent), Pickup Planner, Season Grid and Schedule Tools (games per
  week, opponents, goalies), The Weekly (a preview before the week, a recap after it; copy for the chat).
- **Players**: Players, Compare, Free Agents (and who is on the rise), Player Rater, Hot & Cold, Breakout Watch, Buy Low /
  Sell High (with shot quality), Injuries & Depth, Lines & Ice Time (line changes, points per 60, underused scorers).
  Every player page: projections, this season, dynasty value with a floor and ceiling, contract path, NHL history,
  development curve, linemates, Fantrax ADP, "plays like", historical comps (similar seasons at his age and what
  happened next), season log in our league, moves.
- **Trades**: Trade Machine (2-4 teams, picks, cap space), Trade Finder, Trade Value Chart, Market Movers, Trade History
  with grades, Draft Picks (who gets the top picks, who owns what), Trade Deadline (in season).
- **League**: Standings, Playoff Race (who to cheer for, what a win is worth, what-ifs), Playoff Picture, Power Rankings,
  Rivalries, Record Book (with badges and the season review), GM Report Cards, Category Insights, Contention Windows, League
  Feed (with every pickup and drop).
- **Cap & contracts**: Contracts & Cap (dead cap, IR and minors relief, option calculator), Offseason Planner (your
  contract calls and the space each leaves, auction targets, decisions, Signing Sim).
- **Prospects**: Prospect Radar (re-ranked nightly with headlines), Prospects & MNR graduation tracker (84 / 42 career
  NHL GP), Draft Center (the live board of the coming class), World Juniors and Mock Draft (each at its time of the year).
- **How good are the models**: Model Scorecard, Aging Curves (ten NHL seasons, goalies included), Rules & Methods.
- **Auction room**: the league's own live auction (docs/AUCTION_ROOM.md).

What changed and when is listed under **What's new** on the Data & Updates page; how it is built is in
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
tools/test/                    node engine checks + headless-browser smoke test
docs/                          rebuild plan, feature checklist, build notes
legacy/                        the retired R/shinylive apps
```
