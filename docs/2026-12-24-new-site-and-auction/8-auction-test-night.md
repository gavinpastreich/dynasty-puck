# Trying the auction room with people

**Do this now, alone, once** (15 minutes, free): start it as below, sign in on your phone too, and bid against the
computer. Then pick an evening and invite people. Two or three are enough: the computer plays the other teams.

A test is the real room with quick clocks. It says "Test auction. Nothing counts." at the top of every page.

## Start it: pick one way

**A. In your browser, nothing to install** (GitHub Codespaces: a computer at GitHub runs the room. 60 hours a month are free, no card needed)

1. On a laptop, signed in to GitHub, open <https://codespaces.new/gavinpastreich/dynasty-puck/tree/claude/happy-lamport-cxojhx> and press **Create codespace**.
2. Wait 2 or 3 minutes. A programmer's editor opens. You only need the window at its bottom, called Terminal: when it's ready, it says
   "1. Open this link", with a long link under it.
3. Hold Ctrl (on a Mac: Cmd) and click that link. Asked about an external website? **Open**. You see a page called "Sign in & set up".

Keep the editor's page open until you're done. Closed by accident, or the laptop fell asleep? The room goes on for about half an hour: open the page again from
<https://github.com/codespaces> (click its name), and it shows the link again. After 12 hours GitHub stops it, so start on the day itself.

**B. On your own computer** (Windows or Mac; about 10 minutes the first time, free)

