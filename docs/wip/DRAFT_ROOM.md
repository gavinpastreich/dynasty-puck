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

It prints an address (port 8811 unless `--port` says otherwise) and a **setup key**. Open `<address>/#/draft-room`. As long as there is no draft on it the form "For the commissioner: set the league's draft up" stands open by itself, with the number of
rounds and picks it will have: type the key and choose the rules. You get a password for each team, shown once, and a link to send: under the list, a press on a team's name copies what to send that team, the link with its own password. Tick "A try-out" to have the computer pick for teams nobody is signed in to: every room then says "Try-out", and More, "Start the try-out over" begins it anew with the same passwords.
Everything is kept in the folder `draft-data` (`--dir` for another one).

**From somebody's own computer, for the days a draft takes.** [`../DRAFT_AT_HOME.md`](../DRAFT_AT_HOME.md) has every step for somebody who isn't a programmer: `node tools/auction-server/home.js --draft`, or `start-draft-at-home.bat` on Windows. It is the
auction's program for a home PC with the draft's room behind it: an address that stays, copies elsewhere, a restart that costs nobody a turn, and the auction beside it on the same computer.

**Another draft in the place of the one on a server** (the real one after a try-out). Start the server with `--new-setup-key` and open `#/draft-room?server=<the address>&key=<the new key>` signed in as the commissioner: the form has the key in it and asks for START OVER.
The one before is kept in the backups. (`home.js` prints that link.)

**With the auction's passwords.** Add `--passwords-from <the auction's folder>` to the line above (or set `AUCTION_PASSWORDS_FROM`). The setup form then offers
"The ones the teams have in the auction". Only the scrambled form of each password (its hash) is copied, once, at that moment; nothing is printed or shown, and the auction's folder is only read.
A team the auction doesn't have gets a new password, shown once.

- **A password changed later** counts in the room it was changed in, and only there: the draft and the auction don't follow each other. The page says so where a password is changed.
- Signing out, or a new password from the commissioner (menu **More**, "Teams and passwords"), never touches the other room either.

**For the league**: the same as the auction's hosting (docs/AUCTION_ROOM.md "Hosting"), as a second service with its own folder, port and name, for example
`draft.<domain>`, started with `--room draft`. The files are there ("Hosting" below), off unless asked for.

## Who sees it: one setting

Like the auction room, it stays quiet until the league is told: `draftRoom` in `config/league.json`.

| Value | What it does |
| --- | --- |
| `"link"` (now) | Not in the menu, the search, the news or on any page. Whoever opens a link to it (`#/draft-room`, or the one the commissioner sends) gets in, and from then on has it in the menu on that device. On staging everybody sees it |
| `"menu"` | In everybody's menu under Prospects, right after the Draft Center |

It takes effect with the next build of the data (a change on GitHub starts one). Nothing else has to be changed, and without the setting it is quiet.

## How to bring it in

Everything for after the switch of December 26 is one version, made on staging and kept off it until then: the draft room, team badges (Team colors page), a player's card as a picture, a better list of whom to drop first,
and two changes of the value model, 9 and 10 in [MODEL_CHANGES.md](../MODEL_CHANGES.md). It goes to **staging** the hour after the switch, not to the live site.
With it come smaller things: your team's colors as a scheme, player names in "What needs me today" that open the card, a word when a simulation breaks off, bars and lines that can be read without their colors, the last deal
offered again on the Trade Machine, and next year's draft read from the draft room's own file (`tools/draft_file.py`).
As a file it is `docs/wip/after-the-switch.patch`. Its first line names the staging commit it was made on.

1. **Apply.** In a clean checkout of staging, with the new `main` merged into it: `git apply --3way docs/wip/after-the-switch.patch`, then `git rm docs/wip/after-the-switch.patch`. Where staging has moved on, its newer
   behavior stays and the additions are kept. Conflicts are most likely in `assets/js/app.js` (the menu), `tools/value_history.js`, `tools/model_breaks.js` and at the end of `docs/BUILD_NOTES.md`.
