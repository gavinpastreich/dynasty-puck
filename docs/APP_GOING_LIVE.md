# The fantasy app: from staging prototype to the league's home

> **Put away for now (2026-12-22).** The league is staying with Fantrax, so the app no longer shows on the staging site:
> no menu section, no search results, no scripts loaded, and an old link to one of its pages says so. Nothing was
> deleted. To bring it back: `node tools/app-server/apppage.js --show`, commit `index.html`, push the staging branch and
> redeploy. The league server (`tools/app-server/server.js`) and the app's tests still run it with the app on.
> A thing to fix first when it returns: a player nobody has touched in the app takes his owner and contract from HQ's
> data, so new Fantrax rosters would move him in the middle of a league (keep the starting rosters in the league itself).
> Also look at `tools/test/check_shared.js` then: its live-connection checks fail in some runs when another suite runs at
> the same time (on 2026-12-22 one run passed 146/146 and two others, one on the version before, did not).
> The auction room is separate and stays.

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
  season, by team), `bnote` (each team's "looking for" note on the trading block), `lus` (each week's locked lineups:
  `{week index: {at, t: {team: {player id: slot}}}}`, written only by the league clock). A two-team trade is `{from, to, give, get}`; a three-team one adds `teams`, `legs` (one
  `{f, t, k}` per player, pick or cap amount) and `acc` (each other team's yes). Either kind can carry `drop`
  (`{team: [player ids]}`): the players a team drops to make room if the deal goes through, each team's own choice (the
  proposer's when it sends the offer, the others' when they say yes), dropped onto waivers, with their dead cap, by the
  app that carries the deal out, in the trade's one log line and undo. Four keys stay on each device and are never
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
* **Clocks run on the server** (`tools/app-server/clock.js`). The server loads the app's own league code (`fx-core.js`,
  `fx-off.js`, `engine.js` and the data files) once, with no page, and runs it on a timer: every 30 seconds the league
  clock (`FX.runDue`: waiver periods that ended, trade review windows that closed, offers with no answer in
  `set.offerHours`), and every second while the auction or the draft is running, the rooms' own clocks (a lot closing,
  a team's nomination time running out, a pick at the buzzer or on auto-draft). What changed is saved like any
  manager's change, by the team `clock`, and shown as "🕐 League clock" in the activity log. So the league keeps
  moving with nobody online, and the apps stop running these clocks themselves (`/api/doc` says `clock: "server"`;
  `FX.clockHere()` in the app). The data files are read again when the nightly build changes them. With `--no-clock`
  the server leaves the clocks to the open apps, as the first version did (any open app makes the move on the server's
  time; the others' identical attempts are refused as conflicts without a message).
* **The rules, checked again on the server** (`tools/app-server/guard.js`). Every manager's change is compared, part by
  part, with the league before it, using the app's own rule functions (`FX.canAdd`, `FX.onWaivers`, `FX.tradeBlock`,
  `FX.canSlot`, the auction's `maxBid`, the draft pool). A manager may change only his own players (drop, add a free
  agent who isn't on waivers at the league's terms with room and cap space, set slots a player can play, IR only for an
  injured player), move other teams' players and picks only as a trade he is part of says when it goes through on his
  yes (and only when the league has no review window), drop another team's players only as the drops that team chose
  for a deal going through on his yes, make and take back only his own claims, offer trades only from
  his team and answer only those waiting for him, vote and post only as himself, nominate on his turn, bid as himself
  within his budget, pick on his own turn from the pool, and decide only his own players' offseason contracts. Contracts,
  dead cap, budgets, the waiver order, traded cap outside a trade and the log's history are never a manager's to edit.
  He can undo his own last change while nothing else has happened since. Anything else is refused (403) with the rule
  in words ("Not saved: Cale Makar is on Kalamazoo Kangaroo: only a trade they agree to can move him"); the app shows
  it and reloads the league. Refusals are in the sign-in record with the parts the change touched. The commissioner
  and the league clock are not checked. On whenever the server runs the clock (`--no-rules` turns it off).
* **Private max bids and queues.** With the server running the clock, each team's auction max bids and targets
  (`au.mxT`, `au.tgT`) and its draft queue (`dr.qT`) are sent only to that team: in `/api/doc`, in the live stream and
  its catch-up, and in the log (which says only that a private part changed). The server answers bids itself: right
  after any auction change, the best standing max on each lot bids (`FX.auProxy`), and the leader's own max answers in
  turn, so a max bid works with its owner offline and nobody else can read it. A pick at the buzzer takes the first
  prospect still in that team's (private) queue.
