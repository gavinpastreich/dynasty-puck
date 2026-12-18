/* Dynasty Puck auction room: the rules engine, shared by the room's server (tools/auction-server/server.js) and the page
   (assets/js/pages-auctionroom.js, which also runs it on its own for the practice room).

   One auction is one state object S. Everything that happens to it is a record {at, by: {t, c}, a: {type, ...}} given to
   DPA.apply, or the clock (DPA.tick). Both are deterministic: the same records at the same times give the same state, so
   the server can replay its record file to check its saved state, and nothing here reads the clock or Math.random.

   Money is in whole hundredths of $1M ($0.01M = $10,000): $1.0M is 100, a $0.1M step is 10. Times are milliseconds.

   The rules, as CouchManagers runs a slow auction, with the league's own on top:
   - A team nominates a player with an opening bid (tokens: each team holds a number of nominations, one comes back when
     a lot closes, to its nominator or its winner; or turns: the teams nominate in order, as on a live auction night).
   - Each lot has a clock (the original time limit). A new high bid sets it back to at least the extension time.
   - A max bid bids for its team only as far as it must, one step over the next best, like a proxy bid on an auction
     site. Of two equal maxes the earlier one leads. Max bids are private to their team (the commissioner can't see them).
   - A team can bid only what its budget allows while keeping the minimum bid for every other open roster spot.
   - Overnight pause ("sleep"): the clocks stop between two times of day; bids overnight can be allowed or not.
   - Bid rules set before the auction (and lockable once it starts): the minimum bid, the step (one step, or bigger steps
     from a price up), bids in whole units, the most anyone can bid on one player.
   - The cap: with a cap number per season and each team's committed salaries, a team's budget is its cap space for the
     first season; later seasons are checked against the contracts it wins (warned, or refused when futureCap = 'block').
   - The winning bid sets the contract's term (the league's bands). The team holding the hometown discount on a player
     pays less than its bid (10%, never under the league minimum); the bid still sets the term.
   - The commissioner can change any setting at any time, pause, undo a lot's last bid, take a lot down, give a sale back
     (to the pool, or reopen the bidding), sell a player directly, change budgets, spots and nominations, bid or
     nominate for a team, and edit the player pool. Every one of those is in the public history. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DPA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var A = {};
  A.FORMAT = 1;
  var LOG_MAX = 50000, UNDO_KEEP = 12;

  // ------------------------------------------------------------------ settings
  A.defaults = function () {
    return {
      name: 'Dynasty Puck free-agent auction',
      firstSeason: '2027-28',      // the season the auction's contracts start
      minBid: 100,                 // opening bid at least $1.0M
      step: 10,                    // each bid at least $0.1M over the last
      openSecs: 86400,             // the original time limit: 24 hours
      extSecs: 43200,              // a new high bid leaves at least 12 hours on the clock
      sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' },   // clocks stop 12:00-8:00 AM Eastern
      sleepBids: true,             // bids still taken overnight (the clock waits for morning)
      nomMode: 'tokens',           // 'tokens' (slow auction) or 'turns' (live night)
      nomPerTeam: 2,               // tokens: nominations each team holds at the start
      tokenTo: 'nominator',        // tokens: a closed lot gives one back to its 'nominator' or its 'winner'
      maxLots: 0,                  // most players up at once (0 = no limit)
      nomSecs: 0,                  // turns: time to nominate before the turn passes (0 = no limit)
      reserve: true,               // a team's max bid keeps the minimum bid for each of its other open spots
      htdPct: 10,                  // hometown discount, percent off the winning bid
      minSalary: 100,              // the discount never takes a salary under this
      bands: [[100, 290, 1], [300, 440, 2], [450, 740, 3], [750, 990, 4], [1000, 1390, 5], [1400, null, 6]],
      startAt: 0,                  // when nominations open on their own (0 = when the commissioner starts it)
      stepTiers: [],               // bigger steps from a price up: [[from, step], ...] (e.g. [[500, 25]]: $0.25M from $5.0M)
      unit: 1,                     // bids in whole multiples of this ($0.01M = any amount)
      maxBid: 0,                   // the most anyone can bid on one player (0 = no limit)
      lockRules: false,            // once the auction starts, settings change only with "anyway" (and the log says so)
      caps: [],                    // the salary cap for each season from firstSeason on; empty = budgets typed in directly
      futureCap: 'warn'            // later seasons over the cap: 'off', 'warn' (the room says so) or 'block' (refused)
    };
  };
  var TZ_OK = {};
  function tzOk(tz) {
    if (TZ_OK[tz] !== undefined) return TZ_OK[tz];
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); TZ_OK[tz] = true; } catch (e) { TZ_OK[tz] = false; }
    return TZ_OK[tz];
  }
  var isInt = function (x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; };
  function intIn(x, lo, hi) { return isInt(x) && x >= lo && x <= hi; }
  function str(x, n) { return typeof x === 'string' && x.length <= n; }
  // a settings change from the commissioner (or the setup): returns {set} with only the valid keys applied to a copy
  // of `old`, or {err} naming the first bad value
  A.cleanSettings = function (patch, old) {
    var s = JSON.parse(JSON.stringify(old || A.defaults())), p = patch || {}, k;
    var ints = { minBid: [1, 100000], step: [1, 10000], openSecs: [10, 30 * 86400], extSecs: [0, 30 * 86400], nomPerTeam: [0, 50], maxLots: [0, 500],
      nomSecs: [0, 30 * 86400], htdPct: [0, 100], minSalary: [0, 100000] };
    for (k in p) {
      if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
      var v = p[k];
      if (ints[k]) { if (!intIn(v, ints[k][0], ints[k][1])) return { err: 'Setting ' + k + ' must be a whole number from ' + ints[k][0] + ' to ' + ints[k][1] }; s[k] = v; }
      else if (k === 'name') { if (!str(v, 80) || !v.trim()) return { err: 'The auction needs a name (up to 80 characters)' }; s.name = v.trim(); }
      else if (k === 'firstSeason') { if (!/^\d{4}-\d{2}$/.test(String(v))) return { err: 'First season looks like 2027-28' }; s.firstSeason = v; }
      else if (k === 'sleepBids' || k === 'reserve' || k === 'lockRules') s[k] = !!v;
      else if (k === 'unit') { if (!intIn(v, 1, 10000)) return { err: 'Bids in units of $0.01M to $100M' }; s.unit = v; }
      else if (k === 'maxBid') { if (!intIn(v, 0, 1e6)) return { err: 'The most anyone can bid is $0 (no limit) to $10,000M' }; s.maxBid = v; }
      else if (k === 'futureCap') { if (v !== 'off' && v !== 'warn' && v !== 'block') return { err: 'Later seasons over the cap: off, warn or block' }; s.futureCap = v; }
      else if (k === 'stepTiers') {
        if (!Array.isArray(v) || v.length > 10) return { err: 'Bigger steps: up to 10 rows' };
        var lf = 0, st = [];
        for (var j = 0; j < v.length; j++) {
          var r = v[j];
          if (!Array.isArray(r) || !intIn(r[0], 1, 1e6) || !intIn(r[1], 1, 10000)) return { err: 'Bigger steps row ' + (j + 1) + ' is not [from, step]' };
          if (r[0] <= lf) return { err: 'Bigger steps go up in order of price' };
          lf = r[0]; st.push([r[0], r[1]]);
        }
        s.stepTiers = st;
      } else if (k === 'caps') {
        if (!Array.isArray(v) || v.length > 15) return { err: 'Caps: up to 15 seasons' };
        for (var c = 0; c < v.length; c++) if (!intIn(v[c], 0, 1e6)) return { err: 'The cap for season ' + (c + 1) + ' is not an amount' };
        s.caps = v.slice();
      }
      else if (k === 'nomMode') { if (v !== 'tokens' && v !== 'turns') return { err: 'Nominations are by tokens or turns' }; s.nomMode = v; }
      else if (k === 'tokenTo') { if (v !== 'nominator' && v !== 'winner') return { err: 'A closed lot gives its nomination back to the nominator or the winner' }; s.tokenTo = v; }
      else if (k === 'startAt') { if (!(v === 0 || intIn(v, 1e12, 1e13))) return { err: 'Start time is not a time' }; s.startAt = v; }
      else if (k === 'sleep') {
        if (!v || typeof v !== 'object') return { err: 'Overnight pause settings are missing' };
        var sl = { on: !!v.on, from: v.from, to: v.to, tz: v.tz || s.sleep.tz };
        if (!intIn(sl.from, 0, 1439) || !intIn(sl.to, 0, 1439)) return { err: 'Overnight pause times are minutes after midnight (0-1439)' };
        if (!str(sl.tz, 60) || !tzOk(sl.tz)) return { err: 'Unknown time zone: ' + sl.tz };
        s.sleep = sl;
      } else if (k === 'bands') {
        if (!Array.isArray(v) || !v.length || v.length > 20) return { err: 'Contract bands: 1 to 20 rows' };
        var last = -1, out = [];
        for (var i = 0; i < v.length; i++) {
          var b = v[i];
          if (!Array.isArray(b) || !intIn(b[0], 0, 1e6) || !(b[1] === null || intIn(b[1], b[0], 1e6)) || !intIn(b[2], 1, 15)) return { err: 'Contract band ' + (i + 1) + ' is not [from, to or empty, years]' };
          if (b[0] <= last) return { err: 'Contract bands go up in order' };
          if (b[1] === null && i < v.length - 1) return { err: 'Only the last contract band can be open-ended' };
          last = b[1] === null ? 1e9 : b[1]; out.push([b[0], b[1], b[2]]);
        }
        s.bands = out;
      }
      // unknown keys are ignored
    }
    if (s.step < 1) s.step = 1;
    // every amount the rules make has to be a whole number of units, or no bid could ever meet them
    var u = s.unit || 1, bad = [['minimum bid', s.minBid], ['step', s.step]].concat((s.stepTiers || []).map(function (r) { return ['step from ' + A.fmtM(r[0]), r[1]]; }), (s.stepTiers || []).map(function (r) { return ['bigger steps start', r[0]]; }), s.maxBid ? [['most anyone can bid', s.maxBid]] : [])
      .filter(function (x) { return x[1] % u; })[0];
    if (bad) return { err: 'With bids in units of ' + A.fmtM(u) + ', the ' + bad[0] + ' (' + A.fmtM(bad[1]) + ') has to be a whole number of units' };
    if (s.maxBid && s.maxBid < s.minBid) return { err: 'The most anyone can bid is under the minimum bid' };
    return { set: s };
  };

  // ------------------------------------------------------------------ time of day (the overnight pause)
  var FMT = {};
  function localMin(ms, tz) {
    var f = FMT[tz] || (FMT[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
    var h = 0, m = 0;
    f.formatToParts(new Date(ms)).forEach(function (x) { if (x.type === 'hour') h = +x.value; else if (x.type === 'minute') m = +x.value; });
    return (h % 24) * 60 + m;
  }
  A.localMin = localMin;
  function sleepOn(set) { var sl = set.sleep; return !!(sl && sl.on && sl.from !== sl.to); }
  A.asleep = function (set, ms) {
    if (!sleepOn(set)) return false;
    var sl = set.sleep, m = localMin(ms, sl.tz);
    return sl.from < sl.to ? m >= sl.from && m < sl.to : m >= sl.from || m < sl.to;
  };
  // the first whole minute at or after ms whose local time of day is `target` minutes after midnight (across a
  // daylight-saving change too: the guess is moved an hour either way until the local time matches)
  function nextAt(ms, target, tz) {
    var m = localMin(ms, tz), d = (target - m + 1440) % 1440, c = ms - (ms % 60000) + d * 60000;
    if (c < ms) c += 1440 * 60000;
    if (localMin(c, tz) !== target) {
      var tries = [c - 3600000, c + 3600000, c - 7200000, c + 7200000];
      for (var i = 0; i < tries.length; i++) if (tries[i] >= ms && localMin(tries[i], tz) === target) return tries[i];
    }
    return c;
  }
  // when the clocks next run again (ms itself if they're running)
  A.wakeAt = function (set, ms) { return A.asleep(set, ms) ? nextAt(ms, set.sleep.to, set.sleep.tz) : ms; };
  A.sleepAt = function (set, ms) { return sleepOn(set) ? nextAt(ms, set.sleep.from, set.sleep.tz) : 0; };
  // ms of clock time from t: the instant the clock reaches it, skipping the overnight pauses
  A.addAwake = function (set, t, ms) {
    if (!sleepOn(set) || ms <= 0) return t + Math.max(0, ms);
    var sl = set.sleep;
    for (var guard = 0; guard < 2000; guard++) {
      if (A.asleep(set, t)) { t = nextAt(t, sl.to, sl.tz); continue; }
      var s = nextAt(t, sl.from, sl.tz);
      if (s <= t) s = t + 60000;
      if (t + ms <= s) return t + ms;
      ms -= s - t; t = s;
    }
    return t + ms;
  };
  // clock time between a and b (the overnight pauses left out)
  A.awakeBetween = function (set, a, b) {
    if (b <= a) return 0;
    if (!sleepOn(set)) return b - a;
    var sl = set.sleep, t = a, tot = 0;
    for (var guard = 0; guard < 4000 && t < b; guard++) {
      if (A.asleep(set, t)) { t = Math.min(b, nextAt(t, sl.to, sl.tz)); continue; }
      var s = nextAt(t, sl.from, sl.tz); if (s <= t) s = t + 60000;
      var e = Math.min(b, s); tot += e - t; t = e;
    }
    return tot;
  };

  // ------------------------------------------------------------------ setup
  var ID_RE = /^[A-Za-z0-9_.*-]{1,40}$/, TEAM_RE = /^[A-Za-z0-9_.-]{1,20}$/;
  function cleanPlayer(x, teams) {
    if (!x || typeof x !== 'object') return { err: 'A player entry is not an object' };
    var id = String(x.id == null ? '' : x.id);
    if (!ID_RE.test(id)) return { err: 'Player id "' + id.slice(0, 40) + '" can only use letters, digits and . _ - *' };
    if (!str(x.n, 60) || !String(x.n).trim()) return { err: 'Player ' + id + ' needs a name (up to 60 characters)' };
    var p = { id: id, n: String(x.n).trim(), pos: str(x.pos, 12) ? x.pos : '', nhl: str(x.nhl, 12) ? x.nhl : '' };
    if (isInt(x.age) && x.age > 0 && x.age < 60) p.age = x.age;
    if (isInt(x.v) && x.v >= 0 && x.v < 1e6) p.v = x.v;               // a price hint ($0.01M), shown as "model"
    if (str(x.note, 120) && x.note) p.note = x.note;
    if (x.htd != null && x.htd !== '') { if (!teams[x.htd]) return { err: 'Player ' + p.n + ': hometown team ' + x.htd + ' is not in the auction' }; p.htd = x.htd; }
    if (str(x.from, 20) && x.from) p.from = x.from;                     // his last fantasy team, for reference
    return { p: p };
  }
  // setup = {id, settings, teams: [{t, name, abbr, color, budget, spots}], pool: [player], order?}
  A.create = function (setup, at) {
    if (!setup || typeof setup !== 'object') throw new Error('No auction to set up');
    var cs = A.cleanSettings(setup.settings || {}, A.defaults()); if (cs.err) throw new Error(cs.err);
    if (!Array.isArray(setup.teams) || setup.teams.length < 2 || setup.teams.length > 40) throw new Error('An auction needs 2 to 40 teams');
    var teams = [], have = {};
    setup.teams.forEach(function (x) {
      if (!x || !TEAM_RE.test(String(x.t))) throw new Error('Team code "' + String(x && x.t).slice(0, 20) + '" can only use letters, digits and . _ -');
      if (have[x.t]) throw new Error('Team ' + x.t + ' is listed twice');
      if (!intIn(x.budget, -1e6, 1e6)) throw new Error('Team ' + x.t + ': budget must be a whole number of $0.01M');
      if (!intIn(x.spots, 0, 99)) throw new Error('Team ' + x.t + ': open spots must be 0 to 99');
      have[x.t] = 1;
      var tm = { t: x.t, name: str(x.name, 60) && x.name ? x.name : x.t, abbr: str(x.abbr, 4) && x.abbr ? x.abbr : String(x.t).slice(0, 3).toUpperCase(),
        color: /^#[0-9a-fA-F]{6}$/.test(x.color || '') ? x.color : '#555555', budget: x.budget, spots: x.spots };
      if (x.cap != null) { var cc = cleanCap(x.cap); if (cc.err) throw new Error('Team ' + x.t + ': ' + cc.err); tm.cap = cc.cap; }
      teams.push(tm);
    });
    if (!Array.isArray(setup.pool) || setup.pool.length > 6000) throw new Error('The player pool is a list of up to 6,000 players');
    var pool = {};
    setup.pool.forEach(function (x) { var c = cleanPlayer(x, have); if (c.err) throw new Error(c.err); if (pool[c.p.id]) throw new Error('Player ' + c.p.id + ' is in the pool twice'); pool[c.p.id] = c.p; });
    var order = Array.isArray(setup.order) && setup.order.length === teams.length && setup.order.every(function (t) { return have[t]; }) && new Set(setup.order).size === teams.length ? setup.order.slice() : teams.map(function (x) { return x.t; });
    var S = { fmt: A.FORMAT, id: str(setup.id, 40) && setup.id ? setup.id : 'auction', v: 1, seq: 0, created: at, status: 'setup', settings: cs.set,
      teams: teams, order: order, pool: pool, pv: 1, lots: [], done: [], maxes: {}, tok: {}, turn: null, paused: null, nl: 0, ng: 0, log: [] };
    teams.forEach(function (x) { S.maxes[x.t] = {}; S.tok[x.t] = 0; });
    recap(S);
    logE(S, at, { k: 'setup', x: teams.length + ' teams, ' + setup.pool.length + ' players in the pool' });
    if (S.settings.startAt) logE(S, at, { k: 'note', x: 'Scheduled to open ' + new Date(S.settings.startAt).toISOString() });
    return S;
  };

  // a team's cap sheet: com = what it has committed for each season from firstSeason on (salaries, dead cap), adj = cap
  // moved by trades and the commissioner's adjustments (+ more room), sheet = the players behind com (for the page)
  function cleanCap(c) {
    if (!c || typeof c !== 'object') return { err: 'cap sheet is not an object' };
    var arr = function (a, nm) {
      if (a == null) return [];
      if (!Array.isArray(a) || a.length > 15) return nm + ': up to 15 seasons';
      for (var i = 0; i < a.length; i++) if (!intIn(a[i], -1e6, 1e6)) return nm + ' for season ' + (i + 1) + ' is not an amount';
      return a.slice();
    };
    var com = arr(c.com, 'committed'), adj = arr(c.adj, 'adjustment');
    if (typeof com === 'string') return { err: com };
    if (typeof adj === 'string') return { err: adj };
    var out = { com: com, adj: adj };
    if (c.sheet != null) {
      if (!Array.isArray(c.sheet) || c.sheet.length > 120) return { err: 'cap sheet: up to 120 players' };
      out.sheet = [];
      for (var j = 0; j < c.sheet.length; j++) {
        var r = c.sheet[j];
        if (!r || !str(r.n, 60) || !Array.isArray(r.c) || r.c.length > 15 || !r.c.every(function (x) { return x === null || intIn(x, 0, 1e6); })) return { err: 'cap sheet row ' + (j + 1) + ' is not {n, c: [amounts]}' };
        var row = { n: r.n, c: r.c.slice() };
        if (str(r.pos, 12) && r.pos) row.pos = r.pos;
        if (str(r.ct, 20) && r.ct) row.ct = r.ct;
        if (r.est) row.est = 1;
        out.sheet.push(row);
      }
      if (c.dead != null) { var dd = arr(c.dead, 'dead cap'); if (typeof dd === 'string') return { err: dd }; out.dead = dd; }
    }
    return { cap: out };
  }
  // budgets follow the cap: cap + adjustments - committed, for the first season (teams without a cap sheet keep theirs)
  function recap(S) {
    var caps = S.settings.caps || [];
    if (!caps.length) return;
    S.teams.forEach(function (x) { if (x.cap) x.budget = caps[0] + (x.cap.adj[0] || 0) - (x.cap.com[0] || 0); });
  }
  A.capsOn = function (S) { return !!(S.settings.caps && S.settings.caps.length); };
  // the step over a bid: the base step, or a bigger one from a price up
  A.stepAt = function (set, bid) { var s = set.step; (set.stepTiers || []).forEach(function (r) { if (bid >= r[0]) s = r[1]; }); return s; };
  A.nextBid = function (S, L) { return L.bid + A.stepAt(S.settings, L.bid); };
  // ------------------------------------------------------------------ reading the state
  function teamOf(S, t) { for (var i = 0; i < S.teams.length; i++) if (S.teams[i].t === t) return S.teams[i]; return null; }
  A.team = teamOf;
  function lotOf(S, id) { for (var i = 0; i < S.lots.length; i++) if (S.lots[i].id === id) return S.lots[i]; return null; }
  function openLotOfPid(S, pid) { for (var i = 0; i < S.lots.length; i++) if (S.lots[i].pid === pid) return S.lots[i]; return null; }
  function soldOf(S, pid) { for (var i = 0; i < S.done.length; i++) if (S.done[i].pid === pid && !S.done[i].ret) return S.done[i]; return null; }
  A.lot = lotOf; A.openLot = openLotOfPid; A.sale = soldOf;
  A.term = function (S, bid) { var b = S.settings.bands, y = 1; for (var i = 0; i < b.length; i++) if (bid >= b[i][0]) y = b[i][2]; return y; };
  A.htdTeam = function (S, pid) { var p = S.pool[pid]; return p && p.htd ? p.htd : null; };
  // what the winning team pays: the bid, less the hometown discount for the team holding it (never under the minimum)
  A.payFor = function (S, t, pid, bid) {
    if (!t || A.htdTeam(S, pid) !== t || !S.settings.htdPct) return bid;
    var v = Math.round(bid * (100 - S.settings.htdPct) / 100);
    return bid >= S.settings.minSalary ? Math.max(S.settings.minSalary, v) : v;
  };
  A.thru = function (S, term) { var y = +String(S.settings.firstSeason).slice(0, 4) + term - 1; return y + '-' + String(y + 1).slice(2); };
  A.season = function (S, k) { return A.thru(S, k + 1); };
  // cap room in season k (0 = the first) after what team t has committed, won and leads; null without a cap for it.
  // skipLot: leave that lot out (the team's own lot when it bids on it again)
  A.seasonRoom = function (S, t, k, skipLot) {
    var tm = teamOf(S, t), caps = S.settings.caps || [];
    if (!tm || !tm.cap || caps[k] == null || !caps.length) return null;
    var r = caps[k] + (tm.cap.adj[k] || 0) - (tm.cap.com[k] || 0);
    S.done.forEach(function (d) { if (d.by === t && !d.ret && !d.void && d.term > k) r -= d.pay; });
    S.lots.forEach(function (l) { if (l.by === t && l !== skipLot && A.term(S, l.bid) > k) r -= A.payFor(S, t, l.pid, l.bid); });
    return r;
  };
  // the later seasons team t is already over the cap in (what it won and leads): [k]
  A.futureOver = function (S, t) {
    var out = [], n = (S.settings.caps || []).length;
    for (var k = 1; k < n; k++) { var r = A.seasonRoom(S, t, k); if (r != null && r < 0) out.push(k); }
    return out;
  };
  // the teams over their budget (first season) or, with futureCap = 'block', over a later season's cap
  function overTeams(S) {
    return S.teams.filter(function (x) {
      var r = A.room(S, x.t);
      return (r.money < 0 && x.budget >= 0) || (S.settings.futureCap === 'block' && A.futureOver(S, x.t).length);
    }).map(function (x) { return x.t; });
  }
  // later seasons a winning bid of `bid` would put team t over the cap: [{k, season, room, pay, over}]
  A.futureShort = function (S, t, pid, bid) {
    var caps = S.settings.caps || [], term = A.term(S, bid), pay = A.payFor(S, t, pid, bid), lot = openLotOfPid(S, pid), out = [];
    for (var k = 1; k < term && k < caps.length; k++) {
      var room = A.seasonRoom(S, t, k, lot && lot.by === t ? lot : null);
      if (room != null && pay > room) out.push({ k: k, season: A.season(S, k), room: room, pay: pay, over: pay - room });
    }
    return out;
  };
  // a team's money and spots: sold (won, paid), leading (open lots it leads, at what they'd pay), what is left
  A.room = function (S, t, skipLot) {
    var tm = teamOf(S, t), won = 0, paid = 0, leads = 0, lead = 0;
    if (!tm) return null;
    S.done.forEach(function (d) { if (d.by === t && !d.ret && !d.void) { won++; paid += d.pay; } });
    S.lots.forEach(function (l) { if (l.by === t && l !== skipLot) { leads++; lead += A.payFor(S, t, l.pid, l.bid); } });
    return { won: won, paid: paid, leads: leads, lead: lead, money: tm.budget - paid - lead, spotsLeft: tm.spots - won - leads };
  };
  // the most team t can bid on player pid right now (bid terms): money left, less the minimum bid for every other open
  // spot, with the player's own lot freed if t leads it; a hometown-discount team can bid up to what it can pay
  A.capFor = function (S, t, pid) { return capInfo(S, t, pid).cap; };
  // the most team t can bid on pid and what limits it: 'spots', 'money' (first-season budget, keeping the reserve),
  // 'max' (the most anyone can bid), 'future' (a later season's cap, futureCap = 'block')
  function capInfo(S, t, pid) {
    var set = S.settings, lot = openLotOfPid(S, pid), r = A.room(S, t, lot && lot.by === t ? lot : null), u = set.unit || 1;
    if (!r) return { cap: 0, why: 'team' };
    if (r.spotsLeft < 1) return { cap: 0, why: 'spots' };
    var room = r.money - (set.reserve ? (r.spotsLeft - 1) * set.minBid : 0);
    if (room <= 0) return { cap: 0, why: 'money' };
    var b = room;
    if (pid && A.htdTeam(S, pid) === t && set.htdPct) {
      // the highest bid whose discounted pay fits (pay is rounded to $0.01M, so look a little above the plain division)
      b = Math.floor(room * 100 / (100 - Math.min(99, set.htdPct))) + 3;
      while (b > 0 && A.payFor(S, t, pid, b) > room) b--;
      b = Math.max(room, b);
    }
    var why = 'money';
    if (set.maxBid && b > set.maxBid) { b = set.maxBid; why = 'max'; }
    b -= b % u;
    if (set.futureCap === 'block' && A.capsOn(S) && b > 0 && A.futureShort(S, t, pid, b).length) {
      // the highest bid whose contract fits every later season it runs into (fewer years and less pay only help)
      var lo = 0, hi = b;
      while (lo < hi) { var mid = Math.ceil((lo + hi) / 2); if (A.futureShort(S, t, pid, mid).length) hi = mid - 1; else lo = mid; }
      b = lo - lo % u; why = 'future';
    }
    return { cap: Math.max(0, b), why: why };
  }
  A.capInfo = capInfo;
  A.myMax = function (S, t, pid) { var m = (S.maxes[t] || {})[pid]; return m ? m.a : 0; };
  A.available = function (S, pid) { var p = S.pool[pid]; return !!p && !p.out && !openLotOfPid(S, pid) && !soldOf(S, pid); };
  A.openBy = function (S, t) { return S.lots.filter(function (l) { return l.nomBy === t; }).length; };
  // can this team put a player up now? '' or the reason in words
  A.canNominate = function (S, t, at) {
    var set = S.settings;
    if (S.status === 'setup') return set.startAt ? 'Nominations open ' + new Date(set.startAt).toUTCString() : 'The auction hasn\'t started';
    if (S.status === 'done') return 'The auction is over';
    if (S.paused) return 'The commissioner has paused the auction';
    if (!set.sleepBids && A.asleep(set, at)) return 'The room is closed overnight';
    if (set.maxLots && S.lots.length >= set.maxLots) return 'The board is full (' + set.maxLots + ' players up at once): wait for a lot to close';
    var r = A.room(S, t);
    if (!r) return 'No such team';
    if (r.spotsLeft < 1) return 'No open roster spots left (counting the lots you lead)';
    if (A.capFor(S, t, '') < set.minBid) return 'Not enough budget left to open a bid at the minimum';
    if (set.nomMode === 'turns') { var cur = S.turn && S.order[S.turn.i]; if (cur !== t) return cur ? 'It\'s ' + nameOf(S, cur) + '\'s turn to nominate' : 'Nobody is on the clock to nominate'; }
    else if ((S.tok[t] || 0) < 1) return 'No nominations left: one comes back when a lot ' + (set.tokenTo === 'winner' ? 'you win' : 'you nominated') + ' closes';
    return '';
  };
  function nameOf(S, t) { var x = teamOf(S, t); return x ? x.name : t; }
  A.name = nameOf;

  // ------------------------------------------------------------------ the log (public: every bid, sale and change)
  function logE(S, at, e) {
    e.s = ++S.seq; e.at = at;
    S.log.push(e);
    if (S.log.length > LOG_MAX) S.log.splice(0, S.log.length - LOG_MAX);
    return e;
  }
  // a client keeping its own copy of the log: mark the entries an undo or a take-down struck out
  A.markUndone = function (log, e) { if (!e.us || !e.us.length) return; var set = {}; e.us.forEach(function (s) { set[s] = 1; }); log.forEach(function (x) { if (set[x.s]) x.u = 1; }); };
  A.logAfter = function (S, seq, max) {
    var L = S.log, lo = 0, hi = L.length;   // binary search: the log is in seq order
    while (lo < hi) { var mid = (lo + hi) >> 1; if (L[mid].s <= seq) lo = mid + 1; else hi = mid; }
    return L.slice(lo, lo + (max || 5000));
  };

  // ------------------------------------------------------------------ bidding: undo points and the proxy (max) bids
  function cpMaxes(S, pid) { var o = {}; S.teams.forEach(function (x) { var m = S.maxes[x.t][pid]; o[x.t] = m ? { a: m.a, at: m.at } : null; }); return o; }
  var sameMax = function (x, y) { return (!x && !y) || (!!x && !!y && x.a === y.a && x.at === y.at); };
  // before group g first changes lot L: what to put back if the commissioner undoes it
  function touch(S, L, g) {
    L._u = L._u || [];
    var top = L._u[L._u.length - 1];
    if (top && top.g === g) return;
    L._u.push({ g: g, bid: L.bid, by: L.by, ends: L.ends, n: L.n, leadAt: L.leadAt, pre: cpMaxes(S, L.pid), post: null });
    if (L._u.length > UNDO_KEEP) L._u.shift();
  }
  function sealGroup(S, g) { S.lots.forEach(function (L) { var top = L._u && L._u[L._u.length - 1]; if (top && top.g === g && !top.post) top.post = cpMaxes(S, L.pid); }); }
  function setMax(S, t, pid, a, at) {
    var cur = S.maxes[t][pid];
    if (!a) { delete S.maxes[t][pid]; return; }
    if (!cur || cur.a !== a) S.maxes[t][pid] = { a: a, at: at };
  }
  function bump(S, L, at) { L.ends = Math.max(L.ends, A.addAwake(S.settings, at, S.settings.extSecs * 1000)); }
  // the teams that could lead lot L, best first: each one's max (the leader's own bid counts as one) held to what it can
  // afford, of equal ones the earlier
  function cands(S, L) {
    var out = [];
    S.teams.forEach(function (x, i) {
      var t = x.t, m = S.maxes[t][L.pid], a = m ? m.a : 0, mt = m ? m.at : 0;
      if (t === L.by && a < L.bid) { a = L.bid; mt = L.leadAt; }
      if (!a) return;
      var eff = Math.min(a, A.capFor(S, t, L.pid));
      if (t === L.by) eff = Math.max(eff, L.bid);
      else if (eff < L.bid) return;
      out.push({ t: t, eff: eff, at: mt, i: i });
    });
    out.sort(function (x, y) { return y.eff - x.eff || x.at - y.at || x.i - y.i; });
    return out;
  }
  function bidLog(S, L, at, t, a, k, g, cm) { L.n = (L.n || 0) + 1; var e = { k: k, t: t, p: L.pid, l: L.id, a: a, g: g }; if (cm) e.cm = 1; logE(S, at, e); }
  // settle one lot against the standing max bids; true if it moved
  function resolve(S, L, at, g) {
    var c = cands(S, L), st = function (b) { return A.stepAt(S.settings, b); };
    if (!c.length) return false;
    var W = c[0], s2 = c[1];
    if (W.t === L.by) {
      if (!s2 || s2.eff <= L.bid) return false;
      touch(S, L, g);
      var p = s2.eff === W.eff ? W.eff : Math.min(W.eff, s2.eff + st(s2.eff));
      bidLog(S, L, at, s2.t, s2.eff, 'auto', g);
      if (p > s2.eff || W.t !== s2.t) bidLog(S, L, at, W.t, p, 'auto', g);
      L.bid = p; bump(S, L, at);
      return true;
    }
    touch(S, L, g);
    var old = L.bid, p2 = s2 && s2.eff === W.eff ? W.eff : Math.min(W.eff, Math.max(old + st(old), s2 ? s2.eff + st(s2.eff) : 0));
    if (s2 && s2.eff > old) bidLog(S, L, at, s2.t, s2.eff, 'auto', g);
    bidLog(S, L, at, W.t, p2, 'auto', g);
    L.by = W.t; L.bid = p2; L.leadAt = at; bump(S, L, at);
    return true;
  }
  // every open lot, most urgent first, until nothing moves (a team outbid on one lot may have room for its max on another)
  function resolveAll(S, at, g) {
    if (S.status !== 'live' || S.paused) return;
    if (!S.settings.sleepBids && A.asleep(S.settings, at)) return;
    for (var pass = 0; pass < 200; pass++) {
      var moved = false, lots = S.lots.slice().sort(function (x, y) { return x.ends - y.ends || (x.id < y.id ? -1 : 1); });
      for (var i = 0; i < lots.length; i++) if (resolve(S, lots[i], at, g)) moved = true;
      if (!moved) return;
    }
  }

  // ------------------------------------------------------------------ the clock
  function startAuction(S, at, by) {
    S.status = 'live';
    S.teams.forEach(function (x) { S.tok[x.t] = S.settings.nomPerTeam; });
    S.turn = null;
    logE(S, at, { k: 'start', x: by ? 'started by the commissioner' : 'opened on schedule', cm: by ? 1 : undefined });
    if (S.settings.nomMode === 'turns') nextTurn(S, at, -1);
  }
  // turns: the next team (after index i) that can nominate; null when nobody can
  function canTurn(S, t) { var r = A.room(S, t); return r && r.spotsLeft >= 1 && A.capFor(S, t, '') >= S.settings.minBid; }
  function nextTurn(S, at, from) {
    var n = S.order.length;
    for (var k = 1; k <= n; k++) {
      var i = ((from + k) % n + n) % n, t = S.order[i];
      if (canTurn(S, t)) { S.turn = { i: i, ends: 0 }; armTurn(S, at); logE(S, at, { k: 'turn', t: t }); return; }
    }
    S.turn = null;
  }
  function armTurn(S, at) {
    if (!S.turn) return;
    var full = S.settings.maxLots && S.lots.length >= S.settings.maxLots;
    S.turn.ends = S.settings.nomSecs && !full && !S.paused ? A.addAwake(S.settings, at, S.settings.nomSecs * 1000) : 0;
  }
  function closeLot(S, L, at) {
    S.lots.splice(S.lots.indexOf(L), 1);
    var pay = A.payFor(S, L.by, L.pid, L.bid), term = A.term(S, L.bid);
    var d = { id: L.id, pid: L.pid, nomBy: L.nomBy, at: L.at, by: L.by, bid: L.bid, pay: pay, term: term, htd: pay !== L.bid ? 1 : 0, soldAt: at, n: L.n, ends: L.ends, leadAt: L.leadAt };
    S.done.push(d);
    logE(S, at, { k: 'sold', t: L.by, p: L.pid, l: L.id, a: L.bid, pay: pay, term: term });
    S.teams.forEach(function (x) { delete S.maxes[x.t][L.pid]; });
    // a closed lot gives a nomination back (to its nominator or its winner); the sale notes whose it was, so a reopen
    // takes back exactly that one. A lot reopened from a sale the commissioner entered was never nominated: none
    if (L.noTok) d.noTok = 1;
    else if (S.settings.nomMode === 'tokens') { var to = S.settings.tokenTo === 'winner' ? L.by : L.nomBy; d.tok = ''; if (teamOf(S, to)) { S.tok[to] = (S.tok[to] || 0) + 1; d.tok = to; } }
    return d;
  }
  // the clock moves: a scheduled start, lots whose time is up, a turn that ran out. true if anything changed
  A.tick = function (S, at) {
    var changed = false;
    if (S.status === 'setup' && S.settings.startAt && at >= S.settings.startAt && !S.paused) { startAuction(S, at, null); changed = true; }
    if (S.status !== 'live' || S.paused) return changed;
    var due = S.lots.filter(function (l) { return l.ends <= at; }).sort(function (x, y) { return x.ends - y.ends || (x.id < y.id ? -1 : 1); });
    due.forEach(function (L) { closeLot(S, L, L.ends > 0 ? Math.min(at, Math.max(L.ends, L.at)) : at); changed = true; });
    if (S.settings.nomMode === 'turns') {
      if (!S.turn && due.length) { nextTurn(S, at, -1); changed = changed || !!S.turn; }
      else if (S.turn) {
        if (due.length && !S.turn.ends) armTurn(S, at);
        if (S.turn.ends && at >= S.turn.ends) { var t = S.order[S.turn.i]; logE(S, at, { k: 'miss', t: t }); nextTurn(S, at, S.turn.i); changed = true; }
        else if (!canTurn(S, S.order[S.turn.i])) { nextTurn(S, at, S.turn.i); changed = true; }
      }
    }
    if (changed) S.v++;
    return changed;
  };
  // when the clock next has something to do (for the server's timer); 0 when nothing is scheduled
  A.nextDue = function (S) {
    if (S.status === 'setup') return S.settings.startAt || 0;
    if (S.status !== 'live' || S.paused) return 0;
    var n = 0;
    S.lots.forEach(function (l) { if (!n || l.ends < n) n = l.ends; });
    if (S.turn && S.turn.ends && (!n || S.turn.ends < n)) n = S.turn.ends;
    return n;
  };

  // ------------------------------------------------------------------ actions
  var MGR = { nominate: 1, bid: 1, max: 1, pass: 1, chat: 1 };
  function money(x) { return isInt(x) ? x : NaN; }
  // settings in words, for the history and the commissioner's prompts ("overnight pause 12:00 AM to 8:00 AM → off")
  var SET_NAME = { name: 'name', firstSeason: 'first contract season', minBid: 'minimum bid', step: 'bid step', openSecs: 'clock for a new lot',
    extSecs: 'time after a new high bid', sleep: 'overnight pause', sleepBids: 'bids overnight', nomMode: 'nominations', nomPerTeam: 'nominations per team',
    tokenTo: 'a closed lot\'s nomination goes to', maxLots: 'most players up at once', nomSecs: 'time to nominate', reserve: 'keep the minimum for open spots',
    htdPct: 'hometown discount', minSalary: 'lowest salary after the discount', bands: 'contract years by bid', startAt: 'opening time', stepTiers: 'bigger steps',
    unit: 'bid unit', maxBid: 'top bid', lockRules: 'locked rules', caps: 'caps', futureCap: 'a later season over the cap' };
  function secsTxt(x) { return !x ? 'none' : x % 3600 ? Math.round(x / 60) + ' min' : x / 3600 + ' h'; }
  function setVal(k, x) {
    if (x == null || x === '') return 'none';
    if (k === 'minBid' || k === 'step' || k === 'minSalary' || k === 'unit') return A.fmtM(x);
    if (k === 'maxBid' || k === 'maxLots') return x ? (k === 'maxBid' ? A.fmtM(x) : String(x)) : 'no limit';
    if (k === 'openSecs' || k === 'extSecs' || k === 'nomSecs') return secsTxt(x);
    if (k === 'sleep') return x.on ? hhmm(x.from) + ' to ' + hhmm(x.to) + ' ' + String(x.tz || '').replace(/^.*\//, '').replace(/_/g, ' ') : 'off';
    if (k === 'htdPct') return x + '%';
    if (k === 'startAt') return x ? new Date(x).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'when started';
    if (k === 'futureCap') return { off: 'not checked', warn: 'warned', block: 'refused' }[x] || String(x);
    if ((k === 'caps' || k === 'stepTiers' || k === 'bands') && !Array.isArray(x)) return String(x);
    if (k === 'caps') return x.map(A.fmtM).join(', ');
    if (k === 'stepTiers') return x.length ? x.map(function (r) { return A.fmtM(r[1]) + ' from ' + A.fmtM(r[0]); }).join(', ') : 'none';
    if (k === 'bands') return x.map(function (b) { return b[2] + 'y ' + A.fmtM(b[0]) + (b[1] == null ? '+' : '–' + A.fmtM(b[1])); }).join(', ');
    if (typeof x === 'boolean') return x ? 'on' : 'off';
    return String(x);
  }
  A.setName = function (k) { return SET_NAME[k] || k; };
  A.setChange = function (k, a, b) { return A.setName(k) + ' ' + setVal(k, a) + ' → ' + setVal(k, b); };
  A.fmtM = function (c) { return '$' + (c / 100).toFixed(c % 10 ? 2 : 1) + 'M'; };
  function open(S, at, isCm) {
    if (S.status === 'setup') return S.settings.startAt ? 'The auction opens ' + new Date(S.settings.startAt).toUTCString() : 'The auction hasn\'t started yet';
    if (S.status === 'done') return 'The auction is over';
    if (S.paused) return 'The commissioner has paused the auction';
    if (!isCm && !S.settings.sleepBids && A.asleep(S.settings, at)) return 'Bids are closed overnight: the room opens again at ' + hhmm(S.settings.sleep.to) + ' (' + S.settings.sleep.tz.replace(/^.*\//, '').replace(/_/g, ' ') + ' time)';
    return '';
  }
  function hhmm(m) { var h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm + (h < 12 ? ' AM' : ' PM'); }
  A.hhmm = hhmm;
  // a manager's bid (or the commissioner's for a team): '' or why not. amt is the visible bid; mx an optional max
  function bidCheck(S, t, L, amt, mx) {
    var set = S.settings;
    if (!isInt(amt) || amt <= 0) return 'Type a bid in $M';
    if (L.by === t) return 'You already lead at ' + A.fmtM(L.bid) + '. To go higher only if someone bids, set a max bid instead';
    var nx = A.nextBid(S, L);
    if (amt < nx) return 'Bid at least ' + A.fmtM(nx) + ' (the bid is ' + A.fmtM(L.bid) + ', steps of ' + A.fmtM(A.stepAt(set, L.bid)) + ')';
    if (amt % (set.unit || 1)) return unitWhy(set);
    var ci = capInfo(S, t, L.pid);
    if (amt > ci.cap) return 'That is over ' + (ci.cap > 0 ? 'the most this team can bid: ' + A.fmtM(ci.cap) : 'what this team can bid') + capWhy(S, t, ci, L.pid);
    if (mx != null && mx !== 0 && (!isInt(mx) || mx < amt)) return 'A max bid can\'t be under your bid';
    if (mx && mx % (set.unit || 1)) return unitWhy(set);
    if (mx && set.maxBid && mx > set.maxBid) return topWhy(set);
    return '';
  }
  function unitWhy(set) { return 'Bids are in whole steps of ' + A.fmtM(set.unit) + ' (e.g. ' + A.fmtM(set.minBid + set.unit) + ')'; }
  function capWhy(S, t, ci, pid) {
    var r = A.room(S, t);
    if (!r) return '';
    if (ci && ci.why === 'max') return ' (the most anyone can bid on one player is ' + A.fmtM(S.settings.maxBid) + ')';
    if (ci && ci.why === 'future') {
      var sh = A.futureShort(S, t, pid, ci.cap + (S.settings.unit || 1))[0];
      return sh ? ' (a bigger bid runs into ' + sh.season + ', where the cap room left is ' + A.fmtM(Math.max(0, sh.room)) + ')' : ' (later seasons\' cap)';
    }
    if (r.spotsLeft < 1) return ' (no open roster spots left, counting the lots it leads)';
    return S.settings.reserve && r.spotsLeft > 1 ? ' (its money left, ' + A.fmtM(r.money) + ', keeps ' + A.fmtM(S.settings.minBid) + ' for each of its ' + (r.spotsLeft - 1) + ' other open spot' + (r.spotsLeft === 2 ? '' : 's') + ')' : ' (its money left is ' + A.fmtM(r.money) + ')';
  }
  function doBid(S, at, t, L, amt, mx, g, cm) {
    touch(S, L, g);
    var m = Math.max(amt, isInt(mx) ? mx : 0, A.myMax(S, t, L.pid));
    setMax(S, t, L.pid, m, at);
    bidLog(S, L, at, t, amt, cm ? 'cm' : 'bid', g, cm);
    L.by = t; L.bid = amt; L.leadAt = at; bump(S, L, at);
    resolveAll(S, at, g);
  }
  function topWhy(set) { return 'The most anyone can bid on one player is ' + A.fmtM(set.maxBid) + ': a max over that can never be used'; }
  function nomCheck(S, at, t, pid, amt, mx, isCm) {
    var set = S.settings, p = S.pool[pid];
    if (!p) return 'That player isn\'t in the auction\'s pool';
    if (p.out) return p.n + ' was taken out of the pool';
    if (openLotOfPid(S, pid)) return p.n + ' is already up for bids';
    if (soldOf(S, pid)) return p.n + ' is already sold';
    var why = isCm ? open(S, at, true) || (set.maxLots && S.lots.length >= set.maxLots ? 'The board is full' : '') : A.canNominate(S, t, at);
    if (why) return why;
    if (!isInt(amt) || amt < set.minBid) return 'The opening bid is at least ' + A.fmtM(set.minBid);
    if (amt % (set.unit || 1)) return unitWhy(set);
    var ci = capInfo(S, t, pid);
    if (amt > ci.cap) return 'That is over the most this team can bid: ' + A.fmtM(Math.max(0, ci.cap)) + capWhy(S, t, ci, pid);
    if (mx != null && mx !== 0 && (!isInt(mx) || mx < amt)) return 'A max bid can\'t be under the opening bid';
    if (mx && mx % (set.unit || 1)) return unitWhy(set);
    if (mx && set.maxBid && mx > set.maxBid) return topWhy(set);
    return '';
  }
  function doNominate(S, at, t, pid, amt, mx, g, cm) {
    var L = { id: 'L' + (++S.nl), pid: pid, nomBy: t, at: at, bid: amt, by: t, leadAt: at, ends: A.addAwake(S.settings, at, S.settings.openSecs * 1000), n: 0 };
    S.lots.push(L);
    var e = { k: 'open', t: t, p: pid, l: L.id, a: amt, g: g }; if (cm) e.cm = 1;
    L.n = 1; logE(S, at, e);
    setMax(S, t, pid, Math.max(amt, isInt(mx) ? mx : 0, A.myMax(S, t, pid)), at);
    if (S.settings.nomMode === 'tokens') S.tok[t] = Math.max(0, (S.tok[t] || 0) - 1);
    else if (S.turn && S.order[S.turn.i] === t) nextTurn(S, at, S.turn.i);
    else if (S.turn) armTurn(S, at);
    resolveAll(S, at, g);
  }

  // rec = {at, by: {t, c}, a: {type, ...}} -> {ok: true} or {ok: false, err}. A refused action changes nothing.
  A.apply = function (S, rec) {
    var at = rec && rec.at, by = (rec && rec.by) || {}, a = (rec && rec.a) || {}, t = by.t || null, cm = !!by.c;
    if (!isInt(at)) return { ok: false, err: 'No time on the action' };
    if (typeof a.type !== 'string') return { ok: false, err: 'No action' };
    if (MGR[a.type] && a.type !== 'chat' && !teamOf(S, t)) return { ok: false, err: 'Sign in as a team to do that' };
    if (!MGR[a.type] && !cm) return { ok: false, err: 'Only the commissioner can do that' };
    var r = act(S, at, t, cm, a);
    if (r) return { ok: false, err: r };
    S.v++;
    return { ok: true };
  };
  function act(S, at, t, cm, a) {
    var set = S.settings, g, L, why, amt, mx, x;
    switch (a.type) {
      case 'nominate':
        amt = money(a.amt); mx = a.max == null ? null : money(a.max);
        why = nomCheck(S, at, t, String(a.pid), amt, mx, false); if (why) return why;
        g = ++S.ng; doNominate(S, at, t, String(a.pid), amt, mx, g, false); sealGroup(S, g); return '';
      case 'bid':
        L = lotOf(S, String(a.lot)); if (!L) return 'That lot is closed';
        why = open(S, at, false); if (why) return why;
        if (L.ends <= at) return 'Time is up on this lot';
        amt = money(a.amt); mx = a.max == null ? null : money(a.max);
        why = bidCheck(S, t, L, amt, mx); if (why) return why;
        g = ++S.ng; doBid(S, at, t, L, amt, mx, g, false); sealGroup(S, g); return '';
      case 'max': {
        // a max on a player (open lot or not yet nominated); 0 clears it
        var pid = String(a.pid), p = S.pool[pid]; amt = money(a.amt);
        if (!p || p.out) return 'That player isn\'t in the pool';
        if (!isInt(amt) || amt < 0) return 'Type a max bid in $M (0 clears it)';
        if (soldOf(S, pid)) return p.n + ' is already sold';
        L = openLotOfPid(S, pid);
        if (L) {
          why = open(S, at, false); if (why) return why;
          if (L.ends <= at) return 'Time is up on this lot';
          if (L.by === t) { if (amt && amt < L.bid) return 'You lead at ' + A.fmtM(L.bid) + ': a max can\'t be under that'; if (!amt) amt = 0; }
          else if (amt && amt < A.nextBid(S, L)) return 'To count, a max has to be at least ' + A.fmtM(A.nextBid(S, L)) + ' (the bid plus a step)';
        } else if (amt && amt < set.minBid) return 'A max is at least the minimum bid, ' + A.fmtM(set.minBid);
        if (amt > 1e6) return 'That max is too high';
        if (amt % (set.unit || 1)) return unitWhy(set);
        if (amt && set.maxBid && amt > set.maxBid) return topWhy(set);
        g = ++S.ng;
        if (L) touch(S, L, g);
        setMax(S, t, pid, amt, at);
        if (L) { resolveAll(S, at, g); var top = L._u[L._u.length - 1]; if (top && top.g === g && !S.log.some(function (e) { return e.g === g; })) L._u.pop(); }
        sealGroup(S, g);
        return '';
      }
      case 'pass':
        if (set.nomMode !== 'turns') return 'Passing is for turn-by-turn nominations';
        if (!S.turn || S.order[S.turn.i] !== t) return 'It isn\'t your turn';
        why = open(S, at, false); if (why) return why;
        logE(S, at, { k: 'pass', t: t }); nextTurn(S, at, S.turn.i); return '';
      case 'chat':
        x = typeof a.text === 'string' ? a.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
        if (!x) return 'Type a message';
        if (x.length > 500) return 'Messages are up to 500 characters';
        logE(S, at, { k: cm && a.note ? 'note' : 'chat', t: t || '', x: x, cm: cm && !t ? 1 : undefined });
        return '';
      // ---------------------------------------------------------------- the commissioner
      case 'cm.settings': {
        var cs = A.cleanSettings(a.patch || {}, set); if (cs.err) return cs.err;
        var old = set, nw = cs.set, keys = Object.keys(a.patch || {}).filter(function (k) { return JSON.stringify(old[k]) !== JSON.stringify(nw[k]); });
        if (!keys.length) return 'Nothing changed';
        // locked rules: once the auction has started they change only when the commissioner says "anyway"
        var locked = old.lockRules && S.status !== 'setup' && keys.some(function (k) { return k !== 'name'; });
        if (locked && !a.force) return 'The rules were locked when the auction started: tick "change anyway" to change the ' + keys.map(A.setName).join(', ');
        // a new cap (or bands, discount, future rule) can put a team over with what it has already won and leads
        var pre = overTeams(S), bud = S.teams.map(function (x) { return x.budget; });
        S.settings = nw; recap(S);
        var newly = overTeams(S).filter(function (q) { return pre.indexOf(q) < 0; });
        if (newly.length && !a.force) {
          S.settings = old; S.teams.forEach(function (x, i) { x.budget = bud[i]; });
          return 'That puts ' + newly.map(function (q) { return nameOf(S, q); }).join(', ') + ' over the cap with what ' + (newly.length === 1 ? 'it has' : 'they have') + ' already won and lead: tick "change anyway" to do it';
        }
        S.settings = old;
        // clocks keep the clock time they had left under the old overnight pause / extension rules
        if (S.status === 'live' && !S.paused && keys.some(function (k) { return k === 'sleep'; })) {
          S.lots.forEach(function (l) { l.ends = A.addAwake(nw, at, A.awakeBetween(old, at, l.ends)); });
          if (S.turn && S.turn.ends) S.turn.ends = A.addAwake(nw, at, A.awakeBetween(old, at, S.turn.ends));
        }
        if (nw.nomMode !== old.nomMode && S.status === 'live') {
          if (nw.nomMode === 'tokens') { S.turn = null; S.teams.forEach(function (x) { S.tok[x.t] = Math.max(0, nw.nomPerTeam - A.openBy(S, x.t)); }); }
          else { S.settings = nw; nextTurn(S, at, -1); }
        }
        S.settings = nw;
        if (keys.indexOf('caps') >= 0) recap(S);
        if (S.turn && keys.indexOf('nomSecs') >= 0) armTurn(S, at);
        logE(S, at, { k: 'set', cm: 1, x: keys.map(function (k) { return A.setChange(k, old[k], nw[k]); }).join('; ') + (locked ? ' (changed after the start: the rules were locked)' : ''), ch: keys.map(function (k) { return [k, old[k], nw[k]]; }) });
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.start':
        if (S.status !== 'setup') return S.status === 'live' ? 'The auction is already running' : 'The auction is over';
        startAuction(S, at, 'cm'); return '';
      case 'cm.pause':
        if (S.status === 'done') return 'The auction is over';
        if (S.paused) return 'Already paused';
        S.paused = { at: at, why: str(a.why, 200) ? a.why : '', rem: {}, turn: 0 };
        if (a.auto) S.paused.auto = 1;   // the server paused it (an outage, a restore), not the commissioner
        if (a.auto && +a.back > at) S.paused.back = Math.round(+a.back);   // an outage: when the server came back
        S.lots.forEach(function (l) { S.paused.rem[l.id] = A.awakeBetween(set, at, l.ends); });
        if (S.turn && S.turn.ends) S.paused.turn = A.awakeBetween(set, at, S.turn.ends);
        logE(S, at, { k: 'pause', cm: a.auto ? undefined : 1, x: S.paused.why });
        return '';
      case 'cm.resume': {
        if (!S.paused) return 'The auction isn\'t paused';
        var P = S.paused, minLeft = Math.max(0, a.minSecs ? money(a.minSecs) * 1000 : 0);
        S.lots.forEach(function (l) { var rem = P.rem[l.id] != null ? P.rem[l.id] : 0; l.ends = A.addAwake(set, at, Math.max(rem, minLeft)); });
        S.paused = null;
        if (S.turn) { if (P.turn) S.turn.ends = A.addAwake(set, at, P.turn); else armTurn(S, at); }
        logE(S, at, { k: 'resume', cm: 1 });
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.end':
        if (S.status === 'done') return 'The auction is already over';
        if (S.lots.length) return 'Close or take down the ' + S.lots.length + ' open lot' + (S.lots.length === 1 ? '' : 's') + ' first';
        S.status = 'done'; S.turn = null; S.paused = null; logE(S, at, { k: 'end', cm: 1 }); return '';
      case 'cm.reopenAuction':
        if (S.status !== 'done') return 'The auction isn\'t over';
        S.status = 'live'; logE(S, at, { k: 'start', cm: 1, x: 'reopened by the commissioner' });
        if (set.nomMode === 'turns') nextTurn(S, at, -1);
        return '';
      case 'cm.undo': {
        L = lotOf(S, String(a.lot)); if (!L) return 'That lot is closed: give the sale back instead';
        var u = L._u && L._u[L._u.length - 1];
        if (!u) return 'Nothing to undo on this lot (its opening bid is undone by taking the lot down)';
        var keep = { bid: L.bid, by: L.by, ends: L.ends, n: L.n, leadAt: L.leadAt, mx: cpMaxes(S, L.pid) };
        L.bid = u.bid; L.by = u.by; L.ends = u.ends; L.n = u.n; L.leadAt = u.leadAt;
        S.teams.forEach(function (x) {
          var cur = S.maxes[x.t][L.pid] || null, post = u.post ? u.post[x.t] : null;
          if (!u.post || sameMax(cur, post)) { if (u.pre[x.t]) S.maxes[x.t][L.pid] = { a: u.pre[x.t].a, at: u.pre[x.t].at }; else delete S.maxes[x.t][L.pid]; }
        });
        // the team put back in the lead may have spent that money (or used that spot) since: then it can't be undone
        var back = A.room(S, L.by), tmB = teamOf(S, L.by), futOver = set.futureCap === 'block' && A.futureOver(S, L.by).length > 0;
        if (back.spotsLeft < 0 || (back.money < 0 && tmB.budget >= 0) || futOver) {
          L.bid = keep.bid; L.by = keep.by; L.ends = keep.ends; L.n = keep.n; L.leadAt = keep.leadAt;
          S.teams.forEach(function (x) { if (keep.mx[x.t]) S.maxes[x.t][L.pid] = keep.mx[x.t]; else delete S.maxes[x.t][L.pid]; });
          return 'Can\'t undo: it would put ' + tmB.name + ' back in the lead at ' + A.fmtM(u.bid) + ', and ' + tmB.name + ' has used that ' + (back.spotsLeft < 0 ? 'roster spot' : futOver && back.money >= 0 ? 'later seasons\' cap room' : 'money') + ' on other players since. Take the lot down, or bid for a team, instead';
        }
        L._u.pop();
        var us = []; S.log.forEach(function (e) { if (e.g === u.g && e.l === L.id && !e.u) { e.u = 1; us.push(e.s); } });
        if (L.ends < at) L.ends = A.addAwake(set, at, set.extSecs * 1000);
        logE(S, at, { k: 'undo', cm: 1, l: L.id, p: L.pid, t: L.by, a: L.bid, us: us, x: us.length + ' bid' + (us.length === 1 ? '' : 's') + ' undone' + (str(a.why, 200) && a.why.trim() ? ': ' + a.why.trim() : '') });
        // standing max bids that can beat the restored lead (or now have room to) bid again
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.void':
        L = lotOf(S, String(a.lot)); if (!L) return 'That lot is closed';
        S.lots.splice(S.lots.indexOf(L), 1);
        S.done.push({ id: L.id, pid: L.pid, nomBy: L.nomBy, at: L.at, by: null, bid: L.bid, pay: 0, term: 0, void: 1, ret: 1, soldAt: at });
        if (set.nomMode === 'tokens' && teamOf(S, L.nomBy)) S.tok[L.nomBy] = (S.tok[L.nomBy] || 0) + 1;
        // the nomination set the nominator's max (at least the opening bid): a lot taken down as a mistake takes that with it,
        // or it would bid again the next time he's up. Other teams' maxes were their own choice and stay.
        if (S.maxes[L.nomBy]) delete S.maxes[L.nomBy][L.pid];
        var vs = []; S.log.forEach(function (e) { if (e.l === L.id && !e.u && (e.k === 'bid' || e.k === 'auto' || e.k === 'cm' || e.k === 'open')) { e.u = 1; vs.push(e.s); } });
        logE(S, at, { k: 'void', cm: 1, l: L.id, p: L.pid, us: vs, x: str(a.why, 200) ? a.why : '' });
        if (S.turn) armTurn(S, at);
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);   // the old leader's money is free for his other max bids
        return '';
      case 'cm.unsell': {
        var d = null; S.done.forEach(function (x) { if (x.id === String(a.lot) && !x.ret) d = x; });
        if (!d) return 'No sale to give back';
        if (a.how === 'reopen') {
          if (S.status !== 'live') return 'Reopen the auction first';
          if (openLotOfPid(S, d.pid)) return 'He is already up again';
          d.ret = 1;
          var R = { id: d.id, pid: d.pid, nomBy: d.nomBy, at: d.at, bid: d.bid, by: d.by, leadAt: d.leadAt || d.soldAt, ends: A.addAwake(set, at, set.extSecs * 1000), n: d.n || 1 };
          if (d.cm || d.noTok) R.noTok = 1;
          S.done.splice(S.done.indexOf(d), 1);
          S.lots.push(R);
          // closing it gave a nomination back; it closes again later and gives one back then, so take this one back now
          // (a sale the commissioner entered gave none; one saved before sales noted it: whoever the rule says)
          var tt = d.tok != null ? d.tok : d.cm || d.noTok || set.nomMode !== 'tokens' ? '' : set.tokenTo === 'winner' ? d.by : d.nomBy;
          if (teamOf(S, tt)) S.tok[tt] = Math.max(0, (S.tok[tt] || 0) - 1);
          logE(S, at, { k: 'reopen', cm: 1, l: R.id, p: R.pid, t: R.by, a: R.bid });
        } else {
          d.ret = 1;
          logE(S, at, { k: 'unsold', cm: 1, l: d.id, p: d.pid, t: d.by, a: d.bid, x: str(a.why, 200) ? a.why : '' });
        }
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.assign': {
        var pid2 = String(a.pid), p2 = S.pool[pid2], tm = teamOf(S, a.team); amt = money(a.amt);
        if (!p2) return 'That player isn\'t in the pool';
        if (!tm) return 'Pick a team';
        if (openLotOfPid(S, pid2)) return p2.n + ' is up for bids: take the lot down first';
        if (soldOf(S, pid2)) return p2.n + ' is already sold';
        if (!isInt(amt) || amt < 0) return 'Type a price in $M';
        if (!a.force && amt > A.capFor(S, tm.t, pid2)) return 'That is over ' + tm.name + '\'s max bid (' + A.fmtM(A.capFor(S, tm.t, pid2)) + '). Tick "over the limit" to do it anyway';
        var pay = A.payFor(S, tm.t, pid2, amt), term = A.term(S, amt), id = 'L' + (++S.nl);
        S.done.push({ id: id, pid: pid2, nomBy: null, at: at, by: tm.t, bid: amt, pay: pay, term: term, htd: pay !== amt ? 1 : 0, soldAt: at, n: 0, cm: 1 });
        S.teams.forEach(function (x) { delete S.maxes[x.t][pid2]; });
        p2.out = 0;
        logE(S, at, { k: 'sold', cm: 1, t: tm.t, p: pid2, l: id, a: amt, pay: pay, term: term, x: 'entered by the commissioner' + (str(a.why, 200) && a.why ? ': ' + a.why : '') });
        return '';
      }
      case 'cm.team': {
        var T = teamOf(S, a.team); if (!T) return 'No such team';
        var ch = [];
        if (a.budget != null) {
          if (!intIn(a.budget, -1e6, 1e6)) return 'Budget must be in $M';
          var rr = A.room(S, T.t), used = rr.paid + rr.lead;
          if (a.budget < used && !a.force) return T.name + ' has ' + A.fmtM(used) + ' in players won and lots it leads: a budget under that needs "anyway" ticked (or take back a sale or a bid first)';
        }
        if (a.cap != null) {
          var cc = cleanCap(Object.assign({}, T.cap || {}, a.cap)); if (cc.err) return cc.err;
          if (T.cap && T.cap.sheet && !a.cap.sheet) { cc.cap.sheet = T.cap.sheet; if (T.cap.dead) cc.cap.dead = T.cap.dead; }
          var before = T.cap ? JSON.stringify([T.cap.com, T.cap.adj]) : '', nb = S.settings.caps.length ? S.settings.caps[0] + (cc.cap.adj[0] || 0) - (cc.cap.com[0] || 0) : T.budget;
          if (before !== JSON.stringify([cc.cap.com, cc.cap.adj])) {
            var ru = A.room(S, T.t);
            if (nb < ru.paid + ru.lead && !a.force) return T.name + ' has ' + A.fmtM(ru.paid + ru.lead) + ' in players won and lots it leads: a cap sheet that leaves less needs "anyway" ticked';
            if (set.futureCap === 'block' && !a.force) {
              var oc = T.cap, was = A.futureOver(S, T.t); T.cap = cc.cap;
              var now = A.futureOver(S, T.t).filter(function (k) { return was.indexOf(k) < 0; }); T.cap = oc;
              if (now.length) return 'That cap sheet puts ' + T.name + ' over the ' + A.season(S, now[0]) + ' cap with the players it has won and leads: tick "anyway" to do it';
            }
            var fm = function (arr) { return arr.slice(0, 6).map(function (x) { return A.fmtM(x || 0); }).join(' / '); };
            ch.push('cap sheet: committed ' + fm(cc.cap.com) + ', adjustments ' + fm(cc.cap.adj));
            T.cap = cc.cap; var b0 = T.budget; recap(S);
            if (T.budget !== b0) ch.push('budget ' + A.fmtM(b0) + ' → ' + A.fmtM(T.budget));
          }
        }
        if (a.budget != null && a.budget !== T.budget) {
          ch.push('budget ' + A.fmtM(T.budget) + ' → ' + A.fmtM(a.budget));
          // with a cap sheet the difference is an adjustment to the first season's cap (so the cap sums still add up)
          if (T.cap && S.settings.caps.length) T.cap.adj[0] = (T.cap.adj[0] || 0) + a.budget - T.budget;
          T.budget = a.budget;
        }
        if (a.spots != null) { if (!intIn(a.spots, 0, 99)) return 'Open spots: 0 to 99'; if (a.spots !== T.spots) { ch.push('open spots ' + T.spots + ' → ' + a.spots); T.spots = a.spots; } }
        if (a.tok != null) { if (!intIn(a.tok, 0, 99)) return 'Nominations: 0 to 99'; if (a.tok !== (S.tok[T.t] || 0)) { ch.push('nominations ' + (S.tok[T.t] || 0) + ' → ' + a.tok); S.tok[T.t] = a.tok; } }
        if (a.name != null) { if (!str(a.name, 60) || !a.name.trim()) return 'A team name is 1-60 characters'; if (a.name.trim() !== T.name) { ch.push('renamed from ' + T.name + ' to ' + a.name.trim()); T.name = a.name.trim(); } }
        if (!ch.length) return 'Nothing changed';
        logE(S, at, { k: 'team', cm: 1, t: T.t, x: ch.join(', ') });
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        if (S.turn && !canTurn(S, S.order[S.turn.i])) nextTurn(S, at, S.turn.i);
        return '';
      }
      case 'cm.clock': {
        L = lotOf(S, String(a.lot)); if (!L) return 'That lot is closed';
        var secs = money(a.secs); if (!intIn(secs, 0, 30 * 86400)) return 'Time left is 0 to 30 days, in seconds';
        L.ends = S.paused ? L.ends : A.addAwake(set, at, secs * 1000);
        if (S.paused) S.paused.rem[L.id] = secs * 1000;
        logE(S, at, { k: 'clock', cm: 1, l: L.id, p: L.pid, x: secs + ' s left' });
        return '';
      }
      case 'cm.turn': {
        if (set.nomMode !== 'turns') return 'Turns are for turn-by-turn nominations';
        var i = S.order.indexOf(a.team); if (i < 0) return 'No such team';
        S.turn = { i: i, ends: 0 }; armTurn(S, at); logE(S, at, { k: 'turn', cm: 1, t: a.team }); return '';
      }
      case 'cm.order': {
        var o = a.order;
        if (!Array.isArray(o) || o.length !== S.teams.length || new Set(o).size !== o.length || !o.every(function (q) { return !!teamOf(S, q); })) return 'The order lists every team once';
        var cur = S.turn ? S.order[S.turn.i] : null;
        S.order = o.slice(); if (cur) S.turn.i = S.order.indexOf(cur);
        logE(S, at, { k: 'order', cm: 1, x: o.join(' › ') }); return '';
      }
      case 'cm.bid':
        L = lotOf(S, String(a.lot)); if (!L) return 'That lot is closed';
        if (!teamOf(S, a.team)) return 'Pick a team';
        why = open(S, at, true); if (why) return why;
        if (L.ends <= at) return 'Time is up on this lot';
        amt = money(a.amt); why = bidCheck(S, a.team, L, amt, null); if (why) return why;
        g = ++S.ng; doBid(S, at, a.team, L, amt, null, g, true); sealGroup(S, g); return '';
      case 'cm.nominate':
        if (!teamOf(S, a.team)) return 'Pick a team';
        amt = money(a.amt); why = nomCheck(S, at, a.team, String(a.pid), amt, null, true); if (why) return why;
        if (set.nomMode === 'tokens' && (S.tok[a.team] || 0) < 1) S.tok[a.team] = 1;   // the commissioner's nomination uses no token the team doesn't have
        g = ++S.ng; doNominate(S, at, a.team, String(a.pid), amt, null, g, true); sealGroup(S, g); return '';
      case 'cm.pool': {
        if (a.add) {
          var have = {}; S.teams.forEach(function (x) { have[x.t] = 1; });
          var c = cleanPlayer(a.add, have); if (c.err) return c.err;
          if (S.pool[c.p.id] && !S.pool[c.p.id].out) return c.p.n + ' is already in the pool';
          S.pool[c.p.id] = c.p; S.pv++;
          logE(S, at, { k: 'pool', cm: 1, p: c.p.id, x: 'added ' + c.p.n }); return '';
        }
        var pp = S.pool[String(a.pid)]; if (!pp) return 'That player isn\'t in the pool';
        if (a.remove) {
          if (openLotOfPid(S, pp.id)) return pp.n + ' is up for bids: take the lot down first';
          if (soldOf(S, pp.id)) return pp.n + ' is sold: give the sale back first';
          if (pp.out) return pp.n + ' is already out';
          pp.out = 1; S.pv++; S.teams.forEach(function (x) { delete S.maxes[x.t][pp.id]; });
          logE(S, at, { k: 'pool', cm: 1, p: pp.id, x: 'took out ' + pp.n }); return '';
        }
        if (a.restore) { if (!pp.out) return pp.n + ' is in the pool'; pp.out = 0; S.pv++; logE(S, at, { k: 'pool', cm: 1, p: pp.id, x: 'put back ' + pp.n }); return ''; }
        if (a.htd !== undefined) {
          var h = a.htd || null; if (h && !teamOf(S, h)) return 'No such team';
          if (openLotOfPid(S, pp.id) || soldOf(S, pp.id)) return 'Change the hometown team before he is nominated';
          if ((pp.htd || null) === h) return 'Nothing changed';
          if (h) pp.htd = h; else delete pp.htd;
          S.pv++; logE(S, at, { k: 'pool', cm: 1, p: pp.id, x: 'hometown discount: ' + (h ? nameOf(S, h) : 'none') }); return '';
        }
        return 'Nothing to change';
      }
      default:
        return 'Unknown action ' + String(a.type).slice(0, 30);
    }
  }

  // ------------------------------------------------------------------ what a team sees
  // everything but the other teams' max bids and the undo points; the pool and the log go separately
  A.view = function (S, t) {
    var v = { fmt: S.fmt, id: S.id, v: S.v, seq: S.seq, pv: S.pv, status: S.status, settings: S.settings, order: S.order, turn: S.turn, tok: S.tok, created: S.created,
      paused: S.paused ? { at: S.paused.at, why: S.paused.why, auto: S.paused.auto ? 1 : 0, back: S.paused.back || 0 } : null,
      teams: S.teams.map(function (x) {
        var r = A.room(S, x.t);
        var o = { t: x.t, name: x.name, abbr: x.abbr, color: x.color, budget: x.budget, spots: x.spots, won: r.won, paid: r.paid, leads: r.leads, lead: r.lead, money: r.money, spotsLeft: r.spotsLeft, maxNow: A.capFor(S, x.t, '') };
        if (x.cap) o.cap = x.cap;
        return o;
      }),
      lots: S.lots.map(function (l) { return { id: l.id, pid: l.pid, nomBy: l.nomBy, at: l.at, bid: l.bid, by: l.by, leadAt: l.leadAt, ends: l.ends, n: l.n, undo: !!(l._u && l._u.length) }; }),
      done: S.done.map(function (d) { var o = {}; for (var k in d) if (k.charAt(0) !== '_') o[k] = d[k]; return o; }),
      my: null };
    if (t && S.maxes[t]) { var m = {}; Object.keys(S.maxes[t]).forEach(function (pid) { m[pid] = S.maxes[t][pid].a; }); v.my = { t: t, maxes: m }; }
    return v;
  };
  // a view plus the pool is enough for the room's own sums (capFor, room, payFor) on the page
  A.fromView = function (v, pool) {
    var S = JSON.parse(JSON.stringify(v)); S.pool = pool || {}; S.maxes = {}; S.teams.forEach(function (x) { S.maxes[x.t] = {}; });
    if (v.my) Object.keys(v.my.maxes).forEach(function (pid) { S.maxes[v.my.t][pid] = { a: v.my.maxes[pid], at: 0 }; });
    S.log = [];
    return S;
  };
  // ------------------------------------------------------------------ the results
  // every sale, in order: who won him, the winning bid, what the team pays (after the hometown discount), the years
  A.results = function (S) {
    return S.done.filter(function (d) { return !d.ret && !d.void; }).map(function (d, i) {
      var p = S.pool[d.pid] || { n: d.pid }, T = teamOf(S, d.by);
      return { i: i + 1, id: d.id, pid: d.pid, n: p.n, pos: p.pos || '', nhl: p.nhl || '', age: p.age, t: d.by, team: T ? T.name : d.by, bid: d.bid, htd: !!d.htd,
        pay: d.pay, term: d.term, first: S.settings.firstSeason, last: A.thru(S, d.term), soldAt: d.soldAt, nomBy: d.nomBy ? nameOf(S, d.nomBy) : 'commissioner', bids: d.n || 0, cm: !!d.cm };
    });
  };
  var cell = function (x) { x = x == null ? '' : String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
  A.toCsv = function (rows) { return rows.map(function (r) { return r.map(cell).join(','); }).join('\n') + '\n'; };
  // tab-separated, for pasting into Google Sheets or Excel (tabs and line breaks inside a cell become spaces)
  A.toTsv = function (rows) { return rows.map(function (r) { return r.map(function (x) { return String(x == null ? '' : x).replace(/[\t\r\n]+/g, ' '); }).join('\t'); }).join('\n') + '\n'; };
  A.resultsRows = function (S) {
    var rows = [['Sale', 'Player', 'Pos', 'NHL team', 'Fantasy team', 'Winning bid ($M)', 'Hometown discount', 'Pays ($M)', 'Years', 'Contract', 'First season', 'Last season', 'Sold at (UTC)', 'Nominated by', 'Bids']];
    A.results(S).forEach(function (r) {
      rows.push([r.i, r.n, r.pos, r.nhl, r.team, (r.bid / 100).toFixed(2), r.htd ? 'yes' : '', (r.pay / 100).toFixed(2), r.term, 'BID', r.first, r.last, new Date(r.soldAt).toISOString().replace('T', ' ').slice(0, 16), r.nomBy, r.bids]);
    });
    return rows;
  };
  A.resultsCsv = function (S) { return A.toCsv(A.resultsRows(S)); };
  // the league's contract sheet columns (Player, Team, Position, GM, Age, Salary, Contract, Contract Signed, Term Length,
  // the offseason-action column, then one column per season in $M), so the rows paste straight under the sheet's own.
  // o.from: the sheet's first season column (default the auction's first season); o.to: its last (default 6 seasons on);
  // o.after(r): what the sheet writes the season after the deal ends ('RFA' or 'UFA | BID'; blank without it)
  A.sheetPos = function (pos) { var p = String(pos || '').toUpperCase(); return /(^|[^A-Z])G($|[^A-Z])/.test(p) || p === 'G' ? 'G' : /^D($|[^A-Z])/.test(p) || p === 'D' ? 'D' : p ? 'F' : ''; };
  A.contractRows = function (S, o) {
    o = o || {};
    var y0 = +String(S.settings.firstSeason).slice(0, 4), res = A.results(S);
    var f0 = /^\d{4}-\d{2}$/.test(o.from || '') ? +o.from.slice(0, 4) : y0, f1 = /^\d{4}-\d{2}$/.test(o.to || '') ? +o.to.slice(0, 4) : y0 + 5;
    res.forEach(function (r) { if (!o.to) f1 = Math.max(f1, y0 + r.term - 1); });
    if (f0 > y0) f0 = y0;
    var head = ['Player', 'Team', 'Position', 'GM', 'Age', 'Salary', 'Contract', 'Contract Signed', 'Term Length', String(y0 + 1).slice(2) + ' Offseason Action Required'];
    for (var y = f0; y <= f1; y++) head.push(y + '-' + String(y + 1).slice(2));
    var rows = [head];
    res.forEach(function (r) {
      var row = [r.n, r.nhl, A.sheetPos(r.pos), r.t, r.age != null ? r.age : '', r.pay * 10000, 'BID', y0, r.term, ''];
      var aft = o.after ? o.after(r) || '' : '';
      for (var y = f0; y <= f1; y++) row.push(y >= y0 && y < y0 + r.term ? +(r.pay / 100).toFixed(2) : y === y0 + r.term ? aft : '');
      rows.push(row);
    });
    return rows;
  };
  A.historyCsv = function (S) {
    var rows = [['#', 'Time (UTC)', 'What', 'Team', 'Player', 'Lot', 'Amount ($M)', 'Undone', 'By the commissioner', 'Note']];
    S.log.forEach(function (e) {
      if (e.k === 'chat') return;
      var p = e.p && S.pool[e.p];
      rows.push([e.s, new Date(e.at).toISOString().replace('T', ' ').slice(0, 19), e.k, e.t ? nameOf(S, e.t) : '', p ? p.n : '', e.l || '', e.a != null ? (e.a / 100).toFixed(2) : '', e.u ? 'yes' : '', e.cm ? 'yes' : '', e.x || '']);
    });
    return A.toCsv(rows);
  };
  // checks the state's own sums (tests and the server's self-check): [] or a list of problems
  A.audit = function (S) {
    var bad = [];
    S.teams.forEach(function (x) {
      var r = A.room(S, x.t);
      if (r.spotsLeft < 0) bad.push(x.t + ' has more players than open spots');
      if (r.money < 0 && x.budget >= 0) bad.push(x.t + ' is over its budget by ' + A.fmtM(-r.money));
      if (x.cap && A.capsOn(S) && x.budget !== S.settings.caps[0] + (x.cap.adj[0] || 0) - (x.cap.com[0] || 0)) bad.push(x.t + '\'s budget doesn\'t match its cap sheet');
      if (S.settings.futureCap === 'block') A.futureOver(S, x.t).forEach(function (k) { bad.push(x.t + ' is over the ' + A.season(S, k) + ' cap'); });
    });
    var seen = {};
    S.lots.forEach(function (l) { if (seen[l.pid]) bad.push(l.pid + ' is up twice'); seen[l.pid] = 1; if (!teamOf(S, l.by)) bad.push(l.id + ' has no leader'); });
    S.done.forEach(function (d) { if (!d.ret && !d.void) { if (seen[d.pid]) bad.push(d.pid + ' sold and up, or sold twice'); seen[d.pid] = 1; } });
    for (var i = 1; i < S.log.length; i++) if (S.log[i].s <= S.log[i - 1].s) { bad.push('log out of order at ' + S.log[i].s); break; }
    return bad;
  };
  return A;
});