2. **Score the values again**: `bash tools/rescore_staging.sh` (four minutes), then commit the files it names. The patch has neither `data/` nor `raw/` in it, and 9 and 10 move values. The data needs no build: without
   `draftRoom` in it the room is quiet, and no team has a badge until one is in the settings.
3. **Check**: `node tools/test/all.js all draft`. On a quiet machine a bit over an hour, two or three portions are easier.
4. **Commit and push to staging.** Look at the menu of a device that has never opened the room: on the live site it won't be there, on staging it is. Trade Values → What moved has one block for December 26 and one for tonight
   (a single one for all six as long as the live site's first nightly hasn't written its date down).

**What to tell the owner, once it is on staging:**

- Two changes of the model need a yes before they go live. The yes for December 26 doesn't cover them. **9**: a goalie's later seasons come back toward an average starter. 22 goalies on our rosters move, 13 of them by more
  than 2: Wallstedt 38.2 → 23.3, Oettinger 17.0 → 6.1, Commesso 3.1 → 7.1. **10**: a regular who loses his season to an injury keeps a part of his later seasons. Nobody on our rosters moves today.
- To answer, "yes to 9 and 10" is enough, or the one that is wanted. The tests behind them are in MODEL_CHANGES.md.
- The draft room stays quiet on the live site until `draftRoom` in `config/league.json` says `"menu"`, and the questions below are the league's to answer.

**To leave one out**, in `assets/js/engine.js`: 9 with `share: 1` in the line `E.G_KEEP = `, 10 with `E.SHORT = null;`. Then step 2 once more. Its sentence on What moved goes with it by itself, each can be left out alone, and nothing else hangs on them
(`node tools/test/check_switches.js`, `check_why.js`). If the answer isn't there when the rest is to go live, leave both out: everything else goes without them.

## What was tested (December 25, 2026)

On that commit, with Chromium only: the rules, the server and the messages by script; the page on a phone (390 and 360 wide), on a laptop and on a TV, in light, dark and the four color schemes for people who tell colors apart less easily;
a practice draft played to the end on a phone; and a draft as the commissioner on a real server, with the passwords, a trade of picks in the middle, a pick taken back, a skipped team that picked in round 3, a pause, the server killed
and started again, and the results file. That file was compared with a count kept apart, straight from the league's list of picks: all 42 picks, their teams and players agree, and nobody was taken twice.
The rehearsal with 15 browsers and 42 picks passed too (a change was on half of the other screens after 0.4 seconds and on the slowest after 1.6, all of them on one machine), and so did the auction's own checks: the server is shared.

