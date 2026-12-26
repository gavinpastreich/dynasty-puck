# The prospect draft on your own computer

For whoever hosts it, on a Windows PC or a Mac. It is the auction's program ([`AUCTION_AT_HOME.md`](AUCTION_AT_HOME.md)) with a second room: the draft has a window, an address and a folder of its own, and both can
run on one computer at the same time. What is the same is written there and only named here.

**The auction is or was on this computer? Then it is two minutes:** the one line of step 2, and step 4. Nobody needs a new password.

A draft without a time limit takes days, and the computer needn't be on for all of them. While it is off nobody can pick and no message goes out, but nobody loses a turn, and it goes on by itself where it was.

The program ran on a real Windows and a real Mac that GitHub lends, beside the auction (December 26, 2026). **Not tried yet:** Tailscale itself (a stand-in made the address there), and these steps by a person at home.

## Set it up

1. **Two free programs and the code**: step 1 of the auction's paper. Is the auction on this computer? They are there.
   (No file `start-draft-at-home.bat` in the project's folder `tools/auction-server`? Then the draft's part is still on staging only, waiting for the owner's yes. Ask Claude for that version.)
2. **An address of its own.** Open the window for typing as in step 2 of the auction's paper (Windows: the "Command Prompt" as administrator). No auction on this computer? Then first do the rest of that step 2: the line with
   the name, and the two settings under it. Now this line, Enter after it:
   ```
   tailscale funnel --bg --https=8443 8811
   ```
   The draft's address is the computer's with `:8443` behind it, like `https://dynasty-auction.tail1234.ts.net:8443`. The auction keeps the one without. Both stay the same, after a restart too.
   (A network at work or at school may not let such an address through. On mobile data it works.)
3. **A folder for the copies**: step 3 of the auction's paper. Where the auction makes its copies, the draft's go to the same place by themselves, in a folder beside them.
4. **Start the room.** After the real auction is set up, not before, if the teams are to keep their passwords.
   - **On the auction's computer:** Windows: in the unpacked folder open `tools`, then `auction-server`, and double-click `start-draft-at-home.bat`. Mac: open the window as in step 4 of the auction's paper and type `node tools/auction-server/home.js --draft`.
     It takes the address and the folder for the copies from the auction. The auction's own window can stay open or closed.
   - **On another computer:** open the window as in step 4 of the auction's paper and type this as one line, with your address and your folder:
     ```
     node tools/auction-server/home.js --draft --address https://dynasty-auction.tail1234.ts.net:8443 --copy-to "D:\draft copy"
     ```
     Is that folder the one with the auction's copies, shared with this computer? Then the teams keep their passwords here too.

   The window says "Nothing is set up yet. Open this link", with a link only for you. It opens a form with the setup key already in it:
   - **Passwords**: "The ones the teams have in the auction". New ones are shown once, at the end: save the list, and send each team its own.
   - **Time per pick**: "No limit", as always. The rest can stay as it is; all of it can be changed later in the room.
   - **A try-out**: tick it to try things (step 6), not for the real draft.

   Press **Set it up**, then **Copy**: that is the message for the group chat, with the link. **To the room**, and **Start the draft** when it's time.
5. **Keep the computer on**: step 5 of the auction's paper. To have the draft start by itself on Windows, do the same with `start-draft-at-home.bat`. Both shortcuts can be in that folder.
6. **Try it first**, as a try-out: start it, make a pick, restart the computer. The window comes back (Mac: start it), the link is the same, your phone is still signed in, and the same team is up. There is nothing to press.
   With two or three others: the last page of [`DRAFT_FOR_THE_COMMISSIONER.pdf`](DRAFT_FOR_THE_COMMISSIONER.pdf) has twelve things to try in half an hour. Send each of them the link and their team's password, and the commissioner's password only to whoever runs the draft.

**The real draft after a try-out:** Ctrl+C in the draft's window (Windows may ask "Terminate batch job (Y/N)?": Y and Enter), then `node tools/auction-server/home.js --draft --new-setup-key`. It prints a new setup link: open it signed in as the commissioner, leave "A try-out" off, and type START OVER when it asks.
The link for everybody stays the same.

**So that everybody finds the room in the menu:** set `draftRoom` to `"menu"` in `config/league.json`, or tell Claude "show everybody the draft room". Until then only a device that has opened a link to it has it there.

## While it runs

Every ten minutes the window writes a line: "all is well · 1.05: … is up since Thu, Jul 15, 7:52 AM · 4 of 42 picks made". (All of them are also in `host.log`, in the draft's folder.)

| What happened | What to do |
| --- | --- |
| The computer restarted, the power was out, the window got closed, the computer slept, or you switched it off for the night | Start it again (step 4, without address and folder: it remembers them). No pick is lost, the same team is still up, and nobody presses anything. The room tells everybody from when to when it was away. |
| "PAUSED" | Only with a time per pick, when it was off for more than a minute, or after going on with a copy: open the room as the commissioner and press **Go on**. Each team has the time it had left. |
| "NOBODY CAN REACH …" | The line says whether the internet is gone (router) or the address (is Tailscale running and signed in?). Nobody loses a turn, and it goes on by itself. |
| "… LEADS TO THE AUCTION, NOT HERE" | The line of step 2 once more, as it stands there. |
| A team doesn't pick for a day | The room says so to the commissioner after 24 hours, with a button to pick for them and one to skip: they can pick later. |
| "The draft is running already" | Fine: it was started twice. Close this window, leave the other open. |
| The commissioner's password is lost | Ctrl+C, then `node tools/auction-server/home.js --draft --new-commish-password`, then start it again. |
| "CAN'T SAVE", "THE COPY DOESN'T WORK", "CLOCK", a title that says "Select", the code needs an update | As in [the auction's table](AUCTION_AT_HOME.md#while-it-runs). A draft needn't be paused for any of it, unless it has a time per pick. |

## The computer breaks: somebody else goes on

As in [the auction's paper](AUCTION_AT_HOME.md#the-computer-breaks-somebody-else-goes-on), with the address of step 2 here and this line:

`node tools/auction-server/home.js --draft --address https://dynasty-auction.tail1234.ts.net:8443 --from "D:\auction copy"`

It says from when the copy is, and is paused. Tell the league which pick was the last one, then press **Go on** in the room. Did the auction run on that computer too? Then its line there as well: each has its own window.

## When it's over

1. In the room, **More** → **Results and files**. "Copy" gives the picks as Fantrax wants them typed in. "File with position, club and trades" is the one HQ reads next season: it goes on GitHub with that season's files ([COMMISSIONER.md](COMMISSIONER.md), "New season checklist").
2. Nothing needs the room after that. Ctrl+C, and Windows: its shortcut out of the startup folder.
3. In an administrator's window, the line of step 2 with `off` behind it: `tailscale funnel --bg --https=8443 8811 off`. It takes only the draft's address off the internet. (**Not** `tailscale funnel reset` while the auction's room is still needed: that takes both.)
4. In the folder `DynastyPuck`, `draft-2027` can go, and so can its copy. Leave the auction's beside it until its paper says so.

**Next summer** the draft has a new folder, `draft-2028`, and asks to be set up again.
