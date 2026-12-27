/* Dynasty Puck HQ - "Show me around the auction room": the room explained on a practice auction that is on, so what is said can be done on the spot.
   Started by the link #/auction-room?show=1, wherever it stands (the room's first page, its rules, the practice auction, Start Here, the search box, a
   message to the league). The box, the rings and the keys are showme.js's (DP.showTour, room: true); here are the steps and the auction under them.
   It never touches a real auction: signed in to one, somebody is asked first, the tour runs in the practice room on this device, and the end of it, whichever,
   leads back to the real one with the same sign-in. Its clocks stand still while the box is open (AU.hold): bids count, nothing runs out under a reader, and the
   other teams do only what a step is about (AU.put). Every amount, time and rule in the texts comes from the auction's own settings.
   The words: docs/AUCTION_ROOM.md (nothing here says what a player will cost). On the published site this file comes with showme.js (index.html, part "show").
   The commissioner's tour, #/auction-admin?show=1, has its steps in auction-tour-admin.js; how a tour starts, waits and ends is here for both.
   Test: tools/test/auction_tour_browser_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, AU, A, h, fm;
  var lid = '', own = false, shown = false, back = false, big = null, before = null;   // the player the tour is about, "Yours" was pressed by the tour, somebody bid more, signed in to a real auction, Big buttons were on, what was up when "put a player up" began

  // ------------------------------------------------------------ the auction under it
  function me() { return AU.me().t; }
  function phone() { return U.vw() <= 860; }
  function vis(q, box) { return U.qsa(q, box || document).filter(function (e) { return e.getClientRects().length; })[0] || null; }
  function word() { return phone() ? 'tap' : 'click'; }
  function took(S, t, pid) { var m = 0; S.teams.forEach(function (x) { var y = (S.maxes[x.t] || {})[pid]; if (x.t !== t && y && y.a > m) m = y.a; }); return m; }
  // the first of them the reader can bid on twice; best one whose leader has no secret max over his price, so that the reader's bid leads
  function choose(P, t, L) {
    var ok = L.filter(function (l) { return l.by !== t && A.nextBid(P, l) + 200 <= A.capFor(P, t, l.pid); });
    return ok.filter(function (l) { return took(P, t, l.pid) <= l.bid; })[0] || ok[0] || null;
  }
  function byEnd(P) { return P.lots.slice().sort(function (a, b) { return a.ends - b.ends; }); }
  function fits(P, t) { return !!P && P.fmt === A.FORMAT && P.status === 'live' && !P.last && P.teams.some(function (x) { return x.t === t; }) && A.room(P, t).spotsLeft > 1 && !!choose(P, t, byEnd(P)); }
  function lot() {
    var l = lid && h.lotOf(lid); if (l) return l;
    l = choose(AU.P, me(), AU.order(AU.v)); lid = l ? l.id : ''; return l;   // (sold or taken down since)
  }
  function maxOn(l) { return l ? h.myMax(AU.v, l, me()) : 0; }
  function bidOn(l) { return !!l && (h.myTop(l, me()) > 0 || maxOn(l) > 0); }
  function secs(n) { return A.secsTxt(n).replace(/(\d+) (sec|min|h|d)\b/g, function (x, k, u) { return k + ' ' + { sec: 'second', min: 'minute', h: 'hour', d: 'day' }[u] + (k === '1' ? '' : 's'); }); }
  function yrs(n) { return n + ' year' + (n === 1 ? '' : 's'); }
  function name(l) { return esc(h.pn(l.pid)); }
  function last(l) { return name(l).split(' ').slice(1).join(' ') || name(l); }

  // a new practice auction with a dozen players up, one of the first of them free to bid on. A team with no room left has nothing to show: another one then
  function fresh(t) {
    var i = 0, L; do { AU.practice(t, { each: 2, ahead: 45 }); if (!i && A.room(AU.P, AU.P.you).spotsLeft < 2) { t = AU.v.teams.slice().sort(function (a, b) { return b.spotsLeft - a.spotsLeft; })[0].t; continue; }
      L = AU.order(AU.v).slice(0, phone() ? 3 : 5).map(function (l) { return l; }); } while (++i < 12 && !L.some(function (l) { return l.by !== AU.P.you && took(AU.P, AU.P.you, l.pid) <= l.bid; }));
  }
  // the parts of the room it needs, by the layout that is on: a phone's sections, the wide room's tabs, or (a layout of one's own without that block) its drawer
  function open(k) {
    if (phone()) { var s = { lots: 'bids', nominate: 'nom', roster: 'team', activity: 'chat' }[k], a = s && (AU.sec || 'bids') !== s && U.qs('#aur-tabs a[data-sec="' + s + '"]'); if (a) a.click(); return; }
    if (k === 'activity') { if (vis(FEED)) return; k = 'chat'; }
    if (k === 'lots' && card()) return;
    var t = U.qs('.adr [data-tab="' + k + '"]'); if (t) { if (t.getAttribute('aria-selected') !== 'true' || !t.getClientRects().length) t.click(); return; }
    var b = U.qs('.adr-top [data-show="' + k + '"]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click();
  }
  var FEED = '.adr-foot, .amy-i[data-p=q], .amy-i[data-p=p]';
  function part(s) { return typeof s.o === 'function' ? s.o() : s.o; }
  function drawer() { return U.qs('.amy-dr'); }
  function shut(k) { var d = drawer(), b = d && U.qs('[data-drx]', d); if (b && !(k && d.querySelector('.adr-p-' + k + ', .adr-m-' + k))) b.click(); }
  // his card, where it can be bid on
  function card() {
    var l = lot(), q = l && '[data-l="' + l.id + '"]'; if (!l) return null;
    return U.qsa('.aur-lot' + q + ', .adr-lot' + q + ', .amy-one' + q + ', .amy-need li' + q).filter(function (e) { return e.getClientRects().length && (vis('[data-quick], [data-bidm]', e) || l.by === me() && !e.closest('.tv, .amy-s4')); })[0] || null;
  }
  function bidBox() { var i = vis('.amy-i[data-p=c] #aur-bma'); return i && i.closest('.amy-i'); }
  function money() { return vis('.aur-me') || vis('.amy-i[data-p=g]') || vis('.adr-big'); }
  function roster() {
    if (!phone()) return vis('#adr-ros') || vis('.amy-i[data-p=h]') || vis('.amy-i[data-p=s]') || drawer();
    var d = U.qs('details.aur-ros'), t; if (!d) return vis('#aur-mine'); if (!d.open) d.open = true;
    t = vis('.nr-s.lead', d) || vis('.nr-s.open', d); return t && t.closest('section') || d;
  }
  function yours() { return nomBox() && vis('[data-nomp=Y]', nomBox()); }
  function nomBox() { return vis('#aur-nom'); }
  function house() { var b = nomBox(), e = b && (vis('.aur-htd.good', b) || vis('.aur-htd', b)); return e && e.closest('li, tr, .aur-pl') || null; }

  // ------------------------------------------------------------ the steps
  // [k, name in the list, heading, text, what is ringed, the part of the room it opens (o), live: the ringed part can be pressed, done: what the reader was asked for has happened]
  function make() {
    var v = AU.v, set = v.settings, T = [], add = function (x) { x.r = 'auction-room'; T.push(x); }, nap = function (x) { return '<b class="shm-go">' + x + '</b>'; };
    var over = function (l) { return Math.ceil((A.nextBid(AU.state(), l) + 150) / 100) * 100; };
    // (what his card has for it: a button with its own words, or on a laptop's card his name)
    var how = function () { var c = card(), b = c && U.qsa('[data-bidm]', c).filter(function (x) { return x.getClientRects().length; }).pop(), x = b && b.textContent.trim(); return bidBox() ? 'use the bid box' : !x || x === h.pn(lot().pid) ? word() + ' his name' : word() + ' “' + x + '”'; };
    add({ k: 'up', n: 'Who is up', o: 'lots', live: false, h: 'Who is up for bids', at: function () { return [card()]; },
      t: function () { return 'Each card is a player: the price, who leads, the time left. When the time is up, the leader gets him: after ' + secs(set.openSecs) + ' here, usually ' + secs(A.defaults().openSecs) + ' in the real auction.<small>This is practice: you play ' + esc(h.tname(me())) + ', nothing counts, and the clocks wait for the tour.</small>'; } });
    add({ k: 'bid', n: 'How to bid', o: 'lots', live: true, at: function () { return [card()]; }, done: function () { return bidOn(lot()); },
      h: function () { return this.did ? lead() ? 'You lead' : 'Your bid is in' : vis('[data-quick]', card()) ? 'Bid with one ' + word() : 'How to bid'; },
      t: function () {
        var l = lot(), S = AU.state(), nx, y, up; if (!l) return 'The button on a card bids the next step.';
        if (this.did) return lead() ? 'If nobody bids more before the clock runs out, ' + last(l) + ' is yours for ' + fm(l.bid) + ' a season, for ' + yrs(A.term(S, l.bid)) + '.' : esc(h.tname(l.by)) + ' went higher already. That happens fast; the next step is about it.';
        nx = A.nextBid(S, l); y = A.term(S, nx); up = set.bands.filter(function (b) { return b[2] > y; })[0];
        return (vis('[data-quick]', card()) ? 'The button bids the next step up.' : 'A bid is the next step up, or more.') + ' The price also sets how long his contract is: ' + fm(nx) + ' is ' + yrs(y) + (up ? ', and from ' + fm(up[0]) + ' it\'s ' + yrs(up[2]) : '') + '.' + nap('Try it: ' + (vis('[data-quick]', card()) ? word() + ' “Bid ' + fm(nx) + '”.' : how() + ', type ' + h.inM(nx) + ', then “Bid it now”.'));
      } });
    add({ k: 'out', n: 'Outbid', o: 'lots', live: true, at: function () { return [card()]; }, before: outbid,
      h: function () { return !lead() ? 'Somebody bid more' : shown ? 'You lead again' : 'When somebody bids more'; },
      t: function () {
        var l = lot(), late = !set.extSecs ? '' : ' A late bid ' + (set.extMode === 'add' ? 'adds ' : 'leaves at least ') + secs(set.extSecs) + (set.extMode === 'add' ? ' to' : ' on') + ' the clock, so there is time to answer.'; if (!l) return 'You see it on his card, and you can bid again.';
        if (lead() && shown) return 'It goes back and forth like this until nobody bids more and the clock runs out.' + late;
        return (lead() ? 'His card turns red, and the money you had on him is free again.' : esc(h.tname(l.by)) + ' leads at ' + fm(l.bid) + ' now. The card is red, and the money you had on him is free again.') + ' Bid once more, or let him go.' + late;
      } });
    add({ k: 'max', n: 'Max bid', o: 'lots', live: true, at: function () { return [card(), bidBox()]; }, before: function () { var c = bidBox() && card(), b = c && vis('[data-bidm]', c); if (b) b.click(); },   // (a bid box that is always there may stand at somebody else)
      done: function () { var l = lot(); return maxOn(l) > 0 && lead(); },
      h: function () { return this.did ? 'The room bids for you now' : 'Let the room bid for you'; },
      t: function () {
        var l = lot(); if (!l) return 'Set the most you would pay, and the room bids for you up to there.';
        if (this.did) return 'You lead at ' + fm(l.bid) + '. When somebody goes higher, the room answers, up to your max of ' + fm(maxOn(l)) + '. The others see only the bids.';
        return 'Set the most you would pay, and the room answers every bid for you: one step at a time, no further than it must.' + nap('Try it: ' + how() + ', type ' + h.inM(over(l)) + ', then “Set my max”.');
      },
      tip: function () { var l = lot(); return this.did ? 'Your max is set. Close this to go on.' : l ? 'Type ' + h.inM(over(l)) + ', then “Set my max”. “Bid it now” bids all of it at once.' : 'Close this to go on with the tour.'; } });
    add({ k: 'money', n: 'Your money', o: function () { return money() ? 'lots' : 'roster'; }, live: false, h: 'What you can still spend', at: function () { return [money()]; },
      t: function () {
        var S = AU.state(), t = me(), r = A.room(S, t), n = r.spotsLeft - 1;
        return 'You can bid up to ' + fm(Math.max(0, A.capFor(S, t, ''))) + ' on one player now.' + (set.reserve && n > 0 ? ' The room keeps ' + fm(set.minBid) + ' back for each other open spot, so you can fill them all.' : '') + ' What you lead counts as spent until somebody bids more.' +
          (A.capsOn(S) && set.caps.length > 1 && set.futureCap !== 'off' ? '<small>A deal of several years also counts under the later seasons\' caps. The room ' + (set.futureCap === 'block' ? 'refuses a bid that goes over one.' : 'warns you when a bid goes over one.') + '</small>' : '');
      } });
    add({ k: 'roster', n: 'Your roster', o: 'roster', live: false, h: 'Your roster next season', at: function () { return [roster()]; },
      t: function () { var l = AU.v.lots.filter(function (x) { return x.by === me(); })[0]; return 'Every spot for ' + esc(set.firstSeason) + ' and who fills it. ' + (l ? name(l) + ' has a ▲: you lead, so he counts already. ' : 'A player you lead gets a ▲ and counts already. ') + 'When you win him it turns into a ✓. A dashed spot is still open.'; } });
    var noms = set.nomMode === 'tokens' && !A.noNoms(set), turns = set.nomMode === 'turns', can = function () { return !h.cantNom(AU.state(), me(), AU.now()); };
    add({ k: 'nom', n: 'Nominate', o: 'nominate', live: true, at: function () { var b = nomBox(), r = b && phone() && window.innerHeight < 760 && vis('[data-nom]', b); return [r ? r.closest('ul, ol') || b : b]; },   // (a small phone has room for the first player or two, not for the search above them)
      before: function () { if (!before) before = nomNow(); },
      done: function () { var n = nomNow(), b = before; return !!b && (Object.keys(n.up).some(function (x) { return !b.up[x]; }) || n.q > b.q); },
      h: function () { return this.did ? nomNow().q > before.q ? 'He is in your queue' : 'He is up' : A.noNoms(set) ? 'Who can be put up' : 'Put a player up'; },
      t: function () {
        var q = phone() ? '“＋&nbsp;Queue”' : '“Queue & list”', l;
        if (this.did && nomNow().q > before.q) return 'The room can put him up for you as soon as you can nominate, also while you are away. You choose that ' + (phone() ? 'under this list' : 'under “Queue & list”') + '.';
        if (this.did) { l = AU.v.lots.filter(function (x) { return x.nomBy === me() && !before.up[x.id]; }).pop(); return (l ? name(l) + ' is up for everybody, and you lead at ' + fm(l.bid) + '. ' : '') + (noms ? (left1() ? 'You can put up ' + left1() + ' more now, and the next one' : 'You can put up the next one') + ' when ' + (set.tokenTo === 'winner' ? 'you win a player' : 'he is sold') + '. ' : '') + '<small>' + q + ' lines players up, and the room puts them up for you.</small>'; }
        if (A.noNoms(set)) return 'In this auction the commissioner puts the players up. This list has everybody who is still to come.';
        return 'Nobody can bid on a player until a team puts him up. ' + (turns ? 'Teams do that in turns. ' : '') + 'Your opening bid is ' + fm(set.minBid) + ' or more, and you lead with it.' + (can() ? nap('Try it: press “Nominate” beside somebody' + (phone() ? ', or ' + q + ' to line him up for later' : '') + '.') + (phone() ? '' : '<small>' + q + ' is for later: you line players up, and the room puts them up for you.</small>') : ' ' + q + ' lines players up, and the room puts them up for you when you can.');
      },
      tip: function () { return this.did ? 'Close this to go on.' : 'The opening bid is filled in. “Put him up” does it.'; } });
    if (set.htdPct) add({ k: 'home', n: 'Discount', o: 'nominate', live: false, h: 'Your own free agents cost you less', at: function () { return [yours(), house()]; }, before: function () { var b = yours(); if (b && b.getAttribute('aria-pressed') !== 'true') { b.click(); own = true; } },
      t: function () { return (yours() ? '“Yours” shows the players who were on your team until their deals ended. Win one' : 'Here you would find the players who were on your team until their deals ended. Win one') + ' with a green house and you pay ' + set.htdPct + '% less than you bid. The bid still sets the years.<small>' + (phone() ? 'A grey house is another team\'s discount.' : 'The badge of another team means that the discount is theirs.') + '</small>'; } });
    add({ k: 'feed', n: 'Activity', o: 'activity', live: false, h: 'What just happened, and the chat', at: function () { return [phone() ? vis('#aur-feed') : drawer() || vis(FEED)]; },
      t: function () { return phone() || !U.qs('.adr [data-tab=activity]') ? 'Every bid and every sale, the newest first. What you write here goes to everybody in the auction.' : '“Activity” has every bid and every sale, the newest first. “Chat” goes to everybody in the auction, and “Sold” is who won whom.'; } });
    add({ k: 'bell', n: 'Alerts', o: 'lots', live: false, last: true, h: 'Alerts on your phone', at: function () { return [vis('[data-alerts]')]; }, top: true,
      t: function () { return 'The bell tells your phone when you\'re outbid' + (turns ? ', when it\'s your turn' : '') + ' and when you win, also with the site closed. Turn it on ' + (back ? 'when you are back in the real auction.' : 'once you\'re signed in to the real auction: the commissioner sends you the link and a password.') + '<small>' + (back ? 'Done brings you back to the real auction.' : 'Done lets the clocks run again, and you can go on practicing.') + '</small>'; },
      x: (back ? '<button type="button" class="btn sm" data-a="stay">Go on practicing</button> ' : '') + '<a class="btn sm" href="#/auction-rules">The rules</a> <a class="btn sm" href="assets/Auction-Quick-Guide.pdf" target="_blank" rel="noopener">Quick guide (PDF)</a>' });
    return T;
  }
  function lead() { var l = lot(); return !!l && l.by === me(); }
  function left1() { return (AU.v.tok || {})[me()] || 0; }
  function nomNow() { var o = {}; AU.v.lots.forEach(function (l) { if (l.nomBy === me()) o[l.id] = 1; }); return { up: o, q: AU.queue().items.length }; }

  // "somebody bid more": whoever led before, or the next team that can. Without a bid of the reader's yet, the tour makes it: there is nothing to see without
  function outbid() {
    var l = lot(), t = me(), S = AU.state(), was; if (!l || maxOn(l)) return; was = l.by;
    if (!bidOn(l) && l.by !== t) { AU.put(t, { type: 'bid', lot: l.id, amt: A.nextBid(S, l) }); l = lot(); }
    if (l.by !== t) return;
    var T = AU.v.teams.map(function (x) { return x.t; }).filter(function (x) { return x !== t && x !== was; }); if (was !== t) T.unshift(was);
    shown = T.some(function (x) { return AU.put(x, { type: 'bid', lot: l.id, amt: A.nextBid(AU.state(), l) }).ok; });
  }

  // ------------------------------------------------------------ in sight: what is ringed, just under the lines that stay at the top (page: the page itself scrolls on a laptop too)
  function toView(s, page) {
    var e = s.at && s.at()[0], y = 0, r; if (Array.isArray(e)) e = e.filter(function (x) { return x.getClientRects().length; })[0]; if (!e) return;
    if (!phone() && !page) { e.scrollIntoView({ block: 'nearest' }); return; }
    U.qsa('.top, .aur-me, .aur-jrow').forEach(function (m) { var c = getComputedStyle(m); if (!m.contains(e) && c.position === 'sticky' && m.offsetHeight) y = Math.max(y, parseFloat(c.top) + m.offsetHeight); });
    r = e.getBoundingClientRect(); y += 14; if (page && !phone() && r.top >= y && r.bottom <= window.innerHeight - 14) return; window.scrollTo(0, Math.max(0, window.scrollY + r.top - y));
  }

  var ROOM = {
    room: true, make: make, page: 'auction-room', fits: fits, fresh: fresh,
    ready: function () { return !!AU.v && !!U.qs('#main #aur-lots, #main .adr'); },
    floor: function (H) { var t = phone() && U.qs('#aur-tabs'), r = t && t.getBoundingClientRect(); return r && r.height ? r.top : H; },
    leave: function (s) { var o = part(s); var t = U.qs('#toast'), b = own && yours(); if (t) t.style.display = 'none'; if (own && s.k !== 'home') { own = false; if (b) b.click(); } shut(o === 'activity' ? 'chat' : o); },
    enter: function (s) { if (s.before) s.before(); open(part(s)); toView(s); setTimeout(function () { if (DP.showStep() === s.k) toView(s); }, 60); },
    did: function (s) { toView(s); },
    press: function (a) { if (a === 'stay') { back = false; DP.showEnd(true); } },
    end: function () { var b = own && yours(); own = false; if (b) b.click(); shut(); U.store.set('aur_toured', 1); over(); }
  };
  // the end of either tour, whichever way: back to the real auction, or the practice one runs again
  function over() {
    if (big) U.store.set('aur_big', big); big = null; goOn(60);
    if (back) { back = false; if (AU.offPractice()) U.toast('You\'re back in the real auction. The practice one is kept.', 5000); return; }
    if (AU.hold(false, 45)) U.toast('The clocks run again: go on practicing as long as you like', 5000);
  }
  function goOn(secs) { if (AU.conn && AU.conn.mode === 'practice' && AU.P && AU.P.paused) AU.act({ type: 'cm.resume', minSecs: secs }); }   // (paused before the tour, or in it)

  // (a phone's Big buttons are only set aside while the tour is on: with the page closed or reloaded in the middle of it they stayed off for good)
  window.addEventListener('pagehide', function () { if (big) U.store.set('aur_big', big); }); window.addEventListener('pageshow', function (e) { if (big && e.persisted) U.store.set('aur_big', false); });

  // ------------------------------------------------------------ the way in
  // who is in the team's picker answers it first; then on with it, picked or not (the first team then)
  function withTeam(tour, go) {
    if (DP.state.team || !DP.openPicker) { go(); return; }
    DP.openPicker(); var t = setInterval(function () { if (U.qs('#picker-bg').classList.contains('open')) return; clearInterval(t); if (location.hash.indexOf('#/' + tour.page) === 0) go(); }, 150);
  }
  // what the commissioner's tour shares with this one
  var KIT = { phone: phone, vis: vis, word: word, secs: secs, toView: toView, floor: ROOM.floor, press: ROOM.press, over: over, goOn: goOn, back: function () { return back; } };
  DP.auctionTour = function (k, admin) {   // admin: the commissioner's (auction-tour-admin.js)
    AU = DP.AU; A = window.DPA; if (!AU || !A || !AU.h) return; if (DP.showStep()) DP.showEnd(); h = AU.h; fm = A.fmtM; lid = ''; before = null; back = own = shown = false;
    var tour = admin ? DP.auctionTourAdmin(KIT) : ROOM, c = AU.conn, real = c && c.mode === 'server' && c.token;
    if (!real) { withTeam(tour, function () { begin(tour, k, c && c.mode === 'practice' ? c.me.t : DP.state.team); }); return; }
    ui.ask('Take the tour in a practice auction? You\'re signed in to ' + (AU.v ? AU.v.settings.name : 'the real auction') + ', and you stay signed in. The tour uses a practice auction on this device, so nothing you press in it counts. At the end you\'re back in the real one.', 'Start the tour', { no: 'Not now' }).then(function (yes) {
      if (yes && AU.conn === c) { back = true; begin(tour, k, (c.me && c.me.t) || DP.state.team); }
    });
  };
  function begin(tour, k, t) {
    var P = AU.P || U.store.get('aur_practice', null), on = AU.conn && AU.conn.mode === 'practice', go = function (t1) {
      if (t1) tour.fresh(t1); else { if (!on) AU.toPractice(P.you && tour.fits(P, P.you) ? P.you : t); goOn(60); }
      big = U.store.get('aur_big', null); if (big && phone()) { U.store.set('aur_big', false); AU.lotSig = null; } else big = null;
      if (AU.filter !== 'all') AU.reveal();
      AU.hold(true); lot(); AU.redraw(); DP.showTour(tour, k);
    };
    if (!P) { go(t || DP.meta.gms[0].code); return; }
    if (tour.fits(P, on ? AU.conn.me.t : P.you || t)) { go(); return; }
    // the one that is kept here has nothing left to show (over, a full roster, nobody up, not open yet)
    ui.ask('Start a new practice auction for the tour? The one you have now is thrown away: ' + (P.status === 'done' ? 'it\'s over' : P.status === 'setup' ? 'it isn\'t open yet' : 'it has nobody left to bid on') + '.', 'Start it', { no: 'Not now' }).then(function (yes) { if (yes) go(t || P.you || DP.meta.gms[0].code); else if (back) back = false; });
  }
})();
