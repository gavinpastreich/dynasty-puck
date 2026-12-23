# Where to pick up next time

Last brought up to date on December 23, 2026. The nightly refresh, the live scoreboard and the alerts run on GitHub and don't
need Claude.

**The overnight run is in progress.** What's done, what's in progress and what comes next is in the progress log at the end of
[`OVERNIGHT_PLAN.md`](OVERNIGHT_PLAN.md). What needs the owner is at the top of [`WORK_SUMMARY.md`](WORK_SUMMARY.md).

Everything left over from the December 22 pause is finished: the live scoreboard reads Fantrax with the key, the nightly runs
with the season from the settings file, and the three half-done auction pieces are merged into staging with tests.

## Dates that matter

- **December 23-26:** the last World Juniors rosters (Germany, Switzerland, the United States, Finland, Latvia) go into
  `tools/research/wjc.json` as each country names its team.
- **December 27, 05:17 UTC:** the first nightly with World Juniors games to log (`data/wjclog.js`). Check that it worked.
- **When the World Juniors playoff pairings are set:** the two teams of each playoff game (`"a"` and `"b"`) in `wjc.json`.
- **January 29:** the trade deadline.
