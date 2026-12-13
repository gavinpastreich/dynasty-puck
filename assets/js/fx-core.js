/* Dynasty Puck HQ - "Potential fantasy app replacement": shared core.
 * A working prototype of a fantasy app built for this league's rules (contracts, cap, MNR, auction, prospect draft).
 * Everything starts from the real league (Fantrax rosters, slots, contracts, picks, schedule, scores) and every change
 * made in the app (lineups, adds, drops, trades, offseason decisions, the auction and the draft) is saved in a sandbox
 * on this device. The other 13 teams are run by simple AI managers that use the HQ models. A real version would keep
 * the same state in a shared database (see the "Going live" page, pages in fx-admin.js). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX = {};
  var KEY = 'fxapp1';
  FX.SLOTS = ['F', 'D', 'G', 'BN', 'IR', 'MIN'];
  FX.SLOT_NAME = { F: 'Forward', D: 'Defense', G: 'Goalie', BN: 'Bench', IR: 'Injured reserve', MIN: 'Minors' };
  FX.SLOT_SHORT = { F: 'F', D: 'D', G: 'G', BN: 'BN', IR: 'IR', MIN: 'MIN' };

  // ------------------------------------------------------------------ settings (commissioner can change them in the sandbox)
  FX.defaults = function () {
    var R = DP.E.RULES, L = R.lineup || { F: 12, D: 6, G: 2, bench: 3 };
    return {
      lineup: { F: L.F, D: L.D, G: L.G, BN: L.bench }, rosterMax: ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23,
      waivers: 'rolling', waiverHours: 48, tradeReview: 'commish', reviewHours: 24, faSalary: R.minSalary || 1, offerHours: 72, autoRun: true,
      lots: 3, clock: 20, bidStep: 0.1, nomSeconds: 20, aiPace: 1,
      draftRounds: DP.league.rounds || 3, pickClock: 25,
      aiTrades: true, deadline: true
    };
  };

  // ------------------------------------------------------------------ the sandbox
  var S = null;
  function now() { return new Date().toISOString(); }
  function initSlot(p, cnt, L) {
    if (p.fs === 'IR') return 'IR';
    if (p.fs === 'M') return 'MIN';
    if (p.fs === 'R') return 'BN';
    var s = p.G ? 'G' : p.D ? 'D' : 'F';
    if (p.fd && !p.G) s = (cnt.D || 0) < L.D ? 'D' : 'F';
    return s;
  }
  function seed() {
    var E = DP.E, set = FX.defaults(), s = { v: 1, yr: E.YEARS[0], at: now(), built: DP.meta.built, slot: {}, own: {}, k: {}, dead: {}, capX: {}, bnote: {}, log: [], board: [], claims: [], trades: [], block: {}, watch: {}, set: set, off: { dec: {} }, au: null, dr: null, n: 0, msgN: 0 };
    E.teams.forEach(function (t) {
      var cnt = {};
      E.rosters[t].slice().sort(function (a, b) { return (a.fd ? 1 : 0) - (b.fd ? 1 : 0); }).forEach(function (p) { var sl = initSlot(p, cnt, set.lineup); s.slot[p.id] = sl; cnt[sl] = (cnt[sl] || 0) + 1; });
    });
    s.board.push({ d: now(), who: '', sys: 1, t: 'Welcome to the Dynasty Puck app prototype. Rosters, slots, contracts and picks are copied from the real league (Fantrax and the contract sheet, data of ' + U.builtText() + '). Everything you do here stays on this device.' });
    return s;
  }
  // shared league (fx-net.js): the league comes from the league server and is cached under its own key
  var key = function () { return FX.netKey || KEY; };
  FX.shared = function () { return !!(FX.net && FX.net.on); };
  // is this team run by the app's AI? In the sandbox, every team but yours; in a shared league, none (managers run them)
  FX.ai = function (t) { return !FX.shared() && t !== FX.me(); };
  // the same sentence for a sandbox on one device and for the shared league
  FX.sb = function (sandbox, shared) { return FX.shared() ? shared : sandbox; };
  FX.isCommish = function () { return !FX.shared() || !!FX.net.commish; };
  // does this app run the league's clocks (waiver runs, review windows, the auction and draft rooms)? The sandbox: yes. A
  // shared league: the league server runs them when it says so (clock "server", tools/app-server/clock.js), else every
  // open app does and the first save wins
  FX.clockHere = function () { return !FX.shared() || !!FX.serverSide || !(FX.net && FX.net.srvClock); };
  FX._set = function (doc) { S = doc; S.set = Object.assign(FX.defaults(), S.set || {}); S.n = (S.n || 0) + 1; FX._idx = null; try { U.store.set(key(), S); } catch (e) { /* cache only */ } return S; };
  FX.st = function () {
    if (S) return S;
    var s = U.store.get(key(), null);
    if (!s || s.v !== 1 || !s.slot) s = seed();
    s.set = Object.assign(FX.defaults(), s.set || {});
    S = s; FX._idx = null;
    return S;
  };
  // a save the browser refuses (storage full, a private window, blocked site data) used to fail without a word: now it
  // says so (once a minute at most) and FX.saveFailed stays true until a save works again
  // when each trade last changed status (at), for the bell and the history: stamped by the app (or the server's
  // clock) that makes the change. Offers sent before this was added have no atS and show their sent time. In a shared
  // league a manager's app stamps only its own team's trades (the server takes no other team's trade from it)
  FX.stampTrades = function () {
    var me0 = FX.shared() && !FX.isCommish() ? FX.me() : null;
    ((S && S.trades) || []).forEach(function (x) { if (x && x.atS !== undefined && x.atS !== x.status && (!me0 || !FX.tradeIn || FX.tradeIn(x, me0))) { x.atS = x.status; x.at = now(); } });
  };
  FX.save = function () {
    S.n = (S.n || 0) + 1; FX._idx = null;
    FX.stampTrades();
    var ok = U.store.set(key(), S);
    if (ok === false) {
      FX.saveFailed = true;
      if (!FX._saveWarn || Date.now() - FX._saveWarn > 60000) {
        FX._saveWarn = Date.now();
        FX.toast('⚠️ Not saved: this browser refused to store the app (storage full, a private window, or site data blocked). Changes will be lost when you reload. Download a copy from Commissioner → Sandbox → Export.', 'Open', function () { DP.go('app-commish'); }, 12000);
      }
    } else FX.saveFailed = false;
    if (FX.onSave) FX.onSave();
  };
  // a save by a clock rather than a person (an auction lot closing, an auto-pick): in a shared league several apps may
  // try it at once and the ones that lose say nothing
  // undo for a manager's own move (an add, a drop): call before the move, then .arm() right after it; the undo puts the
  // league back exactly as it was, but only while nothing else has changed since (another manager's move, a clock)
  FX.undoable = function () {
    var MINE = { n: 1, watch: 1, seen: 1, msgN: 1 };
    var league = function () { var o = {}; Object.keys(S || {}).forEach(function (k) { if (!MINE[k]) o[k] = S[k]; }); return JSON.stringify(o); };
    var before = league();
    return { arm: function () {
      var after = league();
      return function () {
        if (league() !== after) { FX.toast('Too late to undo: something else changed in the league since. The commissioner can reverse it from the log.', null, null, 6000); return false; }
        var back = JSON.parse(before), keep = {};
        Object.keys(MINE).forEach(function (k) { if (S[k] !== undefined) keep[k] = S[k]; });
        Object.keys(S).forEach(function (k) { delete S[k]; });
        Object.assign(S, back, keep); FX._idx = null; FX.save();
        return true;
      };
    } };
  };
  FX.saveQuiet = function () { FX._quiet = true; try { FX.save(); } finally { FX._quiet = false; } };
  // star or unstar a player (the watch list): kept on this device, and in a shared league also for the team on the server
  // (fx-net.js FX.netWatch), so the team's other devices have it and its alerts can say when a watched player is dropped
  FX.watchSet = function (id, on) { var s = FX.st(); s.watch = s.watch || {}; if (on) s.watch[id] = 1; else delete s.watch[id]; FX.save(); if (FX.netWatch) FX.netWatch(id, !!on); return !!on; };
  // the star buttons (player card and Players rows): toggle, show it on every star for this player on screen, and say so
  // (14th usability test: a star changed on the card stayed stale on the row underneath, and nothing said it worked)
  FX.watchToggle = function (id) {
    var s = FX.st(), on = FX.watchSet(id, !(s.watch && s.watch[id])), p = DP.E.byId[id], n = p ? p.n : 'Player';
    U.qsa('[data-fxwatch="' + String(id).replace(/["\\]/g, '') + '"]').forEach(function (b) { b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', on); });
    var wt = U.qs('#fxc-watch'); if (wt) { wt.textContent = on ? '★ Watching' : '☆ Watch'; wt.setAttribute('aria-pressed', on); }
    FX.toast(on ? n + ' is on your watch list: News and the bell tell you if he is dropped or moved' : n + ' is off your watch list');
    return on;
  };
  // what a team can do about a free player in News and the bell: put in a claim / add him (the link opens his dialog on
  // Players), or, when its claim is already in, say so (14th usability test: both kept saying "put in a claim")
  FX.freeAct = function (p, me) {
    var s = FX.st(), wv = FX.onWaivers(p);
    if (me && wv && (s.claims || []).some(function (c) { return c.team === me && c.add === p.id; })) return { done: 1, t: 'your claim is in', href: '#/app-players?f=wv' };
    return { t: wv ? 'put in a claim' : 'add him', href: '#/app-players?f=' + (wv ? 'wv' : 'fa') + '&add=' + encodeURIComponent(p.id) };
  };
  FX.reset = function () {
    if (FX.shared()) { U.toast('This is the shared league: the commissioner starts it over from the Shared league page'); return false; }
    U.store.del(KEY); S = null; FX._idx = null; FX._aiWv = 0; FX.st(); FX.save();
  };
  FX.freshDoc = function () { var s = seed(); s.set = Object.assign(FX.defaults(), s.set || {}); return s; };   // the real league, untouched
  FX.stale = function () { return FX.st().built !== DP.meta.built; };
  // the league's season and the site's data out of step (eleventh usability test): the data moved to the new season
  // but the commissioner hasn't started it from the frozen opening rosters yet ('roll'), or the league was started for
  // another season than the data's ('yr'; leagues made before the field was kept have none)
  FX.seasonGap = function () { var s = FX.st(), y = DP.E.YEARS[0]; return s.roll && s.roll.season === y ? 'roll' : s.yr && s.yr !== y ? 'yr' : ''; };
  function gapHtml() {
    var g = FX.seasonGap(); if (!g) return '';
    var s = FX.st(), y = DP.E.YEARS[0];
    if (g === 'roll') return '<div class="callout warn small" id="fxgap">📅 The site\'s data has moved to ' + esc(y) + ', but this league is still in ' + esc(s.roll.from || 'last season') + '. ' + (FX.isCommish() ? 'Start the new season from the frozen opening rosters: <a href="#/app-off">Offseason Center → Opening night</a>.' : 'Until the commissioner starts the new season, the rosters and contracts here are last season\'s, while projections, schedules and stats are ' + esc(y) + '\'s.') + '</div>';
    return '<div class="callout warn small" id="fxgap">📅 This league was started for ' + esc(s.yr) + ' but the site\'s data is ' + esc(y) + ': schedules, projections and stats are ' + esc(y) + '\'s. ' + (FX.isCommish() ? 'Freeze the opening rosters and start the season in the <a href="#/app-off">Offseason Center</a>, or start the league over from the real league.' : 'The commissioner sorts this out from the Offseason Center.') + '</div>';
  }
  // re-seed rosters, slots and contracts from the latest real data; keep settings, the board, the watch list and the offseason work
  FX.resync = function () {
    if (FX.shared()) { U.toast('This is the shared league: the commissioner re-syncs it with the real league from the Shared league page (Start the league over, from the real league)'); return false; }
    var old = FX.st(), s = seed();
    ['set', 'board', 'watch', 'block', 'off', 'au', 'dr', 'dq', 'msgN', 'lus', 'nextSched', 'roll', 'hist'].forEach(function (k) { if (old[k] !== undefined) s[k] = old[k]; });
    s.board.push({ d: now(), who: '', sys: 1, t: 'Rosters re-synced with the real league (data of ' + U.builtText() + '). Sandbox moves, trades and claims were cleared.' });
    S = s; FX._aiWv = 0; FX.save();
  };

  // ------------------------------------------------------------------ who owns whom, and on what contract
  FX.ownerIn = function (s, p) { return Object.prototype.hasOwnProperty.call(s.own, p.id) ? s.own[p.id] : p.gm || null; };
  FX.owner = function (p) { return FX.ownerIn(FX.st(), p); };
  FX.slot = function (p) { return FX.st().slot[p.id] || null; };
  // contract in the sandbox: {ct, cy: [salary by season, $M], term}
  FX.k = function (p) {
    var s = FX.st(); if (s.k[p.id]) return s.k[p.id];
    return { ct: p.ct, cy: p.cy || [p.sal / 1e6] };
  };
  FX.sal = function (p, y) { var v = FX.k(p).cy[y || 0]; return typeof v === 'number' ? v : 0; };
  FX.idx = function () {
    if (FX._idx && FX._idx.n === FX.st().n) return FX._idx;
    var by = {}; DP.E.teams.forEach(function (t) { by[t] = []; });
    DP.E.P.forEach(function (p) { var o = FX.owner(p); if (o && by[o]) by[o].push(p); });
    FX._idx = { n: FX.st().n, by: by };
    return FX._idx;
  };
  FX.roster = function (t) { return FX.idx().by[t] || []; };
  FX.inSlot = function (t, sl) { return FX.roster(t).filter(function (p) { return FX.slot(p) === sl; }); };
  FX.activeIds = function (t) { var o = {}; FX.roster(t).forEach(function (p) { var sl = FX.slot(p); if (sl === 'F' || sl === 'D' || sl === 'G') o[p.id] = 1; }); return o; };
  FX.me = function () { var t = FX.shared() ? FX.net.team : DP.state.team; return t && DP.E.rosters[t] ? t : null; };

  // ------------------------------------------------------------------ the league's rules, checked on every move
  FX.countsToCap = function (sl) { var R = DP.E.RULES; return !(sl === 'IR' && R.irCapExempt !== false) && !(sl === 'MIN' && R.minorsCapExempt !== false); };
  FX.cap = function (t, y) {
    y = y || 0;
    var E = DP.E, tot = 0, ir = 0, mn = 0;
    FX.roster(t).forEach(function (p) {
      var v = FX.sal(p, y); if (!v) return;
      var sl = FX.slot(p);
      if (y === 0 && !FX.countsToCap(sl)) { if (sl === 'IR') ir += v; else mn += v; return; }
      tot += v;
    });
    var dead = 0;
    E.penaltiesOf(t).forEach(function (x) { dead += (x.amt || [])[y] || 0; });
    (FX.st().dead[t] || []).forEach(function (x) { dead += x.amt[y] || 0; });
    // the league cap plus the real league's traded cap (E.capOf), plus cap traded in this app (this season only)
    var cap = E.capOf(t, y) + (y === 0 ? (FX.st().capX || {})[t] || 0 : 0);
    return { pay: tot, dead: dead, used: tot + dead, cap: cap, space: cap - tot - dead, ir: ir, mn: mn };
  };
  // cap traded in this app: s.capX = {team: $M this season} (+ taken in, - sent away); a trade's flow is added once
  // and a commissioner reverse takes the same flow back out
  FX.addCap = function (s, cf, sign) {
    s.capX = s.capX || {};
    Object.keys(cf).forEach(function (t) { var v = Math.round(((s.capX[t] || 0) + sign * cf[t]) * 100) / 100; if (Math.abs(v) < 0.005) delete s.capX[t]; else s.capX[t] = v; });
  };
  // ------------------------------------------------------------------ trades: who sends what to whom
  // a two-team trade is {from, to, give, get}; a three-team one also has teams [proposer, ...], legs [{f, t, k}] (one
  // per player, pick or cap amount, from team f to team t) and acc {team: 1} for each other team that said yes
  FX.legs = function (tr) {
    if (tr.legs) return tr.legs;
    return (tr.give || []).map(function (k) { return { f: tr.from, t: tr.to, k: k }; }).concat((tr.get || []).map(function (k) { return { f: tr.to, t: tr.from, k: k }; }));
  };
  FX.parties = function (tr) { return tr.teams || [tr.from, tr.to]; };
  FX.tradeKeys = function (tr) { return FX.legs(tr).map(function (l) { return l.k; }); };
  FX.tradeIn = function (tr, t) { return FX.parties(tr).indexOf(t) >= 0; };
  // an offer waiting for this team's answer
  FX.tradeAwaits = function (tr, t) { return !!t && tr.status === 'pending' && t !== tr.from && FX.tradeIn(tr, t) && !(tr.acc || {})[t]; };
  // "Team A", "Team A and Team B", "A, B and C" (leaving out one team, e.g. the reader's)
  FX.partyNames = function (tr, skip, abbr) {
    var L = FX.parties(tr).filter(function (t) { return Array.isArray(skip) ? skip.indexOf(t) < 0 : t !== skip; }).map(function (t) { return abbr ? U.teamAbbr(t) : U.teamName(t); });
    return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || '';
  };
  FX.nonMinors = function (t) { return FX.roster(t).filter(function (p) { var sl = FX.slot(p); return sl !== 'MIN' && sl !== 'IR'; }).length; };
  // active players who can't fit anywhere in the lineup even with the best slotting (positions: 5 defensemen and 16
  // forwards on a 23-man roster leave a D slot empty and four forwards for three bench slots); 0 = a legal lineup exists
  FX.lineupOver = function (t) {
    var L = FX.st().set.lineup, g = 0, d = 0, f = 0, x = 0, n = 0;
    FX.roster(t).forEach(function (p) { var sl = FX.slot(p); if (sl === 'MIN' || sl === 'IR') return; n++; if (p.G) g++; else if (p.fd) x++; else if (p.D) d++; else f++; });
    var pd = Math.min(d, L.D), pf = Math.min(f, L.F), px = Math.min(x, L.D - pd + L.F - pf);
    return Math.max(0, n - Math.min(g, L.G) - pd - pf - px - L.BN);
  };
  // past the MNR games line (career NHL GP: 84 skaters / 42 goalies)
  FX.overLine = function (p) { return (p.cgp || 0) >= (p.G ? DP.E.RULES.gradGoalie : DP.E.RULES.gradSkater); };
  // graduated: on an MNR contract in the sandbox and past the line
  FX.graduated = function (p) { return FX.k(p).ct === 'MNR' && FX.overLine(p); };
  // a free agent who signs on an MNR contract ($0, the minors): an MNR player short of the graduation line, or a ranked
  // prospect with no NHL games. One test everywhere: the add checked another one and signed such a prospect to an FA
  // contract on the bench after the room and cap checks had passed him as MNR (eighth usability test)
  FX.mnrAdd = function (p) { return (p.ct === 'MNR' && !FX.overLine(p)) || (!!p.rk && !p.cgp); };
  FX.canSlot = function (p, sl) {
    if (sl === 'F') return !p.G && (!p.D || p.fd) ? '' : 'Only forwards (or F/D players) can play a forward slot';
    if (sl === 'D') return !p.G && (p.D || p.fd) ? '' : 'Only defensemen (or F/D players) can play a defense slot';
    if (sl === 'G') return p.G ? '' : 'Only goalies can play a goalie slot';
    if (sl === 'IR') return p.inj ? '' : 'Only injured players can go on IR (' + esc(p.n) + ' has no injury listed)';
    if (sl === 'MIN') {
      var cur = FX.slot(p);
      // IR counts as the active roster here: an active graduate can't go active -> IR -> minors. The app doesn't record
      // where he was when he crossed the line, so a graduate who crossed it in the minors and then went on IR needs
      // the commissioner (Commissioner tools) to put him back.
      if (FX.graduated(p) && cur && cur !== 'MIN') return esc(p.n) + ' has reached the MNR games line on the active roster, so he can\'t be sent back down' + (cur === 'IR' ? ' (if he crossed it in the minors, the commissioner can move him back)' : '');
      // minors slots are for players under the line (career NHL games): otherwise any veteran could be parked there to
      // get off this season's cap. App rule matching the real league: every salaried player in a Fantrax minors slot
      // today has fewer games than the line. The commissioner can override (Commissioner tools).
      if (FX.overLine(p) && cur !== 'MIN') return esc(p.n) + ' has ' + (p.cgp || 0) + ' career NHL games: minors slots are for players under ' + (p.G ? DP.E.RULES.gradGoalie : DP.E.RULES.gradSkater) + ' (app rule; the commissioner can override)';
      return '';
    }
    return '';
  };
  // a whole roster's problems: [{lvl:'bad'|'warn', t}]
  FX.issues = function (t) {
    var set = FX.st().set, out = [], L = set.lineup;
    ['F', 'D', 'G', 'BN'].forEach(function (sl) { var n = FX.inSlot(t, sl).length, mx = L[sl]; if (n > mx) out.push({ lvl: 'bad', t: n + ' players in ' + FX.SLOT_NAME[sl] + ' slots (max ' + mx + ')' }); else if (n < mx && sl !== 'BN') out.push({ lvl: 'warn', t: (mx - n) + ' empty ' + FX.SLOT_NAME[sl].toLowerCase() + ' slot' + (mx - n > 1 ? 's' : '') }); });
    var nm = FX.nonMinors(t); if (nm > set.rosterMax) out.push({ lvl: 'bad', t: nm + ' players on the active roster and bench (max ' + set.rosterMax + ')' });
    var c = FX.cap(t); if (c.space < 0) out.push({ lvl: 'bad', t: 'Over the cap by ' + U.m(-c.space, 2) });
    FX.roster(t).forEach(function (p) {
      var sl = FX.slot(p);
      // an injured starter: what players listed the same way did in the week being set (E.injWeek); a day-to-day one is
      // a note, not a warning (locked-in day-to-day players play most of their games)
      if ((sl === 'F' || sl === 'D' || sl === 'G') && p.inj) {
        var E = DP.E, lw = E.lockWeek(), iw = lw !== null && lw !== undefined && E.injWeek ? E.injWeek(p, lw) : null, out_ = /IR|O/.test(p.inj[0] || '');
        var odds = iw ? ': players listed that way played about ' + U.fmt(iw.curve, 1) + ' of ' + iw.N + ' games in a week like this (' + U.fmt(iw.set, 1) + ' when their manager locked them in)' : '';
        if (out_) out.push({ lvl: 'warn', t: esc(p.n) + ' is starting but listed ' + esc(p.inj[0]) + (p.inj[1] ? ' (' + esc(p.inj[1]) + ')' : '') + odds });
        else if (iw) out.push({ lvl: 'info', t: esc(p.n) + ' is starting while day-to-day' + odds });
      }
      // the injury list is Daily Faceoff's; Fantrax allows IR from its own feed, so a mirrored IR slot may still be fine
      if (sl === 'IR' && !p.inj) out.push({ lvl: 'warn', t: esc(p.n) + ' is in an IR slot but not on the injury report (may be healthy' + (FX.sal(p, 0) > 0 ? ': activating him adds ' + U.m(FX.sal(p, 0)) + ' to the cap' : '') + ')' });
    });
    return out;
  };
  // move a player to a slot (swap with the player in it when the slot is full and `swap` is given); FX.tryMove says
  // whether the same move would work ('' or why not) without making it
  FX.move = function (p, sl, swapWith) { return moveCore(p, sl, swapWith, false); };
  FX.tryMove = function (p, sl, swapWith) { return moveCore(p, sl, swapWith, true); };
  // bringing a player up from IR or the minors when the active roster is full: who could swap places with him (they
  // go down to his IR or minors slot and he takes theirs), lowest projected value first, and who on the active roster
  // could go to IR (injured) to make room. Null when he isn't in IR/minors or the roster has room.
  FX.roomFor = function (p) {
    var t = FX.owner(p), from = FX.slot(p), s = FX.st();
    if (!t || (from !== 'IR' && from !== 'MIN') || FX.nonMinors(t) < s.set.rosterMax) return null;
    var E = DP.E, wk = FX.week(), wi = wk.lock !== null ? wk.lock : Math.max(0, wk.cur);
    var val = function (q) { return E.weeklyValue ? E.weeklyValue(q, wi) : (q.WAR || 0); };
    var up = FX.roster(t).filter(function (q) { var sl = FX.slot(q); return sl !== 'IR' && sl !== 'MIN'; });
    var swaps = up.filter(function (q) { return !FX.tryMove(p, FX.slot(q), q); }).sort(function (a, b) { return val(a) - val(b); });
    var toIR = from === 'IR' ? [] : up.filter(function (q) { return !FX.canSlot(q, 'IR'); });
    return { t: t, from: from, n: FX.nonMinors(t), max: s.set.rosterMax, swaps: swaps, toIR: toIR };
  };
  function moveCore(p, sl, swapWith, dry) {
    var why = FX.canSlot(p, sl); if (why) return why;
    var s = FX.st(), from = s.slot[p.id], t = FX.owner(p), cap0 = FX.cap(t).space, nm0 = FX.nonMinors(t);
    if (swapWith) {
      var why2 = FX.canSlot(swapWith, from); if (why2) return why2;
      s.slot[swapWith.id] = from;
    } else if (sl !== 'MIN' && sl !== 'IR') {
      var L = s.set.lineup; if (FX.inSlot(t, sl).length >= L[sl]) return 'The ' + FX.SLOT_NAME[sl].toLowerCase() + ' slots are full: pick a player to swap with';
    }
    s.slot[p.id] = sl;
    // either player can be the one coming up from the minors or IR (a swap moves both), so compare the whole team
    // before and after: a move may not take the team over the cap or past the roster limit, or further past them
    var cap1 = FX.cap(t).space, nm1 = FX.nonMinors(t), back = function () { s.slot[p.id] = from; if (swapWith) s.slot[swapWith.id] = sl; };
    if (cap1 < 0 && cap1 < cap0 - 1e-9) { var up = swapWith && !FX.countsToCap(sl) ? swapWith : p; back(); return 'Moving ' + esc(up.n) + ' up would put ' + esc(U.teamName(t)) + ' over the cap'; }
    if (nm1 > s.set.rosterMax && nm1 > nm0) { back(); return 'The active roster is full (' + s.set.rosterMax + ' on the active roster and bench): swap him with a player who can go down, move an injured player to IR, or drop someone first'; }
    if (dry) { back(); return ''; }
    FX.save();
    return '';
  }
  // the best legal lineup this week (HQ's lineup optimizer: projected category value x games this week)
  // the slots the optimizer would pick this week, without saving them ({id: slot})
  FX.bestSlots = function (t, wi) { return optimize(t, wi, true); };
  // starters the optimizer would put in, and who they'd replace, with the gain in this week's value (HQ model)
  FX.lineupGain = function (t, wi) {
    var E = DP.E, b = FX.bestSlots(t, wi), ins = [], outs = [], st = function (sl) { return sl === 'F' || sl === 'D' || sl === 'G'; };
    FX.roster(t).forEach(function (p) { var cur = FX.slot(p), nx = b[p.id] || cur; if (st(nx) && !st(cur)) ins.push(p); if (st(cur) && !st(nx)) outs.push(p); });
    var gain = ins.reduce(function (a, p) { return a + E.weeklyValue(p, wi); }, 0) - outs.reduce(function (a, p) { return a + E.weeklyValue(p, wi); }, 0);
    return { ins: ins, outs: outs, gain: gain };
  };
  // minors players who would make this week's best lineup, each with the starter he beats (Optimize keeps to the
  // active roster: calling a prospect up is the manager's call, since one who reaches the MNR games line on the active
  // roster can't be sent back down). Only gains worth noting (0.05 of a category win or more, HQ model).
  FX.minorsBetter = function (t, wi) {
    var E = DP.E, all = FX.roster(t), L = FX.st().set.lineup, val = function (q) { return E.weeklyValue(q, wi); };
    var act = all.filter(function (p) { var sl = FX.slot(p); return sl !== 'MIN' && sl !== 'IR'; }), mn = all.filter(function (p) { return FX.slot(p) === 'MIN'; });
    if (!mn.length) return [];
    var lu = E.lineup(act.concat(mn), wi, { injuries: true }), pick = {}, used = {}, out = [];
    ['F', 'D', 'G'].forEach(function (k) { lu[k].forEach(function (x) { pick[x.p.id] = k; }); });
    mn.filter(function (p) { return pick[p.id]; }).sort(function (a, b) { return val(b) - val(a); }).forEach(function (p) {
      var k = pick[p.id], here = act.filter(function (x) { return FX.slot(x) === k; });
      var q = here.filter(function (x) { return !pick[x.id] && !used[x.id]; }).sort(function (a, b) { return val(a) - val(b); })[0];
      if (!q && here.length >= L[k]) return;
      var gain = val(p) - (q ? val(q) : 0); if (gain < 0.05) return;
      if (q) used[q.id] = 1;
      var left = p.ct === 'MNR' && !FX.overLine(p) ? (p.G ? E.RULES.gradGoalie : E.RULES.gradSkater) - (p.cgp || 0) : null;
      out.push({ p: p, over: q || null, slot: k, gain: gain, left: left });
    });
    return out;
  };
  // a matchup longer than a week, in words: Fantrax joins weeks around an NHL break (from the NHL schedule: the days in
  // it with no games). '' for an ordinary week.
  FX.weekNote = function (wi) {
    var E = DP.E, w = E.weeks[wi]; if (!w || w.days <= 7) return '';
    var on = {}; Object.keys((DP.nhl && DP.nhl.sched) || {}).forEach(function (t) { DP.nhl.sched[t].forEach(function (r) { if (r[0] >= w.d0 && r[0] < w.d0 + w.days) on[r[0]] = 1; }); });
    var runs = [], a = null;
    for (var d = w.d0; d <= w.d0 + w.days; d++) { if (d < w.d0 + w.days && !on[d]) { if (a === null) a = d; } else if (a !== null) { if (d - a >= 2) runs.push([a, d - 1]); a = null; } }
    var day = function (k) { var x = new Date(Date.parse(w.start + 'T12:00:00Z') + (k - w.d0) * 864e5); return x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var span = function (r) { var a0 = day(r[0]), b0 = day(r[1]); return a0.split(' ')[0] === b0.split(' ')[0] ? a0 + '–' + b0.split(' ')[1] : a0 + '–' + b0; };
    return Math.round(w.days / 7) + ' weeks long' + (runs.length ? ': it takes in an NHL break (no games ' + runs.map(span).join(', ') + ')' : '');
  };
  FX.optimize = function (t, wi) { return optimize(t, wi, false); };
  function optimize(t, wi, dry) {
    var E = DP.E, ros = FX.roster(t).filter(function (p) { var sl = FX.slot(p); return sl !== 'MIN' && sl !== 'IR'; });
    var lu = E.lineup(ros, wi, { injuries: true }), s = FX.st(), set = {};
    lu.F.forEach(function (x) { set[x.p.id] = 'F'; }); lu.D.forEach(function (x) { set[x.p.id] = 'D'; }); lu.G.forEach(function (x) { set[x.p.id] = 'G'; });
    // a position left short (its healthy players are all starting): fill the empty slots with whoever can play there,
    // injured included (each game is the chance he is back), before anyone goes to the bench; the bench holds its slots
    var L = s.set.lineup, rest = ros.filter(function (p) { return !set[p.id]; }).sort(function (a, b) { return E.weeklyValue(b, wi) - E.weeklyValue(a, wi); });
    ['G', 'D', 'F'].forEach(function (sl) {
      var n = ros.filter(function (p) { return set[p.id] === sl; }).length;
      rest.forEach(function (p) { if (!set[p.id] && n < L[sl] && !FX.canSlot(p, sl)) { set[p.id] = sl; n++; } });
    });
    var nb = 0;
    rest.forEach(function (p) { if (!set[p.id] && nb < L.BN) { set[p.id] = 'BN'; nb++; } });
    var changed = 0, plan = {};
    // anyone still without a slot (more players than starting and bench slots) keeps his slot, and the roster check says so
    ros.forEach(function (p) { var sl = set[p.id] || s.slot[p.id] || 'BN'; plan[p.id] = sl; if (!dry && s.slot[p.id] !== sl) { s.slot[p.id] = sl; changed++; } });
    if (dry) return plan;
    FX.save();
    return changed;
  }

  // ------------------------------------------------------------------ transactions
  FX.log = function (kind, team, text, extra) {
    var s = FX.st(), e = Object.assign({ d: now(), kind: kind, team: team, t: text }, extra || {});
    s.log.unshift(e); if (s.log.length > 400) s.log.length = 400;
    return e;
  };
  // the public log, once per move: a drop made to add someone is part of that add ("… added X and dropped Y"), so its
  // own line is left out (it was listed twice)
  FX.logPublic = function () {
    var L = FX.st().log.filter(function (e) { return !e.priv; }), ms = function (d) { return Date.parse(d) || 0; };
    return L.filter(function (e) {
      if (e.kind !== 'drop') return true;
      return !L.some(function (x) { return (x.kind === 'add' || x.kind === 'claim') && x.team === e.team && Math.abs(ms(x.d) - ms(e.d)) < 5000 && / and dropped /.test(x.t); });
    });
  };
  // NHL clubs by their code: the add window spelled "MIN" (Minnesota), which read like the minors slot (eighth
  // usability test). Here (not fx-pages.js) so the league server's copy has them: the bell's NHL roster moves
  var NHLN = { ANA: 'Anaheim Ducks', BOS: 'Boston Bruins', BUF: 'Buffalo Sabres', CAR: 'Carolina Hurricanes', CBJ: 'Columbus Blue Jackets', CGY: 'Calgary Flames', CHI: 'Chicago Blackhawks', COL: 'Colorado Avalanche', DAL: 'Dallas Stars', DET: 'Detroit Red Wings', EDM: 'Edmonton Oilers', FLA: 'Florida Panthers', LAK: 'Los Angeles Kings', MIN: 'Minnesota Wild', MTL: 'Montréal Canadiens', NJD: 'New Jersey Devils', NSH: 'Nashville Predators', NYI: 'New York Islanders', NYR: 'New York Rangers', OTT: 'Ottawa Senators', PHI: 'Philadelphia Flyers', PIT: 'Pittsburgh Penguins', SEA: 'Seattle Kraken', SJS: 'San Jose Sharks', STL: 'St. Louis Blues', TBL: 'Tampa Bay Lightning', TOR: 'Toronto Maple Leafs', UTA: 'Utah Mammoth', VAN: 'Vancouver Canucks', VGK: 'Vegas Golden Knights', WPG: 'Winnipeg Jets', WSH: 'Washington Capitals' };
  FX.nhlName = function (c) { return NHLN[c] || c || ''; };
  FX.nhlClub = function (p) { return FX.nhlName(p.nt || p.t || ''); };
  FX.post = function (who, text, sys) { var s = FX.st(); s.board.push({ id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d: now(), who: who || '', t: text, sys: sys ? 1 : 0 }); if (s.board.length > 300) s.board.splice(0, s.board.length - 300); };
  FX.deadOf = function (p) { return DP.E.deadCapCounts({ ct: FX.k(p).ct }) ? FX.k(p).cy.map(function (v) { return typeof v === 'number' && v > 0 ? v * DP.E.RULES.deadCapPct : 0; }) : []; };
  // ------------------------------------------------------------------ one player's sandbox state (undefined = as in the
  // real league), for undo and for the commissioner's "reverse this move"
  var clone = function (o) { return o === undefined || o === null ? o : JSON.parse(JSON.stringify(o)); };
  var same = function (a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); };
  FX.pState = function (id) {
    var s = FX.st();
    return { own: Object.prototype.hasOwnProperty.call(s.own, id) ? s.own[id] : undefined, slot: s.slot[id], k: clone(s.k[id]), blk: s.block[id] ? clone(s.block[id]) : 0, wv: clone((s.wv || {})[id]) || null };
  };
  FX.pRestore = function (id, st) {
    var s = FX.st();
    if (st.own === undefined) delete s.own[id]; else s.own[id] = st.own;
    if (st.slot === undefined) delete s.slot[id]; else s.slot[id] = st.slot;
    if (st.k === undefined || st.k === null) delete s.k[id]; else s.k[id] = clone(st.k);
    // the trading block and waivers (older log entries have neither: leave those as they are)
    if (st.blk !== undefined) { if (st.blk) s.block[id] = clone(st.blk); else delete s.block[id]; }
    if ('wv' in st) { s.wv = s.wv || {}; if (st.wv) s.wv[id] = clone(st.wv); else delete s.wv[id]; }
  };
  FX.sameState = same;
  var rid = function () { return 'R' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); };
  // o (optional): a drop that is part of another move (a trade that makes room): no log line or save of its own; o gets
  // the undo record (o.ps, o.dead) and the words (o.txt) for that move's line
  FX.drop = function (p, why, o) {
    var s = FX.st(), t = FX.owner(p); if (!t) return 'Not on a roster';
    var pr = !o && FX.promised ? FX.promised(p.id) : '';   // (o: a trade carrying out its own drops)
    if (pr) return p.n + ' is ' + pr + ': he can\'t be dropped until that deal is settled';
    var dead = FX.deadOf(p), before = FX.pState(p.id), did = null;
    if (dead.some(function (v) { return v > 0; })) { did = rid(); (s.dead[t] = s.dead[t] || []).push({ n: p.n, amt: dead, d: now(), rv: did }); }
    s.own[p.id] = null; delete s.slot[p.id]; delete s.block[p.id];
    if (s.k[p.id]) delete s.k[p.id];
    // waivers: nobody can sign him outright until the waiver period passes or the next waiver run; teams claim him
    // (the team that dropped him can't), so dropping a long contract and re-adding him at the FA minimum is closed
    if (s.set.waiverHours > 0) (s.wv = s.wv || {})[p.id] = { until: new Date(Date.now() + s.set.waiverHours * 3600e3).toISOString(), from: t };
    FX._idx = null;
    if (s.wv && s.wv[p.id]) FX.aiClaims(p);   // the AI teams look at him now (one action: undoing the drop takes their claims back)
    var txt = U.teamName(t) + ' dropped ' + p.n + (dead[0] ? ' (dead cap ' + U.m(dead[0], 2) + ' this season)' : '');
    if (o) { o.ps = [{ id: p.id, b: before }]; o.dead = did ? [{ t: t, id: did }] : []; o.txt = txt; return ''; }
    FX.log('drop', t, txt, { id: p.id, why: why || '', rev: { ps: [{ id: p.id, b: before, a: FX.pState(p.id) }], dead: did ? [{ t: t, id: did }] : [] } });
    FX.save();
    return '';
  };
  // the commissioner's reverse of a manager's move or trade made in this sandbox: every player, dead-cap entry and pick
  // it touched goes back to how it was, as long as nothing has touched them since (else undo the later move first)
  var deadIdx = function (t, id) { var L = FX.st().dead[t] || []; for (var i = 0; i < L.length; i++) if (L[i].rv === id) return i; return -1; };
  FX.revOk = function (e) {
    var r = e && e.rev, s = FX.st();
    if (!r || r.done) return false;
    var core = function (st) { return st ? [st.own === undefined ? null : st.own, st.k || null, st.wv || null] : null; };
    return (r.ps || []).every(function (x) { return same(core(FX.pState(x.id)), core(x.a)); }) &&
      (r.dead || []).every(function (x) { return deadIdx(x.t, x.id) >= 0; }) &&
      (r.pk || []).every(function (x) { return same((s.pk || {})[x.key], x.a) && !(x.pk && FX.pickUsed(x.pk)); }) &&
      // traded cap goes back only while the season it counts for is still on
      (!r.cap || DP.E.lockWeek() !== null);
  };
  FX.reverse = function (e, why) {
    var r = e && e.rev, s = FX.st();
    if (!r) return 'This move can\'t be reversed (made before reverses were recorded)';
    if (r.done) return 'Already reversed';
    if (!FX.revOk(e)) return 'Something in it changed since: reverse the later moves first';
    (r.ps || []).forEach(function (x) { FX.pRestore(x.id, x.b); });
    (r.dead || []).forEach(function (x) { var i = deadIdx(x.t, x.id); if (i >= 0) s.dead[x.t].splice(i, 1); });
    if (r.cap) FX.addCap(s, r.cap, -1);
    (r.pk || []).forEach(function (x) { s.pk = s.pk || {}; if (x.pk) FX.setPickOwner(x.pk, x.b === undefined ? undefined : x.b); else if (x.b === undefined) delete s.pk[x.key]; else s.pk[x.key] = x.b; });
    if (r.tr) { var tr = s.trades.filter(function (x) { return x.id === r.tr; })[0]; if (tr) { tr.status = 'reversed'; tr.reply = 'Reversed by the commissioner' + (why ? ': ' + why : ''); } }
    r.done = now(); FX._idx = null;
    var teams = Array.isArray(e.team) ? e.team : [e.team];
    FX.log('commish', teams.length > 1 ? teams : teams[0] || '', 'Commissioner reversed: ' + e.t + (why ? '. Reason: ' + why : ''), e.id ? { id: e.id } : {});
    FX.post('', '🛠️ Commissioner reversed: ' + e.t + (why ? '. Reason: ' + why : ''), true);
    FX.save();
    return '';
  };
  // a short message at the top of the screen (above the app's bottom bar and the auction's buttons), with an optional
  // action ("Undo", "View")
  FX.toast = function (msg, act, fn, ms) {
    var N = FX.net;
    if (N && N.on && N.due && N.release) {   // a shared league's move: its message waits for the server (fx-net.js)
      N.held = [msg, act, fn, ms]; clearTimeout(N.heldT);
      N.heldT = setTimeout(function () { if (N.held) N.release(true); }, 4000);
      return;
    }
    var t = U.qs('#fxtoast');
    if (!t) { t = document.createElement('div'); t.id = 'fxtoast'; t.className = 'fxtoast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    var undo = act && /^undo$/i.test(act);
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (act ? '<button type="button" class="btn sm"' + (undo ? ' aria-keyshortcuts="Control+Z Meta+Z" title="Undo (Ctrl+Z)"' : ' aria-keyshortcuts="Alt+O" title="' + esc(act) + ' (Alt+O)"') + '>' + esc(act) + (undo ? '<span class="faint fx-wide small"> Ctrl+Z</span>' : '<span class="faint fx-wide small"> Alt+O</span>') + '</button>' : '');
    t.style.display = 'flex';
    FX._toastAct = null;
    if (act) {
      var run = function () { FX._toastAct = null; t.style.display = 'none'; fn(); };
      U.qs('button', t).addEventListener('click', run);
      if (undo) FX._toastAct = run;
    }
    // a message with a button stays 10 s, and while the pointer or keyboard focus is on it (Tab can take a while to get
    // there); Ctrl+Z (Cmd+Z) works its Undo from anywhere outside a text box
    var hide = function () { t.style.display = 'none'; FX._toastAct = null; };
    clearTimeout(FX._tt); FX._tt = setTimeout(hide, ms || (act ? 10000 : 3200));
    if (act && !t._hold) {
      t._hold = 1;
      var hold = function () { clearTimeout(FX._tt); }, go = function () { if (t.style.display !== 'none' && !t.matches(':hover') && !t.contains(document.activeElement)) { clearTimeout(FX._tt); FX._tt = setTimeout(hide, 4000); } };
      t.addEventListener('mouseenter', hold); t.addEventListener('focusin', hold);
      t.addEventListener('mouseleave', go); t.addEventListener('focusout', function () { setTimeout(go, 0); });
    }
  };
  // the message sits last on the page, so Tab took the whole page to reach its button: Alt+O (Option+O) jumps to it
  // (tenth usability test); it then stays while focused, and Enter works it
  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyO') return;
    var t = U.qs('#fxtoast'), b = t && t.style.display !== 'none' && U.qs('button', t); if (!b) return;
    var a = document.activeElement; if (a && (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit)$/i.test(a.type) || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;   // Option+O types ø on a Mac
    var mb = U.qs('#modal-bg'); if (mb && mb.classList.contains('open')) return;
    e.preventDefault(); b.focus();
  });
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.key !== 'z' && e.key !== 'Z')) return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit)$/i.test(a.type) || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
    var mb = U.qs('#modal-bg'); if (mb && mb.classList.contains('open')) return;
    // nothing to undo: say so, and where Undo lives (it did nothing at all: tenth usability test)
    if (!FX._toastAct) { if (document.body.classList.contains('fxapp')) FX.toast('Nothing to undo right now: Ctrl+Z (⌘Z on a Mac) works while a move\'s message with an Undo button is on screen'); return; }
    e.preventDefault(); FX._toastAct();
  });
  // inside the app one message box: the site-wide toast hands its messages to the app's (two boxes showed the same news)
  var siteToast = U.toast;
  U.toast = function (msg, ms) { if (document.body && document.body.classList.contains('fxapp')) return FX.toast(msg, null, null, ms); return siteToast(msg, ms); };
  // re-render the page in place: tables keep their sort, filters, search and rows shown (as on Back)
  FX.rerender = function () { ui.restore = true; try { DP.render(); } finally { ui.restore = false; } };
  // when a player dropped in this sandbox clears waivers ('' for Fantrax's list, which has no end time in its feed)
  FX.waiverText = function (p) {
    var w = (FX.st().wv || {})[p.id], t = w ? Date.parse(w.until) : NaN;
    return t > Date.now() ? 'clears in ' + FX.until(new Date(t)) + (FX.st().set.autoRun === false ? ' or at the next waiver run' : ' (claims settle then, by waiver order)') + '; dropped by ' + U.teamName(w.from) : '';
  };
  // on waivers: Fantrax's list (p.wv), or dropped in this sandbox and still inside the waiver period
  FX.onWaivers = function (p) {
    if (FX.owner(p)) return false;
    var w = (FX.st().wv || {})[p.id];
    return !!p.wv || !!(w && Date.parse(w.until) > Date.now());
  };
  // where an added player goes: the minors (an MNR prospect); the dropped starter's spot when he can play it; the bench
  // (when the dropped starter's spot goes to a bench player who can play it, the bench keeps its count); else the bench
  // when it has room; else an open lineup spot he can play. '' = nowhere: the bench is full and no open spot fits him
  // (the league server refuses a fourth bench player, so the app doesn't make one: the soak test of December 2026)
  FX.addLanding = function (t, p, drop) {
    if (FX.mnrAdd(p)) return 'MIN';
    var L = FX.st().set.lineup || {}, ds = drop ? FX.slot(drop) : null, st = function (sl) { return sl === 'F' || sl === 'D' || sl === 'G'; };
    var n = function (sl) { return FX.inSlot(t, sl).filter(function (q) { return q !== drop && q !== p; }).length; };
    if (st(ds) && !FX.canSlot(p, ds)) return ds;
    if (st(ds) && FX.inSlot(t, 'BN').some(function (q) { return q !== p && !FX.canSlot(q, ds); })) return 'BN';
    if (L.BN === undefined || n('BN') < L.BN) return 'BN';
    var open = (p.G ? ['G'] : p.D ? ['D', 'F'] : ['F', 'D']).filter(function (sl) { return !FX.canSlot(p, sl) && L[sl] !== undefined && n(sl) < L[sl]; });
    return open[0] || '';
  };
  // sign a free agent: an FA contract at the minimum salary for the rest of the season (the league's in-season rule)
  FX.canAdd = function (t, p, drop, viaClaim) {
    if (FX.owner(p)) return esc(p.n) + ' is on ' + esc(U.teamName(FX.owner(p)));
    if (!viaClaim && FX.onWaivers(p)) return esc(p.n) + ' is on waivers: put in a claim (claims are awarded ' + FX.wvWhen() + ', ' + FX.wvOrder() + ')';
    var pr = drop && FX.promised ? FX.promised(drop.id) : '';
    if (pr) return esc(drop.n) + ' is ' + esc(pr) + ': he can\'t be dropped until that deal is settled';
    // an MNR prospect (not yet past the games line) goes to the minors at $0 and needs no room or cap; a graduate signs
    // a normal FA contract like anyone else
    var set = FX.st().set, mnr = FX.mnrAdd(p);
    var room = FX.nonMinors(t) - (drop && FX.slot(drop) !== 'MIN' && FX.slot(drop) !== 'IR' ? 1 : 0) + 1 <= set.rosterMax;
    if (!room && !mnr) return 'No room: the active roster and bench are full (' + set.rosterMax + '). Pick someone to drop.';
    if (!FX.addLanding(t, p, drop)) return 'Your bench is full (' + (set.lineup || {}).BN + ') and ' + esc(p.n) + ' has no open spot in your lineup: move a bench player into the lineup first, or pick someone to drop.';
    // the dropped player's salary comes off (if it counts this season) but his dead cap goes on
    var c = FX.cap(t), dsal = drop ? (FX.countsToCap(FX.slot(drop)) ? FX.sal(drop) : 0) - (FX.deadOf(drop)[0] || 0) : 0;
    if (!mnr && c.space + dsal - set.faSalary < 0) return 'Not enough cap space: ' + U.m(c.space + dsal, 2) + ' left' + (drop ? ' after dropping ' + esc(drop.n) + (FX.deadOf(drop)[0] ? ' (his dead cap stays on)' : '') : '') + ', an FA contract costs ' + U.m(set.faSalary, 1);
    return '';
  };
  FX.add = function (t, p, drop, viaClaim) {
    var why = FX.canAdd(t, p, drop, viaClaim); if (why) return why;
    var dslot = drop ? FX.slot(drop) : null, before = FX.pState(p.id), dRev = null, landing = FX.addLanding(t, p, drop);
    if (drop) {
      FX.drop(drop, 'to add ' + p.n);
      // one move: the add's reverse also brings back the player dropped for it (and takes his dead cap off)
      var de = FX.st().log[0]; if (de && de.kind === 'drop' && de.rev) { dRev = de.rev; delete de.rev; }
    }
    var s = FX.st(), set = s.set, mnr = FX.mnrAdd(p);
    s.own[p.id] = t;
    s.k[p.id] = mnr ? { ct: 'MNR', cy: [0] } : { ct: 'FA', cy: [set.faSalary] };
    // he takes the dropped player's lineup spot when he can play it (a forward for a forward); else the bench
    var starter = dslot === 'F' || dslot === 'D' || dslot === 'G';
    // an MNR signing goes to the minors (no roster spot or cap), as the add dialog says
    s.slot[p.id] = mnr ? 'MIN' : starter && !FX.canSlot(p, dslot) ? dslot : landing === 'F' || landing === 'D' || landing === 'G' ? landing : 'BN';
    if (s.wv) delete s.wv[p.id];   // off waivers once he's on a team (a claim)
    FX._idx = null;
    // the dropped starter's spot, when the new man can't play it: the best bench player who can moves up (else the
    // lineup would be a starter short and the bench one over)
    var up = null, upB = null;
    if (starter && s.slot[p.id] !== dslot) {
      var E = DP.E, wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur;
      up = FX.inSlot(t, 'BN').filter(function (q) { return q !== p && !FX.canSlot(q, dslot); }).sort(function (a, b) { return (E.weeklyValue(b, wi) || 0) - (E.weeklyValue(a, wi) || 0); })[0] || null;
      if (up) { upB = FX.pState(up.id); s.slot[up.id] = dslot; FX._idx = null; }
    }
    FX.lastAddUp = up;
    FX.log(viaClaim ? 'claim' : 'add', t, U.teamName(t) + (viaClaim ? ' won the waiver claim on ' : ' added ') + p.n + ' (' + (mnr ? 'MNR, $0' : 'FA, ' + U.m(set.faSalary, 1)) + ')' + (drop ? ' and dropped ' + drop.n : ''), { id: p.id, rev: { ps: [{ id: p.id, b: before, a: FX.pState(p.id) }].concat(up ? [{ id: up.id, b: upB, a: FX.pState(up.id) }] : []).concat(dRev ? dRev.ps : []), dead: dRev ? dRev.dead : [] } });
    FX.save();
    return '';
  };
  // the AI teams (in the sandbox, every team but yours) put in a waiver claim on a player who goes on waivers when he
  // is clearly worth more to them than what they could get without one. A claimed player signs an FA contract for the
  // rest of the season (prospects stay on MNR at $0), so the yardstick is this season's projected WAR for a signed
  // player and dynasty value (DV) for a prospect: at least FX.AI_CLAIM_MARGIN more than the best free agent of his kind
  // (who needs no claim) and than the player they would drop for him. They drop only players on FA contracts (no dead
  // cap), a goalie only for a goalie, and never claim a player they dropped. The waiver order decides between them, and you, when his period ends.
  FX.AI_CLAIM_MARGIN = { war: 1, dv: 0.5 };
  FX.aiClaims = function (p) {
    var s = FX.st(), w = (s.wv || {})[p.id]; if (!FX.onWaivers(p) || FX.owner(p) || FX.shared()) return [];
    // on Fantrax's waiver list: the team that dropped him is the last real drop of him in the move log
    if (!w) { var md = (DP.league.moves || []).filter(function (m) { return m.id === p.id && m.type === 'drop'; }).pop(); w = { from: md ? md.from : null }; }
    var E = DP.E, mnr = FX.mnrAdd(p), M = mnr ? FX.AI_CLAIM_MARGIN.dv : FX.AI_CLAIM_MARGIN.war, out = [];
    var val = function (q) { return (mnr ? q.DV : q.WAR) || 0; }, v = val(p), alt = 0;
    E.P.forEach(function (q) { if (q !== p && q.r && !FX.owner(q) && !FX.onWaivers(q) && (q.ct === 'MNR' && !FX.graduated(q)) === mnr && val(q) > alt) alt = val(q); });
    if (v < alt + M) return [];
    E.teams.forEach(function (t) {
      if (!FX.ai(t) || t === w.from || FX.claimWhy(t, p)) return;
      var drop = null;
      if (!mnr && FX.nonMinors(t) >= s.set.rosterMax) {
        drop = FX.roster(t).filter(function (q) { var sl = FX.slot(q); return sl !== 'IR' && sl !== 'MIN' && FX.k(q).ct === 'FA' && !q.G === !p.G && !s.claims.some(function (c) { return c.team === t && c.drop === q.id; }); }).sort(function (a, b) { return (a.WAR || 0) - (b.WAR || 0); })[0] || null;
        if (!drop || v < (drop.WAR || 0) + M) return;
      }
      if (FX.canAdd(t, p, drop, true)) return;
      if (!FX.claim(t, p, drop)) out.push(t);
    });
    return out;
  };
  // a starter's spot left empty (a plain drop): the best bench player who can play it moves up. Returns him, or null.
  FX.fillSpot = function (t, sl) {
    if (sl !== 'F' && sl !== 'D' && sl !== 'G') return null;
    var s = FX.st(), L = s.set.lineup; if (FX.inSlot(t, sl).length >= L[sl]) return null;
    var E = DP.E, wk = FX.week(), wi = wk.lock !== null ? wk.lock : Math.max(0, wk.cur);
    var up = FX.inSlot(t, 'BN').filter(function (q) { return !FX.canSlot(q, sl); }).sort(function (a, b) { return (E.weeklyValue(b, wi) || 0) - (E.weeklyValue(a, wi) || 0); })[0] || null;
    if (up) { s.slot[up.id] = sl; FX._idx = null; FX.save(); }
    return up;
  };
  // the AI managers' lineups: once per lineup week, a starter listed out (IR / O on the injury report) whose bench
  // has a healthy player projecting more this week (HQ model) goes to the bench and that player starts, as a manager
  // would before the lock. Returns the number of swaps.
  FX.aiLineups = function (wi, only) {
    var E = DP.E, s = FX.st(), n = 0, val = function (q) { return E.weeklyValue(q, wi) || 0; };
    E.teams.forEach(function (t) {
      if (!FX.ai(t) || (only && t !== only)) return;
      FX.roster(t).forEach(function (p) {
        var sl = FX.slot(p); if ((sl !== 'F' && sl !== 'D' && sl !== 'G') || !p.inj || !/IR|O/.test(p.inj[0] || '')) return;
        var up = FX.inSlot(t, 'BN').filter(function (q) { return !FX.canSlot(q, sl) && !(q.inj && /IR|O/.test(q.inj[0] || '')) && val(q) > val(p); }).sort(function (a, b) { return val(b) - val(a); })[0];
        if (!up) return;
        s.slot[up.id] = sl; s.slot[p.id] = 'BN'; FX._idx = null; n++;
      });
    });
    return n;
  };
  // why this team can't put in a claim on him ('' = it can; the roster and cap are checked when the claim is awarded)
  FX.claimWhy = function (t, p) {
    var s = FX.st(), w = (s.wv || {})[p.id];
    if (FX.owner(p)) return esc(p.n) + ' is on ' + esc(U.teamName(FX.owner(p)));
    if (!FX.onWaivers(p)) return esc(p.n) + ' is not on waivers: add him';
    if (w && w.from === t && Date.parse(w.until) > Date.now()) return 'You dropped ' + esc(p.n) + ': you can\'t claim him back while he is on waivers (he clears ' + esc(FX.until(new Date(Date.parse(w.until)))) + ' from now, or at the next waiver run)';
    if (s.claims.some(function (c) { return c.team === t && c.add === p.id; })) return 'You already have a claim in on ' + esc(p.n);
    return '';
  };
  // waiver claims (players Fantrax lists on waivers): processed in reverse order of the standings, worst team first
  FX.claim = function (t, p, drop) {
    var s = FX.st(), w = (s.wv || {})[p.id];
    if (s.claims.some(function (c) { return c.team === t && c.add === p.id; })) return 'Already claimed';
    if (w && w.from === t && Date.parse(w.until) > Date.now()) return 'You dropped ' + esc(p.n) + ': you can\'t claim him back while he is on waivers';
    s.claims.push({ team: t, add: p.id, drop: drop ? drop.id : null, d: now() });
    FX.log('claim', t, U.teamName(t) + ' put in a waiver claim', { id: p.id, priv: 1 });
    FX.save(); return '';
  };
  // a new drop on a claim already in: it keeps its place in the list
  FX.reclaim = function (t, pid, drop) {
    var s = FX.st(), c = s.claims.filter(function (x) { return x.team === t && x.add === pid; })[0];
    if (!c) return 'No claim to change';
    c.drop = drop ? drop.id : null;
    FX.log('claim', t, U.teamName(t) + ' changed the drop on a waiver claim', { id: pid, priv: 1 });
    FX.save(); return '';
  };
  // take back a claim before the waiver run
  FX.unclaim = function (t, pid) {
    var s = FX.st(), n = s.claims.length;
    s.claims = s.claims.filter(function (c) { return !(c.team === t && c.add === pid); });
    if (s.claims.length === n) return 'No claim to cancel';
    FX.log('claim', t, U.teamName(t) + ' withdrew a waiver claim', { id: pid, priv: 1 });
    FX.save(); return '';
  };
  // waiver order: reverse standings (worst team first); with rolling priority a team that wins a claim moves to the
  // back and stays there until it wins again (kept in the sandbox as s.wprio)
  FX.priority = function () {
    var st = (DP.league.standings || []).slice().sort(function (a, b) { return a.pct - b.pct || a.W - b.W; }).map(function (r) { return r.t; });
    var s = FX.st(), w = s.wprio;
    if (s.set.waivers !== 'reverse' && w && w.length === st.length && st.every(function (t) { return w.indexOf(t) >= 0; })) return w.slice();
    return st;
  };
  // onlyDue (the league clock): only players whose own waiver period has ended; the commissioner's "process now" run
  // ends every waiver period at once
  // is this player's waiver period over? Dropped in the app: his own period; on Fantrax's waiver list when the app
  // started (no period of his own): one waiver period after the first claim on him
  FX.wvDue = function (id, t0) {
    var s = FX.st(), w = (s.wv || {})[id]; t0 = t0 || Date.now();
    if (w) return Date.parse(w.until) <= t0;
    var first = Infinity; s.claims.forEach(function (c) { if (c.add === id) first = Math.min(first, Date.parse(c.d) || Infinity); });
    return first < Infinity && t0 - first >= (+s.set.waiverHours || 0) * 3600e3;
  };
  // when the claims on this player settle, in words ('' when the commissioner runs waivers by hand)
  FX.claimWhen = function (id) {
    var s = FX.st(), w = (s.wv || {})[id], t = w ? Date.parse(w.until) : NaN;
    if (s.set.autoRun === false) return 'at the next waiver run';
    if (!w) { var first = Infinity; s.claims.forEach(function (c) { if (c.add === id) first = Math.min(first, Date.parse(c.d) || Infinity); }); t = first + (+s.set.waiverHours || 0) * 3600e3; }
    return isFinite(t) ? (t > Date.now() ? 'settles in ' + FX.until(new Date(t)) : 'settles at the next look') : '';
  };
  // the commissioner's "run waivers now" / "end every waiver period now", asked first: it settles every claim at once
  FX.runWaiversAsk = function (msg) {
    var s = FX.st(), off = s.set.autoRun === false, nC = s.claims.length, nW = Object.keys(s.wv || {}).filter(function (id) { var w = s.wv[id], p = DP.E.byId[id]; return w && p && !FX.owner(p) && Date.parse(w.until) > Date.now(); }).length;
    FX.ask(off ? 'Run waivers now?' : 'End every waiver period now?', '<p>' + nC + ' claim' + (nC === 1 ? '' : 's') + ' settle' + (nC === 1 ? 's' : '') + ' now, in waiver order, and ' + (nW ? 'the ' + nW + ' other player' + (nW === 1 ? '' : 's') + ' on waivers become' + (nW === 1 ? 's' : '') + ' a free agent' + (nW === 1 ? '' : 's') : 'every other player on waivers becomes a free agent') + (off ? '.' : ', without waiting for their waiver periods to end.') + ' This can\'t be undone.</p>', off ? 'Run waivers' : 'End them now', function () {
      var r = FX.processClaims(); FX.toast(r.length ? 'Waiver run: ' + r.join('; ') : 'Waiver run: ' + (msg || 'no claim went through'), null, null, 6000); FX.rerender();
    }, { danger: 1 });
  };
  FX.processClaims = function (onlyDue) {
    var s = FX.st(), pr = FX.priority().slice(), out = [], byP = {}, t0 = Date.now(), wv0 = s.wv || {}, dd = {};
    Object.keys(wv0).concat(s.claims.map(function (c) { return c.add; })).forEach(function (id) { if (!(id in dd)) dd[id] = FX.wvDue(id, t0); });
    var due = function (id) { return !onlyDue || dd[id]; };
    // the run ends the waiver period: unclaimed players become free agents. Cleared first, so a player dropped to make
    // room for a winning claim starts his own waiver period now
    var keep = {}; if (onlyDue) Object.keys(wv0).forEach(function (id) { if (!due(id)) keep[id] = wv0[id]; });
    s.wv = keep;
    s.claims.forEach(function (c) { if (due(c.add)) (byP[c.add] = byP[c.add] || []).push(c); });
    Object.keys(byP).forEach(function (id) {
      var p = DP.E.byId[id], cl = byP[id].sort(function (a, b) { return pr.indexOf(a.team) - pr.indexOf(b.team); }), won = null;
      for (var i = 0; i < cl.length; i++) {
        var c = cl[i], drop = c.drop ? DP.E.byId[c.drop] : null;
        if (drop && FX.owner(drop) !== c.team) drop = null;
        var cw = FX.add(c.team, p, drop, true);
        if (cw) c.why = String(cw).replace(/<[^>]+>/g, '');
        if (!cw) {
          out.push(U.teamName(c.team) + ' won the claim on ' + p.n);
          won = c.team;
          if (wv0[id] && wv0[id].from && wv0[id].from !== won) FX.log('claimlost', wv0[id].from, U.teamName(won) + ' claimed ' + p.n + ' off waivers (you dropped him)', { priv: 1 });
          pr.splice(pr.indexOf(c.team), 1); pr.push(c.team); // rolling priority: the winner goes to the back
          break;
        }
      }
      // the teams whose claims didn't win hear about it (their notifications only)
      cl.forEach(function (c) { if (c.team !== won) FX.log('claimlost', c.team, 'Your waiver claim on ' + p.n + (won ? ' lost: ' + U.teamName(won) + ' was ahead in the waiver order' : ' failed: ' + (c.why ? c.why.charAt(0).toLowerCase() + c.why.slice(1) : 'it no longer fit your roster or cap')), { priv: 1 }); });
    });
    s.claims = s.claims.filter(function (c) { return !byP[c.add]; });
    if (s.set.waivers !== 'reverse') s.wprio = pr;
    if (out.length) FX.post('', 'Waivers processed: ' + out.join('; ') + '.', 1);
    FX.save();
    return out;
  };

  // ------------------------------------------------------------------ the league clock
  // what happens on its own when its time comes: a waiver period that ended settles that player's claims by waiver
  // order, a review window that ended lets the trade through (no veto from the commissioner) or applies the league
  // vote, and an offer nobody answered expires. In a real version the league server would run this; here whichever
  // app is open runs it (on every app page and once a minute), and in a shared league a second app trying the same
  // thing finds it done. Returns what it did.
  // when waiver claims settle, in words (the league clock settles them at the end of each player's waiver period)
  // the live feed (score.json) is fresh while its last reading is under 30 minutes old: an older "in progress" is history
  FX.liveStale = function () { var sc = DP.league.score, t = sc && sc.asOf ? Date.parse(sc.asOf) : NaN; return !(t > Date.now() - 30 * 60e3); };
  FX.asOfTime = function () { var sc = DP.league.score, t = sc && sc.asOf ? new Date(sc.asOf) : null; return t && !isNaN(t) ? t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET' : 'the last update'; };
  FX.wvWhen = function () { return FX.st().set.autoRun === false ? 'at the next waiver run' : 'when his waiver period ends'; };
  // the waiver order in words, the same on every page (the claim dialog, Players, the Rulebook, Commissioner)
  FX.wvOrder = function () {
    return FX.st().set.waivers === 'reverse' ? 'worst team in the standings first' : 'by rolling waiver priority (it starts worst team in the standings first, and a team that wins a claim goes to the back)';
  };
  FX.runDue = function (fromTimer) {
    var s = FX.st(), set = s.set, out = [];
    // players on Fantrax's own waiver list: the AI teams look at each once per sandbox (even with the clock off)
    if (!FX._aiWv && FX.execTrade && !FX.shared()) {
      FX._aiWv = 1; var seen = s.aiSeen = s.aiSeen || {}, nC0 = s.claims.length, looked = 0;
      DP.E.P.forEach(function (q) { if (q.wv && !seen[q.id] && !FX.owner(q)) { seen[q.id] = 1; looked++; FX.aiClaims(q); } });
      if (looked && s.claims.length === nC0) FX.saveQuiet();
    }
    // the AI managers set their lineups for the week being set, once per week (not the week already locked)
    var wkA = FX.week();
    if (!FX.shared() && wkA.lock !== null && s.aiLu !== wkA.lock) { s.aiLu = wkA.lock; FX.aiLineups(wkA.lock); FX.saveQuiet(); }
    if (FX._dueBusy || !FX.execTrade) return out;
    if (FX.shared() && !(FX.net && FX.net.team)) return out;
    if (!FX.clockHere()) return out;   // the league server runs the clock
    // the week that just locked: every team's starters are kept as they are, and the week is scored from them (fx-score.js)
    var lk = FX.lockLineups ? FX.lockLineups() : [];
    if (lk.length) { out.push('lineups locked for week ' + lk.map(function (w) { return w + 1; }).join(', ')); FX.saveQuiet(); }
    if (set.autoRun === false) return out;
    FX._dueBusy = true; var q0 = FX._quiet; FX._quiet = true;
    try {
      var t0 = Date.now(), wv = s.wv || {};
      if (Object.keys(wv).concat(s.claims.map(function (c) { return c.add; })).some(function (id) { return FX.wvDue(id, t0); })) {
        var nC = s.claims.length, r = FX.processClaims(true);
        if (r.length || s.claims.length !== nC) out.push('waivers: ' + (r.join('; ') || 'no claim went through'));
        else out.push('waivers cleared');
      }
      s.trades.filter(function (tr) { return tr.status === 'review' && tr.reviewUntil && Date.parse(tr.reviewUntil) <= t0; }).forEach(function (tr) {
        var nm = FX.parties(tr).map(U.teamAbbr).join('–');
        if (set.tradeReview === 'vote') {
          var v = FX.tradeVotes(tr);
          if (!v.pass) {
            tr.status = 'vetoed'; tr.vetoWhy = 'league vote, ' + v.veto.length + ' of ' + v.voters.length + ' to veto';
            FX.log('trade', FX.parties(tr).slice(), 'The league vetoed the ' + nm + ' trade (' + FX.tradeSummary(tr) + '). Reason: ' + tr.vetoWhy, {});
            FX.post('', '🗳️ The league vetoed a trade between ' + FX.partyNames(tr) + ' (' + tr.vetoWhy + ').', 1);
            out.push('the ' + nm + ' trade was vetoed by the league vote'); return;
          }
        }
        tr.auto = 1;   // went through when its review window ended
        var er = FX.execTrade(tr);
        out.push(er ? 'the ' + nm + ' trade could not go through: ' + er : 'the ' + nm + ' trade went through at the end of its review');
      });
      var oh = +set.offerHours || 0;
      if (oh > 0) s.trades.filter(function (tr) { return tr.status === 'pending' && t0 - Date.parse(tr.d) > oh * 3600e3; }).forEach(function (tr) {
        tr.status = 'expired'; tr.reply = 'No answer within ' + oh + ' h'; out.push('an offer from ' + U.teamAbbr(tr.from) + ' to ' + U.teamAbbr(tr.to) + ' expired (no answer in ' + oh + ' h)');
      });
      if (out.length) FX.save();
      // now and then an AI team makes you an offer (sandbox): told with its own toast, a moment after the page draws
      var kn = FX.aiKnock ? FX.aiKnock() : null;
      if (kn) {
        out.knock = kn;
        var kp = DP.E.byId[kn.get[0].slice(2)];
        setTimeout(function () { FX.toast('📬 ' + U.teamName(kn.from) + ' sent you an offer for ' + (kp ? kp.n : 'one of your players'), 'View', function () { DP.go('app-trades', null, { tab: 'inbox' }); }); }, 500);
      }
    } finally { FX._dueBusy = false; FX._quiet = q0; }
    // opening a page ran the clock: say what happened (the once-a-minute timer says it itself)
    if (!fromTimer && out.length) setTimeout(function () { FX.toast('🕐 ' + out[0].charAt(0).toUpperCase() + out[0].slice(1) + (out.length > 1 ? ' (+' + (out.length - 1) + ' more)' : '')); }, 400);
    return out;
  };
  // once a minute while an app page is open (a review window or waiver period can end while someone is looking)
  setInterval(function () {
    if (!/^#\/app/.test(location.hash) || !DP.E || document.hidden) return;
    var did = []; try { did = FX.runDue(true); } catch (e) { console.error(e); }
    if (did.length) { FX.toast('🕐 ' + did[0].charAt(0).toUpperCase() + did[0].slice(1) + (did.length > 1 ? ' (+' + (did.length - 1) + ' more)' : '')); FX.rerender(); }
    else if (did.knock) FX.rerender();
  }, 60000);

  // the trade deadline (league settings), unless the commissioner switched it off in the sandbox
  // the deadline in force: the commissioner's sandbox date (set.deadlineAt) or the league's
  FX.deadlineDate = function () { var v = FX.st().set.deadlineAt || DP.E.RULES.tradeDeadline, d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
  FX.deadlineText = function () { var d = FX.deadlineDate(); return d ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET' + (FX.st().set.deadlineAt ? ' (sandbox date)' : '') : null; };
  FX.tradesClosed = function () {
    var E = DP.E, s = FX.st(); if (s.set.deadline === false) return false;
    if (!s.set.deadlineAt) return E.tradesClosed();   // the league's own deadline
    var d = FX.deadlineDate(); return !!(d && E.now() > d && E.lockWeek() !== null);
  };

  // ------------------------------------------------------------------ pick ownership in the sandbox
  FX.pickOwner = function (pk) { var o = (FX.st().pk || {})[DP.E.pickKey(pk)]; return o || pk.owner; };
  // a 2027 pick already made in the sandbox draft room (s.dr): it's spent, so it can't be traded or moved
  FX.pickUsed = function (pk) {
    var d = FX.st().dr; if (!d || !pk || pk.year !== 2027) return false;
    var o = d.order.filter(function (x) { return x.r === pk.round && x.orig === pk.orig; })[0];
    return !!o && o.i < d.i;
  };
  // move a pick (to = undefined: back to its real owner), keeping an open draft room's order in step
  FX.setPickOwner = function (pk, to) {
    var s = FX.st(), key = DP.E.pickKey(pk); s.pk = s.pk || {};
    pk = DP.E.pickByKey(key) || pk;   // the league's own pick (it carries the real owner)
    if (to === undefined) delete s.pk[key]; else s.pk[key] = to;
    var d = s.dr;
    if (d && pk.year === 2027) d.order.forEach(function (o) { if (o.r === pk.round && o.orig === pk.orig && o.i >= d.i) o.owner = FX.pickOwner(pk); });
  };
  FX.picksOf = function (t) { return (DP.league.picks || []).filter(function (pk) { return pk.year >= 2027 && FX.pickOwner(pk) === t && !FX.pickUsed(pk); }); };

  // ------------------------------------------------------------------ the week
  FX.week = function () {
    var E = DP.E, cur = E.nowWeek(), lw = E.lockWeek();
    return { cur: Math.max(0, cur), lock: lw, lockAt: lw !== null ? E.lockTime(lw) : null, started: cur >= 0 };
  };
  FX.until = function (d) {   // d: a Date, a time in ms or an ISO string
    var ms = (typeof d === 'string' ? Date.parse(d) : +d) - Date.now(); if (!(ms > 0)) return 'now';
    var m = Math.round(ms / 60000), h = Math.floor(m / 60), dd = Math.floor(h / 24);
    return dd >= 2 ? dd + ' days' : h >= 1 ? h + ' h ' + (m % 60) + ' min' : m + ' min';
  };
  // a time in the league's clock (Eastern): "Mon, Dec 14, 7:00 PM ET"
  FX.etTime = function (d) { return d && !isNaN(d) ? new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET' : ''; };
  // what dropping a player costs his team (HQ model): this season's value (WAR), the value in the years ahead (dynasty
  // value, when above 0) and any dead cap, turned into wins at the auction's price per win (E.auction.k, $M per win
  // over three seasons). Ranking on dynasty value alone (net of salary) put a starting goalie on a long deal, or a
  // young star on a big contract, at the top of a "cheapest to lose" list
  FX.dropCost = function (q) {
    var E = DP.E, perWin = Math.max(0.25, (E.auction && E.auction.k) || 1);
    return Math.max(0, q.WAR || 0) + Math.max(0, q.DV || 0) + FX.deadOf(q).reduce(function (a, v) { return a + (v > 0 ? v : 0); }, 0) / perWin;
  };
  // this season's WAR in a list, with the NHL games behind it when few: it is measured against a pickup who plays
  // every game, so a prospect with 16 games projected reads -12.2 (it looked like a number for no games: tenth
  // usability test)
  FX.warTxt = function (q) {
    var g = q.projGP || 0;
    return U.fmt(q.WAR || 0, 1) + ' WAR' + (g < 41 ? ' in ' + (g >= 1 ? Math.round(g) : 'no') + ' NHL game' + (Math.round(g) === 1 ? '' : 's') + ' projected' : '');
  };
  // dead cap in words: "$0.75M a season for 3 seasons", "$0.50M this season"
  FX.deadText = function (dead) {
    var yrs = (dead || []).filter(function (v) { return v > 0; }); if (!yrs.length) return '';
    var flat = yrs.every(function (v) { return Math.abs(v - yrs[0]) < 1e-9; }), tot = yrs.reduce(function (a, v) { return a + v; }, 0);
    return yrs.length === 1 ? U.m(yrs[0], 2) + ' this season' : flat ? U.m(yrs[0], 2) + ' a season for ' + yrs.length + ' seasons' : U.m(dead[0] || 0, 2) + ' this season, ' + U.m(tot, 2) + ' over ' + yrs.length + ' seasons';
  };
  FX.ago = function (iso) {
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    return !(m >= 0) ? '' : m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago';
  };
  // a date with no time of day (the real league's moves): today, yesterday or days ago by the calendar in Eastern time,
  // never a made-up time (a move made at 3 AM read "1 min ago" at noon UTC: tenth usability test)
  FX.dayAgo = function (ymd) {
    var today = new Date(Date.now() + ((FX.net && FX.net.skew) || 0)).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    var n = Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(String(ymd).slice(0, 10) + 'T12:00:00Z')) / 864e5);
    return !(n >= 0) ? '' : n === 0 ? 'today' : n === 1 ? 'yesterday' : n + ' d ago';
  };
  // a team's projected category totals for a week with its sandbox lineup
  FX.teamWeek = function (t, wi) {
    var E = DP.E, ros = FX.roster(t), only = FX.activeIds(t);
    return E.teamWeek(ros, wi, { only: only, injuries: true });
  };

  // ------------------------------------------------------------------ shared page pieces
  FX.chip = function (t, opt) { return t ? '<a class="fxchip" href="' + U.hash('app-team', null, { t: t }) + '" style="--tc:' + U.teamColor(t) + '">' + U.teamBadge(t, 'sm') + (opt && opt.resp ? '<span><span class="fx-wide">' + esc(U.teamName(t)) + '</span><span class="fx-narrow">' + esc(U.teamAbbr(t)) + '</span></span>' : '<span>' + esc(opt && opt.short ? U.teamAbbr(t) : U.teamName(t)) + '</span>') + '</a>' : '<span class="muted">Free agent</span>'; };
  FX.kTxt = function (p) {
    var k = FX.k(p), ys = k.cy.filter(function (v) { return typeof v === 'number'; }), yrs = ys.length;
    // a contract whose salary changes over its years (a commissioner edit) shows this season's and the range, not year 1 x term
    var lo = Math.min.apply(null, ys.length ? ys : [0]), hi = Math.max.apply(null, ys.length ? ys : [0]), even = hi - lo < 0.005;
    var tip = yrs > 1 && !even ? ' title="' + ys.map(function (v, i) { return esc(DP.E.YEARS[i] || '') + ' ' + U.m(v, 2); }).join(', ') + '"' : '';
    return '<span class="fxk"' + tip + '>' + ui.pill(k.ct) + ' ' + (k.ct === 'MNR' ? '$0' : U.m(k.cy[0] || 0, 2)) + (yrs > 1 ? ' <span class="faint">' + (even ? '× ' + yrs + 'y' : 'then ' + (lo === hi ? '' : U.m(Math.min.apply(null, ys.slice(1)), 2) + (Math.max.apply(null, ys.slice(1)) - Math.min.apply(null, ys.slice(1)) > 0.005 ? '–' + U.m(Math.max.apply(null, ys.slice(1)), 2) : '')) + ', ' + yrs + 'y') + '</span>' : '') + '</span>';
  };
  // the strip at the top of every app page: app name, sandbox badge, team, quick status
  FX.head = function (title, sub) {
    var me = FX.me(), s = FX.st(), wk = FX.week();
    var lock = wk.lockAt ? '<span class="fxpill" title="Lineups lock weekly at the first puck drop of the fantasy week">🔒 Week ' + (wk.lock + 1) + ' <span class="fxlk-w">locks in</span><span class="fxlk-n" aria-hidden="true">·</span> ' + FX.until(wk.lockAt) + '</span>' : '';
    var pend = me ? s.trades.filter(function (x) { return FX.tradeAwaits(x, me); }).length : 0;
    return '<div class="fxbar"><div class="fxbrand"><span class="fxlogo" aria-hidden="true">🏒</span><div><b>Dynasty Puck</b> <span class="fxtag">app prototype</span><div class="small muted">A possible replacement for Fantrax, built around our rules</div></div></div>' +
      '<div class="fxbar-r">' + (FX.netChip ? FX.netChip() : '') + lock + (pend ? '<a class="fxpill hot" href="#/app-trades?tab=inbox">🔁 ' + pend + ' trade offer' + (pend > 1 ? 's' : '') + '</a>' : '') +
      (me ? (FX.unseen ? (function () { var n = FX.unseen(me); return '<button class="fxpill fxbell" type="button" data-fx="notes" aria-label="Notifications' + (n ? ', ' + n + ' new' : '') + '">🔔' + (n ? '<b>' + n + '</b>' : '') + '</button>'; })() : '') + '<span class="fxpill fxmepill">' + U.teamBadge(me, 'sm') + ' ' + esc(U.teamName(me)) + '</span>' : '<button class="btn sm primary" type="button" data-fx="pick">Pick your team</button>') + '</div></div>' + (FX.tabbar ? FX.tabbar() : '') +
      gapHtml() + (FX.stale() && FX.isCommish() && !FX.shared() ? '<div class="callout warn small">The real league has newer data (' + esc(U.builtText()) + ') than this sandbox. <button class="btn sm" type="button" data-fx="resync">Re-sync rosters</button> (keeps settings, the message board and your offseason work)</div>' : '') +
      '<div class="page-head"><h1>' + title + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div>';
  };
  FX.wire = function (el) {
    U.qsa('[data-fx="pick"]', el).forEach(function (b) { b.addEventListener('click', function () { DP.openPicker(); }); });
    U.qsa('[data-fx="notes"]', el).forEach(function (b) { b.addEventListener('click', function () { FX.openNotes(); }); });
    U.qsa('[data-fx="resync"]', el).forEach(function (b) { b.addEventListener('click', function () { FX.resync(); U.toast('Rosters re-synced'); DP.render(); }); });
  };
  FX.needMe = function (el, title, what) {
    el.innerHTML = FX.head(title) + '<div class="card fxempty"><h2>Pick your team</h2><p class="muted">' + esc(what) + '</p><button class="btn primary" type="button" data-fx="pick">Pick your team</button></div>';
    FX.wire(el);
  };
  FX.sandboxNote = function () { return '<p class="small faint fxnote">🧪 Prototype: changes are saved on this device only. The other 13 teams are run by AI managers using the HQ models. In a real version every manager would make their own moves and everyone would see the same league.</p>'; };
})();