1. Install [Node](https://nodejs.org): the big **LTS** button, then keep pressing Next. (Have it? It has to be 22 or newer.)
2. Download [the project](https://github.com/gavinpastreich/dynasty-puck/archive/refs/heads/claude/happy-lamport-cxojhx.zip) (about 45 MB) and unpack it.
   Windows: right-click it, **Extract All**. Mac: double-click it.
3. Open a command window **in the unpacked folder that has `tools` in it**.
   Windows: open that folder, click the address line at the top of the window, type `cmd`, press Enter.
   Mac: open Terminal, type `cd` and a space, drag the folder onto the window, press Enter.
4. Type this and press Enter: `node tools/auction-server/test-night.js`
   The first time it says that Cloudflare's free `cloudflared` is missing, with the one line that installs it on your computer (no account). Do that, then type the line above again (Windows: in a new window, opened as in step 3).
5. It says "1. Open this link", with a long link under it. Hold Ctrl (on a Mac: Cmd) and click it, or copy it into your browser. You see a page called "Sign in & set up".

Keep that window open, the lid up, the charger in and sleep switched off until you're done: this computer is the room.
(Only a look around, for you alone? Add `--no-tunnel` to the line: nothing goes on the internet, and `cloudflared` isn't needed.)

## Set it up and invite people

1. On that page (only for you: its link holds the setup key) everything is filled in: 8 players up at once, 3 minutes each,
   at least 45 seconds left after a bid. Pick **Your own team** if you want to bid too. To try contract calls as well, tick **Contract calls first**;
   everyone then makes theirs before you start. Further down, press **Create the auction**.
2. A box with 15 passwords opens. Press **Copy a message for the group chat** and send it, with the time you'll start. It has the link, the three steps to
   get in, a link to the quick guide and every team's password. [A picture](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/TEST_NIGHT_FOR_THE_CHAT.png) to go before it.
   For whoever won't read a guide: [`AUCTION_IN_40_SECONDS.mp4`](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_IN_40_SECONDS.mp4), a short film without sound. Open it on GitHub, download it and attach it in the chat.
3. Press **Save them all to a file**: that has your own password too, the commissioner's, which isn't in the message.
   Closed the box too soon? The top of the page can show them again.
4. Press **Done: to the Commissioner page**. The top line there counts who has signed in. When people are in, press **Start the auction now**, then **Open it**.
   Within half a minute the first players are up.

**Somebody else runs it**, for example the league's commissioner? Send them the commissioner's password from that file, to them alone. They open the message's link, pick
**Commissioner (no team)**, the last one under "Your team", and do the rest from there (their part is on page 4 of [`AUCTION_FOR_THE_COMMISSIONER.pdf`](6-auction-for-the-commissioner.pdf)).
Keep the room switched on: only you can start it again.

To bid from your phone as well, open the message's link there and sign in as your team. Everyone in one room? **Board for a second screen**,
a button in the Room, is for a big screen: until the auction opens it shows a QR code that takes a phone to the sign-in page.

## During the test

An hour is plenty: 10 minutes to sign in and look around, 30 to bid (then **Last players**), 10 for a second round with other settings.

**Everyone** has a **Things to try** list on the Room page (on a phone, a line above the players; tap it). It ticks itself. **Report a problem** (**Report** on a phone)
is at the top of every auction page; the reports come to your Commissioner page. **Done** puts one away.

**You**, on the **Commissioner** page (the row of pages at the top; on a phone **More** at the bottom), from the top:

| To … | Press |
| --- | --- |
| stop every clock | **Pause** (everyone sees your reason), then **Resume**. It asks how many minutes every player gets at least: leave the 1. |
| make it faster or slower | **Change the clocks**, also while players are up |
| tell everybody something | **Announce** |
| take back a bid | **Undo last bid**, next to the player |
| fix a wrong winner or price | **Correct the sale**, under Sales |
| enter a trade two teams just made | **Enter a trade**, a closed line under Teams: pick both teams and what each gives, then press **Enter the trade**. **Take it back**, under it, undoes it. |
| settle "I bid before the clock ran out" | **Show refused bids**, under Problems reported: when the bid got there and when his clock ran out, to the second. To give everyone another go: **Back up for bids**, under Sales. Every team is told. |
| help someone who lost their password | **New password**, next to the team (under Teams). Send them the message. The old one stops working, and the computer leaves their team alone for 15 minutes. |
| end the evening | **Last players**: nobody new goes up, not from the computer either, and it ends by itself when the ones who are up are sold (about 3 minutes). It can also happen at a set time, without you. |
| do it again | **Start the test over**, beside Problems reported (**Reports** at the top goes there): every player and budget is back, contract calls are open again, the passwords stay. To try other rules, open **Bid rules and settings**, choose one ("A live night" is one player at a time, teams taking turns), press **Save settings**, then **Start the auction now**. |

With teams taking turns, a team that doesn't put a player up within 2 minutes loses that turn. Somebody who signs in to a team the computer was playing takes it over as it stands.

## At the end

1. **Copy all** under "Problems reported" (Commissioner), and paste it to Claude. That's what the evening is for.
2. **Results** has every sale, who won whom for how much and how many years; **Results CSV**, at its end, is a file for Excel. Leave **Enter on Fantrax**, the contract sheet and **Keep this auction** alone: those are for the real one.
3. Close it. Way A: <https://github.com/codespaces>, the "…" next to it, **Delete** (forgotten, it stops by itself some hours after the last person
   left, and GitHub deletes it a month later). Way B: Ctrl+C in the window. The test stays in the folder `auction-test`, next to `tools`.

**Again next week?** Way B: the same line, in the same folder. Send everyone the new link (the passwords stay the same) and press **Start the test over**. Way A: don't delete the codespace, open its page again. Deleted? Start from the top.

The real auction is set up new, on a server that stays on. Steps and dates: [AUCTION_SUMMER.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_SUMMER.md).

## Good to know

- **It stopped** (the computer restarted, the window got closed)? Everybody reads "Not up to date", and nobody can bid. Start it again: way A, open its page again;
  way B, the same line. The test goes on where it was, **paused**, at **a new address**. Send everyone the new link and open it yourself: whoever was
  signed in still is, and the passwords stay the same. When people are back, press **Resume**. That's also how to go on another day.
- **"No connection" on one phone only?** It's that phone, or an old link: the newest one in the chat counts.
- The room may say **Connected (checking every few seconds)** instead of **Live** (on a phone, just a green dot): bids then show up to four seconds late. Nothing else is different.
- **Not tried yet**: a real `trycloudflare.com` address (that's why you go first, alone), and the sounds on an iPhone or an Android phone. Try those on
  silent too, and after locking the phone for a minute.
- Alerts with the room closed work in a test too (**Alerts**, "Turn on", then "Send a test"). On an iPhone the site has to be on the Home Screen first; the room says how.
- The quick guide in the message is about the real auction: longer clocks, and contract calls, which a test skips unless you ticked them.
