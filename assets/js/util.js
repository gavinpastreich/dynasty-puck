/* Dynasty Puck HQ - small utilities (formatting, DOM, storage, hash routing helpers). */
(function () {
  'use strict';
  var DP = window.DP = window.DP || {};
  var U = DP.U = {};
  DP.pages = DP.pages || Object.create(null);   // (no built-in names: #/constructor isn't a page)

  U.esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var esc = U.esc;
  // the window's width, kept until it changes: asking the browser for it while a page is being drawn makes it lay out the
  // half-drawn page first (0.1 s on a slow phone for a long table, 0.8 s in all on Hot & Cold)
  var VW = 0;
  U.vw = function () { return VW || (VW = window.innerWidth || 1200); };
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', function () { VW = 0; }, true);
  // the formatters are made once and kept: toLocaleString with options builds a new one on every call (15 µs for a
  // number, 40 µs for a date on a desktop, four times that on a phone), and the tables call these thousands of times
  var NF = {}, DF = null;
  U.fmt = function (x, d) {
    if (x === null || x === undefined || isNaN(x)) return '–';
    d = d === undefined ? 0 : d;
    var f = NF[d] || (NF[d] = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
    var s = f.format(Number(x));
    return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s;   // a value that rounds to zero shows 0.0, not -0.0
  };
  U.dateY = function (iso) { var d = new Date(iso + 'T12:00:00Z'); return isNaN(d) ? String(iso || '–') : U.date(d) + ', ' + d.getUTCFullYear(); };   // a date with its year
  U.fmt1 = function (x) { return U.fmt(x, Math.abs(x % 1) > 0.049 ? 1 : 0); };   // a decimal only where there is one (Cor counts whole shot attempts)
  U.m = function (x, d) { // $M
    if (x === null || x === undefined || isNaN(x)) return '–';
    d = d === undefined ? (Math.abs(x) >= 10 ? 1 : 2) : d;
    var a = Math.abs(x).toFixed(d);
    return (x < 0 && +a > 0 ? '-$' : '$') + a + 'M';
  };
  // a salary somebody signed for, to the cent he signed it: $10.85M stood as $10.8M (a hometown discount takes 10% off, so many have two decimals)
  U.sal = function (x) { return U.m(x, Math.abs(x) >= 10 && Math.abs(x * 10 - Math.round(x * 10)) > 1e-6 ? 2 : undefined); };
  U.sm = function (x, d) { return (x > 0 ? '+' : '') + U.m(x, d); };
  U.usd = function (x) { return '$' + +(+x).toFixed(2) + 'M'; };   // money in a sentence: $1M, $1.5M, $1.75M
  // the league's own numbers in a sentence, from its settings (config/league.json), so that a changed rule changes the words too.
  // others: the other teams in the league; drop: the contracts that leave dead cap
  U.rule = function (k) {
    var R = DP.E.RULES, L = R.lineup, pc = function (x) { return Math.round(x * 1000) / 10 + '%'; }, D = (R.deadCapContracts || []).map(function (c) { return c === 'ELC1' ? 'ELC' : c; }).sort(function (a, b) { return 'BID RFA1 ELC'.indexOf(a) - 'BID RFA1 ELC'.indexOf(b); });
    return { htd: pc(R.htdPct || 0), dead: pc(R.deadCapPct), drop: D.length > 1 ? D.slice(0, -1).join(', ') + ' or ' + D[D.length - 1] : D.join(''), elc: U.usd(R.elcSalary), min: U.usd(R.minSalary), age: R.rfaAge || 27,
      lineup: L.F + 'F / ' + L.D + 'D / ' + L.G + 'G', others: DP.E.teams.length - 1, po: ((DP.meta.playoffs || {}).teams || 8) + ' of ' + DP.E.teams.length }[k];
  };
  // a chance of something not decided yet: never 0% or 100% ("<1%", ">99%"; with d decimals "<0.1%", ">99.9%"). settled: it is
  // decided after all (no games left), so 0% and 100% are the truth. The "<" needs no escaping: a tag never starts with a digit
  U.an = function (s) { return (/^(8|11|18)/.test(s) ? 'an ' : 'a ') + s; };   // "an 8% chance", "a 9% chance"
  U.odds = function (x, d, settled) {
    var s = U.pct(x, d), v = parseFloat(s); if (settled || isNaN(v)) return s;
    return v >= 100 ? '>' + (100 - Math.pow(10, -(d || 0))).toFixed(d || 0) + '%' : v <= 0 ? '<' + Math.pow(10, -(d || 0)).toFixed(d || 0) + '%' : s;
  };
  // a season's chance (playoffs, title), counted in simulated seasons: all or none of them is only certain once the regular season is over
  // (no chance at all while the season's auction is to come: DP.early)
  DP.poPct = function (x, d) { return DP.early(0) ? '–' : U.odds(x, d, (x === 0 || x === 1) && (DP.E.nowWeek() >= DP.E.REG_WEEKS || !!DP.E.poSeeds())); };
  // a category's chance (E.matchupProbs): it is exactly 0 or 1 only when that is certain (no goalie in the lineup), otherwise "<1%" and ">99%"
  DP.catPct = function (x) { return U.odds(x, 0, x === 0 || x === 1); };
  // How far playoff ('po') or title ('champ') odds can move by chance alone between the site's own n simulated seasons and the
  // same n, on the same random draws, with a deal made: two standard errors. Shared draws leave 0.33 of the error two separate
  // runs would have in playoff odds and 0.55 in title odds (six deals, 24 seeds each; 0.41 and 0.68 at most, 2026-12-24)
  var SHARED = { po: 0.4, champ: 0.65 };
  DP.oddsNoise = function (k, a, b, n) {
    var v = function (p) { p = Math.min(1 - 2 / n, Math.max(2 / n, p)); return p * (1 - p); };
    return 2 * SHARED[k] * Math.sqrt((v(a) + v(b)) / n);
  };
  // the odds after a deal as text: the change only when it is more than that noise, else "about the same"
  DP.oddsMove = function (k, a, b, n) { return { same: Math.abs(b - a) <= DP.oddsNoise(k, a, b, n), d: (b - a) * 100 }; };
  // A season whose auction is still to come (E.auctionDue; y: 0 = this one, 1 = the next, once this one is over): every page
  // leaves its odds, projected standings and power ranking out and says this instead. '' / null in a season under way
  DP.early = function (y) { return DP.E.auctionDue(y); };
  // t: a team's own count after it
  DP.earlyText = function (y, t) {
    var D = DP.early(y); if (!D) return '';
    return 'Too early for odds or projected standings: the ' + DP.sy(D.y) + ' auction is still to come, and the ' + DP.E.teams.length + ' teams have players signed for only ' + D.have + ' of their ' + D.need + ' starting places' + (t && D.by[t] !== undefined ? ' (' + U.teamName(t) + ': ' + D.by[t] + ' of ' + D.one + ')' : '') + '.';
  };
  // the tile in the place of "Projected finish" and "Playoff odds"
  DP.earlyTile = function (t) { var D = DP.early(0); return DP.statTile('Starters signed', D.by[t] + ' of ' + D.one, 'odds and projected standings come after the auction'); };
  // over matchups, lineups and category ranks, which are shown and go by what is signed; what: the word for what changes
  DP.earlyNote = function (what) {
    var D = DP.early(0); return D ? '<div class="callout">This goes by the players signed so far, for ' + D.have + ' of the league\'s ' + D.need + ' starting places. The ' + DP.sy(0) + ' auction is still to come and changes every ' + what + '.</div>' : '';
  };
  DP.earlyHtml = function (y, t) { var x = DP.earlyText(y, t); return x && '<div class="callout">' + U.esc(x) + '</div>'; };
  // the lineup check (E.lineupCheck), kept while nothing it reads has changed: it isn't cheap on a phone
  // for every team at once: the week's win chances ask for both sides' (DP.weekLu)
  var chkMemo = { n: 0 };
  // what the better lineup adds, as the two figures next to it show: 8.15 against 7.43 is 0.72, not the 0.73 their unrounded values give
  DP.lineupGain = function (chk) { return Math.max(0, (Math.round(chk.eOpt * 100) - Math.round(chk.eSet * 100)) / 100); };
  DP.lineupChk = function (team, wi) {
    var E = DP.E, opp = wi === null || wi === undefined ? null : E.opponent(team, wi);
    var slots = function (t) { return (E.rosters[t] || []).map(function (p) { return p.id + p.fs; }).join(); };
    var key = [E.version, team, wi, slots(team), opp ? slots(opp) : ''].join('|');
    if (!(key in chkMemo)) { if (chkMemo.n >= 60) chkMemo = { n: 0 }; chkMemo[key] = E.lineupCheck(team, wi); chkMemo.n++; }
    var v = chkMemo[key], R = v && v.room, keep = {}, mv;
    if (R) { v.opt.lu.F.concat(v.opt.lu.D, v.opt.lu.G).forEach(function (x) { keep[x.p.id] = 1; }); mv = DP.roomMoves(team, wi, keep); R.moves = mv.slice(0, R.over); R.alt = mv.slice(R.over, R.over + 3); R.short = Math.max(0, R.over - mv.length); }   // (your tags may have changed since)
    return v;
  };
  // A lineup in Fantrax that no longer fits its spots: a trade puts the new players straight into it (2026-12-24: 14 forwards and 5
  // defensemen active after one, 21 starters for 20 spots, and no page said so). null when it fits, else "14 forwards for 12 spots and
  // 5 defensemen for 6". A player Fantrax lets start at both F and D (p.fd) counts where there is room. Empty spots alone are not this
  DP.lineupShape = function (team) {
    var L = DP.E.RULES.lineup, n = { F: 0, D: 0, G: 0 }, both = 0;
    (DP.E.rosters[team] || []).forEach(function (p) { if (p.fs !== 'A') return; if (p.fd && !p.G) both++; else n[p.G ? 'G' : p.pos === 'D' ? 'D' : 'F']++; });
    while (both--) n[L.D - n.D > 0 && L.D - n.D >= L.F - n.F ? 'D' : 'F']++;
    if (n.F <= L.F && n.D <= L.D && n.G <= L.G) return null;
    var w = { F: ['forward', 'forwards'], D: ['defenseman', 'defensemen'], G: ['goalie', 'goalies'] };
    return ['F', 'D', 'G'].filter(function (k) { return n[k] !== L[k]; }).sort(function (a, b) { return (n[b] - L[b]) - (n[a] - L[a]); })
      .map(function (k, i) { return (n[k] || 'no') + ' ' + w[k][n[k] === 1 ? 0 : 1] + ' for ' + L[k] + (i ? '' : ' spots'); }).join(' and ').replace(/ and (.* and )/, ', $1');
  };
  // the best lineup of week wi: for the next lock the one the lineup check suggests, as the Team Hub lists it
  DP.bestWeek = function (t, wi) { var E = DP.E, chk = wi === E.lockWeek() ? DP.lineupChk(t, wi) : null; return chk ? chk.opt : E.baseline[t][wi] || E.baseline[t][0]; };   // (no check: no lineup set on Fantrax)
  // where a pick of the next draft is expected, as "1.02" (round 1, 2nd pick)
  DP.pickAt = function (pk) { var n = DP.E.teams.length, k = Math.max(1, Math.min(n, DP.E.pickOverall(pk) - (pk.round - 1) * n)); return pk.round + '.' + ('0' + k).slice(-2); };
  // The best lineup of a team's week, the one for every page that shows, compares or simulates a week's lineups: for the next
  // lock the one the Team Hub says to set, whose call-ups from an IR or Minors slot are worth the roster spot they take (the
  // Weekly Matchup, the Dashboard and Try a lineup started whoever projects best, a goalie in an IR slot with the roster
  // full, and gave that lineup's chance: 54% beside 53% for the one to set. 2026-12-24); for the weeks after it the projection
  // (E.baseline); for a week that has locked, today's best. out: players (ids) who don't play, for the next lock: the best
  // healthy one left on Active or Bench takes each one's place, and the rest of the lineup stays
  DP.weekLu = function (t, wi, out) {
    var E = DP.E, ros = E.rosters[t], none = !out || !Object.keys(out).length, A = wi >= E.openFrom() && E.baseline[t][wi] ? DP.bestWeek(t, wi) : E.teamWeek(ros, wi, { injuries: true });
    if (none) return A;
    if (wi !== E.lockWeek() || A === E.baseline[t][wi]) return E.teamWeek(ros, wi, { injuries: true, exclude: out });
    var on = {}, free = [];
    ['F', 'D', 'G'].forEach(function (k) { A.lu[k].forEach(function (x) { if (out[x.p.id]) free.push(k); else on[x.p.id] = 1; }); });
    free.forEach(function (k) {
      var b = null; ros.forEach(function (p) {
        if (on[p.id] || out[p.id] || !p.r || (p.fs !== 'A' && p.fs !== 'R') || E.injuredOut(p, wi) || !(k === 'G' ? p.G : !p.G && (k === 'D' ? p.D || p.fd : !p.D || p.fd))) return;
        var v = E.weeklyValue(p, wi); if (v > 0 && (!b || v > b.v)) b = { p: p, v: v };
      });
      if (b) on[b.p.id] = 1;
    });
    return free.length ? E.teamWeek(ros, wi, { only: on, injuries: true }) : A;
  };
  // A team has irSlots IR slots (config/league.json). How many are open once the players in keep (ids: called up, or traded away)
  // have left theirs; and which of the injured players in L ({p, free}) those take, the highest salary first
  DP.irSlots = function () { return DP.E.RULES.irSlots || 3; };
  DP.irOpen = function (team, keep) { return Math.max(0, DP.irSlots() - (DP.E.rosters[team] || []).filter(function (p) { return p.fs === 'IR' && !(keep && keep[p.id]); }).length); };
  DP.irFit = function (team, L, keep) { return L.slice().sort(function (a, b) { return b.free - a.free || (b.p.DV || 0) - (a.p.DV || 0); }).slice(0, DP.irOpen(team, keep)); };
  // the ways to free a roster spot (E.roomMoves), a player you tagged Untouchable last (notes.js). An injured player goes to IR only
  // where there is a slot for him (nebsnave had three on IR and read "Room for any of them: Brandon Hagel to IR". 2026-12-24): without
  // one he can go down if he is a minor leaguer, or be dropped like anybody else. DP.roomFit: the same for a list that is there already
  DP.roomMoves = function (team, wi, keep) { return DP.roomFit(team, DP.E.roomMoves(team, wi, keep), keep); };
  DP.roomFit = function (team, L, keep) {
    var E = DP.E, ir = L.filter(function (x) { return x.how === 'IR'; }), fit = DP.irFit(team, ir, keep), at = { IR: 0, minors: 1, drop: 2 };
    if (fit.length < ir.length) {
      L = L.map(function (x) {
        if (x.how !== 'IR' || fit.indexOf(x) >= 0) return x;
        var p = x.p, dc = E.deadCap(p); if (p.ct === 'MNR') return E.graduation(p).status === 'graduated' ? null : Object.assign({}, x, { how: 'minors' });
        return Object.assign({}, x, { how: 'drop', dead: E.sum(dc), dead0: dc[0] || 0, free: x.free - (dc[0] || 0), cost: E.dropCost(p) });
      }).filter(Boolean).sort(function (a, b) { return at[a.how] - at[b.how] || (a.how === 'drop' ? E.cmpKeys(E.dropKey(a.p, a.use), E.dropKey(b.p, b.use)) : a.use - b.use || (a.p.DV || 0) - (b.p.DV || 0)); });
    }
    return DP.notes ? DP.notes.last(L, team) : L;
  };
  // "green", "red" and "yellow" in a text, in the colors somebody has chosen for them (Settings: "Good and bad", and the schemes for color-blind people)
  var HUE = { b: { green: 'blue' }, rg: { green: 'blue', red: 'orange', yellow: 'pale yellow' }, by: { green: 'teal' }, any: { green: 'blue', red: 'orange' } };
  U.hue = function (w) { var d = document.documentElement.dataset, m = HUE[d.gb === 'b' ? 'b' : d.scheme]; return m ? w.replace(/green|red|yellow/gi, function (x) { var y = m[x.toLowerCase()]; return !y ? x : x[0] < 'a' ? y[0].toUpperCase() + y.slice(1) : y; }) : w; };
  U.pct = function (x, d) { return x === null || x === undefined || isNaN(x) ? '–' : (x * 100).toFixed(d === undefined ? 0 : d) + '%'; };
  // signed number; one that rounds to zero shows plain 0.0 (not -0.0 or +0.0)
  U.sgn = function (x, d) { if (x === null || x === undefined || isNaN(x)) return '–'; var s = U.fmt(x, d === undefined ? 1 : d); if (/^-?0(\.0+)?$/.test(s)) return s.replace(/^-/, ''); return x > 0 ? '+' + s : s; };
  // the same for whole numbers in running text and shaded cells: "+3", "-2", and "0" (never "-0" or "+0"). A number's minus is
  // the "-" of U.fmt and U.m on every page; "−" only between two things in a formula
  U.chg = function (x, d) { var s = Math.abs(x).toFixed(d || 0); return (+s === 0 ? '' : x > 0 ? '+' : '-') + s; };
  U.ord = function (n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  U.rate = function (x) { return x === null || x === undefined ? '–' : x.toFixed(3).replace(/^0/, ''); };
  U.clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  U.season = function (s) { s = String(s); return s.slice(0, 4) + '-' + s.slice(6, 8); };
  U.date = function (d) {
    if (!d) return '–';
    if (!(d instanceof Date) || isNaN(d)) return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });   // as before ("Invalid Date")
    return (DF || (DF = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }))).format(d);
  };
  // today where the reader is, as '2026-12-23' (toISOString is a day ahead every evening in North America)
  U.today = function () { return new Date().toLocaleDateString('en-CA'); };
  U.qs = function (sel, root) { return (root || document).querySelector(sel); };
  U.qsa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  U.by = function (f, desc) { return function (a, b) { var x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); }; };
  // fn once the page as it is now has been on the screen: for what may come a turn later (a page out of sight has no frames)
  U.afterLook = function (fn) { if (document.visibilityState === 'hidden' || !window.requestAnimationFrame) setTimeout(fn, 0); else requestAnimationFrame(function () { setTimeout(fn, 0); }); };
  // fn(item, i) for each item in order, a slice at a time (about 40 ms, then the page gets a turn), then done(); stops
  // when alive() turns false (the page moved on). In one loop a phone-speed CPU froze for a third of a second or more
  // done runs in a turn of its own when the last slice took a while (it often draws the page)
  U.inTurns = function (list, fn, done, alive) {
    var i = 0, n = list.length;
    if (!n) { if (done) done(); return; }
    var over = U.hold(alive);
    (function step() {
      if (alive && !alive()) return over();
      var t0 = Date.now();
      try { while (i < n) { fn(list[i], i); i++; if (Date.now() - t0 > 40) break; } } catch (e) { over(); throw e; }
      if (i < n) { setTimeout(step, 0); return; }
      if (done && Date.now() - t0 > 10) setTimeout(function () { over(); if (!alive || alive()) done(); }, 0); else { over(); if (done) done(); }
    })();
  };
  // (U.page: the #main on screen, set by app.js) is this page still working something out that way? app.js: such a page isn't one
  // to keep for Back. (Work for something that has gone from the page stops at its next turn: it doesn't count)
  // U.hold: the page is waiting for something, until what it gives back is called
  var jobs = []; U.hold = function (alive) { var job = { m: U.page, alive: alive }; jobs.push(job); return function () { jobs = jobs.filter(function (x) { return x !== job; }); }; };
  U.working = function (m) { return jobs.some(function (x) { return x.m === m && (!x.alive || x.alive()); }); };
  U.uniq = function (a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); };

  // storage (can throw in private mode / thumbnails): never rely on it
  // The preview copy at /staging/ shares this site's storage (same address), so it keeps its own settings under
  // 'dps_' and only reads the live site's 'dp_' ones (your team, theme) as a starting point, never writing them.
  DP.STAGING = typeof location !== 'undefined' && /\/staging\//.test(location.pathname || '');
  // The auction room before the league is told about it ("auctionRoom" in config/league.json; the owner, Dec 24, 2026: nothing about it in the
  // message to the league). On the live site it isn't in the menu, the search, the news or the texts until one of its pages is opened by a link;
  // from then on that device has it like any other section. "menu" in the settings gives it to everybody. The preview always shows it
  // ("My plan", who to go after with how much, is planning for any auction: it stands under My Team until then)
  DP.AUC_LINK = /^(auction-(?!plan$)|try-rooms$)/;
  DP.auctionQuiet = function () { return !DP.STAGING && (DP.meta || {}).auctionRoom !== 'menu' && !DP.U.store.get('aur_link', null); };
  // the arrangement everybody's auction room opens in ("auctionLayout" in config/league.json, a layout from "Build your room"): { l: its code, n: names }, or null
  DP.leagueRoom = function () { var x = (DP.meta || {}).auctionLayout; return x && x.l ? x : null; };
  // The draft room (#/draft-room) by the same rule, with a setting of its own ("draftRoom" in config/league.json): "link" or, once the league
  // may see it, "menu". Until then: not in the menu, the search or What's new, and no word of it on Draft day. docs/wip/DRAFT_ROOM.md
  DP.draftQuiet = function () { return !DP.STAGING && (DP.meta || {}).draftRoom !== 'menu' && !DP.U.store.get('dr_link', null); };
  var PFX = DP.STAGING ? 'dps_' : 'dp_';
  U.store = {
    // (def a list or a set of names, and something else is kept there, by an older version say: def. It stopped the whole site, or a page, for good)
    get: function (k, def) {
      try {
        var v = localStorage.getItem(PFX + k); if (v === null && DP.STAGING) v = localStorage.getItem('dp_' + k); v = v === null ? def : JSON.parse(v);
        return def && typeof def === 'object' && (!v || typeof v !== 'object' || Array.isArray(v) !== Array.isArray(def)) ? def : v;
      } catch (e) { return def; }
    },
    // true when saved; false when the browser refused it (storage full, private mode, blocked site data)
    set: function (k, v) { try { var s = JSON.stringify(v); if (U.onStore && localStorage.getItem(PFX + k) !== s) U.onStore(k); localStorage.setItem(PFX + k, s); return true; } catch (e) { return false; } },
    del: function (k) { try { if (U.onStore && localStorage.getItem(PFX + k) !== null) U.onStore(k); localStorage.removeItem(PFX + k); } catch (e) { /* ignore */ } },
    // for moving or undoing a whole setup (pages-settings.js): what is kept under a name, as text (null: nothing here),
    // put back the same way, and the names in use
    raw: function (k) { try { return localStorage.getItem(PFX + k); } catch (e) { return null; } },
    put: function (k, s) { if (s === null || s === undefined) return U.store.del(k); try { if (U.onStore && localStorage.getItem(PFX + k) !== s) U.onStore(k); localStorage.setItem(PFX + k, s); return true; } catch (e) { return false; } },
    keys: function () {
      var o = {}; try { for (var i = 0; i < localStorage.length; i++) { var m = /^dps?_(.+)$/.exec(localStorage.key(i)); if (m && (DP.STAGING || localStorage.key(i).slice(0, 4) !== 'dps_')) o[m[1]] = 1; } } catch (e) { /* none */ }
      return Object.keys(o);
    }
  };

  // Who tried the preview (/staging/) before it became the live site: what they chose or wrote there and never on the live site
  // (tags and notes, saved views, the look) comes along, once. Nothing the live site already keeps is touched
  // (aur_link and dr_link stay behind: the preview's menu has the auction room and the draft room for everybody, so having been in one there isn't having been sent a link: DP.auctionQuiet)
  if (!DP.STAGING) try {
    if (localStorage.getItem('dp_previewIn') === null) {
      var pv = []; for (var pi = 0; pi < localStorage.length; pi++) if (localStorage.key(pi).slice(0, 4) === 'dps_') pv.push(localStorage.key(pi).slice(4));
      pv.forEach(function (k) { if (k !== 'aur_link' && k !== 'dr_link' && localStorage.getItem('dp_' + k) === null) localStorage.setItem('dp_' + k, localStorage.getItem('dps_' + k)); });
      if (pv.length) { localStorage.setItem('dp_previewIn', '1'); if (window.dpLook) window.dpLook(); }
    }
  } catch (e) { /* storage off or full */ }

  // An older index.html with this newer code (its offline copy, on a slow connection, right after a release that changed the
  // page): fetch the page until it is the one this code was made for (window.dpShell, set in it), then open it again. app.js
  // doesn't start meanwhile
  DP.oldShell = typeof document !== 'undefined' && !!document.body && !!document.getElementById('main') && !!document.getElementById('modal-bg') && !(window.dpShell >= 1);
  if (DP.oldShell) (function () {
    var m = document.getElementById('main'), left = 8; window.dpGet = 1;   // (the scripts after this one leave it to this: tools/old_page.js)
    var say = function (t) { m.innerHTML = '<p>' + t + '</p>'; };
    var stuck = function () { say('There is a new version of the site, and this page couldn\'t get it yet. Check your connection, then <a href="" onclick="location.reload();return false">try again</a>.'); };
    say('Getting the new version of the site…');
    (function look() {
      fetch(location.pathname + location.search, { cache: 'reload' }).then(function (r) { return r.ok ? r.text() : ''; }, function () { return ''; }).then(function (t) {
        if (/dpShell/.test(t)) location.reload(); else if (--left > 0) setTimeout(look, 1500); else stuck();
      });
    })();
  })();

  // teams
  // a goalie's week line [GP, W, GA, SA, SHO, TOI, SVx?]: saves and save % as the NHL and Fantrax count them (saves /
  // shots; SVx = saves - (shots - goals), a goal that wasn't a shot on goal; lines saved before it was kept have none)
  U.gSaves = function (l) { return (l[3] || 0) - (l[2] || 0) + (l[6] || 0); };
  U.gSv = function (l) { return l[3] ? 1 - ((l[2] || 0) - (l[6] || 0)) / l[3] : null; };
  // a player's age today, from his birth date: a year older on his birthday, and the same all day (Eastern time; it counted
  // hours in years of 365.2425 days until 2026-12-23, so two pages opened minutes apart could say 25.2 and 25.3, and some
  // birthdays came a day late). p.age is his age on Sep 16 (the models' season-start age), which read "18y" for a player who
  // had turned 19 (fourth HQ usability test). Falls back to p.age without a birth date.
  U.ageNow = function (p) {
    var b = p && p.dob && /^(\d{4})-(\d\d)-(\d\d)$/.exec(p.dob); if (!b) return p ? p.age : null;
    var d = new Date((DP.E ? DP.E.now() : new Date()).getTime() - 5 * 36e5), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    var y = d.getUTCFullYear(), on = function (k) { return Date.UTC(k, b[2] - 1, +b[3]); }; if (on(y) > t) y--;
    return y - b[1] + Math.min(0.949, (t - on(y)) / (on(y + 1) - on(y)));   // (to one decimal he isn't 30.0 before his birthday: "29y" stood beside "30.0")
  };
  // names, colors and letters as they were in an earlier season ({code: {n, c, a}}), while fn runs (League History's past seasons)
  var back = null;
  U.asTeams = function (T, fn) { var was = back; back = T || null; try { return fn(); } finally { back = was; } };
  U.teamName = function (code) { return (back && back[code] && back[code].n) || (DP.E && DP.E.teamName[code]) || code || 'Free agent'; };
  // a Fantrax move label with a team in brackets, as its code ("2027 R1 (mertin)") or as the name it had when Fantrax wrote the
  // trade down (config "oldTeamNames"), gets the team's name of today
  U.fxLabel = function (s) {
    var T = (DP.E && DP.E.teamName) || {}, old = (DP.league && DP.league.aliases) || {}, own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    return String(s == null ? '' : s).replace(/\(([^()]+)\)\s*$/, function (all, c) { var k = own(T, c) ? c : own(old, c) ? old[c] : null; return k && own(T, k) ? '(' + U.teamName(k) + ')' : all; });
  };
  // a projected W-L-T, rounded so the three still add up to the whole (W and L rounded, T the rest): rounding each one on
  // its own gave 203-129-27 = 359 of 360 decisions (fifth HQ usability test)
  U.wlt = function (x) {
    if (!x) return '–';
    var n = Math.round(x.W + x.L + x.T), w = Math.round(x.W), l = Math.round(x.L), t = n - w - l;
    if (t < 0) { l += t; t = 0; }
    return w + '-' + l + '-' + t;
  };
  // possessive: "Bethesda Bullies'" (a plural team name), "Cake Eaters'", "South Philly Gravy's"
  U.poss = function (s) { s = String(s == null ? '' : s); return s + (/s$/i.test(s) ? '\'' : '\'s'); };
  // team colors and badge letters come from config/league.json (teams[].color / .abbr); a team without one gets a neutral grey
  var tstyle = null, tfor = null;
  function ts(code) {
    if (back && back[code]) return { color: back[code].c, abbr: back[code].a, name: back[code].n, badge: back[code].b };
    if (!tstyle || tfor !== DP.meta) { tstyle = {}; tfor = DP.meta; ((DP.meta && DP.meta.gms) || []).forEach(function (g) { tstyle[g.code] = g; }); }
    return tstyle[code] || {};
  }
  U.teamColor = function (code) { var c = ts(code).color; return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#6e7681'; };
  // the theme color --name at pct %, see-through or over another one (--over). A browser from before color-mix (an iPhone until iOS
  // 16.2, Chrome until 111) takes it from the colors in numbers that tools/old_css.py puts in the published style sheet
  var MIX = !!(window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red, red)'));
  // (two of the color-blind schemes have a very light or very dark one of each pair: a softer fill, or the numbers in the cells couldn't be read)
  U.tint = function (name, pct, over) { if (/^(rg|any)$/.test(document.documentElement.dataset.scheme || '')) pct = Math.round(pct * 0.72); return MIX ? 'color-mix(in srgb, var(--' + name + ') ' + pct + '%, ' + (over ? 'var(--' + over + ')' : 'transparent') + ')' : 'rgba(var(--' + name + '-n), ' + pct / 100 + ')'; };
  // a hero's team color, also in numbers for those browsers
  U.heroTc = function (code) { var c = U.teamColor(code), h = c.length < 6 ? c.replace(/[^#]/g, '$&$&') : c; return '--tc:' + c + ';--tc-n:' + [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }).join(); };
  U.teamAbbr = function (code) {
    var g = ts(code); if (g.abbr) return String(g.abbr).slice(0, 3);
    var w = String(g.name || code || '?').replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/);
    return (w.length > 1 ? w.map(function (x) { return x[0]; }).join('') : w[0].slice(0, 2)).slice(0, 3).toUpperCase();
  };
  // a team's own badge: its code in config/league.json (teams[].badge, read by badge.js), or null: then the small square below. The device of
  // somebody who tries theirs out (pages-colors.js; 'mybadge': {t: team, b: code, was: the settings' one at that time}) shows that one until
  // the settings have another one
  var trying, BG = {};
  U.tryBadge = function (v) {
    if (v === undefined) { if (trying === undefined) { var k = U.store.get('mybadge', null); trying = k && typeof k === 'object' && typeof k.b === 'string' ? k : null; } return trying; }
    trying = v; if (v) return U.store.set('mybadge', v); U.store.del('mybadge'); return true;
  };
  U.badgeAgain = function () { trying = undefined; };   // (what is kept has changed under it: a setup from another device)
  U.badgeCode = function (code) { var b = ts(code).badge; return typeof b === 'string' ? b : ''; };
  U.badgeOf = function (code) {
    var B = window.BADGE, b = U.badgeCode(code), m = !back && U.tryBadge(); if (m && m.t === code && (m.was || '') === b) b = m.b;
    if (!b || !B) return null; if (Object.prototype.hasOwnProperty.call(BG, b)) return BG[b];
    // (most drawings are in a file of their own: one that a team has comes along with its badge as `art`. Without it that file is fetched, once)
    var x = B.read(b, true), art = x && x.y && (m && m.b === b ? m.art : ts(code).art), o = {}; if (art) { o[x.y] = art; B.more(o); }
    var r = B.read(b); if (!r && x && DP.partDue && DP.partDue('badges')) { fetchArt(); return null; } return (BG[b] = r);
  };
  var asked = false;
  function fetchArt() { if (asked) return; asked = true; setTimeout(function () { DP.loadPart('badges', function (ok) { if (ok) { if (DP.teamBtn) DP.teamBtn(); DP.render(); } }); }, 0); }
  // the small square "logo": the team color with its letters. size: '' (22px), 'sm' (18px), 'lg' (40px)
  U.teamBadge = function (code, size) {
    if (!code) return '';
    var own = U.badgeOf(code); if (own) return U.drawnBadge(own, size, U.teamAbbr(code));
    return '<span class="tbadge' + (size ? ' ' + size : '') + '" style="--tc:' + U.teamColor(code) + '" aria-hidden="true">' + esc(U.teamAbbr(code)) + '</span>';
  };
  // a drawn one in the same place: its letters stay underneath, unseen, so that it takes the room and stands on the line as the square does
  U.drawnBadge = function (b, size, under) { return '<span class="tbadge drawn' + (size ? ' ' + size : '') + '" aria-hidden="true"><i>' + esc(under || b.l || 'AA') + '</i>' + window.BADGE.svg(b, !/l/.test(size || '')) + '</span>'; };
  // a team of an auction ({t, abbr, color}, as it stood when that was set up): its own badge only while it is the same team in the same color
  U.roomBadge = function (x, size) { var b = x && x.t && x.color === U.teamColor(x.t) && U.badgeOf(x.t); return b ? U.drawnBadge(b, size, x.abbr) : ''; };
  U.teamLabel = function (code) {
    if (!code) return '<span class="muted">FA</span>';
    var n = U.teamName(code);
    // the team's badge (its color and letters, as on standings and chips) with the full name for screen readers; it used
    // to print the Fantrax code ("btsay45", "M.M"), which the fourth HQ usability test couldn't place
    return '<span class="teamtag" title="' + esc(n) + '">' + U.teamBadge(code, 'sm') + '<span class="sr-only">' + esc(n) + '</span></span>';
  };
  // the letters alone, where there is no room for the name (a narrow table's heading): a screen reader says the name
  U.teamShort = function (code) { return '<span aria-hidden="true">' + esc(U.teamAbbr(code)) + '</span><span class="sr-only">' + esc(U.teamName(code)) + '</span>'; };
  // badge + full team name (lists, standings, headers); opts.code adds the short code after the name, opts.link links to the Team Hub, opts.b = bold
  U.teamChip = function (code, opts) {
    opts = opts || {};
    if (!code) return '<span class="muted">Free agent</span>';
    var n = esc(U.teamName(code)), inner = U.teamBadge(code, opts.size || 'sm') + '<span class="tn">' + (opts.b ? '<b>' + n + '</b>' : n) + (opts.code && U.teamName(code) !== code ? ' <span class="faint small">' + esc(code) + '</span>' : '') + '</span>';
    return opts.link ? '<a class="teamchip" href="#/team/' + encodeURIComponent(code) + '">' + inner + '</a>' : '<span class="teamchip">' + inner + '</span>';
  };
  U.teamOptions = function (sel, opts) {
    opts = opts || {};
    var h = opts.blank ? '<option value="">' + esc(opts.blank) + '</option>' : '';
    DP.meta.gms.forEach(function (g) {
      h += '<option value="' + esc(g.code) + '"' + (g.code === sel ? ' selected' : '') + '>' + esc(g.name) + '</option>'; // no Fantrax code after it: team names, not codes
    });
    return h;
  };

  // CSV
  U.csv = function (rows, cols) {
    var q = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [cols.map(function (c) { return q(c.l); }).join(',')].concat(rows.map(function (r) {
      return cols.map(function (c) { var v = c.csv ? c.csv(r) : (c.v ? c.v(r) : r[c.k]); return q(typeof v === 'number' ? +v.toFixed(4) : v); }).join(',');
    })).join('\n');
  };
  U.download = function (name, text, type) {
    // (Excel reads a CSV as UTF-8 only with this mark in front: without it Östlund came out as Ã–stlund. U.parseCSV takes it off)
    if (/csv/.test(type || 'csv') && /[^\x00-\x7f]/.test(text)) text = '\ufeff' + text;
    var blob = new Blob([text], { type: type || 'text/csv' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  U.parseCSV = function (text) { // RFC-4180-ish parser -> array of objects keyed by header
    var rows = [], row = [], f = '', q = false, i = 0, c;
    text = text.replace(/^﻿/, '');
    for (; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    var hdr = rows.shift() || [];
    return rows.filter(function (r) { return r.length > 1; }).map(function (r) {
      var o = {}; hdr.forEach(function (h, j) { o[h.trim()] = (r[j] || '').trim(); }); return o;
    });
  };

  // how to scroll to a card: gliding, or at once for someone who asked their device for less motion
  // a part that opens below the screen looks like a button that does nothing: bring it up, with the button (b) still on the screen
  U.bringUp = function (x, b) {
    var H = window.innerHeight, t = x.getBoundingClientRect().top; if (!x.getClientRects().length || t < H * 0.6) return;
    window.scrollBy({ top: Math.max(0, Math.min(t - H * 0.35, b ? b.getBoundingClientRect().top - 90 : 1e9)), behavior: U.glide() });
  };
  U.glide = function () { return document.documentElement.dataset.calm || window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; };
  // a phone's keyboard lies over the foot of the page, where the message is, and a question's buttons: they go above the
  // keyboard while one is up. The keyboard makes only the visual viewport smaller (iOS Safari, Android's Chrome since 108), so
  // how much it covers is measured on the thing itself: an iPhone's innerHeight is no use meanwhile (WebKit bug 191204)
  function aboveKeys() {
    var t = U.qs('#toast'), q = U.qs('dialog.ask'), vv = window.visualViewport, free = vv && vv.scale < 1.05 ? vv.offsetTop + vv.height : Infinity;
    if (q) {
      q.style.marginBottom = q.style.maxHeight = '';
      var c = window.innerWidth <= 560 ? Math.round(q.getBoundingClientRect().bottom - free) : 0;
      if (c > 100) { q.style.marginBottom = c + 'px'; q.style.maxHeight = Math.round(vv.height - 12) + 'px'; }
    }
    if (!t) return;
    t.style.bottom = t.style.top = '';
    var up = t.offsetHeight ? Math.round(t.getBoundingClientRect().bottom - free) : 0, off = vv && vv.scale < 1.05 ? vv.offsetTop : 0;
    if (t.offsetHeight && t.getBoundingClientRect().top < off) { t.style.top = off + 6 + 'px'; t.style.bottom = 'auto'; return; }   // (one at the top of the page, which an iPhone's keyboard has moved out of sight)
    if (up > 0) { t.style.bottom = (parseFloat(getComputedStyle(t).bottom) || 0) + up + 10 + 'px'; t.style.top = 'auto'; }
  }
  // (scroll: an iPhone moves the visual viewport to the field after the keyboard is up)
  if (window.visualViewport) ['resize', 'scroll'].forEach(function (k) { visualViewport.addEventListener(k, aboveKeys); });
  // for a screen reader only: a region that is in the page from the start (the message box itself is hidden between two
  // messages, and what comes up together with its text is often not read)
  var saying = [];
  U.say = function (msg) {
    if (!msg) return;
    if (saying.push(String(msg)) > 1) return;
    var s = U.qs('#say'); if (s) s.textContent = '';
    setTimeout(function () { var m = saying.join('. ').replace(/\.\. /g, '. '); saying = []; if (s) s.textContent = m; }, 80);
  };
  U.toast = function (msg, ms) {
    var t = U.qs('#toast');
    if (!t) return;
    U.say(msg);
    t.textContent = msg; t.style.display = 'block'; aboveKeys();
    undoing = null;
    clearTimeout(U._tt); U._tt = setTimeout(function () { t.style.display = 'none'; undoing = null; }, ms || 2600);
  };
  // what to say when U.store.set answered false, instead of "added" or "saved"
  // can anything be kept here right now? (what a page says after a choice that saves itself: Settings)
  U.keeps = function () { try { localStorage.setItem('dp_try', new Array(120).join('x')); localStorage.removeItem('dp_try'); return true; } catch (e) { return false; } };
  U.notKept = function () { U.toast('This browser won\'t keep it: its storage is full or switched off', 6000); };
  // Something was removed or reset: U.undo('Removed from your watch list', back) says so for 8 seconds with an Undo button.
  // back() puts it back and redraws what shows it. Ctrl+Z (Cmd+Z) does the same outside a text field. The clock stops while
  // the pointer or the keyboard is on the message; when the control that was pressed from the keyboard is gone, the button
  // gets the focus. Use this instead of asking "are you sure?"
  var undoing = null, lastAct = { mark: null, key: false };
  // a message with a way to what it is about ("Added to your watchlist · See the list")
  U.toastLink = function (msg, label, href) {
    var t = U.qs('#toast'); if (!t) return; U.toast(msg, 6000);
    var a = document.createElement('a'); a.className = 'btn sm'; a.href = href; a.textContent = label;
    a.addEventListener('click', function () { clearTimeout(U._tt); t.style.display = 'none'; });
    t.appendChild(document.createTextNode(' ')); t.appendChild(a);
  };
  U.undo = function (msg, back) {
    var t = U.qs('#toast'); if (!t) return;
    U.toast(msg, 8000); U.say('Undo with Control Z');
    var act = lastAct, b = document.createElement('button'), run = undoing = function () {
      if (undoing !== run) return;
      clearTimeout(U._tt); t.style.display = 'none'; undoing = null; back();
      U.toast('Put back');
      if (act.mark && DP.focusBack) DP.focusBack(act.mark, document.body);
    };
    b.type = 'button'; b.className = 'btn sm'; b.id = 'undo'; b.textContent = 'Undo'; b.title = 'Put it back (Ctrl+Z)';
    b.addEventListener('click', function () { run(); });
    t.appendChild(document.createTextNode(' ')); t.appendChild(b);
    if (act.key) setTimeout(function () { var a = document.activeElement; if (undoing === run && (!a || a === document.body)) b.focus({ preventScroll: true }); }, 90);
  };
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (e) { U.acted = Date.now(); if (!(e.target.closest && e.target.closest('#toast'))) lastAct = { mark: DP.focusMark ? DP.focusMark(document.body) : null, key: !e.detail }; }, true);
    document.addEventListener('keydown', function (e) {
      if (undoing && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && /^z$/i.test(e.key) && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) { e.preventDefault(); undoing(); }
    });
    var hold = function (on) { return function (e) { var t = e.target.closest && e.target.closest('#toast'); if (!t || !U.qs('a, button', t)) return; clearTimeout(U._tt); if (!on) U._tt = setTimeout(function () { t.style.display = 'none'; undoing = null; }, 4000); }; };
    document.addEventListener('pointerover', hold(true)); document.addEventListener('focusin', hold(true));
    document.addEventListener('pointerout', hold(false)); document.addEventListener('focusout', hold(false));
  }

  // an address to send: every player's id has a star on each side (*04vtj*), and a chat turns what stands between two stars
  // bold and breaks the link, so they are written %2A. (Read back by U.parseHash like any other)
  U.noStars = function (url) { return String(url).replace(/\*/g, '%2A'); };
  // copy text (the addresses in it as U.noStars has them, so no button has to think of it): async clipboard API, then the legacy execCommand path, and if both are blocked show the text to copy by hand
  U.copy = function (text, okMsg) {
    text = String(text).replace(/\b(https?|file):\/\/\S+/g, U.noStars);
    var legacy = function () {
      var ta = document.createElement('textarea'), ok = false, f = document.activeElement;
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta); if (f && f !== document.body && f.focus) f.focus({ preventScroll: true });   // (the keyboard stays on the button)
      if (ok) U.toast(okMsg || 'Copied');
      else if (DP.ui && DP.ui.modal) DP.ui.modal('<h2>Copy this</h2><p class="small muted">Your browser blocked the clipboard. Select the text and copy it.</p><textarea readonly style="width:100%;min-height:140px">' + U.esc(text) + '</textarea>');
      else U.toast(text, 8000);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { U.toast(okMsg || 'Copied'); }, legacy);
      else legacy();
    } catch (e) { legacy(); }
  };

  // hash routing: #/route?key=val&... A link cut or mangled on the way (a "%" that isn't a code) is read as it stands:
  // decodeURIComponent throws on it, and the whole page stayed blank
  function dec(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  // (a value every object has by name, like "constructor", is left out: as a tab or a view it stopped the page)
  U.parseHash = function (s) {   // the address bar's, or a link's ("#/feed?view=moves")
    var h = (s || location.hash || '#/').slice(1), qi = h.indexOf('?'), path = qi >= 0 ? h.slice(0, qi) : h, q = {};
    if (qi >= 0) h.slice(qi + 1).split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='), v = dec((p[1] || '').replace(/\+/g, ' ')); if (!(v in {})) q[dec(p[0])] = v; });
    var parts = path.split('/').filter(Boolean), arg = parts[1] ? dec(parts[1]) : null;
    return { route: parts[0] || 'home', arg: arg in {} ? null : arg, q: q };
  };
  U.hash = function (route, arg, q) {
    var s = '#/' + route + (arg ? '/' + encodeURIComponent(arg) : '');
    var keys = q ? Object.keys(q).filter(function (k) { return q[k] !== undefined && q[k] !== null && q[k] !== ''; }) : [];
    if (keys.length) s += '?' + keys.map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
    return s;
  };
  // when the published data was built (the build stamps UTC), in the reader's own time zone: "Nov 12, 8:33 PM"
  U.builtText = function () {
    var d = new Date(String(DP.meta.built).slice(0, 16) + ':00Z');
    return isNaN(d) ? String(DP.meta.built).replace('T', ' ') : U.tie(d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
  };
  // hours since the last refresh (over 30: a night was missed, or this is an old saved copy)
  U.buildLag = function () { var b = new Date(String(DP.meta.built).slice(0, 16) + ':00Z'); return isNaN(b) ? 0 : Math.max(0, (DP.E.now() - b) / 36e5); };
  U.buildOld = function () { return U.buildLag() > 30; };
  // the Fantrax part of the data: the last time Fantrax answered the nightly build (raw/<season>/fantrax/snapshot.json).
  // Since Dec 16, 2026 Fantrax's API needs a key; without one the build keeps that snapshot while everything else
  // (NHL stats, games, projections) stays current, so the two dates can drift apart
  U.fxDate = function () { var f = ((DP.league || {}).fantrax || {}).fetched, d = f ? new Date(f) : null; return d && !isNaN(d) ? d : null; };
  U.fxText = function () { var d = U.fxDate(); return d ? U.tie(d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : ''; };
  // a fantasy week by name (w = one of E.weeks): "Week 14", "Playoffs round 2", "Playoff final"; form 'in' = inside a sentence
  // ("the playoff final"), 'sh' = short ("Playoffs R2")
  U.wk = function (w, form) {
    if (!w) return ''; if (!w.po) return 'Week ' + w.n;
    if (!DP.E.weeks.some(function (x) { return x.po > w.po; })) return form === 'in' ? 'the playoff final' : 'Playoff final';
    return form === 'in' ? 'playoffs round ' + w.po : form === 'sh' ? 'Playoffs R' + w.po : 'Playoffs round ' + w.po;
  };
  // a week's name with where its score stands: "Week 13 so far", "Week 13 final", "The playoff final is over" (it read "The playoff final final")
  // old: its days are over and no newer score came in (no refresh, or the copy kept offline): "so far" was wrong there
  U.wkIs = function (name, fin, old) { return name + (!fin ? old ? ', last score seen' : ' so far' : /final$/.test(name) ? ' is over' : ' final'); };
  // hours the Fantrax snapshot is behind the build (0 when there is none to compare)
  U.fxLag = function () { var d = U.fxDate(), b = new Date(String(DP.meta.built).slice(0, 16) + ':00Z'); return d && !isNaN(b) ? Math.max(0, (b - d) / 36e5) : 0; };
  // a week the live scoreboard scores with each team's last known lineup, because Fantrax's own locked lineups for it
  // can't be read (score.json "est", tools/scoreboard.py last_lineups): the short tag and the full note
  // the NHL's report of some categories came back empty (tools/scoreboard.py): the finished days stand without them for now
  U.scGapText = function (sc) { return 'The NHL\'s ' + sc.gap.join(' and ') + ' of the finished days are missing right now, so they count as 0 here. They come back by themselves.'; };
  U.scEst = function (sc) { return sc && sc.est ? ' <span class="badge warn" title="' + esc(U.scEstText(sc)) + '">estimated lineups</span>' : ''; };
  // the same in short when a report of the NHL's is missing from the week's numbers (the Live page says it in full)
  U.scGap = function (sc) { return sc && sc.gap ? ' <span class="badge warn" title="' + esc(U.scGapText(sc)) + '">numbers missing</span>' : ''; };
  U.scEstText = function (sc) {
    var e = (sc && sc.est) || {}, f = e.fetched ? new Date(e.fetched) : null, wk = (DP.E && DP.E.weeks || []).filter(function (w) { return w.n === e.period; })[0];
    return 'Fantrax\'s locked lineups for Week ' + sc.week + ' can\'t be read (its API needs a key), so this week is scored with each team\'s last lineup the site has: ' +
      (wk ? U.wk(wk, 'in') : 'Week ' + e.period) + '\'s' + (f && !isNaN(f) ? ', as of ' + f.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '') +
      '. Anyone moved into or out of a lineup since then is wrong here, so it is an estimate: Fantrax has the real score, and this week won\'t count in the standings or records here.';
  };
  // before the trade deadline the hometown team is only today's owner if it keeps him through the deadline: said next to
  // every hometown price (ninth HQ usability test: "you pay 90%" read as settled 41 days before the deadline)
  // the player taken with a draft pick that has been used (DP.league.drafts, from the league's draft files): a traded
  // 2026 pick is that player now. Null when the draft isn't on file or he isn't in the data any more. Trade grades
  // valued every used pick at 0 until 2026-12-18 (eighth data audit: BULLIES' Jul 24 haul included Keaton Verhoeff).
  U.draftee = function (year, round, orig) {
    var D = DP.league && DP.league.drafts && DP.league.drafts[String(year)], E = DP.E;
    var pk = D && D.picks ? D.picks.filter(function (x) { return x.rd === round && x.orig === orig; })[0] : null;
    return pk && pk.id && E && E.byId[pk.id] ? E.byId[pk.id] : null;
  };
  // days to the trade deadline (calendar days, Eastern), or null: none set, or it has passed. U.DEAL_SEASON: the last weeks before it, when
  // a team out of the race is asked whom it will sell and one on the edge can lean that way (42% for the playoffs in October says little)
  U.DEAL_SEASON = 42;
  U.deadlineIn = function () {
    var E = DP.E, d = E && E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, et = function (x) { return Date.parse(x.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })); };
    return !d || isNaN(d) || E.now() >= d ? null : Math.round((et(d) - et(new Date(+E.now()))) / 864e5);
  };
  U.htdIf = function (short) {
    var E = DP.E, d = E && E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null;
    if (!d || isNaN(d) || E.now() >= d) return '';
    return short ? ' if kept through the deadline' : ' if he is still on the roster at the trade deadline (' + E.deadlineText() + ')';
  };
  // next to a hometown discount that a gap in the Fantrax record leaves unconfirmed (E.htdUnsure)
  U.htdQ = function (p) { return DP.E && DP.E.htdUnsure && DP.E.htdUnsure(p) ? ' <span class="warn small" title="A roster move for him came between two Fantrax snapshots taken on either side of the trade deadline, so it may have come before the deadline or after: check its date in Fantrax\'s transaction log">(unconfirmed)</span>' : ''; };
  // after "as set in Fantrax" when the site's Fantrax copy is old: lineups people have set since aren't in it
  U.fxAsOf = function () { return U.fxStale() ? ' (as of ' + U.fxDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', the last time Fantrax answered)' : ''; };
  // the opponent's lineup the odds are figured against: "as set", or the day of the site's old Fantrax copy (fourth HQ
  // usability test: the dashboard's 9.2 expected cats used a Tuesday lineup and didn't say so)
  U.oppSetText = function () { return 'their Fantrax lineup ' + (U.fxStale() ? 'as of ' + U.fxDate().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'as set'); };
  // a roster move or logged trade first seen after nights with no Fantrax snapshot: [the last snapshot before it, the one
  // that showed it]. Null when the two are at most a day and a half apart: then the day it was seen is close enough
  U.moveSpan = function (m) {
    var a = m.prev && m.seen ? new Date(m.prev) : null, b = a ? new Date(m.seen) : null;
    return a && !isNaN(a) && !isNaN(b) && b - a > 1.5 * 864e5 ? [a, b] : null;
  };
  // the day a move was seen, on the league's (Eastern) calendar: the log's own day is UTC's, so a pickup seen at 9 PM on
  // Dec 22 read "Dec 23", a day that hadn't started yet
  U.moveDay = function (m) {
    var b = m.seen ? new Date(m.seen) : null;
    return b && !isNaN(b) ? b.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : m.d || m.date;
  };
  // its date as text: 'Dec 14', or 'Dec 15–22' when it was made some time in a gap (17 moves from the week without a
  // Fantrax key all read "Dec 22" on every page but the trade log's note)
  U.moveDate = function (m) {
    var s = U.moveSpan(m); if (!s) return U.date(new Date(U.moveDay(m) + 'T12:00:00Z'));
    var a = U.date(s[0]), b = U.date(s[1]);
    return a + '–' + (a.split(' ')[0] === b.split(' ')[0] ? b.split(' ')[1] : b);
  };
  // a league time (a lineup lock, the trade deadline, a World Juniors game): Eastern, the league's own, marked "ET"; or, when
  // Settings says so, the reader's zone with its name ("11:00 AM PST"). Every other clock time on the site is the reader's already
  U.leagueTime = function (d, o) {
    var own = U.store.get('zone', '') === 'own';
    o = Object.assign({ hour: 'numeric', minute: '2-digit' }, o || {}, own ? { timeZoneName: 'short' } : { timeZone: 'America/New_York' });
    return U.tie(d.toLocaleString('en-US', o) + (own ? '' : ' ET'));
  };
  // a clock time stays in one piece, with its AM or PM and its zone ("11:59" at the end of a line, "PM ET" on the next). Every clock time on a page goes through here
  // ("7:00 PM" and "your time" can part: in one piece they ran off the side of a phone with very large letters)
  U.tie = function (s) { return String(s).replace(/(\d|M|m\.)[ \u202f](?=[A-Z]{2,5}\b|[ap]\.m\.)/g, '$1\u00a0').replace(/your time/g, 'your\u00a0time'); };
  // the same moment on the reader's own clock, ", 11:00 AM your time", for a device on another zone while league times are in ET
  // (a manager in Denver read "2:00 PM ET" and had to work it out); '' where both are the same
  U.ownTime = function (d) {
    if (U.store.get('zone', '') === 'own') return '';
    var o = { weekday: 'short', hour: 'numeric', minute: '2-digit' }, own = d.toLocaleString('en-US', o), et = d.toLocaleString('en-US', Object.assign({ timeZone: 'America/New_York' }, o));
    return own === et ? '' : ', ' + U.tie((own.split(' ')[0] === et.split(' ')[0] ? own.slice(own.indexOf(' ') + 1) : own) + ' your time');
  };
  U.fxStale = function () { return U.fxLag() > 30 && !(DP.live && DP.live.state === 'ok'); };
  // a data file, as a script tag: fetched once however many cards ask for it while it is on its way; then done(), there or not
  var asked = {};
  U.dataFile = function (src, done) {
    var a = asked[src]; if (a) { a.w.push(done); if (!document.querySelector('#modal-bg.open')) a.s._pg = U.page; return; }   // (_pg: the page that waits for it, app.js keepPage; a panel that asks twice isn't the page)
    a = asked[src] = { s: document.createElement('script'), w: [done] };
    a.s.src = src; a.s.onload = a.s.onerror = function () { delete asked[src]; a.w.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); };
    document.head.appendChild(a.s);
  };
  // whose line change it is (data/depthlog.js, Daily Faceoff's depth charts): by name, or by the last name, the first letter and the
  // NHL team: Daily Faceoff's Ben Kindel and Matthew Kessel are Fantrax's Benjamin and Matt. The Lines page and the morning alerts
  var lnorm = function (s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
  var near = function (n, team) { var w = String(n).trim().split(/\s+/); return lnorm(w[w.length - 1]) + '|' + lnorm(w[0]).charAt(0) + '|' + team; };
  var idx = null, idn = null;
  DP.lineWho = function (name, team, e) {
    if (!idx) { idx = {}; idn = {}; DP.E.P.forEach(function (p) { var k = lnorm(p.n), q = near(p.n, p.nt || p.t); (idx[k] = idx[k] || []).push(p); (idn[q] = idn[q] || []).push(p); }); }
    var c = idx[lnorm(name)] || [], at = String((e && (e.to || e.from)) || '').charAt(0);
    var can = function (p) { return e && e.k === 'g' ? p.G : !p.G && (at === 'D' ? p.pos === 'D' : at === 'F' ? p.pos !== 'D' : true); }, one = function (L) { return L.length === 1 ? L[0] : null; };
    // no player of that name: the one on that NHL team it can be, by position where the move says it (nobody when two fit)
    if (!c.length) return one((idn[near(name, team)] || []).filter(can));
    // namesakes (two Elias Petterssons play for Vancouver): the one on that team, then the one of that position; nobody rather than the wrong one
    var on = c.filter(function (p) { return (p.nt || p.t) === team; }); if (on.length) c = on;
    // (a power play has no position: the forward. Daily Faceoff calls Vancouver's defenseman Elias Nils Pettersson)
    return c.length === 1 ? c[0] : one(c.filter(can)) || (at === 'P' ? one(c.filter(function (p) { return !p.G && p.pos !== 'D'; })) : null);
  };
  // the browser's history entry, to be written again with another address (app.js numbers the entries). A box's own entry with no box
  // on it (the page was loaded again while one was open, or the phone had dropped the tab) becomes the page's: the next box would
  // take it for its own, and closing that one stepped back over it to the old address
  U.entry = function () {
    var st = history.state, bg = document.getElementById('modal-bg'), own = DP.ui && DP.ui.selfBack && Date.now() - DP.ui.selfBack < 5000;
    if (st && st.dpModal && bg && !bg.classList.contains('open') && !own) { st = Object.assign({}, st); delete st.dpModal; }
    return st;
  };
  U.setQuery = function (q) { // update the query part of the current route without re-rendering
    var cur = U.parseHash(), nq = Object.assign({}, cur.q, q), was = location.hash;
    try { history.replaceState(U.entry(), '', U.hash(cur.route, cur.arg, nq)); } catch (e) { /* Safari takes a hundred in ten seconds: the page goes on, its address follows with the next one */ }
    if (DP.ui && DP.ui.tablesTo) DP.ui.tablesTo(was);
  };
})();
