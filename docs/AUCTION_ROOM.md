# The auction room (replacing CouchManagers)

Status: **prototype on staging** (`/staging/#/auction-room`), built 2026-12-18. Target: the league's free-agent auction in
**summer 2027**, run here instead of on CouchManagers. Nothing on the live site uses it yet.

**To hand to the managers:** [`AUCTION_QUICK_GUIDE.pdf`](AUCTION_QUICK_GUIDE.pdf), two illustrated pages made for a phone, with a
one-page auction-day card for the commissioner as its third page (leave that page out when you send it, or don't: nothing in it is
secret). The site has the same file (`assets/Auction-Quick-Guide.pdf`): the sign-in page, the Rules page and a test's group message link
to it. Rebuild both with `python3 tools/guide/build_auction_guide.py` after the room's pages or rules change: it takes its own
screenshots from a test auction, and the numbers in it come from `config/league.json` and the room's defaults.

**To try it with people, free:** [`AUCTION_TEST_NIGHT.md`](AUCTION_TEST_NIGHT.md): a test auction from your own computer or a GitHub
Codespace, with the computer playing the teams nobody has signed in to.

The room is three parts:

| Part | File | What it does |
| --- | --- | --- |
| Rules engine | `assets/js/auction-core.js` (`window.DPA`, also a Node module) | One auction is one state object; every move is a record given to `DPA.apply`, every clock move is `DPA.tick`. Deterministic: the same records at the same times give the same auction, so the server can replay its own record file to check its saved state. Money is whole hundredths of $1M ($1.0M = 100). |
| Server | `tools/auction-server/server.js` | Plain Node 22, no packages. Holds the one true copy, the team passwords, runs the clocks, writes every change to disk before answering, and pushes each change to every open page within a second (server-sent events). |
| Pages | `assets/js/pages-auctionroom.js` and `pages-auctionplan.js` (staging menu: **Auction room**), `pages-auctiongame.js`, `pages-auctionnight.js`, `pages-auctionrecap.js`, `pages-auctiontest.js` | Room, My plan, Contract calls, Market, Board, Bid history, Results (with How it went), Teams & cap, Rules, Commissioner, Sign in & setup. Also a **practice room**: the same engine in the browser against 13 bots, nothing sent anywhere. |

## For the managers

1. The commissioner sends each manager their team's password and one sign-in link. Open the link, pick your team, type
   the password. Each phone or computer stays signed in (120 days); sign in once per device. In one room, the **Board** on a TV shows the
   sign-in page as a QR code until the auction opens (also under Commissioner, Server, **Sign-in page**). When the commissioner has set
   an opening time, **Add to calendar** (on the sign-in page, in the bar on top and on Contract calls) puts it in a phone's calendar, with the
   day the contract calls close: Google Calendar, or a file for the others (`GET /api/dates.ics`). A time moved later has to be added again.
2. **Room**: every player up for bids, the high bid, who leads and the clock, ending soonest first (on a live evening, with 30 minutes or less for a
   new player and a minute or less after a bid, in the order they were put up, so nothing moves under your thumb). Bid the next step (that button is orange on a player you've
   been outbid on, or who is on your plan or list; plain on the rest), type any bid, or set a
   **max bid**: it bids for you only as far as it must (one step over the next best), like eBay. Nobody else sees your
   max, not even the commissioner; the history shows a max only when it bids. You can set one before a player is put
   up (Set max in Nominate): it bids the moment he's nominated. Put him up yourself and that max is in the box; what you leave there counts. A max only bids what you can afford at that moment, so
   **My team** adds up the ones waiting and says, in amber, when they come to more than your money or open spots (the
   first ones put up would take the money).
3. **Nominate** when you have a nomination (tokens) or it's your turn (turns), with an opening bid of at least the minimum.
   **★ My list**: tap ☆ by any player (in Nominate, or on his card) to follow him. Under **My team** the list shows each
   one: up now (the price, who leads, when it closes), not put up yet (with a Nominate button when you can), or sold (to
   whom, for what), and under it what winning the rest would cost (at your max where you set one, else the HQ estimate,
   with your hometown discount) against the money and open spots you have left, in amber when it's more than you have.
   **My list** above the players shows only them, **My bids** the ones you've bid on (and how many you're outbid on). It's private to your team, like a max bid, and
   follows you to your other devices (in the practice room it stays on this device); with 🔔 Alerts on you're told when
   another team puts one up.
   **Nomination queue**: tap **+ Queue** by a player to line him up, put the list in your order, set an opening bid or a
   max for each, and choose what happens: just keep the list, put them up **as soon as you can nominate**, or (with turns
   and a time limit) only **if your turn runs out**. The server does it, so it works with your phone off. If the league goes
   from turns to tokens there is no turn left to run out: a queue set that way puts nobody up, says so in amber, and its team
   is told (🔔 Alerts too) to choose again. It never spends a nomination on a choice you didn't make. A player who's
   gone by then is skipped. Only you see your queue: not the other teams, not the commissioner, and it isn't in the
   commissioner's download.
4. **Can bid up to** (in the bar at the top) is the most you can bid on one player: your cap space left, keeping the minimum bid for each of your other open spots (and the
   top bid on one player, if the league sets one). The room refuses anything over it and says why. While you type a
   bid, the line under it says how many years it buys, through which season, what you'd pay with a hometown discount,
   the cap space it leaves, and whether it puts you over a later season's cap. Bids are in $M: `5.5`, `$5.5M` and a
   decimal comma (`5,5`, as phones set to French or most European languages type it) are all $5.5M, and so are
   amounts in dollars or thousands (`5500000`, `$5,500,000`, `5500k`); the line under the box shows how it was read,
   and a slip like `5..5` is refused, never read as $55M. A bid at least
   twice HQ's estimate or the current bid (and $3M over it) asks first, with the years it buys, so a slip like `55`
   for `5.5` doesn't go through. A typed bid at least twice what takes the lead (and $2M over it: `8` on a player at $1.0M)
   opens a choice instead: a **max** of that much, which leads for the next step and goes up only as far as it must, or
   the full bid now, which makes it the price at once. If another team's max bid tops yours the moment it lands, the room says so ("Outbid
   at once: … still leads at …") instead of "Bid in", and the card of a player you set a max on says when that max has been topped.
   A max you can't afford yet (no open spots, or not enough cap space) is kept and says so ("It can't bid yet: …");
   it bids for you as soon as you have room, while he's up. Only a max shows as "Your max" on a card, not a plain bid.
   A quick **Bid** tap is held back for a moment, with what changed, when the price moved in the last second or another player
   took that place in the last second and a half: look, and tap again if you still want it. The button is faded meanwhile.
   **Big buttons** (a phone, while the auction runs): one player on the screen, his price, who leads, the clock, your money
   and spots, and one big **Bid** button at your thumb, with +0.5 and +1 (each says what it bids) and **Max or other** under
   it. The other players up are a row of chips along the top. It opens on a player you've been outbid on, then one on
   your plan or list, then the next to close, and goes on to the next when he's sold. One tap in, one tap out (**Full
   room**); the phone remembers. Every limit and question is the room's own.
   While the auction is paused, or overnight when the league takes no bids overnight, the Bid buttons are off and the
   top of the page says why and when they come back; the clocks read "🌙 stopped" and start counting again in the morning.
   Back in the room after a while away, a box at the top says what happened since you were last on that device: what
   you won, the players you were outbid on, clocks the commissioner changed, bids or sales of yours the commissioner undid or
   corrected, players that went to other teams that you'd bid on, your hometown-discount
   players put up, how many players were put up and how many chat messages. **Got it** clears it. Before the start,
   the bar shows the nominations each team starts with and Nominate says when it opens (in your own time). Fields are
   16 px on a phone, so an iPhone doesn't zoom in on every tap.
5. **Bid history** shows every bid, sale and commissioner change, in order. **Teams & cap** shows every team's cap
   space, spots, the most it can bid and next season's room, live; tap a team for its cap sheet: the cap for each season, every
   contract already on the books (HQ's projection marked "~ projected" for an ELC or RFA call not made yet), dead cap,
   traded cap, a total, what it has won and what it leads.
6. **Results** shows who won each player, the winning bid, what he pays and his years (see below).
7. The winning bid sets the contract's term (the league's bands, shown on **Rules**). The team that held a player
   continuously from the trade deadline until he became a free agent pays 10% less than its bid ($0.9M for a $1.0M
   win, as in 2026; "Lowest salary after the discount" sets a floor); the bid still sets the term.
8. **🔔 Alerts** (the button in the room; a note at the top suggests it until you turn them on): get told with the
   room closed when you're outbid, when a player you set a max on is put up (and whether your max leads), when a
   player on your ★ list is put up, when your queue puts a player up for you, when you still have contract calls to make
   a day before they close, when you win a player, when it's your turn to nominate (or, in a slow auction, when you get a nomination back after having none
   left), when one of your hometown-discount players is put up, and when the
   auction starts, pauses (with the reason), runs again or ends. Two ways, either or both:
   - **Notifications on this device**: **Turn on**, then allow notifications when the browser asks. Each phone or
     computer turns them on for itself, and signing a device out stops them there. On an iPhone or iPad they work
     only from the site saved to the home screen (Safari → Share → Add to Home Screen, open it from there, sign in):
     that's Apple's rule. Android phones and computers work in the browser.
   - **Email**: type an address, then the six-digit code sent to it (good for a day). At most one email per team
     every 10 minutes, with everything since the last one: an outbid you've fixed by then is left out, and a player
     who sold since is told as sold.

   Untick what you don't want under **What to send** (for the whole team: every device and the email). **Send a
   test** checks each way.

   At the top of the same window, for **this device with the room open**: a sound of its own (and a buzz, on phones that
   can) when you're outbid, when it's your turn or you get a nomination back, when a player on your ★ list or plan goes up,
   with 10 seconds left on a player you lead or have bid on, and when you win. All off until you switch them on; **Try it**
   plays each. The room suggests them when clocks are short (30 minutes or less for a new player). After a reload a browser
   stays silent until you touch the page: **Tap to turn sound on** says so. An iPhone can't buzz from a web page, and on
   silent it plays nothing. Old news (over 20 seconds) makes no sound, and what a sleeping phone missed makes one, not ten.
   With short clocks the room also **keeps the screen on** while an auction page is open and bidding is under way (a switch
   there; not overnight, and not after 10 minutes of a pause).
   In the **last ten seconds** the card of a player you lead, have bid on, are bidding on or have on your list or plan gets a
   ring, his clock in a solid box and a line that says how you stand (in place of his position and closing time). If his card isn't on the screen, one line at the bottom says
   it, and a tap goes to him.

