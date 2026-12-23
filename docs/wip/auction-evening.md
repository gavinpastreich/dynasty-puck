# One evening in the auction room (item 10.4)

Played on December 23, 2026 on the real server with the real team list, cap and pool: ten browsers (seven managers on phones and a
laptop, one who only used My plan, the commissioner, a TV) and scripted managers for the rest. Sign-in, contract calls, 96 sales, a pause, two
server restarts, a night in between, a team that dropped out, results, exports. At the end the money, spots and years of all 14 teams, the
Results CSV, the contract sheet rows and the "Enter on Fantrax" list matched a separate count from the bid history.

| Who | What happened | How bad | Now |
| --- | --- | --- | --- |
| Everyone | The server was away 12 s with 12-second clocks: two players sold while nobody could bid | wrong | the clocks stand still for that time, 15 s at least after it |
| Poor line | After "never arrived", a server restart forgot it: the bid could still have come in later | wrong | kept on the disk |
| Commissioner | "Bid for a team" kept the price it opened with, so the bid was refused | wrong | price, clock and amount follow |
| Commissioner | "I bid in time" couldn't be answered: refused bids were only in a file on the server | stopped | listed under Problems reported, to the second |
| Lost one | A wrong password was answered at the foot of the screen, under the keyboard | stopped | said under the box, with who to ask; "Show it" |
| Eager one | Half the taps were held back: the cards changed places on every bid | annoyed | players stay in place on live clocks, a shorter hold, a faded button |
| Phones | Messages at the foot were hidden by the keyboard | annoyed | shown above it |
| Phones | The first screen was all notices, no player on it | annoyed | notices on one line, your turn first |
| Slow one, scrolled down | A lost bid's answer was a box above the screen | annoyed | also a message on the screen |
| Slow one | Nominate kept the last search ("No player matches") | annoyed | cleared after a nomination |
| Commissioner | Typed 45 minutes with 12 seconds after a bid; nothing said so | guessed | the settings point it out |
| Commissioner | "Tick anyway" named a box that isn't there | guessed | the words on the button |
| Commissioner | "Bid for a team" could be tapped in a pause, and refused only after typing | annoyed | off while paused |
| Commissioner | A sale over the limit asked "are you sure?", then refused | annoyed | refused at once |
| TV | "Starting in a minute" stayed all night; a team that dropped out had -3 spots | wrong | ten minutes; 0 |
| My plan | Two orange Bid buttons at once | guessed | one |
| Phones | "5 bids" was 36 px to tap; the ten-second line covered a card's last line | annoyed | 41 px; over the closing time |

Not decided here (league rules):

- What happens to the players and cap space of a team that drops out mid-auction. The commissioner can set its spots to 0 or give its
  sales back one by one; nothing says which is right.
- Whether a bid the server refused as too late can be honored. The list shows the facts, not a ruling.
- 15 seconds after a short stop is a default, not a rule anyone chose.

A server killed outright (not stopped) knows when it last ran to within ten seconds, or two with less than a minute on a clock. The clocks
can get that much more than the stop took, never less.

# A test evening by people who had never seen the room (item 12.7)

Played on December 23, 2026 with `test-night.js` on this computer: a commissioner with only `AUCTION_TEST_NIGHT.md`, word for word, and three
managers on phones (390 px, 360 px, 390 px with text at 130%) with only the group message and the quick guide. The computer played the
other teams. Signing in, money, two players followed, nominations, bids, maxes, one lost, one won, a missed turn, a closed browser, a
lost password, a second round by turns, the end.

| Who | What happened | How bad | Now |
| --- | --- | --- | --- |
| Everyone | After "Start the test over" nobody was told anything again: not "You won", not "Your turn ran out" | wrong | an open page gets the new auction's news from its first line |
| Lost their password | The computer took the team over within seconds and bid with its money | wrong | it leaves the team alone for 15 minutes |
| Everyone | In a pause, a player's card said "closing…" and lost its Bid buttons once his time would have been up | wrong | "paused", with the time he has left |
| Outbid one | A player they had bid on was sold: his card was gone and nothing said to whom | stopped | "Seth Jones went to mcianfrani for $6.2M", also for players on their list |
| Everyone | The commissioner started the test over: bids, players and clocks were gone, with no word why | stopped | a note at the top says so |
| Big text | Tapped "Players" in the site's menu, and found no way back and no sign the auction was going on | stopped | a button at the foot of every other page: "Back to the auction (3 up)", or "outbid on 1", or your turn |
| All three | The message didn't mention the quick guide, which wasn't on the site either | stopped | a link in the message, on the sign-in page and on Rules |
| All three | The guide says 24 hours, two nominations and contract calls; the test had 3 minutes, one and none | guessed | the guide, the message and Rules say which times are whose |
| Commissioner | After the end, Results asks to type everything into Fantrax and to make next season's sheet | guessed | a test says at the top of it: nothing here has to go anywhere; the guide says it too |
| Commissioner | "A live night" was filled in but nothing changed: it has to be saved, further down | guessed | a line stays there: nothing changes until you press Save settings |
| Commissioner | A problem report came in without a word, on a card far down the page | annoyed | a message on the screen |
| Missed a turn | Nothing said what happens when the time runs out | guessed | "After that it goes to the next team", and a message when it has |
| Waiting for a turn | "The board is full": looked for something on the Board page | guessed | "One player at a time: the turn starts when this one is sold" |
| 390 px | $22.0M of cap space, but "Can bid up to $15.0M": where is the rest? | guessed | My team says it: $1.0M is kept back for each other open spot |
| 360 px | Results named teams by two letters | guessed | the team's name under the player's |
| New to it all | "Words on this page" had none of the room's words | guessed | nominate, max bid, can bid up to, nomination queue, HQ estimate |
| All three | Contract calls: a sentence about projected calls, and no idea whether to do something | guessed | "Nothing to do here in this auction" first |
| 360 px, big text | My plan spoke of a "real plan" they never made; its four numbers ran together | annoyed | said only when there is one; two by two |
| Phones | The hints in the search and chat boxes were cut off | annoyed | shorter ones |
| Before the start | "Nobody is up until the auction opens" didn't say who opens it | annoyed | "when the commissioner starts it", or the time |
| Signed out | Market, Board, Bid history, Contract calls and Results all said the same sentence (item 12.6) | annoyed | each says what will be there, and from when |

Worked at the first try: signing in without the dash or capitals, a max against another manager's, the reason a bid is too high, "Since you
were last here", undoing a bid, correcting a sale, the new password's message, a report, an announcement.

Not decided here (league rules):

- A missed turn costs the whole turn: the team waits a full round. It could also get a second chance at the end of the round.
- Whether anybody may bid for a team whose manager can't get in. In a test the computer now waits 15 minutes. In the real auction nobody does
  unless the commissioner bids for them.
- How long a turn is on a live night (2 minutes) and whether a missed one should take a player from the team's list by itself: now only
  if the manager has turned the queue on.
