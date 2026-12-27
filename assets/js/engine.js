/* Dynasty Puck HQ - model engine.
 * Everything here is plain JS on the global DP namespace so it also runs from file:// and in Node (tools/test).
 * Model summary (details on the Rules & Methods page):
 *  - per-game rates = 2026-27 projection / projected GP (Tk, Cor projected by tools/build_data.py)
 *  - weekly expectation = rate x NHL team games that fantasy week x availability (p.av from the build: recent games, injuries aside; else projGP / 84)
 *  - weekly-lock lineup = best 12F / 6D / 2G by weekly category value
 *  - category win prob = normal approximation of the weekly difference (continuity-corrected for counts)
 *  - player value = expected season category wins above replacement (WAR)
 */
(function () {
  'use strict';
  var DP = window.DP = window.DP || {};
  var E = DP.E = {};

  // ---------------------------------------------------------------- categories
  // key, label, group, lowerIsBetter, per-game variance/mean dispersion (counts) - see Rules & Methods
  E.CATS = [
    { k: 'PtD', l: 'Pt-D', grp: 'S', name: 'Points by defensemen' },
    { k: 'G', l: 'G', grp: 'S', name: 'Goals' },
    { k: 'A', l: 'A', grp: 'S', name: 'Assists' },
    { k: 'GA2', l: '2G+A', grp: 'S', name: '2 x Goals + Assists' },
    { k: 'PIM', l: 'PIM', grp: 'S', name: 'Penalty minutes' },
    { k: 'SOG', l: 'SOG', grp: 'S', name: 'Shots on goal' },
    { k: 'STP', l: 'STP', grp: 'S', name: 'Special-teams points (PPP + SHP)' },
    { k: 'Hit', l: 'Hit', grp: 'S', name: 'Hits' },
    { k: 'Blk', l: 'Blk', grp: 'S', name: 'Blocked shots' },
    { k: 'Tk', l: 'Tk', grp: 'S', name: 'Takeaways' },
    { k: 'Cor', l: 'Cor', grp: 'S', name: 'Corsi (shot-attempt) differential' },
    { k: 'W', l: 'W', grp: 'G', name: 'Goalie wins' },
    { k: 'GAA', l: 'GAA', grp: 'G', low: true, ratio: true, name: 'Goals-against average (lower wins)' },
    { k: 'SV', l: 'SV%', grp: 'G', ratio: true, name: 'Save percentage' },
    { k: 'SHO', l: 'SHO', grp: 'G', name: 'Shutouts' }
  ];
  E.NC = E.CATS.length;
  // raw skater stat order in DP.players s25/p26: [GP, PtD, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor]
  // dispersion (per-game variance / mean) by raw skater stat; Cor uses an absolute per-game variance
  // PIM, Hit, Blk, Tk, COR_VAR and GA_VAR re-fitted 2026-12-12 on weeks 1-10 (tools/research/calib_weeks.js / .py: the
  // spread of actual category margins around the model's, each matchup scored from the data of the night before its lock)
  E.DISP = { PtD: 1.0, G: 1.0, A: 1.0, PIM: 3.6, SOG: 1.2, STP: 1.0, Hit: 1.75, Blk: 1.5, Tk: 0.9 };
  E.COR_VAR = 78;          // per-game variance of a skater's Corsi differential (was 34: linemates share their on-ice shots)
  E.SA_DISP = 1.1;         // per-game shots-against dispersion for goalies
  E.LIVE_GS = true;        // live odds: goalie totals drawn per start, goals against with the shots (docs/BUILD_NOTES.md "Mid-week odds")
  E.GA_VAR = 1.35;         // goals against vary more than a binomial on a known save % (GAA and SV% margins ran 1.2x / 1.5x)
  // A team's skater categories move together within a week (a hot week lifts goals, assists, power-play points and shots
  // at once). Each simulated team-week draws one shared factor; a category's share of it is its loading (one-factor fit
  // of the weeks 1-10 residual correlations). Index = category (2G+A follows from G and A). Leave-one-week-out log loss
  // of the matchup calls: 0.568 -> 0.551.
  E.CAT_LOAD = [0.47, 0.61, 0.66, 0, 0, 0.38, 0.6, 0.12, 0.11, 0.13, 0.09, 0, 0, 0, 0];
  // The season simulation: how far a team can be from its projection for the rest of the season (trades and pickups still to
  // come, long injuries, players who are better or worse than thought). Every simulated season draws one push for each team,
  // this wide (0.06 = 6% on all its counts). One week's odds don't use it. 0.035 until 2026-12-24, which made the playoff odds
  // too sure (docs/BUILD_NOTES.md "How sure the season odds are").
  E.SEASON_NOISE = 0.06;
  E.catZ = function (nrm) { // one team-week's correlated standard normals for the skater categories
    var f = nrm(), z = [];
    for (var c = 0; c < 11; c++) { var l = E.CAT_LOAD[c]; z[c] = l * f + Math.sqrt(1 - l * l) * nrm(); }
    return z;
  };
  E.PHI0 = 0.3989422804;
  // Seasons come from the data build (DP.meta.season = `season` in config/league.json), so the site moves to the next
  // one with that setting. Season index 0 = this season everywhere (E.YEARS, caps, contract years). E.Y0 = the calendar
  // year it starts in: E.Y0 + y = the summer before season y. For text: DP.sy(k) = season k's label ('2026-27' at 0,
  // '2025-26' at -1), DP.yr(k) = the year E.Y0 + k as text.
  E.setSeason = function () {
    var M = DP.meta || {}, y0 = parseInt(M.season, 10) || (M.seasonId ? Math.floor(M.seasonId / 10000) : 2026);
    E.Y0 = y0;
    E.GP_SEASON = M.nhlGames || 84;
    E.YEARS = M.years && M.years.length ? M.years.slice() : [0, 1, 2, 3, 4, 5, 6].map(function (k) { return DP.sy(k); });
  };
  DP.sy = function (k) { var y = E.Y0 + (k || 0); return y + '-' + String(y + 1).slice(2); };
  DP.yr = function (k) { return String(E.Y0 + (k || 0)); };
  E.setSeason();
  E.DISCOUNT = 0.85;
  E.LAMBDA = 0.5;          // share of cap cost counted against dynasty value (0 = pure talent, 1 = pure surplus)

  // ---------------------------------------------------------------- math helpers
  function erf(x) { // Abramowitz-Stegun 7.1.26 (|err| < 1.5e-7)
    var s = x < 0 ? -1 : 1; x = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * x);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  E.Phi = function (z) { return 0.5 * (1 + erf(z / Math.SQRT2)); };
  E.phi = function (z) { return E.PHI0 * Math.exp(-0.5 * z * z); };
  E.rng = function (seed) { // mulberry32; rand.at() / rand.at(x) reads or sets where the stream is
    var a = (seed >>> 0) || 1, rand = function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    rand.at = function (x) { if (x !== undefined) a = x; return a; };
    return rand;
  };
  E.normalSampler = function (rand) {
    var spare = null, nrm = function () {
      if (spare !== null) { var s = spare; spare = null; return s; }
      var u, v, q;
      do { u = rand() * 2 - 1; v = rand() * 2 - 1; q = u * u + v * v; } while (q >= 1 || q === 0);
      var m = Math.sqrt(-2 * Math.log(q) / q);
      spare = v * m; return u * m;
    };
    nrm.at = function (x) { if (x !== undefined) spare = x; return spare; };
    return nrm;
  };
  // The draws of the simulated weeks (E.simSeason, E.simWeek): the same numbers in the same order as E.rng and
  // E.normalSampler, but the stream's place is kept in typed arrays and the normals come a row at a time. A number a closure
  // keeps is stored anew at every draw, and that (with a new array for every team-week and score) was most of a simulated season.
  // A change here must leave every draw where it is: tools/presim.js --check and check_season.js compare the results.
  function stream(seed) { return { s: new Int32Array([(seed >>> 0) || 1]), z: new Float64Array(1), has: false }; }
  function unif(R) {
    var a = R.s[0] = R.s[0] + 0x6D2B79F5 | 0, t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function normals(R, out, n) {
    var i = 0, a = R.s[0], t, u, v, q, m;
    if (R.has) { out[i++] = R.z[0]; R.has = false; }
    while (i < n) {
      do {
        a = a + 0x6D2B79F5 | 0; t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; u = ((t ^ t >>> 14) >>> 0) / 4294967296 * 2 - 1;
        a = a + 0x6D2B79F5 | 0; t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; v = ((t ^ t >>> 14) >>> 0) / 4294967296 * 2 - 1;
        q = u * u + v * v;
      } while (q >= 1 || q === 0);
      m = Math.sqrt(-2 * Math.log(q) / q); out[i++] = u * m;
      if (i < n) out[i++] = v * m; else { R.z[0] = v * m; R.has = true; }
    }
    R.s[0] = a;
  }
  var ZS = new Float64Array(12), ZG = new Float64Array(4), LOAD = new Float64Array(11), REST = new Float64Array(11), GOF = null, LOWF = null;
  // before a run: the categories' shares of the common factor (E.CAT_LOAD), and which of them the goalie minimum decides or the lower number wins
  function drawSetup() {
    for (var c = 0; c < 11; c++) { var l = E.CAT_LOAD[c]; LOAD[c] = l; REST[c] = Math.sqrt(1 - l * l); }
    GOF = Uint8Array.from(E.CATS, function (x, i) { return E.GMIN[i] ? 1 : 0; }); LOWF = Uint8Array.from(E.CATS, function (x) { return x.low ? 1 : 0; });
  }
  // what a team-week is drawn from; the wins' mean and spread for each number of goalie games (`one`: E.simWeek's way of rounding them)
  function drawFrom(agg, one) {
    var cv = E.catVec(agg), acc = 0, cdf = Float64Array.from(cv.gpmf, function (x) { acc += x; return acc; }), n = cdf.length, GP = agg.m.GGP, wm = new Float64Array(n), ws = new Float64Array(n);
    for (var g = 0; g < n; g++) {
      var k = GP > 0 ? g / GP : one ? 0 : 1; wm[g] = cv.mu[11] * k;
      ws[g] = one ? Math.sqrt(cv.va[11] * k) : Math.sqrt(cv.va[11]) * Math.sqrt(k);
    }
    return { mu: Float64Array.from(cv.mu), sd: Float64Array.from(cv.va, Math.sqrt), cdf: cdf, wm: wm, ws: ws, sho: cv.sho };
  }
  // one team-week into v: its 15 category values and v[15], its goalie games (none: GAA and SV% stay empty, 0 here; weekScore
  // knows). eps = the season's push up or down. A team-week always takes the same number of random numbers: with no goalie game
  // its four goalie draws are thrown away. Returning without them shifted every later game and season, so a run that changes
  // which teams reach the playoffs (a picked matchup) or one team's goalies (a trade) moved the other teams on noise alone.
  // (`one`, for E.simWeek: the goalie games are drawn first, and without any there are no goalie draws)
  function drawWeek(p, eps, R, v, one) {
    var mu = p.mu, sd = p.sd, cdf = p.cdf, top = cdf.length - 1, sm = 1 + eps, u = one ? unif(R) : 0, g = 0, c;
    normals(R, ZS, 12);
    var f = ZS[0];   // the week's common factor, as E.catZ
    for (c = 0; c < 3; c++) v[c] = Math.max(0, Math.round(mu[c] * sm + sd[c] * (LOAD[c] * f + REST[c] * ZS[c + 1])));
    v[3] = 2 * v[1] + v[2];
    for (c = 4; c < 10; c++) v[c] = Math.max(0, Math.round(mu[c] * sm + sd[c] * (LOAD[c] * f + REST[c] * ZS[c + 1])));
    v[10] = Math.round(mu[10] + sd[10] * (LOAD[10] * f + REST[10] * ZS[11]) + eps * 40);
    if (!one) u = unif(R);
    while (g < top && u > cdf[g]) g++;
    v[15] = g;
    if (g || !one) normals(R, ZG, 4);
    if (!g) { v[11] = v[12] = v[13] = v[14] = 0; return; }
    v[11] = Math.max(0, Math.round(p.wm[g] + p.ws[g] * ZG[0]));
    v[12] = Math.max(0, mu[12] * (1 - eps * 0.5) + sd[12] * ZG[1]);
    v[13] = Math.min(1, mu[13] + eps * 0.004 + sd[13] * ZG[2]);
    v[14] = E.shoDraw(p.sho, g, ZG[3]);
  }
  // week a against week b (drawWeek's): the categories a wins, b wins and that are level, in one number (won(r), lost(r), r & 31).
  // Both under the goalie minimum: nobody wins its categories, a loss for both
  function weekScore(a, b, minGP) {
    var wa = 0, wb = 0, ti = 0, fa = a[15] < minGP, fb = b[15] < minGP, f = fa || fb, one = (a[15] === 0) !== (b[15] === 0), n = GOF.length;
    for (var c = 0; c < n; c++) {
      if (f && GOF[c]) { if (!fa) wa++; else if (!fb) wb++; continue; }
      var x = a[c], y = b[c];
      if (x === y && !(one && (c === 12 || c === 13))) ti++;
      else if (LOWF[c] ? x < y : x > y) wa++;
      else wb++;
    }
    return wa << 10 | wb << 5 | ti;
  }
  function won(r) { return r >> 10; }
  function lost(r) { return r >> 5 & 31; }
  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }
  E.sum = sum;

  // ---------------------------------------------------------------- setup
  E.init = function () {
    var t0 = Date.now();
    var M = DP.meta;
    E.setSeason();
    E.CAP = M.cap / 1e6;
    E.RULES = M.rules;
    // the goalie categories a team below the goalie minimum loses (config goalieMinCats). Fantrax scores it on GAA and
    // SV% only: the three team-weeks below it so far (weeks 5 and 7) kept their W and SHO results in Fantrax's standings
    var gmc = E.RULES.goalieMinCats || ['GAA', 'SV%'];
    E.GMIN = E.CATS.map(function (c) { return c.grp === 'G' && (gmc.indexOf(c.l) >= 0 || gmc.indexOf(c.k) >= 0); });
    E.nGMIN = E.GMIN.filter(Boolean).length;
    E.weeks = M.weeks;
    E.NW = M.weeks.length;
    E.REG_WEEKS = M.weeks.filter(function (w) { return !w.po; }).length;
    E.teams = M.gms.map(function (g) { return g.code; });
    E.teamName = {}; M.gms.forEach(function (g) { E.teamName[g.code] = g.name; });
    buildSchedule();
    E.byId = {};
    E.P = DP.players;
    E.P.forEach(function (p) { E.byId[p.id] = p; prepPlayer(p); });
    prepInjuries();
    E.byNhl = {};
    E.P.forEach(function (p) { if (p.nhl) E.byNhl[p.nhl] = p; });
    E.rosters = {};
    E.teams.forEach(function (t) { E.rosters[t] = []; });
    E.P.forEach(function (p) { if (p.gm && E.rosters[p.gm]) E.rosters[p.gm].push(p); });
    calibrate();
    computeValues();
    computeDynasty();
    calibrateAuction();
    E.baseline = E.leagueWeeks();
    E.expStandings = E.expectedStandings(E.baseline);
    E.initMs = Date.now() - t0;
    E.version = (E.version || 0) + 1;
    return E;
  };

  function buildSchedule() {
    var start = new Date(E.weeks[0].start + 'T12:00:00Z').getTime();
    E.dayWeek = []; // day index -> week index (0-based)
    E.weeks.forEach(function (w, wi) {
      var a = Math.round((new Date(w.start + 'T12:00:00Z').getTime() - start) / 864e5);
      var b = Math.round((new Date(w.end + 'T12:00:00Z').getTime() - start) / 864e5);
      w.days = b - a + 1; w.d0 = a;
      for (var d = a; d <= b; d++) E.dayWeek[d] = wi;
    });
    E.seasonStart = start;
    E.wg = {}; // NHL team -> games per fantasy week
    E.b2b = {}; // NHL team -> back-to-backs per week
    var s = DP.nhl.sched;
    Object.keys(s).forEach(function (t) {
      var g = new Array(E.NW).fill(0), bb = new Array(E.NW).fill(0), prev = -9;
      s[t].forEach(function (r) {
        var wi = E.dayWeek[r[0]];
        if (wi !== undefined) { g[wi]++; if (r[0] - prev === 1) bb[wi]++; }
        prev = r[0];
      });
      E.wg[t] = g; E.b2b[t] = bb;
    });
    buildOpp(s);
    E.avgWeekGames = E.weeks.map(function (w, wi) {
      var ts = Object.keys(E.wg); return sum(ts.map(function (t) { return E.wg[t][wi]; })) / ts.length;
    });
  }
  E.dateOfDay = function (d) { return new Date(E.seasonStart + d * 864e5); };

  // Opponent multipliers (DP.nhl.opp from the build: per NHL team, what its opponents record against it per game and
  // what it records itself, vs league average, shrunk). A skater's shots, hits, blocks and scoring in a game scale with
  // the opponent's "against" factor; a goalie's shots and goals against with the opponent's "for" factor. Each team's
  // multipliers are divided by its own season average, so a player's season rate (which already reflects his usual
  // schedule) is unchanged over the season and only the mix of opponents in a given week moves it.
  E.OPP_MAP = { SOG: 'SOG', Hit: 'Hit', Blk: 'Blk', G: 'G', A: 'G', PtD: 'G', STP: 'G', SA: 'SF', GA: 'GF' };
  var OPP_KEYS = ['SOG', 'Hit', 'Blk', 'G', 'SF', 'GF', 'W'];
  function buildOpp(s) {
    E.om = {}; E.omDay = {};
    var O = DP.nhl && DP.nhl.opp && DP.nhl.opp.t;
    if (!O) return;
    Object.keys(s).forEach(function (t) {
      var avg = {}, rows = s[t];
      if (!rows.length) return;
      OPP_KEYS.forEach(function (k) { avg[k] = sum(rows.map(function (r) { return (O[r[1]] && O[r[1]][k]) || 1; })) / rows.length; });
      var day = {}, wk = [];
      rows.forEach(function (r) {
        var m = {}; OPP_KEYS.forEach(function (k) { m[k] = ((O[r[1]] && O[r[1]][k]) || 1) / avg[k]; });
        day[r[0]] = m;
        var wi = E.dayWeek[r[0]];
        if (wi === undefined) return;
        var a = wk[wi] || (wk[wi] = { n: 0 }); a.n++;
        OPP_KEYS.forEach(function (k) { a[k] = (a[k] || 0) + m[k]; });
      });
      for (var wi = 0; wi < E.NW; wi++) {
        var a = wk[wi];
        if (a) OPP_KEYS.forEach(function (k) { a[k] /= a.n; });
        wk[wi] = a || null;
      }
      E.om[t] = wk; E.omDay[t] = day;
    });
  }

  // per-player rates from the 2026-27 projection
  function prepPlayer(p) {
    var pr = p.p26, gp = pr[0];
    p._n = 0;   // (numOf)
    p.G = p.pos === 'G';
    p.D = p.pos === 'D';
    p.slot = p.G ? 'G' : (p.D ? 'D' : 'F');
    p.age = p.dob ? ageOn(p.dob, E.Y0 + '-09-16') : p.fxage;
    // share of his team's games he plays from here: p.av from the data build (recent weeks, injuries left out, tonight's
    // lineup; docs/BUILD_NOTES.md "Availability backtest"), else the projected season GP / 84 (preseason, old files)
    p.avail = typeof p.av === 'number' ? Math.max(0, Math.min(1, p.av)) : Math.max(0, Math.min(1, gp / E.GP_SEASON));
    p.projGP = gp;
    p.r = null;
    if (gp > 0) {
      if (p.G) {
        var gaa = pr[2], sv = pr[3] > 1 ? pr[3] / 1000 : pr[3];
        if (!sv) sv = 0.9;
        var sa = gaa / Math.max(0.02, 1 - sv);
        p.r = { w: pr[1] / gp, ga: gaa, sa: sa, sho: pr[4] / gp, sv: sv, gaa: gaa };
      } else {
        p.r = { PtD: pr[1] / gp, G: pr[2] / gp, A: pr[3] / gp, PIM: pr[4] / gp, SOG: pr[5] / gp, STP: pr[6] / gp,
          Hit: pr[7] / gp, Blk: pr[8] / gp, Tk: pr[9] / gp, Cor: pr[10] / gp };
      }
    }
    // his NHL team for schedules: the NHL's current team (p.nt, the nightly build) first. p.t is the team in the
    // preseason Fantrax export, which never changes: 39 players had moved since by 2026-12-12 (Hellebuyck to NJD, Larkin
    // to MTL, ...), and the weekly projections were giving them their old team's games. The label every page shows
    // (p.t) follows too; the export's team stays in p.ft.
    if (p.ft === undefined) p.ft = p.t || '';
    p.nt26 = (p.nt && E.wg[p.nt]) ? p.nt : ((p.ft && E.wg[p.ft]) ? p.ft : null);
    // a free agent the export had no team for ("(N/A)") who has signed since shows his new team too (Tarasenko, NYR)
    if (p.nt && E.wg[p.nt]) p.t = p.nt;
    else if (p.t === '(N/A)') p.t = 'no NHL team';
    // contract year array (7 seasons): number ($M), 'UFA', 'RFA' or null
    var y = p.c && p.c.y ? p.c.y : null;
    p.cy = E.YEARS.map(function (_, i) {
      if (!y) return i === 0 && p.gm ? p.sal / 1e6 : null;
      var v = y[i];
      if (typeof v === 'number') return v;
      if (typeof v === 'string') return v.indexOf('RFA') >= 0 ? 'RFA' : (v.indexOf('UFA') >= 0 ? 'UFA' : null);
      return null;
    });
    if (p.gm && p.ct === 'MNR') p.cy[0] = 0;
    p.sal26 = p.gm ? p.sal / 1e6 : 0;
    p.gradThr = p.G ? E.RULES.gradGoalie : E.RULES.gradSkater;
  }
  var NOON = {};   // a date's noon: the same few days and birthdays are asked for thousands of times
  function noonOf(d) { var t = NOON[d]; return t === undefined ? (NOON[d] = +new Date(d + 'T12:00:00Z')) : t; }
  function ageOn(dob, on) { return (noonOf(on) - noonOf(dob)) / (365.2425 * 864e5); }
  E.ageOn = ageOn;

  // expected games (and variance) for a player in week wi
  // set: the player is in a lineup a manager has already locked (a set lineup), see E.INJ_ADJ
  E.games = function (p, wi, set) {
    if (!p.r || !p.nt26) return { m: 0, v: 0, N: 0 };
    var N = E.wg[p.nt26][wi] || 0, a = p.avail, om = E.om[p.nt26];
    if (p._ib) {   // on tonight's injury list: each game counts for the chance he is back by then
      var lam = injLam(p, set), key = set ? wi + 's' : wi, c = p._igc[key];
      if (!c) {
        var w = E.weeks[wi], end = w.d0 + w.days - 1, bs = [];
        (DP.nhl.sched[p.nt26] || []).forEach(function (r) { if (r[0] >= w.d0 && r[0] <= end) { var b = p._ib[r[0]] || 0; bs.push(b + lam * (1 - b)); } });
        c = p._igc[key] = injGames(bs, null, p._al, p.G);
      }
      return { m: c.m, v: c.v, N: N, k: om ? om[wi] : null, pmf: c.pmf };
    }
    return { m: N * a, v: N * a * (1 - a), N: N, k: om ? om[wi] : null };
  };

  // Injuries week by week (2026-12-12, docs/BUILD_NOTES.md "Injuries week by week"). A player on tonight's injury list
  // (p.inj) is back for his team's game j from tonight with the chance 1 - curve[j] for his listing (IR, OUT, day-to-day,
  // week-to-week, months, season: tools/research/injury_return.py, how long players listed that way this season stayed
  // out; DP.league.ros.inj from the build), and once back plays his long-run share of games (p.al). Games before tonight
  // count for nothing. Backtest (tools/research/injury_weeks.py, the night before weeks 3-10): squared error in his
  // games 1.63 -> 1.19 for the week being set and 3.11 -> 1.78 the week after, against the old rule (out for whole
  // weeks, then fully back). E.injuredOut (the rule) still keeps injured players out of suggested lineups.
  // Two corrections to the curve, both about managers knowing more than the list:
  //  - set: a listed player his manager has locked into a set lineup plays more than the list alone says (a morning
  //    skate, a coach's update). Locked lineups, weeks 1-10 (tools/research/injlocked.js, docs/BUILD_NOTES.md "Injuries
  //    week by week"): 99 short-term listings (day-to-day, DTD/OUT/IR with no estimate) played 1.46 games a week where
  //    the curve had 0.83 and full health 2.5; the games landed 0.39 of the way from the curve to full health (0.33-0.44
  //    leaving any one week out), squared error 2.35 -> 2.04 out of sample. So in a set lineup each game's chance he is
  //    back b becomes b + lam (1 - b). Longer listings (week-to-week, months, season: 6 locked, none played) keep the curve.
  //    (Applied once the week has locked: before that a set lineup can still change, and it is scored with pre like the
  //    lineups the app suggests, so the two compare like for like. Tenth data audit, 2026-12-19.)
  //  - pre: before the lock (suggested lineups, the optimizer's ranking, matchup odds for weeks not yet locked) a
  //    day-to-day player counts as healthy: by the lock his manager either starts him because he is playing or puts
  //    someone healthy in. On the same 70 matchups the plain curve made the odds worse (log loss 0.559 -> 0.586) and this
  //    brought them back (0.566, within noise of the old rule) while IR/OUT and longer listings keep the curve.
  E.INJ_ADJ = { set: { 'Day-to-day': 0.4, 'DTD (no estimate)': 0.4, 'OUT (no estimate)': 0.4, 'IR (no estimate)': 0.4 },
    pre: { 'Day-to-day': 1, 'DTD (no estimate)': 1 } };
  function injLam(p, set) { return (set ? E.INJ_ADJ.set : E.INJ_ADJ.pre)[E.injGroup(p)] || 0; }
  E.injGroup = function (p) {
    var inj = p.inj;
    if (!inj || inj[4]) return null;
    var ret = String(inj[2] || '').trim();
    if (ret === 'Season' || ret === 'Months' || ret === 'Week-to-week' || ret === 'Day-to-day') return ret;
    return { IR: 'IR (no estimate)', LTIR: 'IR (no estimate)', OUT: 'OUT (no estimate)', DTD: 'DTD (no estimate)' }[String(inj[0] || '').toUpperCase()] || null;
  };
  function prepInjuries() {
    // games are counted from the night of the list: the data build's day (E.dataDay without a test clock)
    var C = DP.league && DP.league.ros && DP.league.ros.inj && DP.league.ros.inj.curves, d0 = 0;
    if (C) { var bt = new Date(String(DP.meta.built).slice(0, 16) + ':00Z'); d0 = isNaN(bt) ? E.dataDay() : E.dayIndex(bt.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })); }
    E.P.forEach(function (p) {
      p._ib = null; p._igc = null;
      var cv = C && p.r && p.nt26 && E.injGroup(p) ? C[E.injGroup(p)] : null;
      if (!cv || !cv.length) return;
      var back = {}, j = 0;
      (DP.nhl.sched[p.nt26] || []).forEach(function (r) { if (r[0] >= d0) { back[r[0]] = 1 - cv[Math.min(j, cv.length - 1)]; j++; } });
      p._ib = back; p._igc = {};
      p._al = typeof p.al === 'number' ? Math.max(0, Math.min(1, p.al)) : p.avail;
    });
  }
  // Games he plays out of a run of his team's games, out until a game T (P(back by game i) = bs[i], rising) and then
  // playing each with chance a; ws = the share of each game still to play (default 1). Mean, variance and, for goalies,
  // the distribution of whole games (the weekly 2-GP minimum).
  function injGames(bs, ws, a, wantPmf) {
    var n = bs.length, En = 0, En2 = 0, tail = 0;
    for (var i = n - 1; i >= 0; i--) {
      var w = ws ? ws[i] : 1;
      En += w * bs[i];
      En2 += w * bs[i] * (w + 2 * tail);   // E[n^2] = sum over pairs of P(back by the earlier game)
      tail += w;
    }
    var out = { m: a * En, v: a * (1 - a) * En + a * a * Math.max(0, En2 - En * En) };
    if (wantPmf) {
      var pmf = new Array(n + 1).fill(0), prev = 0;
      for (var k = 0; k <= n; k++) {          // k = whole games missed at the start of the run
        var pk = (k < n ? bs[k] : 1) - prev; prev = k < n ? bs[k] : 1;
        if (k === n) pk = 1 - (n ? bs[n - 1] : 0);
        if (pk <= 0) continue;
        binomPmf(n - k, a).forEach(function (x, g) { pmf[g] += pk * x; });
      }
      out.pmf = pmf;
    }
    return out;
  }
  E.injGames = injGames;
  // a listed player's week wi: his team's games N, the games the list's history gives him (curve) and the games he gets
  // in a lineup his manager has locked (set, E.INJ_ADJ); null when he isn't on the list or the week is over
  E.injWeek = function (p, wi) {
    if (!p || !p._ib || !p.nt26 || !E.weeks[wi]) return null;
    var W = E.weeks[wi], end = W.d0 + W.days - 1, bs = [], d0 = E.dataDay();
    (DP.nhl.sched[p.nt26] || []).forEach(function (r) { if (r[0] >= Math.max(W.d0, d0) && r[0] <= end) bs.push(p._ib[r[0]] || 0); });
    if (!bs.length) return null;
    var lam = injLam(p, true);
    return { N: bs.length, curve: injGames(bs, null, p._al, false).m, set: injGames(bs.map(function (b) { return b + lam * (1 - b); }), null, p._al, false).m, wi: wi };
  };

  // ---------------------------------------------------------------- weekly player & team model
  // team-week aggregate: means & variances of raw stats plus goalie GP pmf
  var SK = ['PtD', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
  E.SK = SK;
  function emptyAgg() {
    return { m: { PtD: 0, G: 0, A: 0, GA2: 0, PIM: 0, SOG: 0, STP: 0, Hit: 0, Blk: 0, Tk: 0, Cor: 0, W: 0, GA: 0, SA: 0, SHO: 0, GGP: 0 },
      v: { PtD: 0, G: 0, A: 0, GA2: 0, PIM: 0, SOG: 0, STP: 0, Hit: 0, Blk: 0, Tk: 0, Cor: 0, W: 0, GA: 0, SA: 0, SHO: 0, GGP: 0 },
      cGA_GP: 0, cGA_SA: 0, gpmf: [1], starters: [],
      // goalie totals' spread per start only (no games-count term), for E.liveOdds, which draws the starts itself
      gs: { W: 0, SA: 0, GA: 0, GASA: 0 } };
  }
  // what a skater with games g adds to his team: out[at...] = the means in ADD's order, then the variances
  var ADD = SK.concat('GA2'), NADD = ADD.length, ONE = new Float64Array(2 * NADD);
  function skaterPart(p, g, out, at) {
    var r = p.r, ok = g.k, n = SK.length;
    for (var i = 0; i < n; i++) {
      var k = SK[i], x = r[k] * (ok && E.OPP_MAP[k] ? ok[E.OPP_MAP[k]] : 1);
      out[at + i] = g.m * x;
      out[at + NADD + i] = (k === 'Cor' ? g.m * E.COR_VAR : g.m * x * E.DISP[k]) + g.v * x * x;
    }
    var kg = ok ? ok.G : 1, rg = r.G * kg, ra = r.A * kg, ga2 = 2 * rg + ra;
    out[at + n] = g.m * ga2;
    out[at + NADD + n] = g.m * (4 * rg * E.DISP.G + ra * E.DISP.A) + g.v * ga2 * ga2;
  }
  function addSkater(agg, p, g) {
    if (!g.m) return;
    skaterPart(p, g, ONE, 0);
    for (var i = 0; i < NADD; i++) { agg.m[ADD[i]] += ONE[i]; agg.v[ADD[i]] += ONE[NADD + i]; }
  }
  function addGoalie(agg, p, g) {
    if (!g.m) return;
    var r = gRates(p, g), m = agg.m, v = agg.v;
    m.GGP += g.m; v.GGP += g.v;
    m.W += g.m * r.w; v.W += g.m * r.w * (1 - r.w) + g.v * r.w * r.w;
    m.SHO += g.m * r.sho; v.SHO += g.m * r.sho * (1 - r.sho) + g.v * r.sho * r.sho;
    var q = 1 - r.sv, varSA = r.sa * E.SA_DISP;
    var varGA = (q * q * varSA + r.sa * r.sv * q) * E.GA_VAR;
    m.SA += g.m * r.sa; v.SA += g.m * varSA + g.v * r.sa * r.sa;
    m.GA += g.m * r.ga; v.GA += g.m * varGA + g.v * r.ga * r.ga;
    agg.cGA_GP += g.v * r.ga;
    agg.cGA_SA += g.m * q * varSA + g.v * r.ga * r.sa;
    var gs = agg.gs; gs.W += g.m * r.w * (1 - r.w); gs.SA += g.m * varSA; gs.GA += g.m * varGA; gs.GASA += g.m * q * varSA;
    // goalie GP distribution: binomial(N, a) convolved into the team pmf
    agg.gpmf = convolve(agg.gpmf, g.pmf || binomPmf(g.Ni === undefined ? g.N : g.Ni, p.avail));
  }
  // What a player gives in each fantasy week, worked out once: his games (E.games), a skater's part of the team's week
  // (skaterPart), his weekly value. A team's week is the sum of twenty of these, and a page tries hundreds of rosters over every
  // week left (E.gain, the Trade Finder); the start of the site needs 1,000 team-weeks. Kept until something it comes from is another
  // object or number: a new data load, live changes, the schedule, the weights of the categories (E.withWeights: values only)
  var SUMS = new Float64Array(2 * NADD), WEEK = [], NUM = {}, nNum = 0;
  function numOf(p) { return p._n || (p._n = NUM[p.id] || (NUM[p.id] = ++nNum)); }   // his number here, from his id: a page's changed copy of a player has the same
  function weekOf(p) {
    var n = numOf(p), k = WEEK[n];
    if (!k || k.r !== p.r || k.a !== p.avail || k.i !== p.inj || k.b !== p._ib || k.t !== p.nt26 || k.wg !== E.wg || k.om !== E.om || k.adj !== E.INJ_ADJ || k.f !== E.games || k.ver !== E.version)
      k = WEEK[n] = { r: p.r, a: p.avail, i: p.inj, b: p._ib, t: p.nt26, wg: E.wg, om: E.om, adj: E.INJ_ADJ, f: E.games, ver: E.version, g: [], gs: [], part: null, has: null, W8: null, v: [] };
    if (k.W8 !== E.W8) { k.W8 = E.W8; k.v = []; }
    return k;
  }
  function gamesOf(k, p, wi, set) { var a = set ? k.gs : k.g; return a[wi] || (a[wi] = E.games(p, wi, set)); }
  // the skaters of a lineup, added to SUMS one after the other
  function addParts(list, wi, set) {
    var w = 2 * NADD, n = E.NW;
    for (var i = 0; i < list.length; i++) {
      var p = list[i].p, k = weekOf(p), c = set ? n + wi : wi;
      if (!k.part) { k.part = new Float64Array(w * n * (set ? 2 : 1)); k.has = new Uint8Array(2 * n); }
      else if (set && k.part.length < 2 * w * n) { var old = k.part; k.part = new Float64Array(2 * w * n); k.part.set(old); }
      if (!k.has[c]) { var g = gamesOf(k, p, wi, set); if (g.m) { skaterPart(p, g, k.part, c * w); k.has[c] = 1; } else k.has[c] = 2; }
      if (k.has[c] === 1) for (var j = 0, at = c * w, x = k.part; j < w; j++) SUMS[j] += x[at + j];
    }
  }
  // a goalie's per-game rates against this games object's opponents: shots and goals against scale with the
  // opponents' "for" factors (save% follows from the two), shutout odds as a Poisson zero (e^-GA), wins with the
  // opponents' "against" wins factor (W: the share of games teams win against that opponent, over .5; 2026-12-12,
  // docs/BUILD_NOTES.md "Goalie wins against the opponent").
  function gRates(p, g) {
    var r = p.r, o = g && g.k;
    if (!o || (o.SF === 1 && o.GF === 1 && (o.W || 1) === 1)) return r;
    var sa = r.sa * (o.SF || 1), ga = r.ga * (o.GF || 1);
    return { w: Math.min(0.9, r.w * (o.W || 1)), sa: sa, ga: ga, gaa: ga, sv: 1 - ga / Math.max(1e-6, sa), sho: Math.min(0.5, r.sho * Math.exp(-r.ga * ((o.GF || 1) - 1))) };
  }
  E.gRates = gRates;
  function binomPmf(n, a) {
    var out = new Array(n + 1), c = 1;
    for (var k = 0; k <= n; k++) {
      out[k] = c * Math.pow(a, k) * Math.pow(1 - a, n - k);
      c = c * (n - k) / (k + 1);
    }
    return out;
  }
  function convolve(a, b) {
    var out = new Array(a.length + b.length - 1).fill(0);
    for (var i = 0; i < a.length; i++) for (var j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
    return out;
  }
  // ratio stats (delta method)
  function ratios(agg) {
    var m = agg.m, v = agg.v, out = {};
    if (m.GGP > 0.05) {
      var R = m.GA / m.GGP;
      out.GAA = R;
      out.GAAv = Math.max(0.02, (v.GA - 2 * R * agg.cGA_GP + R * R * v.GGP) / (m.GGP * m.GGP));
      var Q = m.GA / m.SA;
      out.SV = 1 - Q;
      out.SVv = Math.max(1e-6, (v.GA - 2 * Q * agg.cGA_SA + Q * Q * v.SA) / (m.SA * m.SA));
    } else { out.GAA = null; out.SV = null; out.GAAv = 1; out.SVv = 1; }
    var pm = agg.gpmf, fail = 0;
    for (var k = 0; k < Math.min(E.RULES.goalieMinGP, pm.length); k++) fail += pm[k];
    out.gFail = Math.min(1, Math.max(0, fail));
    return out;
  }
  // Shutouts are counted, not rounded from a bell curve: a week has 0, 1 or rarely 2 of them, and the rounded curve had the
  // category level in 61% of pairings of the league's lineups where 71% were (counted: 72%). In g starts, each a shutout
  // with chance w (the team's expected shutouts per start), their number is binomial; p mixes that over the goalie-games
  // distribution. Tested 2026-12-23 on this season and five past ones: docs/wip/model-changes.md, 9. Wins and the skater
  // categories come out the same either way and keep the curve. (E.SHO_COUNT = false: the curve for shutouts too, as before.)
  E.SHO_COUNT = true;
  function shoCount(pm, w) {
    var p = [1], odds = w / (1 - w);
    for (var i = 1; i < pm.length; i++) p[i] = 0;
    if (w > 0) for (var g = 1; g < pm.length; g++) for (var k = 0, x = pm[g] * Math.pow(1 - w, g); k <= g; k++) { p[k] += k ? x : x - pm[g]; x *= (g - k) / (k + 1) * odds; }
    return { w: w, p: p, z: [] };
  }
  // a team-week's, worked out when first asked for (most team-weeks are only compared by value)
  function shoOf(agg) { return agg.sho || (agg.sho = shoCount(agg.gpmf, agg.m.GGP > 0 ? Math.min(0.95, agg.m.SHO / agg.m.GGP) : 0)); }
  // the number of shutouts in g starts from a standard normal draw z: the cuts where 0 turns into 1, 1 into 2, ...
  E.shoDraw = function (s, g, z) {
    if (!E.SHO_COUNT) return Math.max(0, Math.round(g * s.w + Math.sqrt(g * s.w * (1 - s.w)) * z));
    var c = s.z[g];
    if (!c) {
      c = s.z[g] = [];
      for (var k = 0, x = Math.pow(1 - s.w, g), acc = x; k < g && acc < 1 - 1e-7; k++) { c.push(invPhi(acc)); x *= (g - k) / (k + 1) * s.w / (1 - s.w); acc += x; }
    }
    for (var n = 0; n < c.length && z > c[n]; n++);
    return n;
  };
  // shutouts of A against B: [A has more, level, B has more]
  function shoOdds(a, b) {
    var w = 0, t = 0, below = 0, n = Math.max(a.length, b.length);
    for (var k = 0; k < n; k++) { var x = a[k] || 0, y = b[k] || 0; t += x * y; w += x * below; below += y; }
    return [w, t, Math.max(0, 1 - w - t)];
  }
  // what one more shutout is worth to A, in category wins: half a win from level or from one behind
  E.shoGain = function (a, b) {
    var s = 0;
    for (var k = 0; k < b.length; k++) s += (b[k] || 0) * ((a[k] || 0) + (k ? a[k - 1] || 0 : 0));
    return s / 2;
  };

  // weekly value of a player for lineup decisions (category-win units)
  E.weeklyValue = function (p, wi) {
    if (!p.r) return 0;
    var k = weekOf(p), v = k.v[wi]; return v === undefined ? (k.v[wi] = weeklyValue(p, wi, gamesOf(k, p, wi))) : v;
  };
  function weeklyValue(p, wi, g) {
    if (!g.m) return 0;
    var w = E.W8, r = p.r;
    if (p.G) {
      r = gRates(p, g);
      var nT = E.lg.teamGGP[wi] || 4, saT = E.lg.teamSA[wi] || 110;
      return g.m * (r.w * w.W + r.sho * w.SHO) +
        (E.lg.gaa - r.gaa) * g.m / nT * w.GAA + (r.sv - E.lg.sv) * g.m * r.sa / saT * w.SV +
        Math.min(1, g.m / 2) * E.lg.gMinBonus;
    }
    var o = g.k || { SOG: 1, Hit: 1, Blk: 1, G: 1 };
    return g.m * (o.G * (r.PtD * w.PtD + r.G * (w.G + 2 * w.GA2) + r.A * (w.A + w.GA2) + r.STP * w.STP) + r.PIM * w.PIM + o.SOG * r.SOG * w.SOG +
      o.Hit * r.Hit * w.Hit + o.Blk * r.Blk * w.Blk + r.Tk * w.Tk + r.Cor * w.Cor);
  }

  // Is a player expected to miss fantasy week wi, per the Daily Faceoff injury list? (used only when asked)
  E.injuredOut = function (p, wi) {
    if (!p.inj) return false;
    var st = p.inj[0], ret = p.inj[2], hold = p.inj[4];
    if (!/OUT|IR|Injured/i.test(st) && !hold && !/Week-to-week|Months|Season|Misses opener/.test(ret)) return false;
    var weeks = ret === 'Season' ? 99 : ret === 'Months' ? 8 : ret === 'Week-to-week' ? 2 : ret === 'Misses opener' || ret === 'Not in camp' ? 1 : hold ? 1 : 1;
    // Weeks are counted from the week lineups are being set for now (week 1 before the season). A player on tonight's
    // injury list misses the week in progress and the next `weeks` lineup weeks. This used to count from opening night,
    // so from week 3 on nobody but season-long injuries was ever treated as out.
    var base = E.lockWeek(); if (base === null) base = E.NW;
    return wi - base < weeks;
  };
  // who has a place in the lineup being made: MARK[his number] = this lineup's. Lineups are made tens of thousands of times: a
  // list of ids as object keys was a third of it
  var MARK = [], mark = 0;
  function taken(p) { return MARK[numOf(p)] === mark; }
  function take(x, A) { A.push(x); MARK[numOf(x.p)] = mark; }
  // {p, v: his value that week} for these players, best first (level: in the order they came)
  var byValue = function (a, b) { return b.v - a.v; };
  function ranked(list, wi) {
    var out = [], n = list.length, i, j, x;
    for (i = 0; i < n; i++) {
      x = { p: list[i], v: E.weeklyValue(list[i], wi) }; j = i; out.push(x); if (n > 80) continue;
      while (j > 0 && out[j - 1].v < x.v) { out[j] = out[j - 1]; j--; }
      out[j] = x;
    }
    return n > 80 ? out.sort(byValue) : out;
  }
  // weekly-lock optimizer: best 12F / 6D / 2G from every owned player (MNR included)
  // opts.sit: players (ids) who don't start but can be on the bench (E.earned); opts.exclude: not there at all
  E.lineup = function (roster, wi, opts) {
    var L = E.RULES.lineup, excl = (opts && opts.exclude) || null, inj = opts && opts.injuries, only = (opts && opts.only) || null, sit = (opts && opts.sit) || null;
    // injuries: keep players the weekly rule has out of a lineup being chosen; a lineup already set keeps them (their
    // games are the chance they are back, E.games)
    var pool = ranked(roster.filter(function (p) { return p.r && (!excl || !excl[p.id]) && (!only || only[p.id]) && (!inj || only || !E.injuredOut(p, wi)); }), wi), all = pool;
    if (sit) pool = all.filter(function (x) { return !sit[x.p.id]; });
    var G = [], D = [], F = [], n = pool.length, k, x; mark++;
    for (k = 0; k < n && G.length < L.G; k++) if (pool[k].p.G) take(pool[k], G);
    if (only) {
      // a lineup already set: everyone in it starts. Defensemen and forwards first, then dual F/D players fill
      // whichever side has room (a dual player started at F used to be put at D, pushing a real defenseman out)
      var put = function (x, A, n) { if (!taken(x.p) && A.length < n) take(x, A); };
      pool.forEach(function (x) { if (!x.p.G && !x.p.fd) put(x, x.p.D ? D : F, x.p.D ? L.D : L.F); });
      pool.forEach(function (x) { if (!x.p.G && x.p.fd) { put(x, D, L.D); put(x, F, L.F); } });
      return { F: F, D: D, G: G, bench: pool.filter(function (x) { return !taken(x.p); }).slice(0, L.bench) };
    }
    // D first (dual F,D players can fill either), then F
    for (k = 0; k < n && D.length < L.D; k++) { x = pool[k]; if ((x.p.D || x.p.fd) && !x.p.G && !taken(x.p)) take(x, D); }
    // F: forwards and the dual F/D players not used at D (a D-listed dual player left out of D sat on the bench while a
    // lesser forward started: Ian Moore, 0.565 of weekly value, behind Kulich's 0.465. Tenth data audit)
    for (k = 0; k < n && F.length < L.F; k++) { x = pool[k]; if (!x.p.G && (!x.p.D || x.p.fd) && !taken(x.p)) take(x, F); }
    // swap pass: a dual player in D could be worth more at F if it frees a better D, or if a forward's place is empty (too
    // few forwards: the dual player held a D place while a defenseman sat and a forward's place scored nothing. 2026-12-23)
    for (var i = 0; i < D.length; i++) {
      var d = D[i];
      if (!d.p.fd) continue;
      var nextD = pool.find(function (x) { return !taken(x.p) && x.p.D && !x.p.fd; });
      if (F.length < L.F) { if (nextD && nextD.v > 0) { D[i] = nextD; MARK[numOf(nextD.p)] = mark; F.push(d); } continue; }
      var worstF = F.reduce(function (a, b) { return a.v < b.v ? a : b; }, F[0]);
      if (nextD && worstF && nextD.v > worstF.v) {
        D[i] = nextD; MARK[numOf(nextD.p)] = mark;
        F.splice(F.indexOf(worstF), 1, d); MARK[numOf(worstF.p)] = 0;
      }
    }
    // nobody healthy for a place: an injured player who is in the lineup already keeps it, his chance of being back is worth
    // more than an empty place (the lineup check's "without calling anyone up" left two empty: BULLIES, Week 14, 3.4 expected
    // categories where the lineup as set had 3.5). One on the bench or IR is never put in. 2026-12-23
    if (inj && G.length + D.length + F.length < L.G + L.D + L.F) {
      ranked(roster.filter(function (p) { return p.r && p.fs === 'A' && !taken(p) && !(excl && excl[p.id]) && !(sit && sit[p.id]) && E.injuredOut(p, wi); }), wi).forEach(function (x) {
          var A = !x.v ? null : x.p.G ? (G.length < L.G ? G : null) : (x.p.D || x.p.fd) && D.length < L.D ? D : (!x.p.D || x.p.fd) && F.length < L.F ? F : null;
          if (A) take(x, A);
        });
    }
    return { F: F, D: D, G: G, bench: benchOf(roster, all, excl, inj, wi) };
  };
  // bench: players already on the active roster. A bench spot doesn't score, so it never pulls anyone up from a Minors
  // or IR slot (it named a graduated MNR player, whose promotion can't be undone. Tenth HQ usability test). Short of
  // healthy ones, the injured players still in Active or Bench slots are who sits there (it used to fill up with
  // minor-leaguers: M.M, two injured on the bench, was shown calling up Cowan and Simashev to sit. 2026-12-22)
  // (who has a place already: the marks, so take() the lineup first)
  function benchOf(roster, pool, excl, inj, wi) {
    var n = E.RULES.lineup.bench, onAct = function (p) { return p.fs !== 'M' && p.fs !== 'IR'; }, bench = [];
    for (var k = 0; k < pool.length && bench.length < n; k++) if (onAct(pool[k].p) && !taken(pool[k].p)) bench.push(pool[k]);
    if (bench.length < n && inj) {
      bench = bench.concat(ranked(roster.filter(function (p) { return p.r && onAct(p) && !taken(p) && !(excl && excl[p.id]) && E.injuredOut(p, wi); }), wi)).slice(0, n);
    }
    return bench;
  }

  // aggregate a team's weekly starters
  E.teamWeek = function (roster, wi, opts) {
    // a set lineup's injured players get the set-lineup rule (E.INJ_ADJ.set) once the week has locked; before the lock
    // it is scored like a suggested lineup (pre), so the two can be compared: the lineup check scored the suggestion one
    // way and the lineup as set the other, and a day-to-day goalie both started counted 1.44 games in one and 1.04 in the
    // other ("left on the table" 1.01 cats where swapping the lineups gained 0.58; tenth data audit). opts.locked forces it.
    var lu = E.lineup(roster, wi, opts), agg = emptyAgg(), set = !!(opts && opts.only) && (opts.locked !== undefined ? !!opts.locked : E.weekLocked(wi));
    SUMS.fill(0); addParts(lu.F, wi, set); addParts(lu.D, wi, set);
    for (var i = 0; i < NADD; i++) { agg.m[ADD[i]] = SUMS[i]; agg.v[ADD[i]] = SUMS[NADD + i]; }
    lu.G.forEach(function (x) { addGoalie(agg, x.p, gamesOf(weekOf(x.p), x.p, wi, set)); });
    agg.r = ratios(agg);
    agg.lu = lu;
    agg.wi = wi;
    return agg;
  };

  // category mean / variance vector (15) for a team-week aggregate
  E.catVec = function (agg) {
    var m = agg.m, v = agg.v, r = agg.r;
    return {
      mu: [m.PtD, m.G, m.A, m.GA2, m.PIM, m.SOG, m.STP, m.Hit, m.Blk, m.Tk, m.Cor, m.W, r.GAA, r.SV, m.SHO],
      va: [v.PtD, v.G, v.A, v.GA2, v.PIM, v.SOG, v.STP, v.Hit, v.Blk, v.Tk, v.Cor, v.W, r.GAAv, r.SVv, v.SHO],
      gFail: r.gFail, gpmf: agg.gpmf, sho: shoOf(agg)
    };
  };

  var SHO = 14;   // the shutout category's place in E.CATS
  // per-category W/T/L probabilities of A vs B for a week
  E.matchupProbs = function (A, B) {
    var a = E.catVec(A), b = E.catVec(B), out = [];
    for (var c = 0; c < E.NC; c++) {
      var cat = E.CATS[c], pw, pt, pl, bl = 0;
      if (cat.ratio && (a.mu[c] === null || b.mu[c] === null)) {
        pw = a.mu[c] === null ? 0 : 1; pl = 1 - pw; pt = 0;
      } else if (c === SHO && E.SHO_COUNT) {
        var so = shoOdds(a.sho.p, b.sho.p); pw = so[0]; pt = so[1]; pl = so[2];
      } else {
        var mu = a.mu[c] - b.mu[c], sd = Math.sqrt(Math.max(1e-9, a.va[c] + b.va[c]));
        if (cat.low) mu = -mu;
        if (cat.ratio) { pw = E.Phi(mu / sd); pl = 1 - pw; pt = 0; }
        else { pw = 1 - E.Phi((0.5 - mu) / sd); pl = E.Phi((-0.5 - mu) / sd); pt = Math.max(0, 1 - pw - pl); }
      }
      if (E.GMIN[c]) { // goalie minimum: a team below it loses these goalie cats (E.GMIN; both below: both lose)
        var fa = a.gFail, fb = b.gFail, ok = (1 - fa) * (1 - fb);
        var w2 = ok * pw + (1 - fa) * fb, l2 = fa + ok * pl, t2 = ok * pt;
        pw = w2; pl = l2; pt = t2; bl = fa * fb;
      }
      // bl: both teams lose it (both under the goalie minimum), counted in l. The other side's view is E.flipProbs
      out.push({ w: pw, t: pt, l: pl, bl: bl });
    }
    return out;
  };
  // the same categories from the other team's side: its win is this side's loss unless both lost (the goalie minimum),
  // so the two sides' expected categories need not add up to 15 (the Weekly Preview showed the second team 15 minus
  // the first: 4.4 where it had 10.5. Tenth data audit)
  E.flipProbs = function (pr) { return pr.map(function (x) { var b = x.bl || 0; return { w: x.l - b, t: x.t, l: x.w + b, bl: b }; }); };

  // ---------------------------------------------------------------- calibration (weights, sigmas, league averages)
  function calibrate() {
    // league-average goalie rates from goalies with a 2026-27 projection
    var gs = E.P.filter(function (p) { return p.G && p.r && p.projGP >= 20; });
    var GA = 0, GP = 0, SA = 0;
    gs.forEach(function (p) { GA += p.r.ga * p.projGP; GP += p.projGP; SA += p.r.sa * p.projGP; });
    E.lg = { gaa: GA / GP, sv: 1 - GA / SA, teamGGP: [], teamSA: [], gMinBonus: 0 };
    // initial weights: inverse of rough weekly SDs
    E.W8 = { PtD: 1 / 4, G: 1 / 5, A: 1 / 7, GA2: 1 / 14, PIM: 1 / 12, SOG: 1 / 20, STP: 1 / 4, Hit: 1 / 18, Blk: 1 / 14,
      Tk: 1 / 8, Cor: 1 / 45, W: 1 / 1.4, GAA: 1 / 0.9, SV: 1 / 0.025, SHO: 1 / 0.45 };
    E.W8.GAA *= 0.4; E.W8.SV *= 0.4; E.W8.W *= 0.4; E.W8.SHO *= 0.4;
    for (var w = 0; w < E.NW; w++) { E.lg.teamGGP[w] = 4; E.lg.teamSA[w] = 110; }
    for (var pass = 0; pass < 2; pass++) {
      var sums = new Array(E.NC).fill(0), n = 0, ggp = new Array(E.NW).fill(0), sa = new Array(E.NW).fill(0), fails = 0;
      E.sigTeamMu = new Array(E.NC).fill(0);
      var shoP = [];
      var muSq = new Array(E.NC).fill(0);
      E.teams.forEach(function (t) {
        for (var wi = 0; wi < E.REG_WEEKS; wi++) {
          var agg = E.teamWeek(E.rosters[t], wi), cv = E.catVec(agg);
          for (var c = 0; c < E.NC; c++) {
            sums[c] += cv.va[c] / (E.weeks[wi].days / 7);
            var mu = cv.mu[c] === null ? 0 : cv.mu[c] / (c === 12 || c === 13 ? 1 : E.weeks[wi].days / 7);
            E.sigTeamMu[c] += mu; muSq[c] += mu * mu;
          }
          ggp[wi] += agg.m.GGP; sa[wi] += agg.m.SA; fails += cv.gFail; n++;
          cv.sho.p.forEach(function (x, k) { shoP[k] = (shoP[k] || 0) + x; });
        }
      });
      // sigma_c = SD of the weekly difference between two average teams (7-day week)
      E.SIG = sums.map(function (s) { return Math.sqrt(2 * s / n); });
      E.sigTeamMu = E.sigTeamMu.map(function (s) { return s / n; });
      E.sigTeamSd = muSq.map(function (s, c) { return Math.sqrt(Math.max(0, s / n - E.sigTeamMu[c] * E.sigTeamMu[c])); });
      // a playoff week: the regular season's average for its number of days (it had week 1's, a short one)
      var nt = E.teams.length, days = sum(E.weeks.slice(0, E.REG_WEEKS).map(function (w) { return w.days; }));
      for (var wi2 = 0; wi2 < E.NW; wi2++) {
        var f = E.weeks[wi2].days / days, reg = wi2 < E.REG_WEEKS;
        E.lg.teamGGP[wi2] = Math.max(1, (reg ? ggp[wi2] : sum(ggp) * f) / nt);
        E.lg.teamSA[wi2] = Math.max(20, (reg ? sa[wi2] : sum(sa) * f) / nt);
      }
      E.lg.gFailRate = fails / n;
      // weights: marginal win probability per unit of stat at an even matchup
      E.W8 = {};
      E.CATS.forEach(function (cat, c) { E.W8[cat.k] = E.PHI0 / E.SIG[c]; });
      shoP = shoP.map(function (x) { return x / n; });
      if (E.SHO_COUNT) E.W8.SHO = E.shoGain(shoP, shoP);   // counted (shoCount): the curve's 0.66 was more than the half a win one shutout can bring
      // meeting the goalie minimum protects its categories: value a goalie start by the cats it secures (0.15 when it
      // was taken as all four goalie categories, scaled to how many it decides)
      E.lg.gMinBonus = 0.15 * E.nGMIN / 4;
    }
    E.lg.avgTeamGGP = sum(E.lg.teamGGP.slice(0, E.REG_WEEKS)) / E.REG_WEEKS;
    E.lg.avgTeamSA = sum(E.lg.teamSA.slice(0, E.REG_WEEKS)) / E.REG_WEEKS;
  }

  // ---------------------------------------------------------------- season value (WAR) and money
  E.seasonTotals = function (p) { // projected 2026-27 totals in category order (ratio cats as rates)
    var gp = p.projGP, r = p.r;
    if (!r) return null;
    if (p.G) return { gp: gp, W: r.w * gp, GA: r.ga * gp, SA: r.sa * gp, SHO: r.sho * gp, GAA: r.gaa, SV: r.sv };
    var o = { gp: gp };
    SK.forEach(function (k) { o[k] = r[k] * gp; });
    o.GA2 = 2 * o.G + o.A;
    return o;
  };

  // WAR components for a set of season totals vs replacement totals
  E.warOf = function (p, tot, rep) {
    if (!tot) return null;
    var out = {}, s = 0, W = E.W8;
    if (p.G) {
      var wk = E.REG_WEEKS, nT = E.lg.avgTeamGGP * wk, saT = E.lg.avgTeamSA * wk;
      out.W = (tot.W - rep.W) * W.W;
      out.SHO = (tot.SHO - rep.SHO) * W.SHO;
      out.GAA = (rep.GAA - tot.GAA) * (tot.gp / nT) * wk * W.GAA;
      out.SV = (tot.SV - rep.SV) * (tot.SA / saT) * wk * W.SV;
    } else {
      E.CATS.forEach(function (cat) { if (cat.grp === 'S') out[cat.k] = (tot[cat.k] - rep[cat.k]) * W[cat.k]; });
    }
    Object.keys(out).forEach(function (k) { s += out[k]; });
    out.total = s;
    return out;
  };

  function avgTotals(list, isG) {
    var o = isG ? { gp: 0, W: 0, GA: 0, SA: 0, SHO: 0 } : { gp: 0, GA2: 0 };
    if (!isG) SK.forEach(function (k) { o[k] = 0; });
    list.forEach(function (p) { var t = E.seasonTotals(p); Object.keys(o).forEach(function (k) { o[k] += t[k] || 0; }); });
    Object.keys(o).forEach(function (k) { o[k] /= Math.max(1, list.length); });
    if (isG) { o.GAA = o.GA / Math.max(1, o.gp); o.SV = 1 - o.GA / Math.max(1, o.SA); }
    return o;
  }

  function computeValues() {
    var zero = { gp: 0, W: 0, SHO: 0, GAA: E.lg.gaa, SV: E.lg.sv, GA2: 0 };
    SK.forEach(function (k) { zero[k] = 0; });
    var nT = E.teams.length, L = E.RULES.lineup;
    // rank each slot by raw value vs zero, replacement = the next ~2 per team past the starter cutoff
    E.repl = {};
    ['F', 'D', 'G'].forEach(function (slot) {
      var list = E.P.filter(function (p) { return p.r && p.slot === slot; });
      list.forEach(function (p) { p._raw = E.warOf(p, E.seasonTotals(p), zero).total; });
      list.sort(function (a, b) { return b._raw - a._raw; });
      var start = nT * L[slot], cnt = slot === 'G' ? nT : nT * 2;
      var pool = list.slice(start, start + cnt);
      E.repl[slot] = avgTotals(pool, slot === 'G');
      E.repl[slot].n = pool.length; E.repl[slot].cut = start;
      // the replacement's season measured against nothing (production, not value above replacement): E.ageWar
      E.repl[slot].val = E.warOf({ G: slot === 'G' }, E.repl[slot], zero).total;
    });
    E.P.forEach(function (p) {
      p.war = p.r ? E.warOf(p, E.seasonTotals(p), E.repl[p.slot]) : null;
      p.WAR = p.war ? p.war.total : 0;
    });
    // $ per WAR from market contracts (BID / RFA1 / FA / ELC1) on league rosters
    var spent = 0, wins = 0, minS = E.RULES.minSalary;
    E.P.forEach(function (p) {
      if (!p.gm || p.ct === 'MNR') return;
      spent += Math.max(0, p.sal26 - minS);
      wins += Math.max(0, p.WAR);
    });
    E.dollarPerWAR = spent / Math.max(1, wins);
    E.P.forEach(function (p) {
      p.mkt = minS + Math.max(0, p.WAR) * E.dollarPerWAR;
      p.surplus = p.gm || p.ct !== 'FA' ? p.mkt - p.sal26 : p.mkt - minS;
    });
    // position ranks & percentiles
    ['F', 'D', 'G'].forEach(function (slot) {
      var list = E.P.filter(function (p) { return p.slot === slot && p.r; }).sort(function (a, b) { return b.WAR - a.WAR; });
      list.forEach(function (p, i) { p.posRank = i + 1; });
    });
    E.P.forEach(function (p) { delete p._raw; });
  }

  // ---------------------------------------------------------------- aging, prospects, dynasty value
  // WAR multiplier by age relative to peak = 1 (heuristic curves from public aging studies; see Rules & Methods)
  var AGE = {
    F: { 18: .30, 19: .42, 20: .56, 21: .70, 22: .82, 23: .91, 24: .97, 25: 1, 26: 1, 27: 1, 28: .98, 29: .95, 30: .91, 31: .86, 32: .80, 33: .73, 34: .65, 35: .56, 36: .47, 37: .38, 38: .30, 39: .22, 40: .15 },
    D: { 18: .25, 19: .35, 20: .47, 21: .60, 22: .72, 23: .82, 24: .90, 25: .96, 26: 1, 27: 1, 28: 1, 29: 1, 30: .96, 31: .91, 32: .85, 33: .78, 34: .70, 35: .61, 36: .52, 37: .42, 38: .33, 39: .25, 40: .18 },
    G: { 18: .15, 19: .22, 20: .32, 21: .43, 22: .55, 23: .67, 24: .78, 25: .87, 26: .94, 27: 1, 28: 1, 29: 1, 30: 1, 31: 1, 32: .95, 33: .89, 34: .82, 35: .74, 36: .65, 37: .55, 38: .45, 39: .35, 40: .25 }
  };
  E.AGE = AGE;
  E.ageMult = function (slot, age) {
    var t = AGE[slot], a = Math.max(18, Math.min(40, age)), lo = Math.floor(a), hi = Math.min(40, lo + 1), f = a - lo;
    return t[lo] * (1 - f) + t[hi] * f;
  };
  // probability a prospect becomes an NHL regular (200+ NHL games; goalies 100+) by draft slot: measured on every pick
  // of the 2005-2016 drafts, NHL games through 2025-26 (tools/research/draft_slot.py, 2,551 picks). Undrafted: 8%
  // (an assumption; the drafts can't measure it). The old table (public draft-success rates) had picks 21-32 at 58%
  // (44% made it).
  E.pNHL = function (ov) {
    if (!ov) return 0.08;
    if (ov <= 3) return 0.97; if (ov <= 10) return 0.88; if (ov <= 20) return 0.70; if (ov <= 32) return 0.48;
    if (ov <= 64) return 0.36; if (ov <= 96) return 0.22; if (ov <= 128) return 0.17; return 0.11;
  };
  // leagues the NHL's player pages now call by a new name: Sweden's junior series are U20/U18 from 2025-26 (J20 Nationell
  // is U20 Nationell, J18 Region is U18 Region). Here and not only in the build's alias table, so re-scoring older nights
  // (tools/prospect_radar.js --backfill) counts their lines too. Until 2026-12-18 those lines had no factor and were left
  // out (second data audit): 10 rostered prospects' Swedish junior seasons were missing
  E.NHLE_RENAMED = { 'U20 Nationell': 'J20 Nationell', 'U18 Region': 'J18 Region' };
  E.nhleFactor = function (lg) {
    var N = (DP.prospects && DP.prospects.nhle) || {}, A = (DP.prospects && DP.prospects.nhleAlias) || {};
    if (!lg) return null;
    if (E.NHLE_RENAMED[lg]) lg = E.NHLE_RENAMED[lg];
    if (N[lg] !== undefined) return N[lg];
    if (A[lg] && N[A[lg]] !== undefined) return N[A[lg]];
    return null;
  };
  // best recent NHLe line (points per 82 NHL games) from a career array [season, lg, team, gp, g, a, pts, pim]
  E.nhle = function (car, dob) {
    if (!car || !car.length) return null;
    var best = null;
    car.forEach(function (s) {
      if (Math.floor(s[0] / 10000) < E.Y0 - 3) return;   // this season and the three before it
      var f = E.nhleFactor(s[1]);
      if (f === null || f === undefined || s[3] < 8) return;
      var pace = s[6] / s[3] * f * 82;
      var age = dob ? ageOn(dob, String(Math.floor(s[0] / 10000)) + '-12-31') : null;
      var cand = { season: s[0], lg: s[1], team: s[2], gp: s[3], pts: s[6], pace: pace, age: age, f: f };
      // prefer the most recent season, weighted by games
      if (!best || s[0] > best.season || (s[0] === best.season && s[3] > best.gp)) best = cand;
    });
    return best;
  };

  // Scoring evidence across seasons, so the ranking moves with games played instead of jumping when a new season
  // starts: every line in a league with an NHL-equivalency factor from this season and last, each season as
  // age-adjusted NHLe points per 82, weighted by games x recency (this season 1, last season 0.65). Older seasons
  // are left out: a 16-year-old's numbers say little about him at 19.
  E.NHLE_W = [1, 0.65];
  // Checked on the 2005-2016 drafts (tools/research/nhle_backtest.js: every skater pick run through this model as of the
  // end of his first and second season after the draft, against what he did in the NHL). The prior weight, the age
  // multipliers and the NHL-pace growth below are the fitted values; the old ones (48 games, +0.5 a year under 22 capped
  // at 3.3, NHL lines +0.12 a year under 25) put the prospects' expected peak WAR 13-37% low in total, and teenagers
  // already in the NHL about 10% high in scoring and 35-40% high in value.
  E.NHLE_K = 96;   // the draft-slot prior counts as this many weighted games (a full junior season ~ 40% evidence)
  E.NHLE_NHL_W = 2;  // an NHL game is worth two games elsewhere as evidence (no translation needed)
  E.NHLE_AGE = { slope: 0.6, cap: 4, nhlSlope: 0.08, nhlCap: 2 };  // age multiplier: + slope per year under 22 (NHL lines: under 25)
  E.nhleBlend = function (car, dob, fallbackAge) {
    if (!car || !car.length) return null;
    var cur = Math.floor(DP.meta.seasonId / 10000), by = {}, n = 0, sumPeak = 0;
    car.forEach(function (s) {
      var back = cur - Math.floor(s[0] / 10000), f = E.nhleFactor(s[1]);
      if (back < 0 || back >= E.NHLE_W.length || f === null || f === undefined || !(s[3] > 0)) return;
      var age = dob ? ageOn(dob, String(Math.floor(s[0] / 10000)) + '-12-31') : (fallbackAge || 20) - 0.7 - back;
      var nhl = s[1] === 'NHL', pace = s[6] / s[3] * f * 82;
      // age adjustment: steep for junior / college / European lines, gentle for NHL production (same curve as the
      // NHL-pace term below)
      var A = E.NHLE_AGE, mult = nhl ? Math.min(A.nhlCap, 1 + A.nhlSlope * Math.max(0, 25 - age)) : Math.min(A.cap, 1 + A.slope * Math.max(0, 22 - age));
      var w = E.NHLE_W[back] * s[3] * (nhl ? E.NHLE_NHL_W : 1);
      n += w; sumPeak += w * pace * mult;
      var o = by[back] || (by[back] = { back: back, season: s[0], gp: 0, np: 0, pts: 0, lg: s[1], lgGp: 0, team: s[2], age: age, w: 0, wp: 0 });
      o.gp += s[3]; o.np += s[6] * f; o.pts += s[6]; o.w += w; o.wp += w * pace * mult;
      if (s[3] > o.lgGp) { o.lgGp = s[3]; o.lg = s[1]; o.team = s[2]; }
    });
    if (!n) return null;
    var seasons = Object.keys(by).sort().map(function (k) { var o = by[k]; return { back: o.back, season: o.season, lg: o.lg, team: o.team, gp: o.gp, pts: o.pts, pace: o.np / o.gp * 82, age: o.age, peak: o.wp / o.w }; });
    return { n: n, peak: sumPeak / n, seasons: seasons };
  };
  // approximate league-average save percentages (model inputs) used to read a goalie prospect's numbers
  E.G_BASE = { NHL: 0.900, AHL: 0.905, NCAA: 0.910, KHL: 0.922, SHL: 0.905, Liiga: 0.905, HockeyAllsvenskan: 0.908, VHL: 0.925, MHL: 0.925, OHL: 0.895, WHL: 0.900, QMJHL: 0.895, USHL: 0.900, ECHL: 0.905, Czechia: 0.915, NL: 0.915 };
  // a league's base, by its name or the name it goes by (old pages: Hockey East, WCHA, CCHA ... = NCAA; Sweden = SHL)
  E.gBase = function (lg) {
    if (E.G_BASE[lg]) return E.G_BASE[lg];
    var a = ((DP.prospects && DP.prospects.nhleAlias) || {})[lg];
    return a ? E.G_BASE[a === 'Allsvenskan' ? 'HockeyAllsvenskan' : a] : undefined;
  };
  // pro: the share of those games played in a men's pro league
  E.G_PRO = { NHL: 1, AHL: 1, ECHL: 1, KHL: 1, VHL: 1, SHL: 1, Liiga: 1, HockeyAllsvenskan: 1, Czechia: 1, NL: 1 };
  E.goalieForm = function (car) {
    var cur = Math.floor(DP.meta.seasonId / 10000), num = 0, den = 0, games = 0, all = 0, pro = 0;
    var A = (DP.prospects && DP.prospects.nhleAlias) || {};
    (car || []).forEach(function (s) {
      var back = cur - Math.floor(s[0] / 10000), base = E.gBase(s[1]);
      if (back < 0 || back >= E.NHLE_W.length || !base || !(s[3] >= 3) || !(s[6] > 0.5)) return;
      var w = E.NHLE_W[back] * s[3], nm = E.G_BASE[s[1]] ? s[1] : (A[s[1]] === 'Allsvenskan' ? 'HockeyAllsvenskan' : A[s[1]]);
      num += w * Math.max(-1.5, Math.min(1.5, (s[6] - base) / 0.010)); den += w; games += w;
      all += s[3]; if (E.G_PRO[nm]) pro += s[3];
    });
    return den ? { score: num / den, rel: Math.min(1, games / 40), games: games, pro: all ? pro / all : 0 } : null;
  };

  function fitPtsToWar() { // WAR per 82 GP as a linear function of points per 82, by slot (current NHL skaters)
    var fit = {};
    ['F', 'D'].forEach(function (slot) {
      var xs = [], ys = [];
      E.P.forEach(function (p) {
        if (p.slot !== slot || !p.r || p.projGP < 40) return;
        xs.push((p.r.G + p.r.A) * 82); ys.push(p.WAR / p.projGP * 82);
      });
      var n = xs.length, mx = sum(xs) / n, my = sum(ys) / n, sxy = 0, sxx = 0;
      for (var i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) * (xs[i] - mx); }
      var b = sxy / sxx; fit[slot] = { a: my - b * mx, b: b, n: n };
    });
    E.ptsWar = fit;
  }

  // peak scoring of a pick who becomes an NHL regular, by draft slot: points per 82 at peak ages (forwards 24-28,
  // defensemen 25-29), each season scaled to today's league scoring rate, the mean over the regulars of the 2005-2019
  // drafts (tools/research/draft_slot.py; the 2017-19 classes add the seasons they have played at those ages).
  // Defensemen have their own table: their scoring falls off much less with draft slot (the old prior, forwards x 0.6,
  // put a top-ten defenseman at 37-54 and a 3rd-rounder at 20; they scored about 41 and 25). Undrafted players use the
  // late-pick values.
  E.slotPriorPts = function (ov, slot) {
    if (slot === 'D') return !ov ? 23 : ov <= 10 ? 41 : ov <= 32 ? 32 : ov <= 64 ? 28 : ov <= 128 ? 25 : 23;
    return !ov ? 36 : ov <= 1 ? 95 : ov <= 3 ? 70 : ov <= 5 ? 62 : ov <= 10 ? 55 : ov <= 20 ? 49 : ov <= 32 ? 44 : ov <= 64 ? 38 : 36;
  };
  // spread of that peak (log sd of points per 82 among the regulars, same drafts): 0.30 for the top three picks, 0.40
  // for picks 4-5, about 0.48 after; 0.22 once he has 82 NHL games. A wider spread raises a long shot's expected WAR
  // (only upside counts). Scoring evidence sharpens the estimate less than it seems: one or two seasons after the
  // draft the regulars' actual peak still missed the model's by a log sd of 0.45-0.46 (0.50 on the slot alone), so the
  // spread doesn't narrow with it. On the 2005-2016 drafts, expected peak WAR per pick by slot band (realized: busts 0)
  // is off by a picks-weighted squared error of 95 with this prior, 362 with the old one (which had top-five picks
  // 40-160% too high and every pick after 32 too low).
  E.prosSig = function (ov, n, cgp) {
    if ((cgp || 0) >= 82) return 0.22;
    return !ov || ov > 5 ? 0.48 : ov <= 3 ? 0.30 : 0.40;
  };
  // a regular's WAR at his peak counts the games he plays: at peak ages the regulars of those drafts played 92% of
  // what a full season at their scoring rate would give (injuries, scratches, a season in the minors)
  E.PROS_GP = 0.92;
  // E[max(0, a + b*X)] for X lognormal with mean m and log-sd sig (13-point quadrature)
  var QZ = [-3, -2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3];
  var QW = QZ.map(function (z) { return Math.exp(-z * z / 2); }), QS = QW.reduce(function (a, b) { return a + b; }, 0);
  E.expWarFromPts = function (fit, m, sig) {
    if (!(m > 0)) return 0;
    var s = 0;
    for (var i = 0; i < QZ.length; i++) s += QW[i] * Math.max(0, fit.a + fit.b * m * Math.exp(sig * QZ[i] - sig * sig / 2));
    return s / QS;
  };
  // chance of an NHL career (200+ NHL games; goalies 100+). Skaters, measured on the 2005-2016 drafts as the model saw
  // each pick after each of his first six seasons after the draft (13,146 looks at 2,286 skaters still under 200 games;
  // tools/research/career_age.js): q = base + lift x (rest), then + (rest of q) x (1 - e^(-g/tau)) for g NHL games so far,
  // where past age 21 (on Jan 1 of the season) the base falls 0.46 in log-odds a year, the lift fades e^(-0.35/yr) and
  // tau grows e^(0.25/yr): the same games say less about a 23-year-old than a 20-year-old. Log-likelihood 4952 -> 4670
  // (fit on even draft years, tested on odd and back: 4674). The old fit (lift 0.3 over 10 games, tau 110, no age) had
  // 23-year-olds with NHL games at 61% (40% made it) and 23-year-olds without any at 8% (3%). Goalies keep the old
  // games form (e^(-g/30): 86% at 40 games and 96% at 82 measured) and, since 2026-12-12, an age term of their own:
  // past 20 the base falls 0.55 in log-odds a year (tools/research/goalie_age.js: the 2005-2016 goalie picks after each
  // of their first six seasons, 1,544 looks; log-likelihood -684.7 -> -592.1 fit on even draft years and tested on odd
  // and back). Without it 22-24-year-olds with no NHL games were at 25-29% and 6-10% made it; with NHL games 66-72%
  // and 46-59% made it.
  // base: the rate to start from instead of the slot's (E.evidenceOdds / E.goalieOdds when he has league play to read).
  // age: his age on Jan 1 of the season (leave it out for none of the age terms).
  E.CAREER = { lift: 0.08, ramp: 1, tauS: 60, age0: 21, ageBase: 0.46, ageLift: 0.35, ageTau: 0.25, liftG: 0.3, rampG: 10, tauG: 30, ageG0: 20, ageBaseG: 0.55 };
  E.careerOdds = function (ov, cgp, goalie, base, age) {
    var C = E.CAREER, pr = base === undefined || base === null ? (goalie ? E.pNHLG(ov) : E.pNHL(ov)) : base, g = Math.max(0, cgp || 0);
    var ex = age ? Math.max(0, age - (goalie ? C.ageG0 : C.age0)) : 0;
    if (ex && pr > 0 && pr < 1) pr = 1 / (1 + Math.exp(-(Math.log(pr / (1 - pr)) - (goalie ? C.ageBaseG : C.ageBase) * ex)));
    if (!g) return pr;
    var q = pr + (goalie ? C.liftG : C.lift * Math.exp(-C.ageLift * ex)) * (1 - pr) * Math.min(1, g / (goalie ? C.rampG : C.ramp));
    return q + (1 - q) * (1 - Math.exp(-g / (goalie ? C.tauG : C.tauS * Math.exp(C.ageTau * ex))));
  };
  // a prospect's age on Jan 1 of the season (what E.careerOdds was measured with); Fantrax's age is as of mid-September
  E.prosAge = function (p) {
    if (p.dob) return ageOn(p.dob, (Math.floor(DP.meta.seasonId / 10000) + 1) + '-01-01');
    return (p.age || 20) + 0.3;
  };
  // Scoring evidence also says who makes it. On the 2005-2016 drafts, within the same slot range a prospect scoring well
  // above his slot's norm made the NHL far more often (picks 33-64, two seasons after the draft: the bottom third by
  // scoring 16%, the top third 58%; rounds 3-4: 7% and 35%). Fitted on every skater pick at both points (log-likelihood
  // -2122 -> -1973): logit P = logit(slot rate) + w x (a + b x ln(evidence peak / slot prior)), w = n / (n + NHLE_K)
  // (the evidence's weight), the evidence peak floored at 3 points per 82. NHL games then raise it as before.
  E.EV_ODDS = { a: 1.15, b: 3.25, floor: 3 };
  E.evidenceOdds = function (ov, bl, prior) {
    var pr = E.pNHL(ov);
    if (!bl || !(bl.n > 0) || !(prior > 0)) return pr;
    var w = bl.n / (bl.n + E.NHLE_K), x = Math.log(Math.max(E.EV_ODDS.floor, bl.peak) / prior);
    return 1 / (1 + Math.exp(-(Math.log(pr / (1 - pr)) + w * (E.EV_ODDS.a + E.EV_ODDS.b * x))));
  };
  // Goalies (the 261 goalies of the 2005-2016 drafts; a career = 100+ NHL games): by slot, rounds 1-2 52% (the skater
  // table had 48-97%, and 36% for the 2nd round), 3rd 35%, 4th 18%, later 11%. His save percentage against his league's
  // usual level (E.goalieForm, one and two seasons after the draft) says who makes it: within rounds 3-4, the bottom
  // third by it made it 10% of the time, the rest about 43%. So does playing in a men's pro league at that age (those
  // goalies made it 42-58% of the time against 25-29% their save % alone gave). Fitted: logit P = logit(slot rate) +
  // rel x (a + b x score + c x pro share); log-likelihood -256.2 -> -241.3, and -249.1 on draft classes held out of the
  // fit. This replaces a +45% / -30% value bonus for the same numbers, which was a guess.
  E.pNHLG = function (ov) { return !ov ? 0.08 : ov <= 64 ? 0.52 : ov <= 96 ? 0.35 : ov <= 128 ? 0.18 : 0.11; };
  E.G_ODDS = { a: -1.0, b: 0.9, c: 1.8 };
  E.goalieOdds = function (ov, gf) {
    var pr = E.pNHLG(ov), O = E.G_ODDS;
    if (!gf) return pr;
    return 1 / (1 + Math.exp(-(Math.log(pr / (1 - pr)) + gf.rel * (O.a + O.b * gf.score + O.c * (gf.pro || 0)))));
  };
  // When a goalie prospect who makes it plays (tools/research/goalie_eta.js, 2026-12-12): the 2005-2014 goalie picks who
  // reached 100 NHL games, looked at from each age 19-23. With under 10 NHL games so far, their NHL games in each of
  // the next six seasons (82-game seasons) were 16 / 32 / 52 / 65 / 77 / 85% of their own peak workload (36.7 games a
  // season at 26-29), about the same from every starting age; with 10-49 games so far 75 / 93% and then their peak.
  // Once in the NHL young goalies didn't stop pucks worse (save % at 20-25 within .004 of their own 26-29), so the
  // share of games is the share of value. The model's goalie value (E.gPeak) is the average of the 64 goalies
  // projected for the most games, 42.5 games today, so the curve is scaled by 36.7 / their games. It replaces an
  // arrival at 23.5 and the 0.55 / 0.8 / 1 ramp times the age curve, which had teenagers playing nothing for four
  // or five seasons (measured: about 2.8 seasons' worth of a top-64 goalie over the six) and 22-23-year-olds at full
  // value two seasons out.
  // (10-49 games: the sixth season measured 0.91, held at 0.98: the two halves of the drafts gave 0.85 and 1.09.)
  E.G_ARRIVE = { none: [0.16, 0.32, 0.52, 0.65, 0.77, 0.85], some: [0.75, 0.93, 0.98, 0.98, 0.98, 0.98], peakGP: 36.7 };
  // per season (index 0 = this season, which counts only his NHL projection): share of E.gPeak (gp false) or NHL games
  E.gArrive = function (gEnd, gp) {
    var A = E.G_ARRIVE, tab = gEnd < 10 ? A.none : gEnd < 50 ? A.some : [1, 1, 1, 1, 1, 1];
    var k = gp ? A.peakGP : Math.min(1, A.peakGP / (E.gPeakGP || A.peakGP));
    return [0].concat(tab.map(function (x) { return x * k; }));
  };
  // prospect model: expected peak WAR (per season) and ETA (seasons from 2026-27)
  E.prospect = function (p) {
    // NHL games by the end of this season (games so far + the games he is expected to play from here, E.remGP): the
    // career odds were measured on season-end totals, and mid-season games so far undercount a prospect who is up
    var gEnd = Math.round((p.cgp || 0) + (p.projGP > 0 && E.remGP ? E.remGP(p) : 0));
    var ov = p.dr ? p.dr[2] : null, ageJ = E.prosAge(p), pr = E.careerOdds(ov, gEnd, p.slot === 'G', null, ageJ), age = p.age || 20;
    if (p.slot === 'G') {
      // save percentage against the league's usual level, this season and last, weighted by games (full weight at
      // ~40 games), moves his career odds (E.goalieOdds); NHL games then raise them
      var gf = E.goalieForm(p.car), pEvG = E.goalieOdds(ov, gf);
      pr = E.careerOdds(ov, gEnd, true, pEvG, ageJ);
      // arrival: the first season he is expected to play half his peak workload (E.G_ARRIVE)
      var arr = E.gArrive(gEnd), etaG = p.projGP >= 30 ? 0 : gEnd >= 50 ? 1 : gEnd >= 10 ? 1 : 3;
      var base = E.gPeak || 1.8;   // what an NHL goalie job is worth in our categories (set from the projections)
      return { peak: base * pr, peakRaw: base, eta: etaG, arr: arr, arrGP: E.gArrive(gEnd, true), p: pr, pSlot: E.pNHLG(ov), pEv: pEvG, ageJ: ageJ, gEnd: gEnd, line: null, form: gf, basis: 'draft slot + SV% vs league (goalies)' };
    }
    var line = E.nhle(p.car, p.dob), fit = E.ptsWar[p.slot] || E.ptsWar.F;
    var prior = E.slotPriorPts(ov, p.slot), peakPts = prior, basis = 'draft slot';
    var bl = E.nhleBlend(p.car, p.dob, age), pSlot = pr, pEv = E.pNHL(ov);
    if (bl) {   // games-weighted evidence, shrunk toward the draft-slot prior; it moves the career odds too
      peakPts = (bl.n * bl.peak + E.NHLE_K * prior) / (bl.n + E.NHLE_K);
      basis = 'NHLe (' + Math.round(100 * bl.n / (bl.n + E.NHLE_K)) + '%) + draft slot';
      pEv = E.evidenceOdds(ov, bl, prior);
      pr = E.careerOdds(ov, gEnd, false, pEv, ageJ);
    }
    if ((p.cgp || 0) >= 40 && p.h && p.h.length) { // already playing in the NHL: blend in the NHL scoring pace
      var last = p.h[p.h.length - 1];
      if (last[1] >= 20) {
        var nhlPace = (last[2] + last[3]) / last[1] * 82 * Math.min(E.NHLE_AGE.nhlCap, 1 + E.NHLE_AGE.nhlSlope * Math.max(0, 25 - age));
        peakPts = Math.max(peakPts, 0.5 * peakPts + 0.5 * nhlPace); basis += ' + NHL pace';
      }
    }
    // expected WAR over an uncertain outcome: peak pts ~ lognormal(mean peakPts, sigma), WAR = max(0, a + b*pts)
    var sig = E.prosSig(ov, bl ? bl.n : 0, p.cgp), peakWar = E.PROS_GP * E.expWarFromPts(fit, peakPts, sig);
    var lg = line ? line.lg : null, eta;
    if (p.projGP >= 40) eta = 0;
    else if (p.projGP >= 10 || lg === 'AHL' || lg === 'NHL') eta = 1;
    else {
      var euro = lg === 'KHL' || lg === 'SHL' || lg === 'Liiga' || lg === 'NL' || lg === 'Czechia' || lg === 'DEL';
      eta = Math.max(1, Math.round((euro ? 21 : 20.5) - age));
      if (ov && ov <= 10) eta = Math.max(1, eta - 1);
    }
    return { peak: peakWar * pr, peakRaw: peakWar, peakPts: peakPts, sig: sig, eta: eta, p: pr, pSlot: pSlot, pEv: pEv, ageJ: ageJ, gEnd: gEnd, line: line, blend: bl, prior: prior, basis: basis };
  };

  // yearly projection over the 7-season window
  // Future seasons start from this season's value per game x the games he should play. Games he misses this season (an
  // injury, a late start) carry over only in part: on ten NHL seasons (2016-17 to 2025-26) an established skater kept
  // 0.59 of a short season's shortfall in games the next season, a goalie 0.81 (tools/research/future_gp.py; carrying
  // all of it, as this season's WAR did, fit worse). His normal season (the backtest's "season before") = the larger of
  // his preseason projected games and his availability now x 84: p.avail alone is a next-few-weeks number (recent weeks
  // weigh most, games missed while day-to-day count), too low a baseline for a player hurt right now.
  // carry: the share of the shortfall that carries (default E.GP_CARRY; 0 = a normal season at this season's rates).
  E.GP_CARRY = { S: 0.59, G: 0.81 };
  // The games a skater still misses next season (the carried shortfall) are a long absence: he goes to IR, which frees
  // his roster spot (and his cap hit), and the manager adds a replacement-level player for those weeks. So they count
  // at the replacement's per-game totals, not as an empty slot against a replacement's full season (which made a
  // healthy 23-year-old top-six forward -3 WAR a season for the rest of his career after one injured year). Only the
  // part beyond his normal season is filled: the few games he usually misses, inside a locked week, still cost.
  // A goalie's shortfall is mostly a smaller role (backup), which IR does not cover: it carries at the goalie rate and
  // stays an empty slot. Only the games he lost to injury listings this season (p.ig from the build: weeks on the list
  // so far + what tonight's listing still costs) are an absence: they carry and fill like a skater's (an injured
  // starter otherwise lost most of next season: Shesterkin, 5 GP and on IR, 1.4 WAR next season vs 5.1 healthy).
  // A goalie's fill adds the replacement's wins and shutouts per game; his GAA and SV% terms are unchanged, since
  // games at the replacement's rates leave (replacement - his rate) x his own games / shots as they were.
  E.GP_FILL = { S: 1, G: 1 };
  // A skater's games in the later seasons (2026-12-24, tools/research/next_share.py: nine NHL seasons, 1,575 skaters, asked
  // after 20, 36 and 55 team games what share of the NEXT season's games they played, 0 if they left the NHL). The rule
  // above read it from p.avail and the games still projected, which answer "how many of the next games": one missed game
  // took about 5 games off each of the six later seasons, and as many off his normal season. Now:
  //  - his own games: `now` x p.avail + the rest x his share of the season so far, counted together with `k` team games
  //    at his preseason share. That share is at least `least`, and for a skater who gives more a game than a replacement
  //    at least his share of this season so far, up to `regular` (newcomers like that played 72-94% of the next season,
  //    whatever Fantrax had projected; the others 40-49%).
  //  - the games out of his roster spot, his own and the weeks he misses whole (filled as above), are `spot` for
  //    everybody: how often he plays now says nothing about them.
  // Held out by season: 2.8% less squared error on the games, 21% less on the value of the spot. Goalies keep the rule above.
  E.GP_NEXT = { now: 0.2, k: 40, regular: 0.9, least: 0.3, spot: 0.95 };
  // games his team has played in the data (its schedule up to the build's day, whatever day DP.nowOverride makes it; his own
  // count if that is higher: two teams)
  E.teamGP = function (p) {
    var built = String(DP.meta.built);
    if (!E._bd || E._bd.k !== built) E._bd = { k: built, v: E.dayIndex(new Date(built.slice(0, 16) + ':00Z').toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) };
    var d0 = E._bd.v, sched = p.nt26 && DP.nhl.sched[p.nt26], n = 0;
    if (sched) { while (n < sched.length && sched[n][0] < d0) n++; } else n = p.ytd ? E.teamGP({ nt26: Object.keys(DP.nhl.sched)[0] }) : 0;
    return Math.max(n, p.ytd ? p.ytd[0] : 0);
  };
  // his share of the later seasons' games (better: he gives more a game than a replacement); null = nothing to go by yet
  // (before the season) or a goalie
  E.nextShare = function (p, better) {
    if (p.G || !p.pre || typeof p.av !== 'number') return null;
    var N = E.GP_NEXT, T = E.teamGP(p), gp = p.ytd ? p.ytd[0] : 0;
    var a0 = Math.max(N.least, Math.min(1, (p.pre[0] || 0) / E.GP_SEASON), better && T ? Math.min(N.regular, gp / T) : 0);
    return N.now * p.avail + (1 - N.now) * (N.k * a0 + gp) / (N.k + T);
  };
  // his WAR over `own` games at this season's rates + `fill` games at the replacement's
  function warFor(p, own, fill) {
    var f = own / p.projGP, tot = E.seasonTotals(p), t2 = {}, rep = E.repl[p.slot];
    Object.keys(tot).forEach(function (k) { t2[k] = k === 'GAA' || k === 'SV' ? tot[k] : tot[k] * f; });
    fill *= E.GP_FILL[p.G ? 'G' : 'S'];
    if (fill > 0 && rep && rep.gp > 0) E.CATS.forEach(function (cat) {
      if (p.G ? cat.k === 'W' || cat.k === 'SHO' : cat.grp === 'S' && typeof t2[cat.k] === 'number') t2[cat.k] += rep[cat.k] / rep.gp * fill;
    });
    var w = E.warOf(p, t2, rep);
    return w ? w.total : p.WAR;
  }
  // a later season of a skater in games: { own, fill, part }, part = his own share of the spot (the fill-in doesn't age)
  E.laterGames = function (p) {
    if (!p.r || !p.war || !(p.projGP > 0) || E.nextShare(p) === null) return null;
    var spot = E.GP_SEASON * E.GP_NEXT.spot, own = E.GP_SEASON * E.nextShare(p, warFor(p, spot, 0) > warFor(p, 0, spot));
    return { own: own, fill: Math.max(0, spot - own), part: Math.min(1, own / spot) };
  };
  E.futureWar = function (p, carry) {
    if (!p.r || !p.war || !(p.projGP > 0)) return p.WAR;
    var later = carry === undefined ? E.laterGames(p) : null;
    if (later) return warFor(p, later.own, later.fill);
    var a0 = p.pre && p.pre[0] ? Math.min(1, p.pre[0] / E.GP_SEASON) : 0;
    var gp = p.projGP, full = E.GP_SEASON * Math.max(p.avail, a0);
    if (!(full > gp)) return p.WAR;
    var short = full - gp, out = p.G ? Math.min(short, Math.max(0, p.ig || 0)) : short, role = short - out;
    var cOut = carry === undefined ? E.GP_CARRY.S : carry, cRole = carry === undefined ? E.GP_CARRY.G : carry;
    return warFor(p, gp + (1 - cOut) * out + (1 - cRole) * role, cOut * out);
  };

  // this season for the dynasty value (year 0, of which only the part still to play counts): his own games plus the
  // games he misses beyond his normal season filled at replacement level (the IR slot, as in later seasons), so a skater
  // hurt now is worth what he adds when he plays, not an empty slot all year. p.WAR (season rankings) keeps the empty slot.
  E.seasonWar = function (p) { return p.r && p.war ? E.futureWar(p, 1) : p.WAR; };
  // A later season's WAR from this season's: the age curve scales his production, in part, not only his value above
  // replacement. WAR = production - R (R = the replacement's season against nothing, E.repl[slot].val); aging only the
  // WAR kept a young player just under replacement under it however much he improved, and shrank a veteran's decline
  // to his surplus. On ten NHL seasons (tools/research/age_war.py: established skaters, value 1-3 seasons later,
  // players who left the NHL as 0) the best share of R to age with him was 0.25-0.35 (0.3 within 0.2% of the best on
  // both bases tried; 0 = aging the WAR, today's form before, 2-9% more error; 1 = all of the production, overshoots).
  // Skaters only: the goalie value has no production-vs-nothing in the same sense, so goalies keep aging the WAR.
  // part = his own share of the games (E.laterGames): the replacement who fills in for the rest stays as he is.
  E.AGE_PROD = { S: 0.3, G: 0 };
  // Goalies decline about twice as fast as the curve says (tools/research/goalie_aging.js, 2026-12-12: twenty NHL seasons,
  // 2005-06 to 2025-26, goalies with 25+ games, each season valued in our categories against that season's replacement
  // goalies; value 1-3 seasons later, 0 if he left the NHL). The decline part of the ratio (below 1) is doubled: fit on
  // the seasons before 2016-17 the best factor was 1.75 and on the rest 2, and each beat the curve as is on the other
  // half (weighted error 28.06 -> 27.86 and 35.90 -> 35.68). Established goalies of 29-30 kept 0.77 / 0.64 / 0.45 of
  // their value one, two and three seasons later where the curve said 0.99 / 0.95 / 0.89; at 35-36, 0.70 / 0.34 / 0.20
  // against 0.85 / 0.70 / 0.54. (Moving the start of the decline to 28-30 did no better held out.)
  E.G_DECLINE = 2;
  // ... and a goalie's later seasons start closer to the middle than this one does (tools/research/goalie_keep.js, 2026-12-25): 21 NHL
  // seasons, the value the site would have given him against what he gave 1 to 6 seasons later. Goalies worth 4 wins or more a season
  // gave 5.1 / 4.4 / 3.7 / 3.0 one to four seasons later where the age curve alone said 6.7 / 6.3 / 5.8 / 5.0, a 22-25-year-old after his
  // first big season like the rest; those just under a replacement gave 1.0 where it said nothing. So of what sets him apart from a goalie
  // worth `to`, `share` is left: 20% less squared error (15 to 24%), and as much less on seasons it wasn't fitted on. (goalie_aging.js
  // let a factor of its own take up the level, so it saw the shape of the curve only.) Skaters come out level without it (age_war.py).
  E.G_KEEP = { to: 3, share: 0.45 };
  // the model's value ratio from one age to another (the curve, with the goalie decline doubled)
  E.ageRatio = function (slot, from, to) {
    var r = Math.min(1.8, E.ageMult(slot, to) / Math.max(0.2, E.ageMult(slot, from)));
    return slot === 'G' && r < 1 ? Math.max(0, 1 + E.G_DECLINE * (r - 1)) : r;
  };
  E.ageWar = function (p, war, age, m0, part) {
    var ratio = Math.min(1.8, E.ageMult(p.slot, age) / Math.max(0.2, m0));
    if (p.G) war = E.G_KEEP.to + E.G_KEEP.share * (war - E.G_KEEP.to);
    if (p.G && ratio < 1) ratio = Math.max(0, 1 + E.G_DECLINE * (ratio - 1));
    var rep = E.repl && E.repl[p.slot], th = E.AGE_PROD[p.G ? 'G' : 'S'] * (rep && rep.val > 0 ? rep.val : 0) * (part === undefined ? 1 : part);
    return (war + th) * ratio - th;
  };
  // Under 20 games this season: no later seasons but a prospect's, unless he was a regular last season (`was` games). Until 2026-12-25 any
  // veteran hurt since October got 0.0 a season for good. What such players gave in the six seasons after goes by age (January 1;
  // tools/research/audit_later.py short, 235 skaters and 104 goalies with 1 to 19 games): up to `full` the normal path or more, then ever
  // less, and from `none` on next to nothing. Error 0.76 (skaters, 0.58 to 0.99) and 0.75 (goalies, 0.63 to 0.92) of counting nothing, most
  // of it from three players. The first version (full 28, none 34) came from a test that also counted players without a single game (p.r is
  // null for them: nothing, with or without this rule) and gave skaters of 28 to 33 almost three times what they gave. Old seasons don't
  // say who was hurt and who wasn't wanted, so it is one rule for both. E.SHORT = null: nothing for anybody, as before.
  // From `join` games on it grows into the path of everybody with 20: one more game used to move a value by up to 13.7. No worse for skaters
  // (error 1.00 of the hard edge, 236 regulars, and 0.99, 727 others), better for goalies without a full season before (0.96, 542 of them).
  // Skaters of 34 and up with 20 to 41 games keep the whole path: 40 of them, six with anything to lose, and Evgeni Malkin's 2022-23 alone
  // outweighs the other five (short_season.py --few; a fade for them did no better on seasons it wasn't fitted on: 0.99 to 1.02).
  E.SHORT = { gp: 20, join: 10, was: { S: 41, G: 25 }, full: 26, none: 31 };
  // (last season's games from s25: the season lines, p.h, come after the first page: tools/bundle_site.py)
  E.wasRegular = function (p) { var S = E.SHORT; return !!S && !!p.r && !!p.war && ((p.s25 || [])[0] || 0) >= S.was[p.G ? 'G' : 'S']; };
  // his NHL path: now = this season's WAR, later = the later seasons' before aging, part = his own share of the games (E.laterGames),
  // keep = the share of that path that counts from next season on; null: none (a prospect, or nobody)
  E.nhlPath = function (p) {
    var S = E.SHORT, g = p.projGP || 0, full = p.r && g >= 20, clip = function (x) { return Math.max(0, Math.min(1, x)); };
    var t = full ? 1 : S && p.r && p.war ? clip((g - S.join) / (S.gp - S.join)) : 0;   // how far he is on the way to 20 games
    var few = !full && E.wasRegular(p) ? clip((S.none - (E.prosAge(p) || 30)) / (S.none - S.full)) : 0, keep = few + (1 - few) * t;
    if (!keep) return null;
    var lg = E.laterGames(p), later = E.futureWar(p);
    if (p.G && t < 1) later = t * later + (1 - t) * E.futureWar(p, 0);   // (a goalie: his normal season, which is what the shares above were measured on)
    return { now: t ? t * E.seasonWar(p) : 0, later: later, part: lg ? lg.part : 1, keep: keep };
  };
  // the prospect model still has a say: under 25, and on an entry-level or minors deal, new to the NHL, or without a full NHL path of his own (N)
  function stillProspect(p, N) { return (p.age || 30) < 25 && (p.ct === 'MNR' || p.ct === 'ELC1' || (p.cgp || 0) < 150 || !(p.r && p.projGP >= 20 || N && N.keep === 1)); }
  E.projectYears = function (p) {
    var years = [], m0 = E.ageMult(p.slot, p.age || 25);
    var nhlNow = p.r && p.projGP >= 20, N = E.nhlPath(p);
    var pros = stillProspect(p, N) ? E.prospect(p) : null;
    for (var y = 0; y < 7; y++) {
      var age = (p.age || 25) + y, war = 0;
      if (N) war = y ? N.keep * E.ageWar(p, N.later, age, m0, N.part) : N.now;   // this season is this season: no aging (the floor of 0.2 under m0 cut it 25% past 40)
      if (pros) {
        var ramp = y < pros.eta ? 0 : Math.min(1, 0.55 + 0.25 * (y - pros.eta));
        var pw = pros.arr ? pros.peak * pros.arr[y] : pros.peak * ramp * E.ageMult(p.slot, age) / Math.max(E.ageMult(p.slot, 26), 0.5);
        war = y === 0 ? Math.max(war, nhlNow ? war : 0) : Math.max(war, pw);
      }
      years.push(war);
    }
    return { war: years, pros: pros };
  };

  // ---------------------------------------------------------------- contract rules (commissioner, 2026-09-26)
  // cap by season (index 0 = 2026-27); market $/win scales with the cap
  E.capY = function (y) { var c = DP.meta.capByYear || []; return c.length ? c[Math.max(0, Math.min(y, c.length - 1))] : E.CAP; };
  E.dpwY = function (y) { return E.dollarPerWAR * E.capY(y) / E.capY(0); };
  // age on June 30 of the offseason before season y (y = 1 -> June 30, 2027): RFA rights need age < 27
  E.ageJune30 = function (p, y) {
    if (p.dob) { var a = ageOn(p.dob, (E.Y0 + y) + '-06-30'), n = Math.floor(a); return p.dob.slice(5) === '06-30' ? Math.round(a) : n + Math.min(0.949, a - n); }   // born on June 30: 27 that day, not 26.999; born in July: "26.9", not "27.0" beside an RFA
    return (p.age || 27) - 0.21 + y;
  };
  // auction salary bands (winning bid sets the term). Each set applies from its offseason until a newer one is added
  // (commissioner: the $104M bands stay in place through at least the summer-2028 auction; no scaling)
  E.bandsFor = function (year) {
    var B = E.RULES.bands || {}, ks = Object.keys(B).map(Number).filter(function (k) { return k <= year; }).sort();
    return ks.length ? B[ks[ks.length - 1]].bands : [[1, null, 1]];
  };
  E.bands = function (y) { return E.bandsFor(E.Y0 + Math.max(0, y)); };
  E.bandTerm = function (price, y) {
    var b = E.bands(y), term = 1;
    b.forEach(function (r) { if (price >= r[0] - 1e-9) term = r[2]; });
    return term;
  };
  // a contract's price in whole cents, half a cent up, as the league's sheet and the auction room have it (c100 in pages-auctionroom.js): 1.75 x $2.9M
  // + $4M is $9.08M, not $9.075M, which the planner wrote as $9.07M (binary: 9.0749999). Done where a price is worked out (E.resignOptions, E.extPrices, E.htdPrice),
  // not where it is written, so every page and every sum has the same one
  function cents(x) { return Math.round(+(x * 100).toFixed(4)) / 100; }
  // re-sign options when a deal ends. kinds:
  //  elcUp   - ELC is up: 2y $2.5M, 3y $4.0M, 4y $5.5M, 5y $7.0M, 6y $9.0M, or 1 more ELC year at $1.75M (then UFA)
  //  rfa     - a post-ELC RFA deal is up (under 27 on June 30): 2-6 yrs at base x 1.5 (2-4) / 1.75 (5-6); base can't drop
  //  rfaInit - RFA deal of a player whose contract traces back to an auction BID (BID -> RFA1 -> ...): league sheet
  //            formula, mult x current salary + add-on by length (commissioner 2026-09-26: the constitution's premium
  //            rule only covers post-ELC players; base the formula on this past summer's sheet)
  E.initFormula = function () { var R = E.RULES; return R.initFormula || R.ext2026 || R.ext2027; };
  E.resignOptions = function (st) {
    var R = E.RULES, out = [], menu = R.elcMenu || { 2: 2.5, 3: 4, 4: 5.5, 5: 7, 6: 9 }, prem = R.rfaPrem || [1, 1.5, 1.5, 1.5, 1.75, 1.75];
    if (st.kind === 'elcUp') {
      out.push({ L: 1, price: R.elcExt || 1.75, next: 'ufa', label: '1-yr ELC extension, then UFA' });
      [2, 3, 4, 5, 6].forEach(function (L) { out.push({ L: L, price: menu[L], base: menu[L], next: 'rfa', label: L + ' yrs (post-ELC)' }); });
    } else if (st.kind === 'rfa') {
      [2, 3, 4, 5, 6].forEach(function (L) { var b = Math.max(st.base, menu[L]); out.push({ L: L, price: cents(b * prem[L - 1]), base: b, next: 'rfa', label: L + ' yrs RFA' }); });
    } else {
      var sc = E.initFormula();
      for (var L = 1; L <= 6; L++) { var pr = cents(sc.mult[L - 1] * st.sal + sc.base[L - 1]); out.push({ L: L, price: pr, base: pr, next: 'rfa', label: L + ' yr' + (L > 1 ? 's' : '') + ' RFA' }); }
    }
    return out;
  };
  // surplus of an option starting in season y: projected market value minus price, discounted, over its term (within 7 seasons)
  E.optionValue = function (p, o, y, war) {
    war = war || p.yWar; var v = 0, mn = E.RULES.minSalary;
    for (var k = 0; k < o.L; k++) { // years past 2032-33 reuse the last projected season so long deals aren't cut short
      var yy = Math.min(6, y + k);
      v += Math.pow(E.DISCOUNT, k) * (mn + Math.max(0, war[yy]) * E.dpwY(yy) - o.price);
    }
    return v;
  };

  // contract cost by year ($M): current deal, MNR -> ELC (the offseason after graduating), ELC/RFA decisions, UFA exit.
  // At each decision the model takes the option with the best surplus, or lets him walk if none is positive.
  // plan (optional, the Offseason Planner's what-if for one player) overrides the model's calls:
  //   plan.elc: years of the ELC an MNR signs after graduating (1 or 2; 0 = released instead)
  //   plan.dec[y]: at the decision in season y, re-sign for that many years (0 = let him go)
  E.costPath = function (p, war, plan) {
    plan = plan || {};
    var R = E.RULES, cost = [], status = [], dec = [], y = 0, grad = E.gradYear(p);
    var push = function (c, s) { cost.push(c); status.push(s); y++; };
    if (!p.gm) { while (y < 7) push(null, 'FA'); return { cost: cost, status: status, grad: grad, dec: dec }; }
    var st = null;
    if (p.ct === 'MNR') {
      var elcStart = grad === null ? 7 : grad + 1; // stays $0 through the season he graduates; ELC signed that offseason
      while (y < 7 && y < elcStart) push(0, 'MNR');
      var elcY = plan.elc === undefined ? (R.elcYears || 2) : plan.elc; // ELCs run 1 or 2 years, the team's choice
      if (!elcY) { while (y < 7) push(null, 'UFA'); return { cost: cost, status: status, grad: grad, dec: dec }; }
      for (var k = 0; k < elcY && y < 7; k++) push(R.elcSalary, 'ELC');
      st = { kind: 'elcUp' };
    } else {
      while (y < 7 && typeof p.cy[y] === 'number') push(p.cy[y], y === 0 ? p.ct : 'contract');
      var mark = y < 7 ? p.cy[y] : null, last = y > 0 && typeof p.cy[y - 1] === 'number' ? p.cy[y - 1] : (p.sal26 || R.minSalary);
      // the sheet's UFA mark on an ELC (the one-year extension ends in free agency) means no re-sign options
      if (p.ct === 'ELC1') st = mark === 'UFA' ? null : { kind: 'elcUp' };
      else if (mark === 'RFA') st = { kind: 'rfaInit', sal: last };  // BID / RFA1 lineage
    }
    while (y < 7) {
      if (st && st.kind !== 'elcUp' && E.ageJune30(p, y) >= (R.rfaAge || 27)) { dec.push({ y: y, kind: st.kind, pick: null, why: 'age' }); st = null; }
      if (!st) { while (y < 7) push(null, 'UFA'); break; }
      var opts = E.resignOptions(st), best = null;
      opts.forEach(function (o) { o.v = E.optionValue(p, o, y, war); if (!best || o.v > best.v) best = o; });
      var model = best && best.v > 0 ? best : null, forced = plan.dec ? plan.dec[y] : undefined;
      var pick = forced === undefined ? model : forced ? opts.filter(function (o) { return o.L === forced; })[0] || null : null;
      dec.push({ y: y, kind: st.kind, opts: opts, pick: pick, model: model });
      if (!pick) { st = null; continue; }
      for (var k2 = 0; k2 < pick.L && y < 7; k2++) push(pick.price, st.kind === 'elcUp' && pick.L === 1 ? 'ELC ext' : 'RFA ' + pick.L + 'yr');
      st = pick.next !== 'rfa' ? null : st.kind === 'rfaInit' ? { kind: 'rfaInit', sal: pick.price } : { kind: 'rfa', base: pick.base };
    }
    return { cost: cost, status: status, grad: grad, dec: dec };
  };
  // the decision a team faces when a player's current deal ends (first one in the window), with every option priced
  E.nextDecision = function (p) { return p.yDec && p.yDec.length ? p.yDec[0] : null; };

  // UFA auction price model, calibrated on the 2026 offseason auction (the BID contracts signed in 2026, E.auction.n):
  // price = $1M + k x (value over the next 3 seasons) x (league cap space at that auction / space at the 2026 auction).
  // The 2026 market paid far more per win for young players, which the 3-season value captures.
  // A new season has its own auction to fit. With fewer than two sales a team on file (E.minSales; the contract sheet without the
  // results) a line fitted to them says nothing (12 sales at $1M priced every player at $1.0M): the last auction's line goes on,
  // from that season's book (DP.meta.lastAuction, A.y = its summer), measured against that summer's space and supply as ever.
  // None on file: A.none, and E.auctionPrice has no price for anybody (docs/BUILD_NOTES.md "The change to a new season")
  E.minSales = function () { return 2 * E.teams.length; };
  E.auctionValue = function (p, y) {
    var w = p.yWar || [], v = 0;
    for (var k = 0; k < 3 && y + k < 7; k++) v += Math.pow(E.DISCOUNT, k) * Math.max(0, w[y + k] || 0);
    return v;
  };
  // what the 2026 auction priced: 2026-27 as a normal season (this season's rates over his usual games, not the games an
  // injury costs now; otherwise who is hurt this month moves every projected price) and the two seasons after it
  function value26(p) {
    var w = p.yWar || [];
    if (!w.length) return 0;
    var w0 = p.r && p.war && (p.projGP >= 20 || E.wasRegular(p)) ? E.futureWar(p, 0) : w[0];
    return Math.max(0, w0 || 0) + E.DISCOUNT * Math.max(0, w[1] || 0) + E.DISCOUNT * E.DISCOUNT * Math.max(0, w[2] || 0);
  }
  function calibrateAuction() {
    var sold = E.P.filter(function (p) { return p.gm && p.ct === 'BID' && p.c && p.c.signed === E.Y0; });
    var sv = 0, svv = 0, spent = 0;
    sold.forEach(function (p) { var v = value26(p); sv += v * (p.sal26 - 1); svv += v * v; spent += p.sal26; });
    var k = svv ? sv / svv : 0.3;
    // spread: actual price / modeled price among the 2026 sales (middle half)
    var ratios = sold.map(function (p) { return p.sal26 / (1 + k * value26(p)); }).sort(function (a, b) { return a - b; });
    var q = function (f) { return ratios.length ? ratios[Math.floor(f * (ratios.length - 1))] : 1; };
    var pay = sum(E.P.filter(function (p) { return p.gm; }).map(function (p) { return p.sal26; }));
    var faCt = sum(E.P.filter(function (p) { return p.gm && p.ct === 'FA'; }).map(function (p) { return p.sal26; }));
    var space26 = E.teams.length * E.capY(0) - (pay - spent - faCt);
    // supply: value of what was on the market (sold players + everyone still unowned)
    var unowned = function (y) { return sum(E.P.filter(function (p) { return !p.gm && p.r; }).map(function (p) { return E.auctionValue(p, y); })); };
    var supply26 = sum(sold.map(value26)) + sum(E.P.filter(function (p) { return !p.gm && p.r; }).map(value26));
    // 2027: rostered players whose rights end entering 2027-28 (contract up, released or aged out) + the unowned pool
    var hit27 = E.P.filter(function (p) { return p.gm && p.yStatus && p.yStatus[1] === 'UFA'; });
    var supply27 = sum(hit27.map(function (p) { return E.auctionValue(p, 1); })) + unowned(1);
    var sp = E.leagueSpace(1), A = { n: sold.length, spent: spent, k: k, space26: space26, lo: q(0.25), hi: q(0.75), lo10: q(0.1), hi90: q(0.9), supply26: supply26, y: E.Y0 };
    if (sold.length < E.minSales() || !(k > 0)) A = Object.assign({}, (DP.meta || {}).lastAuction || { none: true, n: 0 });
    A.sold = sold.length; A.space27 = sp.total; A.spaceByTeam27 = sp.byTeam; A.supply27 = supply27; A.n27 = hit27.length;
    if (!A.none) { A.scaleRaw = (sp.total / Math.max(1, A.space26)) / (supply27 / Math.max(1, A.supply26)); A.scale27 = Math.max(0.6, Math.min(2, A.scaleRaw)); }
    E.auction = A;
  }
  // projected league cap space entering the auction before season y (committed + modeled ELC/RFA costs)
  E.leagueSpace = function (y) {
    var out = {}, tot = 0;
    E.teams.forEach(function (t) {
      var c = sum(E.rosters[t].map(function (p) { return p.yCost && typeof p.yCost[y] === 'number' ? p.yCost[y] : 0; }));
      // dead cap and the commissioner's penalties count, and traded cap moves the line, as on the Offseason Planner
      // (the War Room's budgets left them out: three teams' 2027-28 budgets ran $1.25M-$3.3M high. HQ usability test)
      var dead = sum(E.penaltiesOf(t).map(function (d) { return d.amt[y] || 0; }));
      out[t] = E.capOf(t, y) - c - dead; tot += Math.max(0, out[t]);
    });
    return { byTeam: out, total: tot };
  };
  // hometown discount (the league's rule, as Fantrax keeps the rosters): the team that had him on its roster
  // continuously from the trade deadline until he became a free agent pays (1 - htdPct) of its winning bid; the bid still
  // sets the term. A player still on that roster has it. One released when his contract ran out (dropped once the fantasy
  // season was over, E.htdFreeAgency) keeps it for the team that released him. A trade, a claim, or a drop and re-add after
  // the deadline ends it, and so does a cut before the season was over. Without a deadline date in the settings, today's
  // owner is assumed eligible.
  E.htdFreeAgency = function () {
    var fa = E.RULES.htdFreeAgency;
    if (fa && /^\d{4}-\d{2}-\d{2}/.test(fa)) return String(fa).slice(0, 10);
    var w = E.weeks && E.weeks[E.weeks.length - 1];
    if (!w || !w.start) return null;
    // the day after the fantasy season's last day
    return new Date(Date.parse(w.start + 'T12:00:00Z') + (w.days || 7) * 864e5).toISOString().slice(0, 10);
  };
  // the trade a logged move belongs to: the same asset between the same teams within four days (as the build matches them),
  // or null (a waiver claim, a trade whose other side hasn't shown up yet)
  E.tradeOf = function (m) {
    if ((m.type !== 'move' && m.type !== 'pick' && m.type !== 'cap') || !m.from || !m.to) return null;
    return ((DP.league && DP.league.trades) || []).filter(function (tr) {
      return Math.abs(Date.parse(tr.date) - Date.parse(m.d)) <= 4 * 864e5 && tr.moves.some(function (x) {
        return x.from === m.from && x.to === m.to && (m.type === 'cap' ? x.kind === 'cap' && Math.abs(x.amt - m.amt / 1e6) < 0.0005 : m.type === 'pick' ? x.kind === 'pick' && x.year === m.year && x.round === m.round && x.orig === m.orig : x.kind === 'player' && x.id === m.id);
      });
    })[0] || null;
  };
  // how many trades each team made this season (the nightly log's moves: a trade counts once, whatever nights its parts were
  // seen on, and two trades on one night are two)
  E.tradeCount = function () {
    var by = {}, out = {};
    ((DP.league && DP.league.moves) || []).forEach(function (m) {
      if (m.type !== 'move' && m.type !== 'pick' && m.type !== 'cap') return;
      var tr = E.tradeOf(m), k = tr ? 'trade ' + ((DP.league.trades || []).indexOf(tr)) : 'day ' + m.d;
      [m.from, m.to].forEach(function (t) { if (t) (by[t] = by[t] || {})[k] = 1; });
    });
    Object.keys(by).forEach(function (t) { out[t] = Object.keys(by[t]).length; });
    return out;
  };
  var DLDAY = { k: null, v: null };   // the trade deadline's Eastern date (E.htdInfo)
  // the team with a player's hometown discount, and whether a gap in the roster record leaves it unconfirmed: a move first
  // seen after nights without a Fantrax snapshot (no key, an outage) carries `since`, the last good snapshot's date; one
  // whose window [since, seen] holds the deadline may have come before it or after, so it is counted as before (the
  // holder keeps the discount) and the answer is marked unconfirmed for the commissioner to check in Fantrax
  E.htdInfo = function (p) {
    var dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null;
    if (!dl || isNaN(dl)) return { t: p.gm || null, unsure: false };
    // trades in the Fantrax trade export carry the league's (Eastern) date, so the deadline's day is its Eastern date
    // (11:59 PM ET Jan 29 is already Jan 30 in UTC: a trade dated Jan 30 was counted as before the deadline). The
    // moves log is dated by its UTC fetch, the night's run landing after midnight UTC, so anything logged up to the
    // day after the deadline's UTC date is still counted as before it
    if (DLDAY.k !== +dl) DLDAY = { k: +dl, v: dl.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) };   // asked once per player: kept
    var day = DLDAY.v, after = new Date(dl.getTime() + 864e5).toISOString().slice(0, 10);
    // entries logged since Dec 2026 also carry the times of the snapshot before (prev) and the one that showed them
    // (seen): the change happened in between, so it was plainly before the deadline, plainly after it, or can't be told
    // ('maybe': the window takes in the deadline, as the first run after it always does, and a gap of nights with no
    // snapshot can make it days long). Trades are closed from the deadline until the fantasy season is over, so a
    // trade in such a window came before it unless the window runs into the offseason
    var fa = E.htdFreeAgency(), reopen = fa ? Date.parse(fa + 'T12:00:00Z') : Infinity, unsure = false;
    var place = function (x, trade) {
      var a = Date.parse(x.prev), b = Date.parse(x.seen);
      if (isNaN(a) || isNaN(b)) return null;
      return b <= dl.getTime() ? 'before' : a >= dl.getTime() ? 'after' : trade && b < reopen ? 'before' : 'maybe';
    };
    var tw = (DP.league.trades || []).filter(function (t) { return t.moves.some(function (m) { return m.id === p.id; }); })
      .map(function (t) { return { t: t, w: place(t, true) || (t.date > day ? 'after' : 'before') }; });
    if (tw.some(function (x) { return x.w === 'after'; })) return { t: null, unsure: false };
    if (tw.some(function (x) { return x.w === 'maybe'; })) unsure = true;
    // a team-to-team move the log saw is a trade's other half when that trade is on file (E.tradeOf): the trade's own time
    // counts, placed above. A move seen a night later than the rest of its trade read as made after the deadline
    var mv = (DP.league.moves || []).filter(function (m) {
      if (m.id !== p.id || (m.type !== 'move' && m.type !== 'add' && m.type !== 'drop')) return false;
      if (m.type === 'move' && E.tradeOf(m)) return false;
      var w = place(m, false);
      if (w === 'maybe') unsure = true;
      return w ? w === 'after' : m.d > after;
    });
    var res = function (t) { return { t: t, unsure: !!t && unsure }; };
    if (mv.some(function (m) { return m.type === 'move' || m.type === 'add'; })) return res(null);
    if (p.gm) return res(mv.length ? null : p.gm);
    // a free agent now: the team that let him go when his contract ran out, if it had him since the deadline
    if (mv.length !== 1) return res(null);
    return res(fa && mv[0].d >= fa && mv[0].from ? mv[0].from : null);
  };
  E.htdTeam = function (p) { return E.htdInfo(p).t; };
  E.htdUnsure = function (p) { return E.htdInfo(p).unsure; };
  E.deadlineText = function () {
    var d = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null;
    return !d || isNaN(d) ? null : DP.U && DP.U.leagueTime ? DP.U.leagueTime(d, { month: 'short', day: 'numeric', year: 'numeric' }) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';
  };
  // the end of the season: the last day of the last week (the final), 11:59 PM ET (April, so EDT)
  E.seasonEnd = function () {
    var w = E.weeks && E.weeks[E.weeks.length - 1]; return w && w.end ? new Date(w.end + 'T23:59:59-04:00') : null;
  };
  E.seasonOver = function () { var e = E.seasonEnd(); return !!e && E.now() > e; };
  // trades closed: after the deadline until the season is over (the offseason reopens them). It used to stop at the
  // last lineup lock (Apr 5), so finals week read as open (fifth HQ usability test)
  E.tradesClosed = function () {
    var d = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, end = E.seasonEnd();
    return !!(d && !isNaN(d) && E.now() > d && (!end || E.now() <= end));
  };
  // a deal made now can only help from next season on: trades are closed until this one is over, or it is over already.
  // Trade values then leave this season out (E.tradeL: the lens with this season's weight at zero)
  E.nextOnly = function () { return E.tradesClosed() || E.seasonOver(); };
  // A season whose auction is still to come: most lineups have places nobody is signed for, so its odds, its projected standings
  // and a power ranking say who has the most players under contract, not who is good (a made-up September with last season's
  // deals run out: four teams above 99% to make the playoffs. 2026-12-23). -> { y, have, need, by: {team: its places filled} } or null. have = the
  // places of the league's lineups (12F/6D/2G a team) with a salary signed for that season; MNR players don't count. Under
  // E.AUCTION_FULL of them the auction hasn't happened. y = 0: this season, until its first lineups lock (then the rosters are
  // what they are); y = 1: the next, once this one is over
  E.AUCTION_FULL = 0.9;
  E.auctionDue = function (y) {
    y = y || 0; if (y ? !E.YEARS[y] || !E.seasonOver() : E.openFrom() > 0) return null;
    var M = E._due && E._due.v === E.version ? E._due : (E._due = { v: E.version }); if (M[y] !== undefined) return M[y];
    var L = E.RULES.lineup, by = {}, have = 0, one = L.F + L.D + L.G, need = E.teams.length * one;
    E.teams.forEach(function (t) {
      var n = { F: 0, D: 0, G: 0 }; (E.rosters[t] || []).forEach(function (p) { if (p.ct !== 'MNR' && typeof p.cy[y] === 'number') n[p.G ? 'G' : p.D ? 'D' : 'F']++; });
      have += by[t] = Math.min(n.F, L.F) + Math.min(n.D, L.D) + Math.min(n.G, L.G);
    });
    return (M[y] = have < E.AUCTION_FULL * need ? { y: y, have: have, need: need, one: one, by: by } : null);
  };
  E.tradeL = function (L) { L = L || E.LENS_MODEL; return L.now && E.nextOnly() ? Object.assign({}, L, { now: 0 }) : L; };
  E.htdPrice = function (bid) { return cents(bid * (1 - (E.RULES.htdPct || 0))); };
  // projected price at the 2027 auction (y = 1), or what he'd have gone for in the 2026 auction (y = 0)
  E.auctionPrice = function (p, y) {
    var A = E.auction; if (!A || A.none) return null;
    y = y === undefined ? 1 : Math.min(1, y);
    var scale = y === 0 ? 1 : A.scale27, mid = Math.max(1, 1 + A.k * E.auctionValue(p, y) * scale);
    return { mid: mid, lo: Math.max(1, mid * A.lo), hi: Math.max(1, mid * A.hi), term: E.bandTerm(mid, y), scale: scale };
  };

  // how rough an auction estimate is, in words, for the pages that show one. The same share of the price up and down at
  // every price: measured on the 2026 auction and checked on the 2025 one at that summer's own price level: a little over half of those
  // contracts landed inside the range (tools/research/auction_range.js, docs/BUILD_NOTES.md "How far off is an auction estimate?")
  E.auctionOff = function () {
    var A = E.auction, x = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }; if (A && A.none) return 'No price estimates yet: too few contracts from the ' + E.Y0 + ' auction are on file to work out a price level.'; if (!A || A.n < 20) return '';
    return (A.y && A.y !== E.Y0 ? 'Too few contracts from the ' + E.Y0 + ' auction are on file to work out its price level, so the estimates go by the ' + A.y + ' auction\'s. ' : '') + 'An estimate is a rough guide: at the ' + (A.y || E.Y0) + ' auction half the players went for ' + x(A.lo) + ' to ' + x(A.hi) + ' times their estimate, and 1 in 5 for less than ' + x(A.lo10) + ' or more than ' + x(A.hi90) + ' times. A $5M estimate means a 50-50 chance of $' + x(5 * A.lo) + 'M to $' + x(5 * A.hi) + 'M.';
  };

  // season index (0 = 2026-27) in which an MNR player reaches the career-GP threshold; null if not in the window
  E.gradYear = function (p) {
    if (p.ct !== 'MNR') return null;
    var need = p.gradThr - (p.cgp || 0);
    if (need <= 0) return 0;
    // games still to come this season, not the full-season projection: career GP already holds the games played so far
    var rem = E.remGP(p);
    if (rem >= need) return 0;
    var cum = rem, pros = p._pros || E.prospect(p);
    for (var y = 1; y < 7; y++) {
      var gpY = pros.arrGP ? pros.arrGP[y] : y < pros.eta ? 0 : (p.G ? 30 : 60) * Math.min(1, 0.6 + 0.2 * (y - pros.eta));
      if (pros.p < 0.3 && y < pros.eta + 2) gpY *= 0.5;
      cum += gpY;
      if (cum >= need) return y;
    }
    return null;
  };

  // What one player would be worth with some of his numbers changed and the rest of the league as it stands: replacement
  // level, category weights, the market and the prospect fits stay. q: a copy of his raw data; rem: share of the season
  // still to play. tools/value_why.js (why a value moved) puts an earlier night's numbers back into tonight with it.
  E.revalue = function (q, rem) {
    prepPlayer(q);
    q.war = q.r ? E.warOf(q, E.seasonTotals(q), E.repl[q.slot]) : null;
    q.WAR = q.war ? q.war.total : 0;
    return dynastyOf(q, rem === undefined ? E.remFrac() : rem).DV;
  };
  // one player's 7-season value: projection, contract path and value per season. rem = share of 2026-27 still to play.
  function dynastyOf(p, rem) {
    var pr = E.projectYears(p);
    p._pros = pr.pros;
    p.yWar = pr.war;
    var cp = E.costPath(p, pr.war);
    p.yCost = cp.cost; p.yStatus = cp.status; p.grad = cp.grad; p.yDec = cp.dec;
    var v = valueYears(p, pr.war, cp, rem);
    p.yVal = v.yVal;
    p.DV = v.dv; p.talent = v.tal; p.dSurplus = v.sur;
    p.pv = pr.pros ? pr.pros.peak : 0;
    return p;
  }
  // a season the model re-signs him for ('RFA 3yr', 'ELC ext' in E.costPath): the team can say no, so it is never worth less
  // than nothing. Not the contract type 'RFA1', this season's status of a deal already signed (it matched too until
  // 2026-12-23: 11 players' overpaid 2026-27 season counted as 0, Zegras 1.1 too high)
  var DECLINE = /^(RFA |ELC ext)/;
  E.FREE_GRAD = true;   // a graduate can be let go: his seasons after that never count below zero (valueYears)
  // the season an MNR player's ELC starts on his contract path (7 = not in the window, or he isn't an MNR player)
  E.signsAt = function (p, status) { return p.gm && p.ct === 'MNR' ? status.lastIndexOf('MNR') + 1 : 7; };
  // a 7-season WAR path -> dynasty value: each season's WAR net of the cap cost of the contract path, discounted
  function valueYears(p, war, cp, rem) {
    var d = E.DISCOUNT, lam = E.LAMBDA, minS = E.RULES.minSalary;
    var dv = 0, sur = 0, tal = 0, yVal = [];
    var pr = { war: war };
    for (var y = 0; y < 7; y++) {
      var c = cp.cost[y], w = Math.max(0, pr.war[y]), val = 0;
      if (c === null && p.gm) { yVal.push(0); continue; }           // UFA: rights end
      if (!p.gm && y > 0) { yVal.push(0); continue; }             // free agent: only this season is controllable
      if (c === null) c = minS;                                     // free agent: signable near the minimum
      var cap = Math.max(0, c - minS) / E.dpwY(y);                  // cap cost in win units (a $ buys less as the cap rises)
      val = w - lam * cap;
      if (DECLINE.test(cp.status[y]) && val < 0) val = 0;   // team simply declines the RFA
      if (cp.status[y] === 'contract' || cp.status[y] === p.ct) {  // can drop: 50% dead cap (free for FA contracts)
        val = Math.max(val, E.deadCapCounts(p) ? -lam * E.RULES.deadCapPct * c / E.dpwY(y) : 0);
      }
      yVal.push(val);
      dv += Math.pow(d, y) * val * (y === 0 ? rem : 1);   // 2026-27: only the part of the season still to play
      tal += Math.pow(d, y) * w;
      sur += Math.pow(d, y) * (w * E.dpwY(y) + minS - (c || 0));
    }
    // An MNR player's team can release him when he graduates instead of signing his ELC, so the seasons after that never
    // count below zero (44 fringe prospects sat a little under it). His contract path still has the ELC: in 2026 teams
    // signed 16 of 17 graduates, 9 of them projected below its cost, and as a group they turned out worth it
    // (docs/wip/model-changes.md, 10). E.FREE_GRAD = false: his ELC counts in full, as before.
    for (var g = E.signsAt(p, cp.status), after = 0, k = g; k < 7; k++) after += Math.pow(d, k) * yVal[k];
    if (E.FREE_GRAD && after < 0) { dv -= after; for (k = g; k < 7; k++) yVal[k] = 0; }
    return { dv: dv, tal: tal, sur: sur, yVal: yVal };
  }
  // ---------------------------------------------------------------- dynasty range: floor and ceiling
  // The same valuation run on a bad-case (10th percentile) and a good-case (90th percentile) WAR path:
  //  - NHL players: each later season's WAR (E.ageWar) + z x E.rangeSd(that WAR, season ahead, career GP), one z for
  //    every season. Calibrated on ten NHL seasons (tools/research/age_war.py, established skaters, the next three
  //    seasons' value summed with the dynasty discount): the 10th-90th band holds 79% of the real outcomes (80% wanted)
  //    in every band of projected WAR. The old band, WAR x exp(z x (0.12 + 0.05 per season)), held 47%: a season's
  //    value moves by a few WAR either way whoever the player is (the spread is about additive), and a player's misses
  //    carry from one season to the next (correlation about 0.45, so one shared z with a smaller per-season width).
  //    Players with little NHL track record get a wider band (extrapolated: the backtest has 60+ GP players only);
  //  - prospects: the prospect model's own spread. A career is a bust with chance 1 - p(NHL career); otherwise the peak
  //    scoring pace is lognormal (sigma E.prosSig: 0.28-0.48 by slot and evidence, 0.22 after 82 NHL games; goalies
  //    0.38) around the model's estimate. The
  //    10th / 90th percentile of that mixture sets the peak (a bust = no prospect value);
  //  - the contract path is re-run on each WAR path (RFA prices depend on it). Both paths move together (one z).
  var Z_LO = -1.2816, Z_HI = 1.2816;
  // width (sd, WAR) of season y ahead: (a + b x min(cap, his WAR then)) x (0.9 + grow x y) x (1 + newbie x exp(-career GP / 150));
  // the backtest's players average about 300 career GP (factor 1.08), which the fit included
  E.RANGE = { a: 1.4, b: 0.18, cap: 8, grow: 0.1, newbie: 0.6 };
  E.rangeSd = function (mid, y, cgp) {
    var R = E.RANGE;
    return (R.a + R.b * Math.min(R.cap, Math.max(0, mid))) * (0.9 + R.grow * y) * (1 + R.newbie * Math.exp(-(cgp || 0) / 150));
  };
  function invPhi(q) { var lo = -8, hi = 8; for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (E.Phi(m) < q) lo = m; else hi = m; } return (lo + hi) / 2; }
  function scenarioWar(p, z) {
    var years = [], age0 = p.age || 25, m0 = E.ageMult(p.slot, age0), nhlNow = p.r && p.projGP >= 20, cgp = p.cgp || 0, N = E.nhlPath(p);
    var pros = stillProspect(p, N) ? E.prospect(p) : null, peak = 0;
    if (pros) {
      var q = E.Phi(z), bust = 1 - pros.p;
      if (q > bust && pros.p > 0) {
        var zz = invPhi((q - bust) / pros.p);
        if (p.slot === 'G') peak = pros.peakRaw * Math.exp(0.38 * zz - 0.38 * 0.38 / 2);
        else { var fit = E.ptsWar[p.slot] || E.ptsWar.F, sg = pros.sig; peak = E.PROS_GP * Math.max(0, fit.a + fit.b * (pros.peakPts || 0) * Math.exp(sg * zz - sg * sg / 2)); }
      }
    }
    for (var y = 0; y < 7; y++) {
      var age = age0 + y, war = 0;
      if (N) { if (y) { var mid = N.keep * E.ageWar(p, N.later, age, m0, N.part); war = mid + z * E.rangeSd(mid, y, cgp) * Math.sqrt(N.keep); } else war = N.now; }
      if (pros) {
        var ramp = y < pros.eta ? 0 : Math.min(1, 0.55 + 0.25 * (y - pros.eta));
        var pw = pros.arr ? peak * pros.arr[y] : peak * ramp * E.ageMult(p.slot, age) / Math.max(E.ageMult(p.slot, 26), 0.5);
        war = y === 0 ? Math.max(war, nhlNow ? war : 0) : Math.max(war, pw);
      }
      years.push(war);
    }
    return years;
  }
  E.dvRange = function (p) {
    if (p._rng && p._rng.v === E.version) return p._rng;
    var rem = E.remFrac(), out = { v: E.version, path: {} };
    [['lo', Z_LO], ['hi', Z_HI]].forEach(function (x) { var w = scenarioWar(p, x[1]), cp = E.costPath(p, w), v = valueYears(p, w, cp, rem); out.path[x[0]] = { yWar: w, yCost: cp.cost, yStatus: cp.status, yVal: v.yVal }; out[x[0]] = v.dv; });
    out.lo = Math.min(out.lo, p.DV); out.hi = Math.max(out.hi, p.DV);   // the expected value sits inside its own range
    out.pNhl = p._pros ? p._pros.p : null;
    return (p._rng = out);
  };
  // The same floor and ceiling on a trade lens (E.dvWith's cap weight, discount and this-season weight): the bad-case and
  // good-case paths valued the way that lens values the expected one. The Trade Value Chart used to move the model
  // lens's range onto the league lens by the same difference, which kept the model's discount and cap weight in the
  // spread (eleventh data audit: Lane Hutson 40-63 where the league lens gives 37-83).
  E.dvRangeWith = function (p, L) {
    var r = E.dvRange(p), v = E.dvWith(p, L), f = function (k) { var q = Object.create(p), x = r.path[k]; q.yWar = x.yWar; q.yCost = x.yCost; q.yStatus = x.yStatus; return E.dvWith(q, L); };
    return { lo: Math.min(f('lo'), v), hi: Math.max(f('hi'), v), v: v };
  };
  // What a goalie prospect is worth if he makes it: the average value (wins above replacement, floored at 0) of the
  // 64 NHL goalies projected for the most games this season, two per team. A flat "5 WAR" used to stand here, which is
  // a top-ten starter; it rated a goalie drafted 40th about eight times a forward drafted 40th.
  function fitGoaliePeak() {
    var g = E.P.filter(function (p) { return p.G && p.r && p.projGP > 0; }).sort(function (a, b) { return b.projGP - a.projGP; }).slice(0, 64);
    E.gPeak = g.length >= 20 ? sum(g.map(function (p) { return Math.max(0, p.WAR); })) / g.length : 1.8;
    E.gPeakGP = g.length >= 20 ? sum(g.map(function (p) { return p.projGP; })) / g.length : E.G_ARRIVE.peakGP;   // their games (E.gArrive)
  }
  function computeDynasty() {
    fitPtsToWar();
    fitGoaliePeak();
    var rem = E.remFrac();
    E.P.forEach(function (p) { dynastyOf(p, rem); });
    // prospect value rank among MNR
    var m = E.P.filter(function (p) { return p.ct === 'MNR' || (!p.gm && (p.age || 30) < 22); }).sort(function (a, b) { return b.DV - a.DV; });
    m.forEach(function (p, i) { p.prRank = i + 1; });
    E._pool = null;
  }

  // ---------------------------------------------------------------- Prospect Radar pool
  // Bump when the prospect model changes, then rebuild the rank history: node tools/prospect_radar.js --backfill
  E.PROSPECT_MODEL = 14;   // 14 (2026-12-25): goalies already playing in the NHL come back to the pack (E.G_KEEP); 13: Sweden's renamed junior leagues
  // Every prospect on one scale, whoever holds him: his dynasty value as an MNR asset with a full 2026-27 counted
  // ("stock"). Rostered MNR players, unowned players aged 22 or under in the Fantrax pool, and 2026 NHL draft picks
  // Fantrax hasn't added yet (valued as if a team held them on an MNR deal). Counting the full season keeps the
  // number from drifting down as weeks lock, so a move in it is new information: games, scoring, call-ups.
  function asMnr(p) {
    var q = Object.assign({}, p, { gm: p.gm || '~', ct: 'MNR' });
    dynastyOf(q, 1);
    return q;
  }
  E.stockOf = function (p) { return asMnr(p).DV; };   // one prospect's stock, as the pool has it
  E.prospectPool = function () {
    if (E._pool) return E._pool;
    var out = [], seenNhl = {};
    E.P.forEach(function (p) {
      var owned = !!(p.gm && p.ct === 'MNR');
      if (!owned && !(!p.gm && (p.age || 30) <= 22 && (p.cgp || 0) < 82)) return;
      var q = asMnr(p);
      if (p.nhl) seenNhl[p.nhl] = 1;
      out.push({ id: p.id, key: p.nhl ? 'n' + p.nhl : p.id, p: p, owned: owned, inPool: true, stock: q.DV, pros: q._pros, grad: q.grad, yWar: q.yWar });
    });
    ((DP.prospects || {})['draft' + E.Y0] || []).forEach(function (r) {
      if (r.gm || r.fid || !r.nhl || seenNhl[r.nhl]) return;
      var nhlGp = 0;
      (r.car || []).forEach(function (s) { if (s[1] === 'NHL') nhlGp += s[3] || 0; });
      var p = { id: 'n' + r.nhl, n: r.n, t: r.team, pos: r.pos === 'G' ? 'G' : r.pos === 'D' ? 'D' : 'F', gm: null, ct: 'FA', sal: 0, dob: r.dob, sh: r.sh, ht: r.ht, wt: r.wt, nat: r.nat,
        nhl: r.nhl, dr: [E.Y0, r.rd, r.ov], car: r.car || [], cgp: nhlGp, p26: [0], notInFantrax: true };
      prepPlayer(p);
      if (!p.age) p.age = 18.5;
      var q = asMnr(p);
      p._pros = q._pros; p.DV = 0;
      out.push({ id: p.id, key: p.id, p: p, owned: false, inPool: false, stock: q.DV, pros: q._pros, grad: q.grad, yWar: q.yWar });
    });
    out.sort(function (a, b) { return b.stock - a.stock; });
    out.forEach(function (x, i) { x.rank = i + 1; });
    var by = {}; out.forEach(function (x) { by[x.key] = x; by[x.id] = x; });   // key = NHL id when there is one (stable if Fantrax adds him later)
    out.by = by;
    return (E._pool = out);
  };
  // this season's lines for a prospect: skaters [lg, team, gp, g, a, pts, pim], goalies [lg, team, gp, w, gaa, sv, so];
  // league-play lines only (the leagues the model can read), busiest first
  E.seasonLines = function (p, back) {
    var id = DP.meta.seasonId - (back || 0) * 10001;
    return (p.car || []).filter(function (s) { return s[0] === id && s[3] > 0 && (p.G || p.pos === 'G' ? E.G_BASE[s[1]] : E.nhleFactor(s[1]) !== null && E.nhleFactor(s[1]) !== undefined); })
      .map(function (s) { return s.slice(1); }).sort(function (a, b) { return b[2] - a[2]; });
  };

  // ---------------------------------------------------------------- MNR graduation (this season)
  // Day index (0 = first day of week 1) of the data build, as an Eastern date: NHL games on or after it are not in the
  // career totals yet.
  E.dataDay = function () {
    var key = (DP.nowOverride || '') + '|' + DP.meta.built;
    if (E._dd && E._dd.k === key) return E._dd.v;
    var t = DP.nowOverride ? E.now() : new Date(String(DP.meta.built).slice(0, 16) + ':00Z');
    if (isNaN(t)) t = E.now();
    E._dd = { k: key, v: E.dayIndex(t.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) };
    return E._dd.v;
  };
  // NHL games a player is still expected to play this season: his availability x his team's games from the data build on
  // (equal to the full projection before the season)
  E.remGP = function (p) {
    if (!(p.projGP > 0)) return 0;
    // in season: the data build's games from here (the games his injury listing still costs, then his long-run share
    // of the rest; docs/BUILD_NOTES.md "Rest-of-season games")
    if (p.pre) return Math.max(0, p.projGP - (p.ytd ? p.ytd[0] : 0));
    var sched = p.nt26 && DP.nhl.sched[p.nt26];
    if (!sched) return p.projGP * E.remFrac();
    var d0 = E.dataDay(), n = 0;
    for (var i = 0; i < sched.length; i++) if (sched[i][0] >= d0) n++;
    return p.avail * n;
  };
  // Games still needed vs the NHL games still to play (from the data build on). It used to add up games from opening
  // night against the games still needed, so mid-season it showed graduation dates that had already passed.
  E.graduation = function (p) {
    var need = p.gradThr - (p.cgp || 0), res = { need: need, thr: p.gradThr, cgp: p.cgp || 0, week: null, date: null, prob: 0 };
    if (need <= 0) { res.status = 'graduated'; res.prob = 1; return res; }
    if (!p.r || !p.nt26 || p.projGP <= 0) { res.status = 'not projected'; return res; }
    var d0 = E.dataDay(), games = (DP.nhl.sched[p.nt26] || []).filter(function (g) { return g[0] >= d0; });
    // in season the data build's games left (E.remGP): the games his injury listing still costs come first (p.mis),
    // then his long-run share of each game; before the season, p.avail with the weekly injury rule
    var rem = E.remGP(p), inSeason = !!p.pre, mis = inSeason ? Math.min(games.length, p.mis || 0) : 0;
    var share = inSeason ? (games.length - mis > 0.5 ? Math.min(1, rem / (games.length - mis)) : 0) : p.avail;
    var cum = 0, skipped = {}, line = rem >= need - 1e-9 ? need - 0.5 : need;
    for (var i = 0; i < games.length; i++) {
      var wi = E.dayWeek[games[i][0]];
      if (wi === undefined) wi = games[i][0] < 0 ? 0 : E.NW - 1;
      if (inSeason ? i < mis - 0.5 : E.injuredOut(p, wi)) { skipped[wi] = 1; continue; }   // injured / holding out
      cum += inSeason && i < mis ? share * (i + 1 - mis) : share;   // a part-game of absence: the rest of that game
      // the likeliest game: where the expected count rounds up to the line (a binomial's median is within a game of its mean).
      // "cum >= need" put a player 1 game short with a 0.97 share on his second game, not his next (fifth HQ usability test)
      // Only when his games left cover the line (the contract model's test for graduating this season)
      if (cum >= line - 1e-9) { res.week = wi; res.date = E.dateOfDay(games[i][0]); break; }
    }
    res.delayed = Object.keys(skipped).length;
    // P(games still to come >= need): expected remaining GP ~ Normal(mean, sd = 30% + 4 games scaled to the season left); none for
    // one who needs more games than his club has left (the curve goes past them: 24% for 53 games of the 47 there are)
    var sd = 0.3 * rem + 4 * Math.sqrt(games.length / E.GP_SEASON);
    res.prob = need <= games.length && sd > 0 ? 1 - E.Phi((need - 0.5 - rem) / sd) : 0;
    res.status = res.week !== null ? 'projected' : 'stays MNR';
    return res;
  };

  // ---------------------------------------------------------------- calendar: which week is live / next to lock
  E.now = function () { return DP.nowOverride ? new Date(DP.nowOverride) : new Date(); };
  // the lock times, read once for each schedule: lockWeek runs inside every trade valuation (remFrac), and reading the
  // date strings again each time was most of the Trade page's work on a phone-speed CPU
  var LOCKS = { of: null, n: 0, ms: [] };
  function lockMs() {
    if (LOCKS.of !== E.weeks || LOCKS.n !== E.weeks.length) LOCKS = { of: E.weeks, n: E.weeks.length, ms: E.weeks.map(function (w) { return new Date(w.lock || (w.start + 'T19:00:00-04:00')).getTime(); }) };
    return LOCKS.ms;
  }
  E.lockTime = function (wi) { // lineups lock when the Fantrax period starts (first puck drop); fallback 7 PM ET
    return E.weeks[wi] ? new Date(lockMs()[wi]) : null;
  };
  E.weekLocked = function (wi) { var lw = E.lockWeek(); return lw === null || wi < lw; }; // its lineups have locked
  E.lockWeek = function () { // week index your lineup changes apply to now (null after the last lock)
    var t = E.now().getTime(), ms = lockMs();
    for (var i = 0; i < E.NW; i++) if (ms[i] > t) return i;
    return null;
  };
  E.nowWeek = function () { // week in progress (-1 before the season starts)
    var lw = E.lockWeek(); return lw === null ? E.NW - 1 : lw - 1;
  };
  E.opponent = function (team, wi) {
    var g = E.weekGames(wi + 1).find(function (m) { return m[1] === team || m[2] === team; });
    return g ? (g[1] === team ? g[2] : g[1]) : null;
  };

  // ---------------------------------------------------------------- actual standings (Fantrax) as the sim's starting point
  // Fantrax category standings: every matchup gives each team 15 results, so W+L+T = 15 x weeks played.
  E.actual = function () {
    var st = (DP.live && DP.live.standings) || DP.league.standings || [];
    var tot = st.map(function (r) { return r.W + r.L + r.T; }), mx = tot.length ? Math.max.apply(null, tot) : 0;
    if (!mx) return null;
    if (mx % E.NC) return { done: 0, rec: {}, odd: true, list: st };
    var rec = {}; st.forEach(function (r) { rec[r.t] = r; });
    return { done: Math.min(E.REG_WEEKS, mx / E.NC), rec: rec, list: st };
  };

  // Fantrax lineup check: the lineup a team has set (ACTIVE slots) vs the optimal weekly-lock lineup
  E.setLineupIds = function (team) {
    var act = {}, n = 0;
    (E.rosters[team] || []).forEach(function (p) { if (p.fs === 'A') { act[p.id] = 1; n++; } });
    return n ? act : null;
  };
  // Active + Bench limit: Fantrax's roster setting when the build has it, else the starting slots plus the bench
  E.rosterLimit = function () { var L = E.RULES.lineup, fx = ((DP.league || {}).fantrax || {}).roster; return (fx && fx.maxTotalPlayers) || L.F + L.D + L.G + L.bench; };
  // ways to free an Active/Bench spot, cheapest first: an injured player to IR, an MNR player who hasn't graduated to a
  // Minors slot, then drops in E.dropKey order (the cheapest to lose: his dynasty value plus the dead cap he would leave,
  // then less dead cap, then fewer starts in the weeks left). A graduated MNR player can't go back down and dropping him
  // gives away a prospect, so he is left out unless he can go to IR. keep: ids that must stay (this week's starters).
  // (Tenth HQ usability test: the IR card and the Pickup Planner sorted by dynasty value alone, so a goalie who starts 9
  // of the 12 weeks left, with $5.05M of dead cap a season, came before a free FA drop.)
  // how a player on Active + Bench can leave it: 'IR', 'minors', 'drop', or '' (a graduated MNR player who isn't hurt)
  function wayOff(p, wi) {
    if (wi !== null && wi !== undefined && E.injuredOut(p, wi)) return 'IR';
    return p.ct !== 'MNR' ? 'drop' : E.graduation(p).status === 'graduated' ? '' : 'minors';
  }
  E.roomMoves = function (team, wi, keep) {
    var ros = E.rosters[team] || [], use = {}, nW = 0, from = wi === null || wi === undefined ? E.lockWeek() : wi;
    if (from === null || from === undefined) from = E.REG_WEEKS;
    for (var w = from; w < E.REG_WEEKS; w++) {
      var b = E.baseline && E.baseline[team] && E.baseline[team][w]; if (!b) continue; nW++;
      b.lu.F.concat(b.lu.D, b.lu.G).forEach(function (x) { use[x.p.id] = (use[x.p.id] || 0) + 1; });
    }
    var rank = function (x) { return x.how === 'IR' ? 0 : x.how === 'minors' ? 1 : 2; }, keys = {}, key = function (x) { return keys[x.p.id] || (keys[x.p.id] = E.dropKey(x.p, x.use)); };   // (worked out once a player, not at every comparison: it is part of the Dashboard's first look)
    return ros.filter(function (p) { return (p.fs === 'A' || p.fs === 'R') && !(keep && keep[p.id]); }).map(function (p) {
      var off = wayOff(p, wi), how = off || 'drop', dc = E.deadCap(p), sal = typeof p.cy[0] === 'number' ? p.cy[0] : p.sal26 || 0;
      return { p: p, how: how, dead: how === 'drop' ? E.sum(dc) : 0, dead0: how === 'drop' ? dc[0] || 0 : 0, free: how === 'drop' ? sal - (dc[0] || 0) : sal,
        use: use[p.id] || 0, of: nW, no: !off, cost: how === 'drop' ? E.dropCost(p) : 0 };
    }).filter(function (x) { return !x.no; }).sort(function (a, b) { return rank(a) - rank(b) || (a.how === 'drop' ? E.cmpKeys(key(a), key(b)) : a.use - b.use || (a.p.DV || 0) - (b.p.DV || 0)); });
  };
  // Active + Bench with these players starting (ids): up = the ones the team has in a Minors or IR slot, add = the ones from
  // outside, now = how many it holds, n = with them, over = how many past the limit that is (with nobody coming in too: a
  // roster over the limit already). The one count for every page
  E.spots = function (team, ids) {
    var on = 0, slot = {}, add = [], up = [];
    E.rosters[team].forEach(function (p) { slot[p.id] = p.fs; if (p.fs === 'A' || p.fs === 'R') on++; });
    ids.forEach(function (id) { var f = slot[id]; if (f === undefined) add.push(E.byId[id]); else if (f !== 'A' && f !== 'R') up.push(E.byId[id]); });
    var n = on + add.length + up.length, lim = E.rosterLimit();
    return { lim: lim, now: on, add: add, up: up, n: n, over: Math.max(0, n - lim) };
  };
  // a week's lineup that gets less than this many expected categories more than another one: a wash
  E.WASH = 0.05;
  // what call-ups from the minors or IR have to bring in a week to be suggested, on every page: more than a wash, and
  // DROP_WORTH for each player who has to be dropped to make room for them (a move to IR or the minors costs nobody) and for
  // each of them who can't go back down after it (E.upForGood). Set by hand: a player is gone, or up, for good and the week is one
  // of many (Kalamazoo at the deadline: "start Perreault", for 0.07, who then keeps a roster spot for the rest of the season).
  // big, small = the two lineups' starters (ids), with and without them
  E.DROP_WORTH = 0.1;
  // an MNR player in a Minors slot who has graduated, or does by the end of week wi: called up for it, he can't go back down
  E.upForGood = function (p, wi) { if (p.fs !== 'M' || p.ct !== 'MNR') return false; var g = E.graduation(p); return g.status === 'graduated' || (g.week !== null && g.week <= wi); };
  E.upFloor = function (team, wi, big, small) {
    // (to IR as long as one of the team's IR slots is open; a starter coming back from IR leaves his)
    var cost = function (ids) {
      var over = E.spots(team, ids).over, open = E.RULES.irSlots || 3, hurt = 0;
      if (over) {
        E.rosters[team].forEach(function (p) {
          if (ids.indexOf(p.id) >= 0) return;
          if (p.fs === 'IR') open--;
          else if ((p.fs === 'A' || p.fs === 'R') && wayOff(p) === 'minors') over--;
          else if ((p.fs === 'A' || p.fs === 'R') && wayOff(p, wi) === 'IR') hurt++;
        });
        over = Math.max(0, over - Math.min(Math.max(0, open), hurt));
      }
      return over + ids.filter(function (id) { var p = E.byId[id]; return p && p.fs === 'M' && E.upForGood(p, wi); }).length;
    };
    return Math.max(E.WASH, E.DROP_WORTH * (cost(big) - cost(small)));
  };
  // A suggested lineup with only the changes that earn their place. A = the lineup, was = who may start without a word (ids: the
  // lineup as set, or everybody in an Active or Bench slot); every other starter in A has to bring in what E.upFloor asks with
  // the rest of A in place, or he is left out, the one furthest from it first. (All the changes were weighed as one: a call-up
  // worth 0.00, or a swap that cost a little, came along with a good one. 2026-12-23) Two who only pay together stay: without
  // either one the other's worth goes too. A call-up is measured against everybody already in an Active or Bench slot, a bench
  // player against the ones he starts for; for a place nobody else could fill he only has to be better than nobody.
  // week(sit) = the best lineup without starting those players (ids), val(A) = what it can expect to win. fa: a free agent (id)
  // who takes a spot whether he starts or not
  E.earned = function (team, wi, A, was, week, val, fa) {
    var ids = function (X) { return X.lu.F.concat(X.lu.D, X.lu.G).map(function (x) { return x.p.id; }); }, ros = E.rosters[team], no = {}, act = {}, has = function (l) { return fa && l.indexOf(fa) < 0 ? l.concat(fa) : l; };
    ros.forEach(function (p) { if (p.fs === 'A' || p.fs === 'R') act[p.id] = 1; });
    for (;;) {
      var on = ids(A), add = on.filter(function (id) { return !was[id]; }), v = add.length ? val(A) : 0, out = null;
      add.forEach(function (id) {
        var o = {}; o[id] = 1;   // (a bench player left out for a wash is still there to do a call-up's job)
        ros.forEach(function (p) { if ((act[id] || !act[p.id]) && (no[p.id] || (!was[p.id] && on.indexOf(p.id) < 0))) o[p.id] = 1; });
        var L = week(o), l = ids(L), f = E.upFloor(team, wi, has(on), has(l)), d = v - val(L) - (act[id] && l.length < on.length && f <= E.WASH ? 0 : f);
        if (d < 0 && (!out || d < out.d)) out = { d: d, id: id, L: L };
      });
      if (!out) return A;
      no[out.id] = 1; A = out.L;
    }
  };
  // The usual lineup optimizer values a stat by what it's worth in an even matchup. Against one known opponent a category
  // you'll win or lose by a mile is worth little, and a close one is worth a lot: weight each category by how likely one more
  // unit is to flip it (the normal density at the projected margin). punt: the categories a team gives up (mycats.js), no weight
  E.flipWeights = function (A, B, punt) {
    var a = E.catVec(A), b = E.catVec(B), mult = {};
    E.CATS.forEach(function (cat, c) {
      if (punt.indexOf(cat.k) >= 0) { mult[cat.k] = 0; return; }
      if (a.mu[c] === null || b.mu[c] === null) { mult[cat.k] = 1; return; }
      if (cat.k === 'SHO' && E.SHO_COUNT) { mult.SHO = Math.max(0.1, E.shoGain(a.sho.p, b.sho.p) / E.W8.SHO); return; }
      var z = (a.mu[c] - b.mu[c]) / Math.sqrt(Math.max(1e-9, a.va[c] + b.va[c]));
      mult[cat.k] = Math.max(0.1, Math.exp(-0.5 * z * z));
    });
    return mult;
  };
  // The lineup to set for week wi: the one answer for the lineup check, the Weekly Matchup and the alerts (each picked its own,
  // so on a near-tie the Team Hub started a player the Weekly Matchup sat. 2026-12-23). B = the opponent's week (null: none yet),
  // val(A) = what a lineup can expect to win. Two passes of E.flipWeights over the best lineup against the league (base).
  // Active + Bench: starting a Minors or IR player adds him to the active roster, so past the limit someone has to go
  // (tenth HQ usability test: "4 changes" that made it 25 of 23, the bench holding 5). stay = the best lineup without
  // calling anyone up. A call-up has to be worth more than a wash, and more than that when somebody has to be dropped for
  // it (E.upFloor): TommyG10, Week 14: "start Fowler", who graduates that week, and drop Ekman-Larsson for it, for 9.20
  // against 9.18. Each change on its own first (E.earned; a starter who is out or has no games has no claim to his place),
  // then all the call-ups together. Otherwise stay is the lineup to set
  // The lineup as set is one of the lineups to choose from, whatever the weekly values say: the best one can't project less
  // than it does (asSet = that lineup, with who is left on the bench)
  // fa: a free agent, on the roster for this question (the Pickup Planner): the lineup with him, chosen the same way. T0 = the
  // answer without him: it stays the lineup to set when he isn't worth a place in any of the lineups it was chosen from (most
  // free agents, and quick to see), or when the lineup with him doesn't start him or can't expect more
  // ways = with the call-ups (big) and without (small), null when no call-up earns his place: the one to set is one of the two
  E.toSet = function (team, wi, B, val, punt, fa, T0) {
    if (fa && T0 && !T0.tries.some(function (t) { return E.withWeights(t.w, function () { return E.weeklyValue(fa, wi); }) > (fa.G ? t.G : fa.fd ? Math.min(t.D, t.F) : fa.D ? t.D : t.F); })) return T0;
    var tries = [], low = function (l, n) { return l.length < n ? -1 : Math.min.apply(null, l.map(function (x) { return x.v; })); };   // (the weekly value a player has to beat for a place)
    var saw = function (w, A) { var l = A.lu, L = E.RULES.lineup, F = low(l.F, L.F), D = low(l.D, L.D); tries.push({ w: w, F: F, D: l.D.some(function (x) { return x.p.fd; }) ? Math.min(D, F) : D, G: low(l.G, L.G) }); };
    var ros = fa ? E.rosters[team].concat([fa]) : E.rosters[team], act = E.setLineupIds(team), notAR = {}, was = {}, set = act ? E.teamWeek(ros, wi, { only: act, injuries: true }) : null, eSet = set ? val(set) : null;
    var ids = function (A) { return A.lu.F.concat(A.lu.D, A.lu.G).map(function (x) { return x.p.id; }); }, inn = function (A) { var l = ids(A); return fa && l.indexOf(fa.id) < 0 ? l.concat(fa.id) : l; };   // (he takes a spot on the bench too)
    ros.forEach(function (p) { if (p === fa) { was[p.id] = 1; return; } if (p.fs !== 'A' && p.fs !== 'R') notAR[p.id] = 1; if (act ? act[p.id] && p.r && !E.injuredOut(p, wi) && E.games(p, wi).N : !notAR[p.id]) was[p.id] = 1; });
    var find = function (off) {
      var week = function (sit) { return E.teamWeek(ros, wi, { injuries: true, exclude: off, sit: sit }); };
      var base = week(), eBase = val(base), A = base, v = eBase, w = {}, cur = base; saw({}, base); (punt || []).forEach(function (k) { w[k] = 0; });
      for (var it = 0; B && it < 2; it++) { var m = E.flipWeights(cur, B, punt || []); cur = E.withWeights(m, week); saw(m, cur); var e = val(cur); if (e > v + 1e-6) { A = cur; v = e; w = m; } }
      var L = E.earned(team, wi, A, was, function (sit) { return E.withWeights(w, function () { return week(sit); }); }, val, fa && fa.id), T = { base: base, eBase: eBase, tuned: L, eTuned: L === A ? v : val(L) };
      if (L !== A) saw(w, L);   // (a call-up was left out: whoever starts instead can be easier to beat)
      if (set && eSet > T.eTuned) {
        mark++; set.lu.F.concat(set.lu.D, set.lu.G).forEach(function (x) { MARK[numOf(x.p)] = mark; });   // who has a place (taken)
        var pool = ros.filter(function (p) { return p.r && !E.injuredOut(p, wi); }).map(function (p) { return { p: p, v: E.weeklyValue(p, wi) }; }).sort(function (a, b) { return b.v - a.v; });
        T.tuned = Object.assign({}, set, { lu: { F: set.lu.F, D: set.lu.D, G: set.lu.G, bench: benchOf(ros, pool, null, true, wi) } }); T.eTuned = eSet;
      }
      return T;
    };
    var big = find(null), T = big, on = inn(T.tuned), s = E.spots(team, on), S = s.up.length || s.over ? find(notAR) : null;
    if (S && s.up.length && T.eTuned - S.eTuned < E.upFloor(team, wi, on, inn(S.tuned))) T = S;
    T.ways = s.up.length ? { big: big, small: S } : null;
    T.eStay = S ? S.eTuned : null; T.set = set; T.eSet = eSet; T.tries = tries;
    if (fa && T0 && (T.eTuned <= T0.eTuned || ids(T.tuned).indexOf(fa.id) < 0)) return T0;
    return T;
  };
  E.lineupCheck = function (team, wi) {
    var ros = E.rosters[team], act = E.setLineupIds(team);
    if (!act || wi === null || wi === undefined) return null;
    var opp = E.opponent(team, wi), oppW = null;
    if (opp) { var oa = E.setLineupIds(opp); oppW = E.teamWeek(E.rosters[opp], wi, oa ? { only: oa, injuries: true } : { injuries: true }); }
    var exp = function (A) {
      if (oppW) return E.sum(E.matchupProbs(A, oppW).map(function (x) { return x.w + x.t / 2; }));
      var s = 0, n = 0; // playoffs / bye: average over the league's optimal lineups
      E.teams.forEach(function (u) { if (u !== team) { s += E.sum(E.matchupProbs(A, E.baseline[u][wi]).map(function (x) { return x.w + x.t / 2; })); n++; } });
      return s / n;
    };
    var ids = function (lu) { var o = {}; lu.F.concat(lu.D, lu.G).forEach(function (x) { o[x.p.id] = x; }); return o; };
    var T = E.toSet(team, wi, oppW, exp), opt = T.tuned, set = T.set;
    var io = ids(opt.lu), is = ids(set.lu);
    var start = Object.keys(io).filter(function (id) { return !is[id]; }).map(function (id) { return io[id]; });
    // (after a trade more players can be set than there are spots for: the ones over were in neither lineup, and nobody was told to sit them)
    var spare = ros.filter(function (p) { return act[p.id] && !is[p.id] && !io[p.id]; }).map(function (p) { return { p: p, v: 0 }; });
    var sit = Object.keys(is).filter(function (id) { return !io[id]; }).map(function (id) { return is[id]; }).concat(spare);
    var hurt = ros.filter(function (p) { return act[p.id] && p.r && E.injuredOut(p, wi); });
    var dead = ros.filter(function (p) { return act[p.id] && hurt.indexOf(p) < 0 && (!p.r || !E.games(p, wi).N); });   // (an injured starter is counted once, as hurt)
    var byV = function (a, b) { return b.v - a.v; };
    // activating someone from IR or the minors puts his salary back on this season's cap
    var irUp = start.filter(function (x) { return E.offCap(x.p) && typeof x.p.cy[0] === 'number' && x.p.cy[0] > 0; }), irCap = null;
    if (irUp.length) { var irSal = E.sum(irUp.map(function (x) { return typeof x.p.cy[0] === 'number' ? x.p.cy[0] : 0; })); irCap = { sal: irSal, space: E.teamCap(team)[0].space - irSal }; }
    // promoting an MNR player from a Minors slot: if he is on the active roster when he graduates, he can't go back down
    var gradRisk = start.filter(function (x) { return x.p.fs === 'M' && x.p.ct === 'MNR'; }).map(function (x) { return { p: x.p, g: E.graduation(x.p) }; })
      .filter(function (x) { return x.g.status === 'graduated' || x.g.week !== null; });
    // room = the extra moves the call-ups need, cheapest first, and the best lineup without them (eStay), to weigh the
    // call-ups against what they cost
    var S = E.spots(team, Object.keys(io)), over = S.over, room = null;
    if (over > 0) {
      var keep = {}; Object.keys(io).forEach(function (id) { keep[id] = 1; });
      var mv = E.roomMoves(team, wi, keep);
      room = { team: team, lim: S.lim, now: S.now, up: S.up.length, over: over, moves: mv.slice(0, over), alt: mv.slice(over, over + 3), short: Math.max(0, over - mv.length), eStay: T.eStay };
    }
    return { wi: wi, opp: opp, opt: opt, set: set, eOpt: T.eTuned, eSet: T.eSet, start: start.sort(byV), sit: sit.sort(byV).reverse(),
      hurt: hurt, dead: dead, nAct: Object.keys(act).length, gFailSet: set.r.gFail, gFailOpt: opt.r.gFail, irCap: irCap, gradRisk: gradRisk, room: room };
  };

  // ---------------------------------------------------------------- league weeks & expected standings
  E.leagueWeeks = function (rosters) {
    rosters = rosters || E.rosters;
    // weeks not locked yet leave out the players the weekly injury rule has out (E.injuredOut), as the matchup pages
    // do: the baseline started Chychrun (IR) for the week being set while the lineup check told his team to move him to
    // IR, and the home page showed 5.9 expected cats where the matchup showed 5.8 (tenth data audit)
    var out = {};
    E.teams.forEach(function (t) {
      out[t] = [];
      for (var wi = 0; wi < E.NW; wi++) out[t].push(E.teamWeek(rosters[t], wi, E.weekOpts(wi)));
    });
    return out;
  };
  // the lineup rule for a week the site picks a lineup for: weeks still open leave out players the injury rule has out
  // (E.injuredOut); locked and played weeks don't. Every projection that is compared with the baseline uses it, so a
  // trade, signing or plan is measured like for like (eleventh data audit: the Trade Machine's "after" ignored injuries
  // while its "before" didn't, worth +0.1 to +0.2 expected category points with no roster change)
  var INJ_OPEN = { injuries: true };
  E.weekOpts = function (wi) { var lw = E.lockWeek(); return lw !== null && wi >= lw ? INJ_OPEN : undefined; };
  E.expectedStandings = function (weeksByTeam) {
    var rec = {}, act = E.actual(), done = act ? act.done : 0, ord = act ? act.list.map(function (r) { return r.t; }) : [], at = function (t) { return ord.indexOf(t); };   // level once every week is in: Fantrax's order
    E.teams.forEach(function (t) {
      var r0 = act && act.rec[t];
      rec[t] = { t: t, W: r0 ? r0.W : 0, L: r0 ? r0.L : 0, T: r0 ? r0.T : 0, cats: new Array(E.NC).fill(0), mw: 0 };
    });
    DP.meta.h2h.forEach(function (g) {
      var wi = g[0] - 1, a = g[1], b = g[2];
      if (wi < done) return; // already played: the Fantrax record is in the starting totals
      var pr = E.matchupProbs(weeksByTeam[a][wi], weeksByTeam[b][wi]);
      pr.forEach(function (x, c) {
        rec[a].W += x.w; rec[a].L += x.l; rec[a].T += x.t; rec[a].cats[c] += x.w + 0.5 * x.t;
        var bl = x.bl || 0;   // both under the goalie minimum: a loss for each
        rec[b].W += x.l - bl; rec[b].L += x.w + bl; rec[b].T += x.t; rec[b].cats[c] += x.l - bl + 0.5 * x.t;
      });
    });
    var list = E.teams.map(function (t) {
      var r = rec[t]; r.pct = (r.W + 0.5 * r.T) / Math.max(1, r.W + r.L + r.T); return r;
    }).sort(function (a, b) { return b.pct - a.pct || at(a.t) - at(b.t); });
    list.forEach(function (r, i) { r.rank = i + 1; });
    return list;
  };

  // team category strength: average weekly (7-day) expected total per category for starters, and league rank
  E.teamCats = function (weeksByTeam, from) {
    weeksByTeam = weeksByTeam || E.baseline;
    from = from && from < E.REG_WEEKS ? from : 0;   // from = first week counted (e.g. the next lock, for rest-of-season)
    var out = {};
    E.teams.forEach(function (t) {
      var v = new Array(E.NC).fill(0), n = new Array(E.NC).fill(0);
      for (var wi = from; wi < E.REG_WEEKS; wi++) {
        var cv = E.catVec(weeksByTeam[t][wi]), f = 7 / E.weeks[wi].days;
        for (var c = 0; c < E.NC; c++) if (cv.mu[c] !== null) { v[c] += E.CATS[c].ratio ? cv.mu[c] : cv.mu[c] * f; n[c]++; }
      }
      out[t] = v.map(function (x, c) { return n[c] ? x / n[c] : null; });
    });
    // no goalie at all (a plan that drops them): the worst team's number, and last. A week without one used to count as a GAA of 0,
    // so the Signing Planner showed a team that dropped both its goalies go from 14th in GAA to 1st (2026-12-23)
    var none = {};
    E.CATS.forEach(function (cat, c) {
      var has = E.teams.map(function (t) { return out[t][c]; }).filter(function (x) { return x !== null; });
      E.teams.forEach(function (t) { if (out[t][c] === null) { none[t + c] = 1; out[t][c] = has.length ? Math[cat.low ? 'max' : 'min'].apply(null, has) : 0; } });
    });
    var ranks = {};
    E.teams.forEach(function (t) { ranks[t] = new Array(E.NC); });
    for (var c = 0; c < E.NC; c++) {
      var order = E.teams.slice().sort(function (a, b) { return (none[a + c] || 0) - (none[b + c] || 0) || (E.CATS[c].low ? out[a][c] - out[b][c] : out[b][c] - out[a][c]); });
      order.forEach(function (t, i) { ranks[t][c] = i + 1; });
    }
    var z = {};
    E.teams.forEach(function (t) {
      z[t] = out[t].map(function (x, c) {
        var vals = E.teams.map(function (u) { return out[u][c]; }), m = sum(vals) / vals.length;
        var sd = Math.sqrt(sum(vals.map(function (q) { return (q - m) * (q - m); })) / vals.length) || 1;
        return (E.CATS[c].low ? m - x : x - m) / sd;
      });
    });
    return { avg: out, rank: ranks, z: z };
  };

  // marginal category-win gradient for a team: how many season cat wins +1 unit (per 7-day week) buys, by cat
  E.catGradient = function (team, weeksByTeam) {
    weeksByTeam = weeksByTeam || E.baseline;
    var g = new Array(E.NC).fill(0);
    DP.meta.h2h.forEach(function (m) {
      var wi = m[0] - 1, a = m[1], b = m[2];
      if (a !== team && b !== team) return;
      var me = E.catVec(weeksByTeam[team][wi]), op = E.catVec(weeksByTeam[a === team ? b : a][wi]);
      for (var c = 0; c < E.NC; c++) {
        if (me.mu[c] === null || op.mu[c] === null) continue;
        if (c === SHO && E.SHO_COUNT) { g[c] += E.shoGain(me.sho.p, op.sho.p); continue; }
        var mu = me.mu[c] - op.mu[c], sd = Math.sqrt(me.va[c] + op.va[c]);
        if (E.CATS[c].low) mu = -mu;
        g[c] += E.phi(mu / sd) / sd;
      }
    });
    return g;
  };

  // ---------------------------------------------------------------- roster what-ifs
  // rosters after moves: moves = [{id, to}] (to = team code or null for FA/drop)
  E.applyMoves = function (moves) {
    var R = {};
    E.teams.forEach(function (t) { R[t] = E.rosters[t].slice(); });
    moves.forEach(function (mv) {
      var p = E.byId[mv.id];
      if (!p) return;
      E.teams.forEach(function (t) { var i = R[t].indexOf(p); if (i >= 0) R[t].splice(i, 1); });
      if (mv.to && R[mv.to]) R[mv.to].push(p);
    });
    return R;
  };
  // every team's weeks with these rosters. A week whose lineups are locked stays as it is: whoever joins now can't play in it (the odds "after"
  // a deal had him in the week being played; Quinn Hughes for nothing moved the other team's playoff odds by half a point too much)
  E.weeksFor = function (rosters, teams) {
    var out = {}, from = E.openFrom();
    E.teams.forEach(function (t) {
      if (teams.indexOf(t) < 0) { out[t] = E.baseline[t]; return; }
      out[t] = [];
      for (var wi = 0; wi < E.NW; wi++) out[t].push(wi < from ? E.baseline[t][wi] : E.teamWeek(rosters[t], wi, E.weekOpts(wi)));
    });
    return out;
  };

  // weeks a roster move can still affect: from the next lineup lock on (weeks already locked or played are settled)
  E.openFrom = function () { var lw = E.lockWeek(); return lw === null ? E.NW : lw; };
  // share of the regular season's NHL games still ahead of the next lock (1 before the season, 0 after the last lock)
  var REM = { from: null, of: null, games: null, v: 1 };   // kept until the next lock passes or the schedule changes
  E.remFrac = function () {
    var from = E.openFrom(), all = 0, left = 0;
    if (REM.from === from && REM.of === E.weeks && REM.games === E.avgWeekGames) return REM.v;
    E.weeks.forEach(function (w, wi) { if (w.po) return; all += E.avgWeekGames[wi]; if (wi >= from) left += E.avgWeekGames[wi]; });
    REM = { from: from, of: E.weeks, games: E.avgWeekGames, v: all ? left / all : 1 };
    return REM.v;
  };
  // expected regular-season category wins (W + T/2) for one team given a roster, over the weeks still open
  // (exact: re-optimises every week)
  E.seasonCatWins = function (team, roster, oppWeeks) {
    oppWeeks = oppWeeks || E.baseline;
    var tot = 0, byCat = new Array(E.NC).fill(0), cache = {}, from = E.openFrom();
    DP.meta.h2h.forEach(function (m) {
      var wi = m[0] - 1, a = m[1], b = m[2];
      if (a !== team && b !== team) return;
      if (wi < from) return;
      var mine = cache[wi] || (cache[wi] = E.teamWeek(roster, wi, E.weekOpts(wi)));
      var pr = E.matchupProbs(mine, oppWeeks[a === team ? b : a][wi]);
      pr.forEach(function (x, c) { var v = x.w + 0.5 * x.t; tot += v; byCat[c] += v; });
    });
    return { total: tot, byCat: byCat };
  };
  E._baseWins = {};
  E.baseWins = function (team) {
    var k = team + ':' + E.version + ':' + E.openFrom();
    if (!E._baseWins[k]) E._baseWins[k] = E.seasonCatWins(team, E.rosters[team]);
    return E._baseWins[k];
  };
  // change in a team's expected season category wins from adding / removing players
  E.gain = function (team, add, remove) {
    var ids = {}; (remove || []).forEach(function (p) { ids[p.id] = 1; });
    var roster = E.rosters[team].filter(function (p) { return !ids[p.id]; }).concat(add || []);
    var after = E.seasonCatWins(team, roster), base = E.baseWins(team);
    return { total: after.total - base.total, byCat: after.byCat.map(function (x, c) { return x - base.byCat[c]; }), after: after };
  };
  // quick linear estimate of the same thing (for ranking hundreds of candidates before the exact pass)
  E.quickGain = function (team, p) {
    if (!p.r) return 0;
    var g = E._grad && E._grad.team === team && E._grad.v === E.version ? E._grad.g : (E._grad = { team: team, v: E.version, g: E.catGradient(team) }).g;
    var wk = E.REG_WEEKS, games = p.nt26 ? E.sum(E.wg[p.nt26].slice(0, wk)) / wk * p.avail : 0;
    var r = p.r, val;
    if (p.G) {
      val = games * (r.w * g[11] + r.sho * g[14]) + (E.lg.gaa - r.gaa) * games / E.lg.avgTeamGGP * g[12] + (r.sv - E.lg.sv) * games * r.sa / E.lg.avgTeamSA * g[13];
    } else {
      val = games * (r.PtD * g[0] + r.G * (g[1] + 2 * g[3]) + r.A * (g[2] + g[3]) + r.PIM * g[4] + r.SOG * g[5] + r.STP * g[6] + r.Hit * g[7] + r.Blk * g[8] + r.Tk * g[9] + r.Cor * g[10]);
    }
    return val;
  };

  // run fn with temporarily modified category weights (e.g. a punt): mult = {catKey: factor}
  E.withWeights = function (mult, fn) {
    var saved = E.W8, w = {};
    Object.keys(saved).forEach(function (k) { w[k] = saved[k] * (mult[k] === undefined ? 1 : mult[k]); });
    E.W8 = w;
    try { return fn(); } finally { E.W8 = saved; }
  };
  // projected team strength by season: sum of the best 12F/6D/2G projected WAR from the current roster
  // punt (optional, category keys): the factor on a player's later-season WAR once those categories count for nothing.
  // 1 - m, where m = this season's WAR in the punted categories / the sum of his category WARs' sizes, so it stays in
  // [0, 2] even for a player near replacement overall (a plain share of his total blows up there: 0.09 total WAR with
  // -2.5 in PIM and hits would multiply his later seasons by 28). For a player above replacement in every category it
  // is the plain share; one below replacement in the punted categories gains (factor > 1).
  E.puntShare = function (p, punt) {
    var w = p.war; if (!punt || !punt.length || !w) return 1;
    var gross = 0, m = 0;
    E.CATS.forEach(function (c) { var v = w[c.k]; if (typeof v !== 'number') return; gross += Math.abs(v); if (punt.indexOf(c.k) >= 0) m += v; });
    return gross > 1e-9 ? 1 - m / gross : 1;
  };
  var TOPF = new Float64Array(12), TOPD = new Float64Array(6), TOPG = new Float64Array(2);
  function keepTop(a, w) { var j = a.length - 1; if (!(w > a[j])) return; for (; j > 0 && a[j - 1] < w; j--) a[j] = a[j - 1]; a[j] = w; }   // a: the highest so far, best first, 0 = an empty place
  E.windowStrength = function (team, roster, punt) {
    roster = roster || E.rosters[team];
    return E.YEARS.map(function (_, y) {
      TOPF.fill(0); TOPD.fill(0); TOPG.fill(0);
      for (var i = 0; i < roster.length; i++) {
        var p = roster[i]; if (!p.yWar || (p.gm && p.yCost && p.yCost[y] === null)) continue;   // rights expire (UFA)
        var w = p.yWar[y]; if (punt && punt.length && w > 0) w *= E.puntShare(p, punt);
        keepTop(p.slot === 'G' ? TOPG : p.slot === 'D' ? TOPD : TOPF, w);
      }
      return sum(TOPF) + sum(TOPD) + sum(TOPG);
    });
  };

  // ---------------------------------------------------------------- cap
  // committed cap by team and year ($M), plus dead cap entries (added by what-if tools)
  // Traded cap space: a team's own cap = the league cap + cap it took in trades - cap it sent (Fantrax keeps the
  // figure per team; DP.league.capAdj = {team: [$M by season]}, this season only). capIn = extra cap coming in (+)
  // or going out (-) this season in a what-if trade.
  // Only the active roster (Active + Bench slots) counts against this season's cap: the slot that takes a player off
  // it ('IR', or 'M' for Minors), or null. Commissioner 2026-09-26 (IR) and 2026-11-13 (Minors).
  E.offCap = function (p) {
    if (p.fs === 'IR' && E.RULES.irCapExempt !== false) return 'IR';
    if (p.fs === 'M' && E.RULES.minorsCapExempt !== false) return 'M';
    return null;
  };
  // The regular-season week (index) the projection has an IR-slot player back, or null: one not on the injury list
  // (may be healthy) from the next lineup lock; one on it from the first week he is more likely than not to play (the
  // return curves behind E.games). Activating him puts his salary back on this season's cap, and the season odds
  // already count on his games (seventh HQ usability test: a buy that only fit while MacKinnon sat on IR).
  E.irBack = function (p) {
    if (E.offCap(p) !== 'IR') return null;
    var w0 = E.lockWeek(); if (w0 === null || w0 < 0 || w0 >= E.REG_WEEKS) return null;
    if (!p._ib) return w0;
    var al = p._al || p.avail || 1;
    for (var w = w0; w < E.REG_WEEKS; w++) { var g = E.games(p, w); if (g.N && g.m >= 0.5 * g.N * al) return w; }
    return null;
  };
  // this season's cap space now and as those players come back (earliest first): {space, back: [{p, w, sal, after}], low}
  E.capWithIR = function (team, roster, capIn) {
    roster = roster || E.rosters[team] || [];
    var c = E.teamCap(team, roster, null, capIn)[0], s = c.space, back = [];
    roster.forEach(function (p) { var w = E.irBack(p), v = p.cy && p.cy[0]; if (w !== null && typeof v === 'number' && v > 0) back.push({ p: p, w: w, sal: v }); });
    back.sort(function (a, b) { return a.w - b.w || b.sal - a.sal; });
    back.forEach(function (x) { s -= x.sal; x.after = s; });
    return { space: c.space, back: back, low: s };
  };
  E.capAdj = function (team) { return ((DP.league && DP.league.capAdj) || {})[team] || []; };
  E.capOf = function (team, y) { return E.capY(y || 0) + (E.capAdj(team)[y || 0] || 0); };
  E.capMoves = function (team) { // this season's logged cap moves for one team: [{d, other, amt (+ in / - out)}]
    var from = E.YEARS[0].slice(0, 4) + '-07-01';
    return ((DP.league && DP.league.moves) || []).filter(function (m) { return m.type === 'cap' && m.d >= from && (m.to === team || m.from === team); })
      .map(function (m) { return { d: m.d, other: m.to === team ? m.from : m.to, amt: (m.to === team ? 1 : -1) * m.amt / 1e6 }; });
  };
  E.teamCap = function (team, roster, dead, capIn) {
    roster = roster || E.rosters[team] || [];   // (an auction room can know a team the site doesn't)
    var adj = E.capAdj(team);
    var yrs = E.YEARS.map(function (_, y) { var a = (adj[y] || 0) + (y === 0 ? capIn || 0 : 0); return { total: 0, byType: {}, n: 0, cap: E.capY(y) + a, base: E.capY(y), adj: a, ir: 0, irP: [], mn: 0, mnP: [] }; });
    roster.forEach(function (p) {
      p.cy.forEach(function (v, y) {
        if (typeof v !== 'number') return;
        var off = y === 0 ? E.offCap(p) : null; // IR and Minors slots: off this season's cap (later seasons count in full)
        if (off === 'IR') { yrs[0].ir += v; yrs[0].irP.push(p); yrs[0].n++; return; }
        if (off === 'M') { yrs[0].mn += v; if (v > 0) yrs[0].mnP.push(p); yrs[0].n++; return; }
        yrs[y].total += v; yrs[y].n++;
        var ty = y === 0 ? p.ct : (p.yStatus && p.yStatus[y] === 'ELC' ? 'ELC1' : p.ct);
        yrs[y].byType[ty] = (yrs[y].byType[ty] || 0) + v;
      });
    });
    (dead || []).concat(E.penaltiesOf(team)).forEach(function (d) {
      d.amt.forEach(function (a, y) { if (a) { yrs[y].total += a; yrs[y].byType.Dead = (yrs[y].byType.Dead || 0) + a; } });
    });
    yrs.forEach(function (x) { x.space = x.cap - x.total; });
    return yrs;
  };
  // existing cap hit penalties from dropped contracts (DP.league.penalties: contract sheet + commissioner CSV + drops seen in Fantrax)
  E.penaltiesOf = function (team) {
    return ((DP.league && DP.league.penalties) || []).filter(function (x) { return x.gm === team; });
  };
  E.deadCapCounts = function (p) { return (E.RULES.deadCapContracts || ['BID', 'ELC1', 'RFA1']).indexOf(p.ct) >= 0; };
  E.deadCap = function (p) { // 50% of each remaining contract year's salary (BID/ELC/RFA1 only; dropping an FA contract is free)
    var pct = E.RULES.deadCapPct, counts = E.deadCapCounts(p);
    return p.cy.map(function (v) { return counts && typeof v === 'number' && v > 0 ? v * pct : 0; });
  };
  // what dropping a player now costs in dynasty value: the value of keeping him (DV, which already allows for a drop
  // later) plus the dead cap a drop leaves, in the same win units as DV. An FA contract (no dead cap) costs just his DV.
  E.dropCost = function (p) {
    var dc = E.deadCap(p), rem = E.remFrac(), lost = 0;
    for (var y = 0; y < dc.length && y < 7; y++) lost += Math.pow(E.DISCOUNT, y) * E.LAMBDA * dc[y] / E.dpwY(y) * (y === 0 ? rem : 1);
    return (p.DV || 0) + lost;
  };
  // What the drop gives away beyond that when he may still turn out well. A bad contract can always be dropped later, so its value stops at
  // its dead cap and the line above says "costs nothing" for a 22-year-old with a slow start as for a 37-year-old: Denton Mateychuk
  // ($5.7M of dead cap) was named before Tye Kartye (none). His value averaged over the bad, the expected and the good path (0.3, 0.4, 0.3, the
  // usual weights for a 10th, 50th and 90th percentile: E.dvRange) less the expected path alone; from season y on, like the Make Room page
  E.dropUp = function (p, y) {
    var r = E.dvRange(p).path, at = function (v) { var s = 0; for (var k = y || 0; k < 7; k++) s += Math.pow(E.DISCOUNT, k) * ((v || [])[k] || 0); return s; };
    return Math.max(0, 0.3 * (at(r.hi.yVal) + at(r.lo.yVal) - 2 * at(p.yVal)));
  };
  // the order to drop in: drop cost and that upside in steps of 0.5, then less dead cap, then the fewest starts in the weeks left, then dynasty value
  E.dropKey = function (p, use) { return [Math.floor((E.dropCost(p) + E.dropUp(p)) / 0.5), Math.round(E.sum(E.deadCap(p)) * 100), use || 0, p.DV || 0]; };
  E.cmpKeys = function (a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  E.extPrices = function (sal, scale) {
    var s = scale || E.initFormula();
    return s.base.map(function (b, i) { return cents(s.mult[i] * sal + b); });
  };

  // ---------------------------------------------------------------- valuation lenses, draft picks, trades
  // A lens = how a GM weighs things: lam (share of cap cost counted), disc (yearly discount), pick (pick multiplier),
  // now (extra weight on the 2026-27 season).
  E.LENS_MODEL = { key: 'model', name: 'Model default', lam: 0.5, disc: 0.85, pick: 1, now: 1 };
  // each season's worth with lam of the cap cost counted into out (null: a season that counts for nothing); then the seasons put together
  // under a discount and a win-now weight. In two steps, because the league's lens (E.fitLeagueLens) tries 20 of those for every lam
  function yearVals(p, lam, out) {
    var minS = E.RULES.minSalary;
    for (var y = 0; y < 7; y++) {
      var c = p.yCost[y], w = Math.max(0, p.yWar[y]); out[y] = null;
      if (c === null && p.gm) continue;
      if (!p.gm && y > 0) continue;
      if (c === null) c = minS;
      var dy = E.dpwY(y), val = w - lam * Math.max(0, c - minS) / dy;
      if (DECLINE.test(p.yStatus[y]) && val < 0) val = 0;
      if (p.yStatus[y] === 'contract' || p.yStatus[y] === p.ct) val = Math.max(val, E.deadCapCounts(p) ? -lam * E.RULES.deadCapPct * c / dy : 0);
      out[y] = val;
    }
  }
  function sumVals(vals, g, disc, now) {   // g: his first season after his ELC; those count together as an option (valueYears)
    var v = 0, after = 0;
    for (var y = 0; y < 7; y++) {
      var val = vals[y]; if (val === null) continue;
      if (y >= g) after += Math.pow(disc, y) * val; else v += Math.pow(disc, y) * val * (y === 0 ? now : 1);
    }
    return v + Math.max(0, after);
  }
  var YV = [];
  E.dvWith = function (p, L) {
    L = L || E.LENS_MODEL;
    if (!p.yWar) return 0;
    yearVals(p, L.lam, YV); return sumVals(YV, E.signsAt(p, p.yStatus), L.disc, L.now * E.remFrac());
  };
  // league-draft value curve. Preferred: the league's real 2026 rookie draft (value today of the player actually taken
  // at each slot, smoothed with a decreasing isotonic fit). Fallback: 2026 draftees on rosters sorted by value.
  var draftOnFile = function () { var ds = (DP.league && DP.league.drafts) || {}; return Object.keys(ds).filter(function (y) { return +y <= E.Y0 && ds[y] && ds[y].picks && ds[y].picks.length; }).sort().pop(); };
  E.curveYear = function () { return draftOnFile() || String(E.Y0); };   // the draft the curve is read from, for the pages' text
  E.pickCurve = function () {
    if (E._pc && E._pc.v === E.version) return E._pc.c;
    var n = E.teams.length * ((DP.league || {}).rounds || 3), raw = [], src = 'rostered ' + E.Y0 + ' class';
    // the newest rookie draft on file: this season's, or last year's until this summer's is entered (a new season set
    // before its draft would otherwise value every pick at next to nothing)
    var ds = (DP.league && DP.league.drafts) || {}, dy = draftOnFile(), d = dy && ds[dy];
    if (d) {
      src = 'league ' + dy + ' rookie draft';
      d.picks.slice().sort(function (a, b) { return a.ov - b.ov; }).forEach(function (pk) {
        var p = pk.id && E.byId[pk.id]; raw.push(p ? Math.max(0, p.DV) : 0);
      });
    } else {
      raw = E.P.filter(function (p) { return p.gm && p.ct === 'MNR' && p.dr && p.dr[0] === E.Y0; })
        .map(function (p) { return Math.max(0, p.DV); }).sort(function (a, b) { return b - a; });
    }
    while (raw.length < n) raw.push((raw[raw.length - 1] || 0.5) * 0.92);
    raw = raw.slice(0, n);
    // isotonic (non-increasing) regression by pool-adjacent-violators
    var pava = function (y) {
      var blocks = y.map(function (v) { return { s: v, n: 1 }; });
      for (var i = 0; i < blocks.length - 1;) {
        if (blocks[i].s / blocks[i].n < blocks[i + 1].s / blocks[i + 1].n) {
          blocks[i].s += blocks[i + 1].s; blocks[i].n += blocks[i + 1].n; blocks.splice(i + 1, 1); if (i > 0) i--;
        } else i++;
      }
      var out = [];
      blocks.forEach(function (b) { for (var k = 0; k < b.n; k++) out.push(b.s / b.n); });
      return out;
    };
    var c = pava(raw);
    // smooth the steps the isotonic fit leaves (it pooled picks 5-8 at 5.8 and dropped to 2.7 at pick 9): a running
    // mean of the log values over half the pick number on each side (pick 2: 1-3, pick 10: 5-15), so the steep head
    // stays steep and the flat tail is averaged over more picks, then monotone again. Leave-one-out on the 42 picks
    // of the 2026 draft: mean squared error 2.37 vs 2.90 for the steps (docs/BUILD_NOTES.md "Draft pick curve")
    var lc = c.map(function (v) { return Math.log(Math.max(v, 0.05)); });
    c = lc.map(function (_, i) { var w = Math.floor((i + 1) / 2), lo = Math.max(0, i - w), hi = Math.min(lc.length - 1, i + w), s = 0; for (var j = lo; j <= hi; j++) s += lc[j]; return Math.exp(s / (hi - lo + 1)); });
    c = pava(c);
    // option-value floor: even a late pick is a lottery ticket (and a trade sweetener)
    c = c.map(function (v, k) { return Math.max(v, 0.3 * Math.pow(0.97, k)); });
    E._pc = { v: E.version, c: c, raw: raw, src: src };
    return c;
  };
  // probability of each draft slot (1..14) for a team's 2027 pick, from a cached season simulation
  // (null, an even chance at each, while this season's auction is to come: the shortest roster isn't the worst team)
  E.slotDist = function (team) {
    if (E.auctionDue(0)) return null;
    if (!E._slots || E._slots.v !== E.version) {
      var sim = E.baseSim(), d = {};
      sim.forEach(function (r) { d[r.t] = r.slot; });
      E._slots = { v: E.version, d: d };
    }
    return E._slots.d[team];
  };
  E.pickValue = function (pk, L) {
    L = L || E.LENS_MODEL;
    var c = E.pickCurve(), n = E.teams.length, dist = E.slotDist(pk.orig), v = 0, flat = 0;
    for (var k = 0; k < n; k++) {
      var cv = c[U((pk.round - 1) * n + k, c)];
      v += (dist ? dist[k] : 1 / n) * cv; flat += cv / n;
    }
    var w = pk.year <= E.Y0 + 1 ? 1 : pk.year === E.Y0 + 2 ? 0.5 : 0.25;   // later years: regress toward an average slot
    var years = Math.max(0, pk.year - E.Y0);
    return (w * v + (1 - w) * flat) * Math.pow(L.disc, years) * L.pick;
  };
  E.expSlot = function (team, year) {
    var d = E.slotDist(team), n = E.teams.length, m = 0;
    for (var k = 0; k < n; k++) m += (d ? d[k] : 1 / n) * (k + 1);
    var w = year <= E.Y0 + 1 ? 1 : year === E.Y0 + 2 ? 0.5 : 0.25;
    return w * m + (1 - w) * (n + 1) / 2;
  };
  function U(i, c) { return Math.max(0, Math.min(c.length - 1, i)); }
  E.pickOverall = function (pk) { return Math.round((pk.round - 1) * E.teams.length + E.expSlot(pk.orig, pk.year)); };
  E.picksOf = function (team) {
    return (DP.league && DP.league.picks || []).filter(function (p) { return p.owner === team && p.year > E.Y0; });
  };
  E.pickKey = function (pk) { return pk.year + '-' + pk.round + '-' + pk.orig; };
  E.pickByKey = function (k) {
    var a = k.split('-');
    return (DP.league.picks || []).find(function (p) { return p.year === +a[0] && p.round === +a[1] && p.orig === a.slice(2).join('-'); });
  };
  // a traded pick names its original team in full ("2028 R1 (Milwaukee Musketeers)"); it printed the Fantrax code ("M.M", "mertin")
  E.pickLabel = function (pk) { return pk.year + ' R' + pk.round + (pk.orig !== pk.owner ? ' (' + ((E.teamName && E.teamName[pk.orig]) || pk.orig) + ')' : ''); };

  // value of an asset under a lens: {kind:'player', p} | {kind:'pick', pk} | {kind:'cap', amt}
  E.assetValue = function (a, L) {
    L = L || E.LENS_MODEL;
    if (a.kind === 'player') return a.p ? E.dvWith(a.p, L) : 0;
    if (a.kind === 'pick') return E.pickValue(a.pk, L);
    // cap space: room for that much more salary. This season's (cur) is weighted like this season's salary in dvWith
    // (the part of the season left x the lens's win-now weight); cap traded in a past season keeps its value then.
    if (a.kind === 'cap') return L.lam * a.amt / E.dollarPerWAR * (a.cur ? L.now * E.remFrac() : 1);
    return 0;
  };

  // fit a lens to the league's real trades: minimise squared relative imbalance (grid search)
  // keep = true (tools/research/lens_check.js): also returns every lens's error on every trade
  E.fitLeagueLens = function (keep) {
    if (!keep && E._fit && E._fit.v === E.version) return E._fit.res;
    var trades = ((DP.league && DP.league.trades) || []).filter(function (t) { return !t.live; });   // (one made since the nightly build counts from the next one on: prices don't move with a visit)
    var usable = trades.map(function (t) {
      var sides = {};
      t.moves.forEach(function (m) {
        var a = null;
        if (m.kind === 'player' && m.id && E.byId[m.id]) a = { kind: 'player', p: E.byId[m.id] };
        else if (m.kind === 'pick' && m.year > E.Y0) a = { kind: 'pick', pk: { year: m.year, round: m.round, orig: m.orig } };
        else if (m.kind === 'pick') a = { kind: 'usedpick', year: m.year, round: m.round, orig: m.orig };
        else if (m.kind === 'cap') a = { kind: 'cap', amt: m.amt, cur: t.season === DP.meta.season };
        if (!a) return;
        (sides[m.to] = sides[m.to] || []).push(a);
      });
      return { t: t, sides: sides };
    }).filter(function (x) { return Object.keys(x.sides).length >= 2; });
    // used 2026 picks: value them as the player picked with that slot today (curve at a mid-round slot, no discount)
    var curve = E.pickCurve(), n = E.teams.length;
    var val = function (a, L) {
      if (a.kind === 'usedpick') return curve[Math.round((a.round - 1) * n + n / 2)] * L.pick;
      return E.assetValue(a, L);
    };
    var LAMS = [0, 0.25, 0.5, 0.75, 1], DISCS = [0.7, 0.8, 0.85, 0.9, 0.95], PICKS = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10], NOWS = [0.5, 1, 1.5, 2], LS = [], KP = [], KD = [];
    LAMS.forEach(function (lam, li) { DISCS.forEach(function (disc, di) { PICKS.forEach(function (pick, pi) { NOWS.forEach(function (now, ni) {
      LS.push({ lam: lam, disc: disc, pick: pick, now: now }); KP.push((li * DISCS.length + di) * NOWS.length + ni); KD.push(di * PICKS.length + pi);
    }); }); }); });
    // what each side of each deal got, under every one of the 900 lenses. A player's value moves with lam, disc and now only (KP), a pick's
    // with disc and pick (KD): worked out once for each of those, and a player of two deals once
    var kept = {}, N = LS.length, rem = E.remFrac(), one = LS.map(function (L, i) { return i; }), vals = function (a) {
      var id = a.kind === 'player' ? a.p.id : '', K = id ? KP : a.kind === 'pick' ? KD : one, m = kept[id]; if (m) return m;
      m = { k: K, v: new Float64Array(N) };
      if (!id) { for (var i = 0; i < N; i++) if (K === one || !m.v[K[i]]) m.v[K[i]] = Math.max(0, val(a, LS[i])); return m; }
      if (a.p.yWar) LAMS.forEach(function (lam, li) {
        yearVals(a.p, lam, YV); var g = E.signsAt(a.p, a.p.yStatus), k = li * DISCS.length * NOWS.length;
        DISCS.forEach(function (disc) { NOWS.forEach(function (now) { m.v[k++] = Math.max(0, sumVals(YV, g, disc, now * rem)); }); });
      });
      return (kept[id] = m);
    };
    usable.forEach(function (x) {
      x.got = Object.keys(x.sides).map(function (t) {
        var s = new Float64Array(N); x.sides[t].forEach(function (a) { var m = vals(a), v = m.v, k = m.k; for (var i = 0; i < N; i++) s[i] += v[k[i]]; }); return s;
      });
    });
    var best = null, grid = LS.map(function (L, i) {
      var err = 0, by = keep && [];
      for (var u = 0; u < usable.length; u++) {
        var got = usable[u].got, e0 = err, tot = 0, k; for (k = 0; k < got.length; k++) tot += got[k][i];
        tot = tot || 1; for (k = 0; k < got.length; k++) err += Math.pow((got[k][i] - tot / got.length) / tot, 2);
        if (keep) by.push(err - e0);
      }
      if (!best || err < best.err) best = { L: L, err: err };
      return { L: L, err: err, by: by };
    });
    var res = { key: 'league', name: 'League-implied (fit to ' + usable.length + ' trades)', lam: best.L.lam, disc: best.L.disc, pick: best.L.pick, now: best.L.now, err: best.err, n: usable.length,
      base: grid.find(function (g) { return g.L.lam === 0.5 && g.L.disc === 0.85 && g.L.pick === 1 && g.L.now === 1; }).err };
    E._fit = { v: E.version, res: res };
    return keep ? { res: res, grid: grid, trades: usable.map(function (x) { return x.t; }) } : res;
  };

  // evaluate a trade: moves = [{asset, from, to}] ; returns per-team value in/out under a lens
  E.tradeValue = function (moves, L) {
    var out = {};
    moves.forEach(function (m) {
      var v = E.assetValue(m.asset, L);
      out[m.to] = out[m.to] || { in: 0, out: 0 }; out[m.from] = out[m.from] || { in: 0, out: 0 };
      out[m.to].in += v; out[m.from].out += v;
    });
    Object.keys(out).forEach(function (t) { out[t].net = out[t].in - out[t].out; });
    return out;
  };

  // ---------------------------------------------------------------- contention & team-context ("use") value
  // One cached 1,500-season sim shared by title odds, draft-slot odds and contention, so every page shows the same numbers.
  E.baseSim = function () {
    if (!E._bsim || E._bsim.v !== E.version) E._bsim = { v: E.version, n: 1500, res: E.simSeason({ n: 1500 }) };
    return E._bsim.res;
  };
  // the same seasons with the playoffs still to play. Until the first playoff week is over that is baseSim itself; after
  // it, title odds say who has won (0 or 100% in the end), not how strong the teams are, which is what E.contention needs
  E.openSim = function () {
    if (!Object.keys(E.poWeeks()).length) return E.baseSim();
    if (!E._osim || E._osim.v !== E.version) E._osim = { v: E.version, res: E.simSeason({ n: 1500, poOpen: true }) };
    return E._osim.res;
  };
  // playoff weeks that are over and on file: { week index: that week's category totals (E.history) }, only once every
  // regular-season week is in the standings (the seeds are settled then)
  E.poWeeks = function () {
    var a = E.actual(), out = {}; if (!a || a.odd || a.done < E.REG_WEEKS) return out;
    var H = E.history(); H.weeks.forEach(function (w) { if (w.n > E.REG_WEEKS && w.vec) out[w.n - 1] = w; });
    return out;
  };
  // who won a finished playoff matchup: more categories that week; level, the higher seed (hi), as the simulation has it
  E.poScore = function (hi, lo, wi) {
    var w = E.poWeeks()[wi]; if (!w || !w.vec[hi] || !w.vec[lo]) return null;
    var a = 0, b = 0; E.catResults(w.vec[hi], w.vec[lo]).forEach(function (x) { if (x === 1) a++; else if (x === -1) b++; });
    return [a, b];
  };
  E.poWinner = function (hi, lo, wi) { var s = E.poScore(hi, lo, wi); return !s ? null : s[1] > s[0] ? lo : hi; };
  // the playoff seeds, once every regular-season week is in the standings (null before that): category win %, ties in
  // Fantrax's own order (DP.standPlace does the same), with each division's winner on top when the league says so
  E.poSeeds = function () {
    var a = E.actual(); if (!a || a.odd || a.done < E.REG_WEEKS) return null;
    var P = DP.meta.playoffs || {}, div = (DP.league.fantrax || {}).divisions || {}, row = {}; a.list.forEach(function (r, i) { row[r.t] = { p: (r.W + r.T / 2) / Math.max(1, r.W + r.L + r.T), k: r.rank || i + 1 }; });
    var o = E.teams.filter(function (t) { return row[t]; }).sort(function (x, y) { var A = row[x], B = row[y]; return Math.abs(B.p - A.p) > 1e-9 ? B.p - A.p : A.k - B.k; });
    if (P.divisionWinnersTopSeeds) { var seen = {}, top = o.filter(function (t) { var d = div[t]; if (!d || seen[d]) return false; seen[d] = 1; return true; }); o = top.concat(o.filter(function (t) { return top.indexOf(t) < 0; })); }
    return o;
  };
  // the playoff matchups of week wi as [higher seed, lower seed]: the first round from the final standings, later rounds
  // from the results on file; null while they aren't settled
  E.poPairs = function (wi) {
    var P = DP.meta.playoffs || {}, br = P.bracket, w = E.weeks[wi], s = w && w.po && br && br.length ? E.poSeeds() : null; if (!s) return null;
    var at = function (x) { return s.indexOf(x); }, w0 = E.REG_WEEKS, pr = br.map(function (m) { return [s[m[0] - 1], s[m[1] - 1]]; });
    for (var k = w0; k < wi; k++) {
      if (pr.length < 2 || !E.poWeeks()[k]) return null;
      var win = pr.map(function (m) { return E.poWinner(m[0], m[1], k); }), nx = [];
      for (var i = 0; i + 1 < win.length; i += 2) nx.push(at(win[i]) < at(win[i + 1]) ? [win[i], win[i + 1]] : [win[i + 1], win[i]]);
      pr = nx;
    }
    return pr;
  };
  // week n's matchups, [n, team, team]: Fantrax's schedule, which stops at the regular season, then the playoff bracket
  E.weekGames = function (n) {
    var r = (DP.meta.h2h || []).filter(function (g) { return g[0] === n; });
    return r.length || n <= E.REG_WEEKS ? r : (E.poPairs(n - 1) || []).map(function (m) { return [n, m[0], m[1]]; });
  };
  // the champion once the last playoff week is over, else null
  E.champion = function () { var wi = E.NW - 1, p = E.poWeeks()[wi] && E.poPairs(wi); return p && p.length === 1 ? E.poWinner(p[0][0], p[0][1], wi) : null; };
  // a team whose season is finished while others still play: seeds settled without it, or beaten in a finished playoff week
  E.poOut = function (t) {
    var s = E.poSeeds(); if (!s) return false;
    if (s.indexOf(t) >= ((DP.meta.playoffs || {}).teams || 8)) return true;
    for (var wi = E.REG_WEEKS; wi < E.NW && E.poWeeks()[wi]; wi++) if ((E.poPairs(wi) || []).some(function (m) { return m.indexOf(t) >= 0 && E.poWinner(m[0], m[1], wi) !== t; })) return true;
    return false;
  };
  // Win-now weight: what one more category win this season is worth to a team, relative to the league average.
  // Title odds behave like a softmax of team strength, so d(title odds)/d(strength) is proportional to p(1-p): steep for
  // the few real contenders, close to zero for everyone else. A floor keeps some credit for this-season production
  // (it can be flipped at the deadline). Later seasons: the same curve on each roster's projected strength, shrunk
  // toward 1 (rosters change a lot), so future value counts about the same for every team.
  E.CONTEND = { floor: 0.2, shrink: 0.4, contender: 1.5, bubble: 0.6 };
  // win-now weights from every team's title odds (in E.teams order): p(1-p) over its league average, with the floor
  E.winNowWeights = function (p) {
    var K = E.CONTEND, n = p.length, g = p.map(function (x) { return x * (1 - x); }), m = sum(g) / n || 1;
    return g.map(function (x) { return K.floor + (1 - K.floor) * x / m; });
  };
  E.contention = function () {
    if (E._cont && E._cont.v === E.version) return E._cont.d;
    var K = E.CONTEND, teams = E.teams, n = teams.length, sim = E.openSim(), by = {};
    sim.forEach(function (r) { by[r.t] = r; });
    var S = teams.map(function (t) { return E.windowStrength(t); });
    var soft = function (xs, b) { var m = Math.max.apply(null, xs), e = xs.map(function (x) { return Math.exp(b * (x - m)); }), z = sum(e); return e.map(function (v) { return v / z; }); };
    var c0 = teams.map(function (t) { return by[t].champ; }), s0 = S.map(function (s) { return s[0]; });
    // fit beta (title odds per WAR of lineup strength) to this season's sim by maximum likelihood (golden section)
    var ll = function (b) { var p = soft(s0, b); return sum(c0.map(function (c, i) { return c * Math.log(Math.max(1e-12, p[i])); })); };
    var a = 0, b = 0.5, gr = (Math.sqrt(5) - 1) / 2;
    for (var it = 0; it < 60; it++) { var x1 = b - gr * (b - a), x2 = a + gr * (b - a); if (ll(x1) > ll(x2)) b = x2; else a = x1; }
    var beta = (a + b) / 2;
    // (this season's auction still to come: its odds are as unsure as the next season's are now, so its weights are pulled toward 1 as well)
    var lev = E.winNowWeights, due = E.auctionDue(0) ? 1 : 0, shr = function (y) { return Math.pow(K.shrink, y + due); };
    var k0 = lev(c0).map(function (k) { return due ? 1 + shr(0) * (k - 1) : k; }), share = [c0], ks = [k0];
    for (var y = 1; y < E.YEARS.length; y++) {
      var py = soft(S.map(function (s) { return s[y]; }), beta), w = shr(y);
      share.push(py); ks.push(lev(py).map(function (k) { return 1 + w * (k - 1); }));
    }
    // the status is about the season a deal still helps: this one, or, once it is over, the next (its title share, on the
    // same scale: k without the shrink)
    var y0 = E.seasonOver() && E.YEARS.length > 1 ? 1 : 0, real = {}; E.baseSim().forEach(function (r) { real[r.t] = r; });
    var d = {};
    teams.forEach(function (t, i) {
      var k = ks.map(function (row) { return row[i]; }), sh = share.map(function (row) { return row[i]; });
      var R = real[t], gone = by[t].champ > 0 && !R.champ;   // knocked out of the playoffs
      // (a season whose auction is still to come has no status: the title share would only count who has the most players signed)
      var tierY = function (y) { if (y < 2 && E.auctionDue(y)) return 'early'; var lv = 1 + (k[y] - 1) / shr(y); return !y && gone ? 'out' : lv >= K.contender ? 'contender' : lv >= K.bubble ? 'bubble' : 'out'; };
      // rising: within 3 seasons the core already under contract projects a title share 1.5x the league average
      var riseY = function (y) { for (var yy = y + 1; yy <= y + 3; yy++) if (sh[yy] >= 1.5 / n && sh[yy] > sh[y]) return yy; return null; };
      // at(y): the status for season y (0 = this one), as the trade pages need it once a deal can only help the next
      var at = function (y) { return { y: y, tier: tierY(y), rise: riseY(y), odds: y ? sh[y] : R.champ, k: k[y] }; }, A = at(y0);
      d[t] = { t: t, champ: R.champ, po: R.po, y0: y0, odds: A.odds, k: k, share: sh, tier: A.tier, rise: A.rise, strength: S[i], at: at };
    });
    d._beta = beta;
    E._cont = { v: E.version, d: d };
    return d;
  };
  E.TIER = { contender: 'Contender', bubble: 'In the mix', out: 'Not contending', early: 'Auction to come' };
  // What incoming / outgoing players are worth to ONE team, given its roster, needs and window ("use value"):
  //   2026-27: change in expected category wins with weekly lineups re-optimised (E.gain: depth, positions, category fit)
  //   later:   change in the team's best projected 12F/6D/2G WAR (seasons it controls the player)
  //   each season x that team's win-now weight for the season, minus the cap cost counted by the lens, discounted.
  // punt (optional, category keys): the team gives those categories up, so they count for nothing in its gain this
  // season (the category wins in the others) and in later seasons' strength (E.puntShare); the Trade Finder's punt lens
  E.useValue = function (team, add, remove, L, punt) {
    L = E.tradeL(L); add = add || []; remove = remove || [];
    var c = E.contention()[team], ids = {}, minS = E.RULES.minSalary, P = punt && punt.length ? punt : null;
    remove.forEach(function (p) { ids[p.id] = 1; });
    var before = E.rosters[team], after = before.filter(function (p) { return !ids[p.id]; }).concat(add);
    var sB = E.windowStrength(team, before, P), sA = E.windowStrength(team, after, P);
    var g0 = 0, by0 = null;   // by0: this season's change by category, all 15
    if (add.length || remove.length) {
      var gg = E.gain(team, add, remove); by0 = gg.byCat;
      g0 = P ? sum(gg.byCat.filter(function (_, i) { return P.indexOf(E.CATS[i].k) < 0; })) : gg.total;
    }
    var cost = function (list, y) { return sum(list.map(function (p) { var v = p.yCost && p.yCost[y]; return typeof v === 'number' ? Math.max(0, v - minS) : 0; })); };
    var out = { now: 0, later: 0, total: 0, byYear: [], k: c.k, tier: c.tier, g0: g0, by0: by0 }, rem = E.remFrac();
    for (var y = 0; y < E.YEARS.length; y++) {
      var dl = y === 0 ? g0 : sA[y] - sB[y], dc = (cost(add, y) - cost(remove, y)) * L.lam / E.dpwY(y) * (y === 0 ? rem : 1);
      var v = Math.pow(L.disc, y) * c.k[y] * (dl - dc) * (y === 0 ? L.now : 1);
      out.byYear.push(v); out.total += v; if (y === 0) out.now += v; else out.later += v;
    }
    return out;
  };
  // use value of a whole trade for every team in it (picks count at their lens value: a future asset is worth
  // about the same to everyone)
  E.tradeUse = function (moves, L) {
    L = E.tradeL(L);
    var out = {}, teams = [];
    moves.forEach(function (m) { [m.from, m.to].forEach(function (t) { if (teams.indexOf(t) < 0) teams.push(t); }); });
    teams.forEach(function (t) {
      var add = moves.filter(function (m) { return m.to === t && m.asset.kind === 'player'; }).map(function (m) { return m.asset.p; });
      var rem = moves.filter(function (m) { return m.from === t && m.asset.kind === 'player'; }).map(function (m) { return m.asset.p; });
      var u = E.useValue(t, add, rem, L), pk = 0;
      moves.forEach(function (m) { if (m.asset.kind === 'pick') { var v = E.pickValue(m.asset.pk, L); if (m.to === t) pk += v; if (m.from === t) pk -= v; } });
      u.picks = pk; u.total += pk; u.later += pk;
      // cap space in the deal: worth what that much salary room is to this team for the rest of the season
      var capIn = 0;
      moves.forEach(function (m) { if (m.asset.kind === 'cap') { if (m.to === t) capIn += m.asset.amt; if (m.from === t) capIn -= m.asset.amt; } });
      u.capIn = capIn; u.cap = u.k[0] * L.now * (L.lam || 0) * capIn / E.dollarPerWAR * E.remFrac();
      u.total += u.cap; u.now += u.cap;
      out[t] = u;
    });
    return out;
  };
  // how much more a player is worth in `team`'s window than in his current team's (standalone yearly values x the
  // two teams' win-now weights; quick screen, the Trade Finder does the exact roster-fit math)
  E.valueGap = function (p, team, L) {
    L = E.tradeL(L);
    if (!p.yVal || !p.gm || p.gm === team) return 0;
    var C = E.contention(), a = C[team], b = C[p.gm], g = 0;
    var rem = E.remFrac();
    for (var y = 0; y < p.yVal.length; y++) g += Math.pow(L.disc, y) * (a.k[y] - b.k[y]) * p.yVal[y] * (y === 0 ? rem * L.now : 1);
    return g;
  };

  // ---------------------------------------------------------------- Monte Carlo season
  // precompute per team-week sampling params, then simulate the regular season + 8-team playoff
  E.simSeason = function (opts) {
    opts = opts || {};
    var N = opts.n || 2000, weeksBy = opts.weeks || E.baseline, R = stream(opts.seed || 20262027);
    // opts.force = { 'week|teamA|teamB': 1 (A wins) or -1 (B wins) }: that matchup is re-drawn until the picked side wins
    // (Scenario Builder). Without it the random stream is exactly the same as before. The first draw comes from the main
    // stream and the re-draws from streams of their own (one per season, matchup and side), so every other game and season
    // uses the same random numbers as the run without the pick and the difference is the pick's effect, not a new draw
    // (ninth data audit: the re-draws shifted the main stream, so teams outside the picked matchup moved by about 1 point of
    // title odds on noise alone).
    var force = opts.force && Object.keys(opts.force).length ? opts.force : null, SEED0 = opts.seed || 20262027, sn = 0;
    var nPO = opts.playoffTeams || DP.meta.playoffs.teams, noise = opts.noise === undefined ? E.SEASON_NOISE : opts.noise;
    var teams = E.teams, nt = teams.length, idx = {};
    teams.forEach(function (t, i) { idx[t] = i; });
    var act = opts.fromScratch ? null : E.actual(), done = act ? act.done : 0;
    drawSetup(); var P = teams.map(function (t) { return weeksBy[t].map(function (agg, w) { return w < done ? null : drawFrom(agg); }); });   // [team][week still to play]
    // playoff weeks already played (opts.poOpen: play them out as if they were still to come)
    var poWk = act && !opts.poOpen ? E.poWeeks() : {};
    var fin0 = act && done >= E.REG_WEEKS ? E.poSeeds() : null;   // the standings are final: level teams in Fantrax's order (E.poSeeds), not by wins or a coin flip
    var games = DP.meta.h2h.filter(function (g) { return g[0] - 1 >= done; }).map(function (g) { return [g[0] - 1, idx[g[1]], idx[g[2]]]; });
    var W0 = teams.map(function (t) { return act && act.rec[t] ? act.rec[t].W : 0; });
    var L0 = teams.map(function (t) { return act && act.rec[t] ? act.rec[t].L : 0; });
    var T0 = teams.map(function (t) { return act && act.rec[t] ? act.rec[t].T : 0; });
    var res = teams.map(function () {
      return { W: 0, L: 0, T: 0, seed: new Array(nt).fill(0), po: 0, r2: 0, fin: 0, champ: 0, first: 0, last: 0, slot: new Array(nt).fill(0),
        opp: [] };
    });
    // stakes: every team's playoff odds (and the two sides' title odds) if a matchup of the first unplayed week goes one way or
    // the other, and playoff odds for the week after it (the Weekly Preview). In each season the matchup is re-decided both ways
    // (the played result stands for the side that won it, the other side's win is re-drawn from a stream of its own) with
    // everything else in the season held: exactly what picking the result does (opts.force), so the Weekly Preview, the Draft
    // Race and the Scenario Builder say the same. Until 2026-12-23 it counted the seasons the team happened to lose in: few of
    // them, and mostly its weaker ones (losing says it was the kind of season where it's weak), so the odds after a loss came out
    // too low: 67% for a team that lands on 71% when the week is simply lost. The main stream, and so every other number, is the
    // same with it on. Off for what-ifs (a picked result, changed lineups), which don't show it.
    // opts.cheer: also hand back what each matchup of the first unplayed week does to every team's playoff odds.
    var lev = done < E.REG_WEEKS ? done : -1, lev2 = done + 1 < E.REG_WEEKS ? done + 1 : -1, played = new Int32Array(games.length);
    var both = opts.cheer || (opts.stakes === undefined ? !force && !opts.weeks : opts.stakes) ? games.map(function (g, i) { return i; }).filter(function (i) { return games[i][0] === lev || games[i][0] === lev2; }).map(function (i) {
      return { g: i, w: 0, l: 0, a: new Array(nt).fill(0), b: new Array(nt).fill(0), ca: new Array(nt).fill(0), cb: new Array(nt).fill(0) };
    }) : [];
    var minGP = E.RULES.goalieMinGP;
    // playoff seeding: division winners take the top seeds when the league says so, then everyone else by record
    var divOf = teams.map(function (t) { return ((DP.league.fantrax || {}).divisions || {})[t] || ''; });
    var divSeed = (DP.meta.playoffs || {}).divisionWinnersTopSeeds && divOf.some(Boolean);
    var seedTeams = function (order) {
      if (!divSeed) return order;
      var seen = {}, winners = [];
      order.forEach(function (ti) { if (divOf[ti] && !seen[divOf[ti]]) { seen[divOf[ti]] = 1; winners.push(ti); } });
      return winners.concat(order.filter(function (ti) { return winners.indexOf(ti) < 0; }));
    };
    E.seedTeams = function (codes) { return seedTeams(codes.map(function (c) { return idx[c]; })).map(function (i) { return teams[i]; }); };
    var NC = E.NC, eps = new Float64Array(nt), z14 = new Float64Array(nt), VA = new Float64Array(16), VB = new Float64Array(16), AUX = stream(1);
    var GW = Int32Array.from(games, function (g) { return g[0]; }), GX = Int32Array.from(games, function (g) { return g[1]; }), GY = Int32Array.from(games, function (g) { return g[2]; });
    var PX = games.map(function (g) { return P[g[1]][g[0]]; }), PY = games.map(function (g) { return P[g[2]][g[0]]; });
    var pick = force ? games.map(function (g) { return force[(g[0] + 1) + '|' + teams[g[1]] + '|' + teams[g[2]]] || 0; }) : null;
    var meet = function (gi, S) { var x = GX[gi], y = GY[gi]; drawWeek(PX[gi], eps[x], S, VA, false); drawWeek(PY[gi], eps[y], S, VB, false); return weekScore(VA, VB, minGP); };
    // matchup gi of this season with `side` (1 = the first team, -1 = the second) winning it: as played if it did, else re-drawn
    // until it does (never in 80 tries: the closest it came)
    var decide = function (gi, side, r0) {
      if (side * (won(r0) - lost(r0)) > 0) return r0;
      var h = Math.imul(sn + 1, 0x9E3779B1) ^ Math.imul(gi + 1, 0x85EBCA6B) ^ (side > 0 ? 0x5bd1e995 : 0xC2B2AE35) ^ SEED0;
      h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D);
      AUX.s[0] = (h ^ h >>> 13) || 1; AUX.has = false;
      for (var n = 0, best = 0, by = -99, r, d; n < 80; n++) {
        r = meet(gi, AUX); d = side * (won(r) - lost(r));
        if (d > 0) return r;
        if (d > by) { best = r; by = d; }
      }
      return best;
    };
    // this season's record, win % (pct; flip = the coin flip in it), the order by record and the seeds, each kept in one array for all seasons
    var W = new Float64Array(nt), L = new Float64Array(nt), T = new Float64Array(nt), pct = new Float64Array(nt), flip = new Float64Array(nt), order = new Int32Array(nt), seedO = new Int32Array(nt);
    var pct2 = new Float64Array(nt), ord2 = new Int32Array(nt), top2 = new Int32Array(nt), place = new Int32Array(nt), at0 = new Float64Array(3), at1 = new Float64Array(3);
    var flip0 = fin0 && teams.map(function (t) { return (1 - fin0.indexOf(t) / nt) * 1e-9; });
    var bestFirst = function (o, p) { for (var i = 1; i < nt; i++) { var t = o[i], v = p[t], j = i - 1; while (j >= 0 && p[o[j]] < v) { o[j + 1] = o[j]; j--; } o[j + 1] = t; } };   // (level ones keep their order)
    var dvOf = divOf.map(function (d) { return d ? divOf.indexOf(d) + 1 : 0; }), nDiv = divSeed ? dvOf.filter(function (d, i) { return d === i + 1; }).length : 0;
    var seedInto = function (o, out) {   // seedTeams, into an array that is there already
      if (!divSeed) { out.set(o); return; }
      var seen = 0, top = 0, n = 0, i, t;
      for (i = 0; i < nt; i++) { t = o[i]; if (dvOf[t] && !(seen & 1 << dvOf[t])) { seen |= 1 << dvOf[t]; top |= 1 << t; out[n++] = t; } }
      for (i = 0; i < nt; i++) if (!(top & 1 << o[i])) out[n++] = o[i];
    };
    // ties in category win %: more category wins first (as the standings pages sort), then a coin flip. The W term
    // (at most ~4e-5) stays below the smallest real gap in win % (half a category over a full season, ~1e-3)
    var pctOf = function (i) { return (W[i] + 0.5 * T[i]) / Math.max(1, W[i] + L[i] + T[i]) + (fin0 ? 0 : W[i] * 1e-7) + flip[i]; };
    var add = function (x, y, r, k) {   // the matchup's categories to the two teams' records (k = -1: taken off again)
      var a = won(r), b = lost(r), t = r & 31;
      W[x] += k * a; W[y] += k * b; T[x] += k * t; T[y] += k * t; L[x] += k * (NC - a - t); L[y] += k * (NC - b - t);
    };
    // can matchup g change who's in the playoffs (title: or their seeds) if `side` wins it? Most can't (half the teams are far
    // from the line), and then nothing needs re-drawing: the same numbers in half the time. Each side's possible category points
    // give the range its win % moves in (from where it is now); only teams inside a range can change places
    var nGMin = E.CATS.filter(function (c, i) { return E.GMIN[i]; }).length, ptsMin = Math.max(0, (NC - nGMin) / 2);
    var within = function (i, j, lo, hi, title) {   // in the range lo to hi, team i's (and j's): places that matter could change
      var n = 0, first = nt, last = -1, div = false;
      for (var k = 0; k < nt; k++) {
        var t = order[k]; if (t !== i && t !== j && !(pct[t] >= lo && pct[t] <= hi)) continue;
        n++; if (first === nt) first = k; last = k;
        for (var d = 0; d < nDiv; d++) if (seedO[d] === t) div = true;
      }
      if (n === 1) return false;                          // nobody to change places with
      if (first >= nPO && !div) return false;             // all of them out either way
      return title || last >= nPO - nDiv;                 // all of them in either way (their seeds can change)
    };
    var matters = function (gi, side, r0, title) {
      var x = GX[gi], y = GY[gi], a = won(r0), b = lost(r0), t = r0 & 31, up = side === 1;
      var dx = Math.max(1, W[x] + L[x] + T[x]), dy = Math.max(1, W[y] + L[y] + T[y]), px = (W[x] + 0.5 * T[x] - (a + 0.5 * t)) / dx, py = (W[y] + 0.5 * T[y] - (b + 0.5 * t)) / dy;
      var lx = Math.min(pct[x], px + (up ? ptsMin : 0) / dx) - 1e-4, hx = Math.max(pct[x], px + (up ? NC : NC / 2) / dx) + 1e-4;
      var ly = Math.min(pct[y], py + (up ? 0 : ptsMin) / dy) - 1e-4, hy = Math.max(pct[y], py + (up ? NC / 2 : NC) / dy) + 1e-4;
      if (lx <= hy && ly <= hx) return within(x, y, Math.min(lx, ly), Math.max(hx, hy), title);   // they can meet: one range
      return within(x, -1, lx, hx, title) || within(y, -1, ly, hy, title);
    };
    var isBoth = new Uint8Array(games.length); both.forEach(function (c) { isBoth[c.g] = 1; });
    var hold = function (k) { k[0] = R.s[0]; k[1] = R.z[0]; k[2] = R.has ? 1 : 0; }, back = function (k) { R.s[0] = k[0]; R.z[0] = k[1]; R.has = k[2] === 1; };
    var season = function () { // one simulated season (a function so the async form below can run it in slices)
      var t, k, gi, r;
      normals(R, z14, nt); for (t = 0; t < nt; t++) eps[t] = noise * z14[t];
      W.set(W0); L.set(L0); T.set(T0); if (both.length) gone.fill(0);
      for (gi = 0; gi < GW.length; gi++) {
        r = meet(gi, R);
        if (pick && pick[gi]) r = decide(gi, pick[gi], r);
        if (isBoth[gi]) played[gi] = r;
        add(GX[gi], GY[gi], r, 1);
      }
      for (t = 0; t < nt; t++) { var c = unif(R); flip[t] = flip0 ? flip0[t] : c * 1e-9; pct[t] = pctOf(t); order[t] = t; }
      bestFirst(order, pct); seedInto(order, seedO); hold(at0);   // (at0: where the playoffs' random numbers start)
      for (k = 0; k < nt; k++) {
        t = order[k]; place[t] = k; var z = res[t]; z.W += W[t]; z.L += L[t]; z.T += T[t];
        res[seedO[k]].seed[k]++; if (nPO >= 2 && k < nPO) res[seedO[k]].po++;
      }
      res[order[0]].first++; res[order[nt - 1]].last++;
      var champ = playoffs(seedO, true);
      if (!both.length) return;
      hold(at1);
      for (var i = 0; i < both.length; i++) {
        var B = both[i], x = GX[B.g], y = GY[B.g], r0 = played[B.g], title = GW[B.g] === lev;
        if (won(r0) > lost(r0)) B.w++; else if (won(r0) < lost(r0)) B.l++;
        for (var side = 1; side >= -1; side -= 2) {
          var top = seedO, ch = champ; r = side * (won(r0) - lost(r0)) > 0 || !matters(B.g, side, r0, title) ? r0 : decide(B.g, side, r0);
          if (r !== r0) {
            add(x, y, r0, -1); add(x, y, r, 1);
            pct2.set(pct); pct2[x] = pctOf(x); pct2[y] = pctOf(y); ord2.set(order); bestFirst(ord2, pct2); seedInto(ord2, top2); top = top2;
            add(x, y, r, -1); add(x, y, r0, 1);
            // title odds (this week's matchups): the playoffs again with the same random numbers when the seeds changed
            if (title && nPO >= 2) for (k = 0; k < nPO && k < nt; k++) if (top[k] !== seedO[k]) { back(at0); ch = playoffs(top, false); break; }
          }
          var po = side === 1 ? B.a : B.b;
          for (k = 0; k < nPO && k < nt; k++) po[top[k]]++;
          if (ch >= 0) (side === 1 ? B.ca : B.cb)[ch]++;
        }
      }
      back(at1);
    };
    // a season's n-th playoff game between x (the higher seed) and y: who goes through. The stakes play the bracket again from other
    // seeds with the same random numbers: a game that comes back is the same game (kept: gone[n, x, y], cleared every season), a new
    // one starts where the n-th game's numbers did (gameAt)
    // (the round being played has a known chance for each side: the seasons are shared out by it, in steps that fall evenly between 0 and 1
    // and differ from game to game. By plain chance 1,500 seasons came out 2 points off: 78% in the bracket, 80% in the table under it)
    var share = function (n) { return (0.5 + sn * Math.sqrt([2, 3, 5, 7, 11, 13, 17][n])) % 1; };
    var over = {}, gameAt = [0, 1, 2, 3, 4, 5, 6].map(function () { return new Float64Array(3); }), gone = new Int8Array(7 * nt * nt);
    var play = function (x, y, wi, n, first) {
      if (poWk[wi]) { var w = wi + '|' + x + '|' + y; return over[w] === undefined ? (over[w] = E.poWinner(teams[x], teams[y], wi) === teams[y] ? y : x) : over[w]; }   // (already played)
      if (opts.round) { if (opts.round.wi === wi) { var pg = opts.round.p[teams[x] + '|' + teams[y]]; if (pg !== undefined) return share(n) < pg ? x : y; } }
      else if (both.length) { var k = (n * nt + x) * nt + y; if (first) hold(gameAt[n]); else if (gone[k]) return gone[k] - 1; else back(gameAt[n]); }
      drawWeek(P[x][wi], eps[x], R, VA, false); drawWeek(P[y][wi], eps[y], R, VB, false);
      var r = weekScore(VA, VB, minGP), g = lost(r) > won(r) ? y : x; if (k !== undefined) gone[k] = g + 1; return g;
    };
    // the league's bracket from config/league.json (seed pairs, 1-based), as the Playoff Picture draws it
    var cfgBr = (DP.meta.playoffs || {}).bracket, w0 = E.REG_WEEKS;
    var br = nPO === 8 ? (cfgBr && cfgBr.length === 4 ? cfgBr.map(function (m) { return [m[0] - 1, m[1] - 1]; }) : [[0, 7], [3, 4], [2, 5], [1, 6]]) : nPO === 4 ? [[0, 3], [1, 2]] : null;
    var RX = new Int32Array(nt), RY = new Int32Array(nt), WN = new Int32Array(nt), LO = new Int32Array(nt), seedAt = new Int32Array(nt), slotNext = 0;
    // league draft order: non-playoff teams 1..(n-nPO) worst first, then playoff teams by round of elimination
    // (earlier exit picks earlier; ties by worse regular-season record first), champion picks last
    var out = function (n) {   // the round's n losers (LO)
      for (var i = 0; i < n; i++) { var t = LO[i], j = i - 1; while (j >= 0 && place[LO[j]] < place[t]) { LO[j + 1] = LO[j]; j--; } LO[j + 1] = t; }
      for (i = 0; i < n; i++) res[LO[i]].slot[slotNext++]++;
    };
    var met = function (t, rn, u) { var o = res[t].opp; (o[rn] = o[rn] || new Array(nt).fill(0))[u]++; };
    // the playoffs from the seeds S: config/league.json's bracket (1v8, 4v5, 3v6, 2v7) in week 25; winners meet in week 26; final
    // week 27. Returns the champion; `count` adds the season to the totals (the stakes above only want the champion)
    var playoffs = function (S, count) {
      if (nPO < 2) return -1;
      var i, k, t;
      for (t = 0; t < nt; t++) seedAt[t] = nt; for (i = 0; i < nPO && i < nt; i++) seedAt[S[i]] = i;
      if (count) { slotNext = Math.max(0, nt - nPO); for (i = nt - 1, k = 0; i >= 0; i--) if (seedAt[order[i]] === nt) res[order[i]].slot[k++]++; }
      if (nPO === 6) { // byes for seeds 1-2 (not this league's format; kept for what-ifs). Draft slots as in the league
        // format (ninth data audit: this branch returned before them, so the what-if showed pick #0.0 for everyone)
        var q1 = play(S[2], S[5], w0, 0, count), q2 = play(S[3], S[4], w0, 1, count);
        if (count) { LO[0] = q1 === S[2] ? S[5] : S[2]; LO[1] = q2 === S[3] ? S[4] : S[3]; out(2); [S[0], q2, S[1], q1].forEach(function (x) { res[x].r2++; }); }
        var f1 = play(S[0], q2, w0 + 1, 2, count), f2 = play(S[1], q1, w0 + 1, 3, count);
        if (count) { LO[0] = f1 === S[0] ? q2 : S[0]; LO[1] = f2 === S[1] ? q1 : S[1]; out(2); }
        var ch6 = seedAt[f1] < seedAt[f2] ? play(f1, f2, w0 + 2, 4, count) : play(f2, f1, w0 + 2, 4, count);
        if (count) { res[f1].fin++; res[f2].fin++; res[ch6 === f1 ? f2 : f1].slot[slotNext++]++; res[ch6].slot[slotNext++]++; res[ch6].champ++; }
        return ch6;
      }
      for (i = 0; i < br.length; i++) { RX[i] = S[br[i][0]]; RY[i] = S[br[i][1]]; }
      for (var n = br.length, rn = 0, wk = w0, gm = 0; ; rn++, wk++) {
        // who each team meets in each round (Playoff Picture's likeliest opponents; no random draw, so the numbers stay the same)
        if (count) for (i = 0; i < n; i++) { met(RX[i], rn, RY[i]); met(RY[i], rn, RX[i]); }
        for (i = 0; i < n; i++) { WN[i] = play(RX[i], RY[i], Math.min(wk, E.NW - 1), gm++, count); LO[i] = WN[i] === RX[i] ? RY[i] : RX[i]; }
        if (count) {
          out(n);
          if (n === 2) { res[WN[0]].fin++; res[WN[1]].fin++; }
          if (rn === 0) for (i = 0; i < n; i++) res[WN[i]].r2++;   // reached round 2 (a 4-team what-if: the final)
          if (n === 1) { res[WN[0]].champ++; res[WN[0]].slot[slotNext++]++; }
        }
        if (n === 1) return WN[0];
        for (i = 0; i < n; i += 2) { var a = WN[i], b = WN[i + 1], up = seedAt[a] < seedAt[b]; RX[i >> 1] = up ? a : b; RY[i >> 1] = up ? b : a; }
        n >>= 1;
      }
    };
    var finish = function () {
      // team i's stakes in week wk's matchup: {pW, pL} how often it wins and loses it, odds with the week won and lost in every season
      var stakesOf = function (i, wk, title) {
        var c = both.filter(function (x) { var g = games[x.g]; return g[0] === wk && (g[1] === i || g[2] === i); })[0]; if (!c || !c.w || !c.l) return null;
        var f = games[c.g][1] === i;
        return { wk: wk, pW: (f ? c.w : c.l) / N, pL: (f ? c.l : c.w) / N, poW: (f ? c.a : c.b)[i] / N, poL: (f ? c.b : c.a)[i] / N,
          chW: title ? (f ? c.ca : c.cb)[i] / N : 0, chL: title ? (f ? c.cb : c.ca)[i] / N : 0 };
      };
      var out = teams.map(function (t, i) {
        var r = res[i];
        return { t: t, W: r.W / N, L: r.L / N, T: r.T / N, pct: (r.W + 0.5 * r.T) / Math.max(1, r.W + r.L + r.T),
          seed: r.seed.map(function (x) { return x / N; }), po: r.po / N, r2: r.r2 / N, fin: r.fin / N, champ: r.champ / N,
          first: r.first / N, last: r.last / N, slot: r.slot.map(function (x) { return x / N; }),
          // opp[round] = { team: chance of meeting it in that round } (round 0 = the first playoff week), 0.5% and up
          opp: r.opp.map(function (o) { var m = {}; o.forEach(function (x, j) { if (x / N >= 0.005) m[teams[j]] = Math.round(x / N * 1e4) / 1e4; }); return m; }),
          avgSeed: r.seed.reduce(function (a, x, k) { return a + x * (k + 1); }, 0) / N,
          stakes: lev >= 0 ? stakesOf(i, lev, true) : null, stakesNext: lev2 >= 0 ? stakesOf(i, lev2, false) : null };
      }).sort(function (a, b) { return b.pct - a.pct; });
      out.done = done;
      // cheer: [{wk, a, b, pA, pB (chance each side wins it), a wins: {team: playoff odds}, b wins: {...}}]
      if (opts.cheer) out.cheer = both.filter(function (c) { return games[c.g][0] === lev; }).map(function (c) {
        var m = function (cnt) { var o = {}; teams.forEach(function (t, i) { o[t] = cnt[i] / N; }); return o; };
        return { wk: lev, a: teams[games[c.g][1]], b: teams[games[c.g][2]], pA: c.w / N, pB: c.l / N, poA: m(c.a), poB: m(c.b) };
      });
      return out;
    };
    // opts.round = { wi: week index, p: { 'higher seed|lower seed': chance the higher seed goes through } }: the playoff round
    // being played, decided by its live score instead of last night's projection of the whole week (DP.getSim)
    // opts.then: run the seasons a slice at a time and hand the result to opts.then (a phone stays responsive; the
    // random stream, and so every number, is the same as the one-go form). opts.alive: return false to give up.
    // A slice is about 40 ms of seasons (a fixed 100 a slice was 0.13-0.18 s each on a phone-speed CPU: Draft Race's
    // "What a win costs"); opts.step = a fixed number of seasons a slice instead. opts.fail: called when a later slice breaks off
    // (an error in the first one comes back to the caller, as without opts.then), or whoever waits would never hear of it.
    if (opts.then) {
      var s0 = 0, step = opts.step || 0, later = false, whole = null;
      (function slice() {
        if (opts.alive && !opts.alive()) return;   // the page that asked has gone: stop
        try {
          if (step) for (var e = Math.min(N, s0 + step); s0 < e; s0++) { sn = s0; season(); }
          else for (var t0 = Date.now(); s0 < N;) { sn = s0; season(); s0++; if (Date.now() - t0 > 40) break; }
          if (s0 >= N) whole = finish();
        } catch (err) { if (later && opts.fail) opts.fail(err); throw err; }
        if (s0 < N) { later = true; setTimeout(slice, 0); } else opts.then(whole);
      })();
      return null;
    }
    for (; sn < N; sn++) season();
    return finish();
  };

  // ---------------------------------------------------------------- live scoreboard (week in progress)
  E.dayIndex = function (iso) { return Math.round((new Date(iso + 'T12:00:00Z').getTime() - E.seasonStart) / 864e5); };
  // expected games for a player from day d0 to the end of week wi. `today` = { d: day index of the game day in
  // progress, left: { NHL team: share of its game still to play } }: a game being played counts for what is left of
  // it, a finished one for nothing (its stats are already in the totals), one that hasn't started in full.
  E.gamesFrom = function (p, wi, d0, today, set) {
    if (!p.r || !p.nt26) return { m: 0, v: 0, N: 0 };
    var w = E.weeks[wi], end = w.d0 + w.days - 1, N = 0, Ni = 0;   // Ni = whole games still to start (goalie GP counts)
    var od = E.omDay[p.nt26], k = od ? {} : null;
    var add = function (day, x) { if (!k || !od[day]) return; OPP_KEYS.forEach(function (q) { k[q] = (k[q] || 0) + x * od[day][q]; }); };
    (DP.nhl.sched[p.nt26] || []).forEach(function (r) {
      if (today && r[0] === today.d) { var lf = today.left[p.nt26]; if (lf === undefined) { N++; Ni++; add(r[0], 1); } else { N += lf; add(r[0], lf); } }
      else if (r[0] >= d0 && r[0] <= end) { N++; Ni++; add(r[0], 1); }
    });
    if (k) { if (N > 0) OPP_KEYS.forEach(function (q) { k[q] = (k[q] || N) / N; }); else k = null; }
    // tonight's game for a goalie whose club has a starter listed (sq = his chance to start it: 1 or 0 once one is confirmed); wt = its weight in N
    var sq = sgStart(p, today), wt = 0;
    if (sq !== undefined) (DP.nhl.sched[p.nt26] || []).forEach(function (r) { if (r[0] === today.d) { var lf = today.left[p.nt26]; wt = lf === undefined ? 1 : lf; } });
    if (!wt) sq = undefined;
    if (p._ib && sq !== 1) {   // on the injury list (E.games): the chance he is back by each game left
      var bs = [], ws = [], bw = [], lam = injLam(p, set);
      (DP.nhl.sched[p.nt26] || []).forEach(function (r) {
        var b = p._ib[r[0]] || 0; b += lam * (1 - b);
        if (today && r[0] === today.d) { if (sq !== undefined) b = Math.min(1, b * sgOther(p, today)); var lf = today.left[p.nt26]; if (lf === undefined) { bs.push(b); ws.push(1); bw.push(b); } else if (lf > 0) { bs.push(b); ws.push(lf); } }
        else if (r[0] >= d0 && r[0] <= end) { bs.push(b); ws.push(1); bw.push(b); }
      });
      var x = injGames(bs, ws, p._al, false), xp = p.G ? injGames(bw, null, p._al, true) : null;
      return { m: x.m, v: x.v, N: N, Ni: Ni, k: k, pmf: xp ? xp.pmf : undefined };
    }
    var a = p._ib ? p._al : p.avail;   // (listed as tonight's starter while on the injury list: he is back)
    if (sq === undefined) return { m: N * a, v: N * a * (1 - a), N: N, Ni: Ni, k: k };
    var pmf;
    if (wt === 1) { pmf = binomPmf(Ni - 1, a); if (sq) { pmf.push(0); pmf = pmf.map(function (x, i) { return x * (1 - sq) + (i ? pmf[i - 1] * sq : 0); }); } }   // a game not started yet is a whole start
    else pmf = binomPmf(Ni, a);                                             // one in progress isn't in Ni
    return { m: (N - wt) * a + wt * sq, v: (N - wt) * a * (1 - a) + wt * wt * sq * (1 - sq), N: N, Ni: Ni, k: k, pmf: pmf, sg: sq };
  };
  // Tonight's starting goalies as listed by Daily Faceoff (sc.live.sg from the live job: {NHL team: [[first seen,
  // goalie, 'C' confirmed / 'L' likely / '' not yet, NHL id], ...]}, the last entry current). sgStart = the chance that he
  // starts tonight: 1 or 0 once one is confirmed. A "Likely" listing held for 47 of 48 clubs on the first nine nights, one without a
  // label for 101 of 141 (tools/research/starting_goalies.py --check; docs/BUILD_NOTES.md "Starting goalies"), and neither depends on
  // how often he starts otherwise. What is left is shared among the club's others by their usual starts (sgOther).
  // E.SG_HOLD = null: only a confirmed listing counts, as until December 26, 2026 (docs/MODEL_CHANGES.md, 11)
  E.SG_HOLD = { L: 0.95, '': 0.7 };
  function sgNow(p, today) { var h = today && today.sg && p.G && p.nt26 ? today.sg[p.nt26] : null, e = h && h.length ? h[h.length - 1] : null; return e && (e[2] === 'C' || E.SG_HOLD) ? e : null; }
  function sgHim(p, e) { return e[3] !== null && e[3] !== undefined && String(e[3]) === String(p.nhl); }
  // by how much the listing of a teammate moves a goalie's usual share: to nothing once that one is confirmed, else to his part of what is
  // left, among the club's goalies who aren't listed (their usual shares don't add up to one start by themselves)
  var sgClubs = null, sgClubsP = null;
  function sgOther(p, today) {
    var e = sgNow(p, today); if (!e || sgHim(p, e)) return 1;
    if (e[2] === 'C') return 0;
    if (sgClubsP !== E.P) { sgClubsP = E.P; sgClubs = {}; E.P.forEach(function (x) { if (x.G && x.nt26) (sgClubs[x.nt26] = sgClubs[x.nt26] || []).push(x); }); }
    var rest = sgClubs[p.nt26].reduce(function (n, x) { return sgHim(x, e) ? n : n + (x._ib ? (x._ib[today.d] || 0) * x._al : x.avail || 0); }, 0);
    return rest > 0 ? sgLeft(e) / rest : 1;
  }
  function sgLeft(e) { return 1 - E.SG_HOLD[e[2] === 'L' ? 'L' : '']; }
  function sgStart(p, today) {
    var e = sgNow(p, today); if (!e) return undefined;
    if (e[2] === 'C') return sgHim(p, e) ? 1 : 0;
    if (sgHim(p, e)) return p._ib ? undefined : 1 - sgLeft(e);   // (on the injury list and not confirmed: the chance that he is back decides)
    return p.avail * sgOther(p, today);
  }
  E.sgStart = sgStart;
  // the rest of the week for the players active in Fantrax this period (weekly lock: the lineup can't change)
  // asLocked: build it from the locked lineup's own players (a past week: some may have been traded since)
  E.restWeek = function (team, wi, d0, activeIds, today, asLocked) {
    var only = {}, set = !!(activeIds && activeIds.length); (activeIds || []).forEach(function (id) { only[id] = 1; });
    var ros = asLocked && activeIds && activeIds.length ? activeIds.map(function (id) { return E.byId[id]; }).filter(Boolean) : E.rosters[team] || [], lu = E.lineup(ros, wi, activeIds && activeIds.length ? { only: only } : null), agg = emptyAgg();
    lu.F.concat(lu.D).forEach(function (x) { addSkater(agg, x.p, E.gamesFrom(x.p, wi, d0, today, set)); });
    // goalies: the starts still to come (agg.m, agg.gpmf), and apart from them the games they are playing right now (agg.on)
    agg.on = []; var done = today && Object.assign({}, today, { left: Object.keys(today.left).reduce(function (o, t) { o[t] = 0; return o; }, {}) });
    lu.G.forEach(function (x) { var o = goalieOn(x.p, today, set); if (o) agg.on.push(o); addGoalie(agg, x.p, E.gamesFrom(x.p, wi, d0, done || today, set)); });
    agg.r = ratios(agg); agg.lu = lu;
    return agg;
  };
  // the game a goalie's team is playing right now, or null: { lf: share of it left, p: chance he is the one in net, w: his chance
  // of the win from here, sho: of the shutout, ga, sa, vGA, vSA, cv: the rest of its goals and shots against, cur: his line is in
  // the totals already }. The feed gives the win and the shutout at the final horn only and E.liveOdds drew whole starts only,
  // so from puck drop to the horn tonight's goalies counted for nothing (projected wins fell by one at every puck drop, and
  // on the week's last night a level W category read as a sure tie. 2026-12-23).
  // His chance of the win: the goals still to come as a normal margin that gives his usual win share at 0-0 with the whole game
  // left, from the score now (sc.live.games). OT and the shootout count as 3 minutes left
  function goalieOn(p, today, set) {
    var t = p.r && p.nt26, lf = t && today ? today.left[t] : undefined; if (lf === undefined) return null;
    var row = (today.games || []).filter(function (g) { return g.a === t || g.h === t; })[0], live = row && row.st === 'live';
    if (row ? !live : !(lf > 0)) return null;
    if (!(lf > 0)) lf = 0.05;
    var gl = today.gl || {}, rows = Object.keys(gl).filter(function (id) { return gl[id].length === 9 && gl[id][0] === t && gl[id][8] > 0; });
    var mine = rows.indexOf(String(p.nhl)) >= 0 ? gl[p.nhl] : null, sq = sgStart(p, today), b = p._ib ? p._ib[today.d] || 0 : 1;
    var relief = rows.filter(function (id) { return !gl[id][3]; });
    var inNet = rows.length ? (!mine ? 0 : rows.length === 1 ? 1 : relief.length === 1 ? (mine[3] ? 0 : 1) : 1 / rows.length)
      : sq !== undefined ? sq : p._ib ? (b + injLam(p, set) * (1 - b)) * p._al : p.avail;
    if (!inNet) return null;
    var r = gRates(p, { k: (E.omDay[t] || {})[today.d] }), q = 1 - r.sv, sd = Math.sqrt(2 * E.lg.gaa * lf), w = Math.max(0.01, Math.min(0.99, r.w)), d = row && row.as !== null && row.as !== undefined && row.hs !== null && row.hs !== undefined ? (row.a === t ? 1 : -1) * (row.as - row.hs) : null;
    return { p: inNet, lf: lf, cur: !!mine, w: d === null ? w : E.Phi((d + invPhi(w) * Math.sqrt(2 * E.lg.gaa) * lf) / sd),
      sho: mine && (mine[5] > 0 || rows.length > 1) ? 0 : Math.pow(r.sho, lf),
      ga: r.ga * lf, sa: r.sa * lf, vSA: r.sa * E.SA_DISP * lf, vGA: (q * q * r.sa * E.SA_DISP + r.sa * r.sv * q) * E.GA_VAR * lf, cv: q };
  }
  E.goalieOn = goalieOn;
  var CUR_KEYS = ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W', null, null, 'SHO'];
  E.curRatios = function (t) {
    return { GAA: t.GTOI > 0 ? t.GA * 60 / t.GTOI : null, SV: t.SA > 0 ? 1 - (t.GA - (t.SVx || 0)) / t.SA : null };
  };
  // each side's totals so far this week (E.liveOdds, E.liveNow)
  var liveCur = function (a, b, sc) {
    var TA = sc.teams[a] || { tot: {}, active: [] }, TB = sc.teams[b] || { tot: {}, active: [] };
    var zero = { PtD: 0, G: 0, A: 0, GA2: 0, PIM: 0, SOG: 0, STP: 0, Hit: 0, Blk: 0, Tk: 0, Cor: 0, W: 0, GA: 0, SA: 0, SHO: 0, GGP: 0, GTOI: 0 };
    return { TA: TA, TB: TB, ca: Object.assign({}, zero, TA.tot), cb: Object.assign({}, zero, TB.tot) };
  };
  var nowCat = function (t, r, c) { return c === 12 ? r.GAA : c === 13 ? r.SV : t[CUR_KEYS[c]]; };
  // the score as it stands, without simulating the rest of the week: what E.liveScore reads (who leads each category
  // now, and the goalie games for the minimum once the week is over). Pages draw it first and add the odds after
  E.liveNow = function (a, b, sc) {
    var L = liveCur(a, b, sc), rA = E.curRatios(L.ca), rB = E.curRatios(L.cb);
    return { cats: E.CATS.map(function (cat, c) { return { a: nowCat(L.ca, rA, c), b: nowCat(L.cb, rB, c) }; }), ggpA: L.ca.GGP, ggpB: L.cb.GGP, final: !!sc.final };
  };
  // current totals + a Monte Carlo of the rest of the week -> projected finals, per-category and matchup win odds
  E.liveOdds = function (a, b, sc, n) {
    var wi = sc.week - 1, d0 = sc.to ? E.dayIndex(sc.to) + 1 : E.weeks[wi].d0, today = null;
    if (sc.final) d0 = E.weeks[wi].d0 + E.weeks[wi].days;            // week over: nothing left to simulate
    else if (sc.live && sc.live.date) { today = { d: E.dayIndex(sc.live.date), left: sc.live.left || {}, sg: sc.live.sg || null, gl: sc.live.gl || null, games: sc.live.games || null }; d0 = today.d + 1; }
    var L = liveCur(a, b, sc), TA = L.TA, TB = L.TB, ca = L.ca, cb = L.cb;
    var ra = E.restWeek(a, wi, d0, TA.active, today, sc.hist), rb = E.restWeek(b, wi, d0, TB.active, today, sc.hist);
    drawSetup();
    var R = stream(sc.week * 1009 + 17), minGP = E.RULES.goalieMinGP, NC = E.NC, two = new Float64Array(2);
    n = n || 4000;
    // what doesn't change from draw to draw, worked out once per team (the loop below runs thousands of times per matchup)
    var KEY = ['PtD', 'G', 'A', null, 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
    var ready = function (cur, rest) {
      var m = rest.m, v = rest.v, acc = 0, cdf = Float64Array.from(rest.gpmf, function (x) { acc += x; return acc; }), k = cdf.length, of = function (f) { return Float64Array.from(KEY, function (q) { return q ? f(q) : 0; }); };
      // g starts drawn below, so the goalie totals use the per-start spread (gs) and goals against follow the shots
      // against drawn with them (the weekly model's covariance); E.LIVE_GS = false: the old independent draws
      var gv = E.LIVE_GS && rest.gs ? rest.gs : null, b = gv && gv.SA > 0 ? gv.GASA / gv.SA : 0, q = gv || v, per = function (f) { var o = new Float64Array(k); for (var g = 0; g < k; g++) o[g] = f(m.GGP > 0 ? g / m.GGP : 0); return o; };
      return { cur: of(function (q) { return cur[q]; }), m: of(function (q) { return m[q]; }), sd: of(function (q) { return Math.sqrt(v[q]); }), ga2: cur.GA2 - 2 * cur.G - cur.A, cdf: cdf, sho: shoOf(rest),
        gs: !!gv, b: b, W: cur.W, SA: cur.SA, GA: cur.GA, SHO: cur.SHO, GGP: cur.GGP, mins: cur.GTOI / 60, SVx: cur.SVx || 0,
        wm: per(function (x) { return m.W * x; }), ws: per(function (x) { return Math.sqrt(q.W * x); }), sm: per(function (x) { return m.SA * x; }), ss: per(function (x) { return Math.sqrt(q.SA * x); }),
        gm: per(function (x) { return m.GA * x; }), gs2: per(function (x) { return Math.sqrt((gv ? Math.max(0, gv.GA - b * gv.GASA) : v.GA) * x); }),
        on: rest.on.map(function (o) { return { p: o.p, w: o.w, sho: o.sho, ga: o.ga, cv: o.cv, sa: o.sa, lf: o.lf, cur: o.cur, s: Math.sqrt(o.vSA), g: Math.sqrt(Math.max(0, o.vGA - o.cv * o.cv * o.vSA)) }; }) };
    };
    var draw = function (P, out) {   // the finished week into out: 15 categories (no goalie time or shots: GAA, SV% = NaN) and out[15], its goalie games
      var m = P.m, sd = P.sd, cur = P.cur, u = unif(R), g = 0, top = P.cdf.length - 1, c;
      while (g < top && u > P.cdf[g]) g++;
      normals(R, ZS, 12);   // the rest of the week's skater categories move together (E.CAT_LOAD)
      var f = ZS[0];
      for (c = 0; c < 10; c++) if (c !== 3) out[c] = cur[c] + Math.max(0, Math.round(m[c] + sd[c] * (LOAD[c] * f + REST[c] * ZS[c + 1])));
      out[3] = P.ga2 + 2 * out[1] + out[2];
      out[10] = cur[10] + (m[10] + sd[10] * (LOAD[10] * f + REST[10] * ZS[11]));
      var W = P.W, sa = P.SA, ga = P.GA, sho = P.SHO, ggp = P.GGP + g, mins = P.mins + g;
      if (g) {
        normals(R, ZG, 4);
        W += Math.max(0, Math.round(P.wm[g] + P.ws[g] * ZG[0]));
        if (P.gs) { var dSA = P.ss[g] * ZG[1]; sa += Math.max(1, P.sm[g] + dSA); ga += Math.max(0, P.gm[g] + P.b * dSA + P.gs2[g] * ZG[2]); }
        else { ga += Math.max(0, P.gm[g] + P.gs2[g] * ZG[1]); sa += Math.max(1, P.sm[g] + P.ss[g] * ZG[2]); }
        sho += E.shoDraw(P.sho, g, ZG[3]);
      }
      for (var i = 0; i < P.on.length; i++) {   // the game he is playing now (goalieOn): the same draws whether he is in net or not
        var o = P.on[i], net = unif(R) < o.p, win = unif(R) < o.w, shut = unif(R) < o.sho; normals(R, two, 2);
        if (!net) continue;
        var dS = o.s * two[0], gx = Math.max(0, o.ga + o.cv * dS + o.g * two[1]);
        if (win) W++;
        if (shut) sho++; else ga += gx;
        sa += Math.max(0, o.sa + dS); mins += o.lf; if (!o.cur) ggp++;
      }
      out[11] = W; out[12] = mins > 0 ? ga / mins : NaN; out[13] = sa > 0 ? 1 - (ga - P.SVx) / sa : NaN;   // SVx: E.weekVec
      out[14] = sho; out[15] = ggp;
    };
    var catW = new Array(NC).fill(0), catT = new Array(NC).fill(0), sumA = new Float64Array(NC), sumB = new Float64Array(NC), cntA = new Int32Array(NC), cntB = new Int32Array(NC);
    var win = 0, loss = 0, tie = 0, catL = new Array(NC).fill(0), samp = [], pa = ready(ca, ra), pb = ready(cb, rb), x = new Float64Array(16), y = new Float64Array(16);
    for (var s = 0; s < n; s++) {
      draw(pa, x); draw(pb, y);
      var wa = 0, wb = 0, fa = x[15] < minGP, fb = y[15] < minGP, short = fa || fb, rv = s < 400 ? [] : null, r;
      for (var c = 0; c < NC; c++) {
        var X = x[c], Y = y[c];
        if (X === X) { sumA[c] += X; cntA[c]++; }
        if (Y === Y) { sumB[c] += Y; cntB[c]++; }
        if (short && GOF[c]) r = fa && fb ? -2 : fa ? -1 : 1;
        else r = X === Y || X !== X || Y !== Y ? 0 : (LOWF[c] ? X < Y : X > Y) ? 1 : -1;
        if (r === 1) { wa++; catW[c]++; } else if (r === -1) { wb++; catL[c]++; } else if (r === 0) catT[c]++;
        if (rv) rv.push(r);
      }
      if (wa > wb) win++; else if (wb > wa) loss++; else tie++;
      if (rv) samp.push(rv);
    }
    var rA = E.curRatios(ca), rB = E.curRatios(cb), now = nowCat;
    return {
      cats: E.CATS.map(function (cat, c) {
        return { a: now(ca, rA, c), b: now(cb, rB, c), pa: cntA[c] ? sumA[c] / cntA[c] : null, pb: cntB[c] ? sumB[c] / cntB[c] : null, pw: catW[c] / n, pt: catT[c] / n, pl: catL[c] / n };
      }),
      // whole-week category results from the first simulated weeks (1 a wins, -1 b wins, 0 tie, -2 both short of the
      // goalie minimum): a season playout draws one of these, so categories that move together stay together
      samp: samp,
      win: win / n, loss: loss / n, tie: tie / n, ggpA: ca.GGP, ggpB: cb.GGP, final: !!sc.final, restA: ra, restB: rb,
      left: [ra, rb].map(function (rest) { // games still to play this week: skater games (scheduled) and expected goalie starts
        var sk = 0; rest.lu.F.concat(rest.lu.D).forEach(function (x) { sk += E.gamesFrom(x.p, wi, d0, today).N; });
        return { sk: Math.round(sk * 10) / 10, g: rest.m.GGP + sum(rest.on.map(function (o) { return o.p * o.lf; })) };
      })
    };
  };
  E.liveScore = function (odds) { // current category score (who leads each category right now)
    // once the week is over the goalie minimum decides its goalie categories (E.GMIN: a team short of it loses them;
    // both short: both lose, counted for neither), as in the standings (E.catResults)
    var wa = 0, wb = 0, t = 0, minGP = E.RULES.goalieMinGP, fa = odds.final && odds.ggpA < minGP, fb = odds.final && odds.ggpB < minGP;
    odds.cats.forEach(function (x, c) {
      if (E.GMIN[c] && (fa || fb)) { if (!(fa && fb)) { if (fa) wb++; else wa++; } return; }
      if (x.a === null || x.b === null || x.a === x.b) { t++; return; }
      if (E.CATS[c].low ? x.a < x.b : x.a > x.b) wa++; else wb++;
    });
    return [wa, wb, t];
  };

  // ---------------------------------------------------------------- weeks played: real category results
  // DP.league.hist = every finished week (each team's locked Fantrax lineup x NHL stats that week, built nightly).
  var HKEYS = ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W', null, null, 'SHO'];
  E.weekVec = function (tot) { // the 15 category values of one team-week (ratio cats from the raw goalie totals)
    var v = HKEYS.map(function (k) { return k ? (tot[k] || 0) : null; });
    v[10] = Math.round(v[10]);
    v[12] = tot.GTOI > 0 ? tot.GA * 60 / tot.GTOI : null;
    // SVx = the NHL's saves minus (shots - goals): a goal isn't always a shot on goal, so saves/shots (what the NHL and
    // Fantrax score) can sit a bit above 1 - GA/SA. Weeks saved before it was kept count it as 0.
    v[13] = tot.SA > 0 ? 1 - (tot.GA - (tot.SVx || 0)) / tot.SA : null;
    v.ggp = tot.GGP || 0;
    return v;
  };
  // A matchup's result from team t's seat: categories it won, categories the other team won, and level. The league counts categories only, so whoever won
  // more of them has the week. In the standings (g.sa, g.sb) a category both lost (both teams under the goalie minimum) is a loss for each: 5-6-4 against
  // 4-7-4 there, "won 5-4-4" here
  E.seat = function (g, t) { var a = g.a === t, m = a ? g.sa : g.sb, o = a ? g.sb : g.sa; return { W: m.W, L: o.W, T: m.T }; };
  E.lostByBoth = function (g) { return Math.max(0, E.NC - g.sa.W - g.sb.W - g.sa.T); };
  // the categories the goalie minimum decides, in words ("GAA and SV%", or "all four goalie categories")
  E.gMinLabel = function () {
    var l = E.CATS.filter(function (c, i) { return E.GMIN && E.GMIN[i]; }).map(function (c) { return c.l; });
    if (l.length === 4) return 'all four goalie categories';
    return l.length ? l.slice(0, -1).join(', ') + (l.length > 1 ? ' and ' : '') + l[l.length - 1] : 'no categories';
  };
  E.gMinWhy = function () { // where the scope comes from, for the rules text
    var kept = E.CATS.filter(function (c, i) { return c.grp === 'G' && !(E.GMIN && E.GMIN[i]); }).map(function (c) { return c.l; });
    return kept.length ? 'as Fantrax scores it: ' + kept.join(' and ') + ' still count as played. The commissioner\'s note of September 25, 2026 said all four; one setting in the league file switches the site to that' : 'commissioner, September 25, 2026';
  };
  // one matchup, category by category, from a's side: 1 win, -1 loss, 0 tie, -2 both lose (both missed the goalie minimum)
  E.catResults = function (va, vb) {
    var minGP = E.RULES.goalieMinGP, fa = va.ggp < minGP, fb = vb.ggp < minGP;
    return E.CATS.map(function (cat, c) {
      if (E.GMIN[c] && (fa || fb)) return fa && fb ? -2 : fa ? -1 : 1;
      var x = va[c], y = vb[c];
      if (x === null || y === null || Math.abs(x - y) < 1e-9) return 0;
      return (cat.low ? x < y : x > y) ? 1 : -1;
    });
  };
  // a matchup whose official (Fantrax) score differs from the rebuilt categories: the close calls in the rebuild that
  // could account for it, when one category moving explains the difference. Returns the closest ({c, z}: margin over
  // that week's spread of the 14 teams; Cor's margin counts a third, as it is estimated) with .list = up to two
  // candidates within 0.6 of a spread, else null
  E.offGuess = function (w, g) {
    if (!g || !g.off || !g.rb) return null;
    var a = g.rb.a, o = g.sa, d = { W: o.W - a.W, L: o.L - a.L, T: o.T - a.T };
    if (Math.abs(d.W) + Math.abs(d.L) + Math.abs(d.T) !== 2) return null;
    var from = d.W === -1 ? 1 : d.L === -1 ? -1 : d.T === -1 ? 0 : null;
    if (from === null) return null;
    var cand = [];
    E.CATS.forEach(function (cat, c) {
      if (g.r[c] !== from) return;
      var x = w.vec[g.a][c], y = w.vec[g.b][c];
      if (x === null || y === null || x === undefined || y === undefined) return;
      var v = E.teams.map(function (t) { return w.vec[t][c]; }).filter(function (q) { return q !== null && q !== undefined && !isNaN(q); });
      var m = sum(v) / Math.max(1, v.length), sd = Math.sqrt(sum(v.map(function (q) { return (q - m) * (q - m); })) / Math.max(1, v.length)) || 1;
      cand.push({ c: c, z: Math.abs(x - y) / sd / (cat.k === 'Cor' ? 3 : 1) });
    });
    if (!cand.length) return null;
    cand.sort(function (p, q) { return p.z - q.z || (E.CATS[q.c].k === 'Cor') - (E.CATS[p.c].k === 'Cor'); });
    var best = cand[0];
    best.list = cand.filter(function (x, i) { return i < 2 && (i === 0 || x.z < 0.6); });
    return best;
  };
  // every finished week scored on the real schedule, plus per-team category records, weekly averages, ranks and
  // "all-play" (how often a team's number would have beaten each other team's that week: strength without schedule luck)
  E.history = function () {
    var src = DP.league.hist || [], sc = DP.league.score;
    if (E._hist && E._hist.v === E.version && E._hist.src === src && E._hist.sc === sc) return E._hist.d;
    var teams = E.teams, nT = teams.length, NC = E.NC;
    var list = src.map(function (h) { return { n: h.n, from: h.from, to: h.to, final: h.final, cor: h.cor, tot: h.teams }; });
    if (sc && sc.final && sc.teams && !sc.est && !list.some(function (w) { return w.n === sc.week; })) {   // just ended, not archived yet (an estimate never counts)
      var tt = {}; Object.keys(sc.teams).forEach(function (t) { tt[t] = sc.teams[t].tot; });
      list.push({ n: sc.week, from: sc.from, to: sc.to, final: false, cor: sc.cor, tot: tt });
    }
    list = list.filter(function (w) { return teams.every(function (t) { return w.tot[t]; }); }).sort(function (a, b) { return a.n - b.n; });
    var rec = {}, ap = {}, sumTot = {}, wl = {}, wlRb = {}, exp = {}, fxW = DP.league.fxWeeks || {}, nFx = 0, nOff = 0;
    teams.forEach(function (t) {
      rec[t] = []; ap[t] = new Array(NC).fill(0); sumTot[t] = {}; wl[t] = { W: 0, L: 0, T: 0 }; wlRb[t] = { W: 0, L: 0, T: 0 }; exp[t] = 0;
      for (var c = 0; c < NC; c++) rec[t].push([0, 0, 0]);
    });
    var nReg = 0;
    list.forEach(function (w) {
      var mm = DP.meta.h2h.filter(function (g) { return g[0] === w.n; });
      w.vec = {}; teams.forEach(function (t) { w.vec[t] = E.weekVec(w.tot[t]); if (mm.length) Object.keys(w.tot[t]).forEach(function (k) { sumTot[t][k] = (sumTot[t][k] || 0) + w.tot[t][k]; }); });
      w.games = mm.map(function (g) {
        var r = E.catResults(w.vec[g[1]], w.vec[g[2]]), a = { W: 0, L: 0, T: 0 }, b = { W: 0, L: 0, T: 0 };
        r.forEach(function (x, c) {
          if (x === 1) { a.W++; b.L++; rec[g[1]][c][0]++; rec[g[2]][c][1]++; }
          else if (x === -1) { a.L++; b.W++; rec[g[1]][c][1]++; rec[g[2]][c][0]++; }
          else if (x === 0) { a.T++; b.T++; rec[g[1]][c][2]++; rec[g[2]][c][2]++; }
          else { a.L++; b.L++; rec[g[1]][c][1]++; rec[g[2]][c][1]++; }
        });
        // Fantrax's official score for the matchup (the change in its standings that week, DP.league.fxWeeks) when on
        // file: it is the result. The categories (r) stay rebuilt; when the two disagree (a near-tie in estimated Cor,
        // a late stat correction) the rebuilt score is kept as rb and the matchup is flagged off
        var x = { a: g[1], b: g[2], r: r, sa: a, sb: b }, oa = fxW[w.n] && fxW[w.n][g[1]], ob = fxW[w.n] && fxW[w.n][g[2]];
        if (oa && ob) {
          x.fx = 1; nFx++;
          if (oa[0] !== a.W || oa[1] !== a.L || oa[2] !== a.T) {
            x.off = 1; nOff++; x.rb = { a: a, b: b };
            x.sa = { W: oa[0], L: oa[1], T: oa[2] }; x.sb = { W: ob[0], L: ob[1], T: ob[2] };
          }
        }
        ['W', 'L', 'T'].forEach(function (k) { wl[g[1]][k] += x.sa[k]; wl[g[2]][k] += x.sb[k]; wlRb[g[1]][k] += a[k]; wlRb[g[2]][k] += b[k]; });
        return x;
      });
      w.fx = w.games.length > 0 && w.games.every(function (g) { return g.fx; });
      if (!w.games.length) return;
      nReg++;
      // all-play: each team's categories against the other 13 teams' numbers that week
      w.ap = {};
      teams.forEach(function (t) {
        var row = new Array(NC).fill(0);
        teams.forEach(function (u) {
          if (u === t) return;
          E.catResults(w.vec[t], w.vec[u]).forEach(function (x, c) { row[c] += x === 1 ? 1 : x === 0 ? 0.5 : 0; });
        });
        w.ap[t] = row.map(function (x) { return x / (nT - 1); });
        w.ap[t].forEach(function (x, c) { ap[t][c] += x; exp[t] += x; });
      });
    });
    // the average week: a 7-day week's worth of the regular season's totals, as E.teamCats has the weeks to come. Playoff
    // weeks stay out (half the teams don't set a lineup for them) and a two-week week isn't one big week
    var avg = {}, rank = {}, rankT = {}, z = {}, days = sum(list.map(function (w) { return w.games.length ? E.weeks[w.n - 1].days : 0; }));
    teams.forEach(function (t) {
      var S = sumTot[t], n = days / 7 || 1;
      avg[t] = HKEYS.map(function (k) { return k ? (S[k] || 0) / n : null; });
      avg[t][12] = S.GTOI > 0 ? S.GA * 60 / S.GTOI : null;
      avg[t][13] = S.SA > 0 ? 1 - (S.GA - (S.SVx || 0)) / S.SA : null;   // saves / shots, as the weekly vectors (fifth data audit)
      rank[t] = new Array(NC); rankT[t] = new Array(NC); z[t] = new Array(NC);
      if (nReg) ap[t] = ap[t].map(function (x) { return x / nReg; });
    });
    for (var c = 0; c < NC; c++) {
      var low = E.CATS[c].low, val = function (t) { var x = avg[t][c]; return x === null ? (low ? Infinity : -Infinity) : x; };
      teams.slice().sort(function (a, b) { return low ? val(a) - val(b) : val(b) - val(a); }).forEach(function (t, i) { rank[t][c] = i + 1; });
      // the rank to show: teams with exactly the same number share it (rank above is a strict order, for sorting)
      teams.forEach(function (t) { rankT[t][c] = 1 + teams.filter(function (u) { return low ? val(u) < val(t) : val(u) > val(t); }).length; });
      var vals = teams.map(function (t) { return avg[t][c]; }).filter(function (x) { return x !== null; });
      var m = sum(vals) / (vals.length || 1), sd = Math.sqrt(sum(vals.map(function (q) { return (q - m) * (q - m); })) / (vals.length || 1)) || 1;
      teams.forEach(function (t) { var x = avg[t][c]; z[t][c] = x === null ? 0 : (low ? m - x : x - m) / sd; });
    }
    // how close the rebuilt records are to the Fantrax standings (they differ by a few near-ties in estimated Cor):
    // the rebuilt scores (wlRb), before Fantrax's official weekly scores replace them; fx/off = matchups with an
    // official score on file / where it differs from the rebuild
    var chk = null, st = DP.league.standings || [];
    if (st.length && nReg) {
      var d = 0, played = 0;
      st.forEach(function (r) { var x = wlRb[r.t]; if (x) { d += Math.abs(x.W - r.W) + Math.abs(x.L - r.L) + Math.abs(x.T - r.T); played += r.W + r.L + r.T; } });
      // a flipped result moves one team's W and L by one each: |dW| + |dL| = 2 for each team-category result that differs
      if (played === nReg * NC * nT) chk = { diff: d / 2, of: played, fx: nFx, off: nOff };
    }
    var luck = {}; teams.forEach(function (t) { luck[t] = nReg ? wl[t].W + wl[t].T / 2 - exp[t] : 0; });
    var res = { weeks: list, n: list.length, nReg: nReg, rec: rec, avg: avg, rank: rank, rankT: rankT, z: z, ap: ap, wl: wl, wlRb: wlRb, allPlay: exp, luck: luck, check: chk, nFx: nFx, nOff: nOff };
    E._hist = { v: E.version, src: src, sc: sc, d: res };
    // playoff weeks: the bracket's matchups, kept apart (w.po) because they aren't in the standings, records or all-play
    // above. After the cache is set: the pairs of a later round come from the earlier rounds in it (E.poPairs)
    list.forEach(function (w) {
      if (w.n <= E.REG_WEEKS || w.games.length) return;
      w.ap = {}; teams.forEach(function (t) {
        var row = new Array(NC).fill(0);
        teams.forEach(function (u) { if (u !== t) E.catResults(w.vec[t], w.vec[u]).forEach(function (x, c) { row[c] += x === 1 ? 1 : x === 0 ? 0.5 : 0; }); });
        w.ap[t] = row.map(function (x) { return x / (nT - 1); });
      });
      w.po = E.weekGames(w.n).map(function (g) {
        var r = E.catResults(w.vec[g[1]], w.vec[g[2]]), a = { W: 0, L: 0, T: 0 }, b = { W: 0, L: 0, T: 0 };
        r.forEach(function (x) { if (x === 1) { a.W++; b.L++; } else if (x === -1) { a.L++; b.W++; } else if (x === 0) { a.T++; b.T++; } else { a.L++; b.L++; } });
        return { a: g[1], b: g[2], r: r, sa: a, sb: b, win: E.poWinner(g[1], g[2], w.n - 1) };   // win: level goes to the higher seed (a)
      });
    });
    return res;
  };
  // category strength for trade talk. mode: 'proj' = rest of season on current rosters (optimal lineups, projections
  // already blended with this season's play), 'act' = what the locked lineups actually did, 'blend' = both, with the
  // actual side counting more as weeks pile up (k = 6 weeks of projection weight).
  E.CAT_BLEND_K = 6;
  E.catStrength = function (mode) {
    var key = (mode || 'blend') + ':' + E.version + ':' + E.openFrom() + ':' + (DP.league.hist || []).length;
    E._cs = E._cs || {};
    if (E._cs[key]) return E._cs[key];
    var H = E.history(), P = E.teamCats(null, E.openFrom()), n = H.nReg, k = E.CAT_BLEND_K, wA = mode === 'act' ? 1 : mode === 'proj' || !n ? 0 : n / (n + k);
    if (mode === 'act' && !n) wA = 0;
    var z = {}, rank = {};
    E.teams.forEach(function (t) { z[t] = P.z[t].map(function (zp, c) { return wA * H.z[t][c] + (1 - wA) * zp; }); rank[t] = new Array(E.NC); });
    // teams with exactly the same strength share a rank (four teams with no shutouts all rank 11th, not 11th-14th in
    // config order: seventh data audit)
    for (var c = 0; c < E.NC; c++) E.teams.forEach(function (t) { rank[t][c] = 1 + E.teams.filter(function (u) { return z[u][c] > z[t][c]; }).length; });
    // the same strength in the category's own numbers: what a page shows next to these ranks, so that its order can be read from it (what
    // happened and what is projected, weighed as above, each by its distance from the league's average)
    var avg = {}, of = function (X, c) { var v = E.teams.map(function (t) { return X.avg[t][c]; }), m = sum(v) / v.length; return [m, Math.sqrt(sum(v.map(function (x) { return (x - m) * (x - m); })) / v.length)]; };
    E.teams.forEach(function (t) { avg[t] = (wA === 1 ? H : P).avg[t].slice(); });
    if (wA > 0 && wA < 1) for (c = 0; c < E.NC; c++) {
      var h = of(H, c), p = of(P, c), sd = wA * h[1] + (1 - wA) * p[1];
      E.teams.forEach(function (t) { avg[t][c] = wA * h[0] + (1 - wA) * p[0] + (E.CATS[c].low ? -1 : 1) * z[t][c] * sd; });
    }
    return (E._cs[key] = { mode: mode || 'blend', wA: wA, z: z, avg: avg, rank: rank, proj: P, hist: H });
  };
  // how well two teams' category strengths complement each other, and what each side has that the other needs.
  // Rank-based, so it stays informative early in the season: a category counts when one side is in the top half and
  // the other in the bottom half, weighted by how strong / how needy they are. A real fit runs both ways, so the score is
  // the geometric mean of what I can get and what I can give: nothing when one side has nothing. (Until Dec 23, 2026 it was the
  // smaller of the two plus a quarter of the total: the last-placed team, which needs everything and has nothing to give, came
  // first for five teams.) The last bit only puts the one-sided ones in order.
  E.partnerFit = function (me, other, S) {
    S = S || E.catStrength('blend');
    var n = E.teams.length, mid = (n + 1) / 2, strong = Math.ceil(n * 0.36), weak = Math.floor(n / 2) + 1;
    var need = function (r) { return Math.max(0, (r - mid) / (n - mid)); }, spare = function (r) { return Math.max(0, (mid - r) / (mid - 1)); };
    var get = [], give = [], gs = 0, vs = 0;
    E.CATS.forEach(function (cat, c) {
      var ra = S.rank[me][c], rb = S.rank[other][c];
      var g = need(ra) * spare(rb), v = spare(ra) * need(rb);
      gs += g; vs += v;
      if (rb <= strong && ra >= weak) get.push({ c: c, mine: ra, theirs: rb, w: g });
      if (ra <= strong && rb >= weak) give.push({ c: c, mine: ra, theirs: rb, w: v });
    });
    get.sort(function (x, y) { return y.w - x.w; }); give.sort(function (x, y) { return y.w - x.w; });
    return { t: other, score: 10 * (Math.sqrt(gs * vs) + 0.0005 * (gs + vs)), getScore: 10 * gs, giveScore: 10 * vs, get: get, give: give, strong: strong };
  };
  // a player's weekly contribution by category on the same scale as the team numbers (per 7-day week, rest of season)
  E.catContrib = function (p) {
    if (!p.r) return null;
    var from = Math.min(E.openFrom(), E.REG_WEEKS - 1), wk = E.REG_WEEKS - from, g = p.nt26 && E.wg[p.nt26] ? sum(E.wg[p.nt26].slice(from, E.REG_WEEKS)) / wk * p.avail : 0, r = p.r;
    if (p.G) return { g: g, v: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, r.w * g, r.gaa, r.sv, r.sho * g] };
    return { g: g, v: [r.PtD * g, r.G * g, r.A * g, (2 * r.G + r.A) * g, r.PIM * g, r.SOG * g, r.STP * g, r.Hit * g, r.Blk * g, r.Tk * g, r.Cor * g, 0, null, null, 0] };
  };

  // single-week Monte Carlo for the matchup page: P(win matchup), distribution of category score
  E.simWeek = function (A, B, n, seed) {
    drawSetup();
    var R = stream(seed || 7), minGP = E.RULES.goalieMinGP, a = drawFrom(A, true), b = drawFrom(B, true), x = new Float64Array(16), y = new Float64Array(16);
    var win = 0, loss = 0, tie = 0, cnt = new Int32Array(1024), seen = [], dist = {};   // cnt: how often each score came up, by won * 32 + lost
    for (var s = 0; s < n; s++) {
      drawWeek(a, 0, R, x, true); drawWeek(b, 0, R, y, true);
      var r = weekScore(x, y, minGP), wa = won(r), wb = lost(r), k = r >> 5;
      if (wa > wb) win++; else if (wb > wa) loss++; else tie++;
      if (!cnt[k]++) seen.push(k);
    }
    seen.forEach(function (k) { dist[(k >> 5) + '-' + (k & 31)] = cnt[k]; });
    return { win: win / n, loss: loss / n, tie: tie / n, dist: dist };
  };
})();
