# Dynasty Puck HQ: feature checklist

Everything the league owner has asked for across sessions, plus extras. Check items off in this file
as you ship them, and add any new ideas you come up with.

The list keeps the names pages had when they were built. On staging since 2026-12-24 the menu has about 30 pages instead of 69: many of the
features below are now part of another page, and a few are put away. `docs/wip/staging-pages.md` says where each one went.

## A. Must-haves (explicitly requested)
- [x] ONE merged app replacing the FA app and Prospect app. Static HTML/JS that loads in about a second,
      works on phones, and needs no R.
- [x] Old links still work: `/fa/` and `/prospects/` redirect into the matching section of the new app.
- [x] No default team. Visitors pick their team (remember it in localStorage).
- [x] Data from `raw/2026-27/`: official 2025-26 stats, projected 2026-27 stats, and the contract sheet
      (all years through 2032-33, the 2027 offseason actions, the extension price scale).
- [x] Project **Tk and Cor** for 2026-27 (0 in the Fantrax projections) from past seasons (see the plan).
- [x] Values and projections built on **our 15 categories and weekly H2H format**, not generic points.
- [x] **Trade simulator**: any two (ideally 3+) teams, multi-year cap impact, category impact,
      projected standings change, dynasty value balance, fairness meter, shareable trade link.
- [x] **Weekly matchup simulator** with the real 2026-27 NHL schedule (games per team per week),
      weekly-lock lineup optimization, and per-category win/tie/loss probabilities.
- [x] **Season simulator**: projected category W-L-T for every team, Monte Carlo playoff odds.
- [x] **Offseason signing simulator** (from the old FA app): one dropdown for all free agents, a
      separate dropdown for the selected team's own MNR/ELC players, a custom salary for each add
      (e.g. $1.5M for a graduated player, $0 for a non-graduated one), and before/after cap, roster, and
      category ranks.
- [x] **Graduation logic uses CAREER NHL GP** (84 skaters / 42 goalies; was 82 / 41 until 2026-09-26) from the NHL API, covering
      skaters AND goalies (goalies are in a separate file; that bug once hid Yaroslav Askarov).
      Explain the thresholds clearly in the UI.
- [x] **Every rostered MNR prospect**: career GP vs threshold, projected graduation week this season,
      full league-by-league history (NHL API landing `seasonTotals`), NHLe, draft info, ETA,
      prospect value, and what they'll bring in our categories.
- [x] **2026 NHL Draft results** (NHL API), merged with the pre-draft scouting notes, styles,
      category profiles, and risers/fallers in `prospect-app/draft_2026.csv`. Show which draftees are
      on league rosters.
- [x] **Draft boards for 2027 (~64), 2028 (~32), and 2029 (~20)**, researched from EliteProspects,
      McKeen's, Smaht Scouting, FCHockey, Recrutes, Daily Faceoff, The Hockey Writers,
      TSN/McKenzie, and Dobber. Each prospect gets a style, the categories they'll help, a ceiling,
      an NHL comparison, a fantasy-focused note, and their sources. No invented stats.
      *Done 2026-09-26:* 2027 = consensus of Tankathon (stats), Daily Faceoff, The Hockey Writers, The Hockey News
      (72 players). 2028 (32) and 2029 (20) from DFO/NHL.com/THW/THN and the WHL/OHL/QMJHL drafts. EliteProspects,
      McKeen's, Smaht, FCHockey, Recrutes, TSN and Dobber lists were blocked or not published yet.
- [x] Multi-year contracts and cap tools: a team cap chart by year, league cap table, expiring and
      RFA/UFA timelines, the 2027 offseason action list, and an extension price calculator.
- [x] Commit and push to `main` when work is verified. Live at https://gavinpastreich.github.io/dynasty-puck/

## B. Extra mile (do these without being asked)
- [x] **Dashboard**: power rankings, projected standings and playoff odds, best bargains, worst
      contracts, prospects about to graduate, top free agents, league leaders by category.
