# The auction room (replacing CouchManagers)

Status: **prototype on staging** (`/staging/#/auction-room`), built 2026-12-18. Target: the league's free-agent auction in
**summer 2027**, run here instead of on CouchManagers. Nothing on the live site uses it yet.

The room is three parts:

| Part | File | What it does |
| --- | --- | --- |
| Rules engine | `assets/js/auction-core.js` (`window.DPA`, also a Node module) | One auction is one state object; every move is a record given to `DPA.apply`, every clock move is `DPA.tick`. Deterministic: the same records at the same times give the same auction, so the server can replay its own record file to check its saved state. Money is whole hundredths of $1M ($1.0M = 100). |
| Server | `tools/auction-server/server.js` | Plain Node 22, no packages. Holds the one true copy, the team passwords, runs the clocks, writes every change to disk before answering, and pushes each change to every open page within a second (server-sent events). |
| Pages | `assets/js/pages-auctionroom.js` (staging menu: **Auction room**) | Room, Bid history, Results, Teams & cap, Rules, Commissioner, Sign in & setup. Also a **practice room**: the same engine in the browser against 13 bots, nothing sent anywhere. |

## For the managers

1. The commissioner sends each manager their team's password and one sign-in link. Open the link, pick your team, type
   the password. Each phone or computer stays signed in (120 days); sign in once per device.
2. **Room**: every player up for bids, the high bid, who leads and the clock. Bid the next step, type any bid, or set a
   **max bid**: it bids for you only as far as it must (one step over the next best), like eBay. Nobody else sees your
   max, not even the commissioner; the history shows a max only when it bids.
3. **Nominate** when you have a nomination (tokens) or it's your turn (turns), with an opening bid of at least the minimum.
4. Your **max you can bid** is your cap space left, keeping the minimum bid for each of your other open spots (and the
   top bid on one player, if the league sets one). The room refuses anything over it and says why. While you type a
   bid, the line under it says how many years it buys, through which season, what you'd pay with a hometown discount,
   the cap space it leaves, and whether it puts you over a later season's cap.
5. **Bid history** shows every bid, sale and commissioner change, in order. **Teams & cap** shows every team's cap
   space, spots, max bid and next season's room, live; tap a team for its cap sheet: the cap for each season, every
   contract already on the books (HQ's projection marked "~ projected" for an ELC or RFA call not made yet), dead cap,
   traded cap, what it has won and what it leads.
6. **Results** shows who won each player, the winning bid, what he pays and his years (see below).
7. The winning bid sets the contract's term (the league's bands, shown on **Rules**). The team that held a player
   continuously from the trade deadline until he became a free agent pays 10% less than its bid (never under the league
   minimum); the bid still sets the term.

The **practice room** (Sign in & setup → Try the practice room) runs a short auction on your device against bots that
bid off HQ's values. Use it to learn the buttons before the real one.

## For the commissioner

### Bid rules (set before the start, on the setup form or the Commissioner page)

The setup form has the whole rules form, so the auction can be created with its rules already set. Until the
commissioner presses Start, the Commissioner page shows **Bid rules and settings** first.

- **Minimum bid** and **bid step**.
- **Bigger steps for bigger bids** (optional rows): from a bid of $X, the next bid must be at least $Y higher (e.g.
  $0.25M from $5M, $0.5M from $10M).
- **Every bid a multiple of** ($0.01M = any amount; e.g. $0.1M or $0.05M). Every amount the rules make (minimum, steps,
  top bid) has to be a whole number of these.
- **Most anyone can bid on one player** (empty = no limit). Bids and max bids over it are refused.
- **The cap**: tick "Budgets are cap space" and set the cap for each season (it starts at HQ's: the NHL cap, then the
  projection in `config/league.json`). Each team's budget is then the first season's cap, plus traded cap, minus the
  contracts it already has and dead cap. **Later seasons**: each contract won counts for its years, and a bid that puts
  a team over a later season's cap is allowed with a warning, refused, or not checked (the commissioner picks).
- **🔒 Lock these rules when the auction starts.** After the start a change needs "change anyway" ticked, and the
  history marks it "changed after the start: the rules were locked". The auction's name can still change.