**The mega test, later that day.** 295 random drafts with every kind of move, legal and not, agree move by move with a second set of books written from the rules below. A draft without a time limit ran over four made-up days on the
real server, with teams asleep, phones away, two restarts and a restored backup: every message came once, to the right team, and none in quiet hours. 14 managers drafted on bad lines, and a team tried to be another one.
Found and repaired: a player who could be picked twice after the list of players was brought up to date, an ended draft a team could open again by taking its pick back, a queue that picked while it was being put in order, a pick on its way that
nobody was told about, and tabs pushed off a phone's screen by a long pause reason. **Never tried:** a real phone in somebody's hand, and the address Tailscale makes. (Since then: Safari's engine, the pages in Apple's iPhone simulator, and the program for a home computer on GitHub's own Windows and Mac.)

## What is built

| Part | Where |
| --- | --- |
| The rules: order with traded picks, one pick at a time, skipped picks made later, undo, trades, pause, a clock or none, queues, the history | `assets/js/draft-core.js` (`window.DPD`; no clock or chance of its own, so the records rebuild a draft exactly) |
| The server: sign-in, crash safety, backups, live updates | `tools/auction-server/server.js --room draft`; without the flag it is the auction, as before |
| Messages with the page closed | `tools/auction-server/draft-alerts.js`: what is said and when. Sending it is the auction's `alerts.js` |
| The bell: sound, notification, email, quiet hours | `assets/js/pages-draftbell.js` |
| The page: practice, the league's draft, the board, the TV | `assets/js/pages-draftroom.js` |
| At home | `tools/auction-server/home.js --draft`, `start-draft-at-home.bat`: the auction's program, with the draft's folder, port, address and words |
| Hosting | `tools/auction-server/deploy`: `docker-compose.draft.yml`, `Caddyfile.draft`, `setup-vps.sh --draft` |
| Tests | "The tests" below |

What a manager sees: who is on the clock and how many picks until theirs; the players with search, position and sorting; a queue; their picks; the history with a
chat; the board, where a press on a pick that isn't made yet starts an offer for it. When it is their turn: "You're on the clock", a Pick button beside every player, and the first of the queue one press away. A pick asks once more.
On other pages of the site a message says it is their turn, and the browser tab says "Your pick".

**Looked for and not on the list.** The page says why: the team that has him already, the pick he went at, or that he plays another position than the one pressed. Only then can somebody new be typed in,
with a first and a last name (that is the page's; the rule is the one below, "The rules, exactly").

**Messages.** A number on History counts what the others wrote since it was last on the screen of that device.

**The link to watch** (More, for the commissioner) opens the board for a TV; on a phone it opens the room at its board.

**Short visits.** Without a time limit most visits are a look: whose turn it is, how many picks until yours. The room also says what happened since this device was last here ("Since you were
here, Thu 7:52 AM: 6 picks"), with the last of them and who of your queue went to whom. The history has the day beside the time. Your own pick can be taken back from the top of the page for as long
as the rules allow it, not only for the few seconds after it, and from the window of the player you took. Once something came after it, that window says that only the commissioner can change it.

**A pick on its way.** Until the server has answered, the room says "Sending: ... It counts once it is on the board". When no answer comes it says that it doesn't know, asks the server, and then says
which it was: it counts, or it never arrived and won't any more.

**Your turn, with the page closed.** Behind the bell each manager switches on, for their own team, a notification on this device, an email (after a code), or both; and a sound for while the page is open
(off until it is switched on, on that device only). What is sent:

- one message when the team comes on the clock, and one when its pick was made by its queue, skipped, or changed by the commissioner;
- one more if it is still up after an hour. The commissioner can change the hour or switch it off (More, "Time per pick and rules"), a manager can switch it off for their team;
- when another team takes somebody from its queue, only if the team asks for that;
- nothing at night, if the team sets hours. What still matters then comes in the morning.

A newer message about the same pick takes the place of the older one on the phone. The commissioner sees under "Teams and passwords" who is here and who would hear it with the page closed, not where.

**A team that doesn't answer.** When a team has been up for 24 hours without a pick, the commissioner hears of it: "Name has been up for pick 1.05 since Thu 7:52 AM EST: pick for them, or skip".

- The draft page says it to whoever is signed in as the commissioner, with buttons for both, whether or not they have alerts.
- One message per turn goes to the commissioner's own alerts: a notification, an email or both, with quiet hours of their own. Signed in as the commissioner alone, they are behind the bell.
  Signed in as a team too, they are behind the bell under "As the commissioner", apart from the team's.
- The number of hours is in the setup form and in "Time per pick and rules", or never. With a time per pick it is never unless the commissioner says otherwise.
- A new commissioner password switches the commissioner's email off, as a new team password does for a team's.

The server sends email only with the mail settings the auction has (`AUCTION_SMTP`, docs/AUCTION_ROOM.md), and `--no-alerts` switches all of it off.

**After an outage** the room says from when to when it was away and that nobody lost a turn. Without a clock the same team is simply still up. With a clock the draft is paused with the time
that was left when it went away, and the commissioner lets it go on, as in the auction.

**Refused moves** (More, for the commissioner): what somebody tried, when, and the reason they were given. Changes to a private queue are never on it.

**For the commissioner, under More**: "Bring the list of players up to date" says what would change before it does; "I run this draft too" gives a device that is signed in as a team the
commissioner's buttons as well (it asks for the commissioner's password; on a phone this menu is the button beside the bell); a pause can say why or until when.
"Start the draft" asks once, and names who is on the clock and who comes after. A press on a pick of the board opens what can be done with it: make it, put that team on the clock now, nobody makes this pick, trade it, or offer a trade for it. Each of
these says what it did, with Undo beside it.

**Results** (More, or the end of the draft): round, pick, team and player, in the order somebody types them in on Fantrax, to copy or as a file; also as text for the chat, as a longer file, and the history.
Nothing is sent to Fantrax. Who follows on the **Draft day** tab and is signed in to the room finds "Take over the picks from the draft room" there: the room's order, trades and picks take the place
of what that device had, with Undo. Practice drafts are not offered.

**A practice draft that is lost** (the browser's data was cleared, a private window) is said once at the way in, instead of starting over silently.

**Side by side.** "Compare" puts two or three players next to each other: from the list (on a phone the button beside the sort), from the queue ("Compare the first three") and from a player's card. A line for each fact the site has:
position, birthday and age, size, shoots or catches, country, NHL club, NHL draft, the rankings in the scouting files, club and league, this season and last, the scouts' word for the style (not for goalies: theirs is a forecast), and your own note.
When it is your turn a Pick button stands under each name, and it asks once more like every pick. When somebody else takes one of them, that place says who and at which pick, and the button is gone. Left out on purpose:
the site's own longer notes, ceilings and comparisons with NHL players, because they are opinions about fantasy use.

**Offer a trade** (More, "My picks", or a press on a pick of the board, by keyboard too: another team's pick starts as the one you want, your own as the one you give): the other team, the picks each side gives, a line if you like; a sentence under
the ticks says what the offer is. The other team finds it at the top of the room, on every other page of the site as a message, and by its alerts if it has them on.
It says yes, no, or "Change it and send back"; until then you can take it back. **Changed and sent back**: the same form with both sides ticked as they were offered. Sending it answers the first offer and makes the new one in one move, so there is
never a moment with both open or with neither, and the first team gets one message, not two. If it can't be sent (a pick was made meanwhile, say) the first offer stays as it was. After a yes the two teams read "Agreed with ..., not made yet", and the commissioner gets one button, "Enter the trade", at the top of the room and by the alerts. The setup form has "A trade two teams agree on in the room waits for the
commissioner's OK": on unless it is switched off, and fixed once the draft has started. Before a pick or a skip that would end an offer the question says so. The exact rules are below, "Offers between two teams".

- Offers are for picks of this draft only: the room knows no later ones. A trade with players or later picks goes through Fantrax, and the commissioner enters this draft's picks as before.
- In a practice draft and for the computer's teams of a try-out the computer says no to every offer after a moment, and the page says so before you send one.
- The board for a TV and the view-only link have nothing of an offer. The history has the finished trade only.

**Facts only.** NHL draft slot (Tankathon's ranking for the coming class, the real pick for players already drafted), position, NHL club, team and league, birth month,
size, country, this season's line. No value, grade or projection of ours in the room. A player's page on the site, which has them, is a link away.

**How it is set today** (each can be changed by the commissioner, before or during the draft):

- No time limit. With a clock: when it runs out the room says so and nothing else happens; or the team is skipped and can pick later.
- A team picks for itself. The commissioner can enter, change or take back any pick.
- "Pick from my queue when I'm on the clock" is there and off; each team decides for itself. The commissioner can forbid it.
- A team may take its own pick back until the next team has picked; the last pick of the draft for 10 minutes.
- The commissioner hears of a team that has been up for 24 hours without a pick.
- A team that isn't there can be skipped. It makes the pick whenever it is back, without holding anybody up.

## The rules, exactly

A second set of books (`tools/test/draft_books.js`) is written from this list and has to agree with the room after every move. Change a rule here, there and in `draft-core.js`.

**Who is up**

- The first pick that is still open. When none is open, the first one that was skipped. When there is none either, the draft is over.
- After every change this is looked up anew. The same team at the same pick keeps its time; anybody else gets the full time.
- A team picks for itself: only its own picks, when it is up, or any time for one of its picks that was skipped. The commissioner can enter any pick that isn't made or given up, at any time.

**Who can be picked**

- Everybody on the list who hasn't gone. A name that isn't on it can be typed in, with a position: letters, spaces, periods, commas, hyphens and apostrophes, nothing else. Somebody who is on the list
  has to be picked from there, and a prospect a team already has is refused.
- Two moves for the same player: the one that reaches the server first counts, the other one is told where he went. A move sent twice counts once.

**Time**

- No limit, or 10 seconds to 14 days per pick. When it runs out the room says so once and nothing else happens; or, if the rules say so, the pick is skipped. A pick that was skipped before isn't skipped again.
- Another time per pick, set during the draft, starts the time of the team that is up anew.
- The commissioner is told once per turn when a team has been up for 24 hours, or 1 hour to 14 days, or never. Pauses and the times the server was away don't count, and the same team at the same pick keeps its time.
  When the time per pick is switched on this becomes never, when it is switched off 24 hours, unless the same change says something else.
- A pause keeps what was left. In a pause teams can't pick, skip or take back; the commissioner can. Queues and the chat go on.

**Queues**

- A team's own list, seen by nobody else, the commissioner included. A player who is picked leaves every queue.
- "Pick from my queue" takes the first one when the team comes up: 3 seconds after its turn starts at the earliest, 3 seconds after the last change to the queue, 1 second after a pause.

**Taking back**

- The newest change first, one at a time. A team only its own pick (also one its queue made) as long as nothing came after it, if the rules allow it: not one the commissioner entered, not in a
  pause, not once the commissioner has ended the draft. The commissioner any change to the picks.
- After the last pick of a draft that is over by itself nobody comes any more: its team can take it back for 10 minutes from the moment it was made, after that only the commissioner. The page says until when.
- A pick taken back puts the player on the list again and in the queues he was in, at his old place (also somebody the commissioner had put at a pick in another one's place), and switches off "Pick from my queue" for the team that is then up, or it would take him again.

**Offers between two teams**

- A team offers another one a trade of this draft's picks: any that aren't made or given up, also the one on the clock and one that was skipped. At least one pick, 60 at most, and one side may give nothing.
  The draft may be waiting to start, running or paused, not over. A line can be written with it (200 characters). A team has 20 offers of its own open at most, and never the same one twice at the same time.
- Until the other team answers, the one that made it can take it back. The other team says yes or no, once.
- **Or it sends it back changed**: a new offer of its own to the same team, with every rule above, and the first one is over as answered, in one move. If the new one is refused for any reason nothing has changed. Exactly the same picks are refused: that is a yes.
  In a pause and before the start too, like any offer; not after a yes. The other team can do the same again, as often as the two like. Only the two teams learn of it, the commissioner not.
- A yes goes to the commissioner, who enters the trade or says no. Entered, it is the commissioner's own trade of picks in everything: the clock, the history, the way back. The commissioner can switch this step off, only before
  the draft starts: then the yes is the trade. In a pause that yes is refused, because it would change the board.
- **After a yes the picks are promised** until the commissioner has answered. Nobody can give a promised pick, neither in a new offer nor by saying yes to another one. The two teams' own other offers that give one of them end with
  the yes. Offers that ask one of them for such a pick stay, and can be answered once the commissioner has.
- **An offer ends by itself**, before the yes or after it, as soon as one of its picks is made, given up, skipped (unless it was skipped already when it was offered), traded or at another place after a change of the order,
  and when the draft is over or put back from a backup. It stays over, also when that is taken back.
- Nothing waits for an offer: not the clock, not a queue that picks by itself, not the team that is up. Whoever makes a pick that is in an offer ends the offer.
- Only the two teams see an offer, and the commissioner from the yes on. Nobody else learns that there is one: not from the history, not from the reason for a refused move, not from what the server sends. The history has the
  trade. A team whose offer ended because the other one agreed on something else is told only that it is no longer open.
- A trade taken back gives the picks back and stands beside the offer. The offer doesn't open again.
- Of the offers that are over each team sees its last ten.

**The commissioner**

- **Skip**: others go first, the pick can be made later. **Give up**: nobody makes it. **Open again** undoes either.
- **Clear a pick**: the player is free again. The pick is still to be made and holds nobody up. After the end this opens the draft again (**Open again** too); taken back, the draft is over as before.
- **Another player at a pick** that was made: the turn doesn't change. After the end the draft stays over, also when that change is taken back.
- **Trade picks**: any that aren't made or given up, also the one on the clock. The team that gets it starts with the full time. It ends every offer that had one of them.
- **Another order**: only while no pick is made. The way back is empty after it.
- **End** the draft at any time; **go on** as long as a pick is still to be made.
- **A newer list of players**: who was picked or typed in stays, one person is never on it twice (the same name, and the same birthday when both have one), queues follow somebody to their new number.
  It is refused with fewer players than picks.

## Hosting

One machine runs both rooms. **Nothing of this is online, and the parts marked below were never run.** For the auction see docs/AUCTION_ROOM.md, "Hosting".

1. A second name (a DNS "A" record), for example `draft.<domain>`, pointing at the same machine.
2. On the machine: `sudo bash setup-vps.sh <the auction's name> --draft <the draft's name>`. It adds two lines to `.env` (`DRAFT_DOMAIN`, `COMPOSE_FILE`), starts the second server and prints its setup key and the link.
   Later runs keep it on. **Not while an auction is running**: the script always brings the code up to date and starts the servers again, and Caddy too.
3. The form offers the auction's passwords: the draft can read the auction's folder, not write to it.

- Without those two lines Docker doesn't read the draft's files, and the auction's own two (`docker-compose.yml`, `Caddyfile`) don't mention it.
- The draft has a folder of its own (the volume `draft`), so an update or a restore of one room leaves the other alone. With off-machine copies switched on (`--profile offsite`) its backups go to a folder `draft` in the same place.
- In that folder on the machine, `docker compose logs draft` shows its log. A command with `-f docker-compose.yml` sees only the auction; `up` with it would take the draft's name off Caddy.
- `DRAFT_ALERTS=0` in `.env` switches off the draft's messages only.
- Off again: take the two lines out of `.env`, then `docker compose up -d --remove-orphans`. The folder stays.
- **Never run**: the images, Caddy with two names, the certificates (there was no Docker to run them on). `check_draft_deploy.js` reads the files as Docker Compose does and runs the script with stand-ins.
- Fly.io and Render (`fly.toml`, `render.yaml`) have no draft in them.

## The tests

All of them: `node tools/test/all.js draft`. On staging GitHub runs them with every push that touches the room (`.github/workflows/draft-checks.yml`), as one mark on the commit, "Draft room", and the four that open the pages once more in Safari's and Firefox's engines ("Draft room, webkit" and "Draft room, firefox"; a phone's own push service isn't in any of them). Those two have no notifications there and no sound: `draftroom_check.js` sets up the email instead and gives the page a stand-in for the sound (`quiet_audio.js`); `DP_NO_PUSH=1 DP_NO_AUDIO=1` takes the same way in Chromium. One alone: `node tools/test/<name>`; the ones with a browser need Playwright (`NODE_PATH=$(npm root -g)`). `PORT=` moves them to other ports.

| Check | What it does |
| --- | --- |
| `check_draft_core.js` | the rules, one by one |
| `check_draft_random.js` | random drafts with every kind of move, legal and not, against the second set of books, for 25 seconds (`--secs`); `--seed N` plays a failure again |
| `check_draft_days.js` | no time limit, 42 picks over about four days on the real server with a clock the test moves: teams asleep, phones away, two restarts, a restored backup, a team that never answers and the commissioner who hears of it, every message counted |
| `check_draft_server.js` | 14 teams, a crash in the middle, the auction's passwords, an outage |
| `check_draft_alerts.js` | what is sent, to stand-ins: the teams' messages and the commissioner's own |
| `check_draft_home.js` | the draft at home beside the auction on one computer: first start, passwords, a dead server, a power cut, a long stop with and without a time per pick, no internet, the wrong address, a second computer and back, a try-out replaced |
| `check_draft_deploy.js` | the hosting files, without a running Docker |
| `draftroom_check.js` | browser: practice on a laptop and a phone, then a real server with three browsers and a TV |
| `draft_trade_check.js` | browser: players side by side, offers of picks from the form and from the board, one changed and sent back, on a laptop and on phones 390 and 320 wide, by keyboard, then on a real server with two teams, a third one, the commissioner and a TV |
| `draft_drill.js` | browser: 15 of them draft all 3 rounds |
| `draft_network_check.js` | browser: 14 managers on bad lines, two tabs, a phone that slept, a pick against the commissioner's, a visit after a day, two teams or two tabs in one browser, answers that come too late or never |
| `draft_mischief_check.js` | a team that tries to be another one or the commissioner, odd and endless texts |

## The paper for the commissioner

[`../DRAFT_FOR_THE_COMMISSIONER.pdf`](../DRAFT_FOR_THE_COMMISSIONER.pdf), four pages: what the room is, five minutes alone, what a manager and the commissioner do, a list to try with others, and the questions below in short.
`python3 tools/guide/build_draft_commissioner.py` makes it (about 3 minutes, ports 8967 and 8968). `tools/guide/shoot_draft.js` does every step the paper names, on a phone and a laptop and with three people on a server of its own, takes the
pictures on the way and stops at the first step that doesn't work as written. The text is `tools/guide/draft_commissioner.html`. `check_docs.js` looks for each button it names in the room's code, and compares its questions with the ones below:
a question added or moved here goes into the paper too. The build stops when a rule the paper calls "Now" has another value in the room. After the room has gone live the paper has to be built once more: its link and its square code open the
test version until then.

## Questions for the league

1. **Is the draft held here or on Fantrax?** If here, somebody copies the results to Fantrax afterwards (they come as a list and a file).
2. **Who picks?** Each team for itself, with a password of its own, and the commissioner for whoever can't come. Or only the commissioner, who types in what is said on the call?
3. **A clock or none?** Today: none. If one: how long, and is a team skipped when it runs out?
4. **May a team line up picks ahead** and let the room make them when its turn comes?
5. **Who can be drafted?** Now: everybody in the coming NHL draft class on this site and every prospect nobody owns, also from earlier drafts. A name that isn't on the list can be typed in.
6. **May a team take its own pick back** before the next one is made, or only the commissioner?
7. **How many rounds, and does the order stay the same in each round?** Now: 3 rounds, the same order (as on the Draft day tab).
8. **When is it**, and is the auction's server up by then? One machine can run both.
9. **Does a trade two teams agree on in the room need the commissioner's OK?** Now: yes, one press. It can be switched off before the start; then the other team's yes makes the trade at once.
10. **Are picks promised after a yes?** Now: yes. Until the commissioner has answered, neither team can give them to somebody else, and nobody can take a yes back. The team can still use the pick, which ends the trade.

## Not built yet

- A rehearsal over HTTPS as the auction had, with the hosting files for two rooms on a real machine. With it goes a real message to a real phone: so far everything was sent to stand-ins only.
- Results straight into Fantrax. Somebody types them in.
- An offer can't be changed by the team that made it: it takes it back and makes another one. No offers between three teams.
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
