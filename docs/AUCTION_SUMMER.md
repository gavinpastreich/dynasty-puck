# Summer 2027, step by step (for the commissioner)

**Now:** nothing is due before April. If you like, try the room on any evening ([`AUCTION_TEST_NIGHT.md`](AUCTION_TEST_NIGHT.md), free) and
read the three league questions at the top of [`AUCTION_DECISIONS.md`](AUCTION_DECISIONS.md).

**The one rule about order: hold the auction first, move HQ to 2027-28 after it.** Once HQ is on the new season it can't set up
this auction or bring in roster changes for it.

Pages are in the site's **Auction room** menu unless it says otherwise. (No such menu on your device? Open the [practice auction](https://gavinpastreich.github.io/dynasty-puck/#/auction-setup?practice=1) once.
For everybody it comes with a setting, in the June rows.) Dates marked *suggested* are yours to move. ⚖️ = a league decision; the number is its
row in AUCTION_DECISIONS.md.

| When | Who | What | Where |
| --- | --- | --- | --- |
| **April** (*suggested*: after the season ends April 10) | You | Settle the league decisions. Every one has a default, so an unanswered one stops nothing. ⚖️ all | [AUCTION_DECISIONS.md](AUCTION_DECISIONS.md) |
| | You, or whoever hosts it | Decide where the room runs, and set it up there once: on a computer at home (the plan for now, about an hour) or a rented server (20 minutes). | [AUCTION_AT_HOME.md](AUCTION_AT_HOME.md); [AUCTION_ROOM.md](AUCTION_ROOM.md), "Hosting" |
| | Everyone | **Test night**: a pretend auction with short clocks. Each manager signs in on their own phone, turns on alerts, nominates and bids. Whatever confused people goes in through **Report**. | [AUCTION_TEST_NIGHT.md](AUCTION_TEST_NIGHT.md) |
| **May** | You | Get what the test night found fixed (paste the problem reports to Claude). Then one more short test on the real server, with the final settings. | Practice & sign in |
| **Mid June** (*suggested*) | You | Set up the real auction: check the pool, each team's cap space and open spots, and the 🏠 hometown team of the big names. Send each team its password (**Copy** next to a team makes its message), and save your own. (A test on that server before? Open its setup link again, signed in as the commissioner; at home, `node tools/auction-server/home.js --new-setup-key` prints it. It asks you to type START OVER, and every password is a new one.) | Practice & sign in; Commissioner; Teams & cap |
| | You | Set when contract calls close (*suggested*: 3 days before the auction). ⚖️ 11, 12 | Contract calls, "Set a deadline" |
| | You | **Show the room to everybody**: set `auctionRoom` to `"menu"`, or tell Claude "show everybody the auction room". Until then only a device that has opened a link to it has it in its menu, and whoever comes from the site's own menu on the day finds no way in. | `config/league.json`; COMMISSIONER.md, the settings |
| **Until the calls close** | Each team | Keep or let go every player whose entry-level or RFA deal is up and every graduated prospect, and pick the years. The price of each length is shown. | Contract calls |
| | You | Decisions kept in a Google Sheet? Paste them in. Remind the teams still missing. A team that never decides gets the default for each. ⚖️ 12 | Contract calls |
| **When Fantrax renews the league** (last summer: before July 24) | You | Give HQ the new league's ID, or it won't see trades made there. Change that one line only. | COMMISSIONER.md, "New season checklist", step 1 |
| **The day before the auction** | You | **Bring in HQ's changes** (trades, drops, picks up to last night). It shows what changes before you agree. If the cap number changed, tick "Use HQ's caps too". | Commissioner |
| | You | Go down the "Before you start" list. | Commissioner |
| **July or August: the auction** (you set the date) | You | Start it. From here on, fix a team or a player by hand: HQ's changes no longer come in. | Commissioner |
| | Everyone | Nominate and bid until rosters are full or nobody nominates. With 24-hour clocks and 3 players up per team it takes five or six days: plan for a week. ⚖️ 1 to 10 | Room; Market |
| **To end it** | You | Press **Last players**: nobody new goes up, and with the last one sold the auction is over. Or set a time for it there ("no new players after 10:00 PM"), and it happens by itself. (Everybody full, or nobody nominating any more, and no one up: **End the auction**.) | Commissioner |
| | You | **Make the 2027-28 sheet**: read what the check says, then download it. It's the whole new contract sheet, ready for the site. Keep it safe, and make it again if a trade or drop follows. ⚖️ 13, 14 | Results, "2027-28 contract sheet" |
| | You | **Keep this auction**, on Results too: download the record and upload it to [`raw/auctions/`](../raw/auctions) on GitHub. The auction then has a page on the site for good. **Leave the server there until September**: the next rows need the room. | AUCTION_ROOM.md, "Results" |
| | Everyone | Look back: the auction in numbers, the biggest fight, a card per team. Each one goes to the group chat as a picture or as text. | Results, "How it went" |
| **August** | You | Type the contracts into Fantrax, team by team, ticking each one. | Results, "Enter on Fantrax" |
| **Before the move to 2027-28** | Everyone | The rookie draft. Once HQ has moved, this year's picks count as used and can't be traded on it. (Live, in the draft room? That is a try-out until the league wants it, and has a setting of its own, `draftRoom`: [wip/DRAFT_ROOM.md](wip/DRAFT_ROOM.md). On the computer the auction runs on it is two minutes: [DRAFT_AT_HOME.md](DRAFT_AT_HOME.md).) | Draft Center, "Draft day" |
| **Early September** | You or Claude | Move HQ to 2027-28. You need the new contract sheet, the Fantrax player exports and the schedule. | COMMISSIONER.md, "New season checklist" |
| | You | Open the same list again. It now checks every player's team, salary and contract against Fantrax and marks what's wrong. (The room has to be running. At home: the same line, in the folder it ran from.) | Results, "Enter on Fantrax" |
| | You, or whoever hosts it | Switch the server off. | AUCTION_AT_HOME.md, "When it's over"; a rented one: end it at the host |
| | Each team | Look over its own roster and cap. | My Team |