A change that would put a team over its cap with what it has already won and leads (a lower cap, for example) is
refused unless the commissioner confirms it.

### Other settings (changeable at any time, from the Commissioner page, unless the rules are locked)

Auction name; first contract season; the original clock (default 24 h) and the extension a new
high bid leaves (default 12 h); overnight pause (default 12:00–8:00 AM Eastern, bids still taken, clocks wait for
morning; on or off, any hours, any time zone); nominations by **tokens** (each team holds N, one comes back when a lot
closes, to its nominator or its winner) or **turns** (an order, with an optional time limit per turn); the most players
up at once; the roster-spot reserve; the hometown discount percent and floor; the contract-term bands; an automatic
start time.

Every settings change is in the public history.

### Fixing things

- Pause or resume (with a reason everyone sees).
- Undo a lot's last bid.
- Take a lot down (back to the pool, no sale).
- Set a lot's clock.
- Give a sale back: to the pool, or reopen the bidding at the winning bid.
- Enter a sale made outside the room.
- Nominate or bid for a team (a manager with no signal).
- Change a team's budget, spots or nominations. With the cap on, a new budget is kept as an adjustment to that team's
  first-season cap. **Cap sheet** changes what a team has on the books and its cap adjustments, season by season.
- Change the nomination order or whose turn it is.
- Edit the player pool: take a player out, put one back, add one who's missing, change the hometown discount.
- Post announcements.

Each of these is logged with who and why.

### The player pool and budgets

At setup the page builds the pool and budgets from HQ's data:

- **Pool**: the UFAs coming off league contracts, plus valued unowned players; or every unowned player, with one
  checkbox.
- **Budgets and spots**: each team's cap space and open spots for the auction's first season. The setup table shows
  what each team has on the books and its traded cap, so the budget's sum is visible; a new first-season cap moves every
  budget with it. Each team's cap sheet (every contract for six seasons) goes into the auction, so the room can check
  later seasons.
- **Hometown discount**: HQ's rule (`E.htdTeam` in engine.js): the team that had the player on its Fantrax roster
  continuously from the trade deadline until he became a free agent. Still on the roster when the season ends, or
  released on or after the free-agency day (the day after the fantasy season's last day, or
  `hometownDiscount.freeAgency` in config/league.json), keeps it; a trade, claim, cut before the season ended, or a
  drop and re-add after the deadline loses it. The commissioner can change any player's hometown team in the pool.

Everything is editable before and during the auction (unless the rules are locked).

### Results

The **Results** page lists every sale: player, team, winning bid, what he pays after a hometown discount 🏠, years,
the seasons, what he is after the deal (RFA if he's under 27 on June 30 as it ends, from HQ's birth dates, else UFA),
who nominated him and how many bids. A team filter, three orders, and a by-team table (players, salary won, biggest
deal, cap space left, next season's room, open spots). Exports:

- **⬇ Results CSV**: one row a sale (sale #, player, position, NHL team, fantasy team, winning bid, hometown discount,
  pays, years, contract, first and last season, time sold, nominated by, bids).
- **⬇ Contract sheet rows (CSV)** and **📋 Copy for Google Sheets**: the league contract sheet's own columns (Player,
  Team, Position, GM, Age, Salary in dollars, Contract = BID, Contract Signed, Term Length, Offseason Action Required,
  then eight season columns in $M: blank before the deal, the salary for its years, then RFA or UFA | BID), as the
  2026-27 sheet has them. The first season column is a choice on the page (2025-26 by default, like the 2026-27 sheet).
  The copy has no header, so it pastes under the sheet's last row.
- **🖨 Print**.

**Bid history → ⬇ Full history CSV** gives every bid and change. The whole auction is also a JSON download
(Commissioner → Server → Download everything).

## Sign-in (what "small and simple" means here)

- **Team passwords**: the server makes each team a password like `K7QM-3WTX` at setup. It's shown once, so the
  commissioner sends it privately. It can be typed in any case, with or without the dash.
- **Changing passwords**: a manager can change their own password (6+ characters) and sign their other devices out.
  The commissioner can make a team a new password, which signs its devices out.
- **Commissioner password**: a separate password, 8+ characters. It unlocks the Commissioner page on a device.
- **Setup key**: the server prints it at its first start. It's needed once, to set the auction up, and again for a
  restore.
