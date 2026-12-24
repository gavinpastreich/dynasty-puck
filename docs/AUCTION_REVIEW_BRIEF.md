# A brief for another Claude: review our auction room

*To the person: send your Claude the link to this file, or paste it. It only has to read a public repository. To the Claude reading this: this is what your user would like a second opinion on. Check with them before doing anything beyond reading and running it on their own machine.*

## The league and the job

Dynasty Puck is a 14-team Fantrax dynasty hockey league. Every summer it auctions its free agents. The usual form is slow: a team puts up to 3 players up at a time, so up to 42 are up at once, each of them for 24 hours, and a new high bid leaves at least 12 hours on the clock (both are settings). We want to replace the tool we use now with our own room, ready for summer 2027. It has to work without a fault: real people, phones, bad connections, a commissioner who also bids.

The winning bid sets the contract's length, a team can't bid more than its cap space and open roster spots allow, and the team that held a player from the trade deadline until he became a free agent pays 10% less.

## Where things are

- Repository: https://github.com/gavinpastreich/dynasty-puck, branch `claude/happy-lamport-cxojhx` (the test version; `main` is the live site)
- Try it: https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-setup?practice=1 (the room, against the computer) and https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms?all=1 (13 drafts of how it could look; without `?all=1` the same page is a builder that puts a room together from pieces)
- The rules as code, used by the browser and the server alike: `assets/js/auction-core.js`
- The server, one Node file without packages: `tools/auction-server/server.js`
- The room: `assets/js/pages-auctionroom.js` and the other `assets/js/pages-auction*.js`; the drafts: `assets/js/pages-rooms.js`, `assets/js/rooms-kinds.js`; the builder: `assets/js/pieces.js`, `assets/js/rooms-build.js`
- How it works and where it could run: `docs/AUCTION_ROOM.md`, `docs/AUCTION_HOSTING_OPTIONS.pdf`. Rules still open: `docs/AUCTION_DECISIONS.md`
- Tests: most of `tools/test/check_auction_*.js` run with plain Node (`container` and `https` need Docker, `roundtrip` and a part of `security` need Playwright, `setup_script` needs ports 80 and 443 free); the ones named `*_browser_check.js` need Playwright. `tools/test/auction_referee.py` is a second set of the money rules, written separately, that checks the first

## What would help most

Pick what you're good at. One finding you can prove is worth more than ten guesses.

1. **Money.** Can a team end up over its cap, with an empty spot it can't fill, or with the wrong contract length? Try the odd cases: two bids in the same second, a maximum raised while leading, a sale taken back, a discount on the last dollar.
2. **The clock.** Can a player close early, late or twice? What happens when the server stops in the last minute and comes back?
3. **Many people at once.** 14 teams, 42 players, everybody bidding: what gets slow first, and does everybody see the same thing?
4. **Getting in.** Each team has a password, the commissioner another, and there's a link for watching only. What can somebody do with a link they shouldn't have?
5. **People.** Open the drafts on a phone and on a laptop. Do the five things each asks. Where do you hesitate? Which parts would you put together into one room?
6. **Too much.** What would you take out?

## How to answer

For each finding: what you did, what happened, what should have happened, the file and line if you know it, and how sure you are. Say what you didn't look at. Then the three things you'd do first.

Two wishes from us: no projected prices anywhere in the room (what a player is worth is up to each manager), and nothing that needs a paid service.
