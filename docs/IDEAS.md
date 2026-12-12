# Dynasty Puck HQ: ideas for what's next

Built so far (beyond the checklist): Trade Value Chart, Contention Windows, Weekly Preview generator, punt check,
lineup-usage table, trade balancer, salary-vs-WAR bargain chart, league-implied valuation lens fitted to real trades,
draft grades, graduation delay from injuries/holdouts, nightly auto-refresh workflow.

## Next up (high value, feasible)
1. ~~Fantrax auto-sync~~ **done 2026-09-26** (nightly + live). ~~Fantrax ADP as a market signal~~ **Market Check done
   2026-11-21.** ~~Transactions timeline with dead-cap bookkeeping~~ **done** (Transactions page; dead cap from the
   moves log, the contract sheet and the commissioner's cap_penalties.csv on Contracts & Cap: "Cap hit penalties").
2. ~~Live weekly scoreboard~~ **done 2026-09-26.** During the season, pull NHL game logs for every starter each night and show the
   current category score of every matchup plus the projected final (the rest of the week simulated).
3. ~~Rest-of-season projections~~ **done 2026-09-26.** Blend each player's 2026-27 stats-to-date with the preseason projection
   (Marcel-style), so values react to breakouts and slumps.
4. **Prospect stock watch.** BUILT 2026-11-10 as the Prospect Radar (see docs/BUILD_NOTES.md). Original note:  Nightly AHL/CHL/NCAA/Europe lines for every MNR prospect (NHL landing + CHL HockeyTech
   feeds) with "heating up / cooling off" flags and NHLe trend.
5. ~~2027 league-draft war room~~ **mock draft done 2026-09-26** (live draft-day board still open). Live board with the real pick order, best available by model and by consensus,
   a mock-draft simulator (AI teams pick by need + value), and pick-trade calculator during the draft.
6. ~~Discord/GroupMe bot~~ **opt-in alerts done 2026-09-26** (ntfy push, calendar, email digest; no group chat). Post the weekly preview, graduation alerts ("X just hit 84 GP: sign or drop"),
   and a Monday recap automatically (GitHub Action + webhook secret).
7. ~~Auction planner~~ **Auction War Room done 2026-09-26.** Expected price for every UFA given league-wide cap space
   (supply vs demand inflation), max-bid calculator per team, and "nominate to drain rivals' cap" hints.
8. ~~Luck and awards~~ **Awards race & Team Wrapped done 2026-09-26.** Actual vs expected category wins each week, "unluckiest team", best trade of the year,
   best waiver pickup, most valuable MNR, season-end Wrapped page.
9. **Trade block & wish lists** (skipped for now by the commissioner; needs a shared-storage choice). Each GM marks players available or wanted (stored in a small shared DB), and
   the trade finder matches them automatically.
10. **Keeper-league history.** Once several seasons exist: franchise history, champions, all-time trade ledger,
    draft hit rates by GM.

## Wild ones
- ~~**"GM brain" personas.**~~ **GM trade personas done** (Trade History: picks, age, cap and win-now value in and out
  per GM; 20 trades so far, too few to fit a separate lens per GM). Was: fit each GM's own valuation lens from their trades (who overpays for picks, who chases
  vets) and show "how X values your offer" before you send it.
- ~~Rival scouting report~~ **done 2026-11-19** (Opponent Scouting). Before each week: your opponent's weakest categories, which of their players are
  on back-to-backs, and the lineup tweak that maximizes your win probability against *that* opponent.