- [x] **Team Hub** for each GM: roster by slot with contracts and values, 15-category rank chart vs
      league, strengths/weaknesses, "what this team should do" recommendations (FA targets that fix
      weak categories, trade partners with complementary needs), age profile, prospect pipeline grade.
- [x] **Player pages/modals**: headshot (NHL API), bio, 2025-26 actual vs 2026-27 projection per
      category, percentile bars, multi-season NHL history chart, contract timeline, dynasty value curve,
      links (NHL.com, EliteProspects, Hockey-Reference, news).
- [x] **Player compare** (2-4 players side by side) and a **trade finder** ("who could I get for X?").
- [x] **Free agent finder** ranked by fit for the selected team's weak categories.
- [x] **Schedule tools**: games-per-week heat map for all 32 NHL teams, strength-of-schedule for each
      fantasy team, goalie start planner, best streaming weeks.
- [x] **Preseason injury report and depth notes** from public sources (sourced and dated).
- [x] **2027 offseason planner**: re-sign/drop helper using the extension formulas and projected value.
- [x] **Leaderboards**: contract value, dynasty value, prospect pools, youngest/oldest rosters,
      cap efficiency (value per $).
- [x] **Rules & Methods page**: league rules as understood, how every model number is calculated,
      data sources and dates, and assumptions (e.g. round-robin schedule if the real one is unknown).
- [x] **Data page**: drag-and-drop new Fantrax CSV exports to refresh the app in the browser during
      the season, plus a `tools/build_data.py` / `UPDATE_DATA.bat` pipeline with cached API calls.
- [x] **Quality**: fast (small data files, only relevant players), responsive, dark theme, readable
      tables with sort/search/filter and CSV export, no console errors, accessible labels.
- [x] **Sanity checks** in the build: team payrolls match the contract sheet, rosters match Fantrax,
      every category total reconciles, and a report prints on mismatches.

## C. Later / ask first
- [x] League **trade history** valuations: 17 trades loaded (Trade History page, league-implied valuation lens fitted to them, pick ownership replayed).
- [x] Asked and answered (2026-09-25): 8-team playoffs, no byes (weeks 25-27); real Fantrax H2H schedule pasted;
      goalie minimum 2 GP/week (miss = lose GAA and SV%, as Fantrax scores it; the posted rule says all 4 goalie cats); dropped contracts keep 50% dead cap.

## D. Built beyond the checklist (2026-09-26)
- [x] League-implied valuation lens fitted to the league's 17 real trades; Trade History page scoring every deal.
- [x] Draft-pick ownership replayed from the trade log (checked by hand for one team); pick values from the real
      2026 rookie draft; 2027 draft slots simulated with the league's draft-order rule.
- [x] League drafts (2025 initial minors, 2026 rookie) with draft grades and steals/reaches.
- [x] Dynasty Trade Value Chart (players + picks, tiers), Contention Windows, Weekly Preview generator (copy for chat).
- [x] Team Hub punt check and lineup-usage table; Trade Machine "balance it" suggestions; salary-vs-WAR bargain chart.
- [x] Daily Faceoff lines / PP units / goalie tandems / injuries on every player; injured and holdout players delay
      MNR graduation projections; matchup sim can auto-bench injured players.
