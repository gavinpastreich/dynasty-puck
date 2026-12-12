# The fantasy app: from staging prototype to the league's home

The "Potential fantasy app replacement" tab on the staging site is a full fantasy app for Dynasty Puck: lineups, adds,
drops, waivers, trades with review or a league vote, the season, the Offseason Center (contract decisions, the
CouchManagers-style auction, the prospect draft), commissioner tools, and the rules lab. This note says how it shares one
league between 14 managers today, what is still prototype, and what moving the league onto it for real would take.

## Two modes

| | Sandbox (default) | Shared league |
|---|---|---|
| Where the league lives | this browser only (`localStorage`, key `fxapp1`) | the league server (one JSON document) |
| Other teams | AI managers (the HQ models answer trades, bid, draft) | people: every team is a manager, no AI |
| Who can change what | you, everything | each manager acts as their own team; settings, waivers runs, the season, the schedule and the roster editor are the commissioner's |
| Set up | nothing | the commissioner runs `tools/app-server/server.js` and starts the league from the **League server** page (`#/app-net`) |

## How the shared league works

* **One document.** The whole league is one JSON object: `own` (who owns each player), `slot` (lineup slots), `k`
  (contracts), `dead` (dead cap), `log` (transactions, newest first), `board` (message board), `claims` (waiver claims),
  `trades`, `block` (trading block), `set` (league settings), `off` (offseason decisions), `au` (auction room), `dr`
  (draft room), `season`, `pk` (pick owners), `wprio` (waiver priority), `capX` (cap space traded in the app this
  season, by team), `bnote` (each team's "looking for" note on the trading block). A two-team trade is `{from, to, give, get}`; a three-team one adds `teams`, `legs` (one
  `{f, t, k}` per player, pick or cap amount) and `acc` (each other team's yes). Four keys stay on each device and are never
  shared: `n` (a save counter), `watch`, `seen`, `msgN`.
* **Changes, not copies.** Every save in the app is turned into a short list of operations (`assets/js/fx-sync.js`):
  `set` / `del` a value at a path, `push` onto an array (the board), `unshift` onto one (the newest-first log). The app
  sends them with the version of the league it last saw.
* **No silent overwrites.** The server keeps the last 2,000 changes. If a change touches something another team changed
  since the version the app last saw (the same free agent, the same auction lot, the same pick), it is refused (409) and
  that manager sees "X just changed that, try again". If it touches only other things, it is accepted and the app
  quietly reloads the league and re-applies its own later moves. Appends never collide: two board posts both land.
* **Live.** Accepted changes go out to every open app over a server-sent event stream within a second or two; pages
  redraw (held while you are typing in a box), the auction and draft rooms repaint in place, and you get a toast when you
  are outbid, win a player or go on the clock.
* **Clocks.** Every open app runs the room's clock on the **server's** time (the app measures the gap when it loads
  the league). When a lot's clock runs out, a team's nomination time runs out (60 s minimum) or a pick clock runs out,
  any open app makes the move; the others' identical attempts are refused as conflicts without a message, so it happens
  once.
* **The record.** Every accepted change is appended to `changes.jsonl` with the team, time and a label, shown as
  League activity on `#/app-net`; the server snapshots `league.json` and keeps 30 backups.

## The API (tools/app-server/server.js)

Plain Node, nothing to install: `node tools/app-server/server.js --port 8800 --dir league-data`. It also serves the
site, so `http://localhost:8800/#/app-net` is the app.

| Call | Who | What |
|---|---|---|
| `POST /api/setup {key, doc, teams, commish, name}` | commissioner | start the league (the setup key is printed when the server starts); returns a join code per team plus a commissioner code. Starting over also needs the commissioner signed in |
| `POST /api/join {code, pin, device}` | anyone with a code | returns a device key for that team |
| `GET /api/doc` | signed in | the league and its version |
| `POST /api/commit {base, ops, label, cid}` | signed in | a change made on version `base`: 200, 409 (conflict), 403 (settings by a manager), 400 (a bad path) |
| `POST /api/ticket`, `GET /api/events?since&ticket` | signed in | the live stream (a one-use, 60-second ticket, so the device key never goes in an address) |
| `GET /api/log`, `GET /api/who` | signed in | the activity log; who joined and who is online |
| `GET /api/me`, `POST /api/pin`, `POST /api/signout` | signed in | my device and team PIN; set or change the PIN; sign out this device or every device of my team |
| `GET /api/security`, `POST /api/reissue` | commissioner | every team's devices (no keys) and PIN status, the sign-in record; a new join code for a team (optionally signing its devices out and clearing its PIN) |

## Login safety in the prototype

* Join codes, device keys and PINs are stored **only as hashes** (SHA-256 for random codes and keys, scrypt with a salt
  for PINs): `access.json` never holds anything that signs anyone in.
* Device keys **expire** 60 days after their last use (a year at most).
* **Rate limits:** 8 failed join attempts per address in 15 minutes, 10 wrong PINs per team per hour, 200 failures on
  the whole server in 15 minutes.
* **Optional team PIN:** once a manager sets one, a leaked join code alone can't sign anyone in as that team.
* **The commissioner can reissue** any team's code (the old one stops at once) and sign out all that team's devices, or
  clear a forgotten PIN. A manager can sign out every device of their own team (a lost phone).
* **Sign-in record** (`signins.jsonl`): every join, failure, PIN change, new code and sign-out, with the address
  shortened (last part dropped) and the browser, shown to the commissioner.
* Paths in a change may only name plain keys and array positions (no `__proto__` and the like), a change is at most
  5,000 operations, and responses carry `X-Frame-Options: DENY`, `nosniff` and `no-referrer`. The data folder and
  `.git` are never served.
* Tested by `tools/test/check_shared.js` (three managers in three browsers) and the server-only checks it was built
  with.

## What is still prototype (needed before the league lives on it)

1. **Real sign-in.** Email link or Google sign-in instead of join codes, each account tied to a team by the
   commissioner; co-managers as extra accounts on one team. Needs an email-sending service or an OAuth app.
2. **HTTPS only**, with HSTS, from a host that terminates TLS (all of the options below do). Run the server with
   `--trust-proxy` behind it so the rate limits see real addresses, and set `--origin` to the site's address.
3. **The rules checked on the server.** Today the server trusts each app to follow the league rules (it only checks
   that settings are the commissioner's). A crafted request could, for example, move another team's player. The fix is
   to run the same rule code the app uses (`fx-core.js`, `fx-trade.js`, `engine.js`) on the server against each change:
   a team may only change its own lineup, add or drop for itself, send offers from itself, accept offers sent to it, vote
   once, bid within its budget.
4. **Secret max bids.** Each team's auction max bids (`au.mxT`) are in the shared league, so a manager who opens the
   browser's developer tools could read them. In production the server keeps them and runs the proxy bidding itself.
5. **Clocks that run with nobody online.** Auction lots, nominations, pick clocks and the league clock
   (`FX.runDue` in `fx-core.js`: waiver periods that ended, trade review windows that ended, offers nobody answered
   in `set.offerHours`) run today only while someone has the app open: on every app page and once a minute. A small
   timer on the server (or a scheduled job) should call the same code.
6. **Notifications.** Email or web push for a trade offer, being outbid, going on the clock, a waiver result. What the
   prototype has today: each manager can switch on browser alerts on a device (the Notifications panel; `FX.checkAlerts`
   in `fx-card.js`), which pop up what needs them while the app is open in a background tab, checked every 15 s and
   whenever a league update arrives. With the app closed nothing arrives: that needs the server to send web push
   (a service worker `push` handler plus VAPID keys) or email, built from the same list (`FX.notes`). The cheapest
   route is the one HQ already uses for the real league: phone push through ntfy topics (`.github/workflows/alerts.yml`,
   the Alerts page). The server would post each team's new notes to that team's topic. Anyone who knows a topic name
   can read it, so a private league would want ntfy's access tokens or its own ntfy server.
7. **Backups off the machine** (nightly copy of `league.json`, `changes.jsonl` and `access.json` to storage elsewhere)
   and a restore drill.

## Hosting options (decision for the league, not made here)

* **A small always-on server** (a basic virtual machine at any cloud provider, or a container host such as Fly.io,
  Render or Railway): runs `server.js` as it is, with a disk for `league-data`. The cheapest tiers of these cost a few
  dollars a month or less; check current pricing before choosing.
* **A managed database with sign-in built in** (Supabase, Firebase): sign-in and storage come ready-made, but the
  server's logic (conflict checks, rule checks, clocks) would move into their functions, which is a rewrite of
  `server.js`, not of the app.
* The site itself can stay on GitHub Pages; only the league server needs a host.

## Data feeds the app already uses

The app reads the same data files as the HQ site, rebuilt nightly by GitHub Actions: the NHL's public stats API
(players, game logs, standings, schedules), Daily Faceoff's starting goalies page, MoneyPuck's season summary files
(non-commercial use, credited "Data: MoneyPuck.com"), NHL EDGE tracking, and the Fantrax public API for the real league's
rosters, contracts and standings. Moving off Fantrax would mean a one-time import of the rosters and contracts at the
switch (the app's **Start from the real league** does exactly that from the latest build), after which the league
server, not Fantrax, is the record. Live scoring keeps coming from the NHL's API.

## A sensible way to switch

1. Try the shared league with two or three managers on a test server (this prototype).
2. Use it for one offseason event first: the auction or the prospect draft (the rooms work with nobody else's app), with
   Fantrax still the record for rosters.
3. Fix what that shows, add items 1 to 5 above, and run a full season in parallel with Fantrax before dropping it.
