# Where to pick up next time

Paused on December 22, 2026 (about 23:35 UTC) at the owner's request. Everything finished is pushed. The nightly refresh,
the live scoreboard and the alerts run on GitHub and don't need Claude.

## Check first

1. **Live scoreboard with the Fantrax key.** The first run that can use the key and tonight's fixes starts at about 00:35 UTC
   on Dec 23. Look for a recent `fx.json` on the `live-data` branch and for no "estimated lineups" label on the Live
   Scoreboard. Until `fx.json` exists, the browser console shows one harmless 404 for it.
2. **"Auction room checks" on GitHub** for the newest commit of the staging branch. The run on `43f5da6` failed only in the
   mock auction over HTTPS: Docker changed the network while a page loaded (`ERR_NETWORK_CHANGED`). The script loads such a
   page again now; that fix can only be confirmed there.
3. **Nightly refresh:** the first one with the season read from `config/league.json` (the engine changed, so it also re-scores
   the Market Movers history).
4. **The hidden fantasy app's own check** (`node tools/test/check_app.js`, several minutes) wasn't finished after the last
   merge of `main` into staging.

## Half-done auction work (on the staging branch, `docs/wip/next/`, not on any site)

Three helpers were stopped partway. Each patch applies on its own to commit `83c14f6` with `git apply`; none was reviewed.
1. `1-nomination-order.patch`: move a team straight to a place in the nomination order, reverse or shuffle it, 0 nominations
   shown for a full team, a link from Bid history to the commissioner's changes. Its author had committed it.
2. `2-budgets-and-tick-boxes.patch`: read a sheet with separate Resign and Drop tick boxes (committed), and show in "Bring in
   HQ's changes" which budgets change, with a hand-typed budget kept (unfinished).
3. `3-engine-follow-ups.patch`: a turn moved during a pause gets its full clock back (committed), and more turn fixes from
   random auctions (unfinished).

## Known and not fixed

- **Auction:** contract calls made before the start aren't checked against direct sales made before the start, so a full team
  can end up over its spots. A "late" nomination queue does nothing in tokens mode. A private max bid still makes every open
  room refresh, so rivals can tell that somebody acted (not who, or how much).
- **Fantrax snapshot:** `fetch_snapshot()` in `tools/fantrax_api.py` doesn't check that the answer is for the week it asked
  for (the live job does since tonight).
- **World Juniors:** Germany, Switzerland, the United States, Finland and Latvia had no final roster on Dec 22. They name
  theirs on Dec 23-25 and the tournament starts Dec 26 (`tools/research/wjc.json`). The reminders for this and for the
  live scoreboard are switched off.

## Waiting on the owner

The list is in `docs/WORK_SUMMARY.md`, "What needs you": when staging goes live, a host for the auction room, the auction's
rule settings, contract calls in the room or in a sheet, and a try-out by the managers.
