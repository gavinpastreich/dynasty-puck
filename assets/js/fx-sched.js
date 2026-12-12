/* Dynasty Puck HQ - "Potential fantasy app replacement": the schedule maker. Fantrax draws the head-to-head schedule
   today; an app of our own would have to. This builds next season's regular season from the league's teams and
   divisions, either in this season's format (one full round robin, then the same rounds again until the weeks run out)
   or with division rivals played more often, and checks it: who meets whom how often, how far apart repeats are, and
   how strong each team's opponents are (next season's projected lineup strength, the HQ model). Saved in the sandbox
   only. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;

  // small seeded random numbers, so a draw can be shared as a link
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  // the circle method: n - 1 rounds for n teams (n even), each a list of index pairs; every pair meets once
  function circle(n) {
    var rounds = [], ids = [];
    for (var i = 0; i < n; i++) ids.push(i);
    for (var r = 0; r < n - 1; r++) {
      var rd = [];
      for (var k = 0; k < n / 2; k++) rd.push([ids[k], ids[n - 1 - k]]);
      rounds.push(rd);
      ids = [ids[0], ids[n - 1]].concat(ids.slice(1, n - 1));
    }
    return rounds;
  }

  // one division's round robin with the teams relabeled so that, for an odd-sized division, team i sits out round i
  // (the two teams sitting out, one per division, play each other). Returns {teams, rounds: [[[a, b], ...], ...]}
  function divRounds(L) {
    var k = L.length, odd = k % 2, R = circle(k + odd);
    if (!odd) return { teams: L, rounds: R.map(function (rd) { return rd.map(function (p) { return [L[p[0]], L[p[1]]]; }); }) };
    var bye = R.map(function (rd) { for (var i = 0; i < rd.length; i++) { if (rd[i][0] === k) return rd[i][1]; if (rd[i][1] === k) return rd[i][0]; } return -1; });
    return { teams: bye.map(function (i) { return L[i]; }), rounds: R.map(function (rd) { return rd.filter(function (p) { return p[0] < k && p[1] < k; }).map(function (p) { return [L[p[0]], L[p[1]]]; }); }) };
  }

  // the two divisions as lists of teams, when the league has exactly two of the same size
  function divisions() {
    var dv = ((DP.league.fantrax || {}).divisions) || {}, by = {};
    DP.E.teams.forEach(function (t) { if (dv[t]) (by[dv[t]] = by[dv[t]] || []).push(t); });
    var ks = Object.keys(by).sort();
    if (ks.length !== 2 || by[ks[0]].length !== by[ks[1]].length || by[ks[0]].length + by[ks[1]].length !== DP.E.teams.length) return null;
    return { names: ks, teams: [by[ks[0]], by[ks[1]]], of: dv };
  }

  // strength used for the fairness checks: next season's projected lineup WAR from today's rosters (E.windowStrength)
  function strengths() {
    var E = DP.E, s = {};
    E.teams.forEach(function (t) { var w = E.windowStrength(t); s[t] = w[1] !== undefined ? w[1] : w[0]; });
    return s;
  }
  // each team's average opponent strength minus the league's average team strength (WAR), and the spread
  function sos(weeks, S) {
    var E = DP.E, sum = {}, n = {}, avg = 0;
    E.teams.forEach(function (t) { sum[t] = 0; n[t] = 0; avg += S[t] / E.teams.length; });
    weeks.forEach(function (wk) { wk.forEach(function (g) { sum[g[0]] += S[g[1]]; n[g[0]]++; sum[g[1]] += S[g[0]]; n[g[1]]++; }); });
    var by = {}, v = [];
    E.teams.forEach(function (t) { by[t] = n[t] ? sum[t] / n[t] - avg : 0; v.push(by[t]); });
    return { by: by, spread: Math.max.apply(null, v) - Math.min.apply(null, v) };
  }

  // build one schedule: opt = {f: 'rr'|'div', W, d, late, fair, seed}. Returns {weeks: [[[a, b], ...], ...] in team
  // codes, note} or {err}
  function make(opt) {
    var E = DP.E, teams = E.teams, n = teams.length, W = opt.W, S = strengths();
    if (n % 2) return { err: 'The schedule maker needs an even number of teams.' };
    var tries = opt.fair ? 300 : 1, best = null;
    if (opt.f === 'rr') {
      for (var k = 0; k < tries; k++) {
        var r = rng(opt.seed * 1009 + k), T = shuffle(teams, r), R = circle(n), weeks = [];
        for (var w = 0; w < W; w++) weeks.push(R[w % (n - 1)].map(function (p) { return [T[p[0]], T[p[1]]]; }));
        var sp = sos(weeks, S).spread;
        if (!best || sp < best.sp - 1e-12) best = { weeks: weeks, sp: sp };
      }
      return { weeks: best.weeks };
    }
    var DV = divisions();
    if (!DV) return { err: 'More division games needs two divisions of the same size (config: Fantrax divisions).' };
    // d division cycles (each a full division round robin: k weeks for an odd division, where the two teams sitting out
    // play each other, k - 1 for an even one) plus cross-division weeks for the rest. Every cross game follows a "shift"
    // (A_i plays B_(i+s)); in a division cycle the shift is how far B's round order is turned against A's.
    var k0 = DV.teams[0].length, odd = k0 % 2, cyc = odd ? k0 : k0 - 1, d = opt.d, X = W - cyc * d;
    if (X < 0) return { err: d + ' division round robins take ' + cyc * d + ' weeks, more than ' + W + '.' };
    var nParts = opt.late ? d : d + 1, parts = [];
    for (var pi = 0; pi < nParts; pi++) parts.push(Math.floor(X / nParts) + (pi < X % nParts ? 1 : 0));
    if (opt.late) parts.push(0);
    for (var k2 = 0; k2 < tries; k2++) {
      var r2 = rng(opt.seed * 1009 + k2), A = divRounds(shuffle(DV.teams[0], r2)), B = divRounds(shuffle(DV.teams[1], r2));
      // shifts dealt in order (o, o+1, ...) by slot: each shift is used evenly, a cross pair that meets twice is k0
      // slots apart, and one division cycle rotates the next by at most parts + 1 rounds, keeping rematches 6+ weeks apart
      var o = Math.floor(r2() * k0), si = 0, nextShift = function () { return (o + si++) % k0; };
      var wk2 = [];
      var cross = function (s) { return A.teams.map(function (a, i) { return [a, B.teams[(i + s) % k0]]; }); };
      for (var c = 0; c <= d; c++) {
        for (var x = 0; x < parts[c]; x++) wk2.push(cross(nextShift()));
        if (c === d) break;
        var s0 = odd ? nextShift() : 0;
        for (var j = 0; j < cyc; j++) {
          var jb = (j + s0) % cyc, g = A.rounds[j].concat(B.rounds[jb]);
          if (odd) g.push([A.teams[j], B.teams[jb]]);
          wk2.push(g);
        }
      }
      var sp2 = sos(wk2, S).spread;
      if (!best || sp2 < best.sp - 1e-12) best = { weeks: wk2, sp: sp2 };
    }
    return { weeks: best.weeks };
  }

  // what a schedule looks like from each team's side
  function check(weeks, lastN) {
    lastN = lastN || 7;
    var E = DP.E, DV = divisions(), of = DV ? DV.of : {}, out = {}, pairs = {};
    E.teams.forEach(function (t) { out[t] = { t: t, div: 0, cross: 0, opp: {}, gap: 99, b2b: 0, lateDiv: 0 }; });
    var lastMet = {};
    weeks.forEach(function (wk, w) {
      wk.forEach(function (g) {
        var a = g[0], b = g[1], key = a < b ? a + '|' + b : b + '|' + a, same = of[a] && of[a] === of[b];
        pairs[key] = (pairs[key] || 0) + 1;
        [[a, b], [b, a]].forEach(function (x) {
          var o = out[x[0]];
          o.opp[x[1]] = (o.opp[x[1]] || 0) + 1;
          if (same) o.div++; else o.cross++;
          if (same && w >= weeks.length - lastN) o.lateDiv++;
        });
        if (lastMet[key] !== undefined) {
          var gp = w - lastMet[key];
          [a, b].forEach(function (t) { out[t].gap = Math.min(out[t].gap, gp); if (gp === 1) out[t].b2b++; });
        }
        lastMet[key] = w;
      });
    });
    E.teams.forEach(function (t) {
      var o = out[t];
      o.never = E.teams.filter(function (u) { return u !== t && !o.opp[u]; });
      o.twice = E.teams.filter(function (u) { return o.opp[u] >= 2; }).length;
      o.games = o.div + o.cross;
    });
    var gaps = E.teams.map(function (t) { return out[t].gap; });
    return { by: out, pairs: pairs, minGap: Math.min.apply(null, gaps), b2b: E.teams.reduce(function (s, t) { return s + out[t].b2b; }, 0) / 2 };
  }

  // this season's real (Fantrax) regular season, in the same shape
  function realWeeks() {
    var E = DP.E, reg = E.weeks.filter(function (w) { return !w.po; }).map(function (w) { return w.n; });
    return reg.map(function (n) { return DP.meta.h2h.filter(function (g) { return g[0] === n; }).map(function (g) { return [g[1], g[2]]; }); });
  }

  FX.schedMake = make; FX.schedCheck = check; FX.schedSos = sos; FX.schedStrengths = strengths; FX.schedReal = realWeeks;

  DP.pages['app-sched'] = {
    title: 'Schedule maker · app prototype',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q || {}, st = FX.st(), me = FX.me(), DV = divisions(), P = DP.meta.playoffs || {};
      var real = realWeeks(), W0 = real.length || 24;
      var f = q.f === 'div' && DV ? 'div' : 'rr';
      var W = Math.max(14, Math.min(30, +q.w || W0));
      var k0 = DV ? DV.teams[0].length : 7, cyc = k0 % 2 ? k0 : k0 - 1;
      var dMax = DV ? Math.max(1, Math.floor(W / cyc)) : 1;
      var d = Math.max(1, Math.min(dMax, +q.d || 2));
      var late = q.late === '1';
      var fair = q.fair === '1';
      var seed = Math.max(1, Math.floor(+q.s || 1));
      var go = function (ch) {
        var nq = { f: f === 'rr' ? null : f, w: W === W0 ? null : W, d: f === 'div' ? d : null, late: f === 'div' && late ? 1 : null, fair: fair ? 1 : null, s: seed === 1 ? null : seed };
        Object.keys(ch).forEach(function (k) { nq[k] = ch[k]; });
        return U.hash('app-sched', null, nq);
      };
      var nextYear = E.YEARS[1] || 'next season';
      var h = FX.head('📅 Schedule maker', 'Fantrax draws our head-to-head schedule today; an app of our own would have to draw it too. Pick a format, draw a schedule for ' + esc(nextYear) + ', and check it before it goes to the league: who meets whom, how far apart the repeats are, and whose opponents are tougher.');

      // ---- controls
      var seg = function (label, items) { return '<div class="fxlab-row"><span class="small muted">' + label + '</span><div class="seg" role="group" aria-label="' + esc(label) + '">' + items.map(function (x) { return '<a class="' + (x[2] ? 'on' : '') + '" href="' + x[1] + '"' + (x[2] ? ' aria-current="true"' : '') + '>' + x[0] + '</a>'; }).join('') + '</div></div>'; };
      h += '<div class="card"><h2>Format</h2>';
      h += seg('Matchups', [['Like this season <span class="faint">(round robin, then repeat)</span>', go({ f: null, d: null, late: null }), f === 'rr']].concat(DV ? [['More division games', go({ f: 'div', d: d }), f === 'div']] : []));
      h += '<div class="fxlab-row"><label class="small muted" for="sch-w">Regular-season weeks</label><select id="sch-w">' + [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28].map(function (x) { return '<option value="' + x + '"' + (x === W ? ' selected' : '') + '>' + x + (x === W0 ? ' (this season)' : '') + '</option>'; }).join('') + '</select><span class="small faint">then ' + ((P.weeks || []).length || 3) + ' playoff weeks</span></div>';
      if (f === 'div') {
        var dOpts = []; for (var di = 1; di <= dMax; di++) dOpts.push(di);
        h += seg('Games vs each division rival', dOpts.map(function (x) { return [x + '×', go({ d: x }), x === d]; }));
        // with odd divisions (7 + 7) each division week has one cross game: the two teams sitting out play each other
        h += seg('Rivalry finish', [['Off', go({ late: null }), !late], ['Last ' + cyc + ' weeks are division rounds <span class="faint">(' + (k0 % 2 ? (k0 - 1) + ' division games each, plus one cross game for the teams sitting out' : 'all division') + ')</span>', go({ late: 1 }), late]]);
      }
      h += seg('Strength of schedule', [['Luck of the draw', go({ fair: null }), !fair], ['Balanced <span class="faint">(fairest of 300 draws)</span>', go({ fair: 1 }), fair]]);
      h += '<div class="controls" style="margin-top:10px"><a class="btn" href="' + go({ s: (seed * 7919 + 13) % 99991 + 1 }) + '">🎲 Draw again</a> <button class="btn primary" type="button" id="sch-save">Save as ' + esc(nextYear) + '\'s schedule</button> <button class="btn ghost" type="button" id="sch-csv">Download CSV</button></div>';
      if (st.nextSched) h += '<p class="small">✅ Saved for ' + esc(nextYear) + ' ' + esc(FX.ago(st.nextSched.at)) + ' (' + esc(st.nextSched.label) + '). <a href="' + esc(st.nextSched.link) + '">Open the saved draw</a> · <a href="#/app-league">see it on Standings</a></p>';
      h += '</div>';

      var res = make({ f: f, W: W, d: d, late: late, fair: fair, seed: seed });
      if (res.err) { el.innerHTML = h + '<div class="callout warn">' + esc(res.err) + '</div>' + FX.sandboxNote(); FX.wire(el); wire(); return; }
      var weeks = res.weeks, C = check(weeks, cyc), S = strengths(), SO = sos(weeks, S);
      var CR = check(real, cyc), SR = real.length ? sos(real, S) : null;
      var perTeam = function () {
        if (f === 'rr') {
          var cyc = E.teams.length - 1, full = Math.floor(W / cyc), part = W - full * cyc;
          return 'Every team plays everyone ' + (full ? (full === 1 ? 'once' : full + ' times') : '') + (part ? (full ? ', then ' : '') + part + ' more of the same rounds' : '') + '.';
        }
        var cg = W - (k0 - 1) * d, base = Math.floor(cg / k0), ex = cg - base * k0;
        return 'Each team plays its ' + (k0 - 1) + ' division rivals ' + d + '× and the other division' + (base ? ' ' + base + '×' : '') + (ex ? (base ? ', plus ' : ': ') + ex + ' of those ' + k0 + ' ' + (base ? 'once more' : 'once') : '') + (base === 0 && ex < k0 ? ' (' + (k0 - ex) + ' never meet)' : '') + '.';
      };
      var tn = function (t) { return U.teamBadge(t, 'sm') + ' <b>' + esc(U.teamName(t)) + '</b>'; };
      var hard = E.teams.slice().sort(function (a, b) { return SO.by[b] - SO.by[a]; });
      h += '<div class="callout info small" style="margin-top:14px">' + perTeam() + ' Repeats are at least <b>' + C.minGap + ' week' + (C.minGap === 1 ? '' : 's') + '</b> apart' + (C.b2b ? ' (' + C.b2b + ' back-to-back)' : '') + '. Strength of schedule: the toughest is ' + tn(hard[0]) + ' (' + sgn(SO.by[hard[0]]) + '), the easiest ' + tn(hard[hard.length - 1]) + ' (' + sgn(SO.by[hard[hard.length - 1]]) + '); a spread of <b>' + U.fmt(SO.spread, 2) + ' WAR</b>' + (SR ? ' against ' + U.fmt(SR.spread, 2) + ' in this season\'s Fantrax schedule (same strengths)' : '') + '.' + (res.note ? ' ' + esc(res.note) : '') + '</div>';

      // ---- each team's side
      h += '<div class="card" style="margin-top:14px"><h2>Each team\'s schedule</h2><p class="hint">Opponent strength = the average projected ' + esc(nextYear) + ' lineup strength of a team\'s opponents (best 12 F, 6 D, 2 G by WAR from today\'s rosters, the HQ model) minus the league average. Rosters will change before then, so read it as a rough check, not a forecast.</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num" title="Average opponent strength minus the league average (projected lineup WAR)">Opp. strength</th>' + (DV ? '<th class="num" title="Division games">Div.</th><th class="num" title="Games against the other division">Other</th>' : '') + '<th class="num fx-wide" title="Opponents met two or more times">Twice+</th><th>Never meets</th><th class="num fx-wide" title="Fewest weeks between two games against the same team">Closest repeat</th>' + (DV ? '<th class="num fx-wide" title="Division games in the last ' + cyc + ' regular-season weeks">Div. games, last ' + cyc + '</th>' : '') + '</tr></thead><tbody>' +
        hard.map(function (t, i) {
          var o = C.by[t];
          return '<tr' + (t === me ? ' class="mine"' : '') + '><td data-l="Team">' + FX.chip(t, { resp: 1 }) + '</td><td class="num" data-l="Opp. strength"><span class="' + (i < 3 ? 'bad' : i >= hard.length - 3 ? 'good' : '') + '">' + sgn(SO.by[t]) + '</span></td>' + (DV ? '<td class="num" data-l="Division">' + o.div + '</td><td class="num" data-l="Other">' + o.cross + '</td>' : '') + '<td class="num fx-wide" data-l="Twice+">' + o.twice + '</td><td class="small" data-l="Never meets">' + (o.never.length ? o.never.map(function (u) { return esc(U.teamAbbr(u)); }).join(', ') : '<span class="faint">–</span>') + '</td><td class="num fx-wide" data-l="Closest repeat">' + (o.gap < 99 ? o.gap + ' wk' : '<span class="faint">–</span>') + '</td>' + (DV ? '<td class="num fx-wide" data-l="Div. games, last ' + cyc + '">' + o.lateDiv + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div><p class="small faint">Sorted toughest first. Red = the three toughest, green = the three easiest.</p></div>';

      // ---- the grid: team by week
      var abbr = function (t) { return esc(U.teamAbbr(t)); };
      var oppOf = function (wk, t) { for (var i = 0; i < wk.length; i++) { if (wk[i][0] === t) return wk[i][1]; if (wk[i][1] === t) return wk[i][0]; } return null; };
      h += '<div class="card" style="margin-top:14px"><h2>Week by week</h2><p class="hint">Each row is a team\'s ' + W + ' opponents in order' + (DV ? '; division games are outlined' : '') + '. Dates come once the NHL releases its ' + esc(nextYear) + ' schedule (usually in July); the app would then lay the weeks out Monday to Sunday and stretch the week with the All-Star break, as Fantrax did this season.</p><div class="tbl-wrap"><table class="t fxsch"><thead><tr><th>Team</th>' + weeks.map(function (_, i) { return '<th class="num">' + (i + 1) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        E.teams.slice().sort(function (a, b) { return a === me ? -1 : b === me ? 1 : U.teamName(a).localeCompare(U.teamName(b)); }).map(function (t) {
          return '<tr' + (t === me ? ' class="mine"' : '') + '><th scope="row">' + U.teamBadge(t, 'sm') + '<span class="fx-wide"> ' + esc(U.teamName(t)) + '</span></th>' + weeks.map(function (wk) {
            var o = oppOf(wk, t), dv = DV && DV.of[o] === DV.of[t];
            return '<td class="fxsch-c' + (dv ? ' dv' : '') + '" style="--tc:' + U.teamColor(o) + '" title="' + esc(U.teamName(o)) + (dv ? ' (division)' : '') + '">' + abbr(o) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';

      // ---- who plays whom
      var order = DV ? DV.teams[0].concat(DV.teams[1]) : E.teams;
      h += '<div class="card" style="margin-top:14px"><h2>Who plays whom</h2><p class="hint">Games between each pair' + (DV ? ' (' + esc(DV.names[0]) + ' first, then ' + esc(DV.names[1]) + ')' : '') + '.</p><div class="tbl-wrap"><table class="t fxsch fxsch-m"><thead><tr><th></th>' + order.map(function (t) { return '<th class="num">' + abbr(t) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        order.map(function (t) {
          return '<tr' + (t === me ? ' class="mine"' : '') + '><th scope="row">' + U.teamBadge(t, 'sm') + '<span class="sr-only"> ' + esc(U.teamName(t)) + '</span></th>' + order.map(function (u) {
            if (u === t) return '<td class="fxsch-x"></td>';
            var c = C.by[t].opp[u] || 0;
            return '<td class="num fxsch-n n' + Math.min(c, 4) + '">' + (c || '·') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';

      // ---- this season, for comparison
      if (SR) {
        var hr = E.teams.slice().sort(function (a, b) { return SR.by[b] - SR.by[a]; });
        h += '<div class="card" style="margin-top:14px"><h2>This season\'s Fantrax schedule, same checks</h2><p class="small">' + real.length + ' weeks: every team plays everyone once, then the first ' + (real.length - (E.teams.length - 1)) + ' rounds again, ' + CR.minGap + ' weeks apart. Against next season\'s projected strengths its spread is ' + U.fmt(SR.spread, 2) + ' WAR: toughest ' + tn(hr[0]) + ' (' + sgn(SR.by[hr[0]]) + '), easiest ' + tn(hr[hr.length - 1]) + ' (' + sgn(SR.by[hr[hr.length - 1]]) + '). How hard this season has actually played for each team is on <a href="#/rankings">Power Rankings</a> in HQ.</p></div>';
      }
      el.innerHTML = h + '<p class="small faint fxnote">🧪 Prototype: a draw saved here stays in this device\'s sandbox. The real ' + esc(nextYear) + ' schedule is the commissioner\'s call; Fantrax still makes it for now.</p>';
      FX.wire(el); wire();

      function wire() {
        var sw = U.qs('#sch-w', el);
        if (sw) sw.addEventListener('change', function () { location.hash = go({ w: +sw.value === W0 ? null : +sw.value, d: null }); });
        var sv = U.qs('#sch-save', el);
        if (sv) sv.addEventListener('click', function () {
          if (!weeks) return;
          var lbl = (f === 'rr' ? 'round robin, then repeat' : d + '× division rivals' + (late ? ', rivalry finish' : '')) + ', ' + W + ' weeks' + (fair ? ', balanced' : '');
          st.nextSched = { at: new Date().toISOString(), label: lbl, link: location.hash || go({}), season: nextYear, weeks: weeks };
          FX.post('', 'The commissioner drafted the ' + nextYear + ' schedule (' + lbl + ').', 1);
          FX.save(); U.toast('Saved as ' + nextYear + '\'s schedule (this device)'); DP.render();
        });
        var cv = U.qs('#sch-csv', el);
        if (cv) cv.addEventListener('click', function () {
          if (!weeks) return;
          var q2 = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; };
          var rows = ['week,team_a,team_b,division_game'];
          weeks.forEach(function (wk, i) { wk.forEach(function (g) { rows.push([i + 1, q2(U.teamName(g[0])), q2(U.teamName(g[1])), DV && DV.of[g[0]] === DV.of[g[1]] ? 'yes' : 'no'].join(',')); }); });
          U.download('dynasty-puck-schedule-' + String(nextYear).replace(/[^0-9-]/g, '') + '.csv', rows.join('\n') + '\n', 'text/csv');
        });
      }
    }
  };
  function sgn(v) { return (v > 0.005 ? '+' : v < -0.005 ? '−' : '') + U.fmt(Math.abs(v), 2); }
})();
