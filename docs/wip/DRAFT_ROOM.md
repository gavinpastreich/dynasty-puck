# One shared draft board (design only, nothing built)

Today the Draft Center's **Draft day** tab is each manager's own copy: 14 people enter the same 42 picks 14 times. This is how the
same board could be shared through the auction server (`tools/auction-server`). Written December 23, 2026.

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