- ~~**Monte Carlo "what would it take to win the title?"**~~ **done** (Title Path, `#/path`: the 12 best free agents and
  24 best players elsewhere, each added to the roster with every remaining week re-optimized and the season
  re-simulated on common random numbers; title and playoff odds change, his old team's change, dynasty value). Was:
  search trades and FA adds that raise title odds the most per unit of dynasty value spent.
- ~~**Tank math.**~~ **Draft Race done 2026-11-21** (slot odds, pick holders, what a win costs). Extra wins cost a bad team draft position; the win-now weight ignores that today. The sim already
  gives each team's draft-slot distribution, so the value of losing could be priced for non-contenders.
- ~~**Injury-adjusted everything.**~~ **done 2026-12-12**: return curves by listing in the season projection and the
  weekly model, corrected for what managers know (docs/BUILD_NOTES.md "Injuries week by week"); badges and player pages
  show the week's expected games. Line and power-play changes have their own page (Line & PP Changes).
- ~~Voice-of-the-league newsletter~~ **The Weekly done 2026-11-14** (a recap page with copy-for-the-chat; not yet emailed). A weekly auto-written column (power-ranking movers, trade grades, prospect
  of the week) published as a page on the site.

## From the 2026-11-19 list, still open
- Record book / franchise history (needs past seasons' results), email The Weekly on Mondays (needs who gets it),
  post to the league chat (needs the chat app and a webhook), live World Juniors stats (needs a public stats feed that
  allows automated reads; EliteProspects refused, and iihf.com answered 2026-12-12 with a bot checkpoint and 429), multi-year cap retention. Done since: guided tour (Start Here),
  prospect watchlist (star on the Prospect Radar), call-up tracker (NHL roster moves on Line & PP Changes), dead-cap
  ledger (Contracts & Cap), live auction-day mode (the auction room in the staging app prototype).

## Built 2026-11-21 (batch 14)
Ice Time (TOI/PP per game, last 14 days, vs last season; in the Breakout signal), Aging Curves (four NHL seasons,
league-relative, per category) with age drift and a player-page age outlook, development curves and an
"ahead of the curve" list, Draft Race (slot odds, pick holders, what a win costs), team dynasty range, what wins
each category, category correlation map.

## Built 2026-11-21 (batch 16)
Market Check (Fantrax ADP), historical comps for skaters and goalies (ten seasons in raw/nhl-history), goalie aging
curves, punt swaps, points per 60, linemates, waiver watch in the Weekly Preview.

## Possible next
- Comps for prospects (would need junior / AHL seasons for past players: not in the NHL bulk reports).
- ~~Use the empirical aging curves in the dynasty values~~ **checked 2026-11-21, not adopted.** A side-by-side (each
  owned player's next-five-season outlook, discounted 0.85, under E.AGE vs the delta-method curves weighted by his
  WAR category mix) moves 33+ players up ~22% and teenagers down ~30%. Both are known biases of the delta method on
  NHL-only data, not real mispricing: teens already in the NHL are elite and grow less than prospects in general, and
  players who decline leave the league and drop out of the sample (survivor bias). A sound version would need a
  survival adjustment (count leaving the NHL as a fall to replacement) before it could touch the values.
  **2026-12-12:** a survival-adjusted backtest (`tools/research/age_war.py`: players who leave the NHL count as 0)
  tested the form rather than the curve: aging part of the production (theta 0.3 of a replacement season) beat aging
  the WAR alone by 2-9% and is in the model; a steeper or flatter curve did not help. The same rows calibrated the
  dynasty floor/ceiling (it held 47% of outcomes, now 79%).
- Injury return tracker: thin today (Daily Faceoff rarely gives a return date); revisit if a feed with dates appears.
- ~~Aging curves for goalies~~ **done 2026-11-21** with ten seasons (raw/nhl-history): save % and wins, regression-adjusted. Was: four seasons gave only 70 goalies / 173 season pairs (3-19 per age),
  too noisy to show. Needs more seasons in the bulk history (HIST_SEASONS) first.
- ~~A "punt planner"~~ **built 2026-11-21** (Punt Planner), with swap ideas (punted-category producers for kept-category
  ones at the same market value). ~~A full punt lens inside the Trade Finder's roster-fit math~~ **built 2026-12-12**
  (Trade Finder 🎯 Punt lens, `E.useValue(..., punt)`).
