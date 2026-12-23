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
| 14 | A $1.0M win with a hometown discount pays... | $0.9M, as last summer (the 2026-27 sheet has two $0.9M deals: Doughty, Podkolzin) | $1.0M (never under the league minimum) | Keep $0.9M: it's what the league did, and what HQ's other pages say. For a floor of $1.0M, set "Lowest salary after the discount" to 1.0. |
| 15 | A team drops a player in the summer with years left on his deal, then wins him in the auction. Hometown discount? | Yes (he was there from the deadline until he became a free agent), and it still pays his dead cap | no | Your league's call. To refuse it, take the 🏠 off that player on the Commissioner page. |
| 16 | A team drops out halfway. What happens to the players it won and its cap space? | Nothing by itself: the commissioner can set its open spots to 0 or give its sales back one by one | its players go back up; or the team is finished by somebody else | Your league's call, best settled before the first auction. Keeping the sales is simplest, because other teams bid against them. |
| 17 | A bid reached the server after the clock ran out. May it still count? | No. The commissioner sees every refused bid with its time, to the second, and can correct the sale | yes, within a few seconds | Keep. Everyone sees the same clock, and a max bid set early never comes too late. |
| 18 | The server is away for a moment. How long does each clock have when it's back? | What was left, and at least 15 seconds | any time | Keep for an auction over days. For a live night with 12-second clocks, 15 seconds is one extra breath. |
| 19 | Only with turns: a team's time to nominate runs out. What then? | It goes to the next team, and this one waits for its next turn | a second chance at the end of the round; or the first player on its list goes up by itself (each manager can already switch that on) | Keep. The message says so, and the nomination queue covers anyone who expects to be away. |
| 20 | A manager can't get in. May somebody bid for that team? | Only the commissioner ("Bid for a team"), and the history shows it was them | nobody | Keep, but agree beforehand that it needs the manager's word, for example a text with player and price. |
| 21 | What does it cost to keep a restricted free agent whose deal goes back to an auction (Edvinsson, Byram, Kasper and 15 more in 2027)? | Last summer's formula, as you chose on September 26: 1 year = salary + $1M, 2 years = 1.5 × salary + $1M, and so on | the contract sheet's **2027 tab**, which adds $0.5M to $1M more at every length (Edvinsson for 2 years: $6.9M there, $6.4M here). It also prices Silovs and Savoie that way, where the site uses the entry-level menu | Say which one counts and make the other match before anyone plans around it. A pasted sheet with other prices is pointed out, and the room's are entered. |

## How long the auction will take

**About a week with the defaults, 3 or 4 days with a 12-hour clock, one evening if everyone is online together.**

These numbers come from simulated managers, not real ones: each kind of auction below was played 20 times from start to finish on
the room's own rules, with next summer's free agents, cap space and open spots as HQ sees them today.

| The rules | Usually | Slowest of 20 | Players sold | Bids | Bids that moved a clock |
|---|---|---|---|---|---|
| **The defaults** (24-hour clock, a bid leaves at least 12 hours, stopped overnight, 2 players up per team) | **7.2 days** | 9.9 days | 51 | 353 | 36 |
| Defaults, but 1 player up per team | 11.4 days | 18.1 days | 46 | 351 | 48 |
| Defaults, but 3 up per team | 5.0 days | 7.3 days | 47 | 346 | 40 |
| Defaults, but 5 up per team | 4.4 days | 8.2 days | 49 | 385 | 44 |
| Defaults, but no more than 14 players up in all | 8.1 days | 11.9 days | 45 | 311 | 34 |
| Defaults, but the clocks never stop | 4.8 days | 5.8 days | 44 | 300 | 37 |
| Defaults, but no bids overnight | 6.0 days | 8.1 days | 45 | 325 | 33 |
| 24-hour clock, a bid leaves at least 4 hours | 6.1 days | 12.2 days | 47 | 337 | 20 |
| 24-hour clock, a bid **adds** 2 hours (24 at most) | 6.5 days | 8.4 days | 48 | 326 | 171 |
| **12-hour clock**, a bid leaves at least 6 hours | **3.5 days** | 5.4 days | 45 | 337 | 55 |
| 12-hour clock, a bid **adds** 30 minutes (no limit) | 3.5 days | 8.4 days | 47 | 331 | 156 |
| Turns, 4 hours each, 24-hour clock | 13.2 days | 28.1 days | 46 | 312 | 28 |
| Turns, 1 hour each, 12-hour clock | 9.1 days | 44.1 days | 46 | 316 | 32 |
| Defaults, 4 managers away for 3 or 4 days | 6.9 days | 11.0 days | 50 | 346 | 41 |
| Defaults, only 7 managers ever show up | 7.8 days | 10.4 days | 36 | 233 | 32 |
| **A live night**, 1 player at a time, 2-minute clock | **2.0 hours** | 2.4 hours | 50 | 306 | 15 |
| A live night, 3 at a time, 2-minute clock | 45 minutes | 1 hour | 46 | 366 | 31 |
| A live night, 5 at a time, 3-minute clock | 45 minutes | 50 minutes | 45 | 314 | 162 |
| A live night, 14 at a time, 5-minute clock | 35 minutes | 50 minutes | 49 | 307 | 28 |

What it says:

- **Want it faster? Let each team have 3 players up instead of 2** (about two days less), or use a 12-hour clock (half the time).
- **Taking turns doesn't suit a slow auction.** One team that isn't looking holds everyone up, and near the end round after
  round goes by with nobody nominating. (When that happens the auction now pauses, and you end it or resume it.) Keep turns for
  a live night.
- A bid that "leaves at least" some time moves a clock about 1 time in 10. One that "adds" time moves it about every second bid.
- Managers who are away for a few days don't slow it down much. With half the league missing, fewer players are sold.
- Under any of these rules about 50 of the 194 free agents are signed. Of the 50 best by HQ's estimates, about 17 aren't; in
  2026 it was 18 (by the same estimates, as they are today).
- The live nights assume everyone is there and quick, with no breaks. Plan for double.

What the simulated managers do: 3 in 10 look every couple of waking hours and come back soon after an "outbid" alert, 1 in 4 look
about once a day with alerts off, and the rest are in between. All of them sleep. Some use a private max, some go up a step at a
time, some jump, some wait for the last hours. What they would pay is HQ's own price estimate, higher or lower by chance, set so
that a replay of the 2026 auction looks like the real one:

| The 2026 auction | Real | Replayed 20 times (usual, and the middle 80%) |
|---|---|---|
| Players signed | 62 | 61 (56 to 74) |
| Spent | $145.6M | $134.8M ($116M to $159M) |
| Average price | $2.35M | $2.17M |
| Middle price | $1.60M | $1.70M |
| Highest price | $7.5M | $8.8M ($5.6M to $11.6M) |
| Signed for $1.0M or less | 27% | 22% |
| Signed for $3M or more | 26% | 22% |

Real managers will be slower or faster than these. The first days of the real one will say more than this table: if players sit with
no new bids, you can shorten the clocks or give each team a third nomination while it runs.

To run it again when the free agents change: `node tools/test/check_auction_mocks.js --table 20 --seed 101` (about 2 minutes).

## Also needed, with dates

- **By March 2027:** a host for the room (about 20 minutes to set up; `docs/AUCTION_ROOM.md`, "Hosting", on the staging branch).
- **April 2027:** a two-day practice auction with all 14 managers.
- **June 2027:** a second one, on the real host with the final settings.
