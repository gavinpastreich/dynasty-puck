# The auction room (replacing CouchManagers)

Status: **prototype on staging** (`/staging/#/auction-room`), built 2026-12-18. Target: the league's free-agent auction in
**summer 2027**, run here instead of on CouchManagers. Nothing on the live site uses it yet.

The room is three parts:

| Part | File | What it does |
| --- | --- | --- |
| Rules engine | `assets/js/auction-core.js` (`window.DPA`, also a Node module) | One auction is one state object; every move is a record given to `DPA.apply`, every clock move is `DPA.tick`. Deterministic: the same records at the same times give the same auction, so the server can replay its own record file to check its saved state. Money is whole hundredths of $1M ($1.0M = 100). |
| Server | `tools/auction-server/server.js` | Plain Node 22, no packages. Holds the one true copy, the team passwords, runs the clocks, writes every change to disk before answering, and pushes each change to every open page within a second (server-sent events). |
| Pages | `assets/js/pages-auctionroom.js` (staging menu: **Auction room**) | Room, Bid history, Teams, Rules, Commissioner, Sign in & setup. Also a **practice room**: the same engine in the browser against 13 bots, nothing sent anywhere. |

## For the managers

1. The commissioner sends each manager their team's password and one sign-in link. Open the link, pick your team, type
   the password. Each phone or computer stays signed in (120 days); sign in once per device.
2. **Room**: every player up for bids, the high bid, who leads and the clock. Bid the next step, type any bid, or set a
   **max bid**: it bids for you only as far as it must (one step over the next best), like eBay. Nobody else sees your
   max, not even the commissioner; the history shows a max only when it bids.
3. **Nominate** when you have a nomination (tokens) or it's your turn (turns), with an opening bid of at least the minimum.
4. Your **max you can bid** is your money left, keeping the minimum bid for each of your other open spots. The room
   refuses anything over it and says why.
5. **Bid history** shows every bid, sale and commissioner change, in order. **Teams** shows every team's money, spots
   and what they won, live.
6. The winning bid sets the contract's term (the league's bands, shown on **Rules**). The team that holds a player's
   hometown discount pays 10% less than its bid (never under the league minimum); the bid still sets the term.

The **practice room** (Sign in & setup → Try the practice room) runs a short auction on your device against bots that
bid off HQ's values. Use it to learn the buttons before the real one.

## For the commissioner

### Settings (all changeable at any time, from the Commissioner page)

Auction name; first contract season; minimum bid; bid step; the original clock (default 24 h) and the extension a new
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
- Change a team's budget, spots or nominations.
- Change the nomination order or whose turn it is.
- Edit the player pool: take a player out, put one back, add one who's missing, change the hometown discount.
- Post announcements.

Each of these is logged with who and why.

### The player pool and budgets

At setup the page builds the pool and budgets from HQ's data:

- **Pool**: the UFAs coming off league contracts, plus valued unowned players; or every unowned player, with one
  checkbox.
- **Budgets and spots**: each team's cap space and open spots for the auction's first season.

Everything is editable before and during the auction.

### Results

**Bid history → ⬇ Results CSV** gives the sales (team, player, bid, pay after the hometown discount, term); **⬇ Full
history CSV** gives every bid and change. The whole auction is also a JSON download (Commissioner → Server → Download
everything).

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
   - Download the results CSV and the full JSON.
   - Enter the contracts on Fantrax and the contract sheet.

## Tests

Run these before any change to the room goes out:

- `node tools/test/check_auction_core.js`: the rules. 183 checks, including:
  - proxy bidding, ties, clocks and the overnight pause;
  - tokens and turns;
  - budgets and the reserve;
  - the hometown discount and term bands;
  - every commissioner tool;
  - replay determinism.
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
  - whether the pool should be only UFAs off league contracts.

  Each is a setting, labeled with the default it ships with.
- **The staging app's own league server** (docs/APP_GOING_LIVE.md) has its own auction room inside the full app. This
  room needs none of that: it is the stand-alone CouchManagers replacement.
