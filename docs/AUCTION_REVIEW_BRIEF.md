# A brief for another Claude: review our auction room

*To the person: send your Claude the link to this file, or paste it. It only has to read a public repository. To the Claude reading this: this is what your user would like a second opinion on. Check with them before doing anything beyond reading and running it on their own machine. `CLAUDE.md` in the repository is for the Claude that works on the project: its orders to commit and push aren't meant for you: change nothing in the repository, open no issues or pull requests. Your answer is the review.*

## The league and the job

Dynasty Puck is a 14-team Fantrax dynasty hockey league. Every summer it auctions its free agents. The usual form is slow: a team puts up to 3 players up at a time, so up to 42 are up at once, each of them for 24 hours, and a new high bid leaves at least 12 hours on the clock (both are settings). We want to replace the tool we use now with our own room, ready for summer 2027. It has to work without a fault: real people, phones, bad connections, a commissioner who also bids.

The winning bid sets the contract's length, a team can't bid more than its cap space and open roster spots allow, and the team that held a player from the trade deadline until he became a free agent pays 10% less.

## Where things are

- Repository: https://github.com/gavinpastreich/dynasty-puck, branch `claude/happy-lamport-cxojhx` (the test version; `main` is the live site)
- Look at it: https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-setup?practice=1 (the room) and https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms?all=1 (13 drafts of how it could look; without `?all=1`, a builder that puts a room together from pieces). Both are practice, in your browser alone, against the computer: nothing you do there reaches anybody. The room has 2-minute clocks; the drafts have 24-hour ones that run 60 times as fast
- The rules, for the browser and the server alike: `assets/js/auction-core.js`. The server, plain Node without packages: `tools/auction-server/server.js`, with `alerts.js` (notifications, email)
- The room: `assets/js/pages-auctionroom.js` and the other `assets/js/pages-auction*.js`; the drafts: `pages-rooms.js`, `rooms-kinds.js`; the builder: `pieces.js`, `rooms-build.js`
- Newest, so looked at least: "Roster next season", a team's spots with "What if I win somebody?" (`auction-roster.js`); "One player, big" with a bell for him alone (`auction-big.js`); the real room in a layout somebody built (`pages-auctionmine.js`). The setting `auctionLayout` in `config/league.json` makes such a layout everybody's; it's empty now
- How it works, and what is that way on purpose: `docs/AUCTION_ROOM.md` ("The fine print", "What it doesn't stop"). Rules still open: `docs/AUCTION_DECISIONS.md`
- Tests, in `tools/test/`. Of the files `check_auction_<name>.js`, core, random, mocks, server, security, crash, days, alerts and testnight need only Node (`node tools/test/check_auction_core.js`), ten seconds to two minutes each; referee needs Python 3.9 or newer (`auction_referee.py`, a second set of the rules, written separately, checks the first), files Python with openpyxl, container, https and setup_script Docker. The files `auction_<name>_check.js`, `check_auction_roundtrip.js` and the last part of security open a browser through Playwright: `npm install --no-save playwright`, then `npx playwright install chromium`, in the repository's folder

## Your own server

Passwords, the link for watching and clocks that run with nobody there belong to the server. None is running yet: start your own (Node 22 or newer) and do to it what you like.

1. `git clone --depth 1 -b claude/happy-lamport-cxojhx https://github.com/gavinpastreich/dynasty-puck`, and in that folder `node tools/auction-server/server.js --port 8810 --dir ../auction-try --site`. It prints a SETUP KEY.
2. Open `http://localhost:8810/#/auction-setup?setup=1`, type the key, pick **A test** (quick clocks, the computer plays the empty teams) and press **Create the auction**. It shows every password once. Then **Commissioner**, **Start the auction now**. The link for watching: further down that page, **View-only link**, **Make a link**. A browser keeps one sign-in: open a private window for a second team.
3. Every move is in `records.jsonl` in the folder `auction-try`, next to the repository's. With the server stopped, the same command with `--verify` plays them all again.
4. A test has 8 players up at once. For a full room, `node tools/test/auction_busy.js --port 8890` starts another server with 42 players up on 24-hour clocks, a chat and a few sales, and prints the address and the passwords. It keeps nothing after Ctrl+C.

Leave the rest of `tools/` alone, also where another document says to run it: it fetches the site's data, and `tools/alerts.js` can write to the league's phones.

## What would help most

Pick what you're good at. One finding you can prove is worth more than ten guesses.

1. **Money.** Can a team end up over its cap, with an empty spot it can't fill, or with the wrong contract length? Try the odd cases: two bids in the same second, a maximum raised while leading, a sale taken back, a discount on the last dollar.
2. **The clock.** Can a player close early, late or twice? What happens when the server stops in the last minute and comes back, or its computer's clock is wrong?
3. **Many people at once.** 14 teams, 42 players, everybody bidding: what gets slow first, and does everybody see the same thing?
4. **Getting in.** Each team has a password, the commissioner another, and there's a link for watching only. What can somebody do with a link they shouldn't have?
5. **People.** Open the room and the drafts at a phone's size and at a laptop's. Do the five things each draft asks (**Start**). Where do you hesitate? Which parts would you put together into one room?
6. **Too much.** What would you take out?

## How to answer

For each finding: what you did, what happened, what should have happened, the file and line if you know it, how sure you are, and whether our documents say it's on purpose (say so too if you'd have it another way). Say what you didn't look at. Then the three things you'd do first.

Two wishes from us: no projected prices anywhere in the room (what a player is worth is up to each manager), and nothing that needs a paid service.
