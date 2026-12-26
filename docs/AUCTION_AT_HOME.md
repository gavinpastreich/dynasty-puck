# The real auction on your own computer

For whoever hosts it: a Windows PC or a Mac that stays on, awake and online for the whole auction, a week or two. You needn't be a programmer: every line to type is here, and when something
doesn't look as it says here, give Claude what the window says. (A test night is simpler and needs none of this: [`AUCTION_TEST_NIGHT.md`](AUCTION_TEST_NIGHT.md).)

**Do steps 1 to 6 in spring, with a test auction** (about an hour). The program ran on a real Windows and a real Mac that GitHub lends (December 26, 2026): on Windows the plug was pulled three times in the middle
of bids, and every confirmed bid was there again. **Not tried yet:** Tailscale itself (a stand-in made the address there), and these steps by a person at home (Tailscale's own
pages don't agree on whether step 2 works with its Mac app: of two computers, take the Windows PC).
Whoever can open the auction's folder on your computer, or its copy, could read the private max bids there.

## Set it up

1. **Two free programs and the code.** [Node](https://nodejs.org) (the big **LTS** button, then Next). [Tailscale](https://tailscale.com/download), which gives your computer its address: sign in
   with an account you could hand on, the league's mailbox for example. [The project](https://github.com/gavinpastreich/dynasty-puck/archive/refs/heads/main.zip): unpack it (Windows: right-click, **Extract All**).
   (No file `tools/auction-server/home.js` in it? Then this program is still on staging only, waiting for the owner's yes. Ask Claude for that version.)
2. **An address that stays.** Windows: Start, type `cmd`, right-click "Command Prompt", "Run as administrator". Mac: open Terminal, and type `/Applications/Tailscale.app/Contents/MacOS/Tailscale` where it says
   `tailscale` here. Type these two lines, Enter after each:
   ```
   tailscale set --hostname=dynasty-auction
   tailscale funnel --bg 8810
   ```
   The first names the computer: the name is in the address and stays public. The second shows a link the first time, to a page that asks whether to allow "Funnel": yes. Then it prints your address,
   like `https://dynasty-auction.tail1234.ts.net`. Note it down. It stays the same, after a restart too.
   - Windows: right-click Tailscale's icon near the clock, "Preferences", "Run unattended".
   - On [Tailscale's page of machines](https://console.tailscale.com/admin/machines), "…" next to yours, "Disable key expiry". Otherwise it signs itself out after 180 days, maybe in the middle of the auction.
3. **A folder for the copies**, in OneDrive, Google Drive or Dropbox, shared with the one person who would take over if your computer breaks.
4. **Start the room.** Open a command window in the unpacked folder that has `tools` in it (Windows: click the address line at the top of that folder's window, type `cmd`, Enter. Mac: in Terminal, type `cd` and a space, drag the
   folder onto the window, Enter). Type this as one line, with your address and your folder:
   ```
   node tools/auction-server/home.js --address https://dynasty-auction.tail1234.ts.net --copy-to "D:\auction copy"
   ```
   It says "Nothing is set up yet. Open this link", with a link only for you: the setup form. Pick the test there for now. A brand-new address can take ten minutes to work: until then the window says that nobody can reach it.
   Then open your address with `/api/status` behind it on a phone with Wi-Fi off: a line that begins with `{"ok":true` is right.
5. **Keep the computer on.** Charger in, a cable to the router if you can.
   - Windows Settings: System, Power, never sleep when plugged in (a laptop: and do nothing when the lid closes). Accounts, Sign-in options, "Use my sign-in info to automatically finish setting up" on. The day before the auction:
     Windows Update, "Pause updates", as far as it goes (five weeks). To have the room start by itself: in `tools\auction-server`, double-click `start-at-home.bat` once. If Windows warns, untick "Always ask before opening this file" and run it (it says the auction is running already: right). Then right-click it (Windows 11: "Show more options"), "Send to", "Desktop (create shortcut)"; press the Windows key and R, type `shell:startup`, Enter; move the shortcut into that folder.
   - Mac: keep the lid open; the program keeps it awake. Switch automatic updates off for these weeks. After a restart, type the line of step 4 again, up to `home.js`.
6. **Try the bad days now.** Start the test (Commissioner page), put a player up, then restart the computer: the window comes back (Mac: start it), the link is the same, your phone is still signed in, and the auction is paused if it was off for over a minute. Press **Resume**. Pull the internet cable for two minutes: the
   window says so, nobody is sold, and it comes back paused.

**The real auction, in June:** Ctrl+C in the window, then `node tools/auction-server/home.js --new-setup-key`. It prints a new setup link: open it signed in as the commissioner. The rest is in [`AUCTION_SUMMER.md`](AUCTION_SUMMER.md).
Notifications on phones work from here; emails don't without a mailbox to send from (ask Claude, if the league wants them).

## While it runs

Look at the window once a day: every ten minutes it writes a line, "all is well" (all of them are also in `host.log`, in the auction's folder). From then on the line to start it is just `node tools/auction-server/home.js`: it remembers the rest.

| What happened | What to do |
| --- | --- |
| The computer restarted, the power was out, the window got closed, the computer slept | Start it again (Windows does it itself after step 5; after a power cut somebody has to switch it on and sign in). No confirmed bid is lost. Off for more than a minute: the auction is paused from the moment it stopped, and the commissioner presses **Resume**. |
| "NOBODY CAN REACH THE ROOM" | The line says whether the internet is gone (router) or the address (is Tailscale running and signed in?). Nobody is sold meanwhile. It comes back by itself: after more than a minute paused, so **Resume**. |
| "THIS COMPUTER'S CLOCK IS … MINUTES FAST" (or slow) | **Pause**, set the clock as it says, **Resume**. Summer time changes nothing. |
| "CAN'T SAVE" | The disk is full, mostly. Free some space: it goes on by itself. |
| "THE COPY DOESN'T WORK" | The auction goes on. Is the cloud program running, the folder still there? |
| Windows: "Terminate batch job (Y/N)?" after Ctrl+C | Y and Enter: everything is kept already, and the window closes. |
| "The auction is running already" | Fine: it was started twice. Close this window, leave the other open. |
| Windows: no new line for an hour, the title says "Select" | A click into the window stops its writing, and the copies with it. The auction goes on. Press Esc. |
| The commissioner's password is lost | Ctrl+C, then `node tools/auction-server/home.js --new-commish-password`, then start it again. |
| The code needs an update | Claude says when. The commissioner presses **Pause**. Download the project again and unpack it beside the old one, Ctrl+C, start it in the **new** folder, look the sales over, **Resume**. The auction isn't in the project's folder, so it comes along. Windows: the shortcut of step 5 again, in place of the old one. |

## The computer breaks: somebody else goes on

The copy is a minute or two old. That person needs the shared folder and, to keep the address, the Tailscale account.

1. The old computer stays off. (Switched on by mistake, it sees the newer copy and doesn't start a second room.)
2. On [Tailscale's page of machines](https://console.tailscale.com/admin/machines), "…" next to the old one, "Remove". Then steps 1, 2 and 5 on the new computer: with the same account and name it gets the same address.
3. `node tools/auction-server/home.js --address https://dynasty-auction.tail1234.ts.net --from "D:\auction copy"`

It says from when the copy is, and is paused. The same address: nobody has to do anything. A new one: it prints a message for the group chat, and everybody signs in again with their old password. Bids made after the copy are gone:
tell the league, give them time to look, then **Resume**. Back to the first computer later: Ctrl+C here, and the same line there.

## When it's over

1. First the results: everything under "To end it" in [`AUCTION_SUMMER.md`](AUCTION_SUMMER.md).
2. **The room is needed until September**: "Enter on Fantrax" and its check once HQ is on the new season are pages of it. You can close the window in between. To open it again, type the same line in the **same** unpacked
   folder (a new download may already be on the next season and would look for that summer's auction). The auction stays over; nobody can bid.
3. That check done: Ctrl+C. In an administrator's window as in step 2: `tailscale funnel reset`, which takes the address off the internet (the draft room's too: is that one still running here, then `tailscale funnel --bg 8810 off` instead). Take the shortcut out of the startup folder; sleep and updates back on.
4. Now the folder `DynastyPuck` (in your own user folder, beside Documents) can go, once a draft in it is over as well: delete it, the copies, and the file with the passwords from "Save them all to a file". In the folder itself passwords are only kept scrambled, but the private max bids are readable.

**Next summer, on the same computer:** download the project again (last year's can't set up the new season), check that Tailscale is still signed in, and start at step 2. Each summer has its own folder, `auction-2027`, `auction-2028`: an old one is never touched.
