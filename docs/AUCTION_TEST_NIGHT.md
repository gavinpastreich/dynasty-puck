# Trying the auction room with people (free, about 10 minutes to set up)

A **test auction** is the real room with quick clocks. It says "Test auction. Nothing counts." at the top of every page, the
computer plays every team nobody has signed in to (so two or three people are enough), and you can start it over with one tap.
You don't need to rent anything for it.

## Pick one way to run it

**A. In your browser, nothing to install (GitHub Codespaces).** Works from any computer. It uses the free hours in your GitHub
account (120 core hours a month on the free plan, which is 60 hours on the smallest machine, the one it offers first).

1. Open <https://codespaces.new/gavinpastreich/dynasty-puck/tree/claude/happy-lamport-cxojhx> and press **Create codespace**.
2. Wait 2 or 3 minutes. At the bottom, a window called Terminal prints a link. That's the setup link.
3. When you're finished: <https://github.com/codespaces>, the "…" next to it, **Delete** (a forgotten one stops by itself some hours
   after the last person left the room, but it keeps using storage).

   Start it on the day itself: GitHub stops every codespace after 12 hours. Press its name on that page to start it again. The test is
   kept, but the address is a new one.

**B. On your own computer.** You need [Node 22 or newer](https://nodejs.org) and Cloudflare's free `cloudflared` program (no account):

- Windows: `winget install --id Cloudflare.cloudflared`
- Mac: `brew install cloudflared`

Then, in this project's folder: `node tools/auction-server/test-night.js`. It prints the setup link. The computer has to stay on and
awake, with that window open. On a laptop, turn off sleep for the evening.

## Then

1. **Open the setup link** (it's only for you: it holds the setup key). Everything is filled in: 8 players up at once, 3 minutes each,
   at least 45 seconds left after a bid. Pick **Your own team** if you want to bid too, and press **Create the auction**.
2. A box with the passwords opens. Press **Copy a message for the group chat** and send it, with the time you'll
   start (a picture to go before it: `docs/TEST_NIGHT_FOR_THE_CHAT.png`): it has the link, the three steps to get in, a link to the quick guide (two pages with pictures) and every team's
   password. (For the real auction each manager gets their own password, privately.) The quick guide is about the real auction, so
   its clocks are longer, and it has a part on contract calls, which a test skips. The message says so; the **Rules** page has the
   times of the auction you're in.
3. In the same box, press **Save them all to a file**. That has your own password too, the commissioner's, which isn't in the group message.
   Closed the box too soon? The top of the page can show them again until you close or reload it.
4. Press **Done: to the Commissioner page**. You're on the **Commissioner** page. When people are in, press **Start the auction now**. (Commissioner is in the row of
   pages at the top of every auction page: Room, My plan, Contract calls, Market and so on. On a phone, slide that row sideways.)
   The third page of the [quick guide](AUCTION_QUICK_GUIDE.pdf) is yours: what to do when something goes wrong.

To bid from your phone as well, open the link there and sign in as your team.

Everyone in one room? Put the **Board** on a TV: until the auction opens it shows a QR code that takes a phone to the sign-in page.
The same code is under Commissioner, Server, **Sign-in page**.

## During the test

- Everyone has a **Things to try** list on the Room page (on a phone, under the players). It ticks itself as things happen: put a player up, set a private max, get
  outbid, bid too much, turn on the sounds, lock the phone and come back, and so on. Yours has a few extra: pause, change the clocks, undo a bid.
- On the **Commissioner** page, from the top:
  - **Pause** stops every clock, and everyone sees your reason. **Resume** asks how many minutes every player gets at least; press OK for
    the usual.
  - **Change the clocks** works while players are up. Everyone has the new times at once.
  - **Announce** puts a line at the top of everyone's page until they press "Got it".
  - A bid that shouldn't count: **Undo last bid**, next to the player. The wrong team won, or at the wrong price: **Correct the sale**, under Sales.
  - "I bid before the clock ran out": press **Show refused bids** under Problems reported. It says when the bid got there and when his clock
    ran out, to the second. To give everyone another go, press **Back up for bids** under Sales: every team is told.
  - Someone lost their password: **New password**, next to the team under Teams. Copy the message and send it to them. Their old password
    stops working. The computer leaves their team alone for 15 minutes, so nothing is bid with their money meanwhile.
- **Report a problem** (just **Report** on a phone) is at the top of every auction page. The reports come to your **Commissioner** page ("Problems reported"), with the
  page, the time and the kind of phone; a message at the foot of your screen says when one comes in. **Copy all** there, and paste them to Claude.
- **Start the test over** (Commissioner, "This test") puts every player and budget back and keeps the passwords. Good for trying other
  settings: open **Bid rules and settings** on the same page. "A live night" fills in one player at a time, with teams taking turns;
  nothing changes until you press **Save settings** at the bottom. Everyone's screen says that the test was started over. Then press
  **Start the auction now** again.
- With teams taking turns, a team that doesn't put a player up in time (2 minutes) loses that turn, and it's the next team's. A player in
  its **Nomination queue** can go up by himself instead.
- Someone who signs in to a team the computer was playing takes it over as it stands: its players and money. The computer's private maxes are gone.

An hour is plenty: 10 minutes to sign in and look around, 30 to bid, 10 for a second round with other settings.

## At the end

1. **Results** (in the same row of pages) has every sale, with the price and the years. **Downloads and the sheet copy** saves them.
   Results also has **Enter on Fantrax**, the new contract sheet and **Keep this auction**. Those are for the real auction: after a
   test, leave them, and don't type anything into Fantrax.
2. Copy the problem reports (Commissioner, "Problems reported").
3. **End the auction** (Commissioner) closes it once every player is sold or taken down; **Reopen** undoes that. For a test you can also just
   leave it.
4. Close it: way A, delete the codespace (step 3 above); way B, press Ctrl+C in the window.

The real auction isn't this one started over: it's set up new, on a server that stays on. [AUCTION_SUMMER.md](AUCTION_SUMMER.md) has
the steps and the dates.

## Good to know

- **The address changes each time you start it.** The test itself is kept (the folder `auction-test`), so send the new link it prints;
  the passwords stay the same.
- These free addresses come with no promise that they stay up, and a computer that sleeps stops the auction for everybody. That's fine for an
  evening, and why the real auction needs an always-on server ([AUCTION_ROOM.md](AUCTION_ROOM.md), "Hosting").
- On a `trycloudflare.com` address the top of the room says **Connected (checking every few seconds)** rather than **Live** (on a phone, just a green dot): these
  addresses hold live updates back, so the room asks for news every 3.5 seconds instead. Bids show up to four seconds late, and
  nothing else is different.
- **Sounds** (the bell, "Turn all on") are for the room open on the screen, and the screen stays on while clocks are short: try them on an iPhone and an Android phone, with the phone
  on silent and off it, and after locking it for a minute. They've only been tested in Chrome on a computer so far.
- Alerts with the room closed work in a test too (the bell, "Turn on", then "Send a test"). On an iPhone the site has to be on the Home Screen first; the room
  says how.
- A test and the real auction are separate from the start: a test can't be turned into the real one, and the computer never plays
  in the real one.

What was checked here: the whole evening in a browser against the computer's teams
(`tools/test/auction_testnight_browser_check.js`), the server's side and the starter with a stand-in for `cloudflared`
(`tools/test/check_auction_testnight.js`), and the Codespace's setup command and starter in the same system image a Codespace uses.
**Not yet tried:** a real `trycloudflare.com` address. Try it alone once before you invite people.
