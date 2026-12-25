# The draft room

A live room for the league's prospect draft: the team on the clock picks, everybody sees it within a second. **A first working version
is built (December 25, 2026) and is not on the live site.** It is a try-out until the league has answered the questions below.

## Try it

**Alone, without a server.** Open `#/draft-room` behind the site's address. From then on this device also has it in the menu under Prospects, in the search and on the Draft Center's **Draft day** tab. Pick your team and start: 13 computer
teams draft against you, in today's order with its traded picks, from the players nobody has. It stays on this device, a reload
goes on where you were, and "Skip to my pick" saves the waiting. In practice you can also do what the commissioner can (menu **More**).

**With a server, on one computer.**

```
node tools/auction-server/server.js --room draft --site
```

It prints an address (port 8811 unless `--port` says otherwise) and a **setup key**. Open `<address>/#/draft-room`, then "For the commissioner: set the league's draft up": type the key and
choose the rules. You get a password for each team, shown once, and a link to send. Tick "A try-out" to have the computer pick for teams nobody is signed in to.
Everything is kept in the folder `draft-data` (`--dir` for another one).

**With the auction's passwords.** Add `--passwords-from <the auction's folder>` to the line above (or set `AUCTION_PASSWORDS_FROM`). The setup form then offers
"The ones the teams have in the auction". Only the scrambled form of each password (its hash) is copied, once, at that moment; nothing is printed or shown, and the auction's folder is only read.
A team the auction doesn't have gets a new password, shown once.

- **A password changed later** counts in the room it was changed in, and only there: the draft and the auction don't follow each other. The page says so where a password is changed.
- Signing out, or a new password from the commissioner (menu **More**, "Teams and passwords"), never touches the other room either.

**For the league**: the same as the auction's hosting (docs/AUCTION_ROOM.md "Hosting"), as a second service with its own folder, port and name, for example
`draft.<domain>`, started with `--room draft`. The files in `tools/auction-server/deploy` don't have that second service yet.

## Who sees it: one setting

Like the auction room, it stays quiet until the league is told: `draftRoom` in `config/league.json`.

| Value | What it does |
| --- | --- |
| `"link"` (now) | Not in the menu, the search, the news or on any page. Whoever opens a link to it (`#/draft-room`, or the one the commissioner sends) gets in, and from then on has it in the menu on that device. On staging everybody sees it |
| `"menu"` | In everybody's menu under Prospects, right after the Draft Center |

It takes effect with the next build of the data (a change on GitHub starts one). Nothing else has to be changed, and without the setting it is quiet.

## How to bring it in

The room is kept apart from the site as a patch, `docs/wip/after-the-switch.patch`, together with the team badges (Team colors page), so that nothing
half tested goes live on December 26. It is made against the staging commit named in the file's first line.

1. In a clean checkout of staging: `git apply --3way docs/wip/after-the-switch.patch`, then delete the patch. If staging has moved on, conflicts are most
   likely in `assets/js/app.js` (the menu), `tools/auction-server/alerts.js` and at the end of `docs/BUILD_NOTES.md`. Staging's newer behavior stays, the
   additions are kept.
2. The data doesn't need a build first: without `draftRoom` in it the room is quiet, and no team has a badge until one is in the settings.
3. Run the checks below, commit, and look at the menu of a device that has never opened the room: it isn't there.

## What was tested (December 25, 2026)

On that commit, with Chromium only: the rules, the server and the messages by script; the page on a phone (390 and 360 wide), on a laptop and on a TV, in light, dark and the four color schemes for people who tell colors apart less easily;
a practice draft played to the end on a phone; and a draft as the commissioner on a real server, with the passwords, a trade of picks in the middle, a pick taken back, a skipped team that picked in round 3, a pause, the server killed
and started again, and the results file. That file was compared with a count kept apart, straight from the league's list of picks: all 42 picks, their teams and players agree, and nobody was taken twice.
The rehearsal with 15 browsers and 42 picks passed too (a change was on half of the other screens after 0.4 seconds and on the slowest after 1.6, all of them on one machine), and so did the auction's own checks: the server is shared.

## What is built

| Part | Where |
| --- | --- |
| The rules: order with traded picks, one pick at a time, skipped picks made later, undo, trades, pause, a clock or none, queues, the history | `assets/js/draft-core.js` (`window.DPD`; no clock or chance of its own, so the records rebuild a draft exactly) |
| The server: sign-in, crash safety, backups, live updates | `tools/auction-server/server.js --room draft`; without the flag it is the auction, as before |
| Messages with the page closed | `tools/auction-server/draft-alerts.js`: what is said and when. Sending it is the auction's `alerts.js` |
| The bell: sound, notification, email, quiet hours | `assets/js/pages-draftbell.js` |
| The page: practice, the league's draft, the board, the TV | `assets/js/pages-draftroom.js` |
| Tests | `tools/test/check_draft_core.js`, `check_draft_server.js`, `check_draft_alerts.js`, `draftroom_check.js`, and the rehearsal `draft_drill.js` (15 browsers, 3 rounds) |