- **How passwords are stored**: hashed with scrypt and a salt per team. Signed-in devices hold a random key; the
  server keeps only its hash.
- **Rate limits**:
  - 8 wrong passwords per team per 15 minutes;
  - 40 wrong passwords per address per 15 minutes;
  - 60 moves per device per 10 seconds;
  - 15 chat messages per team per minute.
- **What it doesn't stop**: a manager who shares their password. Every move is logged with the team that made it.

## Hosting (needed before the real auction)

The site is on GitHub Pages (HTTPS), so the server must also be on **HTTPS**: a browser won't let an HTTPS page talk to
a plain-HTTP server.

The server needs to be:

- **always on** for the whole auction, which runs for days;
- on a **disk that survives restarts**.

It needs no database and no packages. It uses little CPU or memory: 14 managers are a few requests a minute, and 15
open browsers were tested at once.

### The container (recommended)

```sh
docker build -f tools/auction-server/Dockerfile -t dynasty-puck-auction .
docker run -d --name auction --restart unless-stopped -p 8810:8810 -v dp-auction:/auction \
  -e AUCTION_ORIGIN=https://gavinpastreich.github.io -e AUCTION_TRUST_PROXY=1 dynasty-puck-auction
docker logs auction          # the setup key
```

Put an HTTPS front in front of port 8810. Any host that gives a container a lasting volume and an HTTPS address works:

- a small cloud VM with Caddy (automatic HTTPS certificates);
- a container host with a volume;
- a home computer behind a tunnel.

Keep `AUCTION_TRUST_PROXY=1` only behind such a front: it makes the rate limits use the visitor's address from
`X-Forwarded-For`.

### Without Docker

```sh
node tools/auction-server/server.js --port 8810 --dir /var/lib/dp-auction --origin https://gavinpastreich.github.io --trust-proxy
```

### Server flags

| Flag | Environment | What it does |
| --- | --- | --- |
| `--port` | `PORT` | port (default 8810) |
| `--dir` | `AUCTION_DIR` | where everything is kept (default `./auction-data`) |
| `--origin` | `AUCTION_ORIGIN` | the site's address, so only it can call the server (default `*`) |
| `--trust-proxy` | `AUCTION_TRUST_PROXY=1` | behind an HTTPS front |
| `--site` | `AUCTION_SITE=1` | also serve the site itself, for a test with no GitHub Pages |
| `--down-pause-secs` | `AUCTION_DOWN_PAUSE_SECS` | after a server outage longer than this (default 60 s), the auction starts paused |
| `--backup-cmd '<shell>'` | `AUCTION_BACKUP_CMD` | run after each backup with `AUCTION_BACKUP` set to the file, to copy it off the machine |
| `--new-setup-key` | | print a new setup key |
| `--verify` | | replay the record file, compare it with the saved state, then stop |
| `--restore <file\|latest>` | | go back to a backup, paused, then stop |

### Files in the data folder

| File | What it holds |
| --- | --- |
| `state.json` | the auction now |
| `base.json` + `records.jsonl` | the start and every change since (`--verify` replays them) |
| `access.json` | password hashes, device key hashes, the setup key |
| `refused.jsonl` | the last 5,000 refused moves, for questions afterwards |
| `backups/` | a copy every 10 minutes while anything changes (the last 300), and one before any restore |
| `alive` | when the server last ran |

## Auction-day runbook

1. **Two weeks before**
   - Start the server on the real host.
   - In Sign in & setup, set up the auction:
     1. enter the server address and the setup key;
     2. choose a commissioner password;
     3. review the pool and budgets.
   - Send the passwords and the sign-in link.
   - Have every manager sign in and confirm.
2. **The day before**
   - Check settings and the Rules page.
   - Set an automatic start time, or plan to press Start.
   - Back up now, and check the off-machine copy arrived.
3. **During**
   - Leave it alone. If something breaks, **pause first**, then fix (undo, take down, give back).
   - Managers can keep the Room open; it reconnects on its own after a phone sleeps or the server restarts.
4. **If the server goes down**
   - Restart it. The auction is exactly as it was: every change was on disk before it was answered.
   - After more than a minute down, the auction starts **paused** at the moment it stopped, so nobody lost a lot.
   - Announce, then resume.