* **Private claims, notices and offers.** A team's waiver claims, its private notices (a claim put in or lost) and trade
  offers between other teams (pending, countered, declined, withdrawn or expired) reach the other managers only as
  stand-ins in the same place in the list (`{hid}`, a fingerprint with nothing in it), as on Fantrax. Once a deal is
  accepted the league sees it (for review or a vote). A change sent back with a stand-in in it gets the real item put
  back; changing part of a hidden item, or sending a made-up stand-in, is refused. When a deal is accepted the server
  closes every other open offer with one of its players or picks (the manager who accepted can't see them). The
  commissioner sees all of these, but not the max bids and queues. Other managers' log shows a private move only as
  "a private move".
* **Who is who comes from the server.** `/api/doc` says which team the device key belongs to and whether it is the
  commissioner's; the app takes that, never a flag stored in the browser. The label of each manager's move in the
  activity log is written by the server from the move itself, not taken from the app.
* **Offline.** A move made while the app can't reach the server (opened with no connection, or the connection dropped)
  is kept on the device, also across a reload, and sent when the server answers again, where it is checked like any
  move; the app says so when it happens. Someone else's move arriving doesn't wipe a half-written post or message.
* **Private messages between managers** (`#/app-msgs`, and a 💬 Message button on another team's page). A conversation
  belongs to its two teams only: it is kept in `dms.json`, outside the league document, so it is not in `/api/doc`,
  the log, the nightly feed or the commissioner's download, and the commissioner can't read it (as on Fantrax). The live
  stream tells only those two teams' open apps (an `event: dm`); the 💬 pill counts what's unread, a toast shows a
  message unless that conversation is open, and the sender sees "Seen" once it is read. With phone alerts on, a message
  buzzes the other team's phone (at most once a minute per conversation, the text as typed). Sent as plain text (shown
  as typed, never as markup); 1 to 1,000 characters, 20 a minute per team, the last 500 per conversation kept. Tested by
  `tools/test/check_dm.js` (39 checks, no browser) and a part of `check_shared.js` (two managers in two browsers).
* **Commissioner announcements.** The commissioner's 📌 Announce (League home's message board) posts to every team:
  pinned at the top of League home until unpinned, marked on the board, and a notification for every other team (a
  phone alert with alerts on, once). A manager can't post, pin, unpin or edit one (the server's rule check refuses it).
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
| `POST /api/commit {base, ops, label, cid}` | signed in | a change made on version `base`: 200, 409 (conflict, with `by`, `clock` for the league clock), 403 (against the league rules, with the rule in `error`), 400 (a bad path) |
| `POST /api/ticket`, `GET /api/events?since&ticket` | signed in | the live stream (a one-use, 60-second ticket, so the device key never goes in an address) |
| `GET /api/log`, `GET /api/who` | signed in | the activity log; who joined and who is online |
| `GET /api/status` | anyone | set up or not, the version, the server's time, `clock` (`server` or `clients`), `rules` (`server` or `apps`) and how many changes were checked and refused |
| `GET /api/me`, `POST /api/pin`, `POST /api/signout` | signed in | my device and team PIN; set or change the PIN; sign out this device or every device of my team |
| `GET /api/emails`, `POST /api/email/add {email, pin}`, `POST /api/email/remove {h}` | signed in | my team's sign-in addresses (masked); add one (a confirmation email goes out; the team's PIN too, if it has one); remove one |
| `POST /api/email/link {email}`, `POST /api/email/use {token, pin, device}` | anyone | email me a sign-in link (the same answer for any address); use a link from an email (confirms an address, or signs in like `join`) |
| `GET /api/devices`, `POST /api/device/out {h, passkeys, topic}` | signed in | my team's signed-in devices (no keys; where each signed in from, how many passkeys came with it); sign one out, and for a lost phone also remove the passkeys that came with it and move the team's phone alerts to a new topic |
| `GET /api/dms`, `GET /api/dm?with=T`, `POST /api/dm {to, t}`, `POST /api/dm/seen {with}` | signed in | private messages: my conversations and unread counts; one conversation and when the other team last read it; send one (1 to 1,000 characters, 20 a minute); mark one read |
| `GET /api/passkeys`, `POST /api/passkey/new {pin, label}`, `POST /api/passkey/add`, `POST /api/passkey/remove {h}` | signed in | my team's passkeys; add one on this device (the team's PIN too, if it has one); remove one |
| `POST /api/passkey/begin`, `POST /api/passkey/signin` | anyone with a passkey | a passkey sign-in: a one-use challenge, then the signed answer; returns a device key like `join` |
| `GET /api/security`, `POST /api/reissue` | commissioner | every team's devices (no keys) and PIN status, the sign-in record; a new join code for a team (optionally signing its devices out and clearing its PIN) |
| `GET /api/backups`, `POST /api/restore {key, file}` | commissioner (and the setup key to restore) | the server's backups, newest first, and the last restore; go back to one of them (the league as it was then under a version above every open app's, so each reloads it; codes, devices, passkeys and messages stay; the league as it is now is kept in the backups first; a running auction or draft starts paused) |
| `GET /api/feedkey`, `POST /api/feedkey {off}` | commissioner | is there a feed key, when it was made and last read; make a new one (shown once) or remove it |
| `GET /api/feed` | the feed key or the commissioner | rosters, contracts (seven seasons), lineup slots, picks, team caps, standings and each week's locked starters in Fantrax's snapshot shape, for the nightly data build (item 9 below) |

## Login safety in the prototype

* Join codes, device keys and PINs are stored **only as hashes** (SHA-256 for random codes and keys, scrypt with a salt
  for PINs): `access.json` never holds anything that signs anyone in. The setup key is kept in the clear only until the
  league is set up (the server prints it at each start until then); after that only its hash is kept, for starting the
  league over. A lost one: start the server once with `--new-setup-key`, which prints a fresh key that one time.
* Join codes are 10 characters, like `K7MPQ-R3XTA`, from 31 letters and digits with the look-alikes (0/O, 1/I/L)
  left out: about 50 bits, read out loud or typed on a phone without mix-ups. Case, spaces and the dash don't matter
  when typing one. Codes handed out before this format still work.
* Device keys **expire** 60 days after their last use (a year at most). A device signed out, or whose team got a new
  code with "sign out", loses its live stream at once (it can't keep watching the league).
* **Rate limits:** 20 unknown codes per address in 15 minutes and 200 on the whole server (a code is 48 random bits:
  guessing one is hopeless anyway); wrong PINs, the strict one, 5 per team from one address in 15 minutes and 10 per
  team an hour. A valid code is never held up by someone else's typos on the same home or office network. A wrong PIN
  says how many tries are left. Passkey and email-link sign-ins count only each place's own failures (nothing to
  guess there, so strangers' junk can't switch them off for everyone). An IPv6 /64 counts as one place (a home or a
  phone has a whole /64 to pick from). Behind `--trust-proxy` the address is the proxy's own entry in
  X-Forwarded-For (the last), never one the browser wrote ahead of it.