What a manager sees: who is on the clock and how many picks until theirs; the players with search, position and sorting; a queue; their picks; the history with a
chat; the board. When it is their turn: "You're on the clock", a Pick button beside every player, and the first of the queue one press away. A pick asks once more.
On other pages of the site a message says it is their turn, and the browser tab says "Your pick".

**Your turn, with the page closed.** Behind the bell each manager switches on, for their own team, a notification on this device, an email (after a code), or both; and a sound for while the page is open
(off until it is switched on, on that device only). What is sent:

- one message when the team comes on the clock, and one when its pick was made by its queue, skipped, or changed by the commissioner;
- one more if it is still up after an hour. The commissioner can change the hour or switch it off (More, "Time per pick and rules"), a manager can switch it off for their team;
- when another team takes somebody from its queue, only if the team asks for that;
- nothing at night, if the team sets hours. What still matters then comes in the morning.

A newer message about the same pick takes the place of the older one on the phone. The commissioner sees under "Teams and passwords" who is here and who would hear it with the page closed, not where.
The server sends email only with the mail settings the auction has (`AUCTION_SMTP`, docs/AUCTION_ROOM.md), and `--no-alerts` switches all of it off.

**After an outage** the room says from when to when it was away and that nobody lost a turn. Without a clock the same team is simply still up. With a clock the draft is paused with the time
that was left when it went away, and the commissioner lets it go on, as in the auction.

**Refused moves** (More, for the commissioner): what somebody tried, when, and the reason they were given. Changes to a private queue are never on it.

**Results** (More, or the end of the draft): round, pick, team and player, in the order somebody types them in on Fantrax, to copy or as a file; also as text for the chat, as a longer file, and the history.
Nothing is sent to Fantrax. Who follows on the **Draft day** tab and is signed in to the room finds "Take over the picks from the draft room" there: the room's order, trades and picks take the place
of what that device had, with Undo. Practice drafts are not offered.