5. **If the data is damaged or a big mistake is made**
   - Stop the server.
   - Run `--restore latest` (or a named backup).
   - Start the server again. The auction comes back paused; every open page reloads it.
   - `--verify` checks the saved state against the record file.
6. **After**
   - Results → **📋 Copy for Google Sheets** and paste under the contract sheet's last row (or download the contract
     sheet rows), then download the results CSV and the full JSON.
   - Enter the contracts on Fantrax.

## Tests

Run these before any change to the room goes out:

- `node tools/test/check_auction_core.js`: the rules. 281 checks, including:
  - proxy bidding, ties, clocks and the overnight pause;
  - tokens and turns;
  - budgets and the reserve;
  - the hometown discount and term bands;
  - bid rules: bigger steps, bid units, the top bid, locked rules;
  - the cap: budgets from cap sheets, later seasons warned or refused, cap-sheet edits, undo;
  - results and the contract-sheet rows;
  - every commissioner tool;
  - replay determinism, and two random soaks (the second with every bid rule and a cap per season on).
- `node tools/test/check_auction_server.js`: the server (91 checks):
  - sign-in, wrong passwords and rate limits;
  - private max bids;
  - the record file and `--verify`;
  - backups and `--restore`;
  - outage pause, CORS and file serving.
- `node tools/test/auction_browser_check.js`: 15 real browsers (14 managers + the commissioner) against one server:
  - simultaneous nominations;
  - a 13-way race for one bid;
  - private maxes;
  - a burst of bids;
  - every browser agreeing with the server;
  - a server restart mid-auction;
  - no console errors.

  Needs Playwright.
- `node tools/test/auction_rules_browser_check.js`: the bid rules and the cap in real browsers (33 checks):
  - the rules set on the setup form reach the server, and a new cap moves the budgets;
  - setup budgets equal HQ's next-season cap space;
  - locked rules ask before a change and the history says so;
  - the cap-sheet editor;
  - bid hints, $0.1M units, bigger steps and the top bid;
  - Results, the CSV, the contract-sheet rows and the copy for Google Sheets;
  - every auction page at phone width, and no console errors.

  Needs Playwright.
- `node tools/test/check_auction_container.js`: the container image:
  - setup, bids and restarts;
  - `--restore latest`;
  - no files of its own served.

  Needs Docker.

## Timeline to summer 2027

| When | What |
| --- | --- |
| Winter 2026-27 | On staging. Managers try the practice room; collect what feels wrong or missing. |
| March 2027 | Choose the host, run the container with HTTPS and off-machine backups. |
| April 2027 | **Dress rehearsal 1**: a two-day mock slow auction with all 14 managers on the real host (fake money, real phones). |
| May 2027 | Fix what the rehearsal found. Lock the settings to the league's rules for 2027. Restore drill. |
| June 2027 | **Dress rehearsal 2**, same host and settings as the real one. Promote the room to the live site. |
| The auction (the commissioner sets the date) | Run it here. Keep CouchManagers as a fallback for the first real auction only. |

## Not done yet (to iron out)

- **A host**: the prototype runs anywhere, but the league needs one always-on HTTPS address.
- **Manager feedback**: the room was tested by scripts and 15 automated browsers, not by the 14 managers.
- **League rules to confirm**:
  - default clock lengths;
  - overnight hours;
  - tokens or turns, and how many;
  - whether bids count overnight;
  - whether the roster-spot reserve applies;
  - whether the pool should be only UFAs off league contracts;
  - the bid rules: bigger steps, bid units, a top bid (none of these are set by default);
  - whether a bid over a later season's cap is warned (the default) or refused;
  - the contract sheet's season columns for 2027-28 (the export copies the 2026-27 sheet's layout).

  Each is a setting, labeled with the default it ships with.
- **Hometown discount on Fantrax**: HQ reads it from the nightly roster moves. A move Fantrax doesn't show in its
  transaction feed (a commissioner fix, for example) won't be seen, so check the pool's 🏠 list before the auction.
- **The staging app's own league server** (docs/APP_GOING_LIVE.md) has its own auction room inside the full app. This
  room needs none of that: it is the stand-alone CouchManagers replacement.
