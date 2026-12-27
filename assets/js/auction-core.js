/* Dynasty Puck auction room: the rules engine, shared by the room's server (tools/auction-server/server.js) and the page
   (assets/js/pages-auctionroom.js, which also runs it on its own for the practice room).

   One auction is one state object S. Everything that happens to it is a record {at, by: {t, c}, a: {type, ...}} given to
   DPA.apply, or the clock (DPA.tick). Both are deterministic: the same records at the same times give the same state, so
   the server can replay its record file to check its saved state, and nothing here reads the clock or Math.random.

   Money is in whole hundredths of $1M ($0.01M = $10,000): $1.0M is 100, a $0.1M step is 10. Times are milliseconds.

   The rules, as CouchManagers runs a slow auction, with the league's own on top:
   - A team nominates a player with an opening bid (tokens: each team holds a number of nominations, one comes back when
     a lot closes, to its nominator or its winner; or turns: the teams nominate in order, as on a live auction night).
   - Each lot has a clock (the original time limit). A new high bid leaves at least the extension time on it, or adds that
     much to it (extMode), up to a most a clock can hold.
   - A nomination queue: a team's private list of players, put up for it when it can nominate, or when its turn runs out.
   - A max bid bids for its team only as far as it must, one step over the next best, like a proxy bid on an auction
     site. Of two equal maxes the earlier one leads. Max bids are private to their team (the commissioner can't see them, but can
     enter one for a team whose manager phones in).
   - A team can bid only what its budget allows while keeping the minimum bid for every other open roster spot.
   - Overnight pause ("sleep"): the clocks stop between two times of day; bids overnight can be allowed or not.
   - Bid rules set before the auction (and lockable once it starts): the minimum bid, the step (one step, or bigger steps
     from a price up), bids in whole units, the most anyone can bid on one player.
   - The cap: with a cap number per season and each team's committed salaries, a team's budget is its cap space for the
     first season; later seasons are checked against the contracts it wins (warned, or refused when futureCap = 'block').
   - The winning bid sets the contract's term (the league's bands). The team holding the hometown discount on a player
     pays less than its bid (10%, never under the league minimum); the bid still sets the term.
   - Contract calls: before it opens, each team keeps or lets go its players whose ELC or RFA deal is up and its graduated
     prospects; its cap sheet, open spots and the player pool follow. A call not made is the default one that came with the setup until the start.
   - The commissioner can change any setting at any time, pause, undo a lot's last bid, take a lot down, give a sale back
     (to the pool, or reopen the bidding), sell a player directly, change budgets, spots and nominations, bid (once, or up
     to a max) or nominate for a team, enter a trade between two teams, and edit the player pool. Every one of those is in the public
     history (a max only when it bids). A message in the chat can be taken off: its line then says only that. */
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
      extMode: 'least',            // what extSecs does: 'least' (leaves at least that much) or 'add' (adds that much each time)
      extMax: 0,                   // 'add': the most time a clock can be pushed up to (0 = no limit)
      sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' },   // clocks stop 12:00-8:00 AM Eastern
      sleepBids: true,             // bids still taken overnight (the clock waits for morning)
      nomMode: 'tokens',           // 'tokens' (slow auction) or 'turns' (live night)
      nomPerTeam: 3,               // tokens: nominations each team holds at the start
      tokenTo: 'nominator',        // tokens: a closed lot gives one back to its 'nominator' or its 'winner'
      maxLots: 0,                  // most players up at once (0 = no limit)
      nomSecs: 0,                  // turns: time to nominate before the turn passes (0 = no limit)
      reserve: true,               // a team's max bid keeps the minimum bid for each of its other open spots
      htdPct: 10,                  // hometown discount, percent off the winning bid
      minSalary: 90,               // the discount never takes a salary under this ($0.9M: what a $1.0M win cost in the 2026 auction)
      wonRfa: false,               // a player won here who's still under 27 when the deal ends: false = back to the auction (as the league's sheet has every 2026 auction deal), true = an RFA
      bands: [[100, 290, 1], [300, 440, 2], [450, 740, 3], [750, 990, 4], [1000, 1390, 5], [1400, null, 6]],
      startAt: 0,                  // when nominations open on their own (0 = when the commissioner starts it)
      stepTiers: [],               // bigger steps from a price up: [[from, step], ...] (e.g. [[500, 25]]: $0.25M from $5.0M)
      unit: 1,                     // bids in whole multiples of this ($0.01M = any amount)
      maxBid: 0,                   // the most anyone can bid on one player (0 = no limit)
      outbid: 'same',              // a team outbid on a player, with a max waiting on another too, and money for one of them: the max on the 'same' player answers first, or the one whose 'clock' ends first (an auction from before this setting has none: 'clock')
      test: false,                 // a test auction: marked as one everywhere, can be started over with one tap; chosen at the setup only
      bots: false,                 // in a test: the computer plays every team nobody has signed in to
      remind: false,               // the commissioner can remind teams that have a nomination and haven't used it (the server's alerts.js)
      lockRules: false,            // once the auction starts, settings change only with "anyway" (and the log says so)
      caps: [],                    // the salary cap for each season from firstSeason on; empty = budgets typed in directly
      callsWho: 'teams',           // who makes the contract calls before it opens: 'teams' (each its own) or 'cm' (the commissioner)
      callsBy: 0,                  // when the teams' calls close (0 = when the auction opens)
      callsDef: 'proj',            // a call not made by the start: the default one that came with the setup stands ('proj') or he's let go ('pool')
      futureCap: 'warn'            // later seasons over the cap: 'off', 'warn' (the room says so) or 'block' (refused)
    };
  };
  var TZ_OK = Object.create(null);   // (a plain object knows "constructor": that passed as a time zone, and with it every bid and every clock failed)
  function tzOk(tz) {
    if (TZ_OK[tz] !== undefined) return TZ_OK[tz];
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); TZ_OK[tz] = true; } catch (e) { TZ_OK[tz] = false; }
    return TZ_OK[tz];
  }
  var isInt = function (x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; };
  function intIn(x, lo, hi) { return isInt(x) && x >= lo && x <= hi; }
  function str(x, n) { return typeof x === 'string' && x.length <= n; }
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  // an id sent with an action: text or a number, and not a name every object has ("constructor", "__proto__"), which a
  // plain look-up would find
  function badId(x) { return x != null && ((typeof x !== 'string' && typeof x !== 'number') || String(x) in Object.prototype); }
  // a settings change from the commissioner (or the setup): returns {set} with only the valid keys applied to a copy
  // of `old`, or {err} naming the first bad value
  A.cleanSettings = function (patch, old) {
    var s = JSON.parse(JSON.stringify(old || A.defaults())), p = patch || {}, k;
    var ints = { minBid: [1, 100000], step: [1, 10000], openSecs: [10, 30 * 86400], extSecs: [0, 30 * 86400], extMax: [0, 60 * 86400], nomPerTeam: [0, 50], maxLots: [0, 500],
      nomSecs: [0, 30 * 86400], htdPct: [0, 100], minSalary: [0, 100000] };
    for (k in p) {
      if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
      var v = p[k];
      if (own(ints, k)) { if (!intIn(v, ints[k][0], ints[k][1])) return { err: badSetting(k, ints[k][0], ints[k][1]) }; s[k] = v; }
      else if (k === 'name') { if (!str(v, 80) || !v.trim()) return { err: 'The auction needs a name (up to 80 characters)' }; s.name = v.trim(); }
      else if (k === 'firstSeason') { if (!str(v, 7) || !/^\d{4}-\d{2}$/.test(v)) return { err: 'First season looks like 2027-28' }; s.firstSeason = v; }
      else if (k === 'sleepBids' || k === 'reserve' || k === 'lockRules' || k === 'test' || k === 'bots' || k === 'wonRfa' || k === 'remind') s[k] = !!v;
      else if (k === 'unit') { if (!intIn(v, 1, 10000)) return { err: 'Bids in units of $0.01M to $100M' }; s.unit = v; }
      else if (k === 'maxBid') { if (!intIn(v, 0, 1e6)) return { err: 'The most anyone can bid is $0 (no limit) to $10,000M' }; s.maxBid = v; }
      else if (k === 'futureCap') { if (v !== 'off' && v !== 'warn' && v !== 'block') return { err: 'Later seasons over the cap: off, warn or block' }; s.futureCap = v; }
      else if (k === 'outbid') { if (v !== 'same' && v !== 'clock') return { err: 'Money for one of two max bids: the same player first, or the clock that ends first' }; s.outbid = v; }
      else if (k === 'extMode') { if (v !== 'least' && v !== 'add') return { err: 'A new high bid leaves at least a time on the clock, or adds to it' }; s.extMode = v; }
      else if (k === 'callsWho') { if (v !== 'teams' && v !== 'cm') return { err: 'Contract calls are made by the teams or the commissioner' }; s.callsWho = v; }
      else if (k === 'callsBy') { if (!(v === 0 || intIn(v, 1e12, 1e13))) return { err: 'The time contract calls close is not a time' }; s.callsBy = v; }
      else if (k === 'callsDef') { if (v !== 'proj' && v !== 'pool') return { err: 'A contract call not made: the default one stands, or he goes into the pool' }; s.callsDef = v; }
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
      else if (k === 'tokenTo') { if (v !== 'nominator' && v !== 'winner') return { err: 'A sold player\'s nomination goes back to whoever put him up or whoever won him' }; s.tokenTo = v; }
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
  var FMT = Object.create(null);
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
  // the first whole minute at or after ms when the pause is on (want) or off. On the day of a daylight-saving change the
  // plain sum lands an hour out, or on a time of day that night doesn't have: then the minutes are walked
  function nextFlip(set, ms, want) {
    var sl = set.sleep, target = want ? sl.from : sl.to, d = (target - localMin(ms, sl.tz) + 1440) % 1440, c = ms - (ms % 60000) + d * 60000;
    if (c < ms) c += 1440 * 60000;
    if (localMin(c, sl.tz) === target) return c;
    var t = Math.ceil(ms / 60000) * 60000;
    for (var i = 0; i < 3000 && A.asleep(set, t) !== want; i++) t += 60000;
    return t;
  }
  // when the clocks next run again (ms itself if they're running)
  A.wakeAt = function (set, ms) { return A.asleep(set, ms) ? nextFlip(set, ms, false) : ms; };
  A.sleepAt = function (set, ms) { return sleepOn(set) ? nextFlip(set, ms, true) : 0; };
  // ms of clock time from t: the instant the clock reaches it, skipping the overnight pauses
  A.addAwake = function (set, t, ms) {
    if (!sleepOn(set) || ms <= 0) return t + Math.max(0, ms);
    for (var guard = 0; guard < 2000; guard++) {
      if (A.asleep(set, t)) { t = nextFlip(set, t, false); continue; }
      var s = nextFlip(set, t, true);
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
    var t = a, tot = 0;
    for (var guard = 0; guard < 4000 && t < b; guard++) {
      if (A.asleep(set, t)) { t = Math.min(b, nextFlip(set, t, false)); continue; }
      var s = nextFlip(set, t, true); if (s <= t) s = t + 60000;
      var e = Math.min(b, s); tot += e - t; t = e;
    }
    return tot;
  };

  // ------------------------------------------------------------------ setup
  var ID_RE = /^[A-Za-z0-9_.*-]{1,40}$/, TEAM_RE = /^[A-Za-z0-9_.-]{1,20}$/;
  function cleanPlayer(x, teams) {
    if (!x || typeof x !== 'object') return { err: 'A player entry is not an object' };
    if (badId(x.id)) return { err: 'A player id is letters, digits and . _ - *' };
    var id = String(x.id == null ? '' : x.id);
    if (!ID_RE.test(id)) return { err: 'Player id "' + id.slice(0, 40) + '" can only use letters, digits and . _ - *' };
    if (!str(x.n, 60) || !String(x.n).trim()) return { err: 'Player ' + id + ' needs a name (up to 60 characters)' };
    var p = { id: id, n: String(x.n).trim(), pos: str(x.pos, 12) ? x.pos : '', nhl: str(x.nhl, 12) ? x.nhl : '' };
    if (isInt(x.age) && x.age > 0 && x.age < 60) p.age = x.age;
    if (isInt(x.v) && x.v >= 0 && x.v < 1e6) p.v = x.v;               // HQ's own price estimate ($0.01M): the computer's teams bid by it, and the recap compares with it once all is over. No page shows it before (A.poolFor)
    if (str(x.note, 120) && x.note) p.note = x.note;
    if (x.htd != null && x.htd !== '') { if (badId(x.htd) || !teams[x.htd]) return { err: 'Player ' + p.n + ': hometown team ' + (badId(x.htd) ? '' : x.htd + ' ') + 'is not in the auction' }; p.htd = x.htd; }
    if (str(x.from, 20) && x.from) p.from = x.from;                     // his last fantasy team, for reference
    return { p: p };
  }
  // setup = {id, settings, teams: [{t, name, abbr, color, budget, spots, cap?}], pool: [player], calls?: [call], order?, asof?,
  //          lastAt?: {at, end} (the last players at a set time: as cm.lastat {to, end})}
  A.create = function (setup, at) {
    if (!setup || typeof setup !== 'object') throw new Error('No auction to set up');
    var cs = A.cleanSettings(setup.settings || {}, A.defaults()); if (cs.err) throw new Error(cs.err);
    if (!Array.isArray(setup.teams) || setup.teams.length < 2 || setup.teams.length > 40) throw new Error('An auction needs 2 to 40 teams');
    var teams = [], have = {};
    setup.teams.forEach(function (x) {
      if (!x || !TEAM_RE.test(String(x.t))) throw new Error('Team code "' + String(x && x.t).slice(0, 20) + '" can only use letters, digits and . _ -');
      if (have[x.t]) throw new Error('Team ' + x.t + ' is listed twice');
      if (!intIn(x.budget, -1e6, 1e6)) throw new Error('Team ' + x.t + ': budget must be a whole number of $0.01M');
      if (!intIn(x.spots, -99, 99)) throw new Error('Team ' + x.t + ': open spots must be a whole number up to 99');   // under 0: over the roster limit going in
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
    if (/^\d{4}-\d{2}-\d{2}$/.test(setup.asof || '')) S.asof = setup.asof;   // the day of the rosters it was set up from
    if (setup.calls != null) {
      if (!Array.isArray(setup.calls) || setup.calls.length > 400) throw new Error('Contract calls: a list of up to 400');
      if (setup.calls.length) S.calls = [];
      setup.calls.forEach(function (x) { var c = cleanCall(S, x, have); if (c.err) throw new Error(c.err); if (callOf(S, c.c.id)) throw new Error('Player ' + c.c.id + ' has two contract calls'); S.calls.push(c.c); });
    }
    teams.forEach(function (x) { if (x.cap) x.hq = { com: x.cap.com.slice(), adj: x.cap.adj.slice(), spots: x.spots }; });   // what HQ said, so cm.sync can tell the commissioner's own changes
    recap(S);
    logE(S, at, { k: 'setup', x: teams.length + ' teams, ' + setup.pool.length + ' players in the pool' });
    if (S.settings.startAt) logE(S, at, { k: 'note', x: 'Scheduled to open ' + new Date(S.settings.startAt).toISOString() });
    if (setup.lastAt != null) {
      var la = setup.lastAt, no = !la || typeof la !== 'object' ? 'not a day and a time' : A.lastAtErr(S, la.at, at);
      if (no) throw new Error('Last players at a set time: ' + no);
      setLastAt(S, { to: la.at, end: la.end }, at);
    }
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
        if (r.est) { row.est = 1; if (intIn(r.ek, 0, 14)) row.ek = r.ek; }   // (part of it is HQ's projection, from season ek of c on)
        if (r.id != null && ID_RE.test(String(r.id))) row.id = String(r.id);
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
  // ------------------------------------------------------------------ contract calls (before the auction opens)
  // a call: {id, t, n, pos, nhl, age, v, htd, kind: 'rfa' (an RFA deal is up), 'elc' (his ELC is up) or 'grad' (a $0 prospect
  // past the games line, who signs an ELC), sal: what he makes now, opts: [[years, salary]] (the league's prices), proj: the
  // years by default (0 = let go), base: what the cap sheet carries for him until the call is made {c: [per season], sp: a
  // roster spot, pool: in the pool}, row: his line on the cap sheet; pick: the years once made (0 = let go, -1 = a prospect
  // who didn't graduate after all: stays at $0), a: the salary, by: 't' the team, 'c' the commissioner, 'd' not made by the start}
  function cleanCall(S, x, teams) {
    if (!x || typeof x !== 'object') return { err: 'A contract call is not an object' };
    var p = cleanPlayer(x, teams); if (p.err) return p;
    var c = p.p; if (badId(x.t) || !teams[x.t]) return { err: 'Contract call on ' + c.n + ': no such team' };
    c.t = x.t; delete c.from; delete c.note;
    if (x.kind !== 'rfa' && x.kind !== 'elc' && x.kind !== 'grad') return { err: 'Contract call on ' + c.n + ': what kind?' };
    c.kind = x.kind;
    if (intIn(x.sal, 0, 1e6)) c.sal = x.sal;
    if (!Array.isArray(x.opts) || !x.opts.length || x.opts.length > 8 || !x.opts.every(function (o) { return Array.isArray(o) && intIn(o[0], 1, 8) && intIn(o[1], 0, 1e6); })) return { err: 'Contract call on ' + c.n + ': its options are not [years, salary]' };
    c.opts = x.opts.map(function (o) { return [o[0], o[1]]; });
    c.proj = intIn(x.proj, 0, 8) && (x.proj === 0 || c.opts.some(function (o) { return o[0] === x.proj; })) ? x.proj : 0;
    var b = x.base || {}, bc = Array.isArray(b.c) ? b.c : [];
    if (bc.length > 15 || !bc.every(function (y) { return y === null || intIn(y, 0, 1e6); })) return { err: 'Contract call on ' + c.n + ': what the cap sheet has for him is not amounts' };
    c.base = { c: bc.map(function (y) { return y || 0; }), sp: b.sp ? 1 : 0, pool: S.pool[c.id] ? 1 : 0 };
    var T = teamOf(S, c.t), row = T.cap && T.cap.sheet ? T.cap.sheet.filter(function (r) { return r.id === c.id; })[0] : null;
    if (row) c.row = JSON.parse(JSON.stringify(row));
    return { c: c };
  }
  function callOf(S, pid) { var L = S.calls || []; for (var i = 0; i < L.length; i++) if (L[i].id === pid) return L[i]; return null; }
  A.call = callOf;
  // what a call puts on its team now: salary per season, a roster spot, in the pool or not
  function callNow(c) { return c.pick == null ? c.base || c.now : callAs(c.pick, c.a); }   // (now: on the page, from the view)
  function callAs(y, amt) {
    if (y <= 0) return { c: [], sp: 0, pool: y === 0 ? 1 : 0 };
    var a = []; for (var k = 0; k < y; k++) a.push(amt);
    return { c: a, sp: 1, pool: 0 };
  }
  A.callNow = callNow;
  A.callCt = function (c) { return c.kind === 'grad' || (c.kind === 'elc' && c.pick === 1) ? 'ELC1' : 'RFA1'; };
  A.callsOpen = function (S) { return (S.calls || []).filter(function (c) { return c.pick == null; }); };
  // the price of keeping him for y years (undefined when the rules have none)
  A.callPrice = function (c, y) { var o = c.opts.filter(function (z) { return z[0] === y; })[0]; return o ? o[1] : undefined; };
  function callTxt(c) { return c.pick == null ? 'no decision yet' : c.pick < 0 ? 'stays at $0 in the minors (didn\'t graduate)' : !c.pick ? 'let go, into the pool' : 'kept for ' + c.pick + ' year' + (c.pick === 1 ? '' : 's') + ' at ' + A.fmtM(c.a); }
  A.callTxt = callTxt;
  // a team's committed salaries, budget and open spots go from one of these to the other
  function capMove(S, T, was, now) {
    var k, n = Math.max(was.c.length, now.c.length);
    T.spots += was.sp - now.sp;
    if (T.cap) {
      for (k = 0; k < n; k++) T.cap.com[k] = (T.cap.com[k] || 0) - (was.c[k] || 0) + (now.c[k] || 0);
      for (k = 0; k < T.cap.com.length; k++) T.cap.com[k] = T.cap.com[k] || 0;
    }
    if (T.cap && A.capsOn(S)) T.budget = S.settings.caps[0] + (T.cap.adj[0] || 0) - (T.cap.com[0] || 0); else T.budget += (was.c[0] || 0) - (now.c[0] || 0);
  }
  // a hometown team the commissioner set by hand goes along to HQ's new list, and to the player's contract call
  function handHtd(o, n) { if (!o || !o.hh || !n) return; n.hh = 1; if (o.htd) n.htd = o.htd; else delete n.htd; }
  // make (or take back: pick null) a call: the team's cap sheet, budget and open spots, and the pool, follow
  function setCall(S, c, pick, a) {
    var T = teamOf(S, c.t), was = callNow(c), k;
    if (pick == null) { delete c.pick; delete c.a; } else { c.pick = pick; if (pick > 0) c.a = a; else delete c.a; }
    var now = callNow(c);
    capMove(S, T, was, now);
    if (T.cap && T.cap.sheet) {
      T.cap.sheet = T.cap.sheet.filter(function (r) { return r.id !== c.id; });
      var row = pick == null ? (c.row ? JSON.parse(JSON.stringify(c.row)) : null) : pick > 0 ? { n: c.n, c: now.c.slice(), pos: c.pos, ct: A.callCt(c), id: c.id } : null;
      if (row) { for (k = 0; k < T.cap.sheet.length && (T.cap.sheet[k].c[0] || 0) >= (row.c[0] || 0); k++); T.cap.sheet.splice(k, 0, row); }
    }
    if (now.pool && (!S.pool[c.id] || S.pool[c.id].out)) {
      var p = { id: c.id, n: c.n, pos: c.pos, nhl: c.nhl };
      if (c.age != null) p.age = c.age; if (c.v != null) p.v = c.v; if (c.htd) p.htd = c.htd; if (c.hh) p.hh = 1; p.from = c.t;
      S.pool[c.id] = p; S.pv++;
    } else if (!now.pool && S.pool[c.id]) { delete S.pool[c.id]; S.pv++; S.teams.forEach(function (x) { delete S.maxes[x.t][c.id]; }); }
  }
  // the commissioner's (or the start's) own check of a call: '' or why not
  function callBad(S, c, y, a) {
    if (y === null && S.status !== 'setup') return 'The auction has started: ' + c.n + ' is kept or let go';
    if (y === null) return soldOf(S, c.id) ? c.n + ' is already sold: give the sale back first' : '';
    if (!isInt(y) || y < -1 || y > 8) return 'Keep ' + c.n + ' for 1 to 8 years, or let him go (0)';
    if (y === -1 && c.kind !== 'grad') return c.n + ' isn\'t a prospect: keep him or let him go';
    if (y > 0 && !(isInt(a) && a >= 0 && a <= 1e6)) return 'Type ' + poss(c.n) + ' salary for ' + y + ' year' + (y === 1 ? '' : 's') + ': the rules have no price for that';
    if (openLotOfPid(S, c.id)) return c.n + ' is up for bids: take him down first';
    if (soldOf(S, c.id)) return c.n + ' is already sold: give the sale back first';
    if (c.to) return goneTxt(S, c.n, c.to);
    return '';
  }
  // would these calls ([{c, y, a}]) put a team over its cap or roster (or further over it) with the players it has won and leads?
  // The team, or null. Before the start that is the sales the commissioner entered: a team with none is still working out its
  // roster, and nothing stops it. Tried on the sums alone, so a refused call has touched nothing
  function callsOver(S, todo) {
    var left = function (x) { return limits(S, x.t); };
    var was = S.teams.map(left), keep = S.teams.map(function (x) { return { cap: x.cap, spots: x.spots, budget: x.budget }; });
    S.teams.forEach(function (x) { if (x.cap) x.cap = Object.assign({}, x.cap, { com: x.cap.com.slice() }); });
    todo.forEach(function (z) { capMove(S, teamOf(S, z.c.t), callNow(z.c), z.y === null ? z.c.base : callAs(z.y, z.a)); });
    var bad = S.teams.filter(function (x, i) {
      var r = A.room(S, x.t);
      return (S.status !== 'setup' || r.won + r.leads > 0) && left(x).some(function (v, k) { return v < 0 && v < was[i][k]; });
    });
    S.teams.forEach(function (x, i) { x.cap = keep[i].cap; if (!x.cap) delete x.cap; x.spots = keep[i].spots; x.budget = keep[i].budget; });
    return bad[0] || null;
  }
  // what must not go (further) under zero: a team's money, its spots and, when they bind, its later seasons
  function limits(S, t) {
    var r = A.room(S, t), o = [r.money, r.spotsLeft], k;
    if (S.settings.futureCap === 'block') for (k = 1; k < S.settings.caps.length; k++) o.push(A.seasonRoom(S, t, k) || 0);
    return o;
  }
  function logCall(S, at, c, cm) { var e = { k: 'call', t: c.t, p: c.id, n: c.n, y: c.pick == null ? null : c.pick, x: callTxt(c) }; if (c.pick > 0) e.a = c.a; if (cm) e.cm = 1; logE(S, at, e); }
  // the auction opens: a call nobody made becomes the default one, or lets him go (settings.callsDef)
  function settleCalls(S, at) {
    A.callsOpen(S).forEach(function (c) {
      var y = S.settings.callsDef === 'pool' ? 0 : c.proj;
      setCall(S, c, y, y ? A.callPrice(c, y) : 0); c.by = 'd'; c.at = at;
      logE(S, at, { k: 'call', t: c.t, p: c.id, n: c.n, y: c.pick, a: c.pick > 0 ? c.a : undefined, d: 1, x: callTxt(c) + ' (no call made by the start: ' + (S.settings.callsDef === 'pool' ? 'let go' : 'the default') + ')' });
    });
  }
  A.capsOn = function (S) { return !!(S.settings.caps && S.settings.caps.length); };
  // the step over a bid: the base step, or a bigger one from a price up
  A.stepAt = function (set, bid) { var s = set.step; (set.stepTiers || []).forEach(function (r) { if (bid >= r[0]) s = r[1]; }); return s; };
  // (a price set before the commissioner changed the unit may be between two units: the next bid is the next whole one)
  function over(set, bid) { var u = set.unit || 1, n = bid + A.stepAt(set, bid); return n % u ? n + u - n % u : n; }
  A.nextBid = function (S, L) { return over(S.settings, L.bid); };
  // ------------------------------------------------------------------ reading the state
  function teamOf(S, t) { for (var i = 0; i < S.teams.length; i++) if (S.teams[i].t === t) return S.teams[i]; return null; }
  A.team = teamOf;
  function lotOf(S, id) { for (var i = 0; i < S.lots.length; i++) if (S.lots[i].id === id) return S.lots[i]; return null; }
  function openLotOfPid(S, pid) { for (var i = 0; i < S.lots.length; i++) if (S.lots[i].pid === pid) return S.lots[i]; return null; }
  function soldOf(S, pid) { for (var i = 0; i < S.done.length; i++) if (S.done[i].pid === pid && !S.done[i].ret) return S.done[i]; return null; }
  A.lot = lotOf; A.openLot = openLotOfPid; A.sale = soldOf;
  // the team that has him now: the one that won him, or the one he was traded to since (cm.trade). A sale stays its winner's (d.by)
  function holder(d) { return d.to || d.by; }
  A.holder = holder;
  A.term = function (S, bid) { var b = S.settings.bands, y = 1; for (var i = 0; i < b.length; i++) if (bid >= b[i][0]) y = b[i][2]; return y; };
  A.htdTeam = function (S, pid) { var p = S.pool[pid]; return p && p.htd ? p.htd : null; };
  // what the winning team pays: the bid, less the hometown discount for the team holding it (never under the minimum)
  A.payFor = function (S, t, pid, bid) {
    if (!t || A.htdTeam(S, pid) !== t || !S.settings.htdPct) return bid;
    // the discount never takes a salary under the lowest one; a bid under that already is paid as it is
    return Math.min(bid, Math.max(S.settings.minSalary, Math.round(bid * (100 - S.settings.htdPct) / 100)));
  };
  A.thru = function (S, term) { var y = +String(S.settings.firstSeason).slice(0, 4) + term - 1; return y + '-' + String(y + 1).slice(2); };
  A.season = function (S, k) { return A.thru(S, k + 1); };
  // cap room in season k (0 = the first) after what team t has committed, won and leads; null without a cap for it.
  // skipLot: leave that lot out (the team's own lot when it bids on it again)
  A.seasonRoom = function (S, t, k, skipLot) {
    var tm = teamOf(S, t), caps = S.settings.caps || [];
    if (!tm || !tm.cap || caps[k] == null || !caps.length) return null;
    var r = caps[k] + (tm.cap.adj[k] || 0) - (tm.cap.com[k] || 0);
    S.done.forEach(function (d) { if (holder(d) === t && !d.ret && !d.void && d.term > k) r -= d.pay; });
    S.lots.forEach(function (l) { if (l.by === t && l !== skipLot && A.term(S, l.bid) > k) r -= A.payFor(S, t, l.pid, l.bid); });
    return r;
  };
  // the later seasons team t is already over the cap in (what it won and leads): [k]
  A.futureOver = function (S, t) {
    var out = [], n = (S.settings.caps || []).length;
    for (var k = 1; k < n; k++) { var r = A.seasonRoom(S, t, k); if (r != null && r < 0) out.push(k); }
    return out;
  };
  // what a team has left: its money and, with futureCap = 'block', its room under each later season's cap
  function leftOf(S, t) {
    var out = [A.room(S, t).money];
    if (S.settings.futureCap === 'block') for (var k = 1; k < (S.settings.caps || []).length; k++) out.push(A.seasonRoom(S, t, k));
    return out;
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
  // a team's money and spots: the players it has from the auction (won, paid), leading (open lots it leads, at what they'd pay), what is left.
  // low: how far the players it leads are under the minimum bid (a hometown player at $1.0M costs $0.9M). Outbid on one, his spot
  // needs the whole minimum again, so with 'reserve' that much is kept too until he's won. An auction from before that rule (and from before
  // the 'outbid' setting, of the same night) goes on without it, or its records would play back to another auction
  A.room = function (S, t, skipLot) {
    var tm = teamOf(S, t), won = 0, paid = 0, leads = 0, lead = 0, low = 0;
    if (!tm) return null;
    S.done.forEach(function (d) { if (holder(d) === t && !d.ret && !d.void) { won++; paid += d.pay; } });
    S.lots.forEach(function (l) { if (l.by === t && l !== skipLot) { var p = A.payFor(S, t, l.pid, l.bid); leads++; lead += p; if (S.settings.outbid) low += Math.max(0, S.settings.minBid - p); } });
    return { won: won, paid: paid, leads: leads, lead: lead, money: tm.budget - paid - lead, spotsLeft: tm.spots - won - leads, low: low };
  };
  // a sale that goes (given back, corrected to another team, or reopened and lost to a higher bid): its team gets back what it paid and an
  // open spot. For a player won for less than the minimum bid (a hometown one at $0.9M) that is too little for the spot, once the rest
  // was spent on others. {t, name, short, spots, min} when it would be short and wasn't, or not by as much; null else
  A.backShort = function (S, id) {
    var set = S.settings, d = S.done.filter(function (x) { return x.id === id && !x.ret && !x.void; })[0]; if (!d || d.to || !set.reserve || S.status === 'done' || !teamOf(S, d.by)) return null;
    var need = function (r) { return Math.max(0, Math.max(0, r.spotsLeft) * set.minBid + r.low - r.money); }, was = A.room(S, d.by), now = Object.assign({}, was, { money: was.money + d.pay, spotsLeft: was.spotsLeft + 1 }), n = need(now);
    return n > need(was) ? { t: d.by, name: nameOf(S, d.by), short: n, spots: now.spotsLeft, min: set.minBid } : null;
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
    var room = r.money - (set.reserve ? (r.spotsLeft - 1) * set.minBid + r.low : 0);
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
  // a max that isn't used up but can't go on: the money (or a spot, or a later season's cap) for one more bid is somewhere else.
  // m: the max; '' when it isn't so (it leads, it was topped, or it only waits for a pause or the night to end)
  A.maxHeld = function (S, t, L, m) {
    if (!t || L.by === t || !(m > L.bid)) return '';
    var ci = capInfo(S, t, L.pid); if (ci.cap > L.bid) return '';
    return ci.why === 'spots' ? 'you have no open spot left' : ci.cap < S.settings.minBid ? 'you can\'t bid on him now' : 'the most you can bid on him now is ' + A.fmtM(ci.cap);
  };
  A.myMax = function (S, t, pid) { var m = (S.maxes[t] || {})[pid]; return m ? m.a : 0; };
  A.available = function (S, pid) { var p = S.pool[pid]; return !!p && !p.out && !openLotOfPid(S, pid) && !soldOf(S, pid); };
  A.openBy = function (S, t) { return S.lots.filter(function (l) { return l.nomBy === t && !l.noTok; }).length; };   // nominations out: a lot that gives none back isn't one
  var LASTNO = 'No new players: the commissioner called the last ones';
  // no nominations at all: the commissioner puts everybody up
  A.noNoms = function (set) { return set.nomMode === 'tokens' && !set.nomPerTeam && set.tokenTo !== 'winner'; };
  // can this team put a player up now? '' or the reason in words
  A.canNominate = function (S, t, at) {
    var set = S.settings;
    if (S.status === 'setup') return set.startAt ? 'Nominations open ' + new Date(set.startAt).toUTCString() : 'The auction hasn\'t started';
    if (S.status === 'done') return 'The auction is over';
    if (S.last) return LASTNO;
    if (S.paused) return S.paused.away ? 'Paused while you were away: press Go on' : 'The commissioner has paused the auction';
    if (S.lastAt && at >= S.lastAt.at) return LASTNO;   // (in the moment before the clock looks and calls them)
    if (!set.sleepBids && A.asleep(set, at)) return 'The room is closed overnight';
    if (set.maxLots && S.lots.length >= set.maxLots) return 'The board is full (' + (set.maxLots === 1 ? 'one player' : set.maxLots + ' players') + ' up at a time): wait for ' + (set.maxLots === 1 ? 'him' : 'one') + ' to be sold';
    var r = A.room(S, t);
    if (!r) return 'No such team';
    if (r.spotsLeft < 1) return 'No open roster spots left (counting the players you lead)';
    if (!canOpen(S, t)) return 'Not enough budget left to open a bid at the minimum';
    if (set.nomMode === 'turns') { var cur = S.turn && S.order[S.turn.i]; if (cur !== t) return cur ? 'It\'s ' + poss(nameOf(S, cur)) + ' turn to nominate' : 'Nobody is on the clock to nominate'; }
    else if ((S.tok[t] || 0) < 1) return A.noNoms(set) ? 'The commissioner puts the players up in this auction' : 'No nominations left: one comes back when ' + (set.tokenTo === 'winner' ? 'you win a player' : 'a player you put up is sold');
    return '';
  };
  function nameOf(S, t) { var x = teamOf(S, t); return x ? x.name : t; }
  A.name = nameOf;

  // ------------------------------------------------------------------ a trade while the auction is on (cm.trade; the rule: docs/AUCTION_ROOM.md)
  // S.trades: [{id, at, t: [two teams], mv: [[what the first gives], [what the second gives]], cap: [[cap space by season], [...]],
  // note, u: 1 = taken back}]. mv: {p, n, a: his salary in the first season, w: 1 = from the auction (his sale's d.to changes; else
  // his row on the cap sheet moves), s: which sale of his that was (its id and time: a trade isn't about a later sale)}
  function rowOf(T, pid) { var L = (T.cap && T.cap.sheet) || [], i; for (i = 0; i < L.length; i++) if (L[i].id === pid) return L[i]; return null; }
  // does his contract take a roster spot: it runs in the first season, and not in the minors
  function rowSpot(r) { return isInt(r.c[0]) && r.ct !== 'MNR' ? 1 : 0; }
  // what team t can give, for the form: [{p, n, pos, w, a, c: [by season], sp}], the dearest first
  A.tradable = function (S, t) {
    var T = teamOf(S, t), out = []; if (!T) return out;
    S.done.forEach(function (d) { if (d.ret || d.void || holder(d) !== t) return; var p = S.pool[d.pid] || { n: d.pid }, c = []; for (var k = 0; k < d.term; k++) c.push(d.pay); out.push({ p: d.pid, n: p.n, pos: p.pos || '', w: 1, a: d.pay, c: c, sp: 1 }); });
    ((T.cap && T.cap.sheet) || []).forEach(function (r) { if (r.id && !S.done.some(function (d) { return d.pid === r.id && !d.ret; }) && !openLotOfPid(S, r.id)) out.push({ p: r.id, n: r.n, pos: r.pos || '', w: 0, a: r.c[0] || 0, c: r.c.map(function (x) { return x || 0; }), sp: rowSpot(r) }); });
    return out.sort(function (a, b) { return b.a - a.a || (a.n < b.n ? -1 : 1); });
  };
  function plName(S, pid) { var p = S.pool[pid] || callOf(S, pid); if (p) return p.n; for (var i = 0, r; i < S.teams.length; i++) if ((r = rowOf(S.teams[i], pid))) return r.n; return 'That player'; }
  function goneTxt(S, n, t) { return n + ' was traded to ' + nameOf(S, t) + ' since: take that trade back first'; }
  // the trade somebody asks for ({sides: [{t, pids, cap}, {t, pids, cap}], note}): a string says why it can't be one
  function readTrade(S, a) {
    var sd = a.sides, caps = A.capsOn(S) ? S.settings.caps.length : 1, x = { t: [], mv: [[], []], cap: [[], []] }, seen = {}, n = 0, i, k, T, U, L, C;
    if (!Array.isArray(sd) || sd.length !== 2 || !sd.every(function (o) { return o && typeof o === 'object' && !badId(o.t) && teamOf(S, o.t); })) return 'Pick both teams';
    if (sd[0].t === sd[1].t) return 'Pick two different teams';
    if (a.note != null && !str(a.note, 120)) return 'The note is up to 120 characters';
    for (i = 0; i < 2; i++) {
      T = teamOf(S, sd[i].t); U = teamOf(S, sd[1 - i].t); L = sd[i].pids == null ? [] : sd[i].pids; C = sd[i].cap == null ? [] : sd[i].cap; x.t.push(T.t);
      if (!Array.isArray(L) || L.length > 30 || L.some(function (p) { return p == null || badId(p); })) return 'A team gives up to 30 players';
      for (k = 0; k < L.length; k++) {
        var pid = String(L[k]), d = soldOf(S, pid), r = d ? null : rowOf(T, pid), nm = r ? r.n : plName(S, pid);
        if (seen[pid]) return nm + ' is in the trade twice';
        seen[pid] = 1;
        if (openLotOfPid(S, pid)) return nm + ' is up for bids: he can be traded once he\'s sold';
        if (d && holder(d) !== T.t) return nm + ' is with ' + nameOf(S, holder(d)) + ', not ' + T.name;
        if (!d && !r) return nm + ' isn\'t on ' + poss(T.name) + ' cap sheet, and ' + T.name + ' didn\'t get him in this auction';
        if (r && !(U.cap && U.cap.sheet)) return U.name + ' has no list of contracts here, so ' + nm + ' can\'t go onto it: change both teams by hand';
        x.mv[i].push(d ? { p: pid, n: nm, a: d.pay, w: 1, s: d.id + ':' + d.soldAt } : { p: pid, n: nm, a: r.c[0] || 0 }); n++;
      }
      if (!Array.isArray(C) || !C.every(function (v) { return v == null || intIn(v, 0, 1e6); })) return 'Type the cap space in $M';
      for (k = 0; k < C.length; k++) {
        if (!C[k]) continue;
        if (k >= caps || (k && !(T.cap && U.cap))) return 'There is no ' + A.season(S, k) + ' cap in this auction to trade space under';
        for (; x.cap[i].length < k;) x.cap[i].push(0);
        x.cap[i].push(C[k]); n++;
      }
    }
    if (!n) return 'Pick a player or type some cap space. Picks and prospects at $0 don\'t touch the cap: a trade of only those doesn\'t have to be entered';
    if (a.note && a.note.trim()) x.note = a.note.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
    return x;
  }
  function poss(n) { return n + (/s$/i.test(n) ? '\'' : '\'s'); }
  // carry a trade out, or (back) take it back
  function doTrade(S, x, back) {
    [0, 1].forEach(function (i) {
      var G = teamOf(S, x.t[back ? 1 - i : i]), H = teamOf(S, x.t[back ? i : 1 - i]);   // gives, gets
      x.mv[i].forEach(function (m) {
        if (m.w) { var d = soldOf(S, m.p); if (H.t === d.by) delete d.to; else d.to = H.t; return; }
        var r = rowOf(G, m.p), has = { c: r.c, sp: rowSpot(r) }, none = { c: [], sp: 0 }, c = callOf(S, m.p), k;
        capMove(S, G, has, none); capMove(S, H, none, has);
        G.cap.sheet.splice(G.cap.sheet.indexOf(r), 1);
        for (k = 0; k < H.cap.sheet.length && (H.cap.sheet[k].c[0] || 0) >= (r.c[0] || 0); k++); H.cap.sheet.splice(k, 0, r);
        if (c) { if (H.t === c.t) delete c.to; else c.to = H.t; }
      });
      x.cap[i].forEach(function (v, k) {
        if (v) [[G, -v], [H, v]].forEach(function (y) {
          var T = y[0]; if (T.cap) { for (; T.cap.adj.length <= k;) T.cap.adj.push(0); T.cap.adj[k] = (T.cap.adj[k] || 0) + y[1]; }
          if (!k) T.budget += y[1];
        });
      });
    });
  }
  // the two teams as a trade would leave them, worked out on a copy: [{t, name, was: limits, now: limits, rooms: [[season, was, now]]}]
  function tradeLook(S, x, back) {
    var c = Object.assign({}, S), two = x.t.map(function (t) { return { t: t, name: nameOf(S, t), was: limits(S, t), s0: seasons(S, t) }; });
    function seasons(Z, t) { var r = A.room(Z, t), o = [r.money]; for (var k = 1; k < (S.settings.caps || []).length; k++) o.push(A.seasonRoom(Z, t, k)); return o; }
    c.teams = S.teams.map(function (T) { return x.t.indexOf(T.t) < 0 ? T : Object.assign({}, T, T.cap ? { cap: Object.assign({}, T.cap, { com: T.cap.com.slice(), adj: T.cap.adj.slice() }, T.cap.sheet ? { sheet: T.cap.sheet.slice() } : {}) } : {}); });
    c.done = S.done.map(function (d) { return Object.assign({}, d); }); if (S.calls) c.calls = S.calls.map(function (y) { return Object.assign({}, y); });
    doTrade(c, x, back);
    two.forEach(function (o) { o.now = limits(c, o.t); o.s1 = seasons(c, o.t); });
    return two;
  }
  // a team it would leave with less than nothing, and with less than before: the sentence, or ''
  function tradeShort(S, look) {
    for (var i = 0; i < 2; i++) for (var o = look[i], k = 0; k < o.now.length; k++) if (o.now[k] < 0 && o.now[k] < o.was[k]) {
      return o.name + ' would then ' + (k === 1 ? 'have ' + -o.now[1] + (o.now[1] === -1 ? ' player' : ' players') + ' more than it has roster spots for' : 'be ' + A.fmtM(-o.now[k]) + ' over ' + (k ? 'the ' + A.season(S, k - 1) + ' cap' : A.capsOn(S) ? 'its ' + S.settings.firstSeason + ' cap' : 'its budget')) + ', with the players it leads now';
    }
    return '';
  }
  // what the form shows before the button: {err} (it can't be one), or {x: in words, teams: [{t, money: [was, now], spots: [was, now],
  // seasons: [[was, now]]}], short: a team it would leave over, or ''}
  function lookAt(S, x, back) {
    var L = tradeLook(S, x, back);
    return { x: A.tradeTxt(S, x), short: tradeShort(S, L), teams: L.map(function (o) { return { t: o.t, money: [o.was[0], o.now[0]], spots: [o.was[1], o.now[1]], seasons: o.s0.map(function (v, k) { return [v, o.s1[k]]; }) }; }) };
  }
  A.tradeLook = function (S, a) { var x = readTrade(S, a); return typeof x === 'string' ? { err: x } : lookAt(S, x); };
  // "Kalamazoo Kangaroo gives X ($5.0M) and $1.0M of 2027-28 cap space to Upper Darby Rats for Y ($2.0M) (also: a 2028 2nd)"
  // what side i gives in trade x, in words ('' for nothing)
  A.tradeSide = function (S, x, i) {
    var L = x.mv[i].map(function (m) { return m.n + ' (' + (m.a ? A.fmtM(m.a) : '$0') + ')'; });
    x.cap[i].forEach(function (v, k) { if (v) L.push(A.fmtM(v) + ' of ' + (A.capsOn(S) ? A.season(S, k) + ' cap space' : 'budget')); });
    return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || '';
  };
  A.tradeTxt = function (S, x) {
    var side = function (i) { return A.tradeSide(S, x, i); }, i = side(0) ? 0 : 1, back = side(1 - i);
    return nameOf(S, x.t[i]) + ' gives ' + side(i) + ' to ' + nameOf(S, x.t[1 - i]) + (back ? ' for ' + back : '') + (x.note ? ' (also: ' + x.note + ')' : '');
  };
  function standing(S) { return (S.trades || []).filter(function (x) { return !x.u; }); }
  A.tradesOn = standing;
  // every player in a trade that counts: {his id: {t: the team that has him now, was: {the teams that gave him up: 1}}}
  A.tradedTo = function (S) {
    var o = {}; standing(S).forEach(function (x) { x.mv.forEach(function (L, i) { L.forEach(function (m) { var y = o[m.p] = o[m.p] || { was: {} }; y.t = x.t[1 - i]; y.was[x.t[i]] = 1; }); }); });
    return o;
  };
  // the trades that count, to enter on the fantasy site after the contracts (A.entries): ticked off the same way (cm.entered)
  A.tradeEntries = function (S) {
    return standing(S).map(function (x) { var o = { pid: 'trade:' + x.id, id: x.id, t: x.t.slice(), x: A.tradeTxt(S, x), at: x.at, sig: x.id + '|' + x.at }; o.ok = !!(S.ent && S.ent[o.pid] === o.sig); return o; });
  };
  // can trade x be taken back? '' or why not (anyway doesn't help)
  function backBad(S, x) {
    var L = standing(S), i, k, later = L.slice(L.indexOf(x) + 1);
    for (i = 0; i < 2; i++) for (k = 0; k < x.mv[i].length; k++) {
      var m = x.mv[i][k], T = teamOf(S, x.t[1 - i]), d = soldOf(S, m.p);
      if (later.some(function (y) { return y.mv[0].concat(y.mv[1]).some(function (z) { return z.p === m.p; }); })) return m.n + ' was traded again after that: take that trade back first';
      if (m.w && d && d.id + ':' + d.soldAt !== m.s) return m.n + ' was sold again since, so this trade can\'t be taken back: enter one the other way instead';
      if (m.w ? !d || holder(d) !== T.t : d || !rowOf(T, m.p)) return T.name + ' doesn\'t have ' + m.n + ' any more, so this trade can\'t be taken back: change the two teams by hand';
    }
    return '';
  }
  // ... and what taking it back would do, for the question before it: as A.tradeLook
  A.tradeBack = function (S, id) { var x = standing(S).filter(function (y) { return y.id === id; })[0], why = x ? backBad(S, x) : 'That trade isn\'t there to take back'; return why ? { err: why } : lookAt(S, x, 1); };
  // a team's money or spots changed under the players who are up: the max bids answer, and a team on the clock that can't nominate any more is passed over
  function refit(S, at) {
    var g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
    if (S.turn && !canTurn(S, S.order[S.turn.i])) nextTurn(S, at, S.turn.i);
  }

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
    // without g, the number of the change: private ones (a max, a queue) take one too, so a gap would tell of them.
    // (a line that says a message was taken off, or put back, brings that message as it is now: a page that has it already changes its own)
    return L.slice(lo, lo + (max || 5000)).map(function (e) { var m = e.k === 'msg' && msgAt(S, e.m); return m ? Object.assign({}, e, { now: noG(m) }) : noG(e); });
  };
  // (_o: the text of a message that was taken off. It stays in the server's own files)
  function noG(e) { if (e.g === undefined && e._o === undefined) return e; var o = {}; for (var k in e) if (k !== 'g' && k !== '_o') o[k] = e[k]; return o; }
  A.noG = noG;
  // the log as a page shows it, from one that has everything (the practice room's): without the lines that only bring a message's change
  A.shownLog = function (log) { return log.some(function (e) { return e.k === 'msg'; }) ? log.filter(function (e) { return e.k !== 'msg'; }) : log; };

  // ------------------------------------------------------------------ a chat message the commissioner took off
  // Its line stays where it was, with neither name nor text; what it said is kept beside it (_o, which leaves the server with nobody: noG)
  function msgIx(S, s) { for (var i = S.log.length - 1; i >= 0 && S.log[i].s >= s; i--) if (S.log[i].s === s) return S.log[i].k === 'chat' ? i : -1; return -1; }
  function msgAt(S, s) { var i = msgIx(S, s); return i < 0 ? null : S.log[i]; }
  // (the keys in the order they are written in: the saved state and the replayed one are compared to the letter)
  function msgLine(e, off) {
    var o = { k: 'chat' }, w = off ? { t: e.t, x: e.x } : e._o; if (off && e.cm) w.cm = e.cm;
    o.t = off ? '' : w.t; o.x = off ? 'The commissioner took a message off' : w.x; if (!off && w.cm) o.cm = w.cm;
    o.s = e.s; o.at = e.at; if (off) { o.rm = 1; o._o = w; }
    return o;
  }
  // a backup put back has the messages as they were then: one taken off since stays off (and one put back stays there)
  // (one the backup doesn't have yet is kept in `offs`, its number and time: a later backup put back after it, the first one being too old, has it)
  A.keepOff = function (R, S) {
    var left = (R.offs || []).concat(S.offs || []).filter(function (m) { var i = msgIx(R, m[0]), o = R.log[i], it = !!o && o.at === m[1]; if (it && !o.rm) R.log[i] = msgLine(o, true); return !it; });
    S.log.forEach(function (e) { if (e.rm) { var m = msgAt(R, e.s); if (!m || m.at !== e.at) left.push([e.s, e.at]); } });
    if (left.length) R.offs = left; else delete R.offs;
    S.log.forEach(function (e) { var i = e.k === 'chat' ? msgIx(R, e.s) : -1, o = R.log[i]; if (o && o.at === e.at && !o.rm !== !e.rm && (e.rm || o._o)) R.log[i] = JSON.parse(JSON.stringify(e)); });
  };

  // ------------------------------------------------------------------ bidding: undo points and the proxy (max) bids
  function cpMaxes(S, pid) { var o = {}; S.teams.forEach(function (x) { o[x.t] = sameMx(S.maxes[x.t][pid]); }); return o; }
  function sameMx(m) { if (!m) return null; var o = { a: m.a, at: m.at }; if (m.b) o.b = m.b; if (m.c) o.c = m.c; return o; }
  var sameMax = function (x, y) { return (!x && !y) || (!!x && !!y && x.a === y.a && x.at === y.at); };
  // before group g first changes lot L: what to put back if the commissioner undoes it
  function touch(S, L, g) {
    L._u = L._u || [];
    var top = L._u[L._u.length - 1];
    if (top && top.g === g) return;
    L._u.push({ g: g, bid: L.bid, by: L.by, ends: L.ends, n: L.n, leadAt: L.leadAt, _from: L._from, pre: cpMaxes(S, L.pid), post: null });
    if (L._u.length > UNDO_KEEP) L._u.shift();
  }
  function sealGroup(S, g) { S.lots.forEach(function (L) { var top = L._u && L._u[L._u.length - 1]; if (top && top.g === g && !top.post) top.post = cpMaxes(S, L.pid); }); }
  // when a bid or a max of team t on him counts as made, against equal ones: after those already there, whatever the machine's clock says by now
  // (put back by seconds, it made the later of two equal bids the first)
  function madeAt(S, t, pid, at) {
    var L = openLotOfPid(S, pid), was = L && L.by !== t ? [L._from || L.leadAt] : [];
    S.teams.forEach(function (x) { var m = x.t !== t && S.maxes[x.t][pid]; if (m) was.push(m.at); });
    return was.reduce(function (n, w) { return w >= n ? w + 1 : n; }, at);
  }
  // team t leads L with a bid typed at that moment
  function leadBy(S, L, t, at) { var m = madeAt(S, t, L.pid, at); L.by = t; L.leadAt = at; if (m > at) L._from = m; else delete L._from; }
  // (c: the commissioner entered it, for a manager who isn't there: the history says so of each bid it makes. The team's next change makes it the team's own)
  function setMax(S, t, pid, a, at, cm) {
    var cur = S.maxes[t][pid];
    if (!a) { delete S.maxes[t][pid]; return; }
    if (!cur || cur.a !== a) { cur = S.maxes[t][pid] = { a: a, at: madeAt(S, t, pid, at) }; if (cm) cur.c = 1; }
  }
  function byCm(S, L, t) { var m = S.maxes[t][L.pid]; return !!m && !!m.c; }
  // a new high bid's time: at least extSecs left, or extSecs more ('add': once per move, however far the max bids carry it)
  function bump(S, L, at, g) {
    var set = S.settings, ext = set.extSecs * 1000;
    if (set.extMode !== 'add') { L.ends = Math.max(L.ends, A.addAwake(set, at, ext)); return; }
    if (!ext || L.xg === g) return;
    L.xg = g;
    var e = A.addAwake(set, Math.max(L.ends, at), ext);   // (a clock already run out, its answer late: from now, or the other teams get no time at all)
    if (set.extMax) e = Math.max(L.ends, Math.min(e, A.addAwake(set, at, set.extMax * 1000)));
    L.ends = e;
  }
  // the teams that could lead lot L, best first: each one's max (the leader's own bid counts as one) held to what it can
  // afford, of equal ones the earlier. _from: when the max that made the leading bid was set, or an equal one he led over (private; none: he bid
  // by hand, at leadAt, see leadBy). Between equal maxes the lead goes by that, and it still does once the leader has taken his off
  function cands(S, L) {
    var out = [];
    S.teams.forEach(function (x, i) {
      var t = x.t, m = S.maxes[t][L.pid], a = m ? m.a : 0, mt = m ? m.at : 0;
      if (t === L.by && a < L.bid) { a = L.bid; mt = L._from || L.leadAt; }
      if (!a && t !== L.by) return;   // (a sale entered at $0 and reopened: its team leads at $0)
      var eff = Math.min(a, A.capFor(S, t, L.pid)); eff -= eff % (S.settings.unit || 1);
      if (t === L.by) { eff = Math.max(eff, L.bid); if (eff === L.bid) mt = Math.min(mt, (L._from || L.leadAt) - 0.5); }   // (the lead isn't lost by changing the max; half: before an equal time, after one a millisecond earlier)
      else if (eff < L.bid) return;
      out.push({ t: t, eff: eff, at: mt, i: i });
    });
    out.sort(function (x, y) { return y.eff - x.eff || x.at - y.at || x.i - y.i; });
    return out;
  }
  // a sale the commissioner enters: '' or why not, then the sale itself
  function assignBad(S, a) {
    var pid = String(a.pid), p = S.pool[pid], T = teamOf(S, a.team), amt = money(a.amt);
    if (!p) return 'That player isn\'t in the pool';
    if (!T) return 'Pick a team';
    if (openLotOfPid(S, pid)) return p.n + ' is up for bids: take him down first';
    if (soldOf(S, pid)) return p.n + ' is already sold';
    if (!isInt(amt) || amt < 0) return 'Type a price in $M';
    if (amt > 1e6) return 'That price is too high';
    if (!a.force && A.room(S, T.t).spotsLeft < 1) return T.name + ' has no open roster spot left (counting the players it leads). Tick "even if it\'s more than the team can bid" to do it anyway';
    if (!a.force && amt > A.capFor(S, T.t, pid)) return 'That is over ' + poss(T.name) + ' max bid (' + A.fmtM(A.capFor(S, T.t, pid)) + '). Tick "even if it\'s more than the team can bid" to do it anyway';
    return '';
  }
  // he's sold: the max bids on him go. The sale keeps which other teams had one (private: each hears only of its own, A.view), so a team's page can say
  // he's gone on a device that never heard of the max: one that never had to bid is nowhere in the history
  function maxesGone(S, d) {
    var had = S.teams.filter(function (x) { return S.maxes[x.t][d.pid] && x.t !== d.by; }).map(function (x) { return x.t; }); if (had.length) d._mx = had;
    S.teams.forEach(function (x) { delete S.maxes[x.t][d.pid]; });
  }
  function assign(S, at, a, note) {
    var bad = assignBad(S, a); if (bad) return bad;
    var pid = String(a.pid), T = teamOf(S, a.team), amt = money(a.amt), pay = A.payFor(S, T.t, pid, amt), term = A.term(S, amt), id = 'L' + (++S.nl);
    S.done.push({ id: id, pid: pid, nomBy: null, at: at, by: T.t, bid: amt, pay: pay, term: term, htd: pay !== amt ? 1 : 0, soldAt: at, n: 0, cm: 1 });
    maxesGone(S, S.done[S.done.length - 1]);
    if (S.pool[pid].out) { S.pool[pid].out = 0; S.pv++; }   // (the pages fetch the pool again: given back later, he's in it)
    logE(S, at, { k: 'sold', cm: 1, t: T.t, p: pid, l: id, a: amt, pay: pay, term: term, x: note + (str(a.why, 200) && a.why ? ': ' + a.why : '') });
    return '';
  }
  function bidLog(S, L, at, t, a, k, g, cm) { L.n = (L.n || 0) + 1; var e = { k: k, t: t, p: L.pid, l: L.id, a: a, g: g }; if (cm) e.cm = 1; logE(S, at, e); }
  // settle one lot against the standing max bids; true if it moved
  function resolve(S, L, at, g) {
    var c = cands(S, L), nx = function (b) { return over(S.settings, b); };
    if (!c.length) return false;
    var W = c[0], s2 = c[1];
    if (W.t === L.by) {
      if (!s2 || s2.eff <= L.bid) {
        // (a max as high as his bid, set before it, that he leads over with his own max: he keeps the lead at this price, whatever he does with his max or his money)
        if (s2 && s2.eff === L.bid && s2.at < (L._from || L.leadAt)) L._from = s2.at;
        return false;
      }
      touch(S, L, g);
      var p = s2.eff === W.eff ? W.eff : Math.min(W.eff, nx(s2.eff));
      bidLog(S, L, at, s2.t, s2.eff, 'auto', g, byCm(S, L, s2.t));
      if (p > s2.eff || W.t !== s2.t) bidLog(S, L, at, W.t, p, 'auto', g, byCm(S, L, W.t));
      L.bid = p; L._from = W.at; bump(S, L, at, g);
      return true;
    }
    touch(S, L, g);
    var old = L.bid, p2 = s2 && s2.eff === W.eff ? W.eff : Math.min(W.eff, Math.max(nx(old), s2 ? nx(s2.eff) : 0));
    if (s2 && s2.eff > old) bidLog(S, L, at, s2.t, s2.eff, 'auto', g, byCm(S, L, s2.t));
    bidLog(S, L, at, W.t, p2, 'auto', g, byCm(S, L, W.t));
    L.by = W.t; L.bid = p2; L.leadAt = at; L._from = W.at; bump(S, L, at, g);
    return true;
  }
  // every open lot, most urgent first, until nothing moves (a team outbid on one lot may have room for its max on another).
  // just = the lot somebody just bid on: it's settled before the others (settings.outbid 'same'), so the team that led it answers
  // there with its own max before the money the bid set free goes to its max on another player
  function resolveAll(S, at, g, just) {
    if (S.status !== 'live' || S.paused) return;
    // bids closed overnight: the max bids answer in the morning (A.tick), first on the players the commissioner bid on, in the order of those bids
    var same = S.settings.outbid === 'same', first = S.wait && S.wait !== 1 ? [].concat(S.wait) : [];
    if (same && just && first.indexOf(just.id) < 0) first.push(just.id);
    if (!S.settings.sleepBids && A.asleep(S.settings, at)) { S.wait = first.length ? first : 1; return; }
    delete S.wait;
    var rank = function (l) { var i = same ? first.indexOf(l.id) : -1; return i < 0 ? first.length : i; };
    for (var pass = 0; pass < 200; pass++) {
      var moved = false, lots = S.lots.slice().sort(function (x, y) { return rank(x) - rank(y) || x.ends - y.ends || (x.id < y.id ? -1 : 1); });
      for (var i = 0; i < lots.length; i++) if (resolve(S, lots[i], at, g)) moved = true;
      if (!moved) return;
    }
  }

  // a player won (or entered by the commissioner) for less than the minimum bid, as a hometown player can be: the rest of what was kept for his spot
  // is free, and his team's other maxes answer with it now, not after the next move somebody makes
  function freed(S, at, d) {
    if (!S.settings.reserve || !S.settings.outbid || d.pay >= S.settings.minBid) return;   // (no 'outbid': an auction from before this, see A.room)
    var g = ++S.ng, q = S.seq; resolveAll(S, at, g); sealGroup(S, g); if (S.seq === q) S.ng--;
  }

  // ------------------------------------------------------------------ the clock
  function startAuction(S, at, by) {
    if (S.calls) settleCalls(S, at);
    S.status = 'live';
    S.teams.forEach(function (x) { S.tok[x.t] = S.settings.nomPerTeam; }); delete S.owe;
    S.turn = null;
    logE(S, at, { k: 'start', x: by ? 'started by the commissioner' : 'opened on schedule', cm: by ? 1 : undefined });
    // opened later than the time set for the last players: that time is off, or nobody could be put up from the first second
    if (S.lastAt && S.lastAt.at <= at) { logE(S, at, { k: 'lastat', off: 1, past: 1, to: S.lastAt.at, x: 'the last players at ' + utc(S.lastAt.at) + ': off, the auction opened after that' }); delete S.lastAt; }
    if (S.settings.nomMode === 'turns') nextTurn(S, at, -1);
  }
  // turns: the next team (after index i) that can nominate; null when nobody can
  A.canTurn = canTurn;
  function canTurn(S, t) { var r = A.room(S, t); return r && r.spotsLeft >= 1 && canOpen(S, t); }
  // enough for an opening bid at the minimum, on somebody: with $0.9M left that's only a player it has the hometown discount on
  function canOpen(S, t) {
    var min = S.settings.minBid; if (A.capFor(S, t, '') >= min) return true;
    return S.settings.htdPct > 0 && Object.keys(S.pool).some(function (pid) { return S.pool[pid].htd === t && A.capFor(S, t, pid) >= min && A.available(S, pid); });
  }
  function nextTurn(S, at, from) {
    if (S.last) { S.turn = null; return; }   // the last players are up: nobody is on the clock to nominate
    var n = S.order.length;
    for (var k = 1; k <= n; k++) {
      var i = ((from + k) % n + n) % n, t = S.order[i];
      if (canTurn(S, t)) { S.turn = { i: i, ends: 0 }; S.lastT = t; armTurn(S, at); logE(S, at, { k: 'turn', t: t }); return; }
    }
    S.turn = null;
  }
  // a turn went by with nobody put up (passed, or its time ran out). When every team that could nominate has let one go by in a
  // row and no player is up, the auction pauses: the clock would go round for ever, telling a team it's its turn every minute
  function idleTurn(S, at) {
    S.idle = (S.idle || 0) + 1;
    nextTurn(S, at, S.turn.i);
    if (S.lots.length || !S.turn || S.idle < S.order.filter(function (t) { return canTurn(S, t); }).length) return;
    pause(S, at, 'Every team passed or ran out of time to nominate, one after the other, and no player is up. The commissioner ends the auction, or resumes it for another round', 1);
  }
  // the last players: called by the commissioner (cm), or because the time they set has come
  // why a time can't be the one for the last players, or '' (the setup, the live move and both forms ask here)
  A.lastAtErr = function (S, to, at) {
    if (!isInt(to)) return 'Pick a day and a time for the last players';
    if (to <= at) return 'That time has passed: pick a later one' + (S.status === 'live' ? ', or call the last players now' : '');
    var open = S.status === 'setup' ? S.settings.startAt : 0;   // (an auction can be set up months before it opens)
    if (to > Math.max(at, open) + 90 * 864e5) return 'That is more than 90 days ' + (open > at ? 'after it opens' : 'away') + ': pick an earlier time';
    if (open && to <= open) return 'The auction isn\'t open by then: pick a time after it opens';
    return '';
  };
  function setLastAt(S, a, at) {
    var LA = S.lastAt, end = a.end === 0 || a.end === false ? 0 : 1, was = LA ? LA.at : 0;
    if (LA && was === a.to && LA.end === end) return 'Nothing changed';
    S.lastAt = { at: a.to, end: end, told: was === a.to ? LA.told : a.to - at < SOON + 3e5 ? 1 : 0 };
    logE(S, at, { k: 'lastat', cm: 1, to: a.to, end: end, was: was || undefined, x: 'the last players at ' + utc(a.to) + (was && was !== a.to ? ' (it was ' + utc(was) + ')' : '') }); return '';
  }
  function callLast(S, at, end, cm) {
    S.last = { at: at, end: end, t: S.turn ? 1 : 0 };
    S.turn = null; delete S.idle; delete S.dry; delete S.lastAt;
    logE(S, at, cm ? { k: 'last', cm: 1, end: end, n: S.lots.length } : { k: 'last', auto: 1, end: end, n: S.lots.length });
  }
  // a time set for them is said again this long before (not when it was set only a little earlier than that)
  var SOON = 15 * 60000;
  function utc(ms) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }
  // reopened to put something right: after the last players still nobody new, and not over again at once
  function reopen(S, at) {
    if (S.last) S.last.end = 0;
    S.status = 'live'; logE(S, at, { k: 'start', cm: 1, x: 'reopened by the commissioner' });
    if (S.settings.nomMode === 'turns') nextTurn(S, at, S.lastT ? S.order.indexOf(S.lastT) : -1);
  }
  // the auction is over: the commissioner ended it, or (auto) the last of the last players is sold (or was taken down, or nobody was up)
  function endAuction(S, at, auto) {
    var none = auto && !S.done.some(function (d) { return d.soldAt >= S.last.at && !d.ret && !d.void; });
    S.status = 'done'; S.turn = null; S.paused = null; delete S.dry; delete S.idle; delete S.lastAt;
    logE(S, at, auto ? { k: 'end', x: none ? 'nobody was up any more' : 'the last players are sold' } : { k: 'end', cm: 1 });
    var x = A.wrap(S); if (x) logE(S, at, { k: 'note', cm: 1, x: x });
  }
  function pause(S, at, why, auto) {
    S.paused = { at: at, why: why, rem: {}, turn: 0 }; delete S.idle;
    if (auto) S.paused.auto = 1;   // the room or its server paused it (a round with nobody put up, an outage, a restore), not the commissioner
    S.lots.forEach(function (l) { S.paused.rem[l.id] = A.awakeBetween(S.settings, at, l.ends); });
    if (S.turn && S.turn.ends) S.paused.turn = A.awakeBetween(S.settings, at, S.turn.ends);
    delete S.dry;   // the wait on an empty board starts over at the resume: nobody could nominate in between
    logE(S, at, { k: 'pause', cm: auto ? undefined : 1, x: why });
  }
  function armTurn(S, at) {
    if (!S.turn) return;
    if (S.paused) S.paused.turn = 0;   // set while paused (another team, another turn length): a full clock at the resume, not what was left of the old one
    var full = S.settings.maxLots && S.lots.length >= S.settings.maxLots;
    S.turn.ends = S.settings.nomSecs && !full && !S.paused ? A.addAwake(S.settings, at, S.settings.nomSecs * 1000) : 0;
  }
  // a lot the commissioner puts back (a sale reopened, a bid undone after its old time ran out): the extension time, or the
  // full clock when a bid adds none, so it can't close the moment it's back
  function backSecs(set) { return set.extSecs || set.openSecs; }
  // while paused a lot's clock is what it had left when the pause began (S.paused.rem); its end time is kept in step for the page
  function setLeft(S, L, at, ms) {
    if (S.paused) { S.paused.rem[L.id] = ms; L.ends = A.addAwake(S.settings, S.paused.at, ms); } else L.ends = A.addAwake(S.settings, at, ms);
  }
  function closeLot(S, L, at) {
    S.lots.splice(S.lots.indexOf(L), 1); delete S.idle;   // (teams outbid on him have their money back: a round starts over)
    var pay = A.payFor(S, L.by, L.pid, L.bid), term = A.term(S, L.bid);
    var d = { id: L.id, pid: L.pid, nomBy: L.nomBy, at: L.at, by: L.by, bid: L.bid, pay: pay, term: term, htd: pay !== L.bid ? 1 : 0, soldAt: at, n: L.n, ends: L.ends, leadAt: L.leadAt };
    S.done.push(d);
    logE(S, at, { k: 'sold', t: L.by, p: L.pid, l: L.id, a: L.bid, pay: pay, term: term });
    maxesGone(S, d);
    // a closed lot gives a nomination back (to its nominator or its winner); the sale notes whose it was, so a reopen
    // takes back exactly that one. A lot reopened from a sale the commissioner entered was never nominated: none
    if (L.noTok) d.noTok = 1;
    else if (S.settings.nomMode === 'tokens') { var to = S.settings.tokenTo === 'winner' ? L.by : L.nomBy; d.tok = ''; if (teamOf(S, to)) { d.tok = giveTok(S, to); if (!d.tok) d.owe = to; } }
    return d;
  }
  // the nomination queues: a team that can nominate now puts up the first player on its list who's still there and whom it can
  // open on (tokens: as many as it has nominations for). mode 'late' waits for its turn to run out; with
  // tokens there is no turn, so it stays a list (the page says so, and the team is told). true if anyone went up
  A.queue = function (S, t) { return (S.nq || {})[t] || null; };
  // the queues after the pool or the bid rules changed: a player no longer there goes, and an opening bid the new rules don't take
  // becomes the nearest one under it that they do. (Left in, he was passed over for good and every later change to the list was refused)
  function tidyQueues(S) {
    var set = S.settings;
    Object.keys(S.nq || {}).forEach(function (t) {
      S.nq[t].items = S.nq[t].items.filter(function (i) { return S.pool[i.pid] || callOf(S, i.pid); }).map(function (i) {
        var a = Math.min(i.amt || 0, set.maxBid || 1e9); a -= a % (set.unit || 1); return a > set.minBid ? { pid: i.pid, amt: a } : { pid: i.pid };
      });
    });
  }
  function fromQueue(S, at, t, late) {
    var Q = A.queue(S, t); if (!Q || !Q.on || !Q.items.length || (Q.on === 'late' && !late)) return false;
    if (A.canNominate(S, t, at)) return false;
    for (var i = 0; i < Q.items.length; i++) {
      var it = Q.items[i], amt = it.amt || S.settings.minBid;
      if (!A.available(S, it.pid) || nomCheck(S, at, t, it.pid, amt, null, false)) continue;
      Q.items.splice(i, 1);
      var g = ++S.ng; doNominate(S, at, t, it.pid, amt, null, g, false); sealGroup(S, g);
      var L = openLotOfPid(S, it.pid); if (L) L.q = 1;
      return true;
    }
    return false;
  }
  function runQueues(S, at) {
    if (!S.nq || S.status !== 'live' || S.paused) return false;
    var any = false, guard;
    if (S.settings.nomMode === 'turns') { for (guard = 0; guard < 999 && S.turn && fromQueue(S, at, S.order[S.turn.i], false); guard++) any = true; return any; }
    // tokens: a round at a time in the nomination order, so with a full board nobody's queue takes every place
    for (guard = 0; guard < 60; guard++) { var did = false; S.order.forEach(function (t) { if (fromQueue(S, at, t, false)) did = true; }); if (!did) break; any = true; }
    return any;
  }
  // nominations that go to the winner can all end up with teams that are full or want nobody else: with no player up, nobody
  // could ever get one back. After the board has been empty for as long as a new high bid leaves (an hour at most), each team
  // with room and none left gets one
  // a nomination comes back to team t. After the commissioner lowered the number per team, a team that had them all out owes
  // one, and that is settled first (it used to end up with more than the new number). Returns who got it, or ''
  function giveTok(S, t) {
    if (S.owe && S.owe[t] > 0) { if (--S.owe[t] < 1) delete S.owe[t]; return ''; }
    S.tok[t] = (S.tok[t] || 0) + 1; return t;
  }
  function dryBoard(S) { var set = S.settings; return !S.last && set.nomMode === 'tokens' && set.tokenTo === 'winner' && set.nomPerTeam > 0 && !S.lots.length && S.done.length > 0 && S.teams.some(function (x) { return !S.tok[x.t] && canTurn(S, x.t); }); }
  function refill(S, at) {
    if (!dryBoard(S)) { if (!S.dry) return false; delete S.dry; return true; }
    if (!S.dry) { S.dry = A.addAwake(S.settings, at, Math.min(backSecs(S.settings), 3600) * 1000); return true; }
    if (at < S.dry) return false;
    var to = S.teams.filter(function (x) { return !S.tok[x.t] && canTurn(S, x.t); });
    to.forEach(function (x) { S.tok[x.t] = 1; }); delete S.dry;
    logE(S, at, { k: 'note', x: 'No player was up, so every team with an open spot and no nominations left gets one: ' + to.map(function (x) { return x.name; }).join(', ') });
    return true;
  }
  // the clock moves: a scheduled start, lots whose time is up, a turn that ran out. true if anything changed
  A.tick = function (S, at) {
    var changed = false;
    if (S.status === 'setup' && S.settings.startAt && at >= S.settings.startAt && !S.paused) { startAuction(S, at, null); changed = true; }
    if (S.status !== 'live' || S.paused) return changed;
    // somebody was put up since: the wait on an empty board starts over once it's empty again (he may be sold in this very tick)
    if (S.dry && S.lots.length) { delete S.dry; changed = true; }
    // something moved while bids were closed overnight (the commissioner's bid, an undo, a budget): the standing max bids answer
    // now, before any lot can close
    if (S.wait && (S.settings.sleepBids || !A.asleep(S.settings, at))) { var wg = ++S.ng; resolveAll(S, at, wg); sealGroup(S, wg); changed = true; }
    var due = S.lots.filter(function (l) { return l.ends <= at; }).sort(function (x, y) { return x.ends - y.ends || (x.id < y.id ? -1 : 1); });
    // the time set for the last players: at that very moment, after whoever is sold by then and before any turn or queue
    var T = S.lastAt ? S.lastAt.at : 0, call = function () { if (T && at >= T) { callLast(S, T, S.lastAt.end, 0); T = 0; changed = true; } };
    if (T && at < T && !S.lastAt.told && at >= T - SOON) { S.lastAt.told = 1; logE(S, at, { k: 'lastat', soon: 1, to: T, end: S.lastAt.end, x: 'a reminder: the last players at ' + utc(T) }); changed = true; }
    due.forEach(function (L) {
      if (L.ends > at) return;   // (a max that answered the sale before his gave him time again)
      if (L.ends > T) call();
      var d = closeLot(S, L, L.ends > 0 ? Math.min(at, Math.max(L.ends, L.at)) : at); changed = true;
      freed(S, at, d);
    });
    call();
    if (S.settings.nomMode === 'turns') {
      // nobody was able to nominate: as soon as a team can again (outbid, a sale given back, more spots or money), on from the
      // last team that had a turn
      if (!S.turn) { nextTurn(S, at, S.lastT ? S.order.indexOf(S.lastT) : -1); changed = changed || !!S.turn; }
      else {
        // a full board stops the turn's clock and a free place starts it again, however it filled or emptied (a new limit, a reopened sale)
        var full = S.settings.maxLots && S.lots.length >= S.settings.maxLots;
        if (full && S.turn.ends) { S.turn.ends = 0; changed = true; }
        else if (!full && !S.turn.ends && S.settings.nomSecs) { armTurn(S, at); changed = true; }
        // (first of all: a team that can't use its turn any more hasn't let it go by, which would count towards the pause)
        if (!canTurn(S, S.order[S.turn.i])) { nextTurn(S, at, S.turn.i); changed = true; }
        else if (S.turn.ends && at >= S.turn.ends && fromQueue(S, at, S.order[S.turn.i], true)) changed = true;   // its list instead of a missed turn
        else if (S.turn.ends && at >= S.turn.ends) { var t = S.order[S.turn.i]; logE(S, at, { k: 'miss', t: t }); idleTurn(S, at); changed = true; }
      }
    }
    if (runQueues(S, at)) changed = true;
    if (refill(S, at)) changed = true;
    // a lot that just went up can use the last spot or money of the team now on the clock (its max bid leads it): on to the next
    for (var tn = 0; tn < S.order.length && S.turn && !canTurn(S, S.order[S.turn.i]); tn++) { nextTurn(S, at, S.turn.i); runQueues(S, at); changed = true; }
    if (S.last && S.last.end && !S.lots.length) { endAuction(S, at, 1); changed = true; }   // the last players are sold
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
    if (S.dry && (!n || S.dry < n)) n = S.dry;
    if (S.lastAt) { var la = S.lastAt.told ? S.lastAt.at : S.lastAt.at - SOON; if (!n || la < n) n = la; }
    if (S.last && S.last.end && !S.lots.length) n = S.last.at;   // over at the next look
    return n;
  };

  // ------------------------------------------------------------------ actions
  // a team's queue changed on two devices, one of them behind (a phone that was offline, a laptop just woken up). now: the
  // queue as it stands; was: as that device had it before its change; mine: after it. What each side added or took out counts, and
  // the order and an opening bid are the one's that changed them
  function mergeQ(now, was, mine) {
    var by = function (l) { var m = {}; l.forEach(function (x) { if (x) m[String(x.pid)] = x; }); return m; }, N = by(now.items), W = by(was.items), M = by(mine.items), amt = function (x) { return (x && x.amt) || 0; };
    var its = mine.items.filter(function (x) { return N[x.pid] || !W[x.pid]; }).map(function (x) { return N[x.pid] && W[x.pid] && amt(x) === amt(W[x.pid]) ? N[x.pid] : x; });
    now.items.forEach(function (x) { if (!W[x.pid] && !M[x.pid]) its.push(x); });
    // (this side only changed other things: the order is the other's)
    var seq = function (l, m) { return l.map(function (x) { return String(x && x.pid); }).filter(function (p) { return m[p]; }).join('|'); };
    if (seq(mine.items, W) === seq(was.items, M)) { var I = by(its), o = now.items.filter(function (x) { return I[x.pid]; }).map(function (x) { return I[x.pid]; }); its = o.concat(its.filter(function (x) { return !N[x.pid]; })); }
    var w = was.on === 'late' ? 'late' : was.on ? 'now' : '';
    return { on: mine.on === w ? now.on : mine.on, items: its };
  }
  var MGR = { nominate: 1, bid: 1, max: 1, pass: 1, chat: 1, call: 1, queue: 1 };
  function money(x) { return isInt(x) ? x : NaN; }
  // settings in words, for the history and the commissioner's prompts ("overnight pause 12:00 AM to 8:00 AM → off")
  var SET_NAME = { name: 'name', firstSeason: 'first contract season', minBid: 'minimum bid', step: 'bid step', openSecs: 'clock for a new player',
    extSecs: 'time after a new high bid', extMode: 'a new high bid', extMax: 'the most a clock can be pushed up to', sleep: 'overnight pause', sleepBids: 'bids overnight', nomMode: 'nominations', nomPerTeam: 'nominations per team',
    tokenTo: 'a sold player\'s nomination goes to', remind: 'reminders for teams that haven\'t used a nomination', maxLots: 'most players up at once', nomSecs: 'time to nominate', reserve: 'keep the minimum for open spots',
    htdPct: 'hometown discount', minSalary: 'lowest salary after the discount', wonRfa: 'RFA rights when an auction deal ends under 27', bands: 'contract years by bid', startAt: 'opening time', stepTiers: 'bigger steps',
    unit: 'bid unit', maxBid: 'top bid', outbid: 'money for only one of a team\'s max bids goes to', lockRules: 'locked rules', test: 'test auction', bots: 'the computer plays the teams nobody has signed in to', caps: 'caps', futureCap: 'a later season over the cap',
    callsWho: 'contract calls made by', callsBy: 'contract calls close', callsDef: 'a contract call not made' };
  function secsTxt(x) { return !x ? 'none' : x % 60 && x < 600 ? x + ' sec' : x % 3600 ? Math.round(x / 60) + ' min' : x / 3600 + ' h'; }
  A.secsTxt = secsTxt;
  // settings that work but don't go together: said on the setup form, under the rules, and before the start. Nothing is refused.
  // teams = how many there are, players = how many are expected to be sold (open spots or the pool, whichever is smaller)
  A.cautions = function (set, teams, players) {
    var o = [], turns = set.nomMode === 'turns', most = set.maxLots || (turns ? 0 : teams * set.nomPerTeam), awake = set.sleep && set.sleep.on ? 1 - ((set.sleep.to - set.sleep.from + 1440) % 1440) / 1440 : 1;
    if (turns && !set.nomSecs) o.push('Turns have no time limit: when a team is away on its turn, the auction waits for it. Set a time to nominate.');
    if (set.maxLots === 1 && set.openSecs >= 3600 && players > 1) {
      var d = players * set.openSecs / 86400 / (awake || 1);
      o.push('One player at a time with a clock of ' + secsTxt(set.openSecs) + ': ' + players + ' players would take at least ' + (d < 2 ? Math.ceil(d * 24) + ' hours' : Math.ceil(d) + ' days') + '. Let more players be up at once, or use a shorter clock.');
    }
    if (set.openSecs <= 900 && (most > 10 || (turns && !most && set.nomSecs && set.nomSecs * 6 < set.openSecs))) o.push('Many players can be up at once' + (most ? ' (' + most + ')' : '') + ' on a clock of ' + secsTxt(set.openSecs) + ': hard to follow. For a live evening, let only a few be up at once.');
    if (set.openSecs >= 1200 && set.extSecs && set.extSecs < 60) o.push('A new player is up for ' + secsTxt(set.openSecs) + ', but a new high bid leaves only ' + secsTxt(set.extSecs) + ': check that both are in the right unit (seconds, minutes or hours).');
    if (set.callsWho === 'teams' && set.callsBy && !A.callsEnd(set)) o.push('Contract calls are set to close after the auction opens. The opening closes them: set an earlier time, or leave it empty.');
    if (set.openSecs >= 6 * 3600 && !(set.sleep && set.sleep.on)) o.push('There is no overnight pause, so players can be sold in the middle of the night.');
    return o;
  };
  function setVal(k, x) {
    if (k === 'outbid') return x === 'same' ? 'the player it was just outbid on' : 'the player whose clock ends first';   // (none: an auction from before the setting)
    if (x == null || x === '') return 'none';
    if (k === 'minBid' || k === 'step' || k === 'minSalary' || k === 'unit') return A.fmtM(x);
    if (k === 'maxBid' || k === 'maxLots') return x ? (k === 'maxBid' ? A.fmtM(x) : String(x)) : 'no limit';
    if (k === 'extMode') return { least: 'leaves at least that time', add: 'adds that time' }[x] || String(x);
    if (k === 'extMax') return x ? secsTxt(x) : 'no limit';
    if (k === 'openSecs' || k === 'extSecs' || k === 'nomSecs') return secsTxt(x);
    if (k === 'sleep') return x.on ? hhmm(x.from) + ' to ' + hhmm(x.to) + ' ' + String(x.tz || '').replace(/^.*\//, '').replace(/_/g, ' ') : 'off';
    if (k === 'htdPct') return x + '%';
    if (k === 'startAt') return x ? new Date(x).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'when started';
    if (k === 'callsBy') return x ? new Date(x).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'when the auction opens';
    if (k === 'callsWho') return { teams: 'each team', cm: 'the commissioner' }[x] || String(x);
    if (k === 'callsDef') return { proj: 'the default one stands', pool: 'he is let go' }[x] || String(x);
    if (k === 'futureCap') return { off: 'not checked', warn: 'warned', block: 'refused' }[x] || String(x);
    if ((k === 'caps' || k === 'stepTiers' || k === 'bands') && !Array.isArray(x)) return String(x);
    if (k === 'caps') return x.map(A.fmtM).join(', ') || 'none';
    if (k === 'nomMode') return { tokens: 'when a team likes', turns: 'in turns' }[x] || String(x);
    if (k === 'tokenTo') return { nominator: 'the team that put him up', winner: 'the team that won him' }[x] || String(x);
    if (k === 'stepTiers') return x.length ? x.map(function (r) { return A.fmtM(r[1]) + ' from ' + A.fmtM(r[0]); }).join(', ') : 'none';
    if (k === 'bands') return x.map(function (b) { return b[2] + 'y ' + A.fmtM(b[0]) + (b[1] == null ? '+' : '–' + A.fmtM(b[1])); }).join(', ');
    if (typeof x === 'boolean') return x ? 'on' : 'off';
    return String(x);
  }
  // when the teams' contract calls close, when that is a time of its own: the opening ends them all the same, so a later one is none (0)
  A.callsEnd = function (set) { return set.callsBy && !(set.startAt && set.callsBy >= set.startAt) ? set.callsBy : 0; };
  A.setName = function (k) { return SET_NAME[k] || k; };
  // a number outside what a setting takes, in the units people type: "A new lot's clock: from 10 seconds to 30 days"
  function badSetting(k, lo, hi) {
    var of = function (x) { return /Secs$|^extMax$/.test(k) ? (x < 60 ? x + ' seconds' : x % 86400 === 0 ? x / 86400 + ' days' : secsTxt(x)) : /^(minBid|step|minSalary)$/.test(k) ? A.fmtM(x) : k === 'htdPct' ? x + '%' : String(x); };
    var n = A.setName(k); return n.charAt(0).toUpperCase() + n.slice(1) + ' can be from ' + (lo ? of(lo) : '0') + ' to ' + of(hi);
  }
  A.setChange = function (k, a, b) { return A.setName(k) + ' ' + setVal(k, a) + ' → ' + setVal(k, b); };
  A.fmtM = function (c) { return (c < 0 ? '-$' : '$') + (Math.abs(c) / 100).toFixed(c % 10 ? 2 : 1) + 'M'; };
  function open(S, at, isCm) {
    if (S.status === 'setup') return S.settings.startAt ? 'The auction opens ' + new Date(S.settings.startAt).toUTCString() : 'The auction hasn\'t started yet';
    if (S.status === 'done') return 'The auction is over';
    if (S.paused) return S.paused.away ? 'Paused while you were away: press Go on' : 'The commissioner has paused the auction';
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
  // the money kept while a team leads its own hometown player for less than the minimum bid (who: 'it' or 'you'; min: that bid)
  function lowTxt(low, who, min) { return A.fmtM(low) + ' in case ' + (who === 'you' ? 'you\'re' : 'it\'s') + ' outbid on a hometown player ' + who + ' lead' + (who === 'you' ? '' : 's') + ', since his spot would then need the full ' + A.fmtM(min); }
  A.lowTxt = lowTxt;
  function capWhy(S, t, ci, pid) {
    var r = A.room(S, t);
    if (!r) return '';
    if (ci && ci.why === 'max') return ' (the most anyone can bid on one player is ' + A.fmtM(S.settings.maxBid) + ')';
    if (ci && ci.why === 'future') {
      var sh = A.futureShort(S, t, pid, ci.cap + (S.settings.unit || 1))[0];
      return sh ? ' (a bigger bid runs into ' + sh.season + ', where the cap room left is ' + A.fmtM(Math.max(0, sh.room)) + ')' : ' (later seasons\' cap)';
    }
    if (r.spotsLeft < 1) return ' (no open roster spots left, counting the players it leads)';
    if (r.money < 0) return ' (it is ' + A.fmtM(-r.money) + ' over its cap already)';
    var low = r.low, k = r.spotsLeft - 1;   // (never asked about a player it leads: that's refused before)
    if (!S.settings.reserve || (k < 1 && !low)) return ' (it has ' + A.fmtM(r.money) + ' left)';
    return ' (it has ' + A.fmtM(r.money) + ' left and keeps ' + (k > 0 ? A.fmtM(S.settings.minBid) + (k === 1 ? ' for its other open spot' : ' for each of its ' + k + ' other open spots') : '') + (low ? (k > 0 ? ' and ' : '') + lowTxt(low, 'it', S.settings.minBid) : '') + ')';
  }
  // a max typed with a bid or a nomination is the team's max from then on, a lower one than it had included (it used to keep
  // bidding up to the old one); with none typed, the one it had stays
  function newMax(S, t, pid, amt, mx) { return Math.max(amt, isInt(mx) && mx > 0 ? mx : A.myMax(S, t, pid)); }
  function doBid(S, at, t, L, amt, mx, g, cm) {
    touch(S, L, g);
    var had = S.maxes[t][L.pid], m; setMax(S, t, L.pid, newMax(S, t, L.pid, amt, mx), at); m = S.maxes[t][L.pid];
    if (m !== had && m.a === amt) m.b = L.id;   // (nothing but this bid: over with it, see cm.void)
    bidLog(S, L, at, t, amt, cm ? 'cm' : 'bid', g, cm);
    leadBy(S, L, t, at); L.bid = amt; bump(S, L, at, g);
    resolveAll(S, at, g, L);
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
    leadBy(S, L, t, at); S.lots.push(L); delete S.idle;
    var e = { k: 'open', t: t, p: pid, l: L.id, a: amt, g: g }; if (cm) e.cm = 1;
    L.n = 1; logE(S, at, e);
    setMax(S, t, pid, newMax(S, t, pid, amt, mx), at);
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
    if (a.type === 'chat' && !cm && !teamOf(S, t)) return { ok: false, err: 'Sign in as a team to do that' };
    if ([a.pid, a.lot, a.team].some(badId) || [a.items, a.picks, a.was && a.was.items].some(function (l) { return Array.isArray(l) && l.some(function (x) { return x && badId(x.pid); }); })) return { ok: false, err: 'That isn\'t a player or team in this auction' };
    var seq0 = S.seq, r = act(S, at, t, cm, a);
    if (r) return { ok: false, err: r };
    // a max bid that didn't bid, or a change to a team's own queue, is that team's business: the version everybody sees
    // stays, and only the team's own number (S.mn, in its own view) moves. t: whose (a max the commissioner entered is the team's too)
    if ((a.type === 'max' || a.type === 'queue' || a.type === 'cm.max') && S.seq === seq0) { if (a.type === 'cm.max') t = a.team; S.mn = S.mn || {}; S.mn[t] = (S.mn[t] || 0) + 1; return { ok: true, own: 1, t: t }; }
    S.v++;
    return { ok: true };
  };
  // team t's max on a player, typed by the team or (cm) entered for it by the commissioner: the same rules for both. '' or why not
  function maxBid(S, at, t, pid, amt, auto, cm) {
    var set = S.settings, p = S.pool[pid];
    if (!p || p.out) return 'That player isn\'t in the pool';
    if (!isInt(amt) || amt < 0) return 'Type a max bid in $M (0 clears it)';
    if (soldOf(S, pid)) return p.n + ' is already sold';
    var L = openLotOfPid(S, pid);
    // (auto: the server takes the computer's maxes off when somebody signs in for its team, during a pause and overnight too)
    if (L && !(auto && !amt)) {
      var why = open(S, at, false); if (why) return why;
      if (L.ends <= at) return 'Time is up on this player';
      if (L.by === t) { if (amt && amt < L.bid) return (cm ? nameOf(S, t) + ' leads at ' : 'You lead at ') + A.fmtM(L.bid) + ': a max can\'t be under that'; if (!amt) amt = 0; }
      else if (amt && amt < A.nextBid(S, L)) return 'To count, a max has to be at least ' + A.fmtM(A.nextBid(S, L)) + ' (the bid plus a step)';
    } else if (!L && amt && amt < set.minBid) return 'A max is at least the minimum bid, ' + A.fmtM(set.minBid);
    if (amt > 1e6) return 'That max is too high';
    if (amt % (set.unit || 1)) return unitWhy(set);
    if (amt && set.maxBid && amt > set.maxBid) return topWhy(set);
    var s0 = S.seq, u0 = L && L._u ? L._u.slice() : null, bidIt = false;
    var g = ++S.ng;
    if (L) touch(S, L, g);
    setMax(S, t, pid, amt, at, cm);
    if (L) {
      resolveAll(S, at, g);
      for (var li = S.log.length - 1; li >= 0 && S.log[li].s > s0; li--) if (S.log[li].l === L.id) bidIt = true;
      if (!bidIt) { if (u0) L._u = u0; else delete L._u; }   // it made no bid here: nothing to undo, and every undo point it had is still there
    }
    sealGroup(S, g);
    if (S.seq === s0) S.ng--;   // nobody else can see anything happened: the next bid's group number doesn't skip one either
    return '';
  }
  function act(S, at, t, cm, a) {
    var set = S.settings, g, L, why, amt, mx, x;
    switch (a.type) {
      case 'nominate':
        amt = money(a.amt); mx = a.max == null ? null : money(a.max);
        why = nomCheck(S, at, t, String(a.pid), amt, mx, false); if (why) return why;
        g = ++S.ng; doNominate(S, at, t, String(a.pid), amt, mx, g, false); sealGroup(S, g); return '';
      case 'bid':
        // (pid: whom the bid is meant for. After a backup is restored, or a test starts over, the numbers of the lots begin again
        // from there, and a bid from a room that hadn't caught up landed on another player)
        L = lotOf(S, String(a.lot)); if (!L || (a.pid != null && String(a.pid) !== L.pid)) return 'The bidding on him has closed';
        why = open(S, at, false); if (why) return why;
        if (L.ends <= at) return 'Time is up on this player';
        amt = money(a.amt); mx = a.max == null ? null : money(a.max);
        why = bidCheck(S, t, L, amt, mx); if (why) return why;
        g = ++S.ng; doBid(S, at, t, L, amt, mx, g, false); sealGroup(S, g); return '';
      // a max on a player (open lot or not yet nominated); 0 clears it
      case 'max': return maxBid(S, at, t, String(a.pid), money(a.amt), a.auto, false);
      case 'pass':
        if (set.nomMode !== 'turns') return 'Passing is for turn-by-turn nominations';
        if (!S.turn || S.order[S.turn.i] !== t) return 'It isn\'t your turn';
        why = open(S, at, false); if (why) return why;
        logE(S, at, { k: 'pass', t: t }); idleTurn(S, at); return '';
      case 'chat':
        x = typeof a.text === 'string' ? a.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
        if (!x) return 'Type a message';
        if (x.length > 500) return 'Messages are up to 500 characters';
        logE(S, at, { k: cm && a.note ? 'note' : 'chat', t: t || '', x: x, cm: cm && !t ? 1 : undefined });
        return '';
      case 'queue': {
        // the team's nomination queue, whole: items in order ({pid, amt?: the opening bid}), on: '' (a list only), 'now' (up as
        // soon as the team can nominate) or 'late' (turns: only when its time runs out; tokens: a list only)
        if (!Array.isArray(a.items) || a.items.length > 100) return 'A nomination queue holds up to 100 players';
        var qi = [], qs = {}, on = a.on === 'late' ? 'late' : a.on ? 'now' : '';
        for (var w0 = 0; w0 < a.items.length; w0++) {
          var I = a.items[w0] || {}, ip = String(I.pid), pp0 = S.pool[ip];
          if (!pp0) { if (callOf(S, ip)) continue; return 'That player isn\'t in the auction\'s pool'; }
          if (qs[ip] || soldOf(S, ip)) continue;
          qs[ip] = 1; var one = { pid: ip };
          if (I.amt != null) { amt = money(I.amt); if (!isInt(amt) || amt < set.minBid || amt > 1e6) return 'The opening bid on ' + pp0.n + ' is at least ' + A.fmtM(set.minBid); if (amt % (set.unit || 1)) return unitWhy(set); if (set.maxBid && amt > set.maxBid) return topWhy(set); if (amt !== set.minBid) one.amt = amt; }
          qi.push(one);
        }
        S.nq = S.nq || {}; if (a.was && Array.isArray(a.was.items)) { var qm = mergeQ(S.nq[t] || { on: '', items: [] }, a.was, { on: on, items: qi }); if (qm.items.length > 100) return 'A nomination queue holds up to 100 players'; on = qm.on; qi = qm.items; }
        S.nq[t] = { on: on, items: qi };
        return '';
      }
      case 'call': {
        // a team's own contract call: y years (0 = let him go), or null to take it back
        var C = callOf(S, String(a.pid)); if (!C) return 'That player has no contract call to make';
        if (C.t !== t) return C.n + ' is ' + poss(nameOf(S, C.t)) + ' call';
        if (S.status !== 'setup') return 'Contract calls closed when the auction opened: ask the commissioner';
        if (set.callsWho === 'cm') return 'The commissioner enters the contract calls: tell them yours';
        if (set.callsBy && at >= set.callsBy) return 'Contract calls have closed: ask the commissioner';
        var cy = a.y == null ? null : a.y, ca = isInt(cy) && cy > 0 ? A.callPrice(C, cy) : 0;
        if (cy !== null && (!isInt(cy) || cy < 0 || ca === undefined)) return 'Pick one of the lengths the rules price, or let him go';
        why = callBad(S, C, cy, ca); if (why) return why;
        if (cy === (C.pick == null ? null : C.pick) && (!(cy > 0) || ca === C.a)) return 'Nothing changed';
        if (callsOver(S, [{ c: C, y: cy, a: ca }])) return (cy === null ? 'Taking that back' : cy ? 'Keeping ' + C.n + ' for ' + cy + ' year' + (cy === 1 ? '' : 's') : 'That') + ' would put you over your cap or roster with the players you already have from the auction: let someone go first, or ask the commissioner';
        setCall(S, C, cy, ca); C.by = 't'; C.at = at; if (cy === null) { delete C.by; delete C.at; }
        logCall(S, at, C, false); return '';
      }
      // ---------------------------------------------------------------- the commissioner
      case 'cm.settings': {
        var cs = A.cleanSettings(a.patch || {}, set); if (cs.err) return cs.err;
        var old = set, nw = cs.set, keys = Object.keys(a.patch || {}).filter(function (k) { return JSON.stringify(old[k]) !== JSON.stringify(nw[k]); });
        if (!keys.length) return 'Nothing changed';
        // a real auction can't be turned into a test (which can be wiped with one tap) or the other way round
        if (keys.indexOf('test') >= 0) return 'Whether it\'s a test or the real auction is chosen when it is set up';
        // locked rules: once the auction has started they change only when the commissioner says "anyway"
        var locked = old.lockRules && S.status !== 'setup' && keys.some(function (k) { return k !== 'name'; });
        if (locked && !a.force) return 'The rules were locked when the auction started: tick "change anyway" to change this (' + keys.map(A.setName).join(', ') + ')';
        // a new cap (or bands, discount, future rule) can put a team over with what it has already won and leads
        // (a cap so low a team's budget goes under zero counts too, once it has won or leads anyone)
        // season by season: a team the commissioner already let over one of them is asked about for the others
        var under = function () {
          var o = []; S.teams.forEach(function (x) {
            var r = A.room(S, x.t); if (r.money < 0 && (x.budget >= 0 || r.won + r.leads > 0)) o.push('0:' + x.t);
            if (S.settings.futureCap === 'block') A.futureOver(S, x.t).forEach(function (k) { o.push(k + ':' + x.t); });
          }); return o;
        };
        var pre = under(), bud = S.teams.map(function (x) { return x.budget; });
        S.settings = nw; recap(S);
        var newly = under().filter(function (q) { return pre.indexOf(q) < 0; }).map(function (q) { return q.slice(q.indexOf(':') + 1); }).filter(function (q, i, all) { return all.indexOf(q) === i; });
        if (newly.length && !a.force) {
          S.settings = old; S.teams.forEach(function (x, i) { x.budget = bud[i]; });
          return 'That puts ' + newly.map(function (q) { return nameOf(S, q); }).join(', ') + ' over the cap with what ' + (newly.length === 1 ? 'it has' : 'they have') + ' already won and lead: tick "change anyway" to do it';
        }
        S.settings = old;
        // clocks keep the clock time they had left under the old overnight pause / extension rules
        // (the one an undone bid would put back as well; in a pause they stand as they did when it began)
        if (S.status === 'live' && keys.indexOf('sleep') >= 0) {
          var t0 = S.paused ? S.paused.at : at, same = function (ends) { return ends > t0 ? A.addAwake(nw, t0, A.awakeBetween(old, t0, ends)) : ends; };
          S.lots.forEach(function (l) { l.ends = same(l.ends); (l._u || []).forEach(function (u) { u.ends = same(u.ends); }); });
          if (S.turn && S.turn.ends && !S.paused) S.turn.ends = same(S.turn.ends);
          if (S.dry) S.dry = same(S.dry);   // (the wait on an empty board too)
        }
        if (nw.nomMode !== old.nomMode && S.status === 'live') {
          delete S.idle; delete S.owe;
          if (nw.nomMode === 'tokens') { S.turn = null; S.teams.forEach(function (x) { S.tok[x.t] = Math.max(0, nw.nomPerTeam - A.openBy(S, x.t)); }); }
          else { S.settings = nw; nextTurn(S, at, -1); }
        }
        // more (or fewer) nominations per team while it runs: every team gets the difference now, never under 0
        var more = S.status === 'live' && nw.nomMode === 'tokens' && old.nomMode === 'tokens' ? nw.nomPerTeam - old.nomPerTeam : 0;
        // (one that is out on a player comes off when it would come back: giveTok)
        if (more) S.teams.forEach(function (x) {
          var have = (S.tok[x.t] || 0) - ((S.owe || {})[x.t] || 0) + more; S.tok[x.t] = Math.max(0, have);
          if (have < 0) (S.owe = S.owe || {})[x.t] = -have; else if (S.owe) delete S.owe[x.t];
        });
        S.settings = nw;
        if (keys.indexOf('caps') >= 0) recap(S);
        tidyQueues(S);
        if (S.turn && keys.indexOf('nomSecs') >= 0) armTurn(S, at);
        logE(S, at, { k: 'set', cm: 1, x: keys.map(function (k) { return A.setChange(k, old[k], nw[k]); }).join('; ') + (nw.nomMode === 'tokens' && old.nomMode === 'turns' ? '. No more turns, so a queue set for "only if my turn runs out" puts nobody up until its team chooses again' : '') + (more ? ' (each team has ' + Math.abs(more) + (more > 0 ? ' more' : ' fewer') + ' to use now)' : '') + (locked ? ' (changed after the start: the rules were locked)' : ''), ch: keys.map(function (k) { return [k, old[k], nw[k]]; }) });
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.start':
        if (S.status !== 'setup') return S.status === 'live' ? 'The auction is already running' : 'The auction is over';
        x = A.callsOpen(S);
        if (x.length && !a.force) return x.length + ' contract call' + (x.length === 1 ? ' isn\'t' : 's aren\'t') + ' made yet (' + x.slice(0, 6).map(function (c) { return c.n; }).join(', ') + (x.length > 6 ? ' and ' + (x.length - 6) + ' more' : '') + '): make them, or start anyway and ' + (set.callsDef === 'pool' ? 'they are let go, into the pool' : 'the default calls stand');
        startAuction(S, at, 'cm'); return '';
      case 'cm.call': case 'cm.calls': {
        // contract calls entered by the commissioner: one ({pid, y, a?}) or a batch ({picks: [...]}, e.g. from a shared sheet).
        // a: a salary other than the rules' price. Every one is checked before any is made.
        var picks = a.type === 'cm.call' ? [a] : a.picks, todo = [];
        if (!Array.isArray(picks) || !picks.length || picks.length > 400) return 'No contract calls to enter';
        for (var q = 0; q < picks.length; q++) {
          var P0 = picks[q] || {}, C0 = callOf(S, String(P0.pid)); if (!C0) return 'No contract call to make on player ' + String(P0.pid).slice(0, 40);
          if (todo.some(function (z) { return z.c === C0; })) return C0.n + ' is in the list twice';
          var y0 = P0.y == null ? null : isInt(P0.y) ? P0.y : NaN, a0 = y0 > 0 ? (P0.a != null ? P0.a : A.callPrice(C0, y0)) : 0;
          why = callBad(S, C0, y0, a0); if (why) return why;
          if (y0 !== (C0.pick == null ? null : C0.pick) || (y0 > 0 && a0 !== C0.a)) todo.push({ c: C0, y: y0, a: a0 });
        }
        if (!todo.length) return 'Nothing changed';
        // a kept player's salary and spot can be ones the team has already used
        var ovr = a.force ? null : callsOver(S, todo);
        if (ovr) return 'That puts ' + ovr.name + ' over its cap or roster with the players it has won' + (S.status === 'setup' ? '' : ' and leads') + ': tick "anyway" to do it';
        todo.forEach(function (z) { setCall(S, z.c, z.y, z.a); });
        todo.forEach(function (z) { z.c.by = 'c'; z.c.at = at; if (z.y === null) { delete z.c.by; delete z.c.at; } logCall(S, at, z.c, true); });
        refit(S, at); return '';
      }
      case 'cm.sync': return syncHq(S, at, a, {});
      case 'cm.pause':
        if (S.status === 'done') return 'The auction is over';
        if (S.paused) return 'Already paused';
        pause(S, at, str(a.why, 200) ? a.why : '', a.auto);
        if (a.auto && isInt(a.back) && a.back > at) S.paused.back = a.back;   // an outage: when the server came back
        return '';
      case 'cm.resume': {
        if (!S.paused) return 'The auction isn\'t paused';
        if (a.minSecs && !intIn(a.minSecs, 0, 30 * 86400)) return 'The least time on each clock is 0 to 30 days, in seconds';
        var P = S.paused, minLeft = (a.minSecs || 0) * 1000;
        S.lots.forEach(function (l) {
          var rem = P.rem[l.id] != null ? P.rem[l.id] : backSecs(set) * 1000; l.ends = A.addAwake(set, at, Math.max(rem, minLeft));
          // the times an undo would put back stood still too
          (l._u || []).forEach(function (u) { if (u.ends > P.at) u.ends = A.addAwake(set, at, A.awakeBetween(set, P.at, u.ends)); });
        });
        S.paused = null;
        // (the team on the clock to nominate gets that least time too, up to a whole turn)
        if (S.turn) { if (P.turn) S.turn.ends = A.addAwake(set, at, Math.max(P.turn, Math.min(minLeft, set.nomSecs * 1000))); else armTurn(S, at); }
        logE(S, at, { k: 'resume', cm: 1 });
        // the time set for the last players went by in the pause: now, before anybody can put one more up
        if (S.lastAt && at >= S.lastAt.at && S.status === 'live') callLast(S, at, S.lastAt.end, 0);
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.end':
        if (S.status === 'done') return 'The auction is already over';
        if (S.status === 'setup') return 'The auction hasn\'t started yet';
        if (S.lots.length) return (S.lots.length === 1 ? 'One player is' : S.lots.length + ' players are') + ' still up. ' + (S.last && S.last.end ? 'It ends by itself when ' + (S.lots.length === 1 ? 'he\'s' : 'they\'re') + ' sold' : 'Press "Last players": nobody new goes up, and the auction ends when ' + (S.lots.length === 1 ? 'he\'s' : 'they\'re') + ' sold') + '. Or take ' + (S.lots.length === 1 ? 'him' : 'them') + ' down first';
        endAuction(S, at, 0); return '';
      // the last players: no team (its queue, its turn, the computer) puts anyone up from now on; the clocks of the ones who are
      // up run on. {end: 0}: with the last one sold the room stays open as it is; else the auction ends then. {off: 1}: taken back
      case 'cm.last': {
        if (S.status !== 'live') return S.status === 'done' ? 'The auction is over' : 'The auction hasn\'t started yet';
        if (a.off) {
          if (!S.last) return 'Teams can put players up already';
          // the team that was on the clock to nominate then is on it again
          var on = S.lastT ? S.order.indexOf(S.lastT) - (S.last.t ? 1 : 0) : -1;
          delete S.last; logE(S, at, { k: 'last', cm: 1, off: 1 });
          if (set.nomMode === 'turns') nextTurn(S, at, on);
          return '';
        }
        var fin = a.end === 0 || a.end === false ? 0 : 1;
        if (S.last && S.last.end === fin) return 'Nothing changed';
        if (S.last) { S.last.end = fin; logE(S, at, { k: 'last', cm: 1, end: fin, n: S.lots.length }); }
        else callLast(S, at, fin, 1);   // (a time set for later is done with)
        return '';
      }
      // ... at a time set before ({to: ms, end}), by itself, whoever is there; until then it can be changed or taken back ({off: 1}).
      // A pause doesn't move it: if it goes by in one, it counts from the resume (cm.resume)
      case 'cm.lastat': {
        if (S.status === 'done') return 'The auction is over';
        if (S.last) return 'Nobody new goes up already: let teams nominate again first';
        var LA = S.lastAt;
        if (a.off) {
          if (!LA) return 'No time is set for the last players';
          delete S.lastAt; logE(S, at, { k: 'lastat', cm: 1, off: 1, to: LA.at, x: 'the last players at ' + utc(LA.at) + ': taken back' }); return '';
        }
        return A.lastAtErr(S, a.to, at) || setLastAt(S, a, at);
      }
      case 'cm.msg': {
        // a message in the chat is taken off (off: 1), or put back (off: 0). s and at: which one (after a backup is put back the numbers begin again from there)
        var mi = isInt(a.s) ? msgIx(S, a.s) : -1, ms = S.log[mi];
        if (!ms || ms.at !== a.at) return 'That message isn\'t in the chat any more';
        if (!a.off === !ms.rm) return a.off ? 'That message is off already' : 'That message is in the chat already';
        if (!a.off && !ms._o) return 'What it said isn\'t kept here, so it can\'t be put back';
        S.log[mi] = msgLine(ms, !!a.off);
        logE(S, at, { k: 'msg', cm: 1, m: ms.s, x: a.off ? 'the commissioner took a message off the chat' : 'the commissioner put a message back in the chat' });
        return '';
      }
      case 'cm.reopenAuction':
        if (S.status !== 'done') return 'The auction isn\'t over';
        reopen(S, at); return '';
      case 'cm.trade': {
        // two teams trade while the auction is on: contracts, players from the auction and cap space, all at once
        if (S.status === 'setup') return 'The auction hasn\'t opened yet: make the trade on Fantrax, and once HQ has read it press "Bring in HQ\'s changes". Entered here as well, it would count twice';
        var X = readTrade(S, a); if (typeof X === 'string') return X;
        why = a.force ? '' : tradeShort(S, tradeLook(S, X)); if (why) return why + '. Change the trade, or do it anyway';
        X = Object.assign({ id: 'T' + ((S.trades || []).length + 1), at: at }, X);
        x = A.tradeTxt(S, X); doTrade(S, X); (S.trades = S.trades || []).push(X);
        logE(S, at, { k: 'trade', cm: 1, tr: X.id, t: X.t[0], t2: X.t[1], ps: X.mv[0].concat(X.mv[1]).map(function (m) { return m.p; }), x: x });
        refit(S, at); return '';
      }
      case 'cm.undo': {
        if (a.trade != null) {
          var B = standing(S).filter(function (y) { return y.id === String(a.trade); })[0]; if (!B) return 'That trade isn\'t there to take back';
          why = backBad(S, B); if (why) return why;
          why = a.force ? '' : tradeShort(S, tradeLook(S, B, 1)); if (why) return why + '. Leave the trade as it is, or do it anyway';
          x = A.tradeTxt(S, B); doTrade(S, B, 1); B.u = 1;
          var ts = []; S.log.forEach(function (e) { if (e.k === 'trade' && e.tr === B.id && !e.u) { e.u = 1; ts.push(e.s); } });
          logE(S, at, { k: 'untrade', cm: 1, tr: B.id, t: B.t[0], t2: B.t[1], ps: B.mv[0].concat(B.mv[1]).map(function (m) { return m.p; }), us: ts, x: x + (str(a.why, 200) && a.why.trim() ? ': ' + a.why.trim() : '') });
          refit(S, at); return '';
        }
        L = lotOf(S, String(a.lot)); if (!L) return 'He is sold: give the sale back instead';
        var u = L._u && L._u[L._u.length - 1];
        if (!u) return 'Nothing to undo on him (his opening bid is undone by taking him down)';
        // (n: his bids so far, as the page showed them when it asked. One more came in on the way here: that one isn't undone in its place)
        if (a.n !== undefined && a.n !== L.n) return 'A new bid came in first, so nothing was undone. Look at him again and undo what\'s wrong';
        var keep = { bid: L.bid, by: L.by, ends: L.ends, n: L.n, leadAt: L.leadAt, _from: L._from, mx: S.maxes };
        S.maxes = {}; S.teams.forEach(function (x) { S.maxes[x.t] = Object.assign({}, keep.mx[x.t]); });   // (a refused undo puts the very same ones back)
        L.bid = u.bid; L.by = u.by; L.ends = u.ends; L.n = u.n; L.leadAt = u.leadAt; L._from = u._from;
        S.teams.forEach(function (x) {
          var cur = S.maxes[x.t][L.pid] || null, post = u.post ? u.post[x.t] : null;
          if (!u.post || sameMax(cur, post)) { if (u.pre[x.t]) S.maxes[x.t][L.pid] = sameMx(u.pre[x.t]); else delete S.maxes[x.t][L.pid]; }
        });
        // the team put back in the lead may have spent that money (or used that spot) since: then it can't be undone
        var back = A.room(S, L.by), tmB = teamOf(S, L.by), futOver = set.futureCap === 'block' && A.futureOver(S, L.by).some(function (k) { return k < A.term(S, L.bid); });   // (a season his contract doesn't reach isn't touched by it)
        // (or may no longer have the minimum bid for each open spot, which no bid of its own could have done. low: of the others it leads,
        // as when it bids: with $1.9M for two spots it can lead a hometown player for $0.9M, and may then be put back there)
        var low = A.room(S, L.by, L).low, resv = set.reserve && back.spotsLeft >= 0 && back.money >= 0 && back.money - low < back.spotsLeft * set.minBid;
        // (one who leads him now as well only pays less by it)
        if (u.by !== keep.by && (back.spotsLeft < 0 || back.money < 0 || futOver || resv)) {
          L.bid = keep.bid; L.by = keep.by; L.ends = keep.ends; L.n = keep.n; L.leadAt = keep.leadAt; L._from = keep._from;
          S.maxes = keep.mx;
          if (resv && !futOver) return 'Can\'t undo: it would put ' + tmB.name + ' back in the lead at ' + A.fmtM(u.bid) + ', with ' + A.fmtM(back.money) + ' left ' + (back.spotsLeft ? 'for its ' + back.spotsLeft + ' other open spot' + (back.spotsLeft === 1 ? '' : 's') + ' (' + A.fmtM(set.minBid) + ' is kept for each' + (low ? ', and ' + lowTxt(low, 'it', set.minBid) : '') + ')' : '(it keeps ' + lowTxt(low, 'it', set.minBid) + ')') + ' after what it has spent since. Take him down, or bid for a team, instead';
          // (its contracts are over the cap by themselves: it led because the commissioner said "anyway", or a trade or drop came in since)
          if (tmB.budget < 0 && back.spotsLeft >= 0) return 'Can\'t undo: it would put ' + tmB.name + ' back in the lead at ' + A.fmtM(u.bid) + ', and ' + tmB.name + ' is over its cap. Take him down instead; if ' + tmB.name + ' should have him anyway, enter the sale';
          return 'Can\'t undo: it would put ' + tmB.name + ' back in the lead at ' + A.fmtM(u.bid) + ', and ' + tmB.name + ' has used that ' + (back.spotsLeft < 0 ? 'roster spot' : futOver && back.money >= 0 ? 'later seasons\' cap room' : 'money') + ' on other players since. Take him down, or bid for a team, instead';
        }
        L._u.pop();
        var us = []; S.log.forEach(function (e) { if (e.g === u.g && e.l === L.id && !e.u) { e.u = 1; us.push(e.s); } });
        // his old clock comes back too. With seconds left on it he'd be sold before anybody could answer (the team whose slip it was
        // least of all): he keeps what a new high bid leaves, an hour at most, or what he has now when that's less
        var from = S.paused ? S.paused.at : at, oldLeft = L.ends > from ? A.awakeBetween(set, from, L.ends) : 0;
        setLeft(S, L, at, oldLeft ? Math.max(oldLeft, Math.min(A.awakeBetween(set, from, keep.ends), backSecs(set) * 1000, 3600e3)) : backSecs(set) * 1000);
        logE(S, at, { k: 'undo', cm: 1, l: L.id, p: L.pid, t: L.by, a: L.bid, us: us, x: us.length + ' bid' + (us.length === 1 ? '' : 's') + ' undone' + (str(a.why, 200) && a.why.trim() ? ': ' + a.why.trim() : '') });
        // standing max bids that can beat the restored lead (or now have room to) bid again
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.void':
        L = lotOf(S, String(a.lot)); if (!L) return 'He isn\'t up for bids any more';
        S.lots.splice(S.lots.indexOf(L), 1);
        S.done.push({ id: L.id, pid: L.pid, nomBy: L.nomBy, at: L.at, by: null, bid: L.bid, pay: 0, term: 0, void: 1, ret: 1, soldAt: at });
        if (set.nomMode === 'tokens' && !L.noTok && teamOf(S, L.nomBy)) giveTok(S, L.nomBy);
        // the nomination set the nominator's max (at least the opening bid): a lot taken down as a mistake takes that with it,
        // or it would bid again the next time he's up. A plain bid is over too: only the maxes other teams chose stay.
        if (S.maxes[L.nomBy]) delete S.maxes[L.nomBy][L.pid];
        // (known by m.b; by its time in a room from before that: a bid in the same millisecond as another team's counts as made one later than its line here)
        S.teams.forEach(function (x) { var m = S.maxes[x.t][L.pid]; if (m && m.b === L.id) delete S.maxes[x.t][L.pid]; });
        S.log.forEach(function (e) {
          var m = e.l === L.id && (e.k === 'bid' || e.k === 'cm') && S.maxes[e.t] && S.maxes[e.t][L.pid];
          if (m && m.a === e.a && m.at === e.at) delete S.maxes[e.t][L.pid];
        });
        var vs = []; S.log.forEach(function (e) { if (e.l === L.id && !e.u && (e.k === 'bid' || e.k === 'auto' || e.k === 'cm' || e.k === 'open')) { e.u = 1; vs.push(e.s); } });
        logE(S, at, { k: 'void', cm: 1, l: L.id, p: L.pid, us: vs, x: str(a.why, 200) ? a.why : '' });
        if (S.turn) armTurn(S, at);
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);   // the old leader's money is free for his other max bids
        return '';
      case 'cm.unsell': {
        var d = null; S.done.forEach(function (x) { if (x.id === String(a.lot) && !x.ret) d = x; });
        if (!d) return 'No sale to give back';
        if (d.to) return goneTxt(S, plName(S, d.pid), d.to);
        if (a.how === 'reopen') {
          // (open: 1: after the end, the auction opens again with it, in one move. Refused, neither happens: the money below is looked at first)
          var over = S.status === 'done' && !!a.open;
          if (S.status !== 'live' && !over) return 'Reopen the auction first';
          if (openLotOfPid(S, d.pid)) return 'He is already up again';
          d.ret = 1;
          var R = { id: d.id, pid: d.pid, nomBy: d.nomBy, at: d.at, bid: d.bid, by: d.by, leadAt: d.leadAt || d.soldAt, ends: 0, n: d.n || 1 };
          // what he costs is worked out again (the discount or the bands may have changed since): not past the team's money or a later cap, nor further past it
          delete d.ret; var pre1 = leftOf(S, d.by); d.ret = 1; S.lots.push(R); var post1 = leftOf(S, d.by); S.lots.pop();
          if (!a.force && post1.some(function (x, k) { return x != null && x < 0 && x < pre1[k]; })) { delete d.ret; return 'Reopened, his winning bid would cost ' + nameOf(S, d.by) + ' ' + A.fmtM(A.payFor(S, d.by, d.pid, d.bid)) + ' (sold at ' + A.fmtM(d.pay) + '), over its cap: put the discount or contract years back first, or give the sale back to the pool'; }
          if (over) { delete d.ret; reopen(S, at); d.ret = 1; }   // (whose turn it is: with the sale still his)
          setLeft(S, R, at, backSecs(set) * 1000);
          if (d.cm || d.noTok) R.noTok = 1;
          S.done.splice(S.done.indexOf(d), 1);
          S.lots.push(R);
          // closing it gave a nomination back; it closes again later and gives one back then, so take this one back now
          // (a sale the commissioner entered gave none; one saved before sales noted it: whoever the rule says)
          var tt = d.tok != null ? d.tok : d.cm || d.noTok || set.nomMode !== 'tokens' ? '' : set.tokenTo === 'winner' ? d.by : d.nomBy;
          // (already spent on someone else: this lot then gives none when it closes, or the team would come out one ahead)
          // (it settled a nomination the team owed, fewer per team since: he counts as one of its players up again, so one it has free goes, or it owes it again)
          if (d.owe && teamOf(S, d.owe)) { if (S.tok[d.owe] > 0) S.tok[d.owe]--; else (S.owe = S.owe || {})[d.owe] = (S.owe[d.owe] || 0) + 1; }
          if (teamOf(S, tt)) { if (S.tok[tt] > 0) S.tok[tt]--; else if (set.nomMode === 'tokens') R.noTok = 1; }
          logE(S, at, { k: 'reopen', cm: 1, l: R.id, p: R.pid, t: R.by, a: R.bid });
        } else {
          d.ret = 1;
          logE(S, at, { k: 'unsold', cm: 1, l: d.id, p: d.pid, t: d.by, a: d.bid, x: str(a.why, 200) ? a.why : '' });
        }
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.assign': why = assign(S, at, a, 'entered by the commissioner'); if (!why) freed(S, at, S.done[S.done.length - 1]); return why;
      case 'cm.fixsale': {
        // a sale entered or closed wrong (the team, the price): taken back and entered again as one move, so nobody (a
        // team's queue least of all) can put him up in between
        var F = null; S.done.forEach(function (x) { if (x.id === String(a.lot) && !x.ret && !x.void) F = x; });
        if (!F) return 'No sale to correct';
        if (F.to) return goneTxt(S, plName(S, F.pid), F.to);
        var fa = { pid: F.pid, team: a.team != null ? a.team : F.by, amt: a.amt != null ? a.amt : F.bid, force: a.force, why: a.why };
        if (fa.team === F.by && fa.amt === F.bid) return 'Nothing changed';
        F.ret = 1; why = assignBad(S, fa); if (why) { delete F.ret; return why; }
        logE(S, at, { k: 'unsold', cm: 1, l: F.id, p: F.pid, t: F.by, a: F.bid, fix: 1, x: 'corrected' });
        assign(S, at, fa, 'corrected by the commissioner: was ' + nameOf(S, F.by) + ', ' + A.fmtM(F.bid));
        var N = S.done[S.done.length - 1]; N.nomBy = F.nomBy; N.n = F.n || 0;
        // (nominations that go to the winner: the one this sale gave goes along, unless it's used already)
        if (F.tok && F.tok === F.by && N.by !== F.by && set.nomMode === 'tokens' && set.tokenTo === 'winner' && S.tok[F.by] > 0) { S.tok[F.by]--; giveTok(S, N.by); }
        g = ++S.ng; resolveAll(S, at, g); sealGroup(S, g);
        return '';
      }
      case 'cm.team': {
        var T = teamOf(S, a.team); if (!T) return 'No such team';
        var ch = [], rr = A.room(S, T.t), used = rr.paid + rr.lead, has = rr.won + rr.leads;
        // every part is checked before any is changed: a refused edit leaves the team as it was
        if (a.spots != null) {
          if (!intIn(a.spots, -50, 99)) return 'Open spots: up to 99 (under 0 = over the roster limit)';
          if (a.spots < has && a.spots < T.spots && !a.force) return T.name + ' has won or leads ' + has + ' player' + (has === 1 ? '' : 's') + ', more than ' + a.spots + ' open spot' + (a.spots === 1 ? '' : 's') + '. Set ' + has + ' or more, take back a sale or a bid first, or do it anyway';
        }
        if (a.tok != null && !intIn(a.tok, 0, 99)) return 'Nominations: 0 to 99';
        if (a.name != null && (!str(a.name, 60) || !a.name.trim())) return 'A team name is 1-60 characters';
        if (a.budget != null) {
          if (!intIn(a.budget, -1e6, 1e6)) return 'Budget must be in $M';
          if (a.budget < used && !a.force) return T.name + ' has ' + A.fmtM(used) + ' in players won and players it leads, more than that budget. Take back a sale or a bid first, or do it anyway';
        }
        if (a.cap != null) {
          var cc = cleanCap(Object.assign({}, T.cap || {}, a.cap)); if (cc.err) return cc.err;
          if (T.cap && T.cap.sheet && !a.cap.sheet) { cc.cap.sheet = T.cap.sheet; if (T.cap.dead) cc.cap.dead = T.cap.dead; }
          var before = T.cap ? JSON.stringify([T.cap.com, T.cap.adj]) : '', nb = S.settings.caps.length ? S.settings.caps[0] + (cc.cap.adj[0] || 0) - (cc.cap.com[0] || 0) : T.budget;
          if (before !== JSON.stringify([cc.cap.com, cc.cap.adj])) {
            var ru = A.room(S, T.t);
            if (nb < ru.paid + ru.lead && !a.force) return T.name + ' has ' + A.fmtM(ru.paid + ru.lead) + ' in players won and players it leads, more than that cap sheet leaves. Take back a sale or a bid first, or do it anyway';
            if (set.futureCap === 'block' && !a.force) {
              // over a later season, or further over it than now
              var oc = T.cap, rk = function (k) { var q = A.seasonRoom(S, T.t, k); return q == null ? 0 : q; }, was = set.caps.map(function (c, k) { return rk(k); }); T.cap = cc.cap;
              var now = A.futureOver(S, T.t).filter(function (k) { return rk(k) < Math.min(0, was[k]); }); T.cap = oc;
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
        if (a.spots != null && a.spots !== T.spots) { ch.push('open spots ' + T.spots + ' → ' + a.spots); T.spots = a.spots; }
        if (a.tok != null && a.tok !== (S.tok[T.t] || 0)) { ch.push('nominations ' + (S.tok[T.t] || 0) + ' → ' + a.tok); S.tok[T.t] = a.tok; if (S.owe) delete S.owe[T.t]; }
        if (a.name != null) { if (a.name.trim() !== T.name) { ch.push('renamed from ' + T.name + ' to ' + a.name.trim()); T.name = a.name.trim(); } }
        if (!ch.length) return 'Nothing changed';
        logE(S, at, { k: 'team', cm: 1, t: T.t, x: ch.join(', ') });
        refit(S, at); return '';
      }
      case 'cm.clock': {
        L = lotOf(S, String(a.lot)); if (!L) return 'He isn\'t up for bids any more';
        var secs = money(a.secs); if (!intIn(secs, 0, 30 * 86400)) return 'Time left is 0 to 30 days, in seconds';
        setLeft(S, L, at, secs * 1000);
        logE(S, at, { k: 'clock', cm: 1, l: L.id, p: L.pid, x: secs + ' s left' });
        return '';
      }
      case 'cm.entered': {
        // after the auction: contracts typed into the fantasy site (Fantrax), ticked off (on: 0 unticks). Kept with what was
        // entered, so a sale corrected later shows as not entered again. Not in the history: it's the commissioner's own list
        if (!Array.isArray(a.pids) || !a.pids.length || a.pids.length > 1000) return 'Pick the contracts to tick';
        // sigs: the contracts as the page showed them. One corrected since isn't ticked off by a page that hasn't caught up
        var en = {}, ne = 0, old = 0; A.entries(S).concat(A.tradeEntries(S)).forEach(function (x) { en[x.pid] = x.sig; });
        a.pids.forEach(function (z, i) {
          if (badId(z)) return; z = String(z); var on1 = a.on === undefined || !!a.on; if (!Object.prototype.hasOwnProperty.call(en, z)) return;
          if (on1 && Array.isArray(a.sigs) && a.sigs[i] !== en[z]) { old++; return; }
          var now1 = S.ent && own(S.ent, z) ? S.ent[z] : null;   // (nothing is touched when nothing changes: --verify compares to the letter)
          if (on1 ? now1 !== en[z] : now1 !== null) { ne++; if (on1) (S.ent = S.ent || {})[z] = en[z]; else delete S.ent[z]; }
        });
        return ne ? '' : old ? 'That contract was just changed: look at it again before ticking it' : 'Nothing changed';
      }
      case 'cm.turn': {
        if (set.nomMode !== 'turns') return 'Turns are for turn-by-turn nominations';
        var i = S.order.indexOf(a.team); if (i < 0) return 'No such team';
        if (S.status !== 'live') return S.status === 'done' ? 'The auction is over' : 'The auction hasn\'t started: the first team in the order goes first';
        if (S.last) return 'No new players go up any more: let teams nominate again first';
        if (!canTurn(S, a.team)) return nameOf(S, a.team) + ' can\'t nominate: ' + (A.room(S, a.team).spotsLeft < 1 ? 'no open roster spots left (counting the players it leads)' : 'not enough cap space left to open a bid at the minimum');
        S.turn = { i: i, ends: 0 }; S.lastT = a.team; delete S.idle; armTurn(S, at); logE(S, at, { k: 'turn', cm: 1, t: a.team }); return '';
      }
      case 'cm.order': {
        var o = a.order;
        if (!Array.isArray(o) || o.length !== S.teams.length || new Set(o).size !== o.length || !o.every(function (q) { return !!teamOf(S, q); })) return 'The order lists every team once';
        var cur = S.turn ? S.order[S.turn.i] : null;
        S.order = o.slice(); if (cur) S.turn.i = S.order.indexOf(cur);
        logE(S, at, { k: 'order', cm: 1, x: o.map(function (q) { return nameOf(S, q); }).join(' › ') }); return '';
      }
      case 'cm.bid':
        L = lotOf(S, String(a.lot)); if (!L || (a.pid != null && String(a.pid) !== L.pid)) return 'He isn\'t up for bids any more';
        if (!teamOf(S, a.team)) return 'Pick a team';
        why = open(S, at, true); if (why) return why;
        if (L.ends <= at) return 'Time is up on this player';
        amt = money(a.amt); why = bidCheck(S, a.team, L, amt, null); if (why) return why;
        g = ++S.ng; doBid(S, at, a.team, L, amt, null, g, true); sealGroup(S, g); return '';
      // "up to a max" for a team whose manager phones in (0 takes it off). Private like any other: only that team sees it, and the history has it when it bids
      case 'cm.max':
        L = lotOf(S, String(a.lot)); if (!L || (a.pid != null && String(a.pid) !== L.pid)) return 'He isn\'t up for bids any more';
        if (!teamOf(S, a.team)) return 'Pick a team';
        return maxBid(S, at, a.team, L.pid, money(a.amt), false, true);
      case 'cm.nominate':
        if (!teamOf(S, a.team)) return 'Pick a team';
        amt = money(a.amt); why = nomCheck(S, at, a.team, String(a.pid), amt, null, true); if (why) return why;
        // the commissioner's nomination uses no token the team doesn't have, and then gives none back when the lot closes
        x = set.nomMode === 'tokens' && (S.tok[a.team] || 0) < 1;
        g = ++S.ng; doNominate(S, at, a.team, String(a.pid), amt, null, g, true); sealGroup(S, g);
        if (x) openLotOfPid(S, String(a.pid)).noTok = 1;
        return '';
      case 'cm.pool': {
        if (a.add) {
          var have = {}; S.teams.forEach(function (x) { have[x.t] = 1; });
          var c = cleanPlayer(a.add, have); if (c.err) return c.err;
          if (S.pool[c.p.id] && !S.pool[c.p.id].out) return c.p.n + ' is already in the pool';
          if (callOf(S, c.p.id)) return c.p.n + ' has a contract call (' + nameOf(S, callOf(S, c.p.id).t) + '): let him go there and he comes into the pool';
          c.p.hand = 1; S.pool[c.p.id] = c.p; S.pv++;
          logE(S, at, { k: 'pool', cm: 1, p: c.p.id, x: 'added ' + c.p.n }); return '';
        }
        var pp = S.pool[String(a.pid)]; if (!pp) return 'That player isn\'t in the pool';
        if (a.remove) {
          if (openLotOfPid(S, pp.id)) return pp.n + ' is up for bids: take him down first';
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
          pp.hh = 1;   // set by hand: cm.sync leaves it
          var hc = callOf(S, pp.id); if (hc) handHtd(pp, hc);
          S.pv++; logE(S, at, { k: 'pool', cm: 1, p: pp.id, x: 'hometown discount: ' + (h ? nameOf(S, h) : 'none') }); return '';
        }
        return 'Nothing to change';
      }
      default:
        return 'Unknown action ' + String(a.type).slice(0, 30);
    }
  }

  // HQ's rosters, contracts and pool as they are now, brought in before the auction opens (trades, drops, a new Fantrax
  // refresh since the setup). Kept: every contract call already made (where the player is still that team's and the price
  // still stands), the commissioner's own changes to a cap sheet, budget or open spots (as a difference from what HQ had said),
  // players added by hand, taken out, or given a hometown team by hand, and the max bids on players still there.
  // out.lost: the names whose calls have to be made again (for A.syncPreview)
  function syncHq(S, at, a, out) {
    if (S.status !== 'setup') return 'HQ\'s rosters come in before the auction opens. After that, fix a team\'s cap sheet or the pool by hand';
    if (!Array.isArray(a.teams)) return 'No teams to bring in';
    var by = {}, N, ch = [], caps0 = S.settings.caps;
    a.teams.forEach(function (x) { if (x && x.t) by[x.t] = x; });
    if (!S.teams.every(function (x) { return by[x.t] && by[x.t].cap; })) return 'HQ\'s teams don\'t match the auction\'s';
    try {
      N = A.create({ id: S.id, settings: S.settings, order: S.order, asof: a.asof, pool: a.pool, calls: a.calls || [],
        teams: S.teams.map(function (x) { return { t: x.t, name: x.name, abbr: x.abbr, color: x.color, budget: x.budget, spots: by[x.t].spots, cap: by[x.t].cap }; }) }, at);
    } catch (e) { return e.message; }
    // (the rules stay as they are: create gives a setting this auction is too old to have its value for a new one)
    N.settings = S.settings; if (a.caps != null) { var cs = A.cleanSettings({ caps: a.caps }, S.settings); if (cs.err) return cs.err; N.settings = cs.set; }
    // the commissioner's own changes: what each team shows, less what HQ said and what its calls moved
    var mv0 = {};
    N.teams.forEach(function (x) {
      var o = teamOf(S, x.t), k, mv = [], sp = 0; mv0[x.t] = mv;
      (S.calls || []).forEach(function (c) { if (c.t !== x.t || c.pick == null) return; var w = callNow(c); sp += c.base.sp - w.sp; for (k = 0; k < Math.max(w.c.length, c.base.c.length); k++) mv[k] = (mv[k] || 0) + (w.c[k] || 0) - (c.base.c[k] || 0); });
      if (!o.cap || !o.hq) return;
      for (k = 0; k < Math.max(o.cap.com.length, o.hq.com.length); k++) x.cap.com[k] = (x.cap.com[k] || 0) + (o.cap.com[k] || 0) - (o.hq.com[k] || 0) - (mv[k] || 0);
      for (k = 0; k < Math.max(o.cap.adj.length, o.hq.adj.length); k++) x.cap.adj[k] = (x.cap.adj[k] || 0) + (o.cap.adj[k] || 0) - (o.hq.adj[k] || 0);
      for (k = 0; k < x.cap.com.length; k++) x.cap.com[k] = x.cap.com[k] || 0;
      x.spots += o.spots - o.hq.spots - sp;
    });
    if (!A.capsOn(N)) N.teams.forEach(function (x) { var o = teamOf(S, x.t); x.budget = o.budget + (mv0[x.t][0] || 0) + ((o.hq && o.hq.com[0]) || 0) - ((x.hq && x.hq.com[0]) || 0) - ((o.hq && o.hq.adj[0]) || 0) + ((x.hq && x.hq.adj[0]) || 0); });   // budgets typed in directly follow HQ's salaries, dead cap and traded cap too
    recap(N);
    // a player sold before the start (entered by the commissioner) stays in the pool's list, or the sale would lose his name
    // and hometown discount; one HQ now has a contract call on would be kept and sold both
    var sold0 = S.done.filter(function (d) { return !d.ret && !d.void; }), both = sold0.filter(function (d) { return callOf(N, d.pid) && !(callOf(S, d.pid) && callNow(callOf(S, d.pid)).pool); })[0];
    if (both) return callOf(N, both.pid).n + ' is already sold here, and HQ now has a contract call on him: give the sale back first';
    sold0.forEach(function (d) { if (!N.pool[d.pid] && !callOf(N, d.pid) && S.pool[d.pid]) N.pool[d.pid] = S.pool[d.pid]; });
    // hand edits to the pool (a hometown team set by hand stays with a player let go in his call too: he isn't in N's pool before that call is
    // made again below, and until December 24 HQ's team was back without a word)
    (S.calls || []).forEach(function (c) { handHtd(c, callOf(N, c.id)); handHtd(c, N.pool[c.id]); });
    Object.keys(S.pool).forEach(function (pid) {
      var o = S.pool[pid], n = N.pool[pid]; handHtd(o, callOf(N, pid));
      if (!n) { if (o.hand && !callOf(N, pid)) N.pool[pid] = o; return; }
      if (o.out) n.out = 1;
      handHtd(o, n);
    });
    var kept = 0, lost = [];
    (S.calls || []).forEach(function (c) {
      if (c.pick == null) return;
      var n = callOf(N, c.id), own = c.pick > 0 && A.callPrice(c, c.pick) !== c.a;   // own: a salary the commissioner typed
      if (!n || n.t !== c.t || (c.pick > 0 && !own && A.callPrice(n, c.pick) !== c.a)) { lost.push(c.n); return; }
      setCall(N, n, c.pick, c.a); n.by = c.by; n.at = c.at; kept++;
      if (S.pool[c.id] && S.pool[c.id].out && N.pool[c.id]) N.pool[c.id].out = 1;   // (let go, then taken out by hand: he stays out)
    });
    // the same when his call was let go here and HQ has since moved him to another team: that call is to be made again, and he
    // isn't in the pool until it is (his sale, put back up later, was a lot without a player: random auction 214383, Dec 23)
    var none = sold0.filter(function (d) { return !N.pool[d.pid]; })[0], nc = none && callOf(N, none.pid);
    if (none) return (nc ? nc.n : 'A player') + ' is already sold here, and HQ now has ' + (nc && teamOf(N, nc.t) ? poss(teamOf(N, nc.t).name) + ' contract call on him' : 'him elsewhere') + ': give the sale back first';
    out.lost = lost;
    S.teams.forEach(function (x) { Object.keys(S.maxes[x.t]).forEach(function (pid) { if (N.pool[pid] && !N.pool[pid].out) N.maxes[x.t][pid] = S.maxes[x.t][pid]; }); });
    // each team it moved and by how much: its cap space is what it bids with, and only the commissioner sees the preview
    var td = S.teams.map(function (x) {
      var n = teamOf(N, x.t), d = [];
      if (n.budget !== x.budget) d.push(A.fmtM(x.budget) + ' → ' + A.fmtM(n.budget));
      if (n.spots !== x.spots) d.push('open spots ' + x.spots + ' → ' + n.spots);
      if (!d.length && JSON.stringify(n.cap.com) !== JSON.stringify(x.cap ? x.cap.com : [])) d.push('later seasons');
      return d.length ? x.name + ' ' + d.join(', ') : '';
    }).filter(Boolean), tc = td.length;
    var ins = Object.keys(N.pool).filter(function (p) { return !S.pool[p]; }).length, outs = Object.keys(S.pool).filter(function (p) { return !N.pool[p]; }).length;
    if (JSON.stringify(caps0) !== JSON.stringify(N.settings.caps)) ch.push(A.setChange('caps', caps0, N.settings.caps));
    ch.push(tc + ' team' + (tc === 1 ? '\'s' : 's\'') + ' cap or spots changed' + (tc ? ' (' + td.join('; ') + ')' : ''), ins + ' player' + (ins === 1 ? '' : 's') + ' into the pool, ' + outs + ' out');
    // a budget the commissioner set is a difference from HQ's: where HQ's number moved, the history says so
    S.teams.forEach(function (x) { var n = teamOf(N, x.t), own = ownBudget(S, x); if (own && n.budget !== x.budget) ch.push(poss(x.name) + ' budget, set by hand, ' + A.fmtM(x.budget) + ' → ' + A.fmtM(n.budget) + ' (HQ\'s number ' + (own > 0 ? 'plus ' : 'less ') + A.fmtM(Math.abs(own)) + ')'); });
    if (kept) ch.push(kept + ' contract call' + (kept === 1 ? '' : 's') + ' kept');
    if (lost.length) ch.push('to be made again: ' + lost.join(', '));
    S.settings = N.settings; S.teams = N.teams; S.pool = N.pool; S.maxes = N.maxes; S.pv++;
    if (N.calls) S.calls = N.calls; else delete S.calls;
    tidyQueues(S);
    if (N.asof) S.asof = N.asof;
    logE(S, at, { k: 'sync', cm: 1, x: ch.join('; ') });
    return '';
  }

  // the commissioner's own changes to a team, as differences from what HQ said and what its calls moved: [committed,
  // adjustment, open spots], the first season's (null without a cap sheet). A view carries them as x.own
  function ownPart(S, x) {
    if (!x.cap) return null;
    if (!x.hq) return x.own || [0, 0, 0];
    var o = [(x.cap.com[0] || 0) - (x.hq.com[0] || 0), (x.cap.adj[0] || 0) - (x.hq.adj[0] || 0), x.spots - x.hq.spots];
    (S.calls || []).forEach(function (c) { if (c.t !== x.t || c.pick == null) return; var w = callNow(c); o[0] -= (w.c[0] || 0) - (c.base.c[0] || 0); o[2] -= c.base.sp - w.sp; });
    return o;
  }
  // what they come to in the budget (null when there's no telling: no cap sheet, or no cap, where a budget is only a number)
  function ownBudget(S, x) { var o = A.capsOn(S) ? ownPart(S, x) : null; return o && o[1] - o[0]; }
  // cm.sync tried on a copy: {err} or {teams: [{t, b0, b1, s0, s1, own, over, full}], again: [names]}: every team's budget
  // and open spots before and after, the part of the budget the commissioner set (kept on top of HQ's number, so the two move
  // together), what it would then be over its cap or roster by, and the contract calls to be made again
  A.syncPreview = function (S, a, at) {
    var c = Object.assign({}, S); c.log = [];
    c = JSON.parse(JSON.stringify(c));
    // a view has no HQ baseline: the same sums come out of one with only the commissioner's own changes taken off
    c.teams.forEach(function (x) { if (x.cap && !x.hq) { var o = ownPart(S, x), q = x.hq = { com: x.cap.com.slice(), adj: x.cap.adj.slice(), spots: x.spots - o[2] }; q.com[0] = (q.com[0] || 0) - o[0]; q.adj[0] = (q.adj[0] || 0) - o[1]; } });
    (c.calls || []).forEach(function (x) { if (!x.base) x.base = JSON.parse(JSON.stringify(callNow(x))); });
    var out = {}, e = syncHq(c, at || 0, a, out);
    if (e) return { err: e };
    return { again: out.lost, teams: c.teams.map(function (x) {
      var r = A.room(c, x.t), o = teamOf(S, x.t);
      return { t: x.t, b0: o.budget, b1: x.budget, s0: o.spots, s1: x.spots, own: ownBudget(S, o), over: Math.max(0, -r.money), full: Math.max(0, -r.spotsLeft) };
    }) };
  };

  // how the page and the server talk: raise it when a page from before can't work with the server any more (it asks for a reload)
  A.NET = 1;

  // ------------------------------------------------------------------ what a team sees
  // everything but the other teams' max bids and the undo points; the pool and the log go separately
  // the pool as the pages get it: without HQ's price estimates until the auction is over, so nothing sways what people bid (the owner,
  // December 24, 2026). pv says which pool a page has; the half is the one with the estimates back in
  A.pvOf = function (S) { return S.pv + (S.status === 'done' ? 0.5 : 0); };
  A.poolFor = function (S) {
    if (S.status === 'done') return S.pool;
    var o = {}; Object.keys(S.pool).forEach(function (id) { var p = S.pool[id], q = {}, k; for (k in p) if (k !== 'v') q[k] = p[k]; o[id] = q; }); return o;
  };
  A.view = function (S, t) {
    var v = { fmt: S.fmt, id: S.id, v: S.v, seq: S.seq, pv: A.pvOf(S), status: S.status, settings: S.settings, order: S.order, turn: S.turn, tok: S.tok, created: S.created,
      paused: S.paused ? { at: S.paused.at, why: S.paused.why, auto: S.paused.auto ? 1 : 0, back: S.paused.back || 0 } : null,
      teams: S.teams.map(function (x) {
        var r = A.room(S, x.t);
        var o = { t: x.t, name: x.name, abbr: x.abbr, color: x.color, budget: x.budget, spots: x.spots, won: r.won, paid: r.paid, leads: r.leads, lead: r.lead, money: r.money, spotsLeft: r.spotsLeft, maxNow: A.capFor(S, x.t, '') };
        if (x.cap) o.cap = x.cap;
        var own = S.status === 'setup' && ownPart(S, x); if (own && (own[0] || own[1] || own[2])) o.own = own;   // for A.syncPreview on the page
        return o;
      }),
      lots: S.lots.map(function (l) { return { id: l.id, pid: l.pid, nomBy: l.nomBy, at: l.at, bid: l.bid, by: l.by, leadAt: l.leadAt, ends: l.ends, n: l.n, undo: !!(l._u && l._u.length) }; }),
      done: S.done.map(function (d) { var o = {}; for (var k in d) if (k.charAt(0) !== '_') o[k] = d[k]; return o; }),
      my: null };
    if (S.last) v.last = { at: S.last.at, end: S.last.end };
    if (S.lastAt) v.lastAt = { at: S.lastAt.at, end: S.lastAt.end };
    if (S.asof) v.asof = S.asof;
    if (S.ent) v.ent = S.ent;
    if (S.trades) v.trades = S.trades;
    if (S.calls) v.calls = S.calls.map(function (c) { var o = {}; for (var k in c) if (k !== 'base' && k !== 'row' && k !== 'v') o[k] = c[k]; o.now = callNow(c); return o; });
    if (t && S.maxes[t]) { var m = {}; Object.keys(S.maxes[t]).forEach(function (pid) { m[pid] = S.maxes[t][pid].a; }); v.my = { t: t, maxes: m, n: (S.mn && S.mn[t]) || 0 }; if (A.queue(S, t)) v.my.nq = S.nq[t];
      var mc = Object.keys(m).filter(function (pid) { return S.maxes[t][pid].c; }); if (mc.length) v.my.mc = mc;   // (the ones the commissioner entered for it)
      var g = S.done.filter(function (d) { return d._mx && d._mx.indexOf(t) >= 0; }).map(function (d) { return d.id; }); if (g.length) v.my.gone = g; }   // (sold to another team while this one had a max on him)
    return v;
  };
  // an answer from a server, read on the page. The address can come from a link, so the server may be anybody's: outside the
  // free text (which every page escapes) nothing keeps the characters that could turn a name or a number into page code
  var FREE = { x: 1, name: 1, why: 1, err: 1, text: 1, ua: 1 };
  function defuse(x, k) {
    if (typeof x === 'string') return FREE[k] === 1 ? x : x.replace(/[<>"]/g, '');
    if (Array.isArray(x)) return x.map(function (y) { return defuse(y, ''); });
    if (x && typeof x === 'object') { var o = {}; Object.keys(x).forEach(function (q) { if (q !== '__proto__') o[q.replace(/[<>"]/g, '')] = defuse(x[q], q); }); return o; }
    return x;
  }
  var ODD = /[<>]|\\["u]/;
  // box: what the page keeps of the parts below (box.has). box.miss: something was left out that the page doesn't have as the
  // server means it. Then d comes without its view and its lines: nothing of it may be shown, the page asks for all of it
  A.fromServer = function (raw, box) {
    var d = JSON.parse(raw), odd = ODD.test(raw);
    if (box) { box.miss = false; box.odd = false; if (d && d.view && d.left) { if (!join(d, box)) { box.miss = true; delete d.view; delete d.log; } } }
    return odd || (box && box.odd) ? defuse(d, '') : d;
  };
  // ---- a view with parts left out. Nine tenths of a view hardly ever change (every team's cap sheet, the contract calls, the
  // players sold), and it was sent whole at every bid: over a second on a weak phone signal. A page says which parts it has,
  // each by a hash of its text (have: 'caps:h,calls:h,done:'), and the server leaves out only a part whose hash is the same,
  // names it (left: {caps: h}) and puts a 0 where it was. The page works its hashes out itself, from the text it keeps, and
  // compares again before it puts a part back: a message lost, doubled or late can't put an old part under a new number.
  // A page from before says nothing and is sent everything; a server from before leaves nothing out.
  // Of the players up, 42 at once and one of them changed by a bid, a page that has the list as it was gets only the changed ones
  // ({to: the new list's hash, ch: them, ids: everybody up in order, when somebody came or went}), and works out the new hash as well.
  // Each part: get it (undefined: the view has none), put a 0 in its place, put it back (false: it doesn't fit)
  function onePart(k) { return { get: function (v) { return v[k]; }, cut: function (v) { v[k] = 0; }, put: function (v, x) { if (v[k] !== 0) return false; v[k] = x; return true; }, holes: function (v) { return v[k] === 0; } }; }
  var LISTS = Object.create(null), LISTN = [];   // the last lists of players up that were sent, by hash: { player's lot id: its text }, and in what order
  function listOf(h, list) {
    if (LISTS[h]) return; if (LISTN.length > 40) delete LISTS[LISTN.shift()];
    var o = LISTS[h] = { t: {}, ids: '' }; LISTN.push(h); list.forEach(function (l) { o.t['.' + l.id] = JSON.stringify(l); }); o.ids = list.map(function (l) { return l.id; }).join();
  }
  var lots = onePart('lots');
  lots.holes = function (v) { return !Array.isArray(v.lots); };
  lots.less = function (list, from, to) {   // what's different from the list with that hash; null: not known any more, or most of it is
    listOf(to, list); var was = LISTS[from]; if (!was) return null;
    var ch = list.filter(function (l) { return was.t['.' + l.id] !== JSON.stringify(l); }), ids = list.map(function (l) { return l.id; });
    return ch.length * 2 > list.length ? null : { to: to, ch: ch, ids: ids.join() === was.ids ? 0 : ids };
  };
  lots.more = function (d, had) {   // the whole list again (undefined: it doesn't fit)
    if (!Array.isArray(d.ch) || (d.ids && !Array.isArray(d.ids))) return undefined;
    var by = {}, o, whole = true; had.concat(d.ch).forEach(function (l) { by['.' + l.id] = l; });
    o = (d.ids || had.map(function (l) { return l.id; })).map(function (id) { var l = by['.' + id]; if (!l) whole = false; return l; }); return whole ? o : undefined;
  };
  var PARTS = { lots: lots, settings: onePart('settings'), calls: onePart('calls'), done: onePart('done'), caps: {
    get: function (v) { return v.teams.some(function (x) { return x.cap; }) ? v.teams.map(function (x) { return [x.t, x.cap || null]; }) : undefined; },
    cut: function (v) { v.teams.forEach(function (x) { if (x.cap) x.cap = 0; }); },
    put: function (v, c) {
      if (c.length !== v.teams.length) return false;
      return v.teams.every(function (x, i) { if (c[i][0] !== x.t || (c[i][1] ? x.cap !== 0 : x.cap !== undefined)) return false; if (c[i][1]) x.cap = c[i][1]; return true; });
    },
    holes: function (v) { return v.teams.some(function (x) { return x.cap === 0; }); } } }, NAMES = Object.keys(PARTS);
  // 64 bits of it and its length (cyrb53's mixing). The last text of each part is remembered with its hash: most are the same as a moment ago
  var LASTH = {};
  function hashOf(k, txt) {
    var m = LASTH[k]; if (m && m[0] === txt) return m[1];
    var a = 0xdeadbeef, b = 0x41c6ce57, i, c;
    for (i = 0; i < txt.length; i++) { c = txt.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    var h = (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + txt.length.toString(36); LASTH[k] = [txt, h]; return h;
  }
  A.partHash = function (txt) { return hashOf('', txt); };
  // the page's side: what it has, as it says it to the server, and a view put together again
  A.haveTxt = function (has) { return NAMES.map(function (k) { return k + ':' + (has && has[k] ? has[k][0] : ''); }).join(); };
  function join(d, box) {
    var v = d.view, left = d.left, had = box.has || {}, now = {}, odd = false;
    // (again: a change that is in already, the same message a second time)
    var again = function (k) { return !!PARTS[k].more && !!v[k] && typeof v[k].to === 'string' && v[k].to === had[k][0]; };
    var ok = Object.keys(left).every(function (k) { return NAMES.indexOf(k) >= 0 && had[k] && (had[k][0] === left[k] || again(k)); }) && NAMES.every(function (k) {
      var x = PARTS[k].get(v), to = '', txt;
      if (left[k] && again(k)) { now[k] = had[k]; odd = odd || had[k][2]; v[k] = JSON.parse(had[k][1]); return true; }
      if (left[k] && PARTS[k].more && x && typeof x.to === 'string') { to = x.to; x = v[k] = PARTS[k].more(x, JSON.parse(had[k][1])); if (!x) return false; }
      else if (left[k]) { now[k] = had[k]; odd = odd || had[k][2]; return PARTS[k].put(v, JSON.parse(had[k][1])); }
      else if (PARTS[k].holes(v)) return false;
      if (x !== undefined) { txt = JSON.stringify(x); now[k] = [hashOf(k, txt), txt, ODD.test(txt)]; odd = odd || now[k][2]; }
      return !to || now[k][0] === to;
    });
    if (ok) { box.has = now; box.odd = odd; }
    return ok;
  }
  // the server's side: what a page said it has ({name: hash}, only names known here; null: it can't put parts back), and a view
  // (this page's own, just made) with those taken out: {left, have: what the page has once it has read this}
  A.haveOf = function (txt) {
    if (typeof txt !== 'string' || !txt || txt.length > 300) return null;
    var o = {}; txt.split(',').forEach(function (x) { var i = x.indexOf(':'), k = x.slice(0, i); if (i > 0 && NAMES.indexOf(k) >= 0) o[k] = x.slice(i + 1); }); return o;
  };
  A.leave = function (v, have) {
    var left = {}, now = {};
    Object.keys(have).forEach(function (k) {
      var x = PARTS[k].get(v); now[k] = ''; if (x === undefined) return;
      var h = now[k] = hashOf(k, JSON.stringify(x)), d; if (have[k] === h) { left[k] = h; PARTS[k].cut(v); }
      else if (PARTS[k].less && (d = PARTS[k].less(x, have[k], h))) { left[k] = have[k]; v[k] = d; }
    });
    return { left: left, have: now };
  };
  // a view plus the pool is enough for the room's own sums (capFor, room, payFor) on the page
  A.fromView = function (v, pool) {
    var S = JSON.parse(JSON.stringify(v)); S.pool = pool || {}; S.maxes = {}; S.teams.forEach(function (x) { S.maxes[x.t] = {}; });
    if (v.my) Object.keys(v.my.maxes).forEach(function (pid) { S.maxes[v.my.t][pid] = { a: v.my.maxes[pid], at: 0 }; });
    if (v.my && v.my.nq) { S.nq = {}; S.nq[v.my.t] = v.my.nq; }
    S.log = [];
    return S;
  };
  // ------------------------------------------------------------------ the results
  // every sale, in order: who won him (now: the team that has him, after a trade), the winning bid, what the team pays (after the hometown
  // discount), the years
  A.results = function (S) {
    return S.done.filter(function (d) { return !d.ret && !d.void; }).map(function (d, i) {
      var p = S.pool[d.pid] || { n: d.pid }, T = teamOf(S, d.by);
      return { i: i + 1, id: d.id, pid: d.pid, n: p.n, pos: p.pos || '', nhl: p.nhl || '', age: p.age, t: d.by, team: T ? T.name : d.by, now: holder(d), bid: d.bid, htd: !!d.htd,
        pay: d.pay, term: d.term, first: S.settings.firstSeason, last: A.thru(S, d.term), soldAt: d.soldAt, nomBy: d.nomBy ? nameOf(S, d.nomBy) : 'commissioner', bids: d.n || 0, cm: !!d.cm };
    });
  };
  // the first of a list by f: all of them when they are level. Names in a row: "A, B and C", from five on "A, B, C and 2 more".
  // The three highest bids as text, and how many more went for as much as the third
  A.best = function (L, f) { var m = -Infinity, o = []; L.forEach(function (x) { var y = f(x); if (y > m + 1e-9) { m = y; o = [x]; } else if (y > m - 1e-9) o.push(x); }); return o; };
  A.row = function (N) { if (N.length > 4) N = N.slice(0, 3).concat(N.length - 3 + ' more'); return N.length < 2 ? N.join('') : N.slice(0, -1).join(', ') + ' and ' + N[N.length - 1]; };
  A.highest = function (R) {
    var L = R.slice().sort(function (a, b) { return b.bid - a.bid || a.i - b.i; }), k = L.length > 3 ? L.filter(function (r, i) { return i > 2 && r.bid === L[2].bid; }).length : 0;
    return L.slice(0, 3).map(function (r) { return r.n + ' ' + A.fmtM(r.bid) + ' (' + r.team + ')'; }).join(', ') + (k ? ' and ' + k + ' more at ' + A.fmtM(L[2].bid) : '');
  };
  // the auction in a few lines, for the room's chat when it ends (the whole story is on Results, How it went)
  A.wrap = function (S) {
    var R = A.results(S), by = {}, spent; if (!R.length) return '';
    R.forEach(function (r) { var o = by[r.t] = by[r.t] || { n: 0, a: 0, name: r.team }; o.n++; o.a += r.pay; });
    spent = A.best(Object.keys(by).map(function (t) { return by[t]; }), function (o) { return o.a; });
    var long = A.best(R, function (r) { return r.bids; }), sum = R.reduce(function (s, r) { return s + r.pay; }, 0);
    return 'That\'s the auction: ' + R.length + (R.length === 1 ? ' player' : ' players') + ' sold for ' + A.fmtM(sum) + ' a year. ' + (R.length > 1 ? 'Highest bids: ' : 'The bid: ') +
      A.highest(R) + '.' + (R.length > 3 && long[0].bids > 2 ? ' Most bids: ' + A.row(long.map(function (r) { return r.n; })) + ', ' + long[0].bids + (long.length > 1 ? ' each' : '') + '.' : '') +
      (Object.keys(by).length > 1 ? ' Spent the most: ' + A.row(spent.map(function (o) { return o.name; })) + ', ' + A.fmtM(spent[0].a) + (spent.length > 1 ? ' each' : ' on ' + spent[0].n + (spent[0].n === 1 ? ' player' : ' players')) + '.' : '') + ' The whole story is on Results, under How it went.';
  };
  // ------------------------------------------------------------------ the record the site keeps
  // One finished auction as a file for raw/auctions/ (the build puts it on the site): every sale, every bid and what the
  // moves around them were, the teams' money and the players' estimates. Only what every team saw anyway, and not what
  // people wrote: no chat, no announcements, no max bids, no queues, no sign-ins.
  var KEPT = { open: 1, bid: 1, auto: 1, cm: 1, sold: 1, unsold: 1, undo: 1, void: 1, clock: 1, reopen: 1, trade: 1, untrade: 1, set: 1, pause: 1, resume: 1, start: 1, end: 1, last: 1 };
  A.record = function (v, pool, log) {
    // (a line's words go too: they carry the reasons the commissioner typed for a pause or a correction. The settings' are the room's own)
    var L = log.filter(function (e) { return KEPT[e.k]; }).map(function (e) { var c = {}; for (var k in e) if (k !== 'x' || e.k === 'set') c[k] = e[k]; return c; }), P = {}, use = function (pid) { if (pid && pool[pid]) P[pid] = pool[pid]; }, o = {};
    v.done.concat(L).forEach(function (x) { use(x.pid); use(x.p); }); (v.calls || []).forEach(function (c) { use(c.id); use(c.pid); });
    ['fmt', 'id', 'seq', 'pv', 'status', 'settings', 'order', 'created', 'teams', 'lots', 'done', 'calls', 'asof'].forEach(function (k) { if (v[k] !== undefined) o[k] = v[k]; });
    if (v.trades) o.trades = v.trades.map(function (x) { var c = Object.assign({}, x); delete c.note; return c; });   // (the note is what the commissioner typed)
    return { kind: 'dynasty-puck-auction', v: 1, year: A.year(v), view: o, pool: P, log: L };
  };
  A.year = function (v) { return (/\d{4}/.exec(v.settings.firstSeason) || [''])[0]; };
  // what the recap page reads: { S, log, year }, or null for anything that isn't a record
  A.fromRecord = function (raw) {
    var r; try { r = A.fromServer(raw); } catch (e) { return null; }
    if (!r || r.kind !== 'dynasty-puck-auction' || !r.view || !r.view.settings || !Array.isArray(r.view.teams) || !Array.isArray(r.view.done) || !Array.isArray(r.view.lots) || !Array.isArray(r.log) || !r.pool) return null;
    return { S: A.fromView(r.view, r.pool), log: r.log, year: A.year(r.view) };
  };
  // a name or reason that starts like a formula goes out as text (a leading '), numbers as they are
  var text = function (x) { x = x == null ? '' : String(x); return /^[=+@\t\r-]./.test(x) && !/^[+-]?[\d.,]+%?$/.test(x) ? "'" + x : x; };
  var cell = function (x) { x = text(x); return /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
  A.toCsv = function (rows) { return rows.map(function (r) { return r.map(cell).join(','); }).join('\n') + '\n'; };
  // tab-separated, for pasting into Google Sheets or Excel (tabs and line breaks inside a cell become spaces). A cell that starts
  // with a quote goes in quotes: left as it is, both take it for a quoted one, and read on past its end to the next quote
  A.toTsv = function (rows) { return rows.map(function (r) { return r.map(function (x) { x = text(x).replace(/[\t\r\n]+/g, ' '); return x.charAt(0) === '"' ? '"' + x.replace(/"/g, '""') + '"' : x; }).join('\t'); }).join('\n') + '\n'; };
  // Every file has its columns in one order, the league sheet's: the player, his team, the salary, the contract, the years
  A.resultsRows = function (S) {
    var rows = [['Sale', 'Player', 'Pos', 'NHL team', 'Fantasy team', 'Winning bid ($M)', 'Hometown discount', 'Pays ($M)', 'Contract', 'Years', 'First season', 'Last season', 'Sold at (UTC)', 'Nominated by', 'Bids', 'Traded to']];
    A.results(S).forEach(function (r) {
      rows.push([r.i, r.n, r.pos, r.nhl, r.team, (r.bid / 100).toFixed(2), r.htd ? 'yes' : '', (r.pay / 100).toFixed(2), 'BID', r.term, r.first, r.last, new Date(r.soldAt).toISOString().replace('T', ' ').slice(0, 16), r.nomBy, r.bids, r.now !== r.t ? nameOf(S, r.now) : '']);
    });
    return rows;
  };
  A.resultsCsv = function (S) { return A.toCsv(A.resultsRows(S)); };
  // the league's contract sheet columns (Player, Team, Position, GM, Age, Salary, Contract, Contract Signed, Term Length,
  // the offseason-action column, then one column per season in $M), so the rows paste straight under the sheet's own.
  // o.from: the sheet's first season column (default the auction's first season); o.to: its last (default 6 seasons on);
  // o.after(r): what the sheet writes the season after the deal ends ('RFA' or 'UFA | BID'; blank without it)
  A.sheetPos = function (pos) { var p = String(pos || '').toUpperCase(); return /(^|[^A-Z])G($|[^A-Z])/.test(p) || p === 'G' ? 'G' : /^D($|[^A-Z])/.test(p) || p === 'D' ? 'D' : p ? 'F' : ''; };
  // every contract that comes out of the auction, to enter on the fantasy site: the players won, then the ones kept in a
  // contract call: typed in for the team that won or kept him (t), whoever has him now (now: the trades are entered after, A.tradeEntries).
  // sig = what has to be entered for him; ok = ticked off as it stands now
  A.entries = function (S) {
    var out = [], add = function (x) { x.sig = [x.t, x.sal, x.ct, x.y, x.at].join('|');   /* (with its time: a sale given back and made again on the same terms is a new contract) */ x.ok = !!(S.ent && S.ent[x.pid] === x.sig); out.push(x); };
    A.results(S).forEach(function (r) { add({ pid: r.pid, n: r.n, t: r.t, now: r.now, sal: r.pay, ct: 'BID', y: r.term, at: S.done.filter(function (d) { return d.id === r.id; })[0].soldAt, why: 'won' }); });
    if (S.status !== 'setup') (S.calls || []).forEach(function (c) { if (c.pick > 0) add({ pid: c.id, n: c.n, t: c.t, now: c.to || c.t, sal: c.a, ct: A.callCt(c), y: c.pick, at: c.at || 0, why: 'kept' }); });
    return out;
  };
  // what the fantasy site has for him ({t, sal, ct}, or null: on nobody's roster) against what the auction says: '' = right
  A.entryDiff = function (x, has, name) {
    if (!has || !has.t) return 'not on a roster yet';
    var nm = function (t) { return name ? name(t) : t; };
    if (has.t !== (x.now || x.t)) return has.t === x.t ? 'still with ' + nm(x.t) + ': the trade to ' + nm(x.now) + ' isn\'t in yet' : 'on ' + nm(has.t);
    var d = [];
    if (has.sal !== x.sal) d.push('salary ' + A.fmtM(has.sal));
    if (has.ct !== x.ct) d.push('contract ' + (has.ct || 'blank'));
    return d.join(', ');
  };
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
      var row = [r.n, r.nhl, A.sheetPos(r.pos), r.now, r.age != null ? r.age : '', r.pay * 10000, 'BID', y0, r.term, ''];
      var aft = o.after ? o.after(r) || '' : '';
      for (var y = f0; y <= f1; y++) row.push(y >= y0 && y < y0 + r.term ? +(r.pay / 100).toFixed(2) : y === y0 + r.term ? aft : '');
      rows.push(row);
    });
    return rows;
  };
  // the calls that keep a player, as contract-sheet rows (they replace the rows the sheet has for them now)
  A.callRows = function (S, o) {
    o = o || {};
    var y0 = +String(S.settings.firstSeason).slice(0, 4), f0 = /^\d{4}-\d{2}$/.test(o.from || '') ? +o.from.slice(0, 4) : y0, f1 = /^\d{4}-\d{2}$/.test(o.to || '') ? +o.to.slice(0, 4) : y0 + 5;
    var head = ['Player', 'Team', 'Position', 'GM', 'Age', 'Salary', 'Contract', 'Contract Signed', 'Term Length', String(y0 + 1).slice(2) + ' Offseason Action Required'];
    for (var y = f0; y <= f1; y++) head.push(y + '-' + String(y + 1).slice(2));
    return [head].concat((S.calls || []).filter(function (c) { return c.pick > 0; }).map(function (c) {
      var row = [c.n, c.nhl, A.sheetPos(c.pos), c.to || c.t, c.age != null ? c.age : '', c.a * 10000, A.callCt(c), y0, c.pick, ''], aft = o.after ? o.after({ pid: c.id, term: c.pick, kind: c.kind, ct: A.callCt(c) }) || '' : '';
      for (var y = f0; y <= f1; y++) row.push(y >= y0 && y < y0 + c.pick ? +(c.a / 100).toFixed(2) : y === y0 + c.pick ? aft : '');
      return row;
    }));
  };
  // every call in the shape of the league sheet's "Offseason Action" tab (Decision: Resign or Drop), with the years and
  // the new salary beside it, for a shared sheet; A.readCalls reads it back
  A.callSheet = function (S) {
    var rows = [['Player', 'Team', 'Position', 'GM', 'Age', 'Salary ($M)', 'Contract', 'Decision', 'Years', 'New Salary ($M)', '1-Yr', '2-Yr', '3-Yr', '4-Yr', '5-Yr', '6-Yr']];
    (S.calls || []).forEach(function (c) {
      var r = [c.n, c.nhl, A.sheetPos(c.pos), c.t, c.age != null ? c.age : '', c.sal != null ? +(c.sal / 100).toFixed(2) : '', { rfa: 'RFA', elc: 'ELC1 up', grad: 'MNR graduate' }[c.kind],
        c.pick == null ? '' : c.pick > 0 ? 'Resign' : c.pick === 0 ? 'Drop' : 'Not graduated', c.pick > 0 ? c.pick : '', c.pick > 0 ? +(c.a / 100).toFixed(2) : ''];
      for (var y = 1; y <= 6; y++) { var a = A.callPrice(c, y); r.push(a === undefined ? 'NA' : +(a / 100).toFixed(2)); }
      rows.push(r);
    });
    return rows;
  };
  // a name (or a team, a word) as plain letters: the same one, however it is typed (the letters that have no accent to drop: as in the draft room's A.nameKey)
  var SPELT = { 'ø': 'o', 'ł': 'l', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i' };
  var plain = function (x) { return String(x || '').replace(/[øłæœßẞđðþı]/gi, function (c) { return SPELT[c.toLowerCase()] || c; }).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  A.plain = plain;
  // a paste as rows of cells. Google Sheets and Excel put quotes round a cell that has a line break, a tab or a quote in it
  // ("" for a quote): its line break doesn't end the row
  function pasteRows(text) {
    var x = String(text || '').replace(/\r\n?/g, '\n'), sep = x.indexOf('\t') >= 0 ? '\t' : ',', rows = [], row = [], i = 0, n = x.length;
    while (i <= n) {
      var j = -1, s = '';
      if (x[i] === '"') {
        for (j = i + 1; j < n && (x[j] !== '"' || x[j + 1] === '"'); j++) { s += x[j]; if (x[j] === '"') j++; }
        j = j < n && (j + 1 === n || x[j + 1] === sep || x[j + 1] === '\n') ? j + 1 : -1;   // no closing quote: a plain cell that starts with one
      }
      if (j < 0) { for (j = i; j < n && x[j] !== sep && x[j] !== '\n'; j++); s = x.slice(i, j); }
      row.push(s.replace(/\s+/g, ' ').trim());
      if (j >= n || x[j] === '\n') { if (row.some(Boolean)) rows.push(row); row = []; }
      i = j + 1;
    }
    return rows;
  }
  // decisions pasted from a spreadsheet: {picks: [{pid, n, y, a?}], need: [{pid, n, why}], miss: [names with no call here], blank: n,
  // prices: {n, ex: {n, y, there, here}}: how many players the sheet's own price columns ("2-Yr") have at another price, with one
  // of them (the league sheet's 2027 tab had a dearer draft of the formula than the one in use)}.
  // It finds the Player and Decision columns by their headings (Years, New Salary and GM too when they're there), or without
  // headings the player by name and the decision in the cells after him. "Resign" needs its years: from a Years column, the
  // words ("Resign 3 yrs"), or a salary only one length has. A sheet with a tick box each under "Resign" and "Drop" works
  // too (TRUE/FALSE, x, a check mark, yes). "Term" and "Term Length" are left alone: they may be the old deal's
  // a decision as people write it: 0 let go, -1 didn't graduate, 1 keep, 'open' not decided yet, null can't tell
  // Read word by word: every word has to be one it knows and they all have to say the same thing, or it can't tell ("keep if
  // under $3M", "no, keep him", "resign or drop"): the commissioner decides those, never a guess
  var NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
  var W_KEEP = /^(resign(s|ed|ing)?|sign(s|ed|ing)?|keep(s|ing|er)?|kept|exten(d|ds|ded|ding|sion)|retain(s|ed|ing)?)$/, W_OUT = /^(drop(s|ped|ping)?|releas(e|es|ed|ing)|letgo|walk(s|ed|ing)?|ufa|cut(s|ting)?|buyout|gone|freeagent|(good)?bye|expir(e|es|ed|ing))$/,
    W_NO = /^(not?|nope|nah|n|never|declin(e|es|ed|ing)|refus(e|es|ed|ing)|pass(es|ed|ing)?)$/, W_YES = /^(yes|yep|yeah|yup|y)$/, W_TYPE = /^(rfa|elc)1?$/,
    W_FILL = /^(him|he|his|he's|it|to|for|be|been|being|we|we're|we'll|i|i'm|i'll|am|are|is|will|do|does|did|going|gonna|definitely|please|thanks|thank|you|the|a|an|at|on|option|this|player|too|expensive|afford|way|longer|worth|away|deal|contract|term|of)$/,
    W_OPEN = /(^| )(tb[dac]|un(decided|sure|known)|maybe|pending|later|wait(ing|s)?|idk|dunno|thinking|depends|probably|leaning|likely|possibly|nothing|none)( |$)|(^| )(not|no|still|yet|will|to|cannot) (be )?(decid(e|ed|ing)|decision|sure|know|answer|call|idea|yet|made|certain)( |$)/;
  function readWords(x) {
    var s = ' ' + String(x == null ? '' : x).toLowerCase().normalize('NFKC').replace(/[\u2018\u2019\u00b4`]/g, "'").replace(/[\u2010-\u2015\u2212]/g, '-') + ' ', out = { k: null, y: null };
    var ask = s.indexOf('?') >= 0;
    s = s.replace(/["*“”!()]/g, ' ').replace(/\b(can|wo|do|does|did|is|are|has|have|was|would)n?'t\b|\b(wont|dont|cant|didnt|doesnt|isnt|arent|cannot|hasnt|havent)\b|\b(will|do|does|did|can|has|have|is) not\b/g, ' not ')
      .replace(/\bre[ -]+sign/g, 'resign').replace(/\bbuy(ing)?[ -]?out\b/g, 'buyout').replace(/\bfree[ -]agen(t|cy)\b/g, 'freeagent')
      .replace(/\blet(ting|s)?( him)? (go|walk|expire)\b/g, 'letgo').replace(/\b(bring|brings|bringing|brought)( him)? back\b/g, 'keep').replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '');
    if (!s || /^[-. ?]+$/.test(s) || /^n\/?a$/.test(s)) { out.k = 'open'; return out; }
    if (/^(not|never)( yet| been)? grad(uated?|uating)?( yet)?$/.test(s)) { out.k = -1; return out; }
    var plainS = s.replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (W_OPEN.test(plainS)) { out.k = 'open'; return out; }
    if (ask) return out;                                   // "keep?" asks
    // "no, drop him", "yes, 3 years": the first word on its own, then the rest has to agree with it
    var lead = /^(no|nope|nah|pass|yes|yep|yeah|yup)( thanks| please)?( ?[,;:.]| -) ?(.+)$/.exec(s);
    if (lead) { var r = readWords(lead[4]), no = /^[np]/.test(lead[1]); if (no ? r.k === 0 || /^too expensive$/.test(lead[4]) : r.k === 1) return no ? { k: 0, y: null } : r; return out; }
    var n = { K: 0, O: 0, N: 0, Y: 0, T: 0, A: 0 }, ys = {}, first = '', bad = false;
    s.replace(/(\d)[ -]*(y|yr|yrs|year|years)\b\.?/g, '$1y').split(/[ ,;]+|-(?=[a-z])/).forEach(function (w) {
      var m;
      if (!w || w === '-') return;
      if ((m = /^(\d)y?$/.exec(w)) || (NUMW[w] && (m = [0, NUMW[w]]))) ys[+m[1]] = 1;
      else if (/^(yr|yrs|year|years)$/.test(w)) return;
      else if (/^\$?\d+(\.\d+)?m?$/.test(w) && (/[$.m]/.test(w))) n.A++;
      else if (W_KEEP.test(w)) { n.K++; first = first || 'K'; } else if (W_OUT.test(w)) { n.O++; first = first || 'O'; } else if (W_NO.test(w)) { n.N++; first = first || 'N'; }
      else if (W_YES.test(w)) n.Y++; else if (W_TYPE.test(w)) n.T++; else if (!W_FILL.test(w)) bad = true;
    });
    var yl = Object.keys(ys).map(Number);
    if (bad || yl.length > 1 || yl[0] === 0) return out;
    var extra = yl.length || n.A || n.T;                   // years, an amount or a deal beside "no" or "drop": says two things
    if (n.O) { if (!n.K && !n.N && !n.Y && !extra) out.k = 0; }
    else if (n.N) { if (n.N === 1 && !n.Y && !extra && first === 'N') out.k = 0; }
    else if (n.K || n.Y || n.T || (yl.length && !n.A)) { out.k = 1; out.y = yl.length ? yl[0] : null; }
    return out;
  }
  A.readDecision = function (x) { return readWords(x).k; };
  // the years cell: 3, 3.0, "3 yrs", "three years"; '' when empty, null when it isn't one number of years
  function readYears(x) {
    x = String(x || '').toLowerCase().trim(); if (!x || /^[-?.\u2013\u2014 ]+$/.test(x) || /^n\/?a$/.test(x)) return '';
    var m = /^([a-z]+|\d+)(?:\.0+)?[ -]*(?:y|yrs?|years?)?\.?$/.exec(x); if (!m) return null;
    return /^\d+$/.test(m[1]) ? +m[1] : NUMW[m[1]] || null;
  }
  // a tick box's cell: 1 ticked, 0 not, null can't tell (a cross may mean either; a bare 1 may be a year)
  function readTick(x) {
    x = String(x == null ? '' : x).toLowerCase().replace(/[\ufe0e\ufe0f\s]/g, '');
    return /^(true|x|yes|y|yep|\u2713|\u2714|\u2611|\u2705|\[x\]|checked|ticked)$/.test(x) ? 1 : /^(|false|no|n|nope|-+|\u2013|\u2014|\u2610|\[\]|n\/?a|unchecked)$/.test(x) ? 0 : null;
  }
  var WORDY = /\b(re-? ?sign\w*|sign\w*|keep\w*|kept|drop\w*|releas\w*|let|walk\w*|ufa|cut\w*|not?|don'?t|won'?t|declin\w*|pass\w*|extend\w*)\b/i;
  A.readCalls = function (S, text) {
    var calls = S.calls || [], byN = Object.create(null), out = { picks: [], need: [], miss: [], blank: 0 };
    calls.forEach(function (c) { var k = plain(c.n); (byN[k] = byN[k] || []).push(c); });
    // a name as the sheet has it: exact (accents and punctuation aside), then "Boldy, Matthew", "Lukas Reichel (CHI)" and
    // a short first name (Matt for Matthew) when only one call fits
    var find = function (x) {
      var hit = byN[plain(x)]; if (hit) return hit;
      var y = x.replace(/\s*\([^)]*\)\s*$/, ''), m = /^([^,]+), *([^,]+)$/.exec(y); if (m) y = m[2] + ' ' + m[1];
      if ((hit = byN[plain(y)])) return hit;
      var sp = y.indexOf(' '), fi = plain(y.slice(0, sp)), la = plain(y.slice(sp)); if (sp < 0 || fi.length < 3 || !la) return null;
      hit = calls.filter(function (c) { var q = c.n.indexOf(' '), f2 = plain(c.n.slice(0, q)); return plain(c.n.slice(q)) === la && f2.length > 2 && (f2.indexOf(fi) === 0 || fi.indexOf(f2) === 0); });
      return hit.length === 1 ? hit : null;
    };
    var col = null, seen = {};
    pasteRows(text).forEach(function (c) {
      var low = c.map(function (x) { return x.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim(); }), f = function (re) { for (var i = 0; i < low.length; i++) if (re.test(low[i])) return i; return -1; };
      var pi = f(/^((nhl )?players?( name)?|name)$/), di = f(/^((the |your |gm |offseason )?(decision|action|call)( resign or drop| resign drop)?|resign or drop|keep or drop)$/), ki = f(/^(re ?sign|keep|kept|extend)( him)?$/), oi = f(/^(drop|release|let( him)? go|cut)( him)?$/), yi = f(/^(years?|yrs?|(#|no|number) (of )?(years|yrs)|new (term|years|length)|length|years kept|how many years|resign (years|term))$/);
      if (pi >= 0 && (low[pi] === 'player' || di >= 0 || yi >= 0 || ki >= 0 || oi >= 0)) {
        col = { p: pi, d: di, k: ki, o: oi, y: yi, a: f(/^new (salary|aav|cap hit)/), g: f(/^(gm|owner|manager|fantasy team)$/), pr: {} };
        low.forEach(function (x, i) { var m = /^([1-6]) y(?:ea)?rs?( extension)?( cap( hit)?| price| salary)?$/.exec(x); if (m) col.pr[m[1]] = i; });
        return;
      }
      // Resign and Drop on a second heading row, under a "Decision" that spans both
      if (col && ki >= 0 && oi >= 0 && !find(c[col.p] || '')) { col.k = ki; col.o = oi; if (col.d === ki || col.d === oi) col.d = -1; if (col.y < 0) col.y = yi; return; }
      var ni = -1, hit = null;
      if (col) { ni = col.p; hit = find(c[ni] || ''); }
      else for (var i = 0; i < c.length && !hit; i++) { hit = find(c[i]); if (hit) ni = i; }
      if (hit && hit.length > 1) {   // two players with one name: the GM or the position tells them apart
        var hs = hit.filter(function (x) { return c.some(function (z) { z = plain(z); return z && (z === plain(x.t) || z === plain(nameOf(S, x.t))); }); }); if (hs.length !== 1) hs = (hs.length ? hs : hit).filter(function (x) { return c.indexOf(A.sheetPos(x.pos)) >= 0; });
        if (hs.length !== 1) { out.need.push({ pid: hit[0].id, n: hit[0].n, why: 'two players have this name: enter it by hand' }); return; }
        hit = hs;
      }
      var after = c.slice(ni + 1), dec = '', two = false, box = '', yb = col && col.y >= 0 ? c[col.y] || '' : '';
      if (col && col.d >= 0) dec = c[col.d] || '';
      if (col && (col.k >= 0 || col.o >= 0)) {
        // a tick box for each answer: exactly one ticked is the decision. Both, or a length with neither, is asked about
        var kc = col.k >= 0 ? c[col.k] || '' : '', oc = col.o >= 0 ? c[col.o] || '' : '', ky = /^\d\s*(y|yrs?|years?)$/i.test(kc), kt = ky ? 1 : readTick(kc), ot = readTick(oc);
        // a Resign column on its own may hold words instead ("no", "3 years", "let go"): read like a decision
        if (col.o < 0 && !dec && kc && !/^\d+$/.test(kc) && (kt === null || /^no?$/i.test(kc))) dec = kc;
        else if (kt === null || ot === null) box = 'can\'t tell what "' + (kt === null ? kc : oc).slice(0, 60) + '" under ' + (kt === null ? 'Resign' : 'Drop') + ' means: enter it by hand';
        else if (kt && ot) box = 'both Resign and Drop are ticked: enter it by hand';
        else if (kt || ot) { var td = kt ? 'Resign' + (ky ? ' ' + kc : '') : 'Drop'; if (dec && readWords(dec).k !== (kt ? 1 : 0)) box = 'the decision says "' + dec.slice(0, 60) + '" and ' + (kt ? 'Resign' : 'Drop') + ' is ticked: enter it by hand'; else dec = dec || td; }
        else if (!dec && readYears(yb)) box = 'a length, but neither Resign nor Drop is ticked';
      } else if (!col && after.some(function (x) { return /^true$/i.test(x); })) box = 'can\'t tell which box is ticked: copy the heading row (Player, Resign, Drop) too';
      if (!col || (col.d < 0 && col.k < 0 && col.o < 0)) {
        // no Decision heading: the cell that says one (not a position, a contract type or a bare number, unless that's all there is)
        var says = after.filter(function (x) { return x.length > 1 && !/^[\d$.,%\s]+m?$/i.test(x) && !/^(rfa|elc)1?$|^n\/?a$/i.test(x) && !/^\d\s*(y|yrs?|years?)$/i.test(x) && /[a-z?]/i.test(x) && (readWords(x).k !== null || WORDY.test(x)); });
        dec = says[0] || after.filter(function (x) { return /^\d\s*(y|yrs?|years?)$/i.test(x); })[0] || (after.length === 1 && /^\d$/.test(after[0]) ? after[0] : '');
        two = says.some(function (x) { return readWords(x).k !== readWords(says[0]).k; });
      }
      if (!hit) { if ((dec || (box && col)) && c[ni < 0 ? 0 : ni]) out.miss.push(c[ni < 0 ? 0 : ni]); return; }
      var C = hit[0], yc = yb, ry = readYears(yb) || (dec && readWords(dec).y), off = null;
      if (col) Object.keys(col.pr).forEach(function (y) {
        var v = parseFloat(String(c[col.pr[y]] || '').replace(/[$,\s]/g, '')), here = A.callPrice(C, +y); if (!isFinite(v) || !(v > 0) || here === undefined) return;
        v = Math.round(v >= 1000 ? v / 1e4 : v * 100); if (Math.abs(v - here) > 6 && (!off || +y === ry)) off = { n: C.n, y: +y, there: v, here: here };   // (6: a sheet shows 11.125 as 11.1)
      });
      if (off) { out.prices = out.prices || { n: 0, ex: off }; out.prices.n++; }
      if (!dec && !yc && !box) { out.blank++; return; }
      if (seen[C.id]) { out.need.push({ pid: C.id, n: C.n, why: 'he is in the paste twice: the first one was read' }); return; }
      seen[C.id] = 1;
      if (box) { out.need.push({ pid: C.id, n: C.n, why: box }); return; }
      var y = null, rd = dec ? readWords(dec) : { k: 1, y: null }, kind = two ? null : rd.k, yn = readYears(yc), raw = [plain(c[ni]) !== plain(C.n) ? c[ni] : '', dec, yc].filter(Boolean).join(', ').slice(0, 80);
      var gt = col && col.g >= 0 && S.teams.filter(function (x) { var z = plain(c[col.g]); return z && (z === plain(x.t) || z === plain(x.name)); })[0];
      if (gt && gt.t !== C.t) raw = (raw + ' (the sheet has him with ' + gt.name + ')').slice(0, 160);
      if (kind === 'open') { out.blank++; delete seen[C.id]; return; }
      if (kind === null || (kind === -1 && C.kind !== 'grad')) { out.need.push({ pid: C.id, n: C.n, x: raw, why: 'can\'t tell what "' + dec.slice(0, 60) + '" means: enter it by hand' }); return; }
      if (kind < 1) y = kind;
      else {
        if (yn === null || (yn && rd.y && yn !== rd.y)) { out.need.push({ pid: C.id, n: C.n, x: raw, why: yn === null ? 'can\'t tell how many years "' + yc.slice(0, 40) + '" is: enter it by hand' : 'the decision and the years column say different lengths' }); return; }
        y = yn || rd.y || null;
        if (y === null && !(col && (col.d >= 0 || col.k >= 0))) { var mm = after.map(function (x) { return /^(\d)\s*(y|yr|yrs|year|years)$/i.exec(x); }).filter(Boolean)[0]; if (mm) y = +mm[1]; }
        if (y === 0) y = null;
      }
      var am = col && col.a >= 0 ? parseFloat(String(c[col.a] || '').replace(/^(\D*\d+),(\d{1,2})(\D*)$/, '$1.$2$3').replace(/[$,\sM]/gi, '')) : NaN, amt = isFinite(am) && am > 0 ? Math.round(am >= 1000 ? am / 1e4 : am * 100) : null;
      if (y === null && amt != null) { var os = C.opts.filter(function (o) { return o[1] === amt; }); if (os.length === 1) y = os[0][0]; }
      if (y === null) { out.need.push({ pid: C.id, n: C.n, x: raw, why: 'kept, but for how many years?' }); return; }
      var pr = y > 0 ? A.callPrice(C, y) : 0;
      if (y > 0 && pr === undefined && amt == null) { out.need.push({ pid: C.id, n: C.n, why: 'the rules have no price for ' + y + ' years' }); return; }
      var P = { pid: C.id, n: C.n, t: C.t, y: y, x: raw };
      if (y > 0 && amt != null && amt !== pr) { P.a = amt; P.rule = pr; }
      out.picks.push(P);
    });
    return out;
  };
  var DID = { setup: 'Set up', note: 'Note', call: 'Contract call', start: 'Auction opened', end: 'Auction over', open: 'Nominated', bid: 'Bid', auto: 'Bid by a max', cm: 'Bid for the team', sold: 'Sold', unsold: 'Sale given back',
    undo: 'Bid undone', void: 'Taken down', clock: 'Clock set', reopen: 'Back up for bids', set: 'Settings changed', pause: 'Paused', resume: 'Resumed', last: 'Last players', lastat: 'Time for the last players', team: 'Team changed',
    trade: 'Trade', untrade: 'Trade taken back', order: 'Nomination order', pool: 'Player pool', turn: 'Turn to nominate', miss: 'Turn ran out', pass: 'Turn passed', sync: 'HQ\'s changes brought in' };
  A.historyRows = function (S) {
    var rows = [['#', 'Time (UTC)', 'What', 'Player', 'Fantasy team', 'Listing', 'Amount ($M)', 'Undone', 'By the commissioner', 'Note']];
    S.log.forEach(function (e) {
      if (e.k === 'chat' || e.k === 'msg') return;
      var p = e.p && (S.pool[e.p] || callOf(S, e.p));   // (one kept in a contract call since isn't in the pool any more)
      rows.push([e.s, new Date(e.at).toISOString().replace('T', ' ').slice(0, 19), e.k === 'last' && e.off ? 'Teams can nominate again' : e.k === 'unsold' && e.fix ? 'Sale corrected' : DID[e.k] || e.k,
        p ? p.n : e.n && typeof e.n === 'string' ? e.n : '', e.t ? nameOf(S, e.t) : '', e.l || '', e.a != null ? (e.a / 100).toFixed(2) : '', e.u ? 'yes' : '', e.cm || e.k === 'cm' ? 'yes' : '',
        (e.k === 'sold' && e.term ? [e.term + (e.term === 1 ? ' year' : ' years') + (e.pay !== e.a ? ', pays ' + A.fmtM(e.pay) + ' (hometown discount)' : '')] : []).concat(e.x || []).join(' · ')]);
    });
    return rows;
  };
  A.historyCsv = function (S) { return A.toCsv(A.historyRows(S)); };
  // checks the state's own sums (tests and the server's self-check): [] or a list of problems
  A.audit = function (S) {
    var bad = [], said = {}, rules = -1;   // said: each sale as the history has it, rules: the last change after which the sum may come out differently
    S.log.forEach(function (e, i) { if (e.k === 'sold') said[e.l] = i; else if (e.k === 'sync' || e.k === 'set') rules = i; });
    S.teams.forEach(function (x) {
      var r = A.room(S, x.t), n = (S.tok || {})[x.t];
      if (n != null && !(isInt(n) && n >= 0)) bad.push(x.t + ' has ' + n + ' nominations');
      if (r.spotsLeft < 0 && r.won + r.leads) bad.push(x.t + ' has more players than open spots');
      if (r.money < 0 && x.budget >= 0) bad.push(x.t + ' is over its budget by ' + A.fmtM(-r.money));
      if (x.cap && A.capsOn(S) && x.budget !== S.settings.caps[0] + (x.cap.adj[0] || 0) - (x.cap.com[0] || 0)) bad.push(x.t + '\'s budget doesn\'t match its cap sheet');
      if (S.settings.futureCap === 'block') A.futureOver(S, x.t).forEach(function (k) { bad.push(x.t + ' is over the ' + A.season(S, k) + ' cap'); });
    });
    var seen = {};
    S.lots.forEach(function (l) { if (seen[l.pid]) bad.push(l.pid + ' is up twice'); seen[l.pid] = 1; if (!teamOf(S, l.by)) bad.push(l.id + ' has no leader'); });
    S.done.forEach(function (d) { if (!d.ret && !d.void) { if (seen[d.pid]) bad.push(d.pid + ' sold and up, or sold twice'); seen[d.pid] = 1; } });
    // every sale: a team of this auction, what the history says it went for, and under the rules it was made with (the ones of now, if nobody
    // changed any since) the salary and the years the winning bid gives. One older than the history kept: only that the two amounts go together
    S.done.forEach(function (d) {
      if (d.ret || d.void) return;
      var i = said[d.id], e = i === undefined ? null : S.log[i], pay = A.payFor(S, d.by, d.pid, d.bid), now = e && i > rules && S.settings.minSalary != null;   // (an auction from before that setting: its discounts were worked out without it)
      if (!teamOf(S, d.by)) { bad.push(d.pid + ' is sold to ' + d.by + ', no team here'); return; }
      if (e && (e.t !== d.by || e.a !== d.bid)) bad.push(d.pid + ' is sold to ' + d.by + ' for ' + A.fmtM(d.bid) + ', and the history says ' + e.t + ', ' + A.fmtM(e.a));
      if (!isInt(d.pay) || (e && e.pay != null && e.pay !== d.pay) || (now ? d.pay !== pay : d.pay > d.bid || !d.htd !== (d.pay === d.bid))) bad.push(d.pid + ' costs ' + d.by + ' ' + A.fmtM(d.pay) + ', which isn\'t what a winning bid of ' + A.fmtM(d.bid) + ' comes to');
      if (!isInt(d.term) || d.term < 1 || (e && e.term != null && e.term !== d.term) || (now && d.term !== A.term(S, d.bid))) bad.push(d.pid + ' has ' + d.term + ' years, which isn\'t what a winning bid of ' + A.fmtM(d.bid) + ' gives');
    });
    (S.calls || []).forEach(function (c) {
      var w = callNow(c), p = S.pool[c.id];
      if (w.pool && !p) bad.push(c.n + ' was let go but isn\'t in the pool');
      if (!w.pool && p) bad.push(c.n + ' is kept but in the pool');
      if (S.status !== 'setup' && c.pick == null) bad.push('no contract call on ' + c.n + ' after the start');
    });
    S.done.forEach(function (d) { if (d.to && (d.to === d.by || d.ret || d.void || !teamOf(S, d.to))) bad.push(d.pid + ' was traded, and his sale says otherwise'); });
    if (S.last && S.turn) bad.push('a team is on the clock to nominate after the last players were called');
    if (S.lastAt && (S.last || S.status === 'done')) bad.push('a time is still set for the last players, who were called');
    for (var i = 1; i < S.log.length; i++) if (S.log[i].s <= S.log[i - 1].s) { bad.push('log out of order at ' + S.log[i].s); break; }
    return bad;
  };
  return A;
});