**A practice draft that is lost** (the browser's data was cleared, a private window) is said once at the way in, instead of starting over silently.

**Facts only.** NHL draft slot (Tankathon's ranking for the coming class, the real pick for players already drafted), position, NHL club, team and league, birth month,
size, country, this season's line. No value, grade or projection of ours in the room. A player's page on the site, which has them, is a link away.

**How it is set today** (each can be changed by the commissioner, before or during the draft):

- No time limit. With a clock: when it runs out the room says so and nothing else happens; or the team is skipped and can pick later.
- A team picks for itself. The commissioner can enter, change or take back any pick.
- "Pick from my queue when I'm on the clock" is there and off; each team decides for itself. The commissioner can forbid it.
- A team may take its own pick back until the next team has picked.
- A team that isn't there can be skipped. It makes the pick whenever it is back, without holding anybody up.

## Questions for the league

1. **Is the draft held here or on Fantrax?** If here, somebody copies the results to Fantrax afterwards (they come as a list and a file).
2. **Who picks?** Each team for itself, with a password of its own, and the commissioner for whoever can't come. Or only the commissioner, who types in what is said on the call?
3. **A clock or none?** Today: none. If one: how long, and is a team skipped when it runs out?
4. **May a team line up picks ahead** and let the room make them when its turn comes?
5. **Who can be drafted?** Now: everybody in the coming NHL draft class on this site and every prospect nobody owns, also from earlier drafts. A name that isn't on the list can be typed in.
6. **May a team take its own pick back** before the next one is made, or only the commissioner?
7. **How many rounds, and does the order stay the same in each round?** Now: 3 rounds, the same order (as on the Draft day tab).
8. **When is it**, and is the auction's server up by then? One machine can run both.

## Not built yet

- The second service in the hosting files (`tools/auction-server/deploy`), and a rehearsal over HTTPS as the auction had. With it goes a real message to a real phone: so far everything was sent to stand-ins only.
- Results straight into Fantrax. Somebody types them in.
- Before the real one: an evening with the whole league as a try-out, a phone that sleeps for hours, and Safari (only Chromium was tried).

# The first design (December 23, 2026), for a board that is only a copy

Kept for its reasons. What was built follows its recommendation (the same server, started a second time), but the picks are made in the room.

Today the Draft Center's **Draft day** tab is each manager's own copy: 14 people enter the same 42 picks 14 times. This is how the
same board could be shared through the auction server (`tools/auction-server`).

## What it would do

One board for the league. Somebody enters a pick, every open page shows it within a second, and the TV follows on its own device. **The
draft itself stays on Fantrax**: this is still a copy, so a mistake here costs nothing. Making the picks here instead (only the team on
the clock may pick, with a clock that acts) is a league decision and a bigger step; the design leaves room for it and doesn't include it.

## Recommended: the same server program, started a second time

The server holds one state object and leaves the rules to `auction-core.js`: about 30 calls to a dozen of its functions (`create`, `apply`,
`tick`, `view`, `logAfter`, ...), plus about 20 lines that read the auction's teams, settings or player pool themselves. So:

- **`draft-core.js`**, a new rules file with those same functions, for a draft. The server picks the file by a flag (`--room draft`).
- A second copy of the server runs beside the first with its own folder and port. In `docker-compose.yml` that is one more service, and
  in the `Caddyfile` one more name (`draft.<domain>`).
- The auction's folder, process and code path stay as they are. A crash or a bad pick in one can't reach the other.

Looked at and not recommended: two rooms inside one process (every route and file would have to learn which room it means, a rewrite of
tested code in the months before the auction), and a separate small server (sign-in, crash safety and backups all over again).

## What is reused

| Part | From | Changes |
| --- | --- | --- |
| Sign-in, sessions, wrong-password limits, view-only link for a TV | server.js | none |
| Records on disk before the answer, replay, backups, restore, moves sent twice | server.js | none; `draft-core.js` has to be deterministic like the auction's |
| Live updates (`/api/ticket`, `/api/events`, `/api/since`) | server.js | none |
| Hosting, HTTPS, offsite backups | deploy/ | one service, one name |
| The page: who is on the clock, best available, trades of picks, results, TV | pages-draftday.js | `board()`, `save()` and `change()` get a second home: the server's copy instead of this browser's |
| Connection code in pages-auctionroom.js | not reused | it is tied to the auction (its log, player pool and stored keys). A draft needs about 150 lines: sign in, read the board, follow it, send a move again when the network drops |

Left out by the flag: computer teams, alerts by email and push (later: "you're on the clock"), contract calls, the HQ update, the player pool
(each page has the list already).

## What the server holds

- **State** (about 10 KB, so every update can carry all of it): `id`, `created`, `v`, `seq`, `status` (setup, live, done), `settings`
  (name, year, rounds, minutes per pick or none, who may enter), `teams`, and `o`, the picks exactly as Draft day keeps them now
  (`{ r, f, t, h, x, p }`), so its `clean()` is the check on both sides.
- **Log**: who entered, changed, skipped or traded what, and when.
- **Moves**: `pick` (place, player, and what the sender saw there), `clear`, `skip`, `forfeit`, `open`, `trade` (places and new owners), and for the
  commissioner `order`, `settings`, `done`, `undo` of anything.
- **Nothing private.** Queues, tags and notes stay on each device and never go to the server. That is less to protect than in the auction,
  where max bids are secret.

**Two people enter the same pick.** Every move says what its sender saw at that place. The same player twice counts once. A different player is
refused with "1.05 is already in: ...", and the page shows the new board. The same for a player who has already gone.

**Who may enter** (a setting): any signed-in team (suggested, since it is only a copy), or the commissioner and the teams they name. A team can
undo its own last entry while nothing came after it; the commissioner can change anything.

## Signing in

The teams' auction passwords, so nobody gets a second one: at setup the server copies the password hashes (`access.json`: teams and
commissioner, not the signed-in devices) from the auction's folder. A password changed later in one room isn't changed in the other, and the page has to say so.
If the auction isn't set up yet, the draft makes its own passwords the same way. The TV uses a view-only link.

## Risks

- **It must not cost the auction anything.** The flag touches `server.js`. All auction checks have to pass unchanged, and it shouldn't be
  merged in the weeks before the auction or while it runs.
- **Another thing to host and sign in to**, for one evening a year. If the auction server isn't running by then, this isn't worth setting up.
- **The server is out of reach**: the page goes on with this device's own copy, says so, and offers to send what is missing once it is back. That is
  the hardest part to get right and to test.
- **People enter picks before they are official.** Everything shows who entered it, and any entry can be corrected.
- **Prank entries** if every team may enter: the log has the team, and the commissioner can switch to named teams.
- **The staging app has a draft room of its own** (docs/APP_GOING_LIVE.md). If the league ever moves to the app, this isn't needed.

## Check first: could Fantrax tell us?

The live job already reads rosters from Fantrax on game days. If Fantrax's API has a draft's picks while it runs, that job could publish them and nobody
would have to enter anything: no server, no sign-in, a delay of a few minutes. HQ reads `getDraftPicks` (who owns future picks) today; whether the
API has the picks as they are made was **not checked** here. New players on rosters are a fallback, but without the order they were taken in.

## Size

| Step | Size |
| --- | --- |
| Ask the league: is one shared board wanted, and who enters? Look for the picks in Fantrax's API | small |
| `draft-core.js` and its check (rules, replay, two entries of one pick) | medium |
| The server flag, copying the passwords, hosting files, all auction checks again | small to medium |
| Draft day on a server: sign in, follow, send, the board that can't reach its server | large |
| A browser test with 14 signed-in teams and a TV, with an outage | medium |

## To decide

1. Is a shared board worth it, or is one person sharing the TV view on a call enough? That works today with nothing to build.
2. Who may enter picks: any team, or the commissioner and a helper?
3. Time per pick, and what happens when it runs out. Not written down in anything the site has.
4. The draft's date against the auction's. It decides whether the server is up by then.