- [x] Nightly GitHub Action to refresh NHL data + injuries/depth and redeploy.
- [x] Fantrax auto-sync (nightly + on game days through the live job's fx.json): rosters, contracts, salaries, lineup slots, standings,
      divisions, lock times, future picks; roster-move log; Standings page; season sim starts from real standings.
- [x] Fantrax lineup check (Team Hub, dashboard, lineup watch on the preview) and "lineups as set" in the matchup sim.
- [x] Contract rules v2: cap by season, auction bands, ELC menu, RFA premiums, 27+ UFA cutoff, graduation timing,
      model decisions at every expiry, 2027 auction price model, rewritten 2027 Offseason planner.
- [x] Commissioner settings file (config/league.json) + rebuild on edit; cap hit penalties; division seeding.
- [x] Opt-in alerts run by GitHub Actions: ntfy phone push, per-team calendar feeds, weekly email digest (Alerts page).
- [x] Live Scoreboard (week-to-date totals + simulated rest of week) and rest-of-season projections.
- [x] 2027 Auction War Room, league Mock Draft, Awards race & Team Wrapped. (GM trade personas: the card on Trade History had stood empty since November 14 and is gone.)
- [x] Team-context trade model (2026-09-26): win-now weight per team from the title odds (steep for the few real
      contenders), roster fit via re-optimized lineups, "use value" per team in the Trade Machine and Trade Finder
      (player and pick returns ranked by mutual fit), contender / bubble / not-contending status on Windows, the
      dashboard and every trade tool, Team Hub buy targets / sell candidates, FA page status note.
- [x] Lineup check + lock alerts: IR cap warning, MNR graduation watch when promoting from the minors.
- [x] Live Scoreboard that follows games (2026-11-10): locked lineups x NHL live feeds, re-scored every 3 minutes by
      a GitHub job, week picker with every finished week, player lines, NHL game ticker.
- [x] Category Insights (2026-11-10): team x category heat map (actual / projected / blend), category records,
      all 13 trade partners with a two-way fit, per-category drill-down with the players who move it.
- [x] Prospect Radar (2026-11-10): every prospect on one scale (rostered, unowned, 2026 picks not in Fantrax yet),
      re-scored nightly; risers and fallers over 7 / 14 / 30 days and the season with the reason; hot hands; this
      season's lines in every league; headlines from NHL.com and ~47 public feeds; a report per prospect.
- [x] Traded cap space (2026-11-13): each team's own cap read from Fantrax and used for every cap-space number;
      cap listed in the trade it was part of; cap space as an asset in the Trade Machine (with 3- and 4-team
      deals), over-cap flags in the Trade Finder.
- [x] Quality-of-life pass (2026-11-13): Back closes a player card and returns to the same spot; search finds
      pages and teams; phone bottom bar and pinned name column; "Show all"; "New on the site" card.
- [x] Offseason Planner (2026-11-13): roster by season with every contract decision as a what-if (ELC 1 or 2 years
      or release, re-sign terms, let go, win back at auction), cap space and roster spots it leaves; league cap
      outlook by season; what comes off the books each summer. Minors-slot salaries off this season's cap.
- [x] Draft Center and Mock Draft, live (2026-11-14): the 2027 class tracked nightly on Tankathon's board (Central
      Scouting when it publishes), risers and fallers, this season's stats, headlines, a report per player, a draft
      news wire; mock draft with a personal queue, odds of a player lasting to your next pick, grades, copy results.
- [x] Draft day (2026-12-23, staging): the Draft Center's tab for the league's own draft: picks entered by hand, best available with
      queue, tags and odds, skipped, forfeited and traded picks, undo, results for the group chat, a board for a TV.
- [x] Buy Low / Sell High (2026-11-14): shooting % and save % regression watch with sell-high candidates on your
      roster, buy-low targets elsewhere, cold free agents, and whether the projection already expects regression.
- [x] The Weekly (2026-11-14): auto-written recap of every finished week (results, luck, standings movers, players of
      the week, moves, what to watch) with a copy-for-the-chat button.
- [x] Design pass (2026-11-19): team colors and badges, headshots in lists, dashboard "your week" panel and every
      matchup at a glance, Team Hub header with the season week by week and section buttons, regrouped menu with folding
      groups and tab rows between related pages, offline copy, share-as-image cards.
- [x] In-season tools (2026-11-19): IR-slot cap check, Trade Deadline hub with hometown-discount value, Playoff Picture,
      Opponent Scouting with a tuned lineup, Trade Machine counteroffers, World Juniors watch list, Commissioner Checks.
