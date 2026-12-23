# Auction room: the settings to decide

The auction room (on the staging site) works today with the defaults below. Nothing here blocks anything, and every setting
can be changed on the setup form or the Commissioner page. To settle them, reply with the numbers you want changed, for
example "1: 12 hours, 5: refuse". Anything you don't mention keeps the default.

| # | Question | Default now | Other choices | My suggestion |
|---|---|---|---|---|
| 1 | How long is a player up for bids? | 24 hours of clock time | any length | Keep. Everyone gets a full day to see each player. |
| 2 | What does a new high bid do to the clock? | Leaves at least 12 hours | a different time; or **adds** a set time to what's left, with a most it can reach | Keep "leaves at least". It gives everyone time to answer without rewarding early bids. |
| 3 | Do the clocks stop overnight? | Yes, midnight to 8 AM Eastern | other hours, or never | Keep. Nobody loses a player while asleep. |
| 4 | Can people bid while the clocks are stopped? | Yes | no | Keep. The clock waits for morning, so a late bid can't win by itself. |
| 5 | A bid that puts a team over a **later** season's cap? | Allowed, with a warning | refused; not checked | Your league's call. Refused is safer if the cap is strict every year; the warning leaves room to trade before that season. The first season's cap is always enforced, unless the commissioner overrides it. |
| 6 | How do nominations work? | Each team can have 2 players up at a time | more or fewer; or **turns**, for a live auction night | Keep 2 for an auction over several days. Use turns only if everyone is online together. |
| 7 | Must a team keep $1M for each open roster spot? | Yes | no | Keep. It stops a team spending everything and being unable to fill its roster. |
| 8 | Smallest raise | $0.1M at any price | bigger steps from a price up, e.g. $0.25M from $5M | Keep, unless long $0.1M bidding wars bother people. |
| 9 | Highest bid allowed on one player | No limit | any amount | Keep. The cap already limits it. |
| 10 | Who can be bid on? | Free agents not on a contract here | the commissioner can add or remove anyone | Confirm that restricted free agents stay out unless their team lets them go. |
| 11 | Who makes the ELC and RFA decisions? | Each team, in the room, before it opens | the commissioner; or a shared Google Sheet pasted in | Each team in the room. The price of every length is shown and each team's cap updates as it chooses. |
| 12 | A team that never makes those decisions? | HQ's projected choice stands | the player goes to the auction | Keep, and set a deadline a few days before the auction. |
| 13 | A player won in the auction is still under 27 when that deal ends. What then? | Back to the auction | his team has RFA rights | Your league's call. The 2026-27 contract sheet marks all 15 such players won in 2026 "UFA | BID", so the room does the same. |
| 14 | A $1.0M win with a hometown discount pays... | $1.0M (never under the league minimum) | $0.9M | Your league's call. The 2026-27 sheet has two $0.9M deals (Doughty, Podkolzin), so last summer it was $0.9M. To do that again, set "Lowest salary after the discount" to 0.9. |
| 15 | A team drops a player in the summer with years left on his deal, then wins him in the auction. Hometown discount? | Yes (he was there from the deadline until he became a free agent), and it still pays his dead cap | no | Your league's call. To refuse it, take the 🏠 off that player on the Commissioner page. |

## How long the auction will take

With the defaults, a 24-hour clock takes a day and a half (16 running hours a day), and 14 teams with 2 players each have at
most 28 up at once. So the quickest it can go is:

| Players sold | 24-hour clock | 12-hour clock |
|---|---|---|
| 62 (the 2026 auction's signings) | about 4½ days | about 2¼ days |
| 112 | about 6 days | about 3 days |
| 168 | about 9 days | about 4½ days |

Real auctions run longer: late bids add time, and teams don't always nominate right away. If that's too slow, 3 players up per
team instead of 2 cuts it by a quarter to a third without rushing anyone.

## Also needed, with dates

- **By March 2027:** a host for the room (about 20 minutes to set up; `docs/AUCTION_ROOM.md`, "Hosting", on the staging branch).
- **April 2027:** a two-day practice auction with all 14 managers.
- **June 2027:** a second one, on the real host with the final settings.