## Easy to get wrong

- **The sheet comes before the move.** The button needs HQ still on 2026-27. Once HQ is on 2027-28 it can't make the file any
  more (it says so), so download it the day the auction ends.
- **The first season column** (only if you paste rows into a sheet of your own). The copies start at 2026-27, like a 2027-28 sheet does. If your sheet starts elsewhere, change
  "Contract sheet's first season column" on Results before copying. Rows pasted a season off stop the site's update, and it
  says so; the old numbers stay up until you paste again.
- **Dropped players with years left.** The downloaded sheet has their rows. On a sheet of your own, leave the old ones in: that's
  where the dead cap comes from. Rows of deals that have ended can stay or go.
- **A trade during the auction.** It goes in twice: on Fantrax, and in the room (Commissioner, under Teams: **Enter a trade**), where both teams' cap space and spots follow at once. HQ's nightly
  changes don't reach the room any more by then.
- **A player missing from the pool.** HQ leaves out unowned players of little value whom nobody dropped this season. Add him by hand (Commissioner page).
- **Dropped in June, bought back in July.** The team that dropped him still gets the hometown discount. ⚖️ 15
- **Fantrax's own fixes.** A roster change that isn't in Fantrax's transaction list may not reach HQ: check the 🏠 teams.

## What was rehearsed

All of it, on December 26, 2026, on a copy with the clock moved to April to September 2027, the room running as in AUCTION_AT_HOME.md with stand-ins for the internet address. The test night; the real setup;
the calls, some pasted from a sheet; a trade, a drop and a new cap number brought in. Then a week's auction with 14 simulated teams: 116 players for $348.2M, 13 hometown discounts, with a trade, a corrected sale, a player put up
again, a drop, a night without power, a second computer and back, and a restored copy on the way. HQ on 2027-28 from the new sheet, the 42 picks of a draft-room draft in it, and the check of "Enter on Fantrax".
Every price, contract length, discount, cap space and roster spot was counted a second time from the auction's log and came out the same, as did every team's contracts and dead cap on 2027-28.
**Not tried for real**: Fantrax's own renewed league (only a made-up copy of one), typing contracts into Fantrax, Tailscale, a real Windows PC or Mac, and a rented server.
