/* Dynasty Puck HQ - "Show the commissioner around": the Commissioner page explained to whoever runs the auction, on a practice auction that is on. Started by the
   link #/auction-admin?show=1, wherever it stands (the top of that page, the auction room's first page, the search box, a message).
   Nine steps, in the order an evening needs them; three of them ask to be done on the spot. The box is showme.js's; how the tour starts, how the clocks stand still
   and how it leads back to a real auction is auction-tour.js's (K below, DP.auctionTour(k, 'admin')). Nothing here is ever done to a real auction. What a
   practice auction doesn't have (passwords, the server's backups, reminders) is said, with its place.
   Every name in “quotes” is what stands on the screen: the check looks for each. Test: tools/test/auction_tour_admin_browser_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;

  DP.auctionTourAdmin = function (K) {
    var AU = DP.AU, A = window.DPA, h = AU.h, fm = A.fmtM, lid = '', from = 0, was = false;   // the player a step is about, the last line of the history when it began, "Pause" was pressed in it
    function name(l) { return esc(h.pn(l.pid)); }
    function top() { return [U.qs('#aur-cs')]; }
    function btn(x) { return U.qs('#aur-cs [data-cm="' + x + '"]'); }

    // ------------------------------------------------------------ the player a step is about
    // the first one up whose last bid can be taken back, with nobody's max putting it straight on again: tried on a copy, so "Undo last bid" never answers with why not
    function undoable(l) {
      var Q = JSON.parse(JSON.stringify(AU.P)), x; if (!l.undo || !A.apply(Q, { at: AU.now(), by: { t: null, c: 1 }, a: { type: 'cm.undo', lot: l.id } }).ok) return false;
      x = Q.lots.filter(function (y) { return y.id === l.id; })[0]; return !!x && x.bid < l.bid;
    }
    function lot() {
      var l = lid && h.lotOf(lid), L; if (l) return l;
      L = AU.order(AU.v); l = L.slice(0, 10).filter(undoable)[0] || L.filter(function (y) { return y.undo; })[0] || L[0]; lid = l ? l.id : ''; return l || null;   // (taken down since: the next one)
    }
    // before a step that asks for something; once it's done it stays with the player it was done to
    function begin() { if (this.did) return; lid = ''; from = AU.seq; was = false; lot(); }
    // the reader did it, to whichever player
    function done(k) { var e = AU.log.filter(function (x) { return x.s > from && x.k === k && x.l; }).pop(); if (e) lid = e.l; return !!e; }
    function row() { var l = lot(), b = l && U.qs('#aur-cl [data-clockl="' + l.id + '"]'); return b ? inner(b.closest('li')) : U.qs('#aur-cl'); }
    // what stands in a line, not the whole width of it: so there is room for the box beside it on a phone held sideways
    function inner(li) { return U.qsa('b, span, button', li); }
    function low() { return window.innerHeight <= 480; }

    // ------------------------------------------------------------ the steps (what one can have: showme.js, above DP.showTour)
    function make() {
      var T = [], add = function (x) { x.r = 'auction-admin'; T.push(x); }, go = function (x) { return '<b class="shm-go">Try it: ' + K.word() + ' ' + x + '</b>'; };
      add({ k: 'rules', n: 'The rules', live: false, h: 'Set the rules before the start', at: function () { return [U.qs(low() ? '#aur-setc h2' : '#aur-setc')]; },
        t: '“Bid rules and settings” has the money, the clocks and the nominations. You can still change them while the auction runs: a new clock counts from the next bid, and a sale keeps its price and years.<small>Practice: nothing counts, and the clocks wait for the tour.</small>' });
      // (on a phone the line that stays at the top has the button, and how it stands beside it)
      add({ k: 'pause', n: 'Pause', live: true, before: begin, view: top, at: function () { var c = K.phone() && K.vis('.aur-cml'); return c ? [c] : [btn('pause') || btn('resume'), U.qs('#aur-cs > p')]; },
        done: function () { if (AU.v.paused) was = true; return was && !AU.v.paused; },
        h: function () { return this.did ? 'It runs again' : AU.v.paused ? 'It\'s paused' : 'Pause and resume'; },
        t: function () {
          if (this.did) return 'Every player has the time he had before, and at least the minutes you gave.' + (K.phone() ? ' This line stays at the top of the page, wherever you are on it.' : ' The buttons beside it are for the end; the last step is about them.');
          return AU.v.paused ? 'Every clock has stopped, nobody can bid, and every team sees why. “Resume” asks how long each player gets at least, so that nobody loses one while people come back.' + go('“Resume”, and again in the question.')
            : 'Somebody has a problem, or the league needs a break: “Pause” stops every clock, and nobody can bid until you press “Resume”.' + go('“Pause”, and again in the question.');
        } });
      add({ k: 'clock', n: 'More time', live: true, before: begin, at: function () { return [row()]; }, done: function () { return done('clock'); },
        h: function () { return this.did ? 'His clock is set' : 'Give a player more time'; },
        t: function () {
          var l = lot(); if (!l) return '“Clock”, beside every player who is up, sets how long he has left.';
          if (this.did) return name(l) + ' has ' + K.secs(Math.round((l.ends - AU.now()) / 1000)) + ' now, and everybody\'s screen shows it. The number you type is all he has left, so the same button makes a clock shorter too.';
          return '“Clock” sets how long one player has left, for example when a team can\'t get in. The other clocks stay as they are.' + go('“Clock”, then “Set it”.');
        } });
      add({ k: 'undo', n: 'A wrong bid', live: true, before: begin, at: function () { return [row()]; }, done: function () { return done('undo'); },
        h: function () { return this.did ? 'The bid is gone' : 'Take back a wrong bid'; },
        t: function () {
          var l = lot(); if (!l) return '“Undo last bid”, beside every player who is up, takes back the newest bid on him.';
          if (this.did) return name(l) + ' is back at ' + fm(l.bid) + ', and ' + esc(h.tname(l.by)) + ' leads. The teams it\'s about are told. The history keeps the bid, struck out, with your reason if you typed one.';
          return 'Somebody typed a wrong price? “Undo last bid” takes back the newest bid on a player. The price and the leader are what they were before it.' + go('“Undo last bid”, then “Undo it”.');
        } });
      add({ k: 'sale', n: 'A wrong sale', live: false, h: 'Correct a sale, or take it back', at: function () { var li = U.qs('#aur-cd li'); return [li ? inner(li) : U.qs('#aur-cd')]; },
        t: function () { return (U.qs('#aur-cd li') ? '' : 'Every sale will stand here with three buttons. ') + '“Correct the sale” changes the team or the price, and the years follow. “Back up for bids” puts him up again at his winning bid, after the end too. “Back to the pool” takes the sale back altogether.'; } });
      add({ k: 'for', n: 'For a manager', live: false, h: 'Act for a manager who isn\'t there', at: function () { var c = U.qs('#aur-assign').closest('.card'); return [low() ? U.qs('h2', c) : K.phone() ? [U.qs('h2', c), U.qs('[name=mode]', c)] : c]; },   // (a phone has room for the part it is about)
        t: '“Bid for a team”, beside every player who is up, enters a bid for them, or a max that goes on bidding for them. With this form you put a player up for them (“Put him up for bids, as this team”), or enter a sale made outside the room. The history says that it was you.' });
      add({ k: 'say', n: 'Write to all', live: false, h: 'Write to everybody', at: function () { return [U.qs('#aur-note')]; },
        t: '“Announce” puts your words at the top of every team\'s page until they have read them.<small>In a slow auction on the server, “Nominations not used” stands under this box: teams that could put a player up. A setting adds a button that reminds them.</small>' });
      add({ k: 'teams', n: 'Teams', live: false, h: 'Teams, passwords and backups', at: function () { var x = low() ? ' > :nth-child(-n+2)' : ''; return [U.qsa('.aur-tadm thead tr' + x + ', .aur-tadm tbody tr:first-child' + x)]; },
        t: 'A team\'s budget or open spots are corrected here, then “Save”.<small>In a real auction only: “New password” in each team\'s row, with the sign-in link to send, and “Server” at the bottom of this page, with the backups and “Download everything”, your spare copy.</small>' });
      add({ k: 'end', n: 'The end', live: false, last: true, h: 'The end of the auction', view: top, at: function () { return [U.qsa('#aur-cs > .controls > button')]; },
        t: function () { return 'Press “Last players”, or set a time for it: nobody new goes up any more. When the last one is sold it\'s over, and “Results” has every sale and the contract sheet. “Reopen” takes the end back.<small>' + (K.back() ? 'Done brings you back to the real auction.' : 'Done lets the clocks run again.') + '</small>'; },
        x: (K.back() ? '<button type="button" class="btn sm" data-a="stay">Go on practicing</button> ' : '') + '<a class="btn sm" href="#/auction-room?show=1">Managers\' tour</a> <a class="btn sm" href="assets/Auction-Quick-Guide.pdf" target="_blank" rel="noopener">Quick guide (PDF)</a>' });
      return T;
    }

    function see(s) { K.toView(s.view ? { at: s.view } : s, true); }   // (view: more than what is ringed)

    return {
      room: true, page: 'auction-admin', make: make, floor: K.floor, press: K.press, end: K.over,
      fits: function (P) { return !!P && P.fmt === A.FORMAT && P.status === 'live' && !P.last && P.lots.length > 0; },
      fresh: function (t) { AU.practice(t, { each: 2, ahead: 180 }); },   // (long enough for a few sales)
      ready: function () { return !!AU.v && !!U.qs('#main #aur-cs .controls'); },
      leave: function (s) { var t = U.qs('#toast'); if (t) t.style.display = 'none'; if (s.k !== 'pause') K.goOn(0); },   // (skipped in the middle of a pause)
      enter: function (s) { if (s.before) s.before(); see(s); setTimeout(function () { if (DP.showStep() === s.k) see(s); }, 60); },
      did: see
    };
  };
})();