- [x] Batch 3 (2026-11-20): Pickup Planner, Hot & Cold (last 14 days, real NHL stats), Rivalries (standings race,
      all-play head-to-head), Record Book, prospect watchlist, "since your last visit".
- [x] Batch 4 (2026-11-20): Market Movers (nightly dynasty value history, risers/fallers with the reason, team value
      change), Line & PP Changes (Daily Faceoff depth charts night to night), Tale of the Tape (any two teams), Start Here.
- [x] Batch 5 (2026-11-20): day-by-day win odds for every matchup (Live Scoreboard, The Weekly's comeback of the week),
      team value through the season, value trend and line moves on every player card.
- [x] Batch 6 (2026-11-20): Transactions page (best pickups with production since, drops that got away, GM activity),
      value since each trade, best single days, value trends on Compare.
- [x] Batch 7 (2026-11-20): weekly Power Rankings with movement and written lines; Dashboard day-by-day sparkline.
- [x] Batch 8 (2026-11-20): this week's and next week's stakes, playoff odds through the season, odds movers, line
      moves since your last visit, lineup regrets (the bench swap that would have changed each matchup).
- [x] Batch 9 (2026-11-20): GM Report Cards, a player's moves in the league, category streaks, MNR players in the NHL now.
- [x] Batch 10 (2026-11-20/21): Model Scorecard (pre-lock odds logged nightly), trade network, live swing categories,
      My Page (build-your-own, 40 widgets, share links), Title Path, NHL Team Stacks.
- [x] Batch 11-13 (2026-11-21): Trophy Case, trade grades, category carriers, precomputed season sim, menu favorites
      and a custom phone tab bar, Season Grid, Player Rater, Weekly Calendar, goalie-minimum watch, Scenario Builder,
      more My Page widgets (clinch numbers, odds by round, did you know?).
- [x] Batch 14 (2026-11-21): dynasty floor/ceiling, development curves, Breakout Watch "ahead of the curve" table,
      Ice Time (TOI and PP time per game: season, last season, last 14 days; in the Breakout signal), Aging Curves for
      every category (four NHL seasons, delta method), Draft Race (slot odds, pick holders, what a win costs), Elo &
      Luck, Rankings Hub, Category Outlook, guide PDF refresh.
- [x] Batch 15 (2026-11-21): Punt Planner, accessibility pass (contrast in both themes, underlined text links,
      ARIA roles and labels), Draft Race, team dynasty range, category thresholds and correlations, age drift.
- [x] Batch 16 (2026-11-21): Market Check (Fantrax ADP vs our categories, nightly getAdp), historical comps on player
      pages (ten NHL seasons: similar seasons at the same age and what happened next), Aging Curves on ten seasons with
      goalie curves (save %, wins; regression-adjusted), Punt Planner swap ideas, points per 60 and underused scorers,
      linemates and PP unit on player pages, Weekly Preview waiver watch, free agents on the rise, Season Simulator opens
      on tonight's run, My Page widgets (underused scorers, market check, history says), contrast fixes, guide pages
      17-18. Later the same day: goalie comps (save % against the league), Breakout Watch History column, "Comps fell"
      for your veterans, Aging Curves option to count players who leave the NHL (survivor bias), jump buttons on
      player pages, the build fills a missing history season at the rollover.
- [x] From the commissioner to everybody (2026-12-24, staging): a notice above the Dashboard and the Team Hub until its last day; what changed in the rules, and when; the league's
      own dates in every calendar feed and on the Weekly Calendar. All three are written in config/league.json (docs/COMMISSIONER.md).
- [x] "New to this team?" on the Team Hub (2026-12-24, staging): for whoever takes a team over, its roster, cap, summer, prospects and picks, and three things to do first.
- [x] Easier to find (2026-12-24, staging): the Google Sheet formulas from Contracts & Cap and Standings, "What became of it" from your saved deals and the League Feed, both by more words
      in the search box.
- [ ] Next ideas: see docs/IDEAS.md (trade block when a storage option is chosen).