9. **Contract calls** (before the auction opens): every player whose entry-level or RFA deal is up, and every graduated
   prospect, is a card with the league's price for each length. Tap **Let go** or the years; change or take it back until
   they close. Your cap space, open spots and the most you can bid follow each call, and a player let go is in the pool on
   every device at once (you keep his hometown discount if you have it). **Use HQ's projection for the rest** fills in
   what's left. Calls tried on the Offseason Planner before then show here as suggestions ("Your planner: 2 yrs", from that
   device only): **Make these N calls** makes them after a question, and nothing is sent before that. A call nobody makes by the start follows HQ's projection and is marked "not called"; the room tells the
   team which ones it missed and what happened to each. If your calls leave you over the cap or the roster limit, the page
   and the room's bar say in red that you can't bid on or nominate anyone until you make room.
10. **Market** (during the auction): how prices compare with HQ's estimates so far; the cap space
   and open spots left league-wide against the value left; the best players left, with how many teams can still pay the
   estimate; prices by position; what each team still needs; the sales furthest under and over the estimate. The estimates are HQ's model.
11. **A player's card**: tap a name in the room, on your list, in the calls, the market or the results. It opens HQ's
   card (this season's stats, projection, value, age, contract) with where he stands in the auction on top: HQ's auction
   estimate, the bid and clock with a Bid button, your max, ★ and the queue. The card's "Market value" is something else:
   what his projected season is worth at the league's average price per win, usually well over what he sells for.
12. **📺 Board**: the whole auction on one screen, for a TV or a second monitor: every player up with the price, leader
   and clock, the last sales, and each team's money, the most it can bid and its open spots. **Full screen** keeps the screen on where
   the browser allows it. It updates by itself.
13. **My plan** (in the menu; works from May, before there is an auction): the players you're after, in your order, and for
   each HQ's estimate with the range half the players land in, the years that price means, the category wins a season
   they'd add to your team, a **target** price and the price to **stop at**. HQ suggests both in gray (the estimate, and
   the top of that range); type your own over them. Under it, what the plan adds up to if you win them all at your
   targets: over your cap space, over your open spots or over a later season's cap is said in words, with who the money
   covers going down your list. **By position** splits what you start with between forwards, defense and goalies; change
   it as you like. "What you have" is fact; before the auction is set up it's HQ's projection with the calls you picked on
   the Offseason Planner, and the same four figures as there. After the auction it says how the plan went: who you won and
   lost, at what price, and who was never put up. Add players from the Offseason Planner's Auction plan, the search, all of your ★ list with one tap, or **+ Plan** on the Market page and a player's card.
   In the room, a target's card says "Your plan: target $4.0M, stop at $5.2M", in amber once the next bid is past the
   target and in red past the stop. A bid, max or nomination past the stop asks once a player ("That's past the $5.2M you
   planned to stop at"); change the stop and it asks again. When a target sells, the room and My plan say who won, for how
   much, and who is next.

   **It's private.** The plan is kept in your browser, for your team, and never sent anywhere: not to the auction server,
   the commissioner or another team. (**Set a max** there opens the usual max bid, filled in with your stop; only what you
   save there is sent, as any max is.) So each device has its own. To move it, **Move it to another device** copies the
   plan as a code to send yourself and paste on the other one. The practice room and a test auction show the real plan
   until you change something in them; then they keep a copy of their own, and the real one stays as it was.

The **practice room** (Sign in & setup → Practice room → **Start a practice auction**) runs a short auction on your device against bots that
bid off HQ's values. Use it to learn the buttons before the real one. Tick **Make my contract calls first** to try those too.

## For the commissioner

### Bid rules (set before the start, on the setup form or the Commissioner page)

The setup form has the whole rules form, folded under **Bid rules and settings** with a line that says what's in it, so the
auction can be created with its rules already set. The Commissioner page has the same form, folded the same way: **Change
them** under "Before you start" opens it. Three buttons at its top fill in the clocks and nominations for a slow auction over
days, a live night or a quick test. Boxes the other choices switch off aren't shown.

- **Minimum bid** and **bid step**.
- **Bigger steps for bigger bids** (optional rows): from a bid of $X, the next bid must be at least $Y higher (e.g.
  $0.25M from $5M, $0.5M from $10M).
- **Bids only in units of** ($0.01M = any amount; e.g. $0.1M or $0.05M). Every amount the rules make (minimum, steps,
  top bid) has to be a whole number of these.
- **Most anyone can bid on one player** (empty = no limit). Bids and max bids over it are refused.
- **The cap**: tick "Budgets are cap space" and set the cap for each season (it starts at HQ's: the NHL cap, then the
  projection in `config/league.json`). Each team's budget is then the first season's cap, plus traded cap, minus the
  contracts it already has and dead cap. **Later seasons**: each contract won counts for its years, and a bid that puts
  a team over a later season's cap is allowed with a warning, refused, or not checked (the commissioner picks).
- **🔒 Lock these rules when the auction starts.** After the start a change needs "change anyway" ticked, and the
  history marks it "changed after the start: the rules were locked". The auction's name can still change.

A change that would put a team over its cap with what it has already won and leads (a lower cap, for example) is
refused unless the commissioner confirms it.

### Contract calls (before it opens)

On by default in the setup form. The **Contract calls** page is where they're made and where you run them:

- **Teams make their own** in the room (default), or set "made by" to the commissioner and enter them all yourself.
- **Set a deadline**, **Close them now**, or **Open them to every team** again. Teams with 🔔 Alerts on and calls left are
  told a day before.
- **From a shared Google Sheet**: **📥 Paste from a sheet** reads the league sheet's "Offseason Action" rows, headings
  included (Player and Decision: Resign or Drop), or the copy this page makes. It shows what it read before entering
  anything, with the sheet's own words beside each decision. It knows the usual ways to say it ("Not keeping", "do not
  resign", "keep 3 years"); words it can't place are listed for you to choose. A sheet with a **Resign** and a **Drop** box
  to tick (TRUE/FALSE, x, a check mark) is read too: both ticked, or a length with neither, is asked about. The league's sheet only highlights the years kept, which a paste can't carry, so it asks for them. A salary that
  isn't the league's price is pointed out, and so are the sheet's own price columns ("2-Yr") when they follow another
  formula than this auction (the contract sheet's 2027 tab does: question 21 in docs/AUCTION_DECISIONS.md). **📋 Copy for Google Sheets** goes the other way: a row for every call.
  Cells with line breaks, blank rows and columns, `Last, First`, missing accents, a team code after the name and a short first
  name (Matt for Matthew, when only one call fits) are read; a row whose GM isn't the team with the call says so.
- **After a sale made before the start** (one you entered on the Commissioner page), that team's calls are checked against
  it: one that would put it over its cap or roster with the players it already has is refused, taking a call back included.
  You can do it anyway. A team with nobody bought works its calls out freely.
- **Enter / Change** by any player: any team, any length, your own salary, or "didn't graduate after all" (stays at $0).
- **HQ's projection for the rest** fills in every call left. At the start, calls not made follow HQ's projection, or are let
  go (a setting).

The kept contracts are on **Results**, with a copy for the contract sheet.

### Before you start: the checklist, and HQ's newer rosters

The Commissioner page lists what's left before the start: teams that haven't signed in yet (and which have no alerts on for when the room is
closed), with **Copy a reminder for the group**: when it opens, the sign-in link, who hasn't signed in and whose contract calls are still to make. Then calls not made, teams over the cap or the roster limit (they
can't bid on anyone, and Start names them before it asks you to go on), the size of the pool against the open spots, and the date of the rosters behind it all. If the auction was set up weeks earlier,
**Bring in HQ's changes** shows what has changed since (trades, drops, salaries, new contract calls, players in and out of the
pool, caps), with every budget and open-spots number that moves, before and after, and brings it in. Calls already made, your
own budget and cap-sheet changes, players you added or took out, and everyone's max bids stay; a call on a player who has since
changed teams has to be made again (the page names them).

- **A budget you set by hand is a difference from HQ's number.** Set $18.5M where HQ said $20.0M and a player on $2.0M is
  then traded away: the team has $20.5M ($22.0M less your $1.5M). The page shows it before you bring anything in and the
  history says it after. To hold an exact amount, set the budget again.
- **A new cap number**: tick **Use HQ's caps too** and every budget moves with the first season's cap. Left unticked, the
  auction keeps the caps it has.
- With no cap set (budgets typed in directly), each budget moves by what HQ's salaries, dead cap and traded cap did.

HQ reads the rosters from Fantrax every night (the API key was added December 22, 2026). If Fantrax can't be read, the
page says what day its rosters are from.

**Before the site moves to the new season.** The setup reads next season (2027-28) from HQ while HQ is still on 2026-27.
Do the "New season checklist" in COMMISSIONER.md after the auction, not before: if HQ is already on a season that hasn't
started, the setup form says so and won't build, and "Bring in HQ's changes" refuses an auction of another season. Checked
2026-12-22 with the computer's date set to April 20, June 29, July 2 and August 20, 2027: the same season, caps, pool,
contract calls and hometown teams come out each time.

### The clocks

**Change the clocks** on the Commissioner page (a phone is fine) sets how long a new player is up and what a new high bid
does, in hours, minutes or seconds, at any time (a long clock with a new high bid that leaves only seconds is pointed out:
the unit is easy to miss):

- **leaves him up at least this long** (the default: a bid with an hour left on a 12-hour rule puts 12 hours back), or
- **adds this much time**, every time, with a limit on what the clock can ever hold. Picking "adds" fills the limit
  in with twice what a new player gets (48 hours for 24). You can change it, or empty it for no limit: then the form,
  the Commissioner page and the checklist before the start warn that a bidding war can keep a player up for days (with 12
  hours a bid, ten bids in a row add five days). An auction already running without a limit is never changed; it only gets
  the warning.

Lengths are typed as 24, 1.5 or 1:30 (an hour and a half; with the unit on minutes, a minute and a half).

Every open page follows at once: the room, the Rules page, and a settings form someone has open (what they've typed stays).
Players already up keep the time they have left; the next bid on each uses the new rule.

### Other settings (changeable at any time, from the Commissioner page, unless the rules are locked)

Auction name; first contract season; overnight pause (default 12:00–8:00 AM Eastern, bids still taken, clocks wait for
morning; on or off, any hours, any time zone); nominations by **tokens** (the form says "when they like, a few each": each team holds N, one comes back when a player
is sold, to his nominator or his winner; when they go to the winner and the board has stood empty as long as a new high bid
leaves, an hour at most, every team with an open spot and none left gets one, so the auction can't run dry) or **turns** (an order, with an optional time limit per turn); the most players
up at once; the roster-spot reserve; the hometown discount percent and floor; the contract-term bands; an automatic
start time.

**Settings that don't go together** are said in yellow under the rules on the setup form as you pick them, and on the
Commissioner page. Nothing is refused:

- turns with no time limit (the auction waits for a team that's away);
- one player at a time on a clock of an hour or more, with how long the whole pool would take at the least;
- more than ten players up at once on a clock of 15 minutes or less;
- a clock of six hours or more with no overnight pause.

Fewer nominations per team while the auction runs: a team that has more than the new number out on players keeps those,
and its next nominations don't come back until it is down to the new number.

Every settings change is in the public history.

### A test auction

"What is it for?" on the setup form: the real auction, or a **test**. A test is the same room with quick clocks filled in (8 players up
at once, 3 minutes each, at least 45 seconds after a bid), and:

- every page says it's a test; which one it is can't be changed after it's set up;
- the computer plays every team no device is signed in to, by the same rules and with HQ's price estimates give or take a quarter
  (`assets/js/auction-bots.js`, the same players as the practice room). Signing in to a team takes it over: its players and money stay,
  the computer's private maxes go, and if the computer had spent the team's nominations, the manager gets one to use. Commissioner → "This test" stops or starts them. In a real auction they never play, whatever the setting;
- the Room page has a list of **things to try** that ticks itself;
- **Start the test over** puts every player and budget back, with the settings as they are now. Passwords and sign-ins stay, and a
  backup is kept.

**Report a problem** (**Report** on a phone) is on every auction page, in tests and in the real auction. The commissioner reads the reports on the
Commissioner page; they aren't part of the auction's public history.

### Fixing things

- Pause or resume (with a reason everyone sees). Resume asks for the least time every player gets: it starts at what a new
  high bid leaves, an hour at most. With turns, the team on the clock to nominate gets it too, up to a whole turn.
- Undo the last bid on a player (the room asks for a reason; the history shows it). The price, the leader and the clock go
  back to what they were before it. When that clock is nearly out, he keeps what a new high bid leaves (an hour at most, and
  never more than he had before the undo), so nobody wins him before the others can answer.
- Take a player down (back to the pool, no sale). The bids on him are over, and so is the max bid his nomination set; the
  maxes other teams set stay, and bid when he's put up again.
- Set a player's clock. Undoing a bid made before that takes the old clock back with it.
- **Correct the sale**: the wrong team or price, put right in one step. The years, a hometown discount and both teams' cap
  space follow, the history keeps the old entry, and nobody can put the player up in between.
- Give a sale back: to the pool (where a team, or its queue, can put him up again right away), or reopen the bidding at the winning bid (he's up again for as long as a new high bid leaves; the bids
  from before the sale can't be undone any more). With nominations by tokens, reopening takes
  back the token the sale gave out (a sale the commissioner entered gave none, so none is taken, and none comes back
  when it closes again). If the team has already spent that token, it keeps the player it spent it on, and the reopened
  one gives none back.
- Enter a sale made outside the room. A price far over HQ's estimate asks first, like a bid.
- Nominate or bid for a team (a manager with no signal). While that window is open the price, who leads and the clock run on, and
  the amount stays the next bid until you type your own. Not while the auction is paused.
- **"I bid in time"**: under **Problems reported**, **Show refused bids** lists the bids and nominations the server got but turned
  down: the time to the second by its own clock, the team, the player, the amount and what it was told. A bid that's
  neither there nor in the bid history never reached the server. Turned-down maxes aren't listed (a max is private).
- Change a team's budget, spots or nominations. A change that leaves the team over its money or spots needs "anyway", also when
  it was further over before. With the cap on, a new budget is kept as an adjustment to that team's
  first-season cap. **Cap sheet** changes what a team has on the books and its cap adjustments, season by season.
- Change the nomination order (a place at a time, a team straight to a place, or the whole order reversed or shuffled: each is one
  line in the history) or whose turn it is (a team with no open spots or cap space can't be handed the turn: it says why).
  With turns, every page says who is on the clock, who's next and how many turns until yours, and **Rules** lists the order.
  When no team can nominate nobody is on the clock; turns go on by themselves, after the last team that had one, as soon as
  a team has room again.
  When every team that could nominate passes or runs out of time, one after the other, and no player is up, the auction pauses
  by itself: end it, or resume it for another round.
- **Tokens per team** can be changed while it runs (Settings): every team gets the difference right away.
- With nominations that go to the **winner**, they can all end up with teams that are full or done. If the board stays empty for as
  long as a new high bid leaves on a clock (an hour at most), each team with an open spot and none left gets one.
- Go back to a backup (**Server → Backups**): each shows when it was made. Every open page follows, paused, and says which
  moment the auction was put back to; bids, maxes, nominations and sales after it don't count.
- Edit the player pool: take a player out, put one back, add one who's missing, change the hometown discount.
- Post an announcement: every device says it at once, and it stays at the top of every auction page until that person presses
  "Got it" (on the Board, for ten minutes: nobody is at a TV to press it).

The teams affected are told what you did in those words ("The commissioner undid the last bid on …"), in the room and in
their 🔔 Alerts, never as "Outbid".

Each of these is logged with who and why. Settings changes are logged in words, old → new (e.g. "clock for a new
player 24 h → 2 h").

### The fine print (when two rules meet)

What the room does where the rules above don't say. The league can want any of these another way: say which.

- **One team's maxes, and money for one of them.** A team is outbid on one player, and its max on another player was waiting for that
  money. The player whose clock ends first gets it, so the max on the player it was just outbid on may not answer.
- **Equal bids**: the one made first leads. That goes for maxes and for typed bids.
- **Less than a step**: a max that can't go a full step over the next best still leads if it's higher (steps of $0.1M: a max of $1.75M
  beats one of $1.7M, at $1.75M). A typed bid always needs the full step.
- **An undo takes back one move**: the bid and every max that answered it on that player. A max set earlier is still there and bids again
  at once, so undoing its own bid changes nothing: its team lowers it, or the commissioner takes the player down.
- **During a pause** nobody can change or remove a max on a player who is up. Maxes on the others can be changed.
- **Turns**: with the board full the time to nominate stands still, and starts when a place is free. When a player is taken down, or the
  commissioner puts one up for another team, the team on the clock gets its whole time again. Passes are counted in a row, from the last
  sale or nomination.
- **A queued player who's gone** (up, sold or taken out) is off the queue for good, also if his sale is given back later.
- **Nights with no bids** (that setting): the commissioner can still bid for a team or put a player up; the maxes answer in the morning.
- **The hometown discount** is rounded to the nearest $0.01M (half a cent up), and a bid already under the lowest salary is paid as it is.

### The player pool and budgets

At setup the page builds the pool and budgets from HQ's data:

- **Pool**: the UFAs coming off league contracts, plus valued unowned players; or every unowned player, with one
  checkbox.
- **Budgets and spots**: each team's cap space and open spots for the auction's first season. The setup table shows
  what each team has on the books and its traded cap, so the budget's sum is visible; a new first-season cap moves every
  budget with it. Each team's cap sheet (every contract for six seasons) goes into the auction, so the room can check
  later seasons.
- **Hometown discount**: HQ's rule (`E.htdTeam` in engine.js): the team that had the player on its Fantrax roster
  continuously from the trade deadline until he became a free agent. Still on the roster when the season ends, or
  released on or after the free-agency day (the day after the fantasy season's last day, or
  `hometownDiscount.freeAgency` in config/league.json), keeps it; a trade, claim, cut before the season ended, or a
  drop and re-add after the deadline loses it. The commissioner can change any player's hometown team in the pool.

Everything is editable before and during the auction (unless the rules are locked).

### Results

The **Results** page lists every sale: player, team, winning bid, what he pays after a hometown discount 🏠, years,
the seasons, what he is after the deal (a free agent again, as the league's sheet has every 2026 auction deal; a setting makes an
under-27 an RFA instead. Kept players follow the RFA rule: under 27 on June 30 as it ends),
who nominated him and how many bids. A team filter, three orders, and a by-team table (players, salary won, biggest
deal, cap space left, next season's room, open spots). The downloads are under the sales (a button at the top goes
straight to them), so a phone shows the sales first. Exports:

- **⬇ Results CSV**: one row a sale (sale #, player, position, NHL team, fantasy team, winning bid, hometown discount,
  pays, years, contract, first and last season, time sold, nominated by, bids).
- **⬇ Contract sheet rows (CSV)** and **📋 Copy for Google Sheets**: the league contract sheet's own columns (Player,
  Team, Position, GM, Age, Salary in dollars, Contract = BID, Contract Signed, Term Length, Offseason Action Required,
  then eight season columns in $M: blank before the deal, the salary for its years, then RFA or UFA | BID), as the
  2026-27 sheet has them. The first season column is a choice on the page (2026-27 by default: a season's sheet starts with
  the season before). It has to be the same as your sheet's; if the rows land a season off, the data build stops and says so.
  The copy has no header, so it pastes under the sheet's last row.
- **🖨 Print**.

**🧾 Enter on Fantrax** (under the downloads) is the checklist for typing the results into Fantrax, which has no import for
them. It lists every contract won, and every one kept in the contract calls, by team: player, salary after a hometown
discount, contract and years.

- The commissioner sees it as soon as something is sold and ticks each contract once it's typed in. The ticks show on all
  the commissioner's devices. A sale corrected later comes back unticked. **Only what's left** hides the finished ones.
- The teams see it, without boxes, once the auction is over.
- Once HQ reads the new season's Fantrax league, the list checks itself: ✓ when the team, salary and contract match, else
  what Fantrax has instead. It also names players still on a roster without a contract from here (a deal that ended, or a
  player let go), to take off. Fantrax's rosters don't give the years, so check those by eye.

**2027-28 contract sheet** (commissioner only, `assets/js/pages-auctionrecap.js`): **Make the 2027-28 sheet** downloads next season's
whole contract sheet as an Excel file, in the columns `tools/build_data.py` reads.

- On it: everybody won here; everybody kept in a contract call; every other player on a roster whose deal runs on (from HQ);
  prospects in the minors at $0; and the old rows of players dropped with years left, which the build works the dead cap out from. A
  second tab has the summer's contract calls. Deals that ended, and players let go and not won back, are left off.
- Before the download it lists what to look at: the auction or a call still open, a team over its cap (any season) or its
  spots, a player HQ can't find by id, a kept player traded since, years HQ had to work out from a price, two
  players with the same name and position. It also adds each team up from the file and compares with the room: cap space to the cent, and open spots.
- It needs HQ on the season before the auction's first, and says so otherwise. A practice or test auction's file has that in its name.

**How it went** (Results' second tab, everybody, during a pause too): the auction in cards. In numbers, the biggest fight with its
bidding, bids against HQ's estimates (said to be a model's guess), where the money went, who did the bidding, hometown discounts, one
team's auction, team by team. **Share** makes a card a picture or text for the group chat; **Copy the short version** is a few lines.

- Everything is counted from the public bid history and sales as they stand now: undone bids are out, a corrected sale has
  its new price and team, a sale given back is gone. Max bids, queues and plans are never used, not even your own.
- "Under ten seconds left" is worked out by replaying each clock. A player whose clock was changed by hand or by an undo is
  left out, and the card says how many. With clocks over an hour it counts the last ten minutes instead.
- Before there is anything to show (or signed out), **Show me an example** plays an auction between the computer's teams in the
  browser. The 2026 auction can't be shown: only its contracts are on file, not the bids, times or who bid, and HQ's
  estimates were fitted on its prices.

**The end, and keeping it.** Ending the auction puts a few lines in the room's chat: how many players for how much, the three
highest bids, who spent the most. Then, before you switch the server off:

1. Results, **Keep this auction** (commissioner only): **Download the record**. It's one file, `auction-2027.json`, with every sale and
   every bid. No chat, no max bids, no queues, no sign-ins.
2. Put it in the repository's `raw/auctions/` folder (GitHub: Add file → Upload files). The next build gives the auction its own
   page, `#/auction-recap?year=2027`, with the same cards, the bid histories and the CSV. It needs no server and stays for good; How it went
   links every year the site has. **Look at a record** shows a file before you upload it.

The build (`auction_records()` in tools/build_data.py) leaves out a test auction, one that isn't over, and any other file, and says so in its output.

**Bid history → ⬇ Full history CSV** gives every bid and change. The whole auction is also a JSON download
(Commissioner → Server → Download everything). Max bids and nomination queues are never in it, even after the end: they're private, and
the bids they made are in the history.

## Sign-in (what "small and simple" means here)

- **Team passwords**: the server makes each team a password like `K7QM-3WTX` at setup. The
  commissioner sends it privately (**Copy** makes the whole message). The passwords can be shown again until the page they
  were made on is closed or reloaded, never after that: the server doesn't keep them. It can be typed in any case, with or without the dash.
  **Show it** shows what was typed; a wrong one is answered under the box, with who makes a new one.
- **Changing passwords**: a manager can change their own password (6+ characters) and sign their other devices out.
  The sign-in page says how many devices are signed in as the team.
  The commissioner can make a team a new password, which signs its devices out and clears that team's wrong-password
  lockout. A device that was signed out this way (or by a new commissioner password, or a fresh setup) is told why
  the next time it asks.
- **Commissioner password**: a separate password, 8+ characters. It unlocks the Commissioner page on a device. If it's
  lost, a device still signed in with it keeps working; the server can also make a new one (`--new-commish-password`,
  with the server stopped; see Everyday commands).
- **View-only link** (Commissioner → Server → **👀 View-only link**): for a TV, a co-owner or a friend. Whoever opens it
  sees what every team sees (the players up, bids, prices, cap space, the chat) and can't bid, nominate, chat or see
  anyone's max bids or queue; the server refuses it, not just the page. It opens on the Board. The link is shown once;
  making a new one, or turning it off, signs out everyone who used the old one. A device already signed in as a team
  stays that team. At most 150 watching devices, 100 at once.
- **Links to other servers**: a link names the server it opens, so anybody can write one. A view-only link to another
  server asks before it ends a team's sign-in on the device; a sign-in link to a server the device hasn't used says so
  beside the password box; and nothing a server sends can run as page code.
- **Setup key**: the server prints it at its first start. It's needed once, to set the auction up, and again to start
  over (signed in as the commissioner).
- **How passwords are stored**: hashed with scrypt and a salt per team. Signed-in devices hold a random key; the
  server keeps only its hash.
- **What stays private**: a max bid, a queue, the ★ list and alert choices. When one changes, only that team's own devices
  hear of it. No other room gets a message (not even an empty one), and no number anyone else can read moves: the version,
  the status page, the bid history's numbering. A timed backup made only for such a change is marked `-own`; the
  commissioner's backups list leaves it out, because its time would say somebody had just done something. A max shows when it
  bids, never before. The commissioner's Devices list does say when each device last talked to the server.
- **Rate limits**:
  - 8 wrong passwords per team per 15 minutes;
  - 40 wrong passwords per address per 15 minutes (all of a home's or a phone's IPv6 addresses count as one);
  - 60 sign-ins per address per minute;
  - 60 moves per device per 10 seconds, 150 per team, and at most 20 KB each (the commissioner's HQ update can be bigger);
  - 15 chat messages per team per minute.
- **What it doesn't stop**:
  - a manager who shares their password. Every move is logged with the team that made it;
  - the commissioner signing in as a team that still uses its first password (they sent it), or whoever runs the server
    reading its files or backups: max bids and queues are in them. No page or download shows either to the commissioner.
    A team that wants to be sure changes its password;
  - working out a max bid from the prices, as on any auction with max bids: a bid that loses at once says the leader's max
    is at least that high, and of two equal maxes the first one set leads.
- **Public as soon as it's done**: contract calls (the Contract calls page shows every team's), bids, nominations, the
  chat, and every move of the commissioner's, in the history.

## Hosting (needed before the real auction)

The site is on GitHub Pages (HTTPS), so the server must also be on **HTTPS**: a browser won't let an HTTPS page talk to
a plain-HTTP server.

The server needs to be:

- **always on** for the whole auction, which runs for days (the clocks run on the server);
- on a **disk that survives restarts and updates**.

It needs no database and no packages. It uses little CPU or memory: 14 managers are a few requests a minute, and 15
open browsers were tested at once. Anything that sleeps when idle or has no lasting disk won't do (free tiers usually
have one or both).

Three setups are ready in `tools/auction-server/deploy/`:

| Setup | What it takes | Tested here |
| --- | --- | --- |
| **A server of your own** (recommended): `setup-vps.sh`, `docker-compose.yml`, `Caddyfile` | a small Ubuntu or Debian machine (1 CPU, 1 GB is plenty; any provider) and a name pointing at it | the whole thing, end to end, over HTTPS: `check_auction_https.js` (38 checks), `check_auction_setup_script.js` (13) and a full mock auction in 15 browsers, `auction_https_rehearsal.js` (51) |
| **Fly.io**: `fly.toml` | a Fly account, the `fly` command | the image and a root-owned disk like Fly's volumes (`check_auction_container.js`); not on Fly itself |
| **Render**: `render.yaml` | a paid Render instance with a disk | the image; not on Render itself |

### A server of your own (recommended)

1. **Get a machine**: Ubuntu 24.04 (or 22.04, or Debian 12), 1 GB of memory, from any provider. Note its IP address.
   Open ports 80 and 443 (and 22 for SSH) in the provider's firewall.
2. **Give it a name**: a DNS "A" record such as `auction.<your domain>` pointing at that address. Any domain works;
   a free dynamic-DNS name works too.
3. **Run the setup script** on the machine (read it first; it is short):
   ```sh
   curl -fsSLO https://raw.githubusercontent.com/gavinpastreich/dynasty-puck/claude/happy-lamport-cxojhx/tools/auction-server/deploy/setup-vps.sh
   sudo bash setup-vps.sh auction.example.com
   ```
   It installs Docker (from Docker's own repository) if it isn't there, puts the code in `/opt/dynasty-puck`, writes
   `tools/auction-server/deploy/.env`, starts the server with Caddy in front, and waits until
   `https://<name>/api/status` answers. Caddy gets the certificate from Let's Encrypt and renews it by itself. The
   script prints the **setup key**.
4. **On the site**: Auction room → Sign in & setup → the server address `https://<name>` → the setup key.

Running the script again updates the code and restarts the server. That takes seconds, and the auction and every
sign-in are kept, but **don't update during the auction**.

| Task | Command (in `/opt/dynasty-puck/tools/auction-server/deploy`) |
| --- | --- |
| Logs | `docker compose logs -f auction` |
| Status | `curl https://<name>/api/status` |
| Backups on the machine | `docker compose exec auction ls /auction/backups` |
| Stop / start | `docker compose stop` / `docker compose up -d` |
| Restore the latest backup | `docker compose stop auction && docker compose run --rm auction --restore latest && docker compose up -d` |
| Replay check | `docker compose run --rm auction --verify` |
| A new commissioner password (lost) | `docker compose stop auction && docker compose run --rm auction --new-commish-password && docker compose up -d` |

**Off-machine copies.** Fill in the `RCLONE_` lines in `.env` for any storage rclone knows (Backblaze B2, S3, Google
Drive, Dropbox, SFTP to another machine), then:

```sh
docker compose --profile offsite up -d
```

From then on, every backup is copied there within 10 minutes. The commissioner's page can also download the auction
at any time.

What Caddy adds: HTTPS with automatic renewal, HTTP sent to HTTPS, HSTS, compressed answers. The live stream is never
compressed or held back: the HTTPS test measured a bid reaching another room through Caddy in under 10 ms.

### Fly.io

From the repository's top folder, once:

```sh
fly apps create <app name>
fly volumes create auction_data --region ord --size 1 -a <app name>
fly deploy . --config tools/auction-server/deploy/fly.toml --dockerfile tools/auction-server/Dockerfile -a <app name>
fly logs -a <app name>          # the setup key
```

The address is `https://<app name>.fly.dev`. `fly.toml` sets the things that matter:

- the machine never stops for being idle;
- the volume is mounted at `/auction`;
- the visitor's address comes from `Fly-Client-IP`;
- the proxy allows hundreds of open rooms (Fly's default of 25 would turn rooms away).

Deploying again restarts the machine, so don't deploy during the auction.

### Render

Dashboard → New → Blueprint → this repository, Blueprint path `tools/auction-server/deploy/render.yaml`.

- It needs a paid instance with a disk: the free one sleeps and has no disk.
- Automatic deploys are off, so a push never restarts the auction.
- After the first deploy, check the visitor addresses (below). Render's proxy keeps whatever a visitor puts in
  X-Forwarded-For, so the blueprint reads `CF-Connecting-IP` instead.

### Visitor addresses (behind an HTTPS front)

The rate limits and the wrong-password lockout count per visitor address. Behind a front, the server must be told
where the visitor's address is. If it isn't, every manager looks like the same visitor and they share one lockout.

| Front | Settings |
| --- | --- |
| Caddy or nginx on the same machine (the compose file) | `AUCTION_TRUST_PROXY=1` (the last X-Forwarded-For entry) |
| Fly.io | `AUCTION_TRUST_PROXY=1`, `AUCTION_IP_HEADER=Fly-Client-IP` |
| Cloudflare in front | `AUCTION_TRUST_PROXY=1`, `AUCTION_IP_HEADER=CF-Connecting-IP` |
| Two proxies that both append (e.g. a load balancer, then nginx) | `AUCTION_TRUST_PROXY=1`, `AUCTION_PROXY_HOPS=2` |

**Check it on any host**: open `https://<server>/api/status` on a phone with Wi-Fi off and on a computer. Each answer's
`ip` should be that device's own public address, and the two should differ.

### Alerts with the room closed

Managers turn them on in the room (🔔 Alerts, see "For the managers"). On the server:

- **Notifications on phones and computers (Web Push)** need no account and no setting. At its first start the server
  makes its own signing keys (kept in `alerts.json`), signs each notification itself and encrypts it so only that
  device can read it. The push services (Google's, Apple's, Mozilla's, Microsoft's) want a contact address: the
  server gives the room's address (`AUCTION_SITE_URL`, or the https address in `AUCTION_ORIGIN`). To give an email
  instead, set `AUCTION_VAPID_SUBJECT=mailto:you@example.com`. The site must be on https (GitHub Pages is).
- **Email** needs an account to send from, in `AUCTION_SMTP`, and only in the environment: the `.env` file (setup
  script and compose; it is readable only by root), `fly secrets set` on Fly, the dashboard on Render. Never on the
  command line or in a committed file. For Gmail: turn on 2-step verification, make an app password (Google account
  → Security → App passwords), and write it as `smtps://you%40gmail.com:the-app-password@smtp.gmail.com:465` (the
  `@` in the address as `%40`). `AUCTION_MAIL_FROM` sets the From address if it isn't the account's. A team gets at
  most one email every 10 minutes (`--mail-gap-ms`) and 40 a day.
- **`AUCTION_SITE_URL`**: where the room is, for the link in each email:
  `https://gavinpastreich.github.io/dynasty-puck/staging/` while the room is on the preview site.
- **Check**: the server's log says at the start what is on ("Alerts with the room closed: notifications on (sender
  …), email on (from …), room at …"), and `/api/status` has `alerts: {web, mail}`. On the Commissioner page,
  **Who's signed in** shows which teams have alerts on and how (📱 notifications, ✉️ email; never the address),
  the teams with none yet, and the last problem sending, if there was one (what the push or mail server said, with
  any address taken out). It shows no running count of what was sent: one that went up each time a player was put up
  would tell the commissioner who had a hidden max on him.
- **Off**: `AUCTION_ALERTS=0` or `--no-alerts`. Without `AUCTION_SMTP` email is simply not offered.

What it keeps (`alerts.json`, readable only by the server): the signing keys; each team's notification addresses
(the push service's, one per signed-in device, at most 8 a team; a browser gets one team's alerts, so a shared
computer signed in for a second team stops getting the first's), dropped when that device signs out, its sign-in
runs out (120 days unused) or the push service says it's gone; the email address once its code was typed (the code
itself is kept only as a keyed hash, for a day); each team's ★ list (up to 200 players); and each team's choices.

What clears it: a team's **email alerts** go off when the commissioner gives the team a new password, when the team
signs out everywhere, and when its password is changed with "sign the other devices out" (whoever had the old
password may have pointed them at their own address; the manager is told and turns them on again in 🔔 Alerts).
A **new setup** (a new auction, "START OVER") starts every team over: no devices, addresses, lists or choices carry
over (the signing keys stay). A restore keeps them. A new setup or a restore doesn't send alerts for what it changed.

If the disk can't take `alerts.json`, the server logs "alerts.json not saved" and carries on (the auction's own files
are looked after separately). If `alerts.json` can't be read at the start (a damaged file), it is kept as
`alerts.json.bad-<time>` and never written over, and the copy in `backups/` takes its place. Without one the server starts with new keys: managers turn notifications on
again.

### The container by itself

```sh
docker build -f tools/auction-server/Dockerfile -t dynasty-puck-auction .
docker run -d --name auction --restart unless-stopped -p 8810:8810 -v dp-auction:/auction \
  -e AUCTION_ORIGIN=https://gavinpastreich.github.io -e AUCTION_TRUST_PROXY=1 dynasty-puck-auction
docker logs auction          # the setup key
```

Put an HTTPS front in front of port 8810. Keep `AUCTION_TRUST_PROXY=1` only behind such a front.

- The image starts as root only to hand a host's disk to the `node` user, then runs the server as `node`.
- Any arguments go to the server, e.g. `docker run --rm -v dp-auction:/auction dynasty-puck-auction --verify`.

### Without Docker

```sh
node tools/auction-server/server.js --port 8810 --host 127.0.0.1 --dir /var/lib/dp-auction --origin https://gavinpastreich.github.io --trust-proxy
```

### Server flags

| Flag | Environment | What it does |
| --- | --- | --- |
| `--port` | `PORT` | port (default 8810) |
| `--host` | `AUCTION_HOST` | the address to listen on (default: every one). `127.0.0.1` when the front or tunnel runs on the same machine: then nobody gets around it |
| `--dir` | `AUCTION_DIR` | where everything is kept (default `./auction-data`) |
| `--origin` | `AUCTION_ORIGIN` | the site's address, so only it can call the server (default `*`) |
| `--trust-proxy` | `AUCTION_TRUST_PROXY=1` | behind an HTTPS front: the visitor's address comes from the front (see Visitor addresses) |
| `--ip-header` | `AUCTION_IP_HEADER` | the header the front puts the visitor's address in (`Fly-Client-IP`, `CF-Connecting-IP`) |
| `--proxy-hops` | `AUCTION_PROXY_HOPS` | without a header: how many proxies append to X-Forwarded-For (default 1) |
| `--site` | `AUCTION_SITE=1` | also serve the site itself, for a test with no GitHub Pages |
| `--down-pause-secs` | `AUCTION_DOWN_PAUSE_SECS` | after a server outage longer than this (default 60 s), the auction starts paused |
| `--backup-cmd '<shell>'` | `AUCTION_BACKUP_CMD` | run after each backup with `AUCTION_BACKUP` set to the file, to copy it off the machine |
| `--site-url` | `AUCTION_SITE_URL` | where the room is, for the link in alert emails (and the push contact address) |
| | `AUCTION_SMTP` | the mail account alert emails go from (environment only; see Alerts) |
| `--mail-from` | `AUCTION_MAIL_FROM` | the From address of alert emails (default: the account's) |
| `--vapid-subject` | `AUCTION_VAPID_SUBJECT` | the contact the push services get (`mailto:` or `https:`; default the room's address) |
| `--mail-gap-ms` | `AUCTION_MAIL_GAP_MS` | the least time between two alert emails to a team (default 600000, 10 minutes) |
| `--no-alerts` | `AUCTION_ALERTS=0` | no alerts with the room closed |
| `--push-hosts` | `AUCTION_PUSH_HOSTS` | tests only: a local stand-in for the push services |
| `--new-setup-key` | | print a new setup key |
| `--new-commish-password` | | the commissioner's was lost: with the server stopped, print a new one, then stop (the teams stay signed in) |
| `--verify` | | replay the record file, compare it with the saved state, then stop |
| `--restore <file\|latest>` | | go back to a backup, paused, then stop. In the real auction, a test's backup is refused and `latest` passes over it |

### Files in the data folder

| File | What it holds |
| --- | --- |
| `state.json` | the auction now |
| `base.json` + `records.jsonl` | the start and every change since (`--verify` replays them). Each record is on the disk before the move is answered |
| `access.json` | password hashes, device key hashes, the setup key |
| `refused.jsonl` | the last 5,000 refused moves, for questions afterwards |
| `late.jsonl` | the moves a page was told "never reached the server", so none counts later, after a restart either |
| `alerts.json` | the push signing keys, each team's notification addresses, alert email, ★ list and choices (see Alerts) |
| `backups/` | a copy every 10 minutes while anything changes (the last 300), and one before any restore. `-own` in the name: only a team's private max bids or queue had changed (not in the commissioner's list; `--restore latest` counts them). `access-copy.json` in it holds the same hashes as `access.json` (no password or key) and `alerts-copy.json` is `alerts.json` again, so this folder alone brings the whole room back |
| `alive` | when the server last ran |
| `setup.json` | a test auction's setup, for starting it over (not kept for a real one) |
| `reports.jsonl` | problems managers reported from the room (the last 2,000); a new setup puts the old ones aside |
| `...bad-<time>` | a file that couldn't be read, kept aside |
| `records-aside-...`, `base-aside-...`, `...-before-restore-...` | the records from before they had to start again, or before a restore |

One folder, one server: a second one started on the same folder stops itself within 11 seconds.

## Auction-day runbook

1. **Two weeks before**
   - Start the server on the real host.
   - In Sign in & setup, set up the auction:
     1. open the server's address, then enter it with the setup key;
     2. choose a commissioner password, and your own team if you have one (you're then signed in as both);
     3. review the rules, the pool and the budgets.
   - Send the passwords and the sign-in link.
   - Set the deadline for contract calls (or paste them in from the sheet).
   - Have every manager sign in and confirm, and turn on 🔔 Alerts (and send themselves a test). **Who's
     signed in** on the Commissioner page (under Server) names the teams that haven't.
2. **The day before**
   - Commissioner page, **Before you start**: every line ✅. **Bring in HQ's changes** if the rosters are older than HQ's.
   - Check settings and the Rules page.
   - Set an automatic start time, or plan to press Start.
   - Back up now, and check the off-machine copy arrived.
3. **During**
   - Leave it alone. If something breaks, **pause first**, then fix (undo, take down, give back).
   - Managers can keep the Room open: after a phone sleeps, a network drops or the server restarts it's right again by itself
     within seconds. What the top of the page says is true:
     - **Live**: every bid shows at once.
     - **Connected (checking every few seconds)**: live streams don't get through where this manager is (some offices and
       phone networks) or on this host (Cloudflare's quick tunnels, so a test night). The room asks for news every 3.5
       seconds instead and tries a stream again now and then. Everything works, bids show up to four seconds later. If every
       manager sees it on the real host, something in front of the server holds streams back: worth fixing, not urgent.
     - A red strip, **Not up to date**, with the time of the last news: no contact for 6 seconds or more. It goes by itself.
   - The server sends a heartbeat on each live stream every 5 seconds. A room that misses one (7 seconds) asks for the news
     itself, and stops saying Live when that isn't answered within a second and a half; after two (12 seconds) it opens a
     new stream.
   - A move that gets no answer (a phone switching from Wi-Fi to cell) is sent again by itself, up to three times. If there's
     still none, the page says it isn't sure, and once it's back it says which it was: ✅ it counted, ⛔ it was refused (and why),
     or ⚠️ it never reached the server. That one can't count later, so making it again is safe. Each move carries
     a one-off id, so a resend of a move the server already has gets the first answer back instead of counting twice. Setup
     works the same way: if the commissioner's answer is lost, the resend gets the same passwords back.
4. **If the server goes down**
   - Restart it (Docker does it by itself, in seconds). Nothing is lost: every change was on the disk before it was
     answered. A bid sent as it went down is sent again by the page and counts once.
   - After more than a minute down, the auction starts **paused** at the moment it stopped, so nobody lost a player.
     Announce, then resume.
   - After a shorter stop (3 seconds or more) with a player due within a minute, the time nobody could bid in is given back by
     itself: the clocks go on from where they stood, with at least 15 seconds on each, and every page and the
     history say so. The same goes for a disk that couldn't save for a few seconds.
5. **If the server can't save (a full or failing disk)**
   - Every page shows "The auction server can't save right now". A move is answered "didn't count" (and isn't shown
     to anyone), and no player is sold, until it can: nothing is ever shown that a restart would lose.
   - Free space (`df -h`; old backups are in the data folder's `backups/`) or move the data folder, and read the log
     (`docker compose logs auction`). The server picks up again by itself as soon as it can write.
   - If it couldn't save for more than a minute, the auction is then **paused** at the moment saving stopped, like
     after a server outage. Announce, then resume.
   - Restarted with the disk still full, the room comes up and says the same.
6. **If the machine's clock jumps** (or the whole machine stood still for a while)
   - More than a minute ahead or back: the auction **pauses** itself and says so, and each player keeps the time he had left.
     Nothing is sold because of it, and an automatic start doesn't happen by mistake (the commissioner starts it).
   - Check the machine's time (`date -u`; `timedatectl` should say "synchronized: yes"), then resume. If it's put right
     later, the auction pauses once more: resume again.
7. **If a file is damaged**: restart the server and read its log. It says what it did.

   | What is damaged or gone | What the server does | What is lost |
   | --- | --- | --- |
   | `state.json` | makes it again from `base.json` and `records.jsonl` | nothing |
   | `records.jsonl` or `base.json` | goes on from `state.json`, with new records from there | nothing (`--verify` then covers only what came after) |
   | the end of `records.jsonl` | drops the cut-off line: it was never answered "ok" | nothing |
   | `state.json` and `base.json` | goes back to the last backup, **paused** | what happened since that backup, up to 10 minutes |
   | `access.json` | takes `backups/access-copy.json` | nothing |
   | `access.json` and its copy | prints a **new commissioner password** in the log | every password and sign-in: give each team a new password (Commissioner → Teams) |

8. **If a big mistake is made**
   - Stop the server (`--restore` refuses while it runs).
   - Run `--restore latest` (or a named backup).
   - Start the server again. The auction comes back paused; every open page reloads it.
   - `--verify` checks the saved state against the record file.
9. **If the machine is lost, or you move to another one**
   - **Moving**: stop the server, copy the whole data folder, start the server on the new machine, point the name at it.
     Everything comes along, sign-ins included. (A folder copied while the server ran works too, as it was at the copy.)
   - **Lost**: set the new machine up, copy the off-machine backups into its data folder's `backups/`, run
     `--restore latest`, start the server, point the name at it. The auction is back **paused**, as of the last copy:
     what happened after it is lost (up to 20 minutes: a backup every 10, copied within 10). Say so, let managers look
     at their players and maxes, then resume. Open pages pick it up by themselves.
   - With only one backup file and no `access-copy.json`, nobody's password came along: the log prints a new commissioner
     password. Sign in with it, change it, and give each team a new one.
   - Alerts come back with the backups folder too (`alerts-copy.json`). With only one backup file, managers turn 🔔 Alerts
     on again.
   - The backups folder holds the managers' alert email addresses: keep the off-machine copy private.
10. **After**
   - Results → **📋 Copy for Google Sheets** and paste under the contract sheet's last row (or download the contract
     sheet rows), then download the results CSV and the full JSON.
   - **A second opinion**: `python3 tools/test/auction_referee.py <data folder>` (a copy of the server's folder) plays every move again with
     rules written separately, from these pages, and says ✅ or what it sees differently, player by player. With only the full JSON or a
     backup, give it that file: it checks every raise, winner, closing time, years and pay in the history. Nothing is changed or sent.
   - Enter the contracts on Fantrax: Results → **🧾 Enter on Fantrax**, ticking each one. When HQ reads the new league,
     open it again: anything that isn't a ✓ was missed or mistyped.

## Tests

Run these before any change to the room goes out:

- `node tools/test/check_auction_testnight.js`: a test auction on the server (45 checks, 20 seconds): the computer's teams, a team handed over at
  sign-in, reports, starting over, none of it in a real auction, and `test-night.js` with a stand-in for `cloudflared`.
- `node tools/test/auction_testnight_browser_check.js` (Playwright, 40 seconds): the evening itself, from the printed link to a report read by the
  commissioner and a second round.
- `node tools/test/check_auction_core.js`: the rules. About 910 checks, including:
  - proxy bidding, ties, clocks and the overnight pause;
  - tokens and turns;
  - budgets and the reserve;
  - the hometown discount and term bands;
  - bid rules: bigger steps, bid units, the top bid, locked rules;
  - the cap: budgets from cap sheets, later seasons warned or refused, cap-sheet edits, undo;
  - results and the contract-sheet rows;
  - every commissioner tool (a take-down clears the nominator's max and the plain bids, not other teams' maxes; reopening a sale takes its token back);
  - replay determinism, and two random soaks (the second with every bid rule and a cap per season on).
- `node tools/test/check_auction_random.js`: random auctions, for 40 seconds. Small leagues with tight budgets and few spots
  make every kind of move in odd orders, allowed or not: pauses, undos, sales corrected or given back, rules and clocks
  changed while it runs, contract calls, HQ's changes, tokens and turns, queues, private maxes, a save and reload. After
  every move it checks what must always hold:
  - a refused move changes nothing;
  - no team goes over its cap or spots unless the commissioner said "anyway";
  - the money and the nominations add up, and a sale's price, pay and years follow the rules of that moment;
  - bids only go up, no waiting max is left behind, and the clocks move only as the rules say;
  - of two equal maxes the earlier one leads, a max goes only one step over the best other bid, and whoever takes the lead
    kept the minimum for each other open spot;
  - no team's view holds anything of another's, and a private move shows nowhere;
  - the moves replayed give the same auction to the letter.

  A failure is cut down to the few moves that cause it and printed with its seed. `--seed N` runs that auction again,
  `--secs N` runs for longer, `--from N` starts at another seed.
- `node tools/test/check_auction_mocks.js`: 36 whole mock auctions, each with other rules, in under a minute (`--only 7 --seed 3`
  plays one again exactly). Next summer's pool, budgets and open spots as the setup page builds them; simulated managers
  (`tools/test/auction_bots.js`) who pay about what the league paid in 2026 (`--real 20` prints the comparison), some slow, away
  or never there, some sending moves the rules must refuse; a commissioner correcting things in the middle. A referee with its own
  sums checks every change: money, open spots, the $1M kept for each, raises, clocks, turns, and each sale's price, years and hometown
  discount against the bids. After each one the records replayed give the same auction, the exports match, and it has run down
  by itself. `--table 20 --seed 101` makes the table in `docs/AUCTION_DECISIONS.md`.
- `node tools/test/check_auction_referee.js`: a second opinion on the rules (under a minute, needs `python3` 3.9 or newer). A few dozen of the random and mock
  auctions are written down move by move (`tools/test/auction_trace.js`) and played again by `tools/test/auction_referee.py`: the
  rules once more, written from this page and the Rules page and never from the room's code. After every move both must have the same
  price, leader, clocks, money, open spots, highest bids, nominations, turns and sales, and at the end the same results export. It also
  reads a server's folder and a download, and must notice faults planted in each. A difference is a fault in the room, a fault in the
  referee, or something this page doesn't say (then it goes under **The fine print**). `--count 60 --seed 100` makes others.
- `node tools/test/check_auction_days.js`: a slow auction of about three days on the real server, in about a minute. The test
  moves the server's clock (`tools/test/auction_fast_clock.js`, loaded in front of it; the server has no such setting, and the
  file refuses a folder that holds a real auction). 14 simulated managers over HTTP; after every look the server must show what the
  rules alone say. Every "outbid" and "you won" reaches the right phone once; emails are on time and still true; nothing closes
  overnight; a crash, a 25-minute outage, backups within 11 minutes of every change and one put back; the end.
- `node tools/test/check_auction_server.js`: the server (169 checks):
  - sign-in, wrong passwords and rate limits (a new team password clears its lockout; a signed-out device is told why);
  - a setup or a bid sent twice with the same id (its answer lost) counts once and gets the first answer;
  - private max bids; a max, a queue, the ★ list or an alert choice changed: no other connection gets a message, and nothing
    anyone else can read changes by a letter (the status, the history, the backups list, the version);
  - the view-only link: sees the room, can't do anything in it, ends when it's replaced or turned off;
  - the record file and `--verify`;
  - backups and `--restore`;
  - the outage pause (marked as the server's, not the commissioner's), CORS and file serving;
  - a disk that can't be written: the move doesn't count and isn't shown, no lot closes, the pause when it can write
    again, an exact replay after; and a record cut off part way, dropped at the start.
- `node tools/test/check_auction_security.js`: holes that were found and closed (41 checks, about half a minute; the last
  part needs Playwright and is left out without it):
  - a private max bid moves no number another team or the commissioner can read;
  - password limits an IPv6 visitor can't step around, and limits on a team's moves;
  - a sign-out that also stops a half-sent move, the commissioner's changes named in the history, files only the
    server's own account can read, broken-off downloads, formulas in the exports;
  - a stand-in for somebody else's server, with page code in every name and number, drawn on every auction page.
- `node tools/test/check_auction_crash.js`: bad days for the server's machine (about 360 checks, under a minute on a quiet
  machine; `ONLY=disk` runs one part):
  - killed at every single file operation of a bid, a restore, a setup and a test started over, and 12 times at random with four teams busy:
    every answered move is there once, a move sent again counts once, and the records rebuild the auction;
  - the disk full part way through a write, a read-only folder, both also at the start;
  - `state.json`, `base.json`, `records.jsonl`, `access.json` or `alive` empty, cut off or gone;
  - the data folder copied while it runs; only the backups left; one backup file on a new machine; a lost commissioner
    password; a restore or a second server beside a running one;
  - the clock jumping an hour ahead and back, a frozen machine, an automatic start the clock jumped over.
- `node tools/test/check_auction_alerts.js`: alerts with the room closed (105 checks), against a stand-in push service
  that checks every notification the way the real ones do (the signature, the contact address, the encryption only
  that device can undo) and a stand-in mail server (both in `tools/test/auction_test_fakes.js`):
  - turning notifications on (an unknown push host or a bad key refused), two devices of one team, one browser
    moved from one team to another, a test;
  - outbid (who, the price, the end in league time), a player you set a max on put up (leading or not), a
    hometown-discount player put up (with the league's discount), a player on the ★ list put up (not to the team that
    put him up; one alert, not two, when there's also a max), a win with its years, the auction opening, pausing with
    its reason, running again; a player your queue put up (by email too), a queue that nominations by tokens stopped;
    a nomination back after having none (and not when a team already had some);
  - a kind turned off stays off; a device signed out, a team given a new password, or a sign-in that ran out gets
    nothing more; a device the push service says is gone is forgotten;
  - email: the six-digit code (wrong codes counted, the code never kept), two outbids in one email, an outbid fixed
    in time left out, a player sold since told as sold, a max that leads and a ★ player said as they are (not as
    "Outbid"), a test, the sender's name quoted, an address the mail server refuses (not echoed back);
  - the commissioner's view of who has alerts on (no addresses, no running counts); a restart keeps the keys,
    devices, address and lists;
  - email alerts off after a new team password, "sign out everywhere" and a password change that signs the others
    out (not after one that doesn't); a new auction starts every team over;
  - a disk that can't take `alerts.json` (logged, alerts still go) and a damaged or lost `alerts.json` (kept
    aside; the copy in `backups/` takes its place; without one, a new start).
- `node tools/test/auction_browser_check.js`: 15 real browsers (14 managers + the commissioner) against one server:
  - simultaneous nominations;
  - a 13-way race for one bid;
  - private maxes;
  - a burst of bids;
  - a bid whose answer is dropped on the way back, sent again by the room and counted once;
  - every browser agreeing with the server;
  - a live stream that goes quiet without closing, before its first heartbeat (a relay stops passing it on): the room
    notices the silence and opens a new one by itself;
  - a server restart mid-auction;
  - no console errors.

  Needs Playwright.
- `node tools/test/auction_network_check.js`: the room on bad networks (68 checks, about 70 seconds; Playwright; `ONLY=bid`
  runs one part, `V=1` prints every check). Each phone reaches the server through a small proxy of its own that breaks things:
  - `bid`: the answer lost, cut off or replaced by an error page; no answer for a while; a bid that turns up after the
    phone was told it didn't count;
  - `net`: every connection dropped, a stream that goes silent, 502 pages, a Wi-Fi sign-in page;
  - `hold`, `late`: streams never delivered, opened but empty, or seven seconds behind;
  - `sleep`, `clock`: 20 minutes asleep; phones an hour fast and slow, in other time zones, and set back while open;
  - `tabs`, `storage`, `old`, `slow`: two tabs and two phones of one team tapping the same bid; a browser that keeps nothing;
    the offline copy, a page older or newer than the server; a slow phone network;
  - `server`: killed and started, taken back to a backup, an older copy of its folder put back, all with rooms open;
  - `cost`: 14 rooms asking from one address (measured: under 1% of one processor core).
- `node tools/test/auction_rules_browser_check.js`: the bid rules, the cap and the room's own questions in real browsers (46 checks):
  - the rules set on the setup form reach the server, and a new cap moves the budgets;
  - setup budgets equal HQ's next-season cap space;
  - locked rules ask before a change and the history says so;
  - the cap-sheet editor;
  - bid hints, $0.1M units, bigger steps and the top bid;
  - a decimal-comma bid, an amount in dollars, a slip that can't be read, the "Outbid at once" message, and the
    question before a bid far over the going price;
  - Results, the CSV, the contract-sheet rows and the copy for Google Sheets;
  - every auction page at phone width;
  - in the practice room, a player the commissioner adds by hand can be nominated at once;
  - no console errors.

  Needs Playwright.
- `node tools/test/auction_plan_browser_check.js`: before and around the auction, with a commissioner on a computer and a
  phone and two managers (53 checks): contract calls made, taken back, pasted from a sheet, entered for a team, closed and
  reopened, seen on every device; the clocks changed on one device and followed on the others, a half-filled settings form
  included; the limit filled in when bids add time, and the warnings without one; HQ's changes; the nomination queue, private, with its manager's page closed; a bid adding time; the market page;
  the kept contracts' copy; a player's card with a bid on it; the board through a view-only link on a TV and a phone; the
  records replayed. Needs Playwright.
- `node tools/test/summer_check.js` (Playwright, 30 seconds): the Offseason Planner and the auction room as one path (35
  checks): the same cap space and open spots in both for all 14 teams, calls carried over as suggestions and sent only on
  a tap, targets kept in My plan, and the "Next" line through the year.
- `node tools/test/auction_game_browser_check.js` (Playwright, 20 seconds): My plan on a phone (41 checks): made before the
  auction exists, the sums and warnings, the same plan after signing in, the line on a target's card in its three tones,
  the one question past the stop, a target lost and one won, the Market and ★ list, the code for a second device, the
  practice room's own copy, and nothing about the plan in any request, the server's files or a rival's browser.
- `node tools/test/auction_turns_browser_check.js`: nominations by turns on phones (whose turn on every page, a turn that runs
  out, the queue for it, handing the turn over, the order moved, reversed and shuffled, nobody with room, a queue that
  waits for a turn when nominations go by tokens), a backup restored from the page, the end of the auction and
  a reopening (36 checks).
- `node tools/test/auction_night_browser_check.js` (Playwright, under a minute): auction night with the room open, on phones
  and a computer (37 checks; the page's notes, buzzes and screen locks are counted): everything off at first, each moment heard
  once and told apart, one sound after a gap, none for old news, one from two tabs, the line after a reload, the last ten
  seconds (nothing moves, a pause, overnight, reduced motion, another page), the screen kept on, UTC times said in the reader's.
- `node tools/test/auction_recap_check.js` (Playwright, under a minute): "How it went" (27 checks). A short auction with an undone bid, corrected,
  returned and entered sales, a discount and a pause; every number counted again from the server's record with separate code; nothing
  private on any card, picture or text; every picture's size and words; the last-ten-seconds count against the rules engine on a made-up
  clock (nights, pauses, both kinds of extension); the example; and what the new contract sheet's check says when something is wrong.
- `node tools/test/auction_guard_browser_check.js`: what stops a costly mistake or says what really happened (29 checks): a
  team its calls put over the cap, calls nobody made, a bid far past the next one, times like 1:30, decisions in people's
  own words, a sale corrected in one step, undone bids said as that, clocks changed while a manager was away, the view-only
  link (what a guest sees, one link replaced by another), the Nominate list on a computer. Needs Playwright.
- `node tools/test/auction_big_browser_check.js` (Playwright, half a minute): the big-button view on a phone (the tap guard, a
  jump, more than the team has, a max, a pause, kept after a reload), players that stay in place on live clocks, the sign-in's
  answer under the box, small words tall enough to tap, one orange button on My plan, "Bid for a team" keeping up with the
  price, the refused bids, an announcement on the Board (26 checks).
- `node tools/test/auction_manager_browser_check.js`: a manager's side of a slow auction, on a phone and a computer
  (52 checks):
  - signing in: the team list starts at "Pick your team", a per-team link picks the team, the toast names it;
  - before the start: when nominations open and how many each team gets; 16 px fields on a phone;
  - typing in the search box while the room repaints keeps the letters in order and the caret at the end;
  - a quick bid a moment after the lot changed is held back, and the same tap a moment later bids;
  - a plain bid isn't "Your max"; a max with no open spots says it can't bid yet, and why;
  - "Since you were last here" after a while away (a win, an outbid lot, a player put up, a chat), cleared by Got it
    and still cleared after a reload;
  - 🔔 Alerts on a phone: the room's note, notifications turned on under their own helper scope, a test that
    reaches the phone (through the stand-in push service), a kind unticked, the email code, the note gone, then an
    outbid with the room closed reaching the phone and, a moment later, the email; the commissioner's view of who
    has alerts on;
  - ★ My list: a star tapped in Nominate is saved on the server, comes back after a reload with the phone's own copy
    gone, the phone is told when another team puts him up with the room closed, his card has the star on, and My
    team says what the list would cost; waiting max bids that add up to more than the money left are said, in amber;
  - a pause with its reason; the overnight stop (clocks "stopped", Bid buttons off, the reopening time) and the morning;
  - Results on a phone: the sales first, then the downloads;
  - no console errors.

  Needs Playwright.
- `node tools/test/check_auction_container.js`: the container image (31 checks):
  - setup, bids and restarts;
  - `--restore latest`;
  - no files of its own served;
  - a root-owned disk (like Fly's or Render's), still run as `node`.

  Needs Docker.
- `node tools/test/check_auction_https.js`: the compose file and Caddyfile, over HTTPS (38 checks):
  - the certificate, HTTP to HTTPS, HSTS, CORS for the site;
  - the visitor's address (a forged X-Forwarded-For ignored) and the lockout per address;
  - a bid on another room's live stream within a second, through the proxy;
  - compressed answers, a restart, a stop and start, and the off-machine copy;
  - the alert settings in `.env` reach the server (and its log never shows the mail password).

  Needs Docker and the caddy and rclone images.
- `node tools/test/check_auction_setup_script.js`: `setup-vps.sh` on this machine, twice (13 checks). It needs Ubuntu
  or Debian with Docker, and ports 80 and 443 free. It stands in for apt-get and the image build only.
- `node tools/test/auction_https_rehearsal.js`: a whole auction, the way league night would run it (51 checks). The real
  compose file and Caddyfile serve both the site and the room over HTTPS; 15 browsers (14 managers and the commissioner)
  do everything from the site:
  - setup with bid rules and the cap on (a $0.1M unit, a $30M top bid, a $0.5M step from $5M, future-cap refusals,
    locked rules), the pool, settings and the start;
  - every manager signs in from the `?server=` link; 14 nominations; refused moves (off the unit, over the top bid,
    over a team's cap, a step too small) with the reason shown;
  - a 13-way race for one bid, 14 private maxes, a burst of bids;
  - a container restart mid-auction; clocks run down and every lot sells;
  - a second round with a real outage: the room notices, the server comes back paused ("Paused automatically", how
    long it was down, in each viewer's own time), bids are refused until the commissioner resumes;
  - Results, the CSV, the contract-sheet rows, the history CSV, every page at phone width;
  - a backup on demand, `--verify`, `--restore latest`, and every browser reloading into the restored auction;
  - no console errors in any browser.

  Needs Docker, Playwright and the caddy image. Screenshots go to a temp folder it prints.
- `node tools/test/check_auction_roundtrip.js` (27 checks, under a minute; needs Playwright, and Python with openpyxl): the way back
  into HQ. An auction with every kind of contract call and sales in every price band; the Results page's two copies pasted
  under last season's contract sheet, and the whole sheet downloaded; the site moved to the new season on a scratch copy and its data built. Every player
  won or kept must then have the right team, salary, contract type, years and what comes after, every team the cap space and
  open spots the auction left it with, and the "Enter on Fantrax" list must tick itself. The downloaded sheet must give every player on a roster the same contract as the pasted one, and
  the same dead cap, without a remark from the build. Rows pasted a season off must stop the build.
- `node tools/test/auction_soak.js`: a whole auction at full size, start to finish (21 checks, about 4 minutes):
  - the commissioner sets it up in a browser from HQ's data: every unowned player (about 780), each team's real cap
    space and open spots (about 110);
  - 14 bot managers nominate and bid through the API until nobody can put anyone else up: plain bids, bids with a max,
    maxes set early, chat; each team prices players at HQ's value times its own taste;
  - the commissioner and three managers keep the room open the whole time (two on phones, one of them with its CPU
    slowed four times, like a mid-range phone); one reloads part way;
  - the server is killed and started again mid-auction.

  It checks every rule at the end (spots, money, terms, hometown discounts), that every browser agrees with the
  server, the results export, and that `--verify` rebuilds the same auction. It also sets limits on:
  - the server's memory (under 300 MB) and answer time (95% under half a second);
  - a restart with the full record (under 5 s);
  - each browser's memory (under 150 MB);
  - stalls (at most 5 over 200 ms);
  - page switches on the slowed phone (under 1.5 s).

  Measured on 2026-12-18: 111 players sold in about 3 minutes; the server used 66-110 MB and answered 95% of moves in
  about 20 ms; a restart took about 0.1 s. On the slowed phone the longest stall was 172 ms, with none over 200 ms.
  Before the fixes it found, that phone froze for up to 2.1 s at a time. The fixes:
  - dates formatted once a minute, not on every redraw;
  - the pool sorted once;
  - parts of the page that haven't changed are left alone;
  - redraws merged while bids arrive in bursts.

  `SOAK_SECS` sets each lot's clock (20 s), `SOAK_CPU` the phone's slowdown (4), `SEED` the bots' tastes. CI runs it
  as it is. Its machines are faster than the one the limits were set on: with the phone slowed only twice, CI's
  longest stall was 67 ms.
- **The other pages on a slowed phone** (2026-12-18, CPU slowed four times). Sign in & setup froze for 0.7 s, working
  out each player's hometown team twice and the whole pool twice; it now takes 0.34 s. The Rules page, which redraws
  with the room, built the whole pool just to read the settings: 0.32 s, now 0.05 s. The setup and the rules read
  exactly as before. Every other auction and app page stays under 0.2 s.

- **The pages added on 2026-12-22** (contract calls, market, board, player card, queue, clocks): axe (WCAG 2.1 AA and the
  2.2 tap sizes) finds nothing in either theme, on a computer or a phone, after three fixes: a long name no longer wraps
  under its ☆ (tapping the star's lower half opened the player instead), the market's two wide tables scroll by keyboard,
  and links and tables in HQ's player pop-up get what pages already had. With the CPU slowed four times nothing holds a
  phone longer than 0.15 s.

## Timeline to summer 2027

The commissioner's own calendar, step by step, is `docs/AUCTION_SUMMER.md`.

| When | What |
| --- | --- |
| Winter 2026-27 | On staging. Managers try the practice room; collect what feels wrong or missing. |
| March 2027 | Choose the host, run the container with HTTPS and off-machine backups. |
| April 2027 | **Dress rehearsal 1**: a two-day mock slow auction with all 14 managers on the real host (fake money, real phones). |
| May 2027 | Fix what the rehearsal found. Lock the settings to the league's rules for 2027. Restore drill. |
| June 2027 | **Dress rehearsal 2**, same host and settings as the real one. Promote the room to the live site. |
| The auction (the commissioner sets the date) | Run it here. Keep CouchManagers as a fallback for the first real auction only. |

## Not done yet (to iron out)

- **A host**: three setups are ready and tested (above). The league still has to pick one, pay for it and point a
  name at it. That takes about 20 minutes with `setup-vps.sh`.
- **Manager feedback**: the room was tested by scripts and 15 automated browsers, not by the 14 managers.
- **League rules to confirm**:
  - default clock lengths;
  - overnight hours;
  - tokens or turns, and how many;
  - whether bids count overnight;
  - whether the roster-spot reserve applies;
  - whether the pool should be only UFAs off league contracts;
  - the bid rules: bigger steps, bid units, a top bid (none of these are set by default);
  - whether a bid over a later season's cap is warned (the default) or refused;
  - whether a player won under 27 is an RFA when the deal ends (default: no, as on the 2026-27 sheet).

  Each is a setting, labeled with the default it ships with.
- **Hometown discount on Fantrax**: HQ reads it from the nightly roster moves. A move Fantrax doesn't show in its
  transaction feed (a commissioner fix, for example) won't be seen, so check the pool's 🏠 list before the auction.
- **The staging app's own league server** (docs/APP_GOING_LIVE.md) has its own auction room inside the full app. This
  room needs none of that: it is the stand-alone CouchManagers replacement.
