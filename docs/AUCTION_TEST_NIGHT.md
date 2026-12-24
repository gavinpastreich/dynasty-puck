# Trying the auction room with people

**Do this now, alone, once** (15 minutes, free, nothing to rent): start it as below, open the link on your phone too, and bid against the
computer. Then pick an evening and invite people. Two or three are enough: the computer plays every team nobody has signed in to.

A test is the real room with quick clocks. It says "Test auction. Nothing counts." at the top of every page.

## Start it: pick one way

**A. In your browser, nothing to install** (GitHub Codespaces; the free plan has 60 hours a month, on the machine it offers first)

1. Open <https://codespaces.new/gavinpastreich/dynasty-puck/tree/claude/happy-lamport-cxojhx>, signed in to GitHub, and press **Create codespace**.
2. Wait 2 or 3 minutes. At the bottom, a window called Terminal prints a link: the setup link.

Start it on the day itself: GitHub stops every codespace after 12 hours. Its name on <https://github.com/codespaces> starts it again; the
test is kept, the address is a new one.

**B. On your own computer.** You need [Node 22 or newer](https://nodejs.org), a copy of the branch `claude/happy-lamport-cxojhx`, and Cloudflare's free `cloudflared` (no account):
`winget install --id Cloudflare.cloudflared` on Windows, `brew install cloudflared` on a Mac. Then, in the project's folder:
`node tools/auction-server/test-night.js`. It prints the setup link. The computer has to stay on and awake, with that window open.
Only a look around by yourself first? Add `--no-tunnel` to that line: no `cloudflared` needed, but then nothing except this computer gets in, your phone neither.

## Set it up and invite people

1. **Open the setup link** (it's only for you: it holds the setup key). Everything is filled in: 8 players up at once, 3 minutes each,
   at least 45 seconds left after a bid. Pick **Your own team** if you want to bid too. To try contract calls as well, tick **Contract calls first**;
   everyone then makes theirs before you start. Press **Create the auction**.
2. In the box that opens, press **Copy a message for the group chat** and send it, with the time you'll start. It has the link, the three steps to
   get in, a link to the quick guide and every team's password. A picture to go before it: `docs/TEST_NIGHT_FOR_THE_CHAT.png`.
   And for whoever won't read a guide: [`AUCTION_IN_40_SECONDS.mp4`](AUCTION_IN_40_SECONDS.mp4), a short film without sound of a manager signing in, bidding, setting a
   max and putting a player up. Open it on GitHub, download it and attach it in the chat.
3. Press **Save them all to a file**: that has your own password too, the commissioner's, which isn't in the message. (Closed the box too soon? The top of
   the page can show them again until you close or reload it.)
4. Press **Done: to the Commissioner page**. When people are in, press **Start the auction now**.

**Somebody else runs it**, for example the league's commissioner? Send them the commissioner's password from that file, to them alone. They open the message's link, pick
**Commissioner (no team)**, the last one under "Your team", and do the rest from there (their part is on page 4 of [`AUCTION_FOR_THE_COMMISSIONER.pdf`](AUCTION_FOR_THE_COMMISSIONER.pdf)).
Keep the room switched on: only you can start it again.

To bid from your phone as well, open the message's link there and sign in as your team. Everyone in one room? **Board for a TV**,
a button at the bottom of the Room, puts the auction on a big screen: until it opens it shows a QR code that takes a phone to the sign-in page (also under
Commissioner → Server → **Sign-in page**).

## During the test

An hour is plenty: 10 minutes to sign in and look around, 30 to bid (then **Last players**), 10 for a second round with other settings.

**Everyone** has a **Things to try** list on the Room page (on a phone, a line above the players; tap it). It ticks itself. **Report a problem** (**Report** on a phone)
is at the top of every auction page; the reports come to your Commissioner page with the page, the time and the kind of phone. **Done** puts one away.

**You**, on the **Commissioner** page (the row of pages at the top; on a phone, slide it sideways), from the top:

| To … | Press |
| --- | --- |
| stop every clock | **Pause** (everyone sees your reason), then **Resume**. It asks how many minutes every player gets at least; OK is the usual. |
| make it faster or slower | **Change the clocks**, also while players are up |
| tell everybody something | **Announce** |
| take back a bid | **Undo last bid**, next to the player |
| fix a wrong winner or price | **Correct the sale**, under Sales |
| enter a trade two teams just made | **Enter a trade**, a closed line under Teams: pick both teams and what each gives, look at both caps before and after, press **Enter the trade**. **Take it back**, under it, undoes all of it. |
| settle "I bid before the clock ran out" | **Show refused bids**, under Problems reported: when the bid got there and when his clock ran out, to the second. To give everyone another go: **Back up for bids**, under Sales. Every team is told. |
| help someone who lost their password | **New password**, next to the team (under Teams). Send them the message. The old one stops working, and the computer leaves their team alone for 15 minutes. |
| end the evening | **Last players**: nobody new goes up, not from the computer either, and it ends by itself when the ones who are up are sold (about 3 minutes). Everybody is told. You can also set a time for it ("At a set time"), and it happens without you. |
| do it again | **Start the test over**: every player and budget is back, contract calls are open again, the passwords stay. To try other rules, open **Bid rules and settings**, choose one ("A live night" is one player at a time, teams taking turns), press **Save settings**, then **Start the auction now**. |

With teams taking turns, a team that doesn't put a player up within 2 minutes loses that turn. A player in its **Nomination queue** can go up by himself instead.
Somebody who signs in to a team the computer was playing takes it over as it stands.

## At the end

1. **Copy all** under "Problems reported" (Commissioner), and paste it to Claude. That's what the evening is for.
2. **Results** has every sale if anybody wants to look back. Leave **Enter on Fantrax**, the contract sheet and **Keep this auction** alone: those are for the real one.
3. Close it. Way A: <https://github.com/codespaces>, the "…" next to it, **Delete** (forgotten, it stops by itself some hours after the last person
   left, but keeps using storage). Way B: Ctrl+C in the window.

The real auction isn't this one started over: it's set up new, on a server that stays on. The steps and dates: [AUCTION_SUMMER.md](AUCTION_SUMMER.md).

## Good to know

- **The computer restarted, or the window got closed?** Start it again with the same line (way A: open the codespace again). The test goes on where it was: after
  more than a minute away it's **paused**, so tell everyone, then press **Resume**. If the time it should open by itself went by meanwhile, it opens as soon as it's back.
- **The address changes each time you start it.** Send everyone the new link, and open it yourself too: the passwords stay the same, yours is in the file you saved.
- The room may say **Connected (checking every few seconds)** instead of **Live** (on a phone, just a green dot). These free addresses hold live updates back, so bids show up to four seconds
  late. Nothing else is different.
- **Not tried yet**: a real `trycloudflare.com` address (that's why you go first, alone), and the sounds on an iPhone or an Android phone. Try those with the phone on
  silent and off it, and after locking it for a minute.
- Alerts with the room closed work in a test too (**Alerts**, "Turn on", then "Send a test"). On an iPhone the site has to be on the Home Screen first; the room says how.
- The quick guide in the message is about the real auction: longer clocks, and a part on contract calls, which a test skips unless you ticked **Contract calls first**.
