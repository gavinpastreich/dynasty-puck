/* Dynasty Puck HQ - in-season tools: IR activation check, playoff math and matchup win chances (their pages: pages-deadline.js,
   pages-playoffs.js), World Juniors. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ IR activation check
  // Players in an IR slot don't count against this season's cap, so bringing one back adds his salary back. Most teams
  // also have all 23 Active + Bench spots full, so activating someone means moving someone else out too.
  // how many of the regular-season weeks still to lock each player starts in the optimal lineup; _n = weeks counted
  DP.lineupUsage = function (team) {
    var E = DP.E, from = E.lockWeek(), st = { _n: 0 };
    if (from === null) from = E.REG_WEEKS;
    for (var wi = from; wi < E.REG_WEEKS; wi++) {
      var lu = E.baseline[team][wi].lu; st._n++;
      lu.F.concat(lu.D, lu.G).forEach(function (x) { st[x.p.id] = (st[x.p.id] || 0) + 1; });
    }
    return st;
  };
  // "with IR back" under a cap-space figure (E.capWithIR): the room left once the IR players the projection has playing
  // again this season are activated (seventh HQ usability test: a buy that fit only while MacKinnon sat on IR)
  DP.irBackWhen = function (x) { var E = DP.E; return x.p._ib ? 'projected back by week ' + E.weeks[x.w].n : 'not on the injury report, so he may be healthy now'; };
  DP.irBackNote = function (ir) {
    if (!ir || !ir.back.length) return '';
    var tip = ir.back.map(function (x) { return x.p.n + ' (' + U.sal(x.sal) + ', ' + DP.irBackWhen(x) + '): ' + U.m(x.after); }).join('; ');
    return '<br><span class="small ' + (ir.low < -0.0005 ? 'bad' : 'muted') + '" title="' + esc('Cap space as the IR players the projection has back this season are activated, earliest first. ' + tip) + '">' + U.m(ir.low) + '<span class="no-ph"> with IR back</span></span>';
  };
  DP.irCheck = function (team) {
    var E = DP.E, ros = E.rosters[team] || [], c0 = E.teamCap(team)[0], space = c0.space, wi = E.lockWeek();
    var lim = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23;
    var onRoster = ros.filter(function (p) { return p.fs === 'A' || p.fs === 'R'; });
    var asOf = ((DP.research || {}).injuries || {}).updated || null, pct = E.RULES.deadCapPct || 0.5;
    var hurt = function (p) { return p.inj && /OUT|IR|Injured/i.test(p.inj[0]) && !p.inj[4]; };
    var rows = ros.filter(function (p) { return p.fs === 'IR'; }).map(function (p) {
      var add = E.offCap(p) === 'IR' ? p.sal26 || 0 : 0;
      var st = !p.inj ? (asOf ? 'healthy' : 'none') : /DTD|day-to-day|GTD|game-time/i.test(p.inj[0] + ' ' + p.inj[2]) ? 'soon' : 'out';   // 'none': the injury list itself is missing
      return { p: p, add: add, after: space - add, st: st, g: wi !== null ? E.games(p, wi).N || 0 : null };
    }).sort(function (a, b) { return (a.st === 'healthy' ? 0 : a.st === 'soon' ? 1 : 2) - (b.st === 'healthy' ? 0 : b.st === 'soon' ? 1 : 2) || b.p.WAR - a.p.WAR; });
    // ways to make room: an injured player still on the active roster can go to IR (frees his salary and a spot);
    // otherwise the least-used salaried players: sent to a Minors slot (off this season's cap, if he's eligible) or dropped
    // as far as there are IR slots open; for the rest (noSlot) a healthy or day-to-day player in one can make way: swaps, one for one
    var ill = onRoster.filter(hurt).map(function (p) { return { p: p, free: p.sal26 || 0 }; }), toIR = DP.irFit(team, ill), noSlot = ill.filter(function (o) { return toIR.indexOf(o) < 0; }).sort(function (a, b) { return b.free - a.free; });
    // listed day-to-day, but out for weeks by the same list: Fantrax goes by its own list, so whether it takes him is an "if" (irMay), and only for a slot nobody above needs
    var irMay = DP.irFit(team, onRoster.filter(function (p) { return p.inj && !p.inj[4] && !hurt(p) && /Week-to-week|Months|Season/.test(p.inj[2]); }).map(function (p) { return { p: p, free: p.sal26 || 0 }; })).slice(0, Math.max(0, DP.irOpen(team) - ill.length));
    var swaps = rows.filter(function (r) { return r.st === 'healthy' || r.st === 'soon'; }).slice(0, noSlot.length).map(function (r, i) { return { r: r, o: noSlot[i], after: r.after + noSlot[i].free }; });
    // an MNR player who can go back down costs nobody: the lineup check and the Pickup Planner name him first (E.roomMoves), and this
    // card went straight to a drop (the Rats: Karlsson before Barkey)
    var ways = DP.roomMoves(team, wi), toMin = ways.filter(function (x) { return x.how === 'minors'; });
    // somebody listed day-to-day who is out week to week goes to IR there ("if Fantrax lets him into an IR slot"): not one to drop here (Hampus Lindholm, 2026-12-20)
    var irToo = function (p) { return ways.some(function (x) { return x.p === p && x.how === 'IR'; }); };
    var usage = DP.lineupUsage ? DP.lineupUsage(team) : null;
    // (minors: a Minors slot only for somebody short of the graduation limit, as under Make room: it was named for Tanner Jeannot, 29, with hundreds of NHL games)
    var low = onRoster.filter(function (p) { return !hurt(p) && !irToo(p) && p.ct !== 'MNR' && (p.sal26 || 0) > 0 && !(DP.notes && team === DP.state.team && DP.notes.off(p)); }).map(function (p) {
      var dead = E.deadCapCounts(p) ? pct : 0;
      return { p: p, minors: (p.cgp || 0) < p.gradThr ? p.sal26 : 0, drop: p.sal26 * (1 - dead), dead: p.sal26 * dead, use: usage ? usage[p.id] || 0 : null, of: usage ? usage._n : null };
    }).map(function (x) { return [E.dropKey(x.p, x.use), x]; }).sort(function (a, b) { return E.cmpKeys(a[0], b[0]); }).slice(0, 4).map(function (x) { return x[1]; }); // cheapest to lose first: dynasty value, the dead cap a drop leaves and what he may still become (E.dropKey), then how often he starts
    return { team: team, space: space, n: onRoster.length, lim: lim, full: onRoster.length >= lim, rows: rows, toIR: toIR, irMay: irMay, noSlot: noSlot, swaps: swaps, toMin: toMin, low: low, asOf: asOf, wi: wi,
      all: space - E.sum(rows.map(function (r) { return r.add; })) };
  };
  function statusText(r, asOf) {
    var p = r.p;
    if (r.st === 'healthy') return '<span class="badge warn">not on the injury report</span> <span class="small muted">' + (asOf ? 'Daily Faceoff, ' + esc(U.date(new Date(asOf + 'T12:00:00Z'))) : '') + ': may be healthy</span>';
    if (r.st === 'none') return '<span class="small muted">the injury list didn\'t load</span>';
    return '<span class="badge ' + (r.st === 'soon' ? 'warn' : 'bad') + '">' + esc(p.inj[0]) + '</span> <span class="small muted">' + [p.inj[1], p.inj[2], 'Daily Faceoff, ' + U.date(new Date(p.inj[3] + 'T12:00:00Z'))].filter(Boolean).map(esc).join(' · ') + '</span>';   // (inj[3] is the day of the news, often weeks after he was first listed)
  }
  function toIRLine(o) { return '<li>' + ui.plink(o.p) + ' is injured (' + esc(o.p.inj[0]) + ') but on the active roster: moving them to IR frees a spot and ' + U.m(o.free) + ' of cap.</li>'; }
  // one who has no slot to go to: they are all taken, and the healthy or day-to-day player in one who could make way
  function noSlotLine(X, o) {
    var s = X.swaps.filter(function (x) { return x.o === o; })[0], h = '<li>' + ui.plink(o.p) + ' is injured (' + esc(o.p.inj[0]) + ') but on the active roster, and all ' + DP.irSlots() + ' IR slots are taken.';
    return h + (s ? ' With ' + ui.plink(s.r.p) + ' (' + (s.r.st === 'soon' ? 'day-to-day' : 'not on the injury report') + ') activated, that slot is free for ' + esc(o.p.n) + ': no roster spot needed, and cap space goes to <b class="' + (s.after < -0.0005 ? 'bad' : '') + '">' + U.m(s.after) + '</b>.' : '') + '</li>';
  }
  function irMayLine(o) { return '<li>' + ui.plink(o.p) + ' (' + DP.injLong(o.p) + ') is on the active roster. If Fantrax lets him into an IR slot, that frees a spot and ' + U.m(o.free) + ' of cap.</li>'; }
  DP.injLong = function (p) { return esc(p.inj[0] + ', ' + ({ Months: 'out for months', Season: 'out for the season' }[p.inj[2]] || p.inj[2].toLowerCase())); };   // "DTD, week-to-week"
  function hurtLines(X) { return X.toIR.map(toIRLine).join('') + X.irMay.map(irMayLine).join('') + X.noSlot.map(function (o) { return noSlotLine(X, o); }).join(''); }
  DP.irCard = function (team) {
    var X = DP.irCheck(team); if (!X.rows.length && !X.toIR.length && !X.irMay.length) return '';
    // (closed on a phone: who looks healthy again, or could go there, is in "What needs me" on top)
    var h = '<div class="card span2" id="tj-ir" data-fold="' + (X.rows.length ? X.rows.length + ' on IR. ' : 'Nobody on IR. ') + 'Cap space now ' + esc(U.m(X.space)) + (X.rows.length ? ', ' + esc(U.m(X.all)) + ' with ' + (X.rows.length > 1 ? 'everyone' : 'that player') + ' back' : '') + '"><h2>IR slots and the cap</h2><div class="hint">Players in an IR slot in Fantrax don\'t count against the ' + DP.sy(0) + ' cap; activating one adds his salary back. ' +
      'Cap space now <b>' + U.m(X.space) + '</b>. Status from Daily Faceoff\'s injury lists' + (X.asOf ? ' (' + esc(U.date(new Date(X.asOf + 'T12:00:00Z'))) + ')' : '') + '.</div>';
    if (X.rows.length) h += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th>Status</th><th class="num">Salary</th><th class="num">Space if activated</th>' + (X.wi !== null ? '<th class="num">Games wk ' + DP.E.weeks[X.wi].n + '</th>' : '') + '</tr></thead><tbody>' +
      X.rows.map(function (r) {
        return '<tr><td>' + ui.pcell(r.p, { pos: 1, team: true }) + '</td><td class="ir-st">' + statusText(r, X.asOf) + '</td><td class="num">' + U.sal(r.p.sal26) + '</td><td class="num ' + (r.after < 0 ? 'bad' : '') + '"><b>' + U.m(r.after) + '</b>' + (r.after < 0 ? ' over' : '') + '</td>' + (X.wi !== null ? '<td class="num">' + r.g + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
    var no = X.rows.filter(function (r) { return r.after < -0.0005 && r.st !== 'out'; })[0] || X.rows.filter(function (r) { return r.after < -0.0005; })[0];
    if (no) h += '<p class="small"><a href="' + DP.makeRoom.href(team, -no.after) + '">The cheapest ways to make room for ' + esc(no.p.n) + ' →</a></p>';
    if (X.rows.length > 1) h += '<p class="small">Activating ' + (X.rows.length === 2 ? 'both' : 'all ' + X.rows.length) + ' leaves <b class="' + (X.all < 0 ? 'bad' : '') + '">' + U.m(X.all) + '</b> of space.</p>';
    // injured players in an Active or Bench spot (with nobody on IR there was no card at all, so nothing said they could go there)
    if (X.toIR.length + X.irMay.length + X.noSlot.length && !(X.full && X.rows.length)) h += '<ul class="u-mts u-ul small">' + hurtLines(X) + '</ul>';
    if (X.full && X.rows.length) {
      var starts = function (x) { return x.use === null || !x.of ? '' : x.of === 1 ? ', ' + (x.use ? 'starts' : 'doesn\'t start') + ' in the one week left' : ', starts ' + x.use + ' of the ' + x.of + ' weeks left in the optimal lineup'; };
      h += '<p class="small"><b>Roster:</b> ' + X.n + ' of ' + X.lim + ' Active + Bench spots are used, so activating anyone also means moving someone out. Cheapest to lose first: what a drop costs (his dynasty value plus the dead cap it leaves), then how often he starts.</p><ul class="small" style="margin:4px 0 0;padding-left:18px">';
      // (one the best lineups start more often than not stands last: Cole Hutson, 10 of the 11 weeks left, was the first of Wags8210's to go)
      var often = function (x) { return x.use * 2 > x.of; }, down = function (x) { return '<li>' + ui.plink(x.p) + ' (MNR' + starts(x) + ') can go to a Minors slot' + (often(x) ? ' too, but the best lineup wants him.' : ': that frees a spot and nobody has to be dropped.') + '</li>'; };
      h += hurtLines(X) + X.toMin.filter(function (x) { return !often(x); }).map(down).join('');
      X.low.forEach(function (o) {
        h += '<li>' + ui.plink(o.p) + ' (' + esc(o.p.ct) + ' ' + U.sal(o.p.sal26) + starts(o) + '): ' + (o.minors ? 'a Minors slot (if Fantrax lets him) takes ' + U.m(o.minors) + ' off this season\'s cap; ' : '') + 'dropping him frees ' + U.m(o.drop) + (o.dead ? ' (' + DP.deadText(o.p) + ')' : '') + '.</li>';
      });
      h += X.toMin.filter(often).map(down).join('') + '</ul>';
    }
    return h + '</div>';
  };
  // the dashboard's to-do list: IR players who look healthy, and whether bringing them back fits
  DP.irTodo = function (team) {
    var X = DP.irCheck(team);
    return X.rows.filter(function (r) { return r.st !== 'out' && r.st !== 'none'; }).map(function (r) {
      return [r.after < 0 ? 'bad' : 'warn', '🩹', esc(r.p.n) + (r.st === 'healthy' ? ' is in an IR slot but not on the injury report' : ' is day-to-day in an IR slot') + ': activating him adds ' + U.m(r.add) + ' (space ' + U.m(r.after) + (r.after < 0 ? ', over the cap' : '') + ')', '#/team/' + encodeURIComponent(team)];
    });
  };
  // the Injuries page: every IR slot in the league
  DP.irLeagueHtml = function () {
    var E = DP.E, me = DP.state.team, rows = [];
    E.teams.forEach(function (t) { DP.irCheck(t).rows.forEach(function (r) { rows.push({ t: t, r: r }); }); });
    if (!rows.length) return '';
    var asOf = ((DP.research || {}).injuries || {}).updated || null;
    return '<details class="u-mb card flush fold"><summary><h2>IR slots around the league <span class="small muted">' + rows.length + ' player' + (rows.length === 1 ? '' : 's') + ' on IR</span></h2></summary><div class="hint">Every player in a Fantrax IR slot (off this season\'s cap) and what activating him would do to his team\'s cap space. "Not on the injury report" = not on Daily Faceoff\'s lists' + (asOf ? ' as of ' + esc(U.date(new Date(asOf + 'T12:00:00Z'))) : '') + '.</div><div class="u-pad u-padb tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th><th>Status</th><th class="num">Salary</th><th class="num">Team space if activated</th></tr></thead><tbody>' +
      rows.sort(function (a, b) { return a.r.after - b.r.after; }).map(function (x) {
        return '<tr class="' + (x.t === me ? 'mine' : '') + '"><td>' + U.teamChip(x.t, { link: 1 }) + '</td><td>' + ui.pcell(x.r.p, { pos: 1 }) + '</td><td>' + statusText(x.r, asOf) + '</td><td class="num">' + U.sal(x.r.p.sal26) + '</td><td class="num ' + (x.r.after < 0 ? 'bad' : '') + '">' + U.m(x.r.after) + '</td></tr>';
      }).join('') + '</tbody></table></div></details>';
  };

  // the time left until d, as a countdown shows it (the trade deadline, World Juniors' opening day); null once it has passed
  DP.countdown = function (d) {
    var ms = d - DP.E.now(); if (ms <= 0) return null;
    var dd = Math.floor(ms / 864e5), hh = Math.floor(ms % 864e5 / 36e5), mm = Math.floor(ms % 36e5 / 6e4);
    return { d: dd, h: hh, m: mm, text: (dd ? dd + ' day' + (dd === 1 ? '' : 's') + ' ' : '') + hh + ' hour' + (hh === 1 ? '' : 's') };
  };

  // ------------------------------------------------------------ Playoff picture
  // What can still be ruled in or out for sure, from the official standings: every team has 15 category decisions left
  // per regular-season week; points = W + T/2. Out: at least 8 others already have more points than this team can reach
  // and it can't catch its division leader. In: so few teams can still reach its points that it can't miss.
  // DP.missAbove(t): the fewest others that must finish above a team for it to miss. With division winners as top seeds,
  // a team that doesn't win its division always has that division's winner above it; a winner of another division can
  // only be below it if that whole division is, so with two divisions of 7 and 8 places a team misses only when 8 others
  // finish above it, the same as with no divisions (eighth usability test: it used 6, so "clinch on its own" read ~18
  // points too high and "clinched" came late).
  // Why title odds can trail a team's place in the standings (eighth HQ usability test: a first-place team, 3rd in title
  // odds, found the reason nowhere). The standings only set the seeds; the title is three one-week matchups, decided by
  // the rosters' strength in those weeks. Playoff-week strength = all-play: expected categories a week against every
  // other team's projected optimal lineup (E.baseline, rosters as they are today), averaged over the playoff weeks.
  DP.poStrength = function () {
    var E = DP.E, past = E.poWeeks(), nP = Object.keys(past).length; if (DP._poS && DP._poS.v === E.version && DP._poS.n === nP) return DP._poS.r;
    var wks = ((DP.meta.playoffs || {}).weeks || [25, 26, 27]).map(function (n) { return n - 1; }).filter(function (wi) { return wi < E.NW && !past[wi]; });   // the ones still to play
    var ap = {}, rank = {}, inn = E.poSeeds() ? E.teams.filter(function (t) { return !E.poOut(t); }) : E.teams;   // once the seeds are settled, only the teams still in it count
    E.teams.forEach(function (t) {
      var s = 0, n = 0;
      wks.forEach(function (wi) { var A = E.baseline[t][wi]; if (A) E.teams.forEach(function (u) { if (u !== t && E.baseline[u][wi]) { s += E.sum(E.matchupProbs(A, E.baseline[u][wi]).map(function (x) { return x.w + x.t / 2; })); n++; } }); });
      ap[t] = n ? s / n : null;
    });
    E.teams.forEach(function (t) { rank[t] = 1 + inn.filter(function (u) { return ap[u] > ap[t]; }).length; });
    DP._poS = { v: E.version, n: nP, r: { ap: ap, rank: rank, wks: wks, inn: inn } };
    return DP._poS.r;
  };
  DP.titleWhy = function (t, sim) {
    var E = DP.E, by = {}; sim.forEach(function (r) { by[r.t] = r; });
    var r = by[t]; if (!r || r.po < 0.5 || !E.baseline[t]) return '';
    var sd = E.poSeeds(), S = DP.poStrength(); if (S.ap[t] === null || !S.wks.length || (sd && !r.champ)) return '';
    var tr = 1 + sim.filter(function (x) { return x.champ > r.champ; }).length, sr = 1 + sim.filter(function (x) { return x.avgSeed < r.avgSeed; }).length;
    var fav = sim.slice().sort(function (a, b) { return b.champ - a.champ; })[0].t;
    var top = S.inn.slice().sort(function (a, b) { return S.ap[b] - S.ap[a]; }).slice(0, 3);
    // a final against the favorite only when the two can still meet there (the seeds are settled: opp counts who meets whom)
    var wF = S.wks[S.wks.length - 1], lastR = (r.opp || [])[((DP.meta.playoffs || {}).weeks || [25, 26, 27]).length - 1], meet = !sd || !!(lastR && lastR[fav]);
    var h2h = fav !== t && meet && E.baseline[fav][wF] ? DP.weekSim(t, fav, E.baseline[t][wF], E.baseline[fav][wF], wF + 1) : null;
    var nw = ['', 'one', 'two', 'three', 'four'][S.wks.length] || S.wks.length;
    return 'Title odds ' + U.ord(tr) + ' (' + DP.poPct(r.champ, 1) + ') ' + (sd ? 'from the ' + U.ord(sd.indexOf(t) + 1) + ' seed, with ' + nw + ' one-week matchup' + (S.wks.length === 1 ? '' : 's') + ' left to win. '
      : 'with the ' + (sr === 1 ? 'best' : U.ord(sr) + '-best') + ' average seed (' + U.fmt(r.avgSeed, 1) + '): the standings only set the seeds, and the title is ' + nw + ' one-week matchup' + (S.wks.length === 1 ? '' : 's') + '. ') +
      'In the playoff weeks ' + (t === (DP.state || {}).team ? 'your' : esc(U.poss(U.teamName(t)))) + ' roster as it stands projects <b>' + U.ord(S.rank[t]) + ' of ' + (sd ? 'the ' + S.inn.length + ' still in' : S.inn.length) + '</b> (' + U.fmt(S.ap[t], 1) + ' of ' + E.NC + ' categories a week against the average team; strongest: ' +
      top.map(function (u) { return esc(U.teamName(u)) + ' ' + U.fmt(S.ap[u], 1); }).join(', ') + ').' +
      (h2h ? ' A final against ' + esc(U.teamName(fav)) + ', the title favorite: ' + U.odds(h2h.win) + ' to win (both best lineups, week ' + (wF + 1) + ').' : t === fav ? ' That makes it the title favorite.' : '');
  };
  DP.missAbove = function (t, divs, nPO) {
    var keys = Object.keys(divs || {}); if (!(DP.meta.playoffs || {}).divisionWinnersTopSeeds || !keys.length || !divs[t]) return nPO;
    var size = {}; keys.forEach(function (u) { size[divs[u]] = (size[divs[u]] || 0) + 1; });
    var others = Object.keys(size).filter(function (d) { return d !== divs[t]; }).map(function (d) { return size[d] - 1; }).sort(function (a, b) { return b - a; });
    var atLarge = nPO - Object.keys(size).length, room = size[divs[t]] - 2;   // at-large places, own division's non-winners above it
    for (var k = 0; k <= others.length; k++) {   // k other division winners above it too, with their divisions' teams
      if (room >= atLarge) return Math.min(nPO, 1 + k + atLarge);
      room += others[k] || 0;
    }
    return nPO;
  };
  // Exact "settled" tests over the remaining schedule (ninth data audit: taking each rival's best case on its own misses
  // that two rivals who still meet must split that matchup's 15 categories). Points in half-categories (W x 2 + T), so a
  // matchup hands out 30 and any split of them is a real W-L-T result. Each test is a max flow: matchups -> teams -> sink.
  function maxFlow(nNodes, edges, src, snk) {   // edges [from, to, cap]; Edmonds-Karp on a small graph
    var adj = []; for (var i = 0; i < nNodes; i++) adj.push([]);
    var to = [], cap = [];
    edges.forEach(function (e) { adj[e[0]].push(to.length); to.push(e[1]); cap.push(e[2]); adj[e[1]].push(to.length); to.push(e[0]); cap.push(0); });
    var flow = 0;
    for (;;) {
      var prev = new Array(nNodes).fill(-1), q = [src]; prev[src] = -2;
      for (var h = 0; h < q.length && prev[snk] === -1; h++) adj[q[h]].forEach(function (k) { if (cap[k] > 0 && prev[to[k]] === -1) { prev[to[k]] = k; q.push(to[k]); } });
      if (prev[snk] === -1) return flow;
      var f = Infinity, v = snk; while (v !== src) { var k = prev[v]; f = Math.min(f, cap[k]); v = to[k ^ 1]; }
      v = snk; while (v !== src) { k = prev[v]; cap[k] -= f; cap[k ^ 1] += f; v = to[k ^ 1]; }
      flow += f;
    }
  }
  // games: [[a, b]] left among the other teams (team indexes). cap[u] (half-points a team may still gain), or need[u]
  // (half-points it must still gain); null = no limit / no need. fits(): can every capped team stay within its cap with
  // every game fully played? reach(): can every team with a need meet it?
  function poFits(games, cap) {
    var ed = [], nG = games.length, nT = cap.length, S = nG + nT, T = S + 1, tot = 0;
    games.forEach(function (g, i) {
      if (cap[g[0]] === null || cap[g[1]] === null) return;   // a team with no limit takes the whole matchup
      ed.push([S, i, 30], [i, nG + g[0], 30], [i, nG + g[1], 30]); tot += 30;
    });
    for (var u = 0; u < nT; u++) { if (cap[u] !== null && cap[u] < 0) return false; if (cap[u] !== null) ed.push([nG + u, T, cap[u]]); }
    return maxFlow(nG + nT + 2, ed, S, T) === tot;
  }
  function poReach(games, need) {
    var ed = [], nG = games.length, nT = need.length, S = nG + nT, T = S + 1, tot = 0;
    games.forEach(function (g, i) {
      if (!need[g[0]] && !need[g[1]]) return;
      ed.push([S, i, 30]); if (need[g[0]]) ed.push([i, nG + g[0], 30]); if (need[g[1]]) ed.push([i, nG + g[1], 30]);
    });
    for (var u = 0; u < nT; u++) if (need[u] > 0) { ed.push([nG + u, T, need[u]]); tot += need[u]; }
    return maxFlow(nG + nT + 2, ed, S, T) === tot;
  }
  function combos(arr, k, fn) {   // calls fn(subset) for each k-subset until fn returns true; false after MAX tries
    var MAX = 4000, n = 0, pick = [];
    var rec = function (i) {
      if (pick.length === k) { n++; return fn(pick.slice()) || n > MAX; }
      for (var j = i; j <= arr.length - (k - pick.length); j++) { pick.push(arr[j]); if (rec(j + 1)) return true; pick.pop(); }
      return false;
    };
    if (k <= 0) return fn([]);
    var r = rec(0); return r && n > MAX ? null : r;   // null: too many to try (the answer stays "alive")
  }
  // st for team x by the exact tests: 'out' when every way the season can end has at least nPO others above it and a
  // division rival above it; 'in' when no way has `miss` others at or above it. null = not settled.
  DP.poExact = function (x, pts2, games, divs, nPO, miss) {
    var teams = DP.E.teams, xi = teams.indexOf(x), nT = teams.length, others = [];
    for (var i = 0; i < nT; i++) if (i !== xi) others.push(i);
    var mine = games.filter(function (g) { return g[0] === xi || g[1] === xi; }), rest = games.filter(function (g) { return g[0] !== xi && g[1] !== xi; });
    var left = function (u) { return 30 * games.filter(function (g) { return (g[0] === u || g[1] === u) && g[0] !== xi && g[1] !== xi; }).length; };
    // out: x wins all its games (its best); can at most nPO - 1 others finish strictly above it, or can it win its division?
    var mx = pts2[xi] + 30 * mine.length;
    var capFor = function (free) { return teams.map(function (t, u) { return u === xi || free.indexOf(u) >= 0 ? null : mx - pts2[u]; }); };
    var forced = others.filter(function (u) { return pts2[u] > mx; }), cand = others.filter(function (u) { return pts2[u] <= mx && pts2[u] + left(u) > mx; });
    var k = nPO - 1 - forced.length, alive = null;
    if (k >= 0) {
      if (cand.length <= k) alive = true;
      else {
        var byPts = cand.slice().sort(function (a, b) { return pts2[b] - pts2[a]; });
        alive = poFits(rest, capFor(forced.concat(byPts.slice(0, k)))) || combos(cand, k, function (sub) { return poFits(rest, capFor(forced.concat(sub))); });
      }
    } else alive = false;
    var dRiv = divs[x] ? others.filter(function (u) { return divs[teams[u]] === divs[x]; }) : [];
    var divPossible = !divs[x] ? false : poFits(rest, teams.map(function (t, u) { return dRiv.indexOf(u) >= 0 ? mx - pts2[u] : null; }));
    if (alive === false && !divPossible) return 'out';
    // in: x loses all its games (its worst); can `miss` others reach its points?
    var base = teams.map(function (t, u) { return pts2[u] + 30 * mine.filter(function (g) { return g[0] === u || g[1] === u; }).length; });
    var able = others.filter(function (u) { return base[u] + left(u) >= pts2[xi]; });
    if (able.length < miss) return 'in';
    var needFor = function (sub) { return teams.map(function (t, u) { return sub.indexOf(u) >= 0 ? Math.max(0, pts2[xi] - base[u]) : 0; }); };
    var top = able.slice().sort(function (a, b) { return (base[b] + left(b)) - (base[a] + left(a)); });
    if (poReach(rest, needFor(top.slice(0, miss)))) return null;
    var pass = combos(able, miss, function (sub) { return poReach(rest, needFor(sub)); });
    return pass === false ? 'in' : null;
  };
  DP.playoffMath = function () {
    var E = DP.E, act = E.actual(); if (!act || act.odd) return null;
    var left = Math.max(0, E.REG_WEEKS - act.done) * E.NC, divs = (DP.league.fantrax || {}).divisions || {}, nPO = (DP.meta.playoffs || {}).teams || 8;
    var divSeeds = (DP.meta.playoffs || {}).divisionWinnersTopSeeds && Object.keys(divs).length ? 2 : 0;
    var pts = {}; E.teams.forEach(function (t) { var r = act.rec[t] || { W: 0, T: 0 }; pts[t] = r.W + r.T / 2; });
    var pts2 = E.teams.map(function (t) { return Math.round(2 * pts[t]); }), ix = {}; E.teams.forEach(function (t, i) { ix[t] = i; });
    var games = DP.meta.h2h.filter(function (g) { return g[0] > act.done && g[0] <= E.REG_WEEKS && ix[g[1]] !== undefined && ix[g[2]] !== undefined; }).map(function (g) { return [ix[g[1]], ix[g[2]]]; });
    var out = {}, settled = left === 0 ? E.poSeeds() : null;
    E.teams.forEach(function (t) {
      var miss = DP.missAbove(t, divs, nPO);
      var mx = pts[t] + left, others = E.teams.filter(function (u) { return u !== t; });
      var ahead = others.filter(function (u) { return pts[u] > mx; }).length;
      var canCatch = others.filter(function (u) { return pts[u] + left >= pts[t]; }).length;
      var rivals = others.filter(function (u) { return divs[u] && divs[u] === divs[t]; });
      var divOut = !divs[t] || rivals.some(function (u) { return pts[u] > mx; });
      var divIn = !!divs[t] && rivals.every(function (u) { return pts[u] + left < pts[t]; });
      // a clinched division title is a top seed, so a playoff place too
      var st = ahead >= nPO && divOut ? 'out' : canCatch <= miss - 1 || (divSeeds && divIn) ? 'in' : 'alive';
      if (st === 'alive' && left > 0) st = DP.poExact(t, pts2, games, divs, nPO, miss) || 'alive';
      if (settled) st = settled.indexOf(t) < nPO ? 'in' : 'out';   // the regular season is over: level teams are placed by the seeds
      // points still needed to be sure of a playoff place on points alone: pass the miss-th best possible finish among the
      // others (the 8th: at most 7 can then reach it)
      var maxes = others.map(function (u) { return pts[u] + left; }).sort(function (a, b) { return b - a; });
      out[t] = { pts: pts[t], max: mx, st: st, div: divIn ? 'clinched' : null, need: Math.max(0, maxes[miss - 1] - pts[t] + 0.5), left: left };
    });
    return out;
  };
  // this week's stakes: each matchup of the first unplayed week, with both teams' playoff and title odds if they win or
  // lose it (the result set either way in every simulated season, as the Scenario Builder and the Draft Race do) and the chance to win it (live odds while the week is being played)
  DP.overText = function (pw, tie) { return tie > 0.5 ? 'level' : pw > 0.5 ? 'won' : 'lost'; };   // a week nobody has a game left in (DP.liveOver)
  DP.stakes = function (sim, week) {
    var by = {}; sim.forEach(function (r) { by[r.t] = r; });
    // any team with a split week says which week it is: a team that wins (or loses) in every season has none
    var has = function (k) { return sim.filter(function (r) { return r[k]; })[0]; }, any = has('stakes'), nx = has('stakesNext');
    var key = week && nx && week === nx.stakesNext.wk + 1 ? 'stakesNext' : 'stakes', x0 = key === 'stakes' ? any : nx;
    if (!x0 || (week && week !== x0[key].wk + 1)) return null;
    var n = x0[key].wk + 1, sc = DP.league.score, live = sc && sc.week === n && sc.teams && DP.liveOdds;   // a week that is over counts too, until the standings have it: its odds are its result
    var side = function (t, o, k) {
      var x = by[t][key];
      // one side wins it in every simulated season: the matchup is still on the list, with nothing riding on it
      if (!x) {
        var r = by[t], m = live && o ? null : DP.bestOdds(n - 1, t), p = !m ? (k === 0 ? o.win : o.loss) : m.win;
        return { t: t, pw: p, over: live && DP.liveOver(o) ? DP.overText(p, o.tie) : null, po: r.po, poLive: null, poW: r.po, poL: r.po, sw: 0, chW: r.champ, chL: r.champ, sure: true };
      }
      // the plain chance to win, as Live and the Dashboard show it (a tie is neither; fourth HQ usability test)
      var pw = live && o ? (k === 0 ? o.win : o.loss) : x.pW;
      // winning never costs a team: where the few seasons behind an odds make a loss look better than a win (title odds of
      // 11.4% and 10.7%), both get their average, and the page shows no difference
      var pair = function (w, l) { var a = x.pW, b = typeof x.pL === 'number' ? x.pL : 1 - x.pW, m = (a * w + b * l) / ((a + b) || 1); return w >= l ? [w, l] : [m, m]; }, P = pair(x.poW, x.poL), C = pair(x.chW, x.chL);
      return { t: t, pw: pw, over: live && DP.liveOver(o) ? DP.overText(pw, o.tie) : null, po: by[t].po, poLive: live && o ? DP.liveMix(x, by[t].po, pw, k === 0 ? o.loss : o.win, o.tie) : null, poW: P[0], poL: P[1], sw: P[0] - P[1], chW: C[0], chL: C[1] };
    };
    var games = DP.E.weekGames(n).map(function (m) {
      var o = live ? DP.liveOdds(m[1], m[2]) : null, A = side(m[1], o, 0), B = side(m[2], o, 1);
      // what's riding on it (playoff swings + title swings x3), times how open it still is (1 at 50/50, 0 when decided)
      if (!A || !B) return null;
      var tie = Math.max(0, 1 - A.pw - B.pw), ah = A.pw + tie / 2;
      return { a: A, b: B, tie: tie, stake: Math.abs(A.sw) + Math.abs(B.sw) + 3 * (Math.abs(A.chW - A.chL) + Math.abs(B.chW - B.chL)), open: 4 * ah * (1 - ah) };
    }).filter(Boolean);
    games.forEach(function (g) { g.sw = g.stake * Math.max(0, Math.min(1, g.open)); });
    games.sort(function (x, y) { return y.sw - x.sw || y.stake - x.stake; });
    return { n: n, live: !!live, final: !!(live && sc.final), games: games };
  };
  // Playoff odds with the week in progress read from its live score. The season sim plays that week out from its
  // whole-week projection (the nightly one, not the score so far), so mid-week its odds miss how the matchup stands (seventh HQ usability test: the Hub said 36%
  // while the stakes table's 12% to win x 49% + 84% to lose x 30% made 33%). This weights the sim's odds if they win, tie
  // (halfway) or lose the week by the Live Scoreboard's chances; the other matchups stay as projected. At the sim's own
  // chances it gives back the sim's playoff odds exactly: the small rest (losing also says it was a season where the team is
  // weaker, which the odds after a set result don't count) fades out as the week is decided.
  // x = a team's stakes row with its playoff odds (po); null when the sim has no tie count (data/sim.js before 2026-12-19).
  DP.liveMix = function (x, po, pw, pl, pt) {
    if (!x || typeof x.pL !== 'number') return null;
    var mix = function (w, l, t) { return w * x.poW + l * x.poL + t * (x.poW + x.poL) / 2; };
    var open = Math.min(1, x.pW > 0 ? pw / x.pW : 1, x.pL > 0 ? pl / x.pL : 1);
    return Math.max(0, Math.min(1, mix(pw, pl, pt) + open * (po - mix(x.pW, x.pL, Math.max(0, 1 - x.pW - x.pL)))));
  };
  // said wherever the season odds are shown while a week is being played (they play it out from the nightly whole-week projection)
  // a week's win chance with both teams' best lineups: the Weekly Preview's number (3,000 simulated weeks, seeded by the
  // week and the game's place in it), shared so Opponent Scouting and Pickups can show it beside their own (their
  // lineup as set in Fantrax), instead of five pages giving five numbers with the reason in the fine print (seventh HQ
  // usability test: 76, 77, 75, 83 and 82% for one matchup)
  DP.bestWeekSim = function (A, B, w, gi) { return DP.E.simWeek(A, B, DP.WEEK_SIMS, w * 97 + gi); };
  // teams a and b (lineups A and B) simulated for week w with the same 3,000 seeded weeks as DP.bestOdds, in the schedule's
  // order: every page that simulates a matchup goes through here, so the same two lineups read the same chance everywhere,
  // from either side (one week-14 matchup was 38% on the Preview, 40% on the Matchup page, and another 32% and 29% in one
  // box on Opponent Scouting: each page drew its own weeks), and changing one player moves it by his effect, not the draw
  DP.WEEK_SIMS = 3000;
  DP.weekSim = function (a, b, A, B, w) {
    var gs = DP.E.weekGames(w), gi = -1, flip = false;
    gs.forEach(function (g, i) { if ((g[1] === a && g[2] === b) || (g[1] === b && g[2] === a)) { gi = i; flip = g[1] === b; } });
    if (gi < 0) flip = b < a;   // not on the schedule (a what-if, a playoff week): by team code
    if (!flip) return DP.bestWeekSim(A, B, w, gi);
    var mc = DP.bestWeekSim(B, A, w, gi), dist = {};
    Object.keys(mc.dist).forEach(function (k) { dist[k.split('-').reverse().join('-')] = mc.dist[k]; });
    return { win: mc.loss, loss: mc.win, tie: mc.tie, dist: dist };
  };
  var BO = {};
  DP.bestOdds = function (wi, team) {
    var E = DP.E, w = wi + 1, gs = DP.E.weekGames(w), gi = -1;
    gs.forEach(function (g, i) { if (gi < 0 && (g[1] === team || g[2] === team)) gi = i; });
    if (gi < 0) return null;
    var g = gs[gi], ck = E.version + '|' + w + '|' + gi;   // kept while the data stands: the Season Grid asks for every week left
    var A = DP.weekLu(g[1], wi), B = DP.weekLu(g[2], wi), who = [A, B].map(function (X) { return X.lu.F.concat(X.lu.D, X.lu.G).map(function (x) { return x.p.id; }).join(); }).join('|');   // (a slot changed in Fantrax during the day can change the lineup)
    var mc = BO[ck] && BO[ck].who === who ? BO[ck].mc : (BO[ck] = { who: who, mc: DP.bestWeekSim(A, B, w, gi) }).mc;
    return g[1] === team ? { win: mc.win, loss: mc.loss, tie: mc.tie } : { win: mc.loss, loss: mc.win, tie: mc.tie };
  };
  DP.bestOddsNote = 'Both teams\' best lineups, as on the Weekly Matchup page. Free Agents, For next week, pits your lineup against the one they have set in Fantrax.';
  DP.midWeekNote = function () {
    var E = DP.E, sc = DP.league.score, act = E.actual(), w = sc && E.weeks[sc.week - 1];
    if (DP.liveRound()) return U.wk(w) + ' is ' + (sc.final ? 'over' : 'in progress') + ': these odds start from its score so far and play out what is left.';
    if (!w || w.po || !sc.teams || !act || sc.week !== act.done + 1) return '';   // (a round that is over: its results are in the odds)
    var play = 'these odds play the whole week from last night\'s projection, not the score so far.';
    var race = ' This week\'s race' + (/^(standings|race|playoffs)$/.test(U.parseHash().route) ? '' : ' (Standings)') + ' also shows each team\'s odds with ';
    if (DP.scoreOld && DP.scoreOld(sc)) return 'Week ' + sc.week + ' is over but not in the standings yet: these odds still play it from the last refresh\'s projection.';
    return sc.final ? 'Week ' + sc.week + ' is over but not in the standings yet: these odds still play it from last night\'s projection.' + race + 'its result.'
      : 'Week ' + sc.week + ' is in progress: ' + play + race + 'the live score.';
  };
  // the second number beside a team's playoff odds, the one that counts this week's live score: only where it reads differently (Standings had
  // "96%" over "96% live" in 11 of its 14 rows: the same number twice, and no word on which is which), always with what it is
  DP.poWithScore = function (po, live, tail) { var x = typeof live === 'number' ? DP.poPct(live) : ''; return !x || x === DP.poPct(po) ? '' : x + tail; };
  // one team's playoff odds with its live matchup: {po, live, pw, wk} or null (no week in progress / no live odds yet)
  DP.poLive = function (t, sim) {
    var E = DP.E, sc = DP.league.score; sim = sim || (E._bsim && E._bsim.v === E.version ? E._bsim.res : null);
    var r = sim && sim.filter(function (x) { return x.t === t; })[0], x = r && r.stakes;
    if (!x || !sc || sc.week !== x.wk + 1 || !sc.teams || !DP.liveOdds) return null;
    var m = DP.E.weekGames(sc.week).filter(function (g) { return (g[1] === t || g[2] === t); })[0], o = m && DP.liveOdds(m[1], m[2]);
    if (!o) return null;
    var a = m[1] === t, pw = a ? o.win : o.loss, pl = a ? o.loss : o.win, live = DP.liveMix(x, r.po, pw, pl, o.tie);
    return live === null ? null : { po: r.po, live: live, pw: pw, wk: sc.week };
  };
  // where a team's season stands once the playoff seeds are settled (null before): {seed, made, out, champ, over, k + rd: index and name of
  // the round it lost in, by, sc: [its, their] categories, short, text}. The home page, the Team Hub and What needs me today
  // read it, so none of them sends a team that is out to set a lineup
  DP.poStatus = function (t) {
    var E = DP.E, s = E.poSeeds(); if (!s || !t || s.indexOf(t) < 0) return null;
    var PO = DP.meta.playoffs || {}, nPO = PO.teams || 8, wks = (PO.weeks || [25, 26, 27]).map(function (n) { return n - 1; }), past = E.poWeeks();
    var o = { seed: s.indexOf(t) + 1, champ: E.champion() === t, over: E.seasonOver() }; o.made = o.seed <= nPO; o.out = !o.made;
    wks.forEach(function (wi, k) {
      var m = past[wi] && (E.poPairs(wi) || []).filter(function (x) { return x[0] === t || x[1] === t; })[0]; if (!m) return;
      var w = E.poWinner(m[0], m[1], wi), sc = E.poScore(m[0], m[1], wi);
      if (w !== t) { o.out = true; o.k = k; o.rd = k === wks.length - 1 ? 'the final' : 'round ' + (k + 1); o.by = w; o.sc = m[0] === t ? sc : [sc[1], sc[0]]; }
    });
    o.short = o.champ ? 'Champions' : !o.made ? 'Missed' : o.out ? 'Out in ' + o.rd : 'Still in';
    o.text = o.champ ? 'won the title, from the ' + U.ord(o.seed) + ' seed' : !o.made ? 'finished ' + U.ord(o.seed) + ' and missed the playoffs' : o.out ? 'went out in ' + o.rd + ' against ' + U.teamName(o.by) + ' (' + o.sc[0] + '-' + o.sc[1] + ' in categories' + (o.sc[0] === o.sc[1] ? '; the higher seed goes through' : '') + ')' : 'is in the playoffs as the ' + U.ord(o.seed) + ' seed';
    return o;
  };
  // ------------------------------------------------------------ World Juniors (tools/research/wjc.json)
  var NATION = { CAN: 'Canada', USA: 'United States', SWE: 'Sweden', FIN: 'Finland', CZE: 'Czechia', SVK: 'Slovakia', DEU: 'Germany', CHE: 'Switzerland', LVA: 'Latvia', NOR: 'Norway', RUS: 'Russia', DNK: 'Denmark', BLR: 'Belarus', KAZ: 'Kazakhstan' };
  var FLAG = { CAN: '🇨🇦', USA: '🇺🇸', SWE: '🇸🇪', FIN: '🇫🇮', CZE: '🇨🇿', SVK: '🇸🇰', DEU: '🇩🇪', CHE: '🇨🇭', LVA: '🇱🇻', NOR: '🇳🇴', RUS: '🇷🇺' };
  // a country's list is the tournament roster (W.final) or a camp / preliminary list that can still be cut (fourth HQ usability test)
  DP.wjcFinal = function (W, c) { return (W.final || []).indexOf(c) >= 0; };
  function onList(W) { var R = Object.keys(W.rosters || {}); return 'on a roster' + (R.length && R.every(function (c) { return DP.wjcFinal(W, c); }) ? '' : ' or camp list'); }
  DP.wjcShort = function (r) { var n = r.p.n.split(' '); return n.length > 1 && n[0].indexOf('.') < 0 ? n[0].charAt(0) + '. ' + n.slice(1).join(' ') : r.p.n; };
  DP.wjcOf = function () { var W = (DP.research || {}).wjc; return !W || W.end < DP.yr(0) + '-07' ? null : W; };   // (last season's tournament, until the new one's file is in: none)
  // the lists, read once: {cut: born from this day on, teams: country -> group, row: a player's line of DP.wjcRows}
  var lists = null;
  function listsOf(W) {
    if (lists && lists.W === W) return lists;
    var teams = {}, named = {};
    Object.keys(W.groups || {}).forEach(function (g) { W.groups[g].teams.forEach(function (c) { teams[c] = g; }); });
    var norm = function (x) { return String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
    Object.keys(W.rosters || {}).forEach(function (c) { if (Array.isArray(W.rosters[c])) W.rosters[c].forEach(function (n) { named[norm((W.aliases || {})[n] || n)] = c; }); });
    // W.out: on a list, then withdrew, ruled out injured or cut ({c, d, why}); he stays with that country, marked out
    var out = {};
    Object.keys(W.out || {}).forEach(function (n) { out[norm((W.aliases || {})[n] || n)] = W.out[n]; });
    // a player named to a roster plays for that country, even when the nationality on file differs (Boumedienne: FIN on file, Sweden's roster)
    var row = function (p, r, owned, nhl) {
      var k = norm(p.n), nc = named[k] || null, o = nc ? null : out[k] || null, nat = nc || (o && o.c) || p.nat;
      return { p: p, r: r, nat: nat, onFile: nat !== p.nat ? p.nat : null, g: teams[nat] || null, owned: owned, nhl: nhl, named: nc, out: o };
    };
    return (lists = { W: W, cut: (W.born || 2007) + '-01-01', teams: teams, row: row });
  }
  DP.wjcRows = function () {
    var W = DP.wjcOf(); if (!W) return null;
    var E = DP.E, X = listsOf(W), cut = X.cut, row = X.row;
    var V = DP.radarView ? DP.radarView() : null, seen = {}, rows = [];
    (V ? V.rows : []).forEach(function (r) {
      var p = r.p; if (!p.dob || p.dob < cut) return;
      seen[p.id] = 1; rows.push(row(p, r, !!p.gm, r.nhlNow));
    });
    // young players already past prospect status (ELCs in the NHL) are eligible by age too
    E.P.forEach(function (p) { if (p.gm && !seen[p.id] && p.dob && p.dob >= cut) rows.push(row(p, null, true, true)); });
    return { W: W, rows: rows, teams: X.teams };
  };
  // one team's own of them, in the same order (its MNR players, best first, then the others), without r and nhl: those need every
  // prospect there is valued (DP.radarView), and the first card of the Dashboard asks before the site shows anything
  DP.wjcMine = function (team) {
    var W = DP.wjcOf(); if (!W) return null;
    var E = DP.E, X = listsOf(W), own = E.P.filter(function (p) { return p.gm === team && p.dob && p.dob >= X.cut; }), mnr = function (p) { return p.ct === 'MNR'; };
    return { W: W, rows: own.filter(mnr).map(function (p) { return { p: p, v: E.stockOf(p) }; }).sort(function (a, b) { return b.v - a.v; }).map(function (x) { return x.p; })
      .concat(own.filter(function (p) { return !mnr(p); })).map(function (p) { return X.row(p, null, true, null); }) };
  };
  // a player's line at this World Juniors: the NHL's player pages list international games as a season line of their
  // own ("WJC-20" in this season; the build reads young players' pages nightly while the tournament is on)
  DP.wjcLine = function (p) {
    var id = DP.meta.seasonId, L = (p.car || []).filter(function (s) { return s[0] === id && s[1] === 'WJC-20'; })[0];
    if (!L || !(L[3] > 0)) return null;
    return p.G || p.pos === 'G' || p.slot === 'G' ? { G: true, gp: L[3], w: L[4], gaa: L[5], sv: L[6], so: L[7] } : { gp: L[3], g: L[4], a: L[5], pts: L[6] };
  };
  var wjcText = function (t) {
    return t.G ? t.gp + ' GP · ' + t.w + ' W · ' + U.fmt(t.sv, 3).replace(/^0/, '') + ' · ' + U.fmt(t.gaa, 2) + ' GAA' : t.gp + ' GP · ' + t.g + '-' + t.a + '-' + t.pts;
  };
  var wjcLink = function (r) { return r.r ? '<a class="plink" href="' + U.hash('radar', null, { p: r.r.key }) + '">' + esc(r.p.n) + '</a>' : ui.plink(r.p); };
  function wjcLeaders(rows, me) {
    var L = rows.map(function (r) { return { r: r, t: DP.wjcLine(r.p) }; }).filter(function (x) { return x.t; });
    if (!L.length) return '';
    var who = function (x) { return (x.r.p.gm ? U.teamLabel(x.r.p.gm) : '<span class="faint">unowned</span>'); };
    var link = wjcLink, li = function (x) { return '<li' + (me && x.r.p.gm === me ? ' style="font-weight:600"' : '') + '><span>' + (FLAG[x.r.nat] || '') + ' ' + link(x.r) + ' <span class="small faint">' + who(x) + '</span></span><span class="u-right num small">' + esc(wjcText(x.t)) + '</span></li>'; };
    var sk = L.filter(function (x) { return !x.t.G; }).sort(function (a, b) { return b.t.pts - a.t.pts || b.t.g - a.t.g || a.t.gp - b.t.gp; }).slice(0, 12);
    var gk = L.filter(function (x) { return x.t.G; }).sort(function (a, b) { return b.t.gp - a.t.gp || b.t.sv - a.t.sv; }).slice(0, 6);
    return '<div class="u-mt card"><h2>At the tournament</h2><div class="hint">Prospects on the site with games at this World Juniors (' + L.length + '), from the NHL\'s player pages (international games), read each night while it\'s on, so a day behind at most. Skaters: GP · G-A-P.</div>' +
      (sk.length ? '<ul class="list-plain">' + sk.map(li).join('') + '</ul>' : '') + (gk.length ? '<h3 class="small" style="margin:12px 0 4px">Goalies</h3><ul class="list-plain">' + gk.map(li).join('') + '</ul>' : '') + '</div>';
  }
  DP.WJC = { flag: FLAG, nation: NATION };   // for pages-wjcday.js, with wjcAt, wjcTime and wjcVs below
  // the tournament's games (W.games: start times in Eastern time, as NHL.com lists them; late December = EST, UTC-5)
  var etDate = function (g) { return new Date(g.d + 'T' + g.t + ':00-05:00'); };
  // in Eastern time, or (Settings) the reader's own, with the weekday when that is another day than the Eastern one
  var etTime = function (g) {
    var t = g.t, hr = +t.slice(0, 2), mi = t.slice(3, 5), d = etDate(g);
    if (U.store.get('zone', '') === 'own') return U.leagueTime(d, d.toLocaleDateString('en-CA') === g.d ? {} : { weekday: 'short' });
    return U.tie((hr % 12 || 12) + (mi !== '00' ? ':' + mi : '') + (hr < 12 ? ' a.m.' : ' p.m.') + ' ET');
  };
  DP.wjcAt = etDate; DP.wjcTime = etTime;
  var dayName = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
  // the day the page is about: today when there are games, or else the next day with some (null after the last one)
  var etToday = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(DP.E.now()); };
  var GAME = 3.5 * 36e5;   // (a game with overtime is over by then, as in pages-wjcday.js)
  // a game with no score here yet: '' before it, 'on now', or 'played' (its goals come in overnight)
  DP.wjcHow = function (g) { var st = DP.E.now() - etDate(g); return g.s ? 'played' : st < 0 ? '' : st < GAME - 36e5 ? 'on now' : 'played'; };
  var toPlay = function (W) { return W.games.concat(W.playoffs || []).filter(function (g) { return +etDate(g) + GAME > +DP.E.now(); }).sort(function (a, b) { return etDate(a) - etDate(b); }); };
  // ---- how the games ended (g.s = [a's goals, b's], g.x = 'OT' or 'SO', read from NHL.com each night: tools/research/wjc_results.py)
  var versus = function (g) {
    var c = function (k, won) { return '<span class="nw">' + (FLAG[k] || '') + ' ' + (won ? '<b>' : '') + esc(NATION[k] || k) + (won ? '</b>' : '') + '</span>'; };
    if (!g.s) return c(g.a) + ' vs ' + c(g.b);
    return c(g.a, g.s[0] > g.s[1]) + ' <span class="nw num wj-s"><b>' + g.s[0] + '–' + g.s[1] + '</b></span> ' + c(g.b, g.s[1] > g.s[0]) + (g.x ? ' <span class="small muted">(' + esc(g.x) + ')</span>' : '');
  };
  // a group's standings: 3 points for a win, 2 for one after regulation, 1 for a loss after regulation. Level on points: the
  // games between those teams (points, goal difference, goals), then all their games
  DP.wjcVs = versus;
  DP.wjcTable = function (W, k) {
    var T = {}, G = (W.groups || {})[k]; if (!G) return [];
    G.teams.forEach(function (c) { T[c] = { c: c, gp: 0, w: 0, ow: 0, ol: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
    var played = (W.games || []).filter(function (g) { return g.s && T[g.a] && T[g.b]; });
    var add = function (R, g) {
      [[g.a, 0], [g.b, 1]].forEach(function (x) {
        var r = R[x[0]], f = g.s[x[1]], a = g.s[1 - x[1]]; r.gp++; r.gf += f; r.ga += a;
        if (f > a) { r[g.x ? 'ow' : 'w']++; r.pts += g.x ? 2 : 3; } else { r[g.x ? 'ol' : 'l']++; r.pts += g.x ? 1 : 0; }
      });
    };
    played.forEach(function (g) { add(T, g); });
    var rows = G.teams.map(function (c) { return T[c]; });
    var by = function (a, b) { return b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf; };
    rows.sort(function (a, b) { return b.pts - a.pts; });
    var out = [];
    for (var i = 0; i < rows.length;) {
      var lvl = rows.filter(function (r) { return r.pts === rows[i].pts; }), M = {};
      lvl.forEach(function (r) { M[r.c] = { gp: 0, w: 0, ow: 0, ol: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
      if (lvl.length > 1) played.forEach(function (g) { if (M[g.a] && M[g.b]) add(M, g); });
      out = out.concat(lvl.slice().sort(function (a, b) { return by(M[a.c], M[b.c]) || by(a, b) || G.teams.indexOf(a.c) - G.teams.indexOf(b.c); }));
      i += lvl.length;
    }
    return out;
  };
  // is this country's tournament over? '' = no, or not known yet
  DP.wjcOut = function (W, c) {
    var P = W.playoffs || [], in1 = function (g) { return g.a === c || g.b === c; }, set = function (re) { var L = P.filter(function (g) { return re.test(g.g); }); return L.length && L.every(function (g) { return g.a && g.b; }) ? L : null; };
    var mine = P.filter(in1), last = mine[mine.length - 1];
    if (mine.some(function (g) { return !g.s; })) return '';
    if (!last) return set(/^Quarter/) && (set(/^Releg/) || !P.some(function (g) { return /^Releg/.test(g.g); })) ? 'didn\'t reach the quarterfinals' : '';
    var won = last.s[last.a === c ? 0 : 1] > last.s[last.a === c ? 1 : 0];
    return /^Champ/.test(last.g) ? (won ? 'won gold' : 'won silver') : /^Third/.test(last.g) ? (won ? 'won bronze' : 'finished fourth') : /^Releg/.test(last.g) ? (won ? 'stayed up' : 'relegated') : /^Quarter/.test(last.g) && !won ? 'out in the quarterfinals' : '';
  };
  // your prospects: the ones on a roster with their line so far and their next game, then the ones who can't be there
  // the big table with everybody no team of ours has (its first and third filter)
  function showFree(el) {
    var t = U.qs('#wj-t', el), S = U.qsa('select', t); if (DP.unfold) DP.unfold(t);
    [[0, 'un'], [2, 'on']].forEach(function (x) { if (S[x[0]]) { S[x[0]].value = x[1]; S[x[0]].dispatchEvent(new Event('change', { bubbles: true })); } }); t.closest('.card').scrollIntoView({ block: 'start' }); var f = U.qs('select', t); if (f) f.focus({ preventScroll: true });
  }
  // a country's next game in words, or how it went out
  function nextGame(W) {
    var left = toPlay(W), today = etToday();
    return function (c) {
      var g = left.filter(function (x) { return (x.a === c || x.b === c) && DP.wjcHow(x) !== 'played'; })[0]; if (!g) return esc((NATION[c] || c) + ' ' + DP.wjcOut(W, c)).replace(/^.* $/, '');   // (nothing: a playoff pairing that isn't known yet)
      var o = g.a === c ? g.b : g.a, d = dayName(g.d), far = Date.parse(g.d) - Date.parse(today) > 6 * 864e5;
      if (DP.wjcHow(g)) return 'On now <span class="nw">vs ' + (FLAG[o] || '') + ' ' + esc(NATION[o] || o) + '</span>';
      return (g.d === today ? 'Today' : far ? d.replace(/^.*?, /, '') + ',' : d.replace(/,.*/, '')) + ' ' + esc(etTime(g)) + ' <span class="nw">vs ' + (FLAG[o] || '') + ' ' + esc(NATION[o] || o) + '</span>';
    };
  }
  var flagOf = function (c) { return '<span class="wj-f" title="' + esc(NATION[c] || c) + '">' + (FLAG[c] || esc(c)) + '</span>'; };
  // everybody else's players there, by fantasy team, the team with the most first
  function oursCard(W, rows, me) {
    var by = {}, T = []; rows.forEach(function (r) { var g = r.p.gm; if (!r.named || !g || g === me) return; if (!by[g]) { by[g] = []; T.push(g); } by[g].push(r); });
    if (!T.length) return '';
    T.sort(function (a, b) { return by[b].length - by[a].length || (U.teamName(a) < U.teamName(b) ? -1 : 1); });
    var n = T.reduce(function (a, t) { return a + by[t].length; }, 0), no = DP.E.teams.filter(function (t) { return !by[t] && t !== me; });
    return '<div class="card" id="wj-ours"><h2>' + (me ? 'On the other teams' : 'On our teams') + ' <span class="faint small">' + n + '</span></h2><ul class="list-plain">' + T.map(function (t) {
      return '<li><span class="wj-p">' + U.teamBadge(t, 'sm') + ' <b>' + esc(U.teamName(t)) + '</b> <span class="faint small">' + by[t].length + '</span><br><span class="wj-who">' + by[t].sort(function (a, b) { return (b.r ? b.r.stock : 0) - (a.r ? a.r.stock : 0); }).map(function (r) {
        var l = DP.wjcLine(r.p); return '<span class="nw">' + flagOf(r.named) + ' ' + wjcLink(r) + (l ? ' <span class="small muted num">' + esc(l.G ? l.gp + ' GP' : l.g + '-' + l.a + '-' + l.pts) + '</span>' : '') + '</span>'; }).join(' ') + '</span></span></li>';
    }).join('') + '</ul>' + (no.length ? '<p class="small muted u-mts">Nobody there: ' + no.map(function (t) { return esc(U.teamName(t)); }).join(', ') + '.</p>' : '') + '</div>';
  }
  function classCard(W) {
    var L = DP.wjcClass ? DP.wjcClass(W) : [], next = nextGame(W); if (!L.length) return '';   // (DP.wjcClass: pages-draft.js)
    var li = function (x) {
      var s = x.s, G = String(x.pos).toUpperCase() === 'G', line = s && s.gp ? s.gp + ' GP' + (G || s.pts === undefined ? '' : ', ' + s.g + '-' + s.a + '-' + s.pts) : '', n = next(x.c);
      return '<li>' + flagOf(x.c) + '<span class="wj-p"><b><a class="plink" href="' + U.hash('draft', null, String(x.y) === String(DP.yr(1)) ? { p: x.k } : { tab: 'later', p: x.k, y: x.y }) + '">' + esc(x.n) + '</a></b> <span class="small faint">' + esc([x.pos, x.team && x.lg && x.team.indexOf('(' + x.lg + ')') < 0 ? x.team + ' (' + x.lg + ')' : x.team || x.lg].filter(Boolean).join(' · ')) + '</span><br><span class="small muted">' + [line && esc(line) + ' this season', n].filter(Boolean).join(' · ') + '</span></span>' +
        '<span class="u-right small">' + (x.gm ? U.teamBadge(x.gm, 'sm') + ' ' : '') + (x.rk ? '<b class="num">#' + x.rk + '</b>' : '<span class="faint">not ranked</span>') + '<br><span class="faint">' + x.y + '</span></span></li>';
    };
    return '<div class="card" id="wj-class"><h2>Draft eligibles to watch <span class="faint small">' + L.length + '</span></h2><div class="hint">No NHL club has drafted them yet. The number is their rank for that summer\'s draft, as in the <a href="#/draft">Draft Center</a>.</div><ul class="list-plain">' + L.slice(0, 8).map(li).join('') + '</ul>' +
      (L.length > 8 ? '<details class="fine"><summary>The other ' + (L.length - 8) + '</summary><ul class="list-plain">' + L.slice(8).map(li).join('') + '</ul></details>' : '') + '</div>';
  }
  // drafted by an NHL club, on a roster there, and on no team of ours
  function freeCard(W, rows) {
    var L = rows.filter(function (r) { return r.named && !r.owned; }).sort(function (a, b) { return (b.r ? b.r.stock : 0) - (a.r ? a.r.stock : 0); }), next = nextGame(W); if (!L.length) return '';
    return '<div class="card" id="wj-free"><h2>Drafted, but on no team of ours <span class="faint small">' + L.length + '</span></h2><div class="hint">The best by prospect value, of the players this site rates. The countries also have drafted players it doesn\'t rate. A big tournament can change that.</div><ul class="list-plain">' + L.slice(0, 8).map(function (r) {
      var t = DP.wjcLine(r.p), n = next(r.named);
      return '<li>' + flagOf(r.named) + '<span class="wj-p"><b>' + wjcLink(r) + '</b> <span class="small faint">' + esc((r.p.pos || '') + (r.p.t ? ' · ' + r.p.t : '')) + '</span>' + (n ? '<br><span class="small muted">' + n + '</span>' : '') + '</span><span class="u-right small">' + (t ? '<span class="num nw">' + esc(wjcText(t)) + '</span>' : r.r ? '<span class="num">' + U.fmt(r.r.stock, 1) + '</span> <span class="faint">#' + r.r.rank + '</span>' : '') + '</span></li>';
    }).join('') + '</ul>' + (L.length > 8 ? '<p class="u-mts"><button type="button" class="btn sm" id="wj-un">All ' + L.length + ' in the table below</button></p>' : '') + '</div>';
  }
  function mineCard(W, rows, me) {
    var my = rows.filter(function (r) { return r.p.gm === me; }).sort(function (a, b) { return (b.r ? b.r.stock : 0) - (a.r ? a.r.stock : 0); }), on = my.filter(function (r) { return r.named; }), off = my.filter(function (r) { return !r.named; });
    if (!my.length) return '';
    var next = nextGame(W);
    var why = function (r) { return r.out ? r.out.why === 'injured' ? 'injured' : r.out.why || 'withdrew' : r.nhl ? 'in the NHL' : !r.g ? 'country not in it' : (W.rosters || {})[r.nat] ? 'not on the list' : 'no list yet'; };
    var by = {}, order = []; off.forEach(function (r) { var k = why(r); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(r); });
    return '<div class="card" id="wj-mine"><h2>Your prospects</h2>' + (on.length ? '<ul class="list-plain">' + on.map(function (r) {
      var t = DP.wjcLine(r.p), n = next(r.named);
      return '<li><span class="wj-f" title="' + esc(NATION[r.named] || r.named) + '">' + (FLAG[r.named] || esc(r.named)) + '</span><span class="wj-p"><b>' + wjcLink(r) + '</b> <span class="small faint">' + esc((r.p.pos || '') + (r.p.t ? ' · ' + r.p.t : '')) + '</span>' + (n ? '<br><span class="small muted">' + n + '</span>' : '') + '</span>' +
        '<span class="u-right small">' + (t ? '<span class="num nw">' + esc(wjcText(t)) + '</span>' : DP.wjcFinal(W, r.named) ? '<span class="badge good">on the roster</span>' : '<span class="badge" title="On a camp or preliminary list: can still be cut">camp list</span>') + '</span></li>';
    }).join('') + '</ul>' : '<p class="small">None of yours is ' + onList(W) + '.</p>') +
      (order.length ? '<p class="small muted u-mts">Young enough to play, but not there: ' + order.map(function (k) { return by[k].map(wjcLink).join(', ') + ' (' + esc(k) + ')'; }).join('; ') + '.</p>' : '') + '</div>';
  }
  function gamesCard(W, rows, me) {
    if (!(W.games || []).length) return '';
    var R = W.rosters || {};
    // league-owned players who could be in the game: named to the country's roster, or (before it's added) eligible and not in the NHL
    var side = function (c) { return rows.filter(function (r) { return r.owned && r.nat === c && (R[c] ? r.named === c : !r.nhl); }); };
    var one = function (g) {
      var t = '<span class="nw small muted wj-t">' + esc(etTime(g)) + '</span>', at = ' <span class="faint small">' + esc(g.v) + '</span>';
      if (g.g && !(g.a && g.b)) return '<li>' + t + '<span>' + esc(g.g) + at + '</span></li>';   // (a playoff game whose pairing isn't set)
      var on = side(g.a).concat(side(g.b)), mine = me ? on.filter(function (r) { return r.p.gm === me; }) : [];
      return '<li' + (mine.length ? ' class="mine"' : '') + '>' + t + '<span>' + (g.g ? '<span class="small muted">' + esc(g.g) + '</span> ' : '') + versus(g) + (g.s ? '' : at) +
        '<br><span class="small muted">' + (on.length ? on.length + ' of our prospects' : 'None of our prospects') + (mine.length ? ', <b>yours: ' + mine.map(function (r) { return '<span class="nw">' + esc(DP.wjcShort(r)) + '</span>'; }).join(', ') + '</b>' : '') + '</span></span></li>';
    };
    var days = {}, order = [], today = etToday(), said = !!(DP.wjcDay && DP.wjcDay()), left = toPlay(W).filter(function (g) { return !said || g.d > today; }), d0 = left[0] ? left[0].d : null, all = W.games.concat(W.playoffs || []);   // (from the first game on today's games are in the card on top, pages-wjcday.js)
    all.forEach(function (g) { if (!days[g.d]) { days[g.d] = []; order.push(g.d); } days[g.d].push(g); });
    order.sort();
    var day = function (d) { return '<h3 class="small wj-d">' + (d === today ? 'Today, ' : '') + esc(dayName(d)) + '</h3><ul class="list-plain wj-g">' + days[d].sort(function (a, b) { return etDate(a) - etDate(b); }).map(one).join('') + '</ul>'; };
    var fold = function (l, t) { return l.length ? '<details class="fine"><summary>' + t + '</summary>' + l.map(day).join('') + '</details>' : ''; };
    var after = order.filter(function (d) { return d0 && d > d0; }), before = order.filter(function (d) { return (!d0 || d < d0) && !(said && d === today); });
    // (the group stage is over and a pairing still isn't here: "aren't set until the group stage ends" stood there to the final)
    var gn = W.gamesNote || '', go = toPlay(W); if (!go.some(function (g) { return !g.g; })) gn = gn.replace(/ The top four in each group reach the quarterfinals; the pairings aren't set until the group stage ends\./, '') + (go.length ? ' The playoff pairings come in the night after they are set.' : '');
    return '<div class="card" id="wj-games"><h2>Games</h2><div class="hint">Our prospects = players on our teams who are on either roster' + (/camp/.test(onList(W)) ? ' (or on the camp list, until a roster is final). ' : '. ') + (all.some(function (g) { return !g.a; }) ? esc(U.store.get('zone', '') === 'own' ? gn.replace('Start times are Eastern (ET), as NHL.com lists them', 'Start times in your time zone, from NHL.com\'s list') : gn) : U.store.get('zone', '') === 'own' ? 'Start times in your time zone.' : 'Start times are Eastern (ET).') + '</div>' + (d0 ? day(d0) : '') +
      fold(after, 'The other days (' + after.length + '), playoffs included') + fold(before, d0 ? 'Days already played (' + before.length + ')' : 'All the games') + '</div>';
  }
  // home page to-do line, two weeks before the tournament until the day after it ends: your named prospects, how they did
  // last night (DP.wjcNews, once its file is loaded) and today's games for them
  DP.wjcTodo = function (me, link) {
    var D = me ? DP.wjcMine(me) : null; if (!D || !(D.W.games || []).length) return null;
    var W = D.W, E = DP.E, now = E.now(), st = etDate(W.games[0]), en = new Date(W.end + 'T23:59:00-07:00');
    if (st - now > 14 * 864e5) return null;
    var mine = D.rows.filter(function (r) { return r.p.gm === me && r.named; }), out = D.rows.filter(function (r) { return r.p.gm === me && r.out; });
    if (!mine.length && !out.length) return null;
    var last = DP.wjcShort, nm = function (r) { return link && r.p ? ui.plink(r.p, last(r)) : esc(last(r)); };   // link: the names open the player card. last: "H. Brzustewicz": one team can own two players with the same last name
    var names = function (rs, k) { return rs.slice(0, k).map(function (r) { return '<span class="nw">' + nm(r) + ' ' + (FLAG[r.nat] || '') + '</span>'; }).join(', ') + (rs.length > k ? ' +' + (rs.length - k) : ''); };
    var outTxt = out.length ? ' · out: ' + out.map(function (r) { return nm(r) + ' (' + (r.out.why || 'withdrew') + ')'; }).join(', ') : '';
    var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    var news = DP.wjcNews ? DP.wjcNews(me, link) : '';
    if (now > en || (DP.wjcOn && (DP.wjcOn() || {}).over)) return news && now - new Date(W.end + 'T00:00:00-05:00') < 2 * 864e5 ? ['', '🌍', news, '#/wjc'] : null;
    if (today < W.games[0].d) { // calendar days (Eastern) to opening day
      var dd = Math.round((Date.parse(W.games[0].d + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
      return ['', '🌍', 'World Juniors ' + (dd === 1 ? 'tomorrow' : 'in ' + dd + ' days') + ': ' + (mine.length ? mine.length + ' of your prospects ' + onList(W) + ' (' + names(mine, 4) + ')' : 'none of your prospects ' + onList(W)) + outTxt, '#/wjc'];
    }
    var all = W.games.concat(W.playoffs || []).filter(function (x) { return x.d === today && x.a && x.b; }), left = all.filter(function (x) { return !news || now - etDate(x) < 3 * 36e5; });   // with the lines so far, only the games still to come
    var g = left.map(function (x) {
      var who = mine.filter(function (r) { return r.nat === x.a || r.nat === x.b; });
      return who.length ? '<span class="nw">' + (FLAG[x.a] || '') + (x.s ? ' ' + x.s[0] + '–' + x.s[1] + ' ' : ' vs ') + (FLAG[x.b] || '') + '</span> ' + esc(x.s ? x.x || '' : DP.wjcHow(x) || etTime(x)).replace(/.$/, '$& ') + '(' + who.map(function (r) { return '<span class="nw">' + nm(r) + '</span>'; }).join(', ') + ')' : '';
    }).filter(Boolean);
    var po = (W.playoffs || []).filter(function (x) { return x.d === today && !(x.a && x.b) && (!news || now - etDate(x) < 3 * 36e5); });
    var pts = mine.map(function (r) { var t = DP.wjcLine(r.p); return t && !t.G ? t.pts : 0; }).reduce(function (a, b) { return a + b; }, 0);
    var tail = pts ? ' · ' + pts + ' point' + (pts === 1 ? '' : 's') + ' so far' : '';
    if (news) tail = '';
    if (g.length) return ['', '🌍', (news ? news + '. Today: ' + g.slice(0, 2).join(' · ') + (g.length > 2 ? ' and ' + (g.length - 2) + ' more' : '') : 'World Juniors today: ' + g.join(' · ')) + tail, '#/wjc'];
    if (po.length) return ['', '🌍', (news ? news + '. Today: ' : 'World Juniors today: ') + esc(po.map(function (x) { return x.g.replace(/ \d+$/, 's'); }).filter(function (x, i, A) { return A.indexOf(x) === i; }).join(', ')) + (mine.length && !news ? ' · ' + mine.length + ' of your prospects ' + (mine.length === 1 ? 'was' : 'were') + ' on a roster' : '') + tail, '#/wjc'];
    if (news) return ['', '🌍', news + (left.length < all.length ? '' : '. No games for yours today'), '#/wjc'];
    return ['', '🌍', 'World Juniors: ' + mine.length + ' of your prospects on a roster (' + names(mine, 4) + '), no games for them today' + tail, '#/wjc'];
  };
  DP.pages.wjc = {
    title: 'World Juniors',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, D = DP.wjcRows();
      var h = '<div class="page-head"><h1>' + ui.icon('wjc') + 'World Juniors</h1><p class="sub">Which of our prospects play, when, and how they do. A big tournament moves a prospect\'s value.</p></div>';
      h += '<div id="wj-day"></div>';   // from the first game on: how the prospects did yesterday (pages-wjcday.js)
      if (!D) { el.innerHTML = h + '<div class="callout">The ' + DP.yr(1) + ' tournament starts around Christmas. Its groups, its games and which of our prospects are on a list come in here before it (for the commissioner: tools/research/wjc.json).</div>'; return; }
      var W = D.W, g0 = (W.games || [])[0], st = g0 ? etDate(g0) : new Date(W.start + 'T17:00:00Z'), now = E.now();
      var cd = st > now ? DP.countdown(st) : null;
      // calendar days (Eastern) to opening day, as the dashboard counts them (the whole days left read 7 here and 8 there.
      // HQ usability test); the exact time to the first game is in the tooltip. The morning of the first day says so, with the hour ("0 days" stood there until the puck dropped)
      var cdays = cd && g0 ? Math.round((Date.parse(g0.d + 'T12:00:00Z') - Date.parse(etToday() + 'T12:00:00Z')) / 864e5) : cd ? cd.d : 0;
      h += (cd ? '<div class="countdown"><div title="' + esc((cdays ? 'Days to opening day; first' : 'First') + ' game in ' + cd.text) + '"><div class="cd-n num">' + (cdays || 'Today') + '</div><div class="cd-l">' + (!cdays ? (g0 ? esc(etTime(g0)) : '') : cdays === 1 ? 'day' : 'days') + '</div></div><div class="cd-t">' : '<div class="small muted u-mt u-mb"><div>') + '<b>' + esc(W.name) + '</b>: ' + esc(U.date(new Date(W.start + 'T12:00:00Z'))) + ' – ' + esc(U.date(new Date(W.end + 'T12:00:00Z'))) + ', ' + esc((W.venues || []).join(' and ')) + '. ' + esc(W.eligibility || '') + '</div></div>';
      var rows = D.rows, owned = rows.filter(function (r) { return r.owned; }), named = rows.filter(function (r) { return r.named; }), fin = named.filter(function (r) { return DP.wjcFinal(W, r.named); }).length;
      // who it's about: yours and the games, then everybody else's, the draft eligibles and the drafted ones without an owner
      h += '<div class="grid g2">' + (me ? mineCard(W, rows, me) : '') + gamesCard(W, rows, me) + '</div>';
      h += wjcLeaders(rows, me);
      h += '<div class="grid g2 u-mt">' + oursCard(W, rows, me) + '<div class="grid">' + classCard(W) + freeCard(W, rows) + '</div></div>';
      // the ten countries: who of ours is on each list; how the lists stand is behind a click
      h += '<div class="grid g2 u-mt">' + Object.keys(W.groups || {}).map(function (g) {
        var G = W.groups[g], notes = G.teams.filter(function (c) { return (W.rosterNotes || {})[c]; });
        var tb = DP.wjcTable(W, g), on1 = tb.some(function (r) { return r.gp; });   // from the first result on: in the order of the standings
        return '<div class="card"><h2>Group ' + esc(g) + ' <span class="faint small">' + esc(G.venue) + '</span></h2>' + (on1 ? '<div class="hint">The first four reach the quarterfinals. Three points for a win, two for one in overtime or a shootout, one for losing there.</div>' : '') + '<ul class="list-plain wj-gr">' + (on1 ? tb : G.teams.map(function (c) { return { c: c }; })).map(function (r, i) {
          var c = r.c, fate = on1 ? DP.wjcOut(W, c) : '', rec = on1 ? '<br><span class="small"><b class="num">' + r.pts + '</b> point' + (r.pts === 1 ? '' : 's') + ' <span class="muted">· ' + r.gp + ' GP · <span class="nw">' + (r.w + r.ow) + '-' + (r.l + r.ol) + (r.ow + r.ol ? ' (' + [r.ow ? r.ow + ' won' : '', r.ol ? r.ol + ' lost' : ''].filter(Boolean).join(', ') + ' in OT)' : '') + '</span> · <span class="nw">goals ' + r.gf + '–' + r.ga + '</span></span></span>' + (fate ? '<br><span class="small">' + esc(fate.replace(/^./, function (x) { return x.toUpperCase(); })) + '</span>' : '') : '';
          var on = owned.filter(function (r) { return r.named === c; }), has = (W.rosters || {})[c], my = me ? on.filter(function (r) { return r.p.gm === me; }).length : 0;
          return '<li' + (on1 && i === 4 ? ' class="wj-cut"' : '') + '><span>' + (on1 ? '<span class="num muted">' + (i + 1) + '.</span> ' : '') + (FLAG[c] || '') + ' <b>' + esc(NATION[c] || c) + '</b> ' + (on1 && has && DP.wjcFinal(W, c) ? '' : has ? DP.wjcFinal(W, c) ? '<span class="badge good">final roster</span>' : '<span class="badge">camp list</span>' : '<span class="badge">no list yet</span>') + rec + '</span>' +
            '<span class="u-right small muted">' + (has ? (on.length || 'none') + ' of ours' + (my ? (on1 ? '<br>' : ', ') + '<b>' + my + ' yours</b>' : '') : '') + '</span></li>';
        }).join('') + '</ul>' + (notes.length ? '<details class="fine"><summary>How each roster stands</summary>' + notes.map(function (c) { return '<p class="small"><b>' + esc(NATION[c] || c) + ':</b> ' + esc(W.rosterNotes[c]) + '.</p>'; }).join('') + '</details>' : '') + '</div>';
      }).join('') + '</div>';
      if ((W.status || []).length) h += '<details class="fine small"><summary>Roster news (' + W.status.length + ')</summary>' + W.status.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</details>';
      h += '<div class="u-mt card flush" data-fold="' + owned.length + ' of ours by name and country, and ' + (rows.length - owned.length) + ' unowned"><h2>Everyone young enough</h2><div class="hint">' + rows.length + ' prospects on the site were born in ' + W.born + ' or later, ' + owned.length + ' of them on our teams. ' + named.length + ' are on a list (' + fin + ' on final rosters). The ' + owned.filter(function (r) { return r.nhl; }).length + ' already in the NHL usually stay with their teams. Prospect value = as under Prospects.</div><div id="wj-t" class="u-pad u-padb"></div></div>';
      h += '<details class="fine small muted"><summary>Sources (checked ' + U.date(W.checked ? new Date(W.checked) : null) + ')</summary><p>' + (W.sources || []).map(function (x) { return '<a target="_blank" rel="noopener" href="' + esc(x.url) + '">' + esc(x.name) + '</a>'; }).join(' · ') + '.</p></details>';
      el.innerHTML = h;
      if (DP.wjcDraw) DP.wjcDraw(U.qs('#wj-day', el));
      var natOpts = [['', 'All']].concat(Object.keys(D.teams).map(function (c) { return [c, (NATION[c] || c)]; })).concat([['other', 'Not playing']]);
      ui.table(U.qs('#wj-t', el), {
        rows: rows, sort: 'stock', csv: 'world-juniors-watch-list.csv', search: function (r) { return r.p.n + ' ' + (NATION[r.nat] || r.nat || ''); },
        rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', def: 'owned', opts: [['', 'Everyone'], ['owned', 'Owned'], ['mine', 'My team'], ['un', 'Not owned']], fn: function (r, v) { return v === 'owned' ? r.owned : v === 'mine' ? r.p.gm === me : !r.owned; } },
          { l: 'Country', opts: natOpts, fn: function (r, v) { return v === 'other' ? !r.g : r.nat === v; } },
          { l: 'Show', def: named.length ? 'on' : '', opts: [['', 'All'], ['on', 'At the tournament'], ['go', 'Not in the NHL'], ['nhl', 'In the NHL']], fn: function (r, v) { return v === 'on' ? !!r.named : v === 'nhl' ? r.nhl : !r.nhl; } }],
        cols: [
          { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return r.r ? '<span class="pc">' + ui.pos(r.p) + '<span class="pct"><a class="plink" href="' + U.hash('radar', null, { p: r.r.key }) + '">' + esc(r.p.n) + '</a> <span class="faint small">' + esc(r.p.t || '') + '</span></span></span>' : ui.pcell(r.p, { pos: 1 }); } },
          { k: 'nat', ph: 1, l: 'Country', v: function (r) { return NATION[r.nat] || r.nat || ''; }, f: function (r) { return '<span class="nw" title="' + esc(NATION[r.nat] || r.nat || '') + '">' + (FLAG[r.nat] || '') + ' <span class="no-ph">' + esc(NATION[r.nat] || r.nat || '–') + '</span><span class="ph-only">' + esc(r.nat || '–') + '</span></span>' + (!r.g ? ' <span class="faint small">' + (r.nat === 'RUS' ? 'can\'t play' : 'not in the top group') + '</span>' : '') + (r.onFile ? ' <span class="faint small">(nationality on file: ' + esc(NATION[r.onFile] || r.onFile) + ')</span>' : ''); } },
          { k: 'dob', l: 'Born', v: function (r) { return r.p.dob; }, f: function (r) { return '<span class="small nw">' + esc(U.dateY ? U.dateY(r.p.dob) : r.p.dob) + '</span>'; } },
          { k: 'gm', ph: 1, l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return r.p.gm ? U.teamLabel(r.p.gm) : '<span class="faint">' + (r.r && r.r.x && !r.r.x.inPool ? 'not in Fantrax' : 'unowned') + '</span>'; }, asc: true },
          { k: 'tour', ph: 1, l: 'At the tournament', v: function (r) { var t = DP.wjcLine(r.p); return t ? (t.G ? t.gp : t.pts + t.gp / 100) : null; }, f: function (r) { var t = DP.wjcLine(r.p); return t ? '<span class="small nw">' + esc(wjcText(t)) + '</span>' : '<span class="faint small">–</span>'; } },
          { k: 'named', ph: 1, l: 'Roster', v: function (r) { return r.named ? 1 : r.out ? -1 : 0; }, f: function (r) { return r.named ? (DP.wjcFinal(W, r.named) ? '<span class="badge good">named</span>' : '<span class="badge" title="On a camp or preliminary list: can still be cut">camp list</span>') : r.out ? '<span class="badge warn">' + (r.out.why === 'injured' ? 'out, injured' : r.out.why || 'withdrew') + '</span> <span class="faint small nw">' + esc(U.date(new Date(r.out.d + 'T12:00:00Z'))) + '</span>' : '<span class="faint small">–</span>'; } },
          { k: 'where', l: 'Playing now', cls: 'wj-w', v: function (r) { return r.nhl ? 'NHL' : r.r && r.r.where ? r.r.where.lg : ''; }, f: function (r) { var dn = r.r && r.r.down ? ' <span class="faint small">(off the NHL roster, seen ' + esc(U.date(new Date(r.r.down + 'T12:00:00Z'))) + ')</span>' : ''; return r.nhl ? '<span class="badge info">NHL</span>' : r.r && r.r.where ? esc(r.r.where.lg) + ' <span class="faint small">' + esc(r.r.where.team || '') + '</span>' + dn : dn ? dn.replace(/^ /, '') : '–'; } },
          { k: 'line', l: 'This season', cls: 'nw', v: null, f: function (r) { var l = r.r && r.r.lines && r.r.lines[0]; return l ? '<span class="small">' + esc(l[0]) + ' ' + (r.p.slot === 'G' || r.p.G ? l[2] + ' GP' : l[2] + ' GP, ' + l[3] + '-' + l[4] + '-' + l[5]) + '</span>' : '<span class="faint small">–</span>'; } },
          { k: 'stock', l: 'Prospect value', cls: 'num hw1', v: function (r) { return r.r ? r.r.stock : null; }, f: function (r) { return r.r ? U.fmt(r.r.stock, 1) + ' <span class="faint small">#' + r.r.rank + '</span>' : '<span class="faint">–</span>'; } }
        ].filter(function (c) { return c.k !== 'tour' || rows.some(function (r) { return DP.wjcLine(r.p); }); })   // (empty until the first games)
      });
      var un = U.qs('#wj-un', el); if (un) un.addEventListener('click', function () { showFree(el); });
    }
  };
})();
