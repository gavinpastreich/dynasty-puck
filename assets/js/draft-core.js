/* Dynasty Puck draft room: the rules engine of the league's prospect draft, shared by the server (tools/auction-server/server.js
   --room draft) and the page (assets/js/pages-draftroom.js, which also runs it on its own for a practice draft).

   One draft is one state object S. Everything that happens to it is a record {at, by: {t, c}, a: {type, ...}} given to
   DPD.apply, or the clock (DPD.tick). Both are deterministic: the same records at the same times give the same state, so
   the server can replay its record file to check its saved state, and nothing here reads the clock or Math.random.

   The rules:
   - The order is a list of places, each { r: round, f: the team it was, t: the team that has it }. Only the team on the clock
     picks (or the commissioner for it). A player goes once.
   - No clock, unless the commissioner sets one: then the room only says when the time is up, or skips the team (onTime).
   - A team that was skipped holds nobody up and can still make that pick at any moment. Once only skipped picks are left they
     come up in turn.
   - Every move says what its sender saw (the place, the owner, the last thing that happened), so two at the same moment
     can't collide: the second one is told what the first one did.
   - A queue: a team's private list of players. It can pick by itself when the team is on the clock, if the team switches that
     on (off by default). Nobody else sees a queue, not even the commissioner.
   - The commissioner can pick for a team, skip, enter a trade of picks, set the order, pause, change the rules and take
     back anything, newest first. Every one of those is in the history everybody can read.
   - Two teams can agree on a trade of picks: one offers, the other says yes or no (or sends it back changed), the commissioner enters it (or the yes is
     the trade: settings.offerOk). Only the two see an offer, the commissioner from the yes on. It ends by itself when
     something happens to one of its picks.

   The server is the auction's: it looks at lots, done and maxes of whatever it holds, so a draft has them too, always empty.
   Test: tools/test/check_draft_core.js. How it works: docs/wip/DRAFT_ROOM.md. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DPD = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var A = {};
  A.FORMAT = 1; A.NET = 1;
  A.ROOM = 'draft';
  var LOG_MAX = 20000, UNDO_KEEP = 80, QUEUE_MAX = 200, POOL_MAX = 3000;
  var AUTO_MS = 3000;   // a queue that picks by itself waits this long, so everybody sees whose turn it was
  A.AUTO_MS = AUTO_MS;
  var LAST_MS = 600000;   // after the last pick nobody comes after it, so its team can take it back for ten minutes, not for good
  A.LAST_MS = LAST_MS;
  var OFFERS_MAX = 20, OFFERS_KEEP = 10;   // offers a team can have open at once; of those that are over each team sees its last ten
  var TELL = 86400;       // the commissioner hears of a team that has been up this long: with no limit per pick, unless they say otherwise

  // ------------------------------------------------------------------ small helpers
  var isInt = function (x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; };
  function intIn(x, lo, hi) { return isInt(x) && x >= lo && x <= hi; }
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  var TEAM_RE = /^[A-Za-z0-9_.-]{1,20}$/, PID_RE = /^[A-Za-z0-9_.*:-]{1,70}$/;
  function badId(x) { return typeof x !== 'string' || x in Object.prototype; }
  // free text on one line: without control characters, the marks that turn the direction of everything after them, invisible spaces, half
  // characters and piles of accents (a name or a message with those reached into the lines around it on every screen)
  var ODD = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
  function word(s, n) {
    if (typeof s !== 'string') return '';
    return s.slice(0, 20000).replace(ODD, ' ').replace(/([\u0300-\u036f]{2})[\u0300-\u036f]+/g, '$1').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, function (m) { return m.length === 2 ? m : ''; }).trim();
  }
  // a name as letters only, accents dropped: the same player, however it is typed (Kjær is Kjaer, Weiß is Weiss: typed the other way they could be taken twice)
  var SPELT = { 'ø': 'o', 'ł': 'l', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i' };
  A.nameKey = function (n) { return String(n || '').replace(/[øłæœßẞđðþı]/gi, function (c) { return SPELT[c.toLowerCase()] || c; }).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
  var NONAME = /[<>{}()\[\]\\|\/=+*_~^$#@%&!?;:"\d\u2190-\u2bff\ud800-\udfff\ufe0f]/;   // what no name has: signs, digits, emoji
  var POS1 = { F: 'forward', D: 'defenseman', G: 'goalie' }, isPos = function (g) { return typeof g === 'string' && own(POS1, g); };   // ("constructor" is no position)

  // ------------------------------------------------------------------ settings
  A.defaults = function () {
    return {
      name: 'Dynasty Puck prospect draft',
      year: 0,             // the draft's year: comes with the setup
      clock: 0,            // seconds per pick; 0 = no limit, as the league has always done it
      onTime: 'say',       // when they run out: 'say' (the room only says so) or 'skip' (the next team is up, this one picks later)
      still: 3600,         // with the room closed: a second message to a team still on the clock after so many seconds; 0 = none
      tell: TELL,          // the commissioner hears of a team that has been up for so many seconds; 0 = never (as it is with a time per pick, unless they say otherwise)
      ahead: true,         // may a team let its queue pick for it while it's away
      takeBack: true,      // may a team take its own pick back until something else happens
      offerOk: true,       // a trade two teams agree on waits for the commissioner; false: the yes is the trade. Only before the start
      test: false,         // a try-out, which can be started over
      bots: false,         // (in a test only) the computer picks for every team nobody is signed in to
      botSecs: 4           // ... about this long after it comes up
    };
  };
  var SECS_MAX = 14 * 86400, BOOL = { ahead: 1, takeBack: 1, offerOk: 1, test: 1, bots: 1 };
  // the settings with a change in them, or a sentence that says what is wrong with it
  A.cleanSettings = function (patch, old) {
    var o = copy(old || A.defaults()), k;
    for (k in patch || {}) {
      if (!own(patch, k) || !own(A.defaults(), k)) continue;
      var x = patch[k];
      if (k === 'name') { x = word(x, 80); if (!x) return 'Give the draft a name'; }
      else if (k === 'year') { if (!intIn(x, 2000, 2100)) return 'The year isn\'t right'; }
      else if (k === 'clock') { if (x !== 0 && !intIn(x, 10, SECS_MAX)) return 'The time per pick is none, or 10 seconds to 14 days'; }
      else if (k === 'still') { if (x !== 0 && !intIn(x, 60, SECS_MAX)) return 'The second message comes after a minute to 14 days, or never'; }
      else if (k === 'tell') { if (x !== 0 && !intIn(x, 3600, SECS_MAX)) return 'The commissioner hears of a team that is still up after an hour to 14 days, or never'; }
      else if (k === 'onTime') { if (x !== 'say' && x !== 'skip') return 'When the time runs out: say so, or skip'; }
      else if (k === 'botSecs') { if (!intIn(x, 1, 600)) return 'The computer waits 1 to 600 seconds'; }
      else if (BOOL[k]) x = !!x;
      o[k] = x;
    }
    // a time per pick switched on or off: the commissioner's message goes with it, unless the same change says something about that too
    if (own(patch || {}, 'clock') && !own(patch, 'tell') && !o.clock !== !(old || A.defaults()).clock) o.tell = o.clock ? 0 : TELL;
    if (!o.test) o.bots = false;
    return o;
  };
  // 90 -> "1:30", 300 -> "5 minutes", 86400 -> "24 hours"
  A.secsTxt = function (s) {
    if (!s) return 'no limit'; var n = function (x, w) { return x + ' ' + w + (x === 1 ? '' : 's'); };
    if (s < 60) return n(s, 'second'); if (s % 60) return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) + ' minutes';
    if (s < 7200 || s % 3600) return s < 7200 && s !== 3600 ? n(s / 60, 'minute') : s % 3600 ? n(Math.round(s / 60), 'minute') : n(s / 3600, 'hour');
    return s > 172800 && s % 86400 === 0 ? n(s / 86400, 'day') : n(s / 3600, 'hour');
  };
  var SETS = {
    name: function (x) { return 'the draft is called ' + x; }, year: function (x) { return 'the draft of ' + x; },
    clock: function (x) { return 'time per pick: ' + A.secsTxt(x); }, onTime: function (x) { return 'when the time runs out: ' + (x === 'skip' ? 'the team is skipped and can pick later' : 'the room says so, nothing else'); },
    still: function (x) { return x ? 'a second message to a team still on the clock after ' + A.secsTxt(x) : 'no second message to a team on the clock'; },
    tell: function (x) { return x ? 'the commissioner hears of a team that is still up after ' + A.secsTxt(x) : 'the commissioner hears nothing of a team that is still up'; },
    ahead: function (x) { return x ? 'a queue may pick by itself' : 'no picks by a queue: every team makes its own'; }, takeBack: function (x) { return x ? 'a team can take its pick back until the next one (the last one: for 10 minutes)' : 'only the commissioner takes a pick back'; },
    offerOk: function (x) { return x ? 'a trade two teams agree on waits for the commissioner' : 'a trade two teams agree on counts at once'; },
    bots: function (x) { return x ? 'the computer picks for teams nobody is signed in to' : 'the computer picks for nobody'; }, botSecs: function (x) { return 'the computer takes about ' + A.secsTxt(x); }, test: function () { return ''; }
  };

  // ------------------------------------------------------------------ setting one up
  // a player of the list: who it is and facts about them. Nothing else is kept, whatever else came along
  var STR = { pos: 6, club: 6, team: 60, lg: 24, nat: 24, ht: 10, dob: 10, css: 40 };
  function cleanPlayer(x) {
    if (!x || badId(x.id) || !PID_RE.test(x.id)) return null;
    var n = word(x.n, 60); if (!n || !isPos(x.g)) return null;
    var p = { id: x.id, n: n, g: x.g }, k;
    for (k in STR) { var s = word(x[k], STR[k]); if (s) p[k] = s; }
    if (intIn(x.rk, 1, 999)) p.rk = x.rk;
    if (intIn(x.wt, 80, 400)) p.wt = x.wt;
    if (Array.isArray(x.dr) && intIn(x.dr[0], 1990, 2100) && intIn(x.dr[1], 0, 20) && intIn(x.dr[2], 1, 500)) p.dr = x.dr.slice(0, 3);
    // this season (or the last one, said in y): [games, goals, assists, points], a goalie's [games, wins, GAA, save %]
    if (x.s && typeof x.s === 'object' && Array.isArray(x.s.l) && x.s.l.length === 4 && x.s.l.every(function (y) { return typeof y === 'number' && isFinite(y) && y >= 0; })) p.s = { y: word(x.s.y, 8), lg: word(x.s.lg, 24), l: x.s.l.slice() };
    if (x.x) p.x = 1;
    return p;
  }
  function cleanPool(list) {
    var o = {}; if (!Array.isArray(list)) throw new Error('No players came along');
    if (list.length > POOL_MAX) throw new Error('A draft takes ' + POOL_MAX + ' players at most');
    list.forEach(function (x) { var p = cleanPlayer(x); if (!p) throw new Error('A player on the list can\'t be read: ' + word(String((x && x.n) || (x && x.id) || ''), 40)); if (own(o, p.id)) throw new Error(p.n + ' is on the list twice'); o[p.id] = p; });
    return o;
  }
  // who has whom already: { nameKey: team }, so nobody types in a player of another roster
  function cleanHeld(h, teams) { var o = {}; Object.keys(h || {}).slice(0, 5000).forEach(function (k) { if (/^[a-z]{2,60}$/.test(k) && !(k in Object.prototype) && teams[h[k]]) o[k] = h[k]; }); return o; }
  function cleanOrder(L, teams) {
    if (!Array.isArray(L) || !L.length || L.length > 600) throw new Error('The order has no picks, or too many');
    var seen = {}, r0 = 0;
    return L.map(function (x) {
      if (!x || !intIn(x.r, 1, 40) || !teams[x.f] || !teams[x.t]) throw new Error('A pick in the order can\'t be read');
      if (x.r < r0) throw new Error('The rounds of the order are mixed up'); r0 = x.r;
      if (seen[x.r + ' ' + x.f]) throw new Error('The order has two picks of one team in round ' + x.r); seen[x.r + ' ' + x.f] = 1;
      return { r: x.r, f: x.f, t: x.t };
    });
  }
  // setup: { id, settings, teams: [{t, name, abbr, color}], order: [{r, f, t}], pool: [players], held: {nameKey: team}, asof: the list's date }
  A.create = function (setup, at) {
    var s = setup || {}, by = {}, set = A.cleanSettings(s.settings);
    if (typeof set === 'string') throw new Error(set);
    if (!isInt(at)) throw new Error('No time'); if (!set.year) throw new Error('Which year\'s draft is it?');
    if (!Array.isArray(s.teams) || s.teams.length < 2 || s.teams.length > 40) throw new Error('A draft needs 2 to 40 teams');
    var teams = s.teams.map(function (x) {
      if (!x || badId(x.t) || !TEAM_RE.test(x.t) || by[x.t]) throw new Error('A team can\'t be read, or is there twice');
      by[x.t] = 1; return { t: x.t, name: word(x.name, 60) || x.t, abbr: word(x.abbr, 6), color: /^#[0-9a-f]{3,8}$/i.test(x.color || '') ? x.color : '' };
    });
    var S = { fmt: A.FORMAT, room: A.ROOM, id: word(s.id, 40).replace(/[^\w-]/g, '') || 'draft', created: at, v: 1, seq: 0, pv: 1, status: 'setup', settings: set, teams: teams, order: cleanOrder(s.order, by), turn: null, paused: null,
      asof: word(s.asof, 30), pool: cleanPool(s.pool || []), held: cleanHeld(s.held, by), nq: {}, mn: {}, of: [], ov: 0, u: [], log: [], lots: [], done: [], maxes: {} };
    if (Object.keys(S.pool).length < S.order.length) throw new Error('There are fewer players on the list than picks to make');
    logE(S, at, { k: 'setup' });
    return S;
  };

  // ------------------------------------------------------------------ looking things up
  function teamOf(S, t) { for (var i = 0; i < S.teams.length; i++) if (S.teams[i].t === t) return S.teams[i]; return null; }
  function nameOf(S, t) { var x = teamOf(S, t); return x ? x.name : t; }
  A.team = teamOf; A.name = nameOf;
  // place 4 of the order -> "1.05": its round, and its place in that round
  A.lab = function (S, i) { var o = S.order, k = 0, j; if (!o[i]) return ''; for (j = i; j >= 0 && o[j].r === o[i].r; j--) k++; return o[i].r + '.' + (k < 10 ? '0' : '') + k; };
  // whose turn: the first place not made, skipped or given up; with only skipped ones left the first of those; -1 = all done
  A.clockAt = function (o) {
    var i; for (i = 0; i < o.length; i++) if (!o[i].p && !o[i].x) return i;
    for (i = 0; i < o.length; i++) if (!o[i].p && o[i].x === 1) return i;
    return -1;
  };
  // where every player went: { player: place }
  A.gone = function (S) { var o = {}; S.order.forEach(function (x, i) { if (x.p) o[x.p] = i; }); return o; };
  // the order the players are shown in, and the computer picks by: the slot in the NHL draft. For the coming class that is Tankathon's rank,
  // for the last draft's players the pick they were really taken with; players of the drafts before come after them, the latest
  // first. Public numbers only: no estimate of ours is in it
  A.slot = function (p, newest) { return p.rk ? p.rk : p.dr ? (newest - p.dr[0]) * 1000 + p.dr[2] : 1e6; };
  A.byRank = function (L) {
    var top = L.reduce(function (m, p) { return p.dr ? Math.max(m, p.dr[0]) : m; }, 0);
    return L.map(function (p) { return [A.slot(p, top), p.rk ? 0 : 1, p]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || (a[2].n < b[2].n ? -1 : a[2].n > b[2].n ? 1 : 0); }).map(function (x) { return x[2]; });
  };
  A.left = function (S) { var g = A.gone(S); return A.byRank(Object.keys(S.pool).filter(function (k) { return g[k] === undefined; }).map(function (k) { return S.pool[k]; })); };
  // a team's places: on: the one on the clock (-1: none), late: skipped, still to make, next: still to come, made
  A.mine = function (S, t) {
    var at = S.status === 'live' && S.turn ? S.turn.i : -1, o = { on: -1, late: [], next: [], made: [] };
    S.order.forEach(function (x, i) { if (x.t !== t) return; if (x.p) o.made.push(i); else if (i === at) o.on = i; else if (x.x === 1) o.late.push(i); else if (!x.x) o.next.push(i); });
    return o;
  };
  // how many picks come before place i
  A.until = function (S, i) { var n = 0, a = S.turn ? S.turn.i : 0; for (var j = a; j < i; j++) if (!S.order[j].p && !S.order[j].x) n++; return n; };
  A.queue = function (S, t) { return (S.nq || {})[t] || null; };

  // ------------------------------------------------------------------ the history (public: who did what, and when)
  function logE(S, at, e) {
    e.s = ++S.seq; e.at = at; S.log.push(e);
    if (S.log.length > LOG_MAX) S.log.splice(0, S.log.length - LOG_MAX);
    return e;
  }
  A.logAfter = function (S, seq, max) {
    var L = S.log, lo = 0, hi = L.length; while (lo < hi) { var m = (lo + hi) >> 1; if (L[m].s <= seq) lo = m + 1; else hi = m; }
    return L.slice(lo, lo + (max || 5000));
  };
  A.noG = function (e) { return e; };
  // a page's own copy of the history: what was taken back is marked in it
  // a stretch of time in words, for the history
  function lasted(ms) { var m = Math.max(1, Math.round(ms / 6e4)); return ms < 45e3 ? 'less than a minute' : m < 90 ? m + (m === 1 ? ' minute' : ' minutes') : m < 2880 ? 'about ' + Math.round(m / 60) + ' hours' : Math.round(m / 1440) + ' days'; }
  A.markUndone = function (log, e) { if (!e.us) return; log.forEach(function (x) { if (e.us.indexOf(x.s) >= 0) x.u = 1; }); };
  // one line of it, as a sentence
  A.sayLog = function (S, e) {
    var T = e.t ? nameOf(S, e.t) : '', P = e.l ? e.l + ' ' : '', cm = e.cm ? ', by the commissioner' : '';
    switch (e.k) {
      case 'setup': return 'The draft was set up';
      case 'start': return 'The draft started';
      case 'pick': return P + T + ': ' + e.n + ', ' + (POS1[e.g] || '') + (e.late ? ' (a skipped pick, made now)' : '') + (e.q ? ' (from the team\'s queue)' : '') + (e.cm ? ' (entered by the commissioner)' : '');
      case 'swap': return P + T + ': now ' + e.n + ' instead of ' + e.o + cm;
      case 'clear': return P + T + ': ' + e.n + ' is back on the list, the pick is still to make' + cm;
      case 'skip': return e.auto ? P + 'Time ran out for ' + T + ': skipped, and can still pick' : e.cm ? P + T + ' was skipped by the commissioner, and can still pick' : P + T + ' lets the others go first, and can still pick';
      case 'time': return P + 'Time is up for ' + T;
      case 'open': return P + T + ' is no longer skipped' + cm;
      case 'gone': return P + T + ' gives this pick up' + cm;
      case 'trade': return 'Trade: ' + e.x + (e.of ? ', agreed by both teams' + (e.cm ? ' and entered by the commissioner' : '') : cm);
      case 'order': return 'The order was changed' + cm;
      case 'set': return 'Changed: ' + e.x + cm;
      case 'pool': return 'The list of players was brought up to date' + cm;
      case 'pause': return e.back ? 'Paused: the room was away for ' + lasted(e.back - e.at) + '. Nobody lost a turn, the clock stood still' : 'Paused' + (e.x ? ': ' + e.x : cm);
      case 'away': return 'The room was away for ' + lasted(e.at - e.from) + '. Nobody lost a turn';
      case 'resume': return 'The draft goes on';
      case 'end': return 'The draft is over';
      case 'reopen': return 'The draft was opened again' + cm;
      case 'undo': return 'Taken back' + (e.cm ? ' by the commissioner' : ' by ' + T) + ': ' + e.x;
      case 'note': return e.x;
      case 'chat': return (T || 'Commissioner') + ': ' + e.x;
      default: return e.x || e.k;
    }
  };

  // ------------------------------------------------------------------ whose turn, and its clock
  function clockOn(S, at) {
    var T = S.turn, c = S.settings.clock * 1000; if (!T) return; delete T.ends; delete T.left; delete T.up;
    if (c) { if (S.paused) T.left = c; else T.ends = at + c; }
  }
  // after every change: the same team at the same place goes on with its clock, another one starts a new one; nobody left: over
  function turnOn(S, at) {
    if (S.status !== 'live') { S.turn = null; return; }
    var i = A.clockAt(S.order), T = S.turn;
    if (i < 0) { S.turn = null; S.status = 'done'; S.paused = null; delete S.away; S.endedAt = at; logE(S, at, { k: 'end' }); return; }
    if (T && T.i === i && T.t === S.order[i].t) return;
    S.turn = { i: i, t: S.order[i].t, at: at }; delete S.away; clockOn(S, at);
  }
  // how long the team on the clock has been up. from: since when, if at has been moved (a pause does that); off: how much of it doesn't count,
  // the pauses and the times the room was away
  A.since = function (S) { var T = S.turn; return T ? T.from || T.at : 0; };
  A.waited = function (S, at) { var T = S.turn; return S.status !== 'live' || !T ? 0 : Math.max(0, (S.paused ? S.paused.at : at) - A.since(S) - (T.off || 0)); };
  function idle(S, from, at) { var T = S.turn; if (!T) return; T.from = A.since(S); T.off = (T.off || 0) + Math.max(0, at - Math.max(from, T.from)); }
  // long enough for the commissioner to hear of it (a draft from before this setting: as it is without one)
  A.tellSecs = function (S) { var x = S.settings.tell; return x === undefined ? S.settings.clock ? 0 : TELL : x; };
  A.silent = function (S, at) { var x = A.tellSecs(S); return !!x && !S.paused && A.waited(S, at) >= x * 1000; };
  // until when a team can take the last pick of a draft back that is over by itself (u: that change)
  A.backUntil = function (S, u) { return S.order[u.i].at + LAST_MS; };

  // ------------------------------------------------------------------ changes to the board, each with its way back
  // L: the places it touches, fn(place): what happens to each, e: its line in the history
  function change(S, at, L, fn, e) {
    var u = { c: L.map(function (i) { return [i, copy(S.order[i])]; }) };
    L.forEach(function (i) { fn(S.order[i]); });
    logE(S, at, e); u.s = e.s; u.k = e.k; ['t', 'i', 'cm', 'q'].forEach(function (k) { if (e[k] !== undefined) u[k] = e[k]; });
    S.u.push(u); if (S.u.length > UNDO_KEEP) S.u.shift();
    return u;
  }
  // a change that opens a draft again which was over (u.over: since when, for the way back)
  function goOn(S) { if (S.status !== 'done') return; S.u[S.u.length - 1].over = S.endedAt; S.status = 'live'; delete S.endedAt; }
  // a player who has gone leaves every queue (u.q remembers the place, for the way back)
  function offQueues(S, pid, u) {
    Object.keys(S.nq).forEach(function (t) { var q = S.nq[t], i = q.l.indexOf(pid); if (i < 0) return; q.l.splice(i, 1); (u.q0 = u.q0 || {})[t] = i; S.mn[t] = (S.mn[t] || 0) + 1; });
  }
  // may this place be picked at now, by t (or by the commissioner for it)? '' or why not
  function placeBad(S, i, t, cm) {
    var x = isInt(i) ? S.order[i] : null;
    if (S.status === 'setup') return 'The draft hasn\'t started yet';
    if (S.status !== 'live') return 'The draft is over';
    if (!x) return 'There is no such pick';
    if (x.p) return A.lab(S, i) + ' is in already: ' + x.n + ' went to ' + nameOf(S, x.t);
    if (x.x === 2) return A.lab(S, i) + ' was given up';
    if (cm) return '';
    if (x.t !== t) return A.lab(S, i) + ' belongs to ' + nameOf(S, x.t);
    if (S.paused) return 'The draft is paused' + (S.paused.why ? ': ' + S.paused.why : '');
    return S.turn && S.turn.i === i || x.x === 1 ? '' : 'It isn\'t your turn yet: ' + nameOf(S, S.turn.t) + ' is on the clock';
  }
  A.placeBad = placeBad;
  // who is meant: { p: the player }, { np: a player typed in }, or { err }
  function whom(S, a) {
    var g = A.gone(S), p, k, i;
    if (a.pid != null) {
      if (badId(a.pid) || !own(S.pool, a.pid)) return { err: 'That player isn\'t on the list any more: look again' };
      p = S.pool[a.pid]; if (g[p.id] !== undefined) { i = g[p.id]; return { err: p.n + ' went at ' + A.lab(S, i) + ' to ' + nameOf(S, S.order[i].t) }; }
      return { p: p };
    }
    var n = word(a.name, 60); k = A.nameKey(n);
    if (k.length < 3 || !isPos(a.g)) return { err: 'Type the player\'s full name and choose the position' };
    if (NONAME.test(n)) return { err: 'Type the player\'s full name and choose the position. A name has letters, spaces, hyphens and apostrophes, nothing else' };   // ("Jan Novák (D)" was somebody else than Jan Novák on the list)
    for (var id in S.pool) if (A.nameKey(S.pool[id].n) === k) return { err: g[id] !== undefined ? S.pool[id].n + ' went at ' + A.lab(S, g[id]) + ' to ' + nameOf(S, S.order[g[id]].t) : S.pool[id].n + ' is on the list: pick from there' };
    if (own(S.held, k)) return { err: n + ' is on ' + nameOf(S, S.held[k]) + ' already' };
    return { p: { id: 'x:' + k.slice(0, 60), n: n, g: a.g, x: 1 }, np: 1 };
  }
  function doPick(S, at, i, w, how) {
    var o = S.order[i], late = o.x === 1 && !(S.turn && S.turn.i === i), p = w.p, e = { k: 'pick', i: i, l: A.lab(S, i), t: o.t, p: p.id, n: p.n, g: p.g };
    if (late) e.late = 1; if (how === 'q') e.q = 1; if (how === 'cm') e.cm = 1;
    if (w.np) { S.pool[p.id] = p; S.pv++; }
    var u = change(S, at, [i], function (x) { x.p = p.id; x.n = p.n; x.g = p.g; x.at = at; delete x.x; if (late) x.late = 1; if (how) x.how = how; }, e);
    if (w.np) u.np = p.id;
    offQueues(S, p.id, u); turnOn(S, at);
  }
  function undo(S, at, s, t, cm) {
    var u = S.u[S.u.length - 1], us = [];
    if (!u) return 'There is nothing to take back';
    if (u.s !== s) return 'Something else has happened since: look at the board first';
    if (!cm) {
      if (u.k !== 'pick' || u.t !== t || u.cm) return 'Only the commissioner can take that back';
      if (!S.settings.takeBack) return 'Only the commissioner takes a pick back in this draft';
      if (S.paused) return 'The draft is paused';
      if (S.log.some(function (e) { return e.k === 'end' && e.cm && !e.u && e.s > u.s; }) && S.status === 'done') return 'The draft was ended. Only the commissioner can take that back';
      if (S.status === 'done' && at >= A.backUntil(S, u)) return 'The draft has been over for 10 minutes. Only the commissioner can take that back now';
    }
    S.u.pop();
    var e0 = null; S.log.forEach(function (e) { if (e.s === u.s) { e0 = e; e.u = 1; us.push(e.s); } else if (e.s > u.s && e.k === 'end') { e.u = 1; us.push(e.s); } });
    if (u.o) S.order = u.o; else u.c.forEach(function (c) { S.order[c[0]] = c[1]; });
    if (u.np) { delete S.pool[u.np]; var tw = S.tw && own(S.tw, u.np) ? S.tw[u.np] : null; if (tw && !own(S.pool, tw.id)) S.pool[tw.id] = tw; S.pv++; }
    // (back at a place: somebody a newer list has dropped since, or has under another number)
    S.order.forEach(function (x) { if (!x.p || own(S.pool, x.p) || !S.ex || !own(S.ex, x.p)) return; var p = S.pool[x.p] = S.ex[x.p]; Object.keys(S.pool).forEach(function (k) { if (k !== x.p && one(p, S.pool[k])) delete S.pool[k]; }); S.pv++; });
    var g = A.gone(S), p0 = e0 && (e0.k === 'pick' || e0.k === 'swap') ? e0.p : null;
    if (u.q0 && p0 && own(S.pool, p0)) Object.keys(u.q0).forEach(function (q) { var L = S.nq[q]; if (L && L.l.indexOf(p0) < 0) { L.l.splice(Math.min(u.q0[q], L.l.length), 0, p0); S.mn[q] = (S.mn[q] || 0) + 1; } });
    // (the change that is taken back had freed somebody who has gone since? It can't: the newest goes first)
    Object.keys(S.nq).forEach(function (q) { S.nq[q].l = S.nq[q].l.filter(function (k) { return g[k] === undefined && own(S.pool, k); }); });
    (S.of || []).forEach(function (o) { if (o.s === u.s) { o.un = 1; touch(S, o); } });   // (the trade two teams had agreed on: said beside their offer)
    var e = { k: 'undo', us: us, x: e0 ? A.sayLog(S, e0) : 'the last change' }; if (t && !cm) e.t = t; if (cm) e.cm = 1; logE(S, at, e);
    // (a player changed after the end, and changed back: it is over still. It went on, or ended a second time in the history)
    if (S.status === 'done' && us.length > 1) { S.status = 'live'; delete S.endedAt; }
    // (the same for a pick emptied or opened again after the end: one ended early went on, with a team on the clock)
    if (u.over) { S.status = 'done'; S.endedAt = u.over; S.paused = null; S.turn = null; delete S.away; }
    turnOn(S, at);
    // (a queue that picks by itself would take the same player again three seconds later)
    var T = S.turn && S.nq[S.turn.t]; if (u.k === 'pick' && T && T.on) { T.on = 0; S.mn[S.turn.t] = (S.mn[S.turn.t] || 0) + 1; }
    return '';
  }

  // ------------------------------------------------------------------ the clock's own moves
  A.tick = function (S, at) { told = {}; var r = byItself(S, at); if (r) sweep(S, at, null); return r; };
  function byItself(S, at) {
    if (S.status !== 'live' || S.paused || !S.turn) return false;
    var T = S.turn, q = S.nq[T.t], x = S.order[T.i];
    if (S.settings.ahead && q && q.on && q.l.length && at - Math.max(T.at, q.at || 0) >= AUTO_MS) { doPick(S, at, T.i, { p: S.pool[q.l[0]] }, 'q'); S.v++; return true; }
    if (!T.ends || at < T.ends) return false;
    // (with only skipped picks left there is nobody to hold up)
    if (S.settings.onTime === 'skip' && x.x !== 1) { change(S, at, [T.i], function (y) { y.x = 1; }, { k: 'skip', auto: 1, i: T.i, l: A.lab(S, T.i), t: T.t }); turnOn(S, at); }
    else { T.up = T.ends; delete T.ends; logE(S, at, { k: 'time', i: T.i, l: A.lab(S, T.i), t: T.t }); }
    S.v++; return true;
  }

  // ------------------------------------------------------------------ offers: two teams agree on a trade of picks
  // One: { id, at, a: who made it, z: to whom, g: the picks a gives, w: the picks a gets, x: a line, st, yat: the yes, end, why, by, s: the
  // trade's line in the history, un: that was taken back }. A pick in it: { i: its place, l: '1.05', f: the team it was, x: 1 = skipped then }.
  // st: open -> yes (both agreed, the commissioner is asked) -> done; or over: no, back (taken back), cmno (the commissioner said no),
  // dead (why: what happened to one of its picks). by: the team that did that itself.
  // Private: a change here moves no number everybody sees (S.v, S.seq), only S.mn of those it concerns ('*': the commissioner's) and S.ov,
  // which never leaves the server (its alerts look at it). An id has the time in it, not a count, which would say how many others there are
  var told = {};   // whom the last move was news for: only they are sent anything
  function touch(S, o) { S.ov = (S.ov || 0) + 1; [o.a, o.z].concat(o.yat ? ['*'] : []).forEach(function (t) { S.mn[t] = (S.mn[t] || 0) + 1; told[t] = 1; }); }
  function alive(o) { return o.st === 'open' || o.st === 'yes'; }
  function offerOf(S, id) { for (var i = 0; i < S.of.length; i++) if (S.of[i].id === id) return S.of[i]; return null; }
  A.offerOk = function (S) { return S.settings.offerOk !== false; };
  // the last ten of a team's that are over; the newest first
  function lastOver(S, t) { return (S.of || []).map(function (o, i) { return [o, i]; }).filter(function (x) { return !alive(x[0]) && (x[0].a === t || x[0].z === t); }).sort(function (x, y) { return y[0].end - x[0].end || y[1] - x[1]; }).slice(0, OFFERS_KEEP).map(function (x) { return x[0]; }); }
  function endOffer(S, at, o, st, by, why) {
    o.st = st; o.end = at; if (by) o.by = by; if (why) o.why = why; touch(S, o);
    var K = {}; S.teams.forEach(function (x) { lastOver(S, x.t).forEach(function (y) { K[y.id] = 1; }); }); S.of = S.of.filter(function (x) { return alive(x) || K[x.id]; });   // (what no team sees any more goes)
  }
  // what has happened to one of its picks since it was made: { k, l: which pick }, or null. A pick that was skipped then can stay skipped
  function broken(S, o) {
    var L = o.g.map(function (p) { return [p, o.a]; }).concat(o.w.map(function (p) { return [p, o.z]; })), i, p, x;
    for (i = 0; i < L.length; i++) {
      p = L[i][0]; x = S.order[p.i];
      if (x.f !== p.f) return { k: 'order', l: p.l };
      if (x.p) return { k: 'made', l: p.l }; if (x.x === 2) return { k: 'gone', l: p.l }; if (x.x === 1 && !p.x) return { k: 'skip', l: p.l };
      if (x.t !== L[i][1]) return { k: 'traded', l: p.l };
    }
    return S.status === 'done' ? { k: 'over' } : null;
  }
  // after every change to the board: the offers it ends. by: the team that made the change itself
  function sweep(S, at, by) { (S.of || []).filter(alive).forEach(function (o) { var y = broken(S, o); if (y) endOffer(S, at, o, 'dead', by, y); }); }
  // a draft put back from a backup: whoever made an offer may have taken it back since, so none of them is open any more
  A.restored = function (S, at) { S.of = S.of || []; S.of.filter(alive).forEach(function (o) { endOffer(S, at, o, 'dead', null, { k: 'backup' }); }); };
  // is this pick in a trade both teams have agreed on, which the commissioner hasn't answered yet?
  function promised(S, i) { return S.of.some(function (o) { return o.st === 'yes' && o.g.concat(o.w).some(function (p) { return p.i === i; }); }); }
  function bound(S, L) { var b = L.filter(function (p) { return promised(S, p.i); })[0]; return b ? b.l + ' is in another trade that waits for the commissioner' : ''; }
  // "1.05, 2.03 and 3.03"
  A.picksTxt = function (L) { var n = L.map(function (p) { return p.l; }); return n.length < 3 ? n.join(' and ') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; };
  // what t gives and gets, in one breath: "your 1.05 for 2.03 and 3.03"; and the same for everybody else: "1.05 to Team B, 2.03 and 3.03 to Team A"
  A.swapTxt = function (o, t) { var g = t === o.a ? o.g : o.w, w = t === o.a ? o.w : o.g; return !w.length ? 'your ' + A.picksTxt(g) + ', for no pick' : !g.length ? A.picksTxt(w) + ', for no pick of yours' : 'your ' + A.picksTxt(g) + ' for ' + A.picksTxt(w); };
  A.movesTxt = function (S, o) { return [[o.g, o.z], [o.w, o.a]].filter(function (x) { return x[0].length; }).map(function (x) { return A.picksTxt(x[0]) + ' to ' + nameOf(S, x[1]); }).join(', '); };
  // why it is over, in words that go behind "The offer is over: "
  A.offerWhy = function (o) {
    var y = o.why || {}, l = y.l || '';
    switch (o.st === 'dead' ? y.k : o.st) {
      case 'made': return l + ' was made'; case 'gone': return l + ' was given up'; case 'skip': return l + ' was skipped'; case 'traded': return l + ' was traded';
      case 'order': return 'the order was changed'; case 'over': return 'the draft is over'; case 'backup': return 'the draft was put back from a backup';
      case 'promised': return l + ' is in another trade you agreed on'; case 'no': return o.ctr ? 'it was answered with another offer' : 'the answer was no'; case 'back': return 'it was taken back';
      case 'cmno': return 'the commissioner said no'; case 'done': return o.un ? 'the trade was made, and taken back by the commissioner' : 'the trade is made'; default: return 'it is no longer open';
    }
  };
  // what has become of an offer, to t, one of its two teams (o as t sees it): in the room and in the messages to phones
  A.offerSay = function (S, o, t) {
    var y = nameOf(S, t === o.a ? o.z : o.a), w = A.swapTxt(o, t);
    if (o.un) return 'The commissioner took your trade with ' + y + ' back: ' + w;
    switch (o.st) {
      case 'open': if (o.re) return t === o.a ? 'You sent the offer from ' + y + ' back, changed: ' + w : y + ' sent your offer back, changed: ' + w;
        return t === o.a ? 'You offered ' + y + ' a trade: ' + w : y + ' offers you a trade: ' + w;
      case 'yes': return (t === o.a ? y + ' said yes: ' : 'You said yes to ' + y + ': ') + w + '. It waits for the commissioner now';
      case 'no': return y + (o.ctr ? ' answered your offer with another one: ' : ' said no to your offer: ') + w; case 'back': return y + ' took the offer back: ' + w;
      case 'cmno': return 'The commissioner said no to your trade with ' + y + ': ' + w; case 'done': return 'Your trade with ' + y + ' is made: ' + w;
      default: return 'The offer between you and ' + y + ' is over (' + w + '): ' + A.offerWhy(o);
    }
  };
  // an offer as t sees it (c: the commissioner): whether they ended it themselves, and why the other team can't keep to it only when that is theirs to know
  // (that it was an answer to another offer, or was answered with one, stays between the two: the commissioner, with a team or without, hears of an offer from the yes on)
  function shown(o, t) { var y = copy(o); delete y.by; if (o.a !== t && o.z !== t) { delete y.re; delete y.ctr; } if (o.by && o.by === t) y.me = 1; if (o.why && o.why.k === 'promised' && t !== o.a) y.why = { k: 'closed' }; return y; }
  A.offers = function (S, t, c) {
    var L = t ? lastOver(S, t) : []; return (S.of || []).filter(function (o) { return t && (o.a === t || o.z === t) ? alive(o) || L.indexOf(o) >= 0 : c && o.st === 'yes'; }).map(function (o) { return shown(o, t); });
  };
  // old: the offer this one answers (a counter-offer). That one is over in the same move, and only when this one can be made: never both open, never neither
  function newOffer(S, at, t, a, old) {
    var z = old ? old.a : a.to, seen = {}, n = 0, bad = '', key = function (o) { return o.z + ' ' + o.g.map(function (p) { return p.i; }) + ' ' + o.w.map(function (p) { return p.i; }); };
    if (S.status === 'done') return 'The draft is over'; if (badId(z) || !teamOf(S, z) || z === t) return 'Pick the team you want to trade with';
    // (each pick with the team it was, as the sender saw it: after another order the same place is another pick)
    var read = function (L, who) {
      return (Array.isArray(L) ? L.slice(0, 61) : []).map(function (y) {
        if (bad) return null; var i = Array.isArray(y) ? y[0] : -1, x = isInt(i) ? S.order[i] : null, p; n++;
        bad = !x || seen[i] ? 'There is no such pick' : x.f !== y[1] ? 'The order has changed since: look again' : x.p || x.x === 2 ? A.lab(S, i) + ' is made already, or given up' : x.t !== who ? A.lab(S, i) + ' belongs to ' + nameOf(S, x.t) + ' now: look again' : '';
        if (bad) return null; seen[i] = 1; p = { i: i, l: A.lab(S, i), f: x.f }; if (x.x === 1) p.x = 1; return p;
      }).sort(function (p, q) { return p && q ? p.i - q.i : 0; });
    };
    var o = { id: '', at: at, a: t, z: z, g: read(a.give, t), w: read(a.want, z), x: word(a.text, 200), st: 'open' }, mine;
    if (bad) return bad; if (!n) return 'Tick at least one pick'; if (n > 60) return 'An offer holds 60 picks at most';
    if (old && key({ g: o.w, w: o.g }) === key({ g: old.g, w: old.w })) return 'These are the picks they offered: say yes to it, or change a pick';
    bad = bound(S, o.g); if (bad) return bad;
    mine = S.of.filter(function (y) { return y.a === t && y.st === 'open'; }); if (mine.some(function (y) { return key(y) === key(o); })) return 'You have made this offer already, and it is still open';
    if (mine.length >= OFFERS_MAX) return 'You have ' + OFFERS_MAX + ' offers open: take one back first';
    o.id = t + ':' + z + ':' + at.toString(36); while (offerOf(S, o.id)) o.id += '0';
    if (old) { o.re = old.id; old.ctr = 1; endOffer(S, at, old, 'no', t); }
    S.of.push(o); touch(S, o); return '';
  }
  // the answers. Whoever has nothing to do with it is told the same as about one that never was
  function answer(S, at, t, cm, a) {
    var o = typeof a.id === 'string' ? offerOf(S, a.id) : null, k = a.type, r;
    if (!o || (cm ? !o.yat : o.a !== t && o.z !== t)) return 'That offer isn\'t there any more';
    if (!alive(o)) return 'That offer is over: ' + A.offerWhy(shown(o, t));
    if (cm) {
      if (!a.ok) { endOffer(S, at, o, 'cmno'); return ''; }
      return enter(S, at, o, 1);
    }
    if (k === 'offer.back' ? o.a !== t : o.z !== t) return k === 'offer.back' ? 'Only the team that made an offer can take it back' : 'The other team answers this offer';
    if (o.st === 'yes') return 'Both teams agreed already: it waits for the commissioner';
    if (k === 'offer.back') { endOffer(S, at, o, 'back', t); return ''; }
    if (k === 'offer.no') { endOffer(S, at, o, 'no', t); return ''; }
    if (k === 'offer.counter') return newOffer(S, at, t, a, o);
    r = bound(S, o.w.concat(o.g)); if (r) return r;
    if (!A.offerOk(S)) return S.paused ? 'The draft is paused: say yes when it goes on' : enter(S, at, o, 0, t);
    o.st = 'yes'; o.yat = at; touch(S, o);
    // promised: what else the two teams had offered with these picks is over
    [o.a, o.z].forEach(function (s, j) { var P = (j ? o.w : o.g).map(function (p) { return p.i; }); S.of.filter(function (y) { return y.st === 'open' && y.a === s; }).forEach(function (y) { var p = y.g.filter(function (q) { return P.indexOf(q.i) >= 0; })[0]; if (p) endOffer(S, at, y, 'dead', s === t ? t : null, { k: 'promised', l: p.l }); }); });
    return '';
  }
  // both agreed: the same trade of picks the commissioner enters by hand
  function enter(S, at, o, cm, by) {
    var way = function (x, y) { return function (p) { return [p.i, x, y]; }; }, r = trade(S, at, { picks: o.g.map(way(o.a, o.z)).concat(o.w.map(way(o.z, o.a))) }, { of: 1, cm: cm });
    if (r) return r; o.s = S.u[S.u.length - 1].s; endOffer(S, at, o, 'done', by); return '';
  }

  // ------------------------------------------------------------------ the moves
  var MGR = { pick: 1, skip: 1, undo: 1, queue: 1, chat: 1, offer: 1, 'offer.yes': 1, 'offer.no': 1, 'offer.back': 1, 'offer.counter': 1 };
  // rec = {at, by: {t, c}, a: {type, ...}} -> {ok: true} or {ok: false, err}. A refused move changes nothing
  A.apply = function (S, rec) {
    var at = rec && rec.at, by = (rec && rec.by) || {}, a = (rec && rec.a) || {}, t = by.t || null, cm = !!by.c, me = t && teamOf(S, t);
    if (!isInt(at)) return { ok: false, err: 'No time on the move' };
    if (typeof a.type !== 'string') return { ok: false, err: 'The room doesn\'t know that move' };
    if (own(MGR, a.type) ? !me && !(cm && a.type === 'chat') : !cm) return { ok: false, err: own(MGR, a.type) ? 'Sign in as a team to do that' : 'Only the commissioner can do that' };
    S.of = S.of || []; told = {}; var seq = S.seq, r = act(S, at, me ? t : null, cm, a);
    if (r) return { ok: false, err: r };
    if (/^(offer|cm\.offer)/.test(a.type) && S.seq === seq) return { ok: true, own: 1, who: Object.keys(told).filter(function (k) { return k !== '*'; }), c: told['*'] || 0 };   // (theirs alone, as a queue is; a trade that came of it is everybody's)
    if (a.type !== 'queue') sweep(S, at, /^cm\./.test(a.type) ? null : t);
    if (a.type === 'queue') { S.mn[t] = (S.mn[t] || 0) + 1; return { ok: true, own: 1 }; }   // (nobody else's business: the number everybody sees stays)
    S.v++; return { ok: true };
  };
  function act(S, at, t, cm, a) {
    var i = a.i, x = isInt(i) ? S.order[i] : null, why, w, e, L;
    switch (a.type) {
      // ---- a team's own
      case 'pick':
        why = placeBad(S, i, t, false); if (why) return why;
        w = whom(S, a); if (w.err) return w.err;
        doPick(S, at, i, w, ''); return '';
      case 'skip':   // "go on without me": it can still pick
        why = placeBad(S, i, t, false); if (why) return why;
        if (x.x === 1) return A.lab(S, i) + ' is skipped already';
        change(S, at, [i], function (y) { y.x = 1; }, { k: 'skip', i: i, l: A.lab(S, i), t: t }); turnOn(S, at); return '';
      case 'undo': return undo(S, at, a.s, t, false);
      case 'queue': return queue(S, at, t, a);
      case 'offer': return newOffer(S, at, t, a);
      case 'offer.yes': case 'offer.no': case 'offer.back': case 'offer.counter': return answer(S, at, t, false, a);
      case 'cm.offer': return answer(S, at, null, true, a);
      case 'chat':
        w = word(a.text, 500); if (a.note && cm) w = A.say(w); if (!w) return 'Write something first';
        e = { k: a.note && cm ? 'note' : 'chat', x: w }; if (t && !(a.note && cm)) e.t = t; logE(S, at, e); return '';
      // ---- the commissioner's
      case 'cm.start':
        if (S.status !== 'setup') return 'The draft has started already';
        S.status = 'live'; logE(S, at, { k: 'start' }); turnOn(S, at); return '';
      case 'cm.pick':
        if (x && x.p) {   // another player at a pick that was made: was = the one the sender saw there
          if (S.status === 'setup') return 'The draft hasn\'t started yet';
          if (a.was !== x.p) return A.lab(S, i) + ' is in already: ' + x.n + ' went to ' + nameOf(S, x.t);
          w = whom(S, a); if (w.err) return w.err;
          if (w.np) { S.pool[w.p.id] = w.p; S.pv++; }
          e = { k: 'swap', i: i, l: A.lab(S, i), t: x.t, p: w.p.id, n: w.p.n, g: w.p.g, o: x.n, cm: 1 };
          L = change(S, at, [i], function (y) { y.p = w.p.id; y.n = w.p.n; y.g = w.p.g; y.how = 'cm'; }, e); if (w.np) L.np = w.p.id;
          offQueues(S, w.p.id, L); return '';
        }
        why = placeBad(S, i, null, true); if (why) return why;
        w = whom(S, a); if (w.err) return w.err;
        doPick(S, at, i, w, 'cm'); return '';
      case 'cm.clear':   // the player goes back on the list; the pick is still to make, and holds nobody up
        if (!x || !x.p) return 'Nobody was picked there'; if (a.was !== x.p) return A.lab(S, i) + ' has changed since: it is ' + x.n + ' now';
        e = { k: 'clear', i: i, l: A.lab(S, i), t: x.t, n: x.n, cm: 1 };
        change(S, at, [i], function (y) { ['p', 'n', 'g', 'at', 'late', 'how'].forEach(function (k) { delete y[k]; }); y.x = 1; }, e);
        goOn(S); turnOn(S, at); return '';
      case 'cm.skip':
        why = placeBad(S, i, null, true); if (why) return why; if (x.x === 1) return A.lab(S, i) + ' is skipped already';
        change(S, at, [i], function (y) { y.x = 1; }, { k: 'skip', i: i, l: A.lab(S, i), t: x.t, cm: 1 }); turnOn(S, at); return '';
      case 'cm.open':
        if (!x || x.p || !x.x) return 'That pick isn\'t skipped';
        change(S, at, [i], function (y) { delete y.x; }, { k: 'open', i: i, l: A.lab(S, i), t: x.t, cm: 1 }); goOn(S); turnOn(S, at); return '';
      case 'cm.gone':
        if (!x || x.p || x.x === 2) return 'That pick is made, or given up already'; if (S.status === 'done') return 'The draft is over';
        change(S, at, [i], function (y) { y.x = 2; }, { k: 'gone', i: i, l: A.lab(S, i), t: x.t, cm: 1 }); turnOn(S, at); return '';
      case 'cm.trade': return trade(S, at, a);
      case 'cm.order': return reorder(S, at, a);
      case 'cm.undo': return undo(S, at, a.s, null, true);
      case 'cm.settings': {
        var was = S.settings, N = A.cleanSettings(a.patch, was); if (typeof N === 'string') return N; if (S.status !== 'setup' && A.offerOk({ settings: N }) !== A.offerOk(S)) return 'Whether a trade waits for the commissioner is decided before the start'; N.test = was.test; if (!N.test) N.bots = false;
        L = Object.keys(N).filter(function (k) { return N[k] !== was[k]; }); if (!L.length) return 'Nothing was changed';
        S.settings = N; if (S.turn && L.indexOf('clock') >= 0) clockOn(S, at);
        logE(S, at, { k: 'set', x: L.map(function (k) { return SETS[k](N[k]); }).filter(Boolean).join('; '), cm: 1 }); return ''; }
      case 'cm.pause':
        if (S.status !== 'live') return 'The draft isn\'t running'; if (S.paused) return 'The draft is paused already';
        // (the server was away for a while: that costs nobody anything when no clock runs)
        if (a.auto && a.back !== undefined && !(S.turn && S.turn.ends)) return 'No clock is running';
        w = word(a.why, 300); if (a.auto) w = A.say(w); S.paused = { at: at, why: w, auto: a.auto ? 1 : 0 }; if (a.auto && isInt(a.back) && a.back > at) S.paused.back = a.back;
        if (S.turn && S.turn.ends) { S.turn.left = Math.max(0, S.turn.ends - at); delete S.turn.ends; }
        e = { k: 'pause' }; if (S.paused.back) e.back = a.back; if (w) e.x = w; if (!a.auto) e.cm = 1; logE(S, at, e); return '';
      // the server was away with no clock running: nothing to pause, and everybody is told since when, until the next pick
      case 'cm.away':
        if (!a.auto || !isInt(a.from) || a.from >= at) return 'The room says that itself'; if (S.status !== 'live' || S.paused) return 'Nobody waited for a pick';
        idle(S, a.from, at); S.away = { from: a.from, to: at }; logE(S, at, { k: 'away', from: a.from }); return '';
      case 'cm.resume':
        if (!S.paused) return 'The draft isn\'t paused';
        idle(S, S.paused.at, at); S.paused = null; if (S.turn && S.turn.left !== undefined) { S.turn.ends = at + Math.max(S.turn.left, intIn(a.minSecs, 0, 3600) ? a.minSecs * 1000 : 0); delete S.turn.left; }
        if (S.turn) S.turn.at = Math.max(S.turn.at, at - AUTO_MS + 1000);   // (a queue that picks by itself doesn't do it in the same second)
        logE(S, at, { k: 'resume' }); return '';
      case 'cm.end':
        if (S.status !== 'live') return 'The draft isn\'t running';
        S.status = 'done'; S.paused = null; S.turn = null; delete S.away; S.endedAt = at; logE(S, at, { k: 'end', cm: 1 }); return '';
      case 'cm.reopen':
        if (S.status !== 'done') return 'The draft isn\'t over'; if (A.clockAt(S.order) < 0) return 'Every pick is made: take one back to go on';
        S.status = 'live'; delete S.endedAt; logE(S, at, { k: 'reopen', cm: 1 }); turnOn(S, at); return '';
      case 'cm.pool': return newPool(S, at, a);
      default: return 'The room doesn\'t know that move';
    }
  }
  // a team's own list. One step at a time (add, take off, move, switch), so a phone and a laptop never write over each other
  function queue(S, at, t, a) {
    var q = S.nq[t] || { l: [], on: 0 }, g = A.gone(S), L = q.l, i, ok = function (k) { return !badId(k) && own(S.pool, k) && g[k] === undefined; };
    if (a.op === 'add') {
      if (!ok(a.pid)) return 'That player isn\'t on the list any more'; if (L.indexOf(a.pid) >= 0) return S.pool[a.pid].n + ' is in your queue already';
      if (L.length >= QUEUE_MAX) return 'A queue holds ' + QUEUE_MAX + ' players'; L.push(a.pid);
    } else if (a.op === 'del') { i = L.indexOf(a.pid); if (i < 0) return 'That player isn\'t in your queue'; L.splice(i, 1); }
    else if (a.op === 'move') { i = L.indexOf(a.pid); if (i < 0) return 'That player isn\'t in your queue'; if (!intIn(a.to, 0, L.length - 1)) return 'There is no such place'; L.splice(i, 1); L.splice(a.to, 0, a.pid); }
    else if (a.op === 'on') { if (a.on && !S.settings.ahead) return 'In this draft every team makes its own picks'; q.on = a.on ? 1 : 0; }
    else if (a.op === 'set') {   // a whole list, only into an empty queue (what this device had starred before)
      if (L.length) return 'Your queue isn\'t empty'; if (!Array.isArray(a.list)) return 'No list'; var seen = {};
      L = a.list.slice(0, QUEUE_MAX).filter(function (k) { if (!ok(k) || seen[k]) return false; seen[k] = 1; return true; }); if (!L.length) return 'None of them is on the list'; q.l = L;
    } else return 'The room doesn\'t know that move';
    q.at = at; S.nq[t] = q; return '';   // (at: a queue that picks by itself waits again after each change, or it would take somebody in the middle of putting it in order)
  }
  // picks change hands: [[place, the team that has it, the team that gets it], ...]. o: two teams agreed on it (of), and who entered it (cm)
  function trade(S, at, a, o) {
    var L = a.picks, seen = {}, by = {}, k, x;
    if (!Array.isArray(L) || !L.length || L.length > 60) return 'Tick at least one pick'; if (S.status === 'done') return 'The draft is over';
    for (k = 0; k < L.length; k++) {
      var y = L[k]; x = Array.isArray(y) && isInt(y[0]) ? S.order[y[0]] : null; if (!x || seen[y[0]]) return 'There is no such pick'; seen[y[0]] = 1;
      if (x.p || x.x === 2) return A.lab(S, y[0]) + ' is made already, or given up';
      if (x.t !== y[1]) return A.lab(S, y[0]) + ' belongs to ' + nameOf(S, x.t) + ' now: look again';
      if (badId(y[2]) || !teamOf(S, y[2]) || y[2] === y[1]) return 'Pick two teams';
      (by[y[2]] = by[y[2]] || []).push(A.lab(S, y[0]));
    }
    var to = {}; L.forEach(function (z) { to[z[0]] = z[2]; });
    var txt = Object.keys(by).map(function (t) { return by[t].join(' and ') + ' to ' + nameOf(S, t); }).join(', ');
    change(S, at, L.map(function (z) { return z[0]; }), function (z) { z.t = to[S.order.indexOf(z)]; }, o ? o.cm ? { k: 'trade', x: txt, of: 1, cm: 1 } : { k: 'trade', x: txt, of: 1 } : { k: 'trade', x: txt, cm: 1 }); turnOn(S, at); return '';
  }
  // the first round's teams in a new order, the same in every round (a traded pick keeps its place). was: the order the sender saw
  A.firsts = function (S) { return S.order.filter(function (x) { return x.r === S.order[0].r; }).map(function (x) { return x.f; }); };
  function reorder(S, at, a) {
    var now = A.firsts(S), T = a.teams;
    if (S.order.some(function (x) { return x.p; })) return 'Picks are in already: the order stays. Trade a pick, or take the picks back first';
    if (S.status === 'done') return 'The draft is over';
    if (!Array.isArray(a.was) || a.was.join() !== now.join()) return 'The order has changed since: look again';
    if (!Array.isArray(T) || T.slice().sort().join() !== now.slice().sort().join()) return 'Every team has to be in the order once';
    if (T.join() === now.join()) return 'That is the order already';
    var o = copy(S.order), e = { k: 'order', cm: 1 }, L = S.order.map(function (x, i) { return [x, i]; });
    L.sort(function (p, q) { return p[0].r - q[0].r || T.indexOf(p[0].f) - T.indexOf(q[0].f) || p[1] - q[1]; });
    S.order = L.map(function (x) { return x[0]; }); logE(S, at, e);
    S.u = [{ s: e.s, k: 'order', cm: 1, c: [], o: o }];   // (the way back before this one counts in places, which have moved)
    S.turn = null; turnOn(S, at); return '';
  }
  // the same person under two numbers: a prospect gets another one when an NHL club drafts them, or with the first page on Fantrax. The same
  // name, and not two different birthdays
  function one(p, q) { var k = A.nameKey(p.n); return !!k && k === A.nameKey(q.n) && (!p.dob || !q.dob || p.dob === q.dob); }
  // a newer list of players (the site's data has moved on since the setup). Whoever was picked stays as they are, and so does a name typed in
  // that the new list doesn't have; nobody is on it twice (a player already picked was free again under a new number); a queue follows
  // its players to their new numbers
  function newPool(S, at, a) {
    var P, by = {}, g = A.gone(S), was = S.pool, ix = {}, to = {}, tw = {}, ex = {}; S.teams.forEach(function (x) { by[x.t] = 1; });
    try { P = cleanPool(a.pool); } catch (e) { return e.message; }
    Object.keys(P).forEach(function (k) { var n = A.nameKey(P[k].n); (own(ix, n) ? ix[n] : ix[n] = []).push(k); });
    var twins = function (p) { var n = A.nameKey(p.n); return (own(ix, n) ? ix[n] : []).filter(function (k) { return k !== p.id && own(P, k) && one(p, P[k]); }); };
    Object.keys(was).forEach(function (k) {
      var p = was[k], went = g[k] !== undefined, T; if (!went && !p.x) return; T = twins(p); if (!went && T.length) return;
      T.forEach(function (y) { tw[k] = P[y]; delete P[y]; }); if (!own(P, k)) P[k] = p;
    });
    if (Object.keys(P).length < S.order.length) return 'There are fewer players on the list than picks to make';
    Object.keys(was).forEach(function (k) { if (own(P, k)) return; var T = twins(was[k]).filter(function (y) { return !own(was, y); }); if (T.length) to[k] = T[0]; });
    // (kept for the way back: tw, the new entry of somebody who stays under the old number; ex, who was at a place before a change)
    S.u.forEach(function (u) { u.c.forEach(function (c) { var k = c[1].p; if (k && !own(P, k)) ex[k] = own(was, k) ? was[k] : S.ex[k]; }); }); S.ex = ex; S.tw = tw;
    S.pool = P; S.held = cleanHeld(a.held, by); S.asof = word(a.asof, 30); S.pv++;
    Object.keys(S.nq).forEach(function (t) {
      var l = S.nq[t].l, L = l.map(function (k) { return own(to, k) ? to[k] : k; }).filter(function (k, i, x) { return own(P, k) && x.indexOf(k) === i; });
      if (L.join() !== l.join()) { S.nq[t].l = L; S.mn[t] = (S.mn[t] || 0) + 1; }
    });
    logE(S, at, { k: 'pool', cm: 1 }); return '';
  }

  // ------------------------------------------------------------------ what a team sees: everything but the other teams' queues and offers
  A.pvOf = function (S) { return S.pv; };
  A.poolFor = function (S) { return S.pool; };
  // c: the commissioner is looking (with t: a team that runs the draft too). Neither: a spectator or the TV, who get no word of offers
  A.view = function (S, t, c) {
    var u = S.u[S.u.length - 1], v = { fmt: S.fmt, room: S.room, id: S.id, v: S.v, seq: S.seq, pv: S.pv, status: S.status, settings: S.settings, teams: S.teams, order: S.order, turn: S.turn, paused: S.paused, created: S.created, asof: S.asof, my: null };
    if (S.endedAt) v.endedAt = S.endedAt; if (S.away) v.away = S.away;
    if (u) v.last = { s: u.s, k: u.k, t: u.t, i: u.i, cm: u.cm };   // the newest change, the one that can be taken back
    if (t && teamOf(S, t)) { var q = S.nq[t] || { l: [], on: 0 }; v.my = { t: t, n: S.mn[t] || 0, l: q.l.slice(), on: q.on ? 1 : 0 }; }
    if (v.my || c) v.of = A.offers(S, v.my ? t : null, c); if (c) v.cn = S.mn['*'] || 0;
    return v;
  };
  // (a draft's view is small, 5 KB: nothing is ever left out of it, as the auction's server can do)
  A.haveOf = function () { return null; };
  A.leave = function () { return { left: {}, have: {} }; };
  // an answer from a server, read on the page. The address can come from a link, so the server may be anybody's: outside the
  // free text (which every page escapes) nothing keeps the characters that could turn a name or a number into page code
  var FREE = { x: 1, n: 1, name: 1, why: 1, err: 1, text: 1, team: 1, ht: 1 };
  function defuse(x, k) {
    if (typeof x === 'string') return FREE[k] === 1 ? x : x.replace(/[<>"]/g, '');
    if (Array.isArray(x)) return x.map(function (y) { return defuse(y, ''); });
    if (x && typeof x === 'object') { var o = {}; Object.keys(x).forEach(function (q) { if (q !== '__proto__') o[q.replace(/[<>"]/g, '')] = defuse(x[q], q); }); return o; }
    return x;
  }
  A.fromServer = function (raw) { return defuse(JSON.parse(raw), ''); };
  // the server's own sentences are the auction's: this room says "draft" in them
  // (not inside a file's or folder's name)
  A.say = function (x) { return typeof x !== 'string' ? x : x.replace(/Auction room → Practice & sign in/g, 'Draft room page').replace(/\b([Aa])n auction(?![\w\/-])/g, '$1 draft').replace(/(^|[^\w\/.-])([Aa])uction(?![\w\/-])/g, function (m, b, a) { return b + (a === 'A' ? 'D' : 'd') + 'raft'; }); };

  // ------------------------------------------------------------------ the results and the history as files
  var text = function (x) { x = x == null ? '' : String(x); return /^[=+@\t\r-]./.test(x) && !/^[+-]?[\d.,]+%?$/.test(x) ? "'" + x : x; };
  var cell = function (x) { x = text(x); return /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
  A.toCsv = function (rows) { return rows.map(function (r) { return r.map(cell).join(','); }).join('\n') + '\n'; };
  A.state1 = function (S, i) { var x = S.order[i]; return x.p ? 'picked' : x.x === 2 ? 'given up' : x.x === 1 ? 'skipped, still to pick' : 'open'; };
  A.resultsRows = function (S) {
    return [['Pick', 'Overall', 'Round', 'Team', 'From', 'Player', 'Position', 'Club', 'Status']].concat(S.order.map(function (x, i) {
      var p = S.pool[x.p] || {}; return [A.lab(S, i), i + 1, x.r, nameOf(S, x.t), x.t !== x.f ? nameOf(S, x.f) : '', x.n || '', x.g || '', p.club || p.team || '', A.state1(S, i)];
    }));
  };
  // the picks that are made, as somebody types them in on Fantrax: round, pick in the round, team, player
  A.typeRows = function (S) { var n = {}, L = [['Round', 'Pick', 'Team', 'Player']]; S.order.forEach(function (x) { n[x.r] = (n[x.r] || 0) + 1; if (x.p) L.push([x.r, n[x.r], nameOf(S, x.t), x.n]); }); return L; };
  A.resultsCsv = function (S) { return A.toCsv(A.resultsRows(S)); };
  A.historyCsv = function (S) { return A.toCsv([['Time (UTC)', 'What happened', 'Taken back']].concat(S.log.map(function (e) { return [new Date(e.at).toISOString().slice(0, 19).replace('T', ' '), A.sayLog(S, e), e.u ? 'yes' : '']; }))); };

  // ------------------------------------------------------------------ does it add up? (the server's --verify, and the tests)
  A.audit = function (S) {
    var bad = [], seen = {}, T = {}; S.teams.forEach(function (x) { T[x.t] = 1; });
    S.order.forEach(function (x, i) {
      if (!T[x.t] || !T[x.f]) bad.push(A.lab(S, i) + ' belongs to nobody');
      if (x.p) { if (seen[x.p]) bad.push(x.n + ' was picked twice'); seen[x.p] = 1; if (!own(S.pool, x.p)) bad.push(x.n + ' isn\'t on the list'); if (x.x) bad.push(A.lab(S, i) + ' is made and skipped'); }
    });
    Object.keys(S.nq).forEach(function (t) { if (S.nq[t].l.some(function (k) { return seen[k] || !own(S.pool, k); })) bad.push(nameOf(S, t) + ' has somebody in the queue who has gone'); });
    var kept = {}; (S.of || []).forEach(function (o) {
      if (!alive(o)) return; var y = broken(S, o); if (y) bad.push('an offer is open though ' + A.offerWhy({ st: 'dead', why: y }));
      if (o.st === 'yes') o.g.concat(o.w).forEach(function (p) { if (kept[p.i]) bad.push(p.l + ' is promised twice'); kept[p.i] = 1; });
    });
    var at = A.clockAt(S.order); if (S.status === 'live' ? !S.turn || S.turn.i !== at || S.turn.t !== S.order[at].t : S.turn) bad.push('the clock is on the wrong pick');
    if (S.status === 'live' && S.settings.clock && S.turn && !S.paused && !S.turn.ends && !S.turn.up) bad.push('the clock doesn\'t run');
    for (var i = 1; i < S.log.length; i++) if (S.log[i].s <= S.log[i - 1].s) { bad.push('the history is out of order at ' + S.log[i].s); break; }
    // the board, put together again from the history alone
    var B = {}; S.log.forEach(function (e) { if (e.u) return; if (e.k === 'pick' || e.k === 'swap') B[e.i] = e.p; else if (e.k === 'clear') delete B[e.i]; });
    if (S.log.length < LOG_MAX) S.order.forEach(function (x, j) { if ((x.p || '') !== (B[j] || '')) bad.push(A.lab(S, j) + ' isn\'t what the history says'); });
    return bad;
  };

  // ------------------------------------------------------------------ the computer's teams (practice, and a test on the server)
  // one of the best few left on the public ranking, most often the first. r: a number from 0 to 1
  A.botPick = function (S, r) { var L = A.left(S), k = Math.min(L.length - 1, 7, Math.floor(-Math.log(1 - Math.min(0.999, r)) * 1.3)); return L[k] || null; };
  function hash01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
  // at most one move; doIt(team, move) makes it and answers whether it counted. To an offer they say no, always: they have no idea what a pick is
  // to them, and the page says so before one is sent
  A.botStep = function (S, now, teams, mem, doIt) {
    var O = (S.of || []).filter(function (o) { return o.st === 'open' && teams.indexOf(o.z) >= 0 && now - o.at >= AUTO_MS; })[0]; if (O && doIt(O.z, { type: 'offer.no', id: O.id })) return true;
    var T = S.turn; if (S.status !== 'live' || S.paused || !T || teams.indexOf(T.t) < 0) return false;
    var seed = S.id + S.created + '.' + T.i + T.t, wait = S.settings.botSecs * 1000 * (0.6 + 0.8 * hash01(seed + 'w')); if (S.turn.ends) wait = Math.min(wait, (T.ends - T.at) / 2);
    if (now - T.at < wait) return false;
    var p = A.botPick(S, hash01(seed)); return !!p && !!doIt(T.t, { type: 'pick', i: T.i, pid: p.id });
  };
  return A;
});
