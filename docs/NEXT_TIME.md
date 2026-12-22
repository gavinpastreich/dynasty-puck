# Where to pick up next time

Paused on December 22, 2026 at the owner's request. Everything finished is pushed. The nightly refresh, the live
scoreboard and the alerts run on GitHub and don't need Claude.

## Done just before the pause

- **Fantrax key:** the refresh at 21:13 UTC on Dec 22 read 621 rostered players and logged the 17 moves since Dec 15.
  Standings and rosters matched Fantrax for all 14 teams, and week 12 has its official scores. It's on the live site.
- **Auction room (staging):** all 14 problems from the Dec 22 usability test are fixed, tested on this machine and
  deployed to staging (code `a28ccc4` on `claude/happy-lamport-cxojhx`).

## Check first

1. **Live scoreboard with the key.** The run going at the pause started before the key was saved, so only the run after it
   (from about 00:35 UTC, Dec 23) has it. Look for a recent `fx.json` on the `live-data` branch and for no "estimated
   lineups" label on the Live Scoreboard. Until `fx.json` exists, the browser console shows one harmless 404 for it.
2. **"Auction room checks" run 51173821373** on GitHub was still going. "Rules and server" had passed. The setup-script
   check in the container job is the one to look at: the run before failed because port 443 was taken on GitHub's machine,
   and its fix (wait for the port, name the program holding it) could only be tested there.
3. **Staging after the deploy:** the auction pages weren't clicked through on the real staging site after this push.

## Next pieces of work

1. **Fantrax entry checklist** (started, not tested, not on staging). After the auction, the Results page lists every
   contract to type into Fantrax by team, with ticks, and checks itself against Fantrax's rosters. The first version is
   `docs/wip/fantrax-entry-checklist.patch` on the staging branch: `git apply` it there. Still to do: tests in
   `check_auction_core.js` (ticks, a corrected sale coming back unticked) and a browser check, a look on a phone, the guide
   (`docs/AUCTION_ROOM.md`, runbook step 7), then delete the patch.
2. **World Juniors final rosters** (`tools/research/wjc.json`): Germany, Switzerland, USA, Finland, Latvia and Slovakia
   still show the lists known on Dec 18. The tournament starts Dec 26. The two reminders for this, and the one for the live
   scoreboard, are switched off.
3. **Eleventh usability test of the live site** (do odds, values and cap figures agree from page to page).
4. **Before the 2027-28 season:** the code pass described in `docs/COMMISSIONER.md`, "New season checklist".

## Waiting on the owner

The list is in `docs/WORK_SUMMARY.md`, "What needs you": when staging goes live, a host for the auction room, the auction's
rule settings, contract calls in the room or in a sheet, and a try-out by the managers.

The work summary is built from `docs/wip/worksum/` on the staging branch (`body.md` is the text, `make.py` builds the
Markdown and PDF).