* **Other limits:** 40 signed-in devices a team (the least recently used signs out first), 6 live streams a device
  and 40 a team, the setup key read and checked before the rest of a setup is (a stranger's 20 MB is cut off at the
  key), 20,000 passkey sign-ins pending at once (when full, new ones wait; one already started is never pushed out).
  A request whose address can't be read is answered 400: nothing a request sends can stop the server.
* **Optional team PIN:** once a manager sets one, a leaked join code alone can't sign anyone in as that team.
* **Passkeys (December 2026):** a signed-in manager can add a passkey on the device (Face ID, a fingerprint, Windows
  Hello, a security key; synced passkeys follow the manager's other devices) and from then on press "Sign in with a
  passkey": no code, no PIN. The server (`tools/app-server/passkey.js`, plain Node) keeps each passkey's **public key
  only**, and at every sign-in checks a one-use challenge it handed out in the last 5 minutes, the page's origin and
  the passkey's site (a passkey made for the league's address can't be used from another site, so it can't be
  phished), that someone was at the device, the signature over the authenticator data and the client data, and that
  the signature counter moved forward (a counter that goes back means a copy of the key may exist: refused). ES256,
  RS256 and Ed25519 keys; attestation isn't asked for (any passkey the manager's device makes is fine for a league).
  Adding one asks for the team's PIN when it has one (a borrowed, signed-in phone can't quietly add its own), and a
  team's passkeys are listed with the device that added each, so a stranger's would stand out. "Sign out every
  device" and a new code with its devices signed out remove the team's passkeys. Passkeys need https (or localhost)
  and a site name, not a bare address like 192.168.1.5; with `--origin` set, only that site gets them. Tested by
  `tools/test/check_passkey.js` (a stand-in authenticator made with Node's crypto: 74 checks, every refusal tried) and
  in a real browser by `tools/test/check_shared.js` (Chromium's virtual authenticator).
* **Sign-in by email link (December 2026):** a signed-in manager adds an address and confirms it from the email; from
  then on "Email me a sign-in link" on the join page signs a new phone or computer in, no code needed (the team's PIN is
  still asked if it has one, so a forwarded email isn't enough). The server keeps **a hash of the address and a masked
  form** (`g•••@gmail.com`), never the address itself: a sign-in email goes to the address typed in, when its hash is on
  a team. Links work **once**, 15 minutes to sign in (a day to confirm), and are kept only as hashes. Asking for a link
  gets the same answer whether or not the address is on a team (nobody can probe which addresses are; the server's
  email counters are on the commissioner's security page, not its public status), at most 3 links an hour go to one
  address, and 10 asks per 15 minutes from one place. Addresses are plain ASCII (no control characters, nothing that
  lower-cases into another address). A link says what it is for (`k=c` confirm, `k=s` sign in) and the server refuses
  one used as the other. Anyone can make a link, so the app names a league server this device has never used and
  sends nothing to it (no PIN) until the manager says it's theirs, and asks before a link replaces this device's
  sign-in. An address nobody confirms comes off the team after a day. Adding an address asks for the team's PIN; an
  address belongs to one team; "Sign out every device" and a new code with sign-out remove the team's addresses. Sending
  is `tools/app-server/mail.js` (plain Node SMTP: TLS from the start on port 465, or STARTTLS; a password is never
  sent without TLS; no line breaks in addresses or the subject). Turn it on with `DP_SMTP` in the environment (it holds
  the mail password: never on the command line or in a file in the repository), `--mail-from`, `--site-url` (where the
  link opens the app) and `--public-url` (the server's own address, carried in the link: both come from the server's
  settings, never from a request, so a link can't be pointed at another site). Gmail: an app password and
  `smtps://you%40gmail.com:APP-PASSWORD@smtp.gmail.com:465`. Tested by `tools/test/check_maillink.js` (a stand-in mail
  server catches the emails: 58 checks, a browser opening a link included, and a link with a stranger's server in it).
* **Your team's devices:** the sign-in card lists every device signed in as the team (which browser, since when, last
  used, roughly where from, 🔑 when a passkey came with it), and any one of them can be signed out from another. For a
  **lost phone** the sign-out dialog also offers to remove the passkeys that came with it (made on it, or the one it
  signed in with) and to move the team's phone alerts to a new topic (the lost phone was subscribed to the old one;
  the team's other phones subscribe again). A new join code with sign-out turns the team's phone alerts off, and the
  dialog and the sign-in record say so. Once a device is signed out it forgets the team's private items (claims, offers,
  messages) and stops asking the server for them. With phone alerts on, the team's phone is told **at once
  when a new device signs in** as the team (which browser, a code or a passkey, from where), with what to do if it
  wasn't them.
* **The commissioner can reissue** any team's code (the old one stops at once) and sign out all that team's devices, or
  clear a forgotten PIN. A manager can sign out every device of their own team (a lost phone).
* **Sign-in record** (`signins.jsonl`): every join (with a code or a passkey), failure, PIN change, passkey added or
  removed, new code and sign-out, with the address
  shortened (last part dropped) and the browser, shown to the commissioner.
* Paths in a change may only name plain keys and array positions (no `__proto__` and the like), a change is at most
  5,000 operations, and responses carry `X-Frame-Options: DENY`, `nosniff` and `no-referrer`. The data folder is never
  served (checked by its real name, so a link or another letter case can't reach it), nor any hidden file or folder
  (`.git`, `.env`). Even so, keep `--dir` outside the site folder in production. Team names typed into a request are
  looked up safely (`constructor` is no team), and what a server sends is drawn as text: numbers as numbers, links only
  to https or ntfy.
* **Security review (2026-12-13):** an independent review of sign-in, devices, messages and the app's drawing of what
  the server sends found ten problems (one request could stop the server; a made-up email link could point a new
  device at someone else's server and ask for the PIN there; the data folder could be downloaded when `--dir` was a
  link into the site; and seven smaller ones). All ten are fixed and each is tried again by
  `tools/test/check_hardening.js` (42 checks, which fail on the code before the fixes) and
  `tools/test/check_maillink.js`.
* **Rule-check audit (2026-12-13):** an independent audit of the server's rule check (`tools/app-server/guard.js`)
  tried hand-made changes a manager's browser could send instead of the app's own, and found 28 that got through:
  removing another team's dead cap, taking another team's player or pick inside an offer to someone else, changing
  contracts, capX or the review window, writing trade lines in the log or posts under the league's name, bidding
  below the minimum or for another team, an auction or draft clock moved, a pick made before the clock had run, an
  undo of a trade, pick or bid, floods of posts, claims or log lines, and duplicate ids. All 28 are fixed. The guard
  now replays what the change claims happened (the trades it completes and the pick it makes) in the server's copy
  of the app, and judges the rest of the change against that replay: players, contracts, dead cap, waivers, cap and
  rosters, the log, the board, the auction and the draft. The commit route also refuses (400) any key named
  `__proto__`, `constructor` or `prototype` anywhere in a change, a manager's change to what each device keeps for
  itself (`n`, `watch`, `seen`, `msgN`), and (413) a manager's change over 1.5 MB. The app's own trade check
  (`FX.tradeStale`) refuses an offer that moves anything to or from a team outside the deal. Every finding is replayed
  by `tools/test/check_guard.js` (one script per finding in `tools/test/guard/`, each on its own test server; a
  script passes only when the change is refused for the right reason, and the honest version of the same move is
  still accepted).
* **Soak test (2026-12-13):** `tools/test/check_soak.js` has a bot for every team make thousands of ordinary moves
  the way the app makes them (lineups, adds, drops, claims, offers with players, picks and cap space, accepts with
  drops, declines, back-outs, league votes, posts, replies, reactions; `--offseason`: nominations, bids, max bids and
  targets in the auction, then picks, queues and auto-draft in the prospect draft) against a real server whose clock
  runs waivers, reviews and offer expiry on short periods. Every move is one the app's own check allows, so a refusal
  is a false refusal, unless the clock changed the league between that manager's read and save (counted as a race:
  the server is right to refuse, the app shows why and reloads). It found three bugs, all fixed: (1) adding a player
  when the bench was full put a fourth player on it, which the server refused; he now goes into an open lineup spot
  he can play, or the add says why it can't be made; (2) a manager's league-log line sent while the clock was adding
  its own cut the clock's lines off the end of the log (the sync layer sent the app's own log length as the cut; it now
  cuts only when the app's log was full); (3) an opening bid was held to the max bid before rounding to $0.1M, so a
  $1.25M max could open at $1.3M. After the fixes, three runs of 3,000 in-season moves (about 2,500 saves each; one
  race, a vote cast as the clock closed that trade's review) and an offseason run (76 players sold, all 42 picks) saved
  every other move. A save (read, the app's move, the server's check) takes about 60 ms (median) on a league whose log
  (400 lines) and board (300 posts) are full, under 0.5 s at most. With every team's phone and email alerts on
  (`--alerts`: the server works out all 14 bells after each change), 2,000 moves were all saved, 1,078 pushes and 337
  emails went out (24 to each address, the daily cap) and a save took about 115 ms (median), 0.33 s at most.
* **Monkey test (2026-12-13):** `tools/test/check_monkey.js` clicks, types, picks options and answers dialogs at
  random on every app page in a real browser (desktop and phone width, 2,500 steps each), and records any script error
  with the steps that led to it and any page wider than the screen (`--hq` does the same over the HQ site's pages).
  The app's pages threw no script error and none was wider than a phone. It found one silent failure: the Shared league
  page's forms let the browser's own address check block a submit with no message when it couldn't point at the field
  (Start the shared league did nothing). The forms now use the app's own checks, whose messages show in the page, and
  a server address typed without `https://` (or `http://` for localhost) gets it added. The same run over the HQ site (`--hq`, 2,000 steps
  at each width) found no script error and no page wider than the screen.
* Tested by `tools/test/check_shared.js` (three managers in three browsers; it also checks that no ordinary move was
  refused by the rule check, a flag changed in the browser, a move made offline, a draft surviving a redraw) and
  `tools/test/check_server.js` (no browser: the server's clocks, 30-odd attempts to break the rules through the API,
  private max bids, claims, notices and offers in the document, the stream and the log, the proxy bid, offers closed
  by the server, the server's own labels, sign-out cutting the stream and the PIN limits).

## What is still prototype (needed before the league lives on it)

1. **Real sign-in: built (December 2026)**, see above: join codes (with an optional team PIN) for a manager's first
   device, then passkeys or email links. What's left is a mail account for the league's sign-in emails (an app password
   on a league Gmail, or any SMTP service) set on the host. Co-managers already work: each adds their own address or
   passkey to the same team.
2. **HTTPS only**, with HSTS, from a host that terminates TLS (all of the options below do). Run the server with
   `--trust-proxy` behind it so the rate limits see real addresses, and set `--origin` to the site's address.
3. **The rules checked on the server: built (December 2026)**, see above. What a production version would still add:
   a review by someone outside the league (an independent audit of the rule check was done and its 28 findings fixed,
   see above), and the same checks for the commissioner's own moves where the league wants them (today the
   commissioner is trusted, as in Fantrax).
4. **Secret max bids: built (December 2026)**, see above.
5. **Clocks that run with nobody online: built (December 2026)**, see above. In production the server needs to stay up
   (an always-on host, below): the clocks are only as reliable as the machine running them.
6. **Notifications: built for phones (December 2026).** Each manager can switch on browser alerts on a device (the
   Notifications panel; `FX.checkAlerts` in `fx-card.js`), which pop up what needs them while the app is open in a
   background tab. With the app closed, the league server sends phone push through ntfy (the free app HQ's Alerts page
   already uses for the real league): run it with `--ntfy https://ntfy.sh` (or the league's own ntfy server, with
   `--ntfy-token` if publishing needs one, and `--site-url` for where a tapped alert opens). A team turns alerts on in
   the Shared league page (#/app-net): the server makes it a random topic, and after every change works out that team's
   bell (`FX.notes`, run in the clock's copy of the app on the league as that team's app sees it, so nothing private of
   another team) and sends what is new: trade offers and answers, reviews and votes, outbid, your turn in the auction or
   draft, waiver results, lineup problems, replies, the commissioner's notes. A team's own moves don't buzz its own
   phone. Signing out every device of a team (or the commissioner's new code with sign-out) stops its alerts, and a team
   can ask for a new topic. Tested in `tools/test/check_server.js` against a stand-in ntfy server.

   **What gets sent, and alerts by email (2026-12-13).** Under *What gets sent* each team ticks which kinds reach its
   phone and which its email: trades (offers, answers, reviews, votes), lineup (problems, injured starters, starters
   with no games, near graduation), auction, prospect draft, waivers, league news (the commissioner's notes and
   announcements, polls, replies) and private messages. A new device signing in as the team always alerts. A manager
   who doesn't want the ntfy app turns on **Email me alerts** for one of the team's confirmed sign-in emails (typing
   the address again: the server keeps only a hash of a sign-in address, so for alerts it keeps the address itself,
   until they're stopped or the address is removed). Emails go out in batches so a busy night isn't a flood: what
   needs the team at most every 10 minutes, news (answers, results) at most hourly and after a quarter of an hour, 24
   emails a team a day; a turn that passed or an offer that was withdrawn before its email goes is left out, and so is a
   private message already read in the app. A batch the mail server refuses goes again a gap later. A new device
   signing in is emailed at once, but one such email per gap at most: more sign-ins in between go in the team's next
   alert email, so someone using a leaked code can't flood the inbox or use up the league's mail account. It uses the
   same mail account as the sign-in emails (an independent review of this part found six problems, all fixed and
   tested, December 2026). Tested in
   `check_server.js` against a stand-in mail server. What production would still add: a topic is a secret only by
   obscurity (anyone who learns it can read the alerts), so a private league would run its own ntfy server with access
   control (iPhone push from a self-hosted ntfy server goes through ntfy.sh's relay, see ntfy's docs). Or the browser's
   own notifications, below, which need neither.

   **Notifications on the device itself, no app to install (Web Push, 2026-12-13).** On the Shared league page each
   phone or computer can turn on 🔔 *Notifications on this device*: the browser subscribes with its own push service
   (Chrome and Android: Google; Firefox: Mozilla; Safari on a Mac, and on an iPhone or iPad the app added to the home
   screen: Apple) and the league server sends that device what needs the team, with the same *What gets sent* choices
   as the 📲 phone column. Each message is encrypted for that one device (RFC 8291) and signed with the server's own key
   (RFC 8292, VAPID; made once and kept in `access.json`), in `tools/app-server/webpush.js` with Node's crypto only. A
   small helper, `assets/push-sw.js`, shows them and opens the right page on a tap; it has a scope of its own
   (`assets/push/`, no pages), so it never touches the offline copy (`sw.js`) or the server's `/api`. Unlike an ntfy
   topic, nobody else can read them. A device's notifications belong to its sign-in: signing the device out ends them,
   and a subscription the push service says is gone (404/410) is forgotten. The server writes only to the browsers'
   push services (a signed-in device can't point it at any other address; `--push-hosts` adds one, for a test or a
   league's own). On whenever the league clock runs; `--no-web-push` turns it off, and `--vapid-subject
   mailto:you@example.com` names the sender to the push services (default: the site's https address). Tested in
   `tools/test/check_webpush.js`: the RFC's worked example byte for byte, then the server against a stand-in push service
   that checks each request's signature and headers and decrypts the message with the device's key (tests, messages,
   announcements, a new device signing in, the choices, a team's own moves, 410, sign-out, a restart), then a browser
   that turns them on and shows one. Not tested here: the real push services (no route to them from the test machine)
   and a real phone; the first real check is a manager's *Send a test*. An independent security review (same day) found
   nothing serious and eight smaller things, all fixed and tested: at most 3 alerts at once and 6 a minute per team (ntfy
   too; the rest fold into "N more in the app", so twenty trade offers in a row don't buzz twenty times on every device);
   tests and subscribe calls limited per device sign-in; a push address already on the server moves to another team only
   with its own keys; each sign-in alert has its own tag (a later one can't replace it); leaving the league ends the
   browser's subscription even when the server doesn't answer; `access.json` and `dms.json` are written owner-only
   (0600); and only the push services' own push-address paths are allowed (not, say, Apple's app-push API).

   **The watch list alerts too (2026-12-13).** A manager's ☆ stars used to live only on one device. In a shared league the
   league server now keeps each team's watch list (in `access.json`, never in the league file anyone downloads: no other
   team sees who you watch), so the team's other devices get the same stars, and when another team drops a watched player
   the team hears about it: a ⭐ note in the bell (on waivers: put in a claim; else a free agent: add him) that opens
   Players on *My watch list*; and when another team puts a watched player on its trading block, a ⭐ note that opens a
   trade offer to that team asking for him. Both go to the phone, device and email with the other alerts (their own
   *Watch list* row in *What gets sent*). It counts drops from the last 3 days of players still unsigned, and block marks
   from the last 7 days; starring a player who is already on waivers or a block doesn't buzz for it. `GET /api/watch` gives the team's
   list, `POST /api/watch {add, del}` changes it (at most 300 players). A device's own stars join the team's list the
   first time it connects, and a star that couldn't be sent is merged at the next connection. Tested in
   `check_server.js` (privacy, the alert, the choice to mute it, the cap) and `tools/test/check_watch.js` (two devices of
   one team in browsers, a third team dropping the player).

   **NHL call-ups, send-downs and trades (2026-12-13).** The nightly NHL roster-moves file (`data/nhlmoves.js`, from
   `tools/research/nhl_moves.py`) now reaches the bell: when one of your players, in any slot, is added to an NHL roster
   (called up, claimed or signed), taken off one (sent down, waived or released) or moves between NHL teams, a 🚌 note
   says so, with "(in your lineup)" or "(in your minors)", and opens News on the NHL moves; a watched player's move gets
   the same note, marked "(on your watch list)". Moves from the last 3 days count. The server reads the file with the
   other data (it re-reads it when the nightly build changes it) and checks every 5 minutes, so the buzz goes out
   within minutes of the build: your players' moves under *Lineup* in *What gets sent*, a watched player's under
   *Watch list*. Tested in `check_server.js`.
7. **Backups off the machine: built (December 2026).** The server keeps its last 30 backups in `league-data/backups/`
   (on setup, every 200 changes and once a day when the league changed), and `--backup-cmd '<command>'` runs after each
   one with `DP_BACKUP` set to the new file, to copy it elsewhere (for example `rclone copy "$DP_BACKUP" remote:dp` or
   `aws s3 cp "$DP_BACKUP" s3://bucket/`; whether the last copy worked shows on the commissioner's Shared league page).
   The commissioner can also download a copy of the league at any time and start a new server from it (Start the
   league over: from a downloaded copy; every team gets a new code). Other teams' max bids and draft queues aren't in
   the download.

   **Watch list and alerts, 13th usability test (2026-12-13).** The app's star (`data-fxwatch`) no longer also answers
   the HQ Prospect Radar's watchlist handler: both toggled on the same tap, so when the two lists disagreed the button and
   the message showed the opposite of what happened. News on the watch list (and free agents) now lists league moves
   too: a watched player dropped by another team in the last 14 days (on waivers or a free agent, with a link to claim or
   add him) and a watched player on another team's trading block (with a link that opens a trade for him). A trade link
   with `?get=` puts that player first and the summary says "You get X. Now tick what you give". The bell's "alerts"
   link opens the alert settings (`#/app-net?go=alerts`), which now say they are team-wide and say so when nothing is being sent yet;
   a watched player's drop is under "Needs you"; "Rats's" is "Rats'"; the pop-up toggle says
   what it does on a phone; option toggles are 40px tall on touch screens.

   **Player card buttons and alert links, 14th usability test (2026-12-13).** The card's "+ Add", "Put in a claim" and
   "Drop" did nothing: they closed the card first, and the card's own history step (`history.back()`) then closed the
   dialog that had just opened. They now open the dialog in the card's place, and `ui.closeModal` marks its own Back
   (`ui.selfBack`) so a dialog opened right after another one gets its own history entry instead of being closed by it.
   Stars stay in step: `FX.watchToggle` updates every star for that player on screen (card and Players rows) and says
   what it did. News's and the bell's "put in a claim" / "add him" open that player's dialog on Players
   (`#/app-players?add=<id>`, taken off the address once used), and once the team's claim is in they say so and the bell
   stops counting it as needing you (`FX.freeAct`). A player dropped in the last three days and still free comes first in
   News (it sat under the day's injury notes). NHL moves in News use club names, as the bell does. A trade opened from a
   trading block note (`?get=`) says at the top whom it asks for (on a phone that side is far below), and the full deal
   is summed up by the Send offer button. Checked by `check_app.js` (m14). Later the same day the add/claim dialog got
   shorter on a phone: the WAR definition and the drop and dead-cap rules fold into "About WAR, drops and dead cap"
   below the list, so the first drop choice shows on the first screen (it started 759px down at 390px wide, now 607px).

   **Going back to a backup (restore drill, 2026-12-13).** A drill on a test league found two problems: copying a
   backup over `league.json` by hand is undone at the next start (the server plays `changes.jsonl` over
   `league.json`, so every later move came back), and an open app that was ahead of the restored league got no
   signal to reload it. And a server backup file was refused when setting up a new server, because the page only took
   the commissioner's download. Now:
   * **From the app:** 💾 Backups → *Go back to an earlier copy* (commissioner, plus the setup key) lists the server's
     backups by time. Going back to one gives the league a version number above every open app's, so each app
     reloads it by itself. Codes, devices, passkeys, PINs, phone alerts and messages are not part of the league and
     stay as they were, so nobody signs in again. The league as it was goes into the backups first (marked "just
     before a restore"), so a restore can itself be undone. A running auction or draft starts paused, and the board
     says what happened.
   * **With the server stopped** (`league.json` won't read, or nobody can open the app):
     `node tools/app-server/server.js --dir league-data --restore latest` (or a file name from the backups list, or
     the path to a copy kept elsewhere), then start the server as usual. It refuses while a server is running on the
     port. A `league.json` that won't read is kept as `backups/league-unreadable-….json.bad`.
   * **A new machine:** start a new server, and on its Shared league page set the league up from *a saved copy of
     the league*: the commissioner's download or any file from the old server's backups (what `--backup-cmd` copied
     off the machine). Every team gets a new code (the old codes were on the lost machine).
   * Tested by `tools/test/check_restore.js` (34 checks: refusals, live reload, a restart after a restore, `--restore`
     from a backup, a download and a broken `league.json`) and part of `check_shared.js` (the commissioner restores in
     the browser while another manager's app is open; a new server set up from a backup file).

   What production would still add: run the drill on a schedule (for example monthly, on a copy of the real data),
   and decide whether `access.json` (codes and device keys, hashed) should go off the machine too, so a new machine
   could keep the old codes. It isn't copied now, because those hashes are better kept on one machine.
8. **The season handover: built (December 2026).** At the bottom of the
   Offseason Center the commissioner freezes next season's opening rosters once the offseason is over: every team's
   players and contracts as the offseason leaves them (contracts that run on, the contract decisions, the auction's
   signings with the hometown discount, the drafted prospects in the minors), its dead cap, and who holds each pick
   still to come (`s.roll`; managers can't change it, the server refuses it). The card lists what is still open first
   (decisions not closed, the auction or the draft not finished, a team over the cap or the roster limit), flags any
   team whose roster changed after the freeze, and everyone can download the frozen rosters as one CSV for the contract
   sheet (contract codes BID, RFA1, ELC1, MNR; a season after a deal ends reads RFA or UFA by the age rule). When the
   site's data moves to that season (`DP.E.YEARS[0]`), the commissioner starts it: owners, contracts and dead cap from
   the frozen rosters, the minors for MNR contracts and the best players by projected value in the lineup, the
   standings and the prospect draft kept in the league's history (`s.hist`, "Past seasons"), this season's moves,
   trades, claims and the offseason rooms cleared; settings, the board and next season's schedule stay. A drafted
   prospect is found by name in the new data; anyone not found is listed on the board for the commissioner to add.
   The playoffs are scored by the app too (`FX.ownPlayoffs`): seeds from the regular season's standings (division
   winners 1-2), each round from the lineups the app locked that week, a tied matchup to the higher seed; the bracket
   replaces "if the playoffs started today" on Standings once the regular season ends, each playoff matchup has its
   own page, and the champion goes into the history with the standings. If the commissioner saved a schedule for the new season with
   the schedule maker, the season plays it: every matchup, standings and projection page reads it instead of the
   data's (Fantrax's) schedule (`FX.useSched`; the data's comes back for a league without one). The new season's own
   data (the NHL schedule, stats and players) arrives with the nightly build as for HQ.

9. **The nightly build reads the league from the league server: built (December 2026).** Today the build takes every
   team's roster, contracts, lineup slots, picks, cap and the standings from Fantrax (`tools/fantrax_api.py`). The
   league server hands out the same snapshot (`GET /api/feed`, `tools/app-server/feed.js`) with what only the app
   knows added: each contract's seven seasons (the app is the contract sheet, so the build takes the years from it
   instead of the sheet) and the starters each week locked (the HQ scoreboard and weekly history score those instead of
   Fantrax's period lineups). Nothing private is in it (no max bids, queues, claims, offers or messages). The feed takes
   its own key, read-only, which the commissioner makes on the Shared league page (shown once, stored as a hash; a new
   one replaces it); the commissioner's own sign-in reads it too. To switch: add the key as the repository secret
   `DP_LEAGUE_KEY` and the server's https address as the variable `DP_LEAGUE_SERVER`; the nightly build and the live
   scoreboard (`refresh-data.yml`, `live-score.yml`) then read the server, and HQ's in-browser Fantrax sync turns itself
   off (`league.fantrax.source`). Unset, nothing changes. The build refuses a feed that isn't a whole league (fewer
   than 100 rostered players, a player on a team that doesn't exist, contract years that aren't seven seasons) and
   keeps the last good snapshot, as it does when Fantrax is down. Checked (December 2026): a fresh league's feed equals
   the Fantrax snapshot exactly (all 624 rostered players' owner, contract, salary and slot; every team's cap; the
   standings; all 126 future picks); a full build from a test league with a player moved, a contract changed, a slot
   changed and a player dropped differs from the Fantrax build in exactly those four players (values, standings, caps
   and picks unchanged), and the week-11 scoreboard from the server's locked lineups equals the Fantrax one for all 14
   teams. Not carried: the bench and minors at each lock (the server keeps only the starters), so HQ's "lineup regrets"
   has nothing for weeks played on the app; HQ counts a starter dropped mid-week for the whole week, as it does with
   Fantrax's lineups (the app's own matchup pages count him through the day of the move). Tests:
   `tools/test/check_server.js` (feed and key) and `tools/test/check_fantrax.py` (reading and refusing feeds).

## Hosting options (decision for the league, not made here)

* **A small always-on server** (a basic virtual machine at any cloud provider, or a container host such as Fly.io,
  Render or Railway): runs `server.js` as it is, with a disk for `league-data`. The cheapest tiers of these cost a few
  dollars a month or less; check current pricing before choosing.
* **A managed database with sign-in built in** (Supabase, Firebase): sign-in and storage come ready-made, but the
  server's logic (conflict checks, rule checks, clocks) would move into their functions, which is a rewrite of
  `server.js`, not of the app.
* The site itself can stay on GitHub Pages; only the league server needs a host.

### Run it on a host (the container image, December 2026)

`tools/app-server/Dockerfile` packs the league server with the app, so any host that runs containers (all of the
"small always-on server" options above) runs it from this repository with no other setup:

    docker build -f tools/app-server/Dockerfile -t dynasty-puck-league .
    docker run -d --name league -p 8800:8800 -v dp-league:/league dynasty-puck-league
    docker logs league     # the commissioner's setup key, until the league is set up

* **The league** (league.json, join codes, devices, messages, backups) is on the `/league` volume: give it the host's
  persistent disk. A new image or a restart keeps it.
* **The data stays current by itself.** `container-start.sh` fetches the `data` folder from the repository's `main`
  branch (only that folder, a shallow copy) at start and every hour after, and puts the changed files in place all at
  once; the league clock reads them again when they change, so each week is scored with the nightly game logs. If the
  repository can't be reached the server keeps the copy it has. `DP_DATA_REPO`, `DP_DATA_BRANCH` and
  `DP_DATA_EVERY_MIN` (0: never) change this.
* **The app's code is the image's.** A new version of the app is a new image (container hosts rebuild on a push).
* **Settings come from the environment**, as a host's settings page sets them: `DP_ORIGIN` (the site's address),
  `DP_TRUST_PROXY=1` behind the host's HTTPS front, `DP_NTFY` / `DP_NTFY_TOKEN` / `DP_SITE_URL` for phone alerts,
  `DP_SMTP` / `DP_MAIL_FROM` / `DP_PUBLIC_URL` for sign-in and alert emails, `DP_BACKUP_CMD` to copy each backup off
  the machine. Anything after the image name goes to `server.js` (`--new-setup-key`; with the server stopped,
  `docker run --rm -v dp-league:/league dynasty-puck-league --restore latest`).
* It runs as an ordinary user (not root), stops cleanly (the league is saved on the host's stop signal), and has a
  health check on `/api/status`.

Tested by building and running the image with `tools/test/check_container.js` (17 checks; needs Docker; 2026-12-13):
it starts with the clock and rule check on the server, fetches the data and on the next fetch changes nothing, a
league set up and changed in it is there after a restart (and the devices still signed in), a restart takes about a
second, `--restore latest` works on the same volume, and it serves the app and its data but not the league's own
files. With the repository unreachable it starts and serves the data it was built with.

## Data feeds the app already uses

The app reads the same data files as the HQ site, rebuilt nightly by GitHub Actions: the NHL's public stats API
(players, game logs, standings, schedules), Daily Faceoff's starting goalies page, MoneyPuck's season summary files
(non-commercial use, credited "Data: MoneyPuck.com"), NHL EDGE tracking, and the Fantrax public API for the real league's
rosters, contracts and standings. Moving off Fantrax would mean a one-time import of the rosters and contracts at the
switch (the app's **Start from the real league** does exactly that from the latest build), after which the league
server, not Fantrax, is the record. Live scoring keeps coming from the NHL's API.

**The app keeps score itself (December 2026).** At each weekly lock the league clock keeps every team's starters
(`lus`, `FX.lockLineups` in `assets/js/fx-score.js`; the server runs it within a second of the lock), and the week is
scored from the nightly NHL game logs (`data/gl/<NHL team>.js`): every game a locked starter plays that week, Pt-D from
D slots only, goalie games toward the minimum, GAA and SV% from the week's goals, shots and minutes, matchups decided by
the same `E.catResults` as the standings. The Matchup page shows it for weeks the app locked, and Standings has the
table with the app keeping score (Fantrax's official records for the weeks before). `tools/test/check_appscore.js`
scores Fantrax's real locked lineups for every finished week this way: on weeks 1-10 the totals equal the live
scoreboard's in all 2,100 team-week counting categories and all 1,050 category results, and the matchup records equal
Fantrax's official ones in 68 of 70 (the other 2 are near-ties in one category; Cor is counted from the NHL
play-by-play, `tools/pbp_cor.py`, which comes within a few shot attempts of Fantrax's own count; once the app is the
record, its Cor is the league's Cor). What production would add: the week in
progress scored from the live feed between nightly builds (the live scoreboard already reads it), stat corrections
after a week ends (the nightly game log re-reads recent days). A locked starter dropped, traded or moved by the
commissioner mid-week counts through the day of the move (Eastern time) and not after, and doesn't count for a team
that gets him until the next lock; a reversed or undone move doesn't count. It's read from the transaction log while the
week is on and kept with the week's lineups at the next lock (`lus[w].out`), since the log keeps only the latest 400
moves. The Matchup card lists each starter's line for the week, with the day any of them left.

## A sensible way to switch

1. Try the shared league with two or three managers on a test server (this prototype).
2. Use it for one offseason event first: the auction or the prospect draft (the rooms work with nobody else's app), with
   Fantrax still the record for rosters.
3. Fix what that shows, add items 1 and 2 above (and the production extras listed under 3, 6 and 7), choose a host,
   point the nightly build at the league server (item 9: one secret and one variable), and
   run a full season in parallel with Fantrax before dropping it.
