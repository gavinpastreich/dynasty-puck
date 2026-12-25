/* Dynasty Puck HQ - a player's page (#/player/<id>) and card (DP.openPlayer). The numbers the quick view shows too are in player.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C, stat = DP.statTile, SKL = DP.lineCats.F, GKL = DP.lineCats.G;
  DP.pages = DP.pages || {};

  // the last step of the rest-of-season projection (pages-about.js, methods 1 "Spread"): each rate pulled toward its category's average
  function shrinkTxt(p) {
    var r = DP.league.ros || {}, sh = p.G ? r.shrinkG : r.shrink; if (!sh) return '';
    var v = Object.keys(sh).map(function (k) { return !p.G && r.ice && r.ice[k] ? r.ice[k] : sh[k]; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    var pc = function (x) { return Math.round(x * 100) + '%'; };
    var rng = Math.round(lo * 100) + '–' + pc(hi);
    return p.G ? ' Then his SV% and shutout rate are pulled toward the goalie average (he keeps ' + pc(sh.SV) + ' and ' + pc(sh.SHO) + ' of his gap from it), since goalies projected far from average fell back toward it this season.'
      : ' Then each category is pulled toward its average' + (r.ice ? ', in ' + Object.keys(r.ice).length + ' of them the average of players at his position with his ice time' : '') + ' (he keeps ' + rng + ' of his gap from it, depending on the category), since the highest projections fell back this season and the lowest did better (<a href="#/rules?view=methods&at=m-1">how it works</a>).';
  }
  // the rest-of-season blend weights from the build (DP.league.ros): "15-150" style range for the player's kind
  // the share of them a skater's preseason number gets: less with little NHL history (ROS_K_NEW in the build)
  function kShare(p) {
    var n = !p.G && DP.league && DP.league.ros && DP.league.ros.kNew; if (!n) return 1;
    var y = DP.E.Y0 - 3, gp = (p.h || []).reduce(function (s, h) { return s + (h[0] >= y * 10000 + y + 1 && h[0] < DP.E.Y0 * 10000 ? h[1] : 0); }, 0);
    return Math.min(1, n[0] + (1 - n[0]) * gp / n[1]);
  }
  function rosK(p) {
    var r = DP.league && DP.league.ros, k = r && (p.G ? r.kG : r.k), f = kShare(p);
    var v = k ? Object.keys(k).map(function (c) { return Math.max(1, Math.round(k[c] * f)); }) : [];
    if (!v.length) return 'a set number of';
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    return lo === hi ? String(lo) : lo + '-' + hi;
  }
  // percentile of a per-game rate among regular players at the same slot
  var pctCache = {};
  function pctile(p, key) {
    var ck = p.slot + key + DP.E.version;
    if (!pctCache[ck]) {
      pctCache[ck] = DP.E.P.filter(function (q) { return q.slot === p.slot && q.r && q.projGP >= 30; })
        .map(function (q) { return q.r[key]; }).sort(function (a, b) { return a - b; });
    }
    var arr = pctCache[ck], v = p.r ? p.r[key] : null;
    if (v === null || v === undefined || !arr.length) return null;
    var lo = 0, hi = arr.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (arr[mid] < v) lo = mid + 1; else hi = mid; }
    return lo / arr.length;
  }

  function links(p) {
    var q = encodeURIComponent(p.n), L = [];
    if (p.slug) L.push(['NHL.com', 'https://www.nhl.com/player/' + p.slug]);
    else if (p.nhl) L.push(['NHL.com', 'https://www.nhl.com/player/' + p.nhl]);
    L.push(['EliteProspects', 'https://www.eliteprospects.com/search/player?q=' + q]);
    L.push(['Hockey-Reference', 'https://www.hockey-reference.com/search/search.fcgi?search=' + q]);
    L.push(['PuckPedia', 'https://puckpedia.com/search?q=' + q]);
    L.push(['Daily Faceoff', 'https://www.dailyfaceoff.com/search?q=' + q]);
    L.push(['News', 'https://news.google.com/search?q=' + encodeURIComponent('"' + p.n + '" hockey')]);
    return L.map(function (l) { return '<a class="btn sm" target="_blank" rel="noopener" href="' + esc(l[1]) + '">' + esc(l[0]) + ' ↗</a>'; }).join(' ');
  }

  // how much of his team's schedule he is expected to play from here: the rest-of-season games from the data build (the
  // games his injury listing still costs, p.mis, then his long-run share) and the week-to-week share (p.av)
  // the week being set, for a player on the injury list: the list's history and what locked-in players did
  function injWeekLine(p) {
    var E = DP.E, lw = E.injWeek ? E.lockWeek() : null, iw = lw !== null && lw !== undefined ? E.injWeek(p, lw) : null;
    if (!iw) return '';
    return ' <b>Week ' + (lw + 1) + '</b> (' + iw.N + (iw.N === 1 ? ' game' : ' games') + '): players listed this way played about <b>' + U.fmt(iw.curve, 1) + '</b>' +
      // (only day-to-day, OUT and IR without a date: for the longer listings both numbers are one, "about 0.3; locked in, about 0.3")
      (U.fmt(iw.set, 1) !== U.fmt(iw.curve, 1) ? '; locked into a lineup by their manager, about <b>' + U.fmt(iw.set, 1) + '</b> (managers know more than the list)' : '') + '.' +
      (E.INJ_ADJ.pre[E.injGroup(p)] ? ' Suggested lineups count him as healthy until the lock: check the news before it.' : '');
  }
  DP.injWeekLine = injWeekLine;   // (for the check)
  function availLine(p) {
    var E = DP.E;
    if (typeof p.av !== 'number' || !p.nt26 || !DP.league.ros || !DP.league.ros.av) return '';
    var left = (DP.nhl.sched[p.nt26] || []).filter(function (r) { return r[0] >= E.dataDay(); }).length;
    if (!left) return '';   // his team has played its last game: there is no share of nothing to give
    var rem = E.remGP(p), mis = Math.min(left, p.mis || 0), rest = left - mis > 0.5 ? Math.min(1, rem / (left - mis)) : 0, iwl = injWeekLine(p);
    var why = ['recent weeks count most', 'games missed while day-to-day included'];
    if (!p.ytd) why.push('no NHL games yet this season');
    if (p.inj && /IR|OUT|Injured/i.test(p.inj[0])) why.push('weeks on the injury list left out');
    else if (!p.G) why.push(p.dep && p.dep.ln ? 'in his team\'s lineup on Daily Faceoff (' + p.dep.ln + ')' : 'not in his team\'s lineup on Daily Faceoff');
    return '<p class="u-mts small"><b>' + ui.icon('plan') + ' Availability</b>: about <b>' + (left === 1 ? U.odds(Math.min(1, rem)) + '</b> to play in ' + esc(p.nt26) + '\'s last game' : U.fmt(rem, 0) + '</b> of ' + esc(p.nt26) + '\'s ' + left + ' games left') +
      (left === 1 ? (mis ? ' (listed ' + esc(p.inj[0] + (p.inj[2] ? ', ' + p.inj[2] : '')) + ')' : '') : mis ? '. Listed ' + esc(p.inj[0] + (p.inj[2] ? ', ' + p.inj[2] : '')) + ': players listed that way this season went on to miss about <b>' + U.fmt(mis, 0) + '</b> more of their team\'s games, then he plays about ' + U.pct(rest) + ' of the rest' : ' (about ' + U.pct(rest) + ' of them)') +
      // on the injury list the week line replaces the recent share (the weekly model uses the list, then his long-run share)
      (iwl ? '.' + iwl : '. Next few weeks: <b>' + U.pct(p.av) + '</b> of games (' + why.join('; ') + ').') + ' <a href="#/rules?view=methods&amp;at=m-1">How</a></p>';
  }
  // his NHL roster moves in the last 30 days (data/nhlmoves.js, loaded on demand by the Line & PP Changes page code)
  function fillMoves(root) {
    if (!root || !DP.loadMoves) return;
    U.qsa('[data-moves]', root).forEach(function (box) {
      var p = DP.E.byId[box.dataset.moves]; if (!p || box.dataset.done) return; box.dataset.done = '1';
      DP.loadMoves(function (M) {
        if (!M || !document.body.contains(box)) return;
        var cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
        var ev = (M.ev || []).filter(function (m) { return m[1] === p.nhl && m[0] >= cut; });
        if (!ev.length) return;
        box.innerHTML = '<p class="u-mts"><b>NHL roster</b>: ' + ev.map(function (m) { return DP.moveText(m) + ', seen ' + esc(U.date(new Date(m[0] + 'T12:00:00Z'))); }).join('; ') + ' <a href="#/lines?view=moves">All moves →</a></p>';
      });
    });
  }
  // why the outlook's first season isn't the WAR of the season rankings: one player's page, or the ones being compared (a list, against the table there)
  DP.war0Note = function (x) {
    var L = [].concat(x).filter(function (p) { return p.yWar && typeof p.WAR === 'number' && p.yWar[0] - p.WAR > 0.05; }), one = !Array.isArray(x), a = function (p) { return U.fmt(p.yWar[0], 1); }, b = function (p) { return U.fmt(p.WAR, 1); }; if (!L.length) return '';
    return ' ' + DP.E.YEARS[0].slice(2) + ' counts the games ' + (one ? 'he' : 'a player') + ' misses beyond his normal season at replacement level (he goes to IR and his manager adds a player), so ' +
      (one ? 'it is ' + a(x) + ' here against ' + b(x) + ' in the season rankings; only the part still to play counts toward his value.' : 'it is above the WAR in the table: ' + L.map(function (p) { return esc(p.n) + ' ' + a(p) + ' here, ' + b(p) + ' there'; }).join('; ') + '.');
  };
  // up to 10 projected NHL games (E.nhlPath; from there to 20 they grow in) the model has no later seasons for a player past the prospect model's age who was no regular last season: Igor
  // Shesterkin, 5 games and out for the season, stood at 0.0 through 2032-33 with a save percentage above most, and nothing said why
  DP.laterNote = function (p) {
    var E = DP.E, g = Math.round(p.projGP || 0); if (!p.r || p.projGP >= 20 || p._pros || !p.yWar || p.yWar.slice(1).some(function (w) { return w !== 0; })) return '';
    var few = ' He is projected for ' + (g ? 'only ' + g + ' NHL game' + (g === 1 ? '' : 's') : 'no NHL games') + ' in ' + DP.sy(0);
    // a regular last season, but E.SHORT.none or older: that is what such players went on to do, not a gap in the model (tools/research/audit_later.py short)
    if (E.wasRegular(p)) return few + '. Regulars of ' + E.SHORT.none + ' and up who played that little gave next to nothing in the seasons after, so no later season counts: the 0.0 from ' + E.YEARS[1].slice(2) + ' on.';
    return few + ', and ' + (E.SHORT ? 'up to ' + E.SHORT.join : 'under 20') + ' the model makes no forecast for the later seasons: the 0.0 from ' + E.YEARS[1].slice(2) + ' on means unknown, not that he will be no help.';
  };
  // why a good goalie's outlook falls (and a poor one's climbs) from this season to the next at an age where the curve is flat: E.G_KEEP
  DP.packNote = function (p) { return p.G && DP.E.G_KEEP.share < 1 && DP.E.nhlPath(p) ? ' A goalie\'s later seasons start closer to an average starter\'s than this one: the best and the worst both come back to the pack.' : ''; };
  DP.playerHtml = function (p, full) {
    var E = DP.E, h = '', dr = p.dr;
    var bio = [];
    if (p.age) bio.push('Age ' + U.fmt(U.ageNow(p), 1));
    if (p.sh) bio.push((p.G ? 'Catches ' : 'Shoots ') + p.sh);
    if (p.ht) bio.push(Math.floor(p.ht / 12) + '\'' + (p.ht % 12) + '"' + (p.wt ? ', ' + p.wt + '\u00a0lb' : ''));
    if (p.nat) bio.push(p.nat);
    if (dr && dr[0]) bio.push('Drafted ' + dr[0] + (dr[2] ? ' #' + dr[2] + ' (R' + dr[1] + ')' : '') + (dr[3] ? ' by ' + dr[3] : ''));
    else if (p.nhl) bio.push('Undrafted');
    h += '<div class="phead">' + DP.headshot(p) + '<div class="ph-tx"><' + (full ? 'h1' : 'h2') + '>' + esc(p.n) + ' ' + ui.pos(p) + '</' + (full ? 'h1' : 'h2') + '>' +
      '<div class="muted">' + esc(p.t || '') + (p.nt && p.nt !== p.t ? ' (NHL: ' + esc(p.nt) + ')' : '') + (p.ft && p.ft !== p.t && /^[A-Z]{3}$/.test(p.ft) ? ' <span class="faint" title="Fantrax\'s preseason player list had him on ' + esc(p.ft) + '">(was ' + esc(p.ft) + ')</span>' : '') + ' · ' + esc(bio.join(' · ')) + '</div>' +
      '<div class="u-mts">' + (p.gm ? 'Owned by ' + U.teamChip(p.gm, { b: 1 }) + ' ' : (p.wv ? '<span class="pill W">On waivers</span> ' : '<span class="badge info">Free agent</span> ')) +
      ui.pill(ui.ct(p)) + ' ' + (p.gm ? U.sal(p.sal26) : '') + (p.act27 && p.gm ? ' <span class="badge warn" title="On the ' + DP.yr(1) + ' offseason action list">' + DP.yr(1) + ' decision</span>' : '') + ui.depBadge(p) + '</div>' +
      DP.injLine(p) + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      (DP.watch && DP.watchKey ? DP.watch.btn(DP.watchKey(p)) : '') + '<button class="btn sm" data-cmp="' + esc(p.id) + '">＋ Compare</button>' +
      DP.tradeBtn(p, 'btn sm') +
      (full ? '' : '<a class="btn sm" href="#/player/' + encodeURIComponent(p.id) + '">Full page</a>') + DP.chat.btn('player', p.id, 'Copy') + '</div></div>' + (DP.notes ? DP.notes.box(p) : '');

    // key numbers
    var grad = ui.ct(p) === 'MNR' ? E.graduation(p) : null;
    h += '<div class="u-mt stats">';
    h += stat('Season value (WAR)', p.r ? U.fmt(p.WAR, 1) : '–', p.r ? U.ord(p.posRank) + ' among ' + DP.slotText(p) + (p.yWar && typeof p.WAR === 'number' && p.yWar[0] - p.WAR > 0.05 ? ' · the games he plays (the Dynasty outlook fills the rest)' : '') : 'no ' + DP.sy(0) + ' NHL projection', 'Projected ' + DP.sy(0) + ' category wins above a replacement ' + p.slot + ' (see Rules & Methods).');
    h += stat('Market value', U.m(p.mkt), 'at ' + U.m(E.dollarPerWAR, 2) + ' per WAR', 'What the league pays per win above replacement, applied to this player.');
    h += stat(p.gm ? 'Contract surplus' : 'Pickup value', U.sm(p.surplus), p.gm ? { h: 'market − salary <span class="nw">(' + DP.sy(0) + ')</span>' } : 'vs a ' + U.rule('min') + ' signing', '');
    var rng = E.dvRange ? E.dvRange(p) : null;
    h += stat('Dynasty value', U.fmt(p.DV, 1), DP.dvRankText(p, ' · ') + [DP.dvAfter(p), rng && rng.hi - rng.lo > 0.15 ? 'range ' + U.fmt(rng.lo, 1) + ' to ' + U.fmt(rng.hi, 1) : DP.dvAfter(p) ? '' : 'discounted wins, 7 seasons'].filter(Boolean).join(' · '), 'Sum of projected WAR ' + DP.sy(0) + ' to ' + DP.sy(6) + ' net of ' + (E.LAMBDA * 100) + '% of cap cost, discounted ' + E.DISCOUNT + '/yr, contract rules applied.');
    if (grad) h += stat('Career NHL GP', (p.cgp || 0) + ' / ' + grad.thr, grad.status === 'graduated' ? 'already graduated' : grad.week !== null ? 'projected to graduate wk ' + (grad.week + 1) + (grad.date ? ' (' + U.date(grad.date) + ')' : '') : (grad.status === 'stays MNR' && !E.seasonOver() && DP.gradCant(p, grad) ? 'can\'t graduate in ' : 'not projected to graduate in ') + DP.sy(0) + (grad.status === 'stays MNR' && (E.seasonOver() || !DP.gradCant(p, grad)) ? ' (' + DP.gradOdds(grad) + ' chance)' : ''), 'MNR graduation uses career NHL regular-season GP: ' + E.RULES.gradSkater + ' skaters / ' + E.RULES.gradGoalie + ' goalies.');
    else h += stat('Career NHL GP', p.cgps && !p.cgp ? '–' : U.fmt(p.cgp || 0), p.cgps === 'est' ? (p.cgp ? 'estimate (' + DP.sy(-1) + ' only)' : 'no NHL record on file for him') : 'regular season, NHL API', '');   // (a "0" stood here for free agents with hundreds of games and no NHL page read)
    h += '</div>';
    if (grad && p.inj && grad.week !== null && grad.week - Math.max(0, E.nowWeek()) < 8) h += '<div class="callout warn">Injury/absence flag: projected to graduate around week ' + (grad.week + 1) + ', but currently listed ' + esc(p.inj[4] ? 'as a contract holdout' : p.inj[0] + (p.inj[2] ? ' (' + p.inj[2] + ')' : '')) + '. Missed games push that back. If he hasn\'t graduated by the end of the regular season, he can stay at $0 next season too.</div>';
    if (grad && grad.status === 'graduated') h += '<div class="callout warn">Has ' + p.cgp + ' career NHL games, past the ' + grad.thr + '-game line. ' + (E.seasonOver() ? 'The season is over: his team signs him to an ELC (' + U.m(E.RULES.elcSalary || 1.5, 1) + ', 1 or 2 years) this summer or drops him.' : 'He stays at $0 for the rest of the season and signs an ELC (' + U.m(E.RULES.elcSalary || 1.5, 1) + ') in the offseason (or is dropped). If he\'s on the active roster he can\'t be moved back down to the minors.') + '</div>';

    // categories: 2025-26 actual vs 2026-27 projection
    var labels = p.G ? GKL : SKL;
    var Y = p.ytd, PRE = p.pre;
    h += (full ? '<h2 class="sr-only">Numbers and projections</h2>' : '') + '<div class="u-mts grid g2 pgrid"><div class="card"><h3>' + (Y ? DP.sy(0) + ' so far vs projection' : DP.sy(-1) + ' actual vs ' + DP.sy(0) + ' projection') + '</h3><div class="hint">' + (Y ? 'NHL stats this season' + (p.G ? '' : ' (Cor counted from the NHL play-by-play)') + '. <b>Final proj</b> = so far + his projected games left at the rest-of-season rates' + (p.G && p.r ? ' (from here: ' + p.r.gaa.toFixed(2) + ' GAA, ' + U.rate(p.r.sv) + ' SV%)' : '') + '. The rest-of-season rates blend the preseason projection with what he has done so far (preseason counts as ' + rosK(p) + ' games of evidence' + (/-/.test(rosK(p)) ? ' depending on the category' : '') + '; weights fitted on this season\'s games' + (!p.G && DP.league.ros && DP.league.ros.gMix != null ? '; goals lean on his shots × his normal shooting %, since early goal totals are mostly luck' : '') + (!p.G && DP.league.ros && DP.league.ros.sogAtt ? '; shots lean on all his attempts, not only the ones on goal' : '') + ').' + shrinkTxt(p) + (p.svFill ? ' His projected SV% was .000 in the Fantrax file, so the app filled it from his projected GAA.' : '') + '' : 'Fantrax official ' + DP.sy(-1) + ' and Fantrax ' + DP.sy(0) + ' projections' + (p.G ? '' : '; Tk and Cor projected by this app') + '.') + ' Percentile = his projected per-game rate (rest of the season) vs ' + p.slot + ' with 30+ projected GP, not what he has done so far.</div>';
    h += '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Stats this season and projection"><table class="t pstat"><thead><tr><th>Cat</th><th class="num nw" title="' + DP.sy(-1) + ' season">' + DP.sy(-1).slice(2) + '</th>' + (Y ? '<th class="num" title="' + DP.sy(0) + ' so far">So far</th><th class="num">Preseason</th><th class="num" title="Where his ' + DP.sy(0) + ' season ends up: so far plus his projected games left at the rest-of-season rates">Final proj</th>' : '<th class="num">' + DP.sy(0) + ' proj</th>') + '<th class="num">WAR</th><th class="pp"><span class="no-ph">Percentile</span><span class="ph-in">Pct</span></th></tr></thead><tbody>';
    // in season the final projection is what he has plus the rest of the season: p26 is a full season at the
    // rest-of-season rates (GP = games so far + games left), so it could sit below what he already has (24 PIM so
    // far, "season proj" 19. HQ usability test).
    var fin = function (i) { return DP.finProj(p, i); };
    labels.forEach(function (l, i) {
      var a = p.s25[i], b = Y ? fin(i) : p.p26[i], war = '', pc = null;
      var fmt = function (v) { return DP.catFmt(l, v); };
      if (p.war) {
        var key = p.G ? { W: 'W', GAA: 'GAA', 'SV%': 'SV', SHO: 'SHO' }[l] : { 'Pt-D': 'PtD', G: 'G', A: 'A', PIM: 'PIM', SOG: 'SOG', STP: 'STP', Hit: 'Hit', Blk: 'Blk', Tk: 'Tk', Cor: 'Cor' }[l];
        if (key && p.war[key] !== undefined) war = ui.delta(p.war[key], 2);
        if (!p.G && key) pc = pctile(p, key);
        if (p.G && p.r) pc = l === 'W' ? pctile(p, 'w') : l === 'GAA' ? 1 - pctile(p, 'gaa') : l === 'SV%' ? pctile(p, 'sv') : l === 'SHO' ? pctile(p, 'sho') : null;
      }
      if (l === 'Pt-D' && !p.D && !p.fd) { war = '<span class="faint">D only</span>'; pc = null; }
      h += '<tr><td><b>' + esc(l) + '</b></td><td class="num">' + fmt(a) + '</td>' + (Y ? '<td class="num"><b>' + fmt(Y[i]) + '</b></td><td class="num muted">' + fmt(PRE[i]) + '</td>' : '') + '<td class="num">' + fmt(b) + '</td><td class="num">' + war + '</td><td>' + (pc === null ? '' : '<div class="pbar">' + ui.meter(pc, pc >= .75 ? 'good' : pc < .25 ? 'bad' : '', U.pct(pc) + ' percentile') + '<span class="small muted num" style="width:34px">' + Math.round(pc * 100) + '</span></div>') + '</td></tr>';
      if (l === 'A' && !p.G) {
        var ga = 2 * p.s25[2] + p.s25[3], gb = Y ? 2 * fin(2) + fin(3) : 2 * p.p26[2] + p.p26[3];
        h += '<tr><td><b>2G+A</b></td><td class="num">' + U.fmt(ga) + '</td>' + (Y ? '<td class="num"><b>' + U.fmt(2 * Y[2] + Y[3]) + '</b></td><td class="num muted">' + U.fmt(2 * PRE[2] + PRE[3]) + '</td>' : '') + '<td class="num">' + U.fmt(gb) + '</td><td class="num">' + (p.war ? ui.delta(p.war.GA2, 2) : '') + '</td><td></td></tr>';
      }
    });
    h += '</tbody></table></div>';
    if (DP.formLine) h += DP.formLine(p);
    if (DP.iceLine) h += DP.iceLine(p);
    // the longer notes are a card of their own, "More numbers": on a wide page under a short Dynasty outlook (no contract decision in it), else over the
    // whole width under the two. In this card they made it twice as long as the one beside it, and a wall of text
    var dec = DP.decisionHtml ? DP.decisionHtml(p) : '', side = !!(full && Y && U.vw() > 1350 && !/<table/.test(dec)), more = '', apart = !!(full && Y), phone = U.vw() <= 700;   // (on a phone it is closed. Without NHL games this season there is a line at most: no card)
    if (apart) more += '<div class="mn-2">';
    if (DP.fillShots) more += '<div class="small pc-shots" data-shots="' + esc(p.id) + '"' + (apart ? ' data-as="table"' : '') + '></div>';
    if (DP.fillEdge) more += '<div class="small pc-shots" data-edge="' + esc(p.id) + '"' + (apart ? ' data-as="table"' : '') + '></div>';
    if (apart) more += '</div>'; else { h += more; more = ''; }
    h += availLine(p);
    if (p.nhl) h += '<div class="small pc-moves" data-moves="' + esc(p.id) + '"></div>';
    if (DP.adpLine) h += DP.adpLine(p);
    if (DP.mateLine) h += DP.mateLine(p);
    var ageo = p.age ? '<div class="small pc-ageout" data-ageout="' + esc(p.id) + '"></div>' : ''; if (apart) more += ageo; else h += ageo;
    h += DP.nextGames ? DP.nextGames(p) : '';
    h += '<div class="pc-trend" data-trend="' + esc(p.id) + '"></div>';
    var tkc = !p.tkc ? '' : '<p class="note"><b>Takeaways and Corsi before the season:</b> ' + U.fmt(p.tkc[0], 2) + ' and ' + U.fmt(p.tkc[1], 1) + ' a game. Fantrax doesn\'t project them, so these come from his ' + DP.yr(-3) + '-' + DP.yr(0).slice(2) + ' NHL games and from players in his role (' + U.fmt(p.tkc[2], 2) + ' and ' + U.fmt(p.tkc[3], 1) + '). This season\'s games move them like every other category.</p>';
    if (apart) more += tkc; else h += tkc;
    if (full && Y && DP.advBox) { var adv = DP.advBox(p, apart && phone); if (apart) more += adv; else h += adv; }
    h += '</div>';

    // dynasty curve + contract timeline
    var yrs = E.YEARS.map(function (y) { return y.slice(2); });
    h += (side ? '<div class="pstack">' : '') + '<div class="card"><h3>Dynasty outlook</h3><div class="hint">Projected WAR by season (age curve' + (p._pros ? ' + prospect model' : '') + ') and value after cap cost. Contract path uses league rules.' + DP.war0Note(p) + DP.packNote(p) + DP.laterNote(p) + '</div>';
    if (rng && rng.hi - rng.lo > 0.15) {
      // on the league's scale: 0 to the highest ceiling of any owned player, so players can be compared at a glance
      if (!E._dvTop || E._dvTop.v !== E.version) E._dvTop = { v: E.version, x: Math.max.apply(null, E.P.filter(function (q) { return q.gm; }).map(function (q) { return E.dvRange(q).hi; }).concat([1])) };
      var span = Math.max(1, E._dvTop.x, rng.hi), pos = function (v) { return Math.max(0, Math.min(100, v / span * 100)).toFixed(1); };
      h += '<div class="dvr"><div class="dvr-bar"><span class="dvr-r" style="left:' + pos(rng.lo) + '%;width:' + (pos(rng.hi) - pos(rng.lo)).toFixed(1) + '%"></span><span class="dvr-m" style="left:' + pos(p.DV) + '%"></span></div>' +
        '<div class="dvr-l small"><span>Floor <b>' + U.fmt(rng.lo, 1) + '</b></span><span>Expected <b>' + U.fmt(p.DV, 1) + '</b></span><span>Ceiling <b>' + U.fmt(rng.hi, 1) + '</b></span></div>' +
        '<div class="small muted">The 10th to 90th percentile of what the model sees; the bar ends at the league\'s best ceiling, ' + U.fmt(span, 0) + (rng.pNhl !== null && rng.pNhl !== undefined ? '; chance of an NHL career ' + U.odds(rng.pNhl) : '') + (rng.hi - p.DV > Math.max(5, 0.6 * Math.max(1, p.DV)) ? '. <b class="good">Big upside</b>: the good case is worth far more than the expected value.' : rng.hi - rng.lo < 0.3 * Math.max(1, p.DV) ? '. A safe value: a narrow range.' : '.') + ' <a href="#/rules?view=methods&amp;at=m-57">How it works</a></div></div>';
    }
    h += C.lines(yrs, [{ name: 'Projected WAR', values: p.yWar.map(function (x) { return +x.toFixed(2); }) }, { name: 'Value net of cap cost', values: p.yVal.map(function (x) { return +x.toFixed(2); }), color: 'var(--s3)' }], { height: 170, title: 'Dynasty outlook' });
    // what is signed, and what is only the model's next contract, look different (a tester took $7.35M in 2028-29 for signed money)
    var signed = function (y) { return p.ct === 'MNR' ? p.yStatus[y] === 'MNR' : typeof (p.cy || [])[y] === 'number'; }, est = p.gm && p.yCost.some(function (c, y) { return c !== null && !signed(y); });
    var gone = p.gm ? (p.yDec || []).filter(function (d) { return d.kind !== 'grad' && d.opts && d.opts.length && !d.pick; })[0] : null;
    h += '<h3 class="lab u-mts" id="pc-cy">Contract by season</h3><div class="tbl-wrap"><table class="t pout pcy"><thead><tr><th>Season</th>' + E.YEARS.map(function (y) { return '<th class="num">' + y.slice(2) + '</th>'; }).join('') + '</tr></thead><tbody>';
    h += '<tr><td title="His age on Sep 16 of each season, the age the projections use">Age on Sep 16</td>' + E.YEARS.map(function (_, y) { return '<td class="num">' + (p.age ? Math.floor(p.age + y) : '–') + '</td>'; }).join('') + '</tr>';
    h += '<tr><td>Cap hit</td>' + p.yCost.map(function (c, y) { return '<td class="num">' + (c === null ? '<span class="faint">–</span>' : signed(y) ? (c ? U.m(c, c < 10 ? 2 : 1) : '$0') : '<i class="muted">~' + U.m(c, c < 10 ? 2 : 1) + '</i>') + '</td>'; }).join('') + '</tr>';
    h += '<tr><td>Status</td>' + p.yStatus.map(function (s, y) { return '<td class="num small">' + (gone && gone.y === y ? 'RFA, let go' : p.gm && !signed(y) && p.yCost[y] !== null ? '<i class="muted">' + esc(s) + '</i>' : esc(s === 'contract' ? 'signed' : s)) + '</td>'; }).join('') + '</tr>';
    h += '<tr><td>WAR</td>' + p.yWar.map(function (w) { return '<td class="num">' + U.fmt(w, 1) + '</td>'; }).join('') + '</tr></tbody></table></div>';
    if (est || gone) h += '<p class="small muted u-mts">' + (est ? '<i>~ in italics</i>: not signed, the contract the model expects next. ' : '') + (gone ? '<b>RFA, let go</b>: he can be re-signed in the summer of ' + DP.yr(gone.y) + ', but at the league\'s prices the model wouldn\'t.' : '') + '</p>';
    h += dec;
    if (p._pros) {
      var pr = p._pros;
      h += '<p class="note">Prospect model: ' + esc(pr.basis) + (pr.line ? ' · best recent line ' + esc(U.season(pr.line.season)) + ' ' + esc(pr.line.lg) + ' ' + pr.line.pts + ' pts in ' + pr.line.gp + ' GP (NHLe pace ' + U.fmt(pr.line.pace, 0) + ' pts/82)' : '') +
        (pr.peakPts ? ' · peak ~' + U.fmt(pr.peakPts, 0) + ' pts/82' : '') + ' · P(NHL regular) ' + U.odds(pr.p) + ' · ETA ' + (pr.eta === 0 ? 'now' : E.YEARS[Math.min(6, pr.eta)]) + '.</p>';
    }
    h += (apart && more ? '</div><div class="card' + (side ? '' : ' mn-all') + '"' + (!phone ? '' : ' data-fold="' + (p.G ? 'Shot quality, high-danger saves and goal support' : 'Shot quality, skating and shot speed, how Tk and Cor are projected') + '"') + '><h3>More numbers</h3>' + more : '') + (side ? '</div>' : '') + '</div></div>';

    // history tables (on a phone these start as a heading and a line: app.js foldCards)
    var fold = function (t) { return full ? ' data-fold="' + esc(t) + '"' : ''; }, H = p.h || [], hl = H[H.length - 1], nh = H.length + (H.length === 1 ? ' season' : ' seasons');
    h += '<div class="u-mt grid g2">';
    if (p.h && p.h.length && !p.G) {
      h += '<div class="card"' + fold(nh + '; ' + U.season(hl[0]) + ': ' + U.fmt(hl[2]) + ' G, ' + U.fmt(hl[3]) + ' A in ' + hl[1] + (hl[1] === 1 ? ' game' : ' games')) + '><h3>NHL category history</h3><div class="hint">NHL stats API. Cor for seasons before ' + DP.sy(-1) + ' is the Fantrax-equivalent estimate (see methods).</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Season</th><th>Tm</th><th class="num">GP</th><th class="num">G</th><th class="num">A</th><th class="num">PIM</th><th class="num">SOG</th><th class="num">STP</th><th class="num">Hit</th><th class="num">Blk</th><th class="num">Tk</th><th class="num">Cor</th></tr></thead><tbody>' +
        p.h.map(function (r) { return '<tr><td class="nw">' + U.season(r[0]) + '</td><td>' + esc(r[13]) + '</td>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 14].map(function (i) { return '<td class="num">' + U.fmt(r[i]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      var ser = p.h.map(function (r) { return r[1] ? (r[2] + r[3]) / r[1] * 82 : null; });
      h += C.lines(p.h.map(function (r) { return U.season(r[0]); }), [{ name: 'Points per 82', values: ser }, { name: 'SOG per 82 ÷ 5', values: p.h.map(function (r) { return r[1] ? r[5] / r[1] * 82 / 5 : null; }), color: 'var(--s3)' }], { height: 150, width: Math.min(560, C.half()), title: 'NHL scoring pace' }) + '</div>';
    } else if (p.h && p.h.length && p.G) {
      h += '<div class="card"' + fold(nh + '; ' + U.season(hl[0]) + ': ' + U.rate(hl[4]) + ' in ' + hl[1] + (hl[1] === 1 ? ' game' : ' games')) + '><h3>NHL goalie history</h3><div class="tbl-wrap"><table class="t"><thead><tr><th>Season</th><th>Tm</th><th class="num">GP</th><th class="num">W</th><th class="num">GAA</th><th class="num">SV%</th><th class="num">SHO</th></tr></thead><tbody>' +
        p.h.map(function (r) { return '<tr><td class="nw">' + U.season(r[0]) + '</td><td>' + esc(r[7]) + '</td><td class="num">' + r[1] + '</td><td class="num">' + r[2] + '</td><td class="num">' + r[3].toFixed(2) + '</td><td class="num">' + U.rate(r[4]) + '</td><td class="num">' + r[5] + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    }
    // the development curve and career-by-league cards: filled again once the older career lines arrive (DP.withCareer)
    h += '<div class="p-career" data-id="' + esc(p.id) + '" style="display:contents">' + careerCards(p, full) + '</div>';
    h += '</div>';
    h += '<div class="u-mt plinks">' + links(p) + '</div>';
    return h;
  };

  function careerCards(p, full) {
    var E = DP.E, h = '';
    if (DP.withCareer && !DP.careerMerged) return '';   // the older lines are still loading (fillCareer)
    if (DP.devCurveCard) h += DP.devCurveCard(p, full);
    if (p.car && p.car.length) {
      var rows = (p.car || []).slice().reverse();
      var uniq = function (i) { return rows.map(function (s) { return s[i]; }).filter(function (x, j, a) { return a.indexOf(x) === j; }); }, lgs = uniq(1), ns = uniq(0).length;
      // (a prospect's leagues are his page: open)
      h += '<div class="card"' + (full && !p._pros ? ' data-fold="' + esc(ns + (ns === 1 ? ' season: ' : ' seasons: ') + lgs.slice(0, 4).join(', ') + (lgs.length > 4 ? ' and ' + (lgs.length - 4) + ' more' : '')) + '"' : '') + '><h3>Career by league</h3><div class="hint">NHL API player landing (regular season). NHLe = points pace translated to 82 NHL games with league factors.</div><div class="tbl-wrap" style="max-height:340px;overflow:auto"><table class="t pcar"><thead><tr><th>Season</th><th>League</th><th>Team</th><th class="num">GP</th>' +
        (p.G ? '<th class="num">W</th><th class="num">GAA</th><th class="num">SV%</th><th class="num">SO</th>' : '<th class="num">G</th><th class="num">A</th><th class="num">P</th><th class="num">PIM</th><th class="num" title="NHL-equivalent points per 82 games">NHLe</th>') + '</tr></thead><tbody>' +
        rows.map(function (s) {
          if (p.G) return '<tr><td class="nw">' + U.season(s[0]) + '</td><td>' + esc(s[1]) + '</td><td class="small cw-s">' + esc(s[2]) + '</td><td class="num">' + s[3] + '</td><td class="num">' + s[4] + '</td><td class="num">' + (s[5] ? s[5].toFixed(2) : '–') + '</td><td class="num">' + (s[6] ? U.rate(s[6]) : '–') + '</td><td class="num">' + s[7] + '</td></tr>';
          var f = E.nhleFactor(s[1]), nh = f && s[3] ? s[6] / s[3] * f * 82 : null;
          return '<tr><td class="nw">' + U.season(s[0]) + '</td><td>' + esc(s[1]) + '</td><td class="small cw-s">' + esc(s[2]) + '</td><td class="num">' + s[3] + '</td><td class="num">' + s[4] + '</td><td class="num">' + s[5] + '</td><td class="num"><b>' + s[6] + '</b></td><td class="num">' + s[7] + '</td><td class="num">' + (nh === null ? '<span class="faint">–</span>' : U.fmt(nh, 0)) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }
    return h;
  }
  // put the development-curve and career cards in (on this page and in the popup) once data/career.js is in
  function fillCareer(after) {
    if (!DP.withCareer) return;
    var was = DP.careerMerged;
    DP.withCareer(function () {
      if (was) return;
      U.qsa('.p-career[data-id]').forEach(function (box) { var p = DP.E.byId[box.dataset.id]; if (p) box.innerHTML = careerCards(p, !box.closest('#modal-bg')); });
      if (after) after();
    });
  }
  DP.openPlayer = function (id) {
    var p = DP.E.byId[id];
    if (!p) return;
    if (DP.waitParts && DP.waitParts(['rest', 'more'], function () { DP.openPlayer(id); })) return;   // a second after the first page, at most
    if (DP.noteRecent) DP.noteRecent(p.id);
    ui.modal(DP.playerHtml(p, false));
    fillCareer();
    if (DP.fillTrends) DP.fillTrends(document.getElementById('modal-bg'));
    if (DP.fillShots) DP.fillShots(document.getElementById('modal-bg'));
    if (DP.fillEdge) DP.fillEdge(document.getElementById('modal-bg'));
    if (DP.fillAgeOutlook) DP.fillAgeOutlook(document.getElementById('modal-bg'));
    fillMoves(document.getElementById('modal-bg'));
  };
  DP.playerMoves = function (p) {
    var out = [], T = (DP.league && DP.league.trades) || [];
    T.forEach(function (tr, i) {
      tr.moves.forEach(function (m) {
        if (m.kind !== 'player' || m.id !== p.id) return;
        var with_ = tr.moves.filter(function (o) { return o !== m && o.to === m.from; }).map(function (o) { return U.fxLabel(o.label); });
        out.push({ d: tr.date, w: U.moveDate(tr), k: 'trade', from: m.from, to: m.to, teams: tr.teams, back: with_, season: tr.season, i: i });
      });
    });
    ((DP.league && DP.league.moves) || []).forEach(function (m) {
      if (m.id !== p.id) return;
      if (m.type === 'add') out.push({ d: m.d, w: U.moveDate(m), k: 'add', to: m.to, ct: m.ct, sal: m.sal });
      else if (m.type === 'drop') out.push({ d: m.d, w: U.moveDate(m), k: 'drop', from: m.from, ct: m.ct, sal: m.sal });
      else if (m.type === 'move' && !DP.E.tradeOf(m)) out.push({ d: m.d, w: U.moveDate(m), k: 'trade', from: m.from, to: m.to, teams: [m.from, m.to], back: [] });
    });
    return out.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
  };
  function movesCard(p) {
    var M = DP.playerMoves(p); if (!M.length) return '';
    var tn = function (t) { return U.teamChip(t, { link: 1 }); };
    var when = function (x) { return x.w + (x.season && x.season !== DP.sy(0) ? ', ' + String(x.d).slice(0, 4) : ''); };   // (last season's "Dec 26" read as a day still to come)
    var li = function (x) {
      var what = x.k === 'add' ? '🛒 Added by ' + tn(x.to) + (x.ct ? ' <span class="faint">' + esc(x.ct) + (x.sal ? ' ' + U.m(x.sal / 1e6, 1) : '') + '</span>' : '')
        : x.k === 'drop' ? '🗑️ Dropped by ' + tn(x.from)
        : '🤝 ' + (x.i >= 0 ? '<a href="' + DP.tradeHref(DP.league.trades[x.i]) + '" title="The whole trade, and what it is worth today">Traded</a>' : 'Traded') + ' from ' + tn(x.from) + ' to ' + tn(x.to) + (x.teams.length > 2 ? ' <span class="faint">(' + x.teams.length + '-team trade)</span>' : '') + (x.back.length ? '<br><span class="small muted">' + esc(U.teamName(x.from)) + ' got back: ' + esc(x.back.slice(0, 5).join(', ')) + (x.back.length > 5 ? ' +' + (x.back.length - 5) + ' more' : '') + '</span>' : '');
      return '<li><span class="small muted nw" style="min-width:86px">' + esc(when(x)) + '</span><span>' + what + '</span></li>';
    };
    return '<div class="u-mt card" data-fold="' + esc(M.length + (M.length === 1 ? ' move' : ' moves') + ' on file, the last: ' + when(M[0])) + '"><h2>Moves in Dynasty Puck</h2><div class="hint">Every add, drop and trade involving him in the Fantrax logs (adds and drops this season, trades since 2025-26). <a href="#/history">Past trades</a> has the value of each.</div><ul class="list-plain pmoves">' + M.map(li).join('') + '</ul></div>';
  }
  DP.pages.player = {
    title: 'Player',
    render: function (el, h) {
      var p = DP.E.byId[h.arg];
      if (!p) { el.innerHTML = '<div class="page-head"><h1>Player</h1></div><div class="callout bad">Player not found. <a href="#/players">Browse all players →</a></div>'; return; }
      document.title = p.n + ' · Dynasty Puck HQ';
      if (DP.noteRecent) DP.noteRecent(p.id);
      el.innerHTML = '<p><a href="#/players">← Players</a></p>' + (DP.trailBar ? DP.trailBar(p) : '') + DP.playerHtml(p, true) + (DP.radarBrief ? DP.radarBrief(p) : '') + (p.gm ? '<div class="u-mt card" data-fold="What he is worth to each team"><h2>Trade market</h2><div id="p-market"><p class="muted small">Pricing him for every team…</p></div></div>' : '');
      if (p.gm) setTimeout(function () { market(p, U.qs('#p-market', el)); }, 30);
      if (DP.compsCard) DP.compsCard(p, el);
      if (DP.pcompsCard && p._pros) DP.pcompsCard(p, el, p._pros);
      if (DP.gcompsCard && p._pros) DP.gcompsCard(p, el, p._pros);
      gameLog(p, el);
      seasonLog(p, el);
      var mc = movesCard(p); if (mc) el.insertAdjacentHTML('beforeend', mc);
      if (DP.fillTrends) DP.fillTrends(el);
      if (DP.fillAgeOutlook) DP.fillAgeOutlook(el);
      if (DP.fillShots) DP.fillShots(el);
      if (DP.fillEdge) DP.fillEdge(el);
      if (DP.fillAdv) DP.fillAdv(el);
      fillMoves(el);
      // a row of section chips at the top (the page is long on a phone); rebuilt once the slower cards have loaded
      var back = el.querySelector('p'), jump = null; if (back) { back.insertAdjacentHTML('afterend', ui.moreRow('<div class="pjump" role="navigation" aria-label="Sections on this page"></div>', 'pj')); jump = U.qs('.pjump', el); }
      var build = function () { if (jump && document.body.contains(jump)) DP.playerJump(el, jump); };
      setTimeout(build, 600); setTimeout(build, 2500);
      fillCareer(build);
    }
  };
  // players with the closest per-game category profile (rest-of-season rates), same position group. Each rate is
  // standardized over the group's regulars (20+ projected games); distance = Euclidean over the standardized rates.
  var SK = ['G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'], GK = ['w', 'sv', 'gaa', 'sho'], simCache = {};
  function group(p) { return p.G ? 'G' : p.slot === 'D' ? 'D' : 'F'; }
  function stats(g) {
    var E = DP.E, key = g + ':' + E.version; if (simCache[key]) return simCache[key];
    var ks = g === 'G' ? GK : SK, pool = E.P.filter(function (q) { return q.r && group(q) === g && q.p26 && q.p26[0] >= 20; });
    var m = ks.map(function (k) { return E.sum(pool.map(function (q) { return q.r[k] || 0; })) / Math.max(1, pool.length); });
    var sd = ks.map(function (k, i) { return Math.sqrt(E.sum(pool.map(function (q) { var d = (q.r[k] || 0) - m[i]; return d * d; })) / Math.max(1, pool.length)) || 1; });
    return (simCache[key] = { ks: ks, m: m, sd: sd, pool: pool });
  }
  // section chips for the player page: one per card heading, short labels for the usual ones
  var JUMP = [[/so far vs projection|projection/i, 'This season'], [/Dynasty outlook/i, 'Outlook'], [/^Contract by season/i, 'Contract'], [/category history/i, 'Stats history'], [/^Game log/i, 'Games'], [/Development curve/i, 'Development'], [/Career by league/i, 'Career'], [/Trade market/i, 'Market'], [/seasons like his/i, 'Comps'], [/^Moves in Dynasty Puck/i, 'League moves'], [/in Dynasty Puck/i, 'In our league'], [/moves in the league|transactions/i, 'Moves']];
  DP.playerJump = function (el, box) {
    var heads = function () { return U.qsa('.card h2, .card h3', el).filter(function (h) { var c = h.closest('.card'); return c && (h.id === 'pc-cy' || (h === c.querySelector('h2, h3') && !/contract decision/i.test(h.textContent))); }); }, hs = heads();
    box.hidden = hs.length < 4; if (box.hidden) { box.innerHTML = ''; return; }
    box.innerHTML = hs.map(function (h, i) {
      var t = h.textContent.replace(/^[^A-Za-z0-9]+/, '').trim(), m = JUMP.filter(function (j) { return j[0].test(t); })[0];
      return '<button type="button" class="chip" data-jump="' + i + '">' + esc(m ? m[1] : t.split(/[:·(]/)[0].trim().split(' ').slice(0, 3).join(' ')) + '</button>';
    }).join('');
    U.qsa('[data-jump]', box).forEach(function (b) { b.addEventListener('click', function () { var h = hs[+b.dataset.jump]; if (!el.contains(h)) h = heads()[+b.dataset.jump];   /* a card drawn again since (Splits in the game log) has a new heading */ if (h) DP.unfold(h); if (h) (h.id === 'pc-cy' ? h : h.closest('.card')).scrollIntoView({ behavior: U.glide(), block: 'start' }); }); });
    DP.rowFade(box);
  };
  DP.similarPlayers = function (p, n) {
    if (!p || !p.r) return [];
    var S = stats(group(p)), z = function (q) { return S.ks.map(function (k, i) { return ((q.r[k] || 0) - S.m[i]) / S.sd[i]; }); }, zp = z(p);
    return S.pool.filter(function (q) { return q.id !== p.id; }).map(function (q) {
      var zq = z(q), d = Math.sqrt(DP.E.sum(zq.map(function (v, i) { return (v - zp[i]) * (v - zp[i]); })));
      return { p: q, d: d };
    }).sort(function (a, b) { return a.d - b.d; }).slice(0, n || 8);
  };
  // this season in the league: every finished week he was in a locked lineup, with his real lines (data/weeks/wNN.js),
  // plus the week in progress from the live scoreboard
  DP.playerSeasonLog = function (p, details) {
    var rows = [];
    details.forEach(function (W) {
      Object.keys(W.teams || {}).forEach(function (t) {
        var T = W.teams[t]; if ((T.active || []).indexOf(p.id) < 0) return;
        rows.push({ n: W.n, t: t, l: (T.pl || {})[p.id] || null });
      });
    });
    var sc = DP.league.score;
    if (sc && sc.week && sc.teams && !(sc.final && sc.est) && !rows.some(function (r) { return r.n === sc.week; })) Object.keys(sc.teams).forEach(function (t) {
      var T = sc.teams[t]; if ((T.active || []).indexOf(p.id) >= 0) rows.push({ n: sc.week, t: t, l: (T.pl || {})[p.id] || null, live: !sc.final });
    });
    return rows.sort(function (a, b) { return a.n - b.n; });
  };
  // ---- game log: data/gl/<NHL team>.js (tools/research/game_log.py, nightly), loaded when a player page opens
  var glWait = {};
  DP.loadGameLog = function (team, done) {
    if (DP.gl && DP.gl[team]) return done(DP.gl[team]);
    if (glWait[team]) { glWait[team].push(done); return; }
    glWait[team] = [done];
    var end = function () { var w = glWait[team] || []; delete glWait[team]; w.forEach(function (f) { f(DP.gl && DP.gl[team]); }); };
    var s = document.createElement('script');
    s.src = 'data/gl/' + team + '.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };
  // ---- streaks: data/streaks.js (streaks() in tools/research/game_log.py, nightly), loaded on demand
  var stWait = null;
  DP.loadStreaks = function (done) {
    if (DP.streaks) return done(DP.streaks);
    if (stWait) { stWait.push(done); return; }
    stWait = [done];
    var end = function () { var w = stWait || []; stWait = null; w.forEach(function (f) { f(DP.streaks || null); }); };
    var s = document.createElement('script');
    s.src = 'data/streaks.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };
  // Hockey-Reference's quality start: save % at or above the season's league save %, or .885+ on 20 shots or fewer
  // save % as the NHL gives it: saves / shots (a game-log row's r[10]; older files without saves: 1 - GA/SA)
  DP.glSv = function (r) { return r[7] ? (r[10] != null ? r[10] : r[7] - r[6]) / r[7] : null; };
  DP.isQS = function (S, ga, sa, sv) { if (!sa) return false; sv = sv != null ? sv / sa : 1 - ga / sa; return sv >= S.lgSv - 1e-9 || (sa <= S.qs[0] && sv >= S.qs[1] - 1e-9); };
  DP.isRBS = function (S, ga, sa, sv) { return !!sa && (sv != null ? sv / sa : 1 - ga / sa) < S.qs[2] - 1e-9; };
  DP.qsDef = function (S) { return 'A quality start is a start with a save % at or above this season\'s league save % (' + U.rate(S.lgSv) + '), or ' + U.rate(S.qs[1]) + '+ when he faced ' + S.qs[0] + ' shots or fewer; a really bad start is one under ' + U.rate(S.qs[2]) + ' (Hockey-Reference\'s definitions).'; };
  DP.lgQsPct = function (S) {
    if (S._lgQs === undefined) { var a = 0, b = 0; Object.keys(S.gk).forEach(function (k) { a += S.gk[k][1]; b += S.gk[k][0]; }); S._lgQs = b ? a / b : null; }
    return S._lgQs;
  };
  // his team now and whether he sat out its latest games (a point streak carries over games he misses, as the NHL counts it)
  DP.streakTeam = function (p) { return p.nt || (/^[A-Z]+$/.test(p.t || '') ? p.t : ''); };
  DP.streakIdle = function (p, S, last) { var t = DP.streakTeam(p), tl = t && S.teamLast ? S.teamLast[t] : undefined; return tl === undefined ? null : tl - last; };
  DP.streakLine = function (p, S) {
    var d0 = Date.parse(S.day0 + 'T12:00:00Z');
    var date = function (d) { return new Date(d0 + d * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var bits = [], v;
    if (p.G) {
      v = S.gk[p.id]; if (!v || !v[0]) return '';
      var lq = DP.lgQsPct(S);
      bits.push('<b>' + v[1] + '</b> quality start' + (v[1] === 1 ? '' : 's') + ' in ' + v[0] + ' (' + Math.round(100 * v[1] / v[0]) + '%' + (lq ? '; league ' + Math.round(100 * lq) + '%' : '') + ')');
      bits.push(v[2] + ' really bad start' + (v[2] === 1 ? '' : 's'));
      if (v[4] >= 3) bits.push('last ' + v[4] + ' starts: ' + v[5] + ' QS, ' + (v[6] ? U.rate((v[9] != null ? v[9] : v[6] - v[7]) / v[6]) : '–') + ' SV%');
      if (v[3] >= 2) bits.push('🔥 won his last ' + v[3] + ' starts');
    } else {
      v = S.sk[p.id]; if (!v || !v[0]) return '';
      if (v[1] >= 2) bits.push('🔥 <b>' + v[1] + '-game point streak</b> (' + v[2] + ' G, ' + v[3] + ' A)');
      if (v[4] >= 2) bits.push('goals in ' + v[4] + ' straight');
      if (v[1] < 2 && v[6] >= 5) bits.push('🧊 no points in his last ' + v[6]);
      if (v[5] >= 8 && v[5] < v[0]) bits.push('no goal in his last ' + v[5]);
      if (v[7] >= 3 && v[7] > v[1]) bits.push('season-best point streak ' + v[7] + ' games');
      if (!bits.length) bits.push(v[1] === 1 ? 'a point in his last game' : 'no point in his last game');
    }
    var idle = DP.streakIdle(p, S, v[8]);
    if (idle > 0) bits.push('<span class="muted">last played ' + esc(date(v[8])) + '</span>');
    return bits.join(' · ').replace(/^[a-z]/, function (c) { return c.toUpperCase(); });
  };
  function gameLog(p, el) {
    if (!p.nhl || !p.ytd) return;
    var team = String(p.nt || (/^[A-Z]+$/.test(p.t || '') ? p.t : '') || 'FA');   // where tools/research/game_log.py files him
    var card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '14px';
    card.innerHTML = '<h2>Game log</h2><p class="small muted">Loading his games…</p>';
    var after = el.querySelector('.pgrid');
    if (after) after.insertAdjacentElement('afterend', card); else el.appendChild(card);
    var G = null, S = null, N = null, waiting = DP.loadNhlTeams ? 3 : 2, both = function () { if (--waiting === 0) show(); };
    DP.loadGameLog(team, function (g) { G = g; both(); });
    DP.loadStreaks(function (s) { S = s; both(); });
    if (DP.loadNhlTeams) DP.loadNhlTeams(function (n) { N = n; both(); });
    function show() {
      var rows = G && G.p && G.p[p.id];
      if (!document.body.contains(card)) return;
      if (!rows || !rows.length) { card.remove(); return; }
      var E = DP.E, d0 = Date.parse(G.day0 + 'T12:00:00Z'), all = rows.slice().reverse(), showAll = false;
      var date = function (d) { return new Date(d0 + d * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
      var opp = function (r) { return r[2] ? (r[3] ? 'vs ' : '@ ') + r[2] : '–'; };
      var toi = function (m) { return DP.mmss ? DP.mmss(m) : U.fmt(m, 1); };
      var cor = function (v) { return U.fmt(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1); };   // a count from the play-by-play; a decimal only in a modeled game
      var wk = function (d) { var w = E.dayWeek ? E.dayWeek[d] : undefined; return w === undefined ? '' : w + 1; };
      var qsOn = p.G && S && S.lgSv;
      var qsCell = function (r) { return !r[4] ? '<span class="faint" title="Relief appearance">rel</span>' : DP.isQS(S, r[6], r[7], r[10]) ? '<b class="good" title="Quality start">QS</b>' : DP.isRBS(S, r[6], r[7], r[10]) ? '<b class="bad" title="Really bad start">RBS</b>' : ''; };
      var head = p.G ? ['Date', 'Wk', 'Opp', 'GS', 'W', 'GA', 'SA', 'SV%', 'SHO'].concat(qsOn ? ['QS'] : []).concat(['TOI']) : ['Date', 'Wk', 'Opp', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'TOI'];
      var cells = function (r) {
        if (p.G) return [r[4], r[5] ? '<b>W</b>' : '', r[6], r[7], r[7] ? U.rate(DP.glSv(r)) : '–', r[8] ? '<b>1</b>' : ''].concat(qsOn ? [qsCell(r)] : []).concat([toi(r[9])]);
        return r.slice(4, 12).map(function (v) { return v ? '<b>' + v + '</b>' : '<span class="faint">0</span>'; }).concat([cor(r[12]), toi(r[13])]);
      };
      var tot = function (L) {
        var col = function (i) { return E.sum(L.map(function (r) { return r[i]; })); };
        if (p.G) { var ga = col(6), sa = col(7), sv = E.sum(L.map(function (r) { return r[10] != null ? r[10] : r[7] - r[6]; })); return [col(4), col(5), ga, sa, sa ? U.rate(sv / sa) : '–', col(8)].concat(qsOn ? [L.filter(function (r) { return r[4] && DP.isQS(S, r[6], r[7], r[10]); }).length] : []).concat([toi(col(9) / L.length) + ' avg']); }
        return [4, 5, 6, 7, 8, 9, 10, 11].map(col).concat([cor(col(12)), toi(col(13) / L.length) + ' avg']);
      };
      // splits: per game in each slice of his season (home / road, second night of a back-to-back for him, by month)
      var mode = 'games';
      var splitsHtml = function () {
        var asc = rows.slice().sort(function (a, b) { return a[0] - b[0]; });
        var b2b = asc.map(function (r, i) { return i > 0 && asc[i - 1][0] === r[0] - 1; });
        var month = function (d) { return new Date(d0 + d * 864e5).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }); };
        var G = [['Season', asc], ['Last 10', asc.slice(-10)], ['Home', asc.filter(function (r) { return r[3]; }), 1], ['Road', asc.filter(function (r) { return !r[3]; })],
          ['Back-to-back', asc.filter(function (r, i) { return b2b[i]; }), 1], ['Rested', asc.filter(function (r, i) { return !b2b[i]; })]];
        var months = [];
        asc.forEach(function (r) { var m = month(r[0]); if (months.indexOf(m) < 0) months.push(m); });
        if (months.length > 1) months.forEach(function (m, i) { G.push([m, asc.filter(function (r) { return month(r[0]) === m; }), i === 0]); });
        var hd, line;
        if (p.G) {
          hd = ['Split', 'GP', 'GS', 'W', 'GAA', 'SV%', 'SHO'].concat(qsOn ? ['QS%'] : []);
          line = function (L) {
            var col = function (i) { return E.sum(L.map(function (r) { return r[i]; })); }, gs = col(4), ga = col(6), sa = col(7), mins = col(9), sv = E.sum(L.map(function (r) { return r[10] != null ? r[10] : r[7] - r[6]; }));
            var st = L.filter(function (r) { return r[4]; }), qs = qsOn ? st.filter(function (r) { return DP.isQS(S, r[6], r[7], r[10]); }).length : 0;
            return [L.length, gs, col(5), mins ? (ga * 60 / mins).toFixed(2) : '–', sa ? U.rate(sv / sa) : '–', col(8)].concat(qsOn ? [st.length ? Math.round(100 * qs / st.length) + '%' : '–'] : []);
          };
        } else {
          hd = ['Split', 'GP', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'TOI'];
          var dp = [2, 2, 1, 1, 2, 1, 1, 2, 1];
          line = function (L) {
            var n = L.length, per = function (i) { return E.sum(L.map(function (r) { return r[i]; })) / n; };
            return [n].concat([4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (i, k) { return U.fmt(per(i), dp[k]); })).concat([toi(per(13))]);
          };
        }
        var body = G.filter(function (g) { return g[1].length; }).map(function (g, i) {
          return '<tr' + (g[2] ? ' class="gl-wk"' : '') + '><td class="nowrap">' + (i === 0 ? '<b>' + esc(g[0]) + '</b>' : esc(g[0])) + '</td>' + line(g[1]).map(function (c) { return '<td class="num">' + c + '</td>'; }).join('') + '</tr>';
        }).join('');
        return '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Splits"><table class="t compact gl"><thead><tr>' + hd.map(function (x, i) { return '<th' + (i ? ' class="num"' : '') + '>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
          '<p class="small faint">' + (p.G ? 'Totals in each slice; GAA from his own minutes.' : 'Per game in each slice.') + ' Back-to-back = the second of two nights in a row for him; rested = a day or more off before the game. A split of a few games is mostly noise.</p>';
      };
      // his NHL club now (data/nhlteams.js): record, division place, last 10, and the team numbers closest to his stats
      var teamLine = function () {
        var c = p.nt, t = N && N.t && c ? N.t[c] : null; if (!t || !t.gp) return '';
        var all = Object.keys(N.t).map(function (k) { return N.t[k]; });
        var rank = function (f) { var v = f(t); return 1 + all.filter(function (x) { return f(x) > v; }).length; };
        // goals a game without shootout goals (the team summary's), as the NHL's team stats give them
        var gfg = function (x) { return x.gfs != null ? (x.sgp ? x.gfs / x.sgp : 0) : x.gp ? x.gf / x.gp : 0; }, gag = function (x) { return x.gas != null ? (x.sgp ? x.gas / x.sgp : 0) : x.gp ? x.ga / x.gp : 0; };
        var bits = ['<b>' + esc(c) + '</b> ' + t.w + '-' + t.l + '-' + t.otl + ', ' + U.ord(t.divSeq) + ' in the ' + esc(t.div), 'last 10: ' + t.l10.join('-')];
        var low = function (f) { var v = f(t); return 1 + all.filter(function (x) { return f(x) < v; }).length; };
        // from the nearer end: "30th fewest" of 32 is the 3rd most
        var end = function (f) { var a = low(f), b = rank(f), n = Math.min(a, b); return (n > 1 ? U.ord(n) + ' ' : 'the ') + (a <= b ? 'fewest' : 'most'); };
        if (p.G) bits.push(t.sag.toFixed(1) + ' shots against a game (' + end(function (x) { return x.sag; }) + ')', U.fmt(gag(t), 2) + ' goals against a game (' + end(gag) + ')');
        else bits.push('PP ' + (100 * t.pp).toFixed(1) + '% (' + U.ord(rank(function (x) { return x.pp; })) + ')', U.fmt(gfg(t), 2) + ' goals a game (' + U.ord(rank(gfg)) + ')');
        return '<p class="small gl-team">' + bits.join(' · ') + '</p>';
      };
      var paint = function () {
        var L = showAll ? all : all.slice(0, 10), prevWk = null;
        var body = L.map(function (r) {
          var w = wk(r[0]), cls = prevWk !== null && w !== prevWk ? ' class="gl-wk"' : ''; prevWk = w;
          return '<tr' + cls + '><td class="nowrap">' + esc(date(r[0])) + '</td><td class="num faint">' + w + '</td><td class="nowrap">' + esc(opp(r)) + '</td>' + cells(r).map(function (c) { return '<td class="num">' + c + '</td>'; }).join('') + '</tr>';
        }).join('');
        var foot = '<tr class="gl-tot"><td colspan="3"><b>' + (showAll ? 'Season' : 'Last ' + L.length) + '</b> <span class="faint">' + L.length + ' GP</span></td>' + tot(L).map(function (c) { return '<td class="num"><b>' + c + '</b></td>'; }).join('') + '</tr>';
        var st = S ? DP.streakLine(p, S) : '';
        card.innerHTML = '<h2>Game log</h2><div class="hint">Every NHL game this season, newest first, in the league\'s categories. ' + (p.G ? 'W = credited with the win.' + (qsOn ? ' QS = quality start, RBS = really bad start. ' + DP.qsDef(S) : '') : 'STP = power-play + shorthanded points; Cor is counted from the NHL play-by-play (on-ice shot attempts at 5-on-5 and with a goalie pulled), or estimated from shot attempts and PP/PK time when a game can\'t be counted.') + ' Wk = fantasy week; a line marks a new week. NHL stats API, updated nightly.</div>' +
          (st ? '<p class="small gl-st">' + st + '</p>' : '') + teamLine() +
          (rows.length >= 4 ? '<div class="seg" role="group" aria-label="Game log view" style="margin:6px 0 8px"><button type="button" data-glmode="games" aria-pressed="' + (mode === 'games') + '" class="' + (mode === 'games' ? 'on' : '') + '">Games</button><button type="button" data-glmode="splits" aria-pressed="' + (mode === 'splits') + '" class="' + (mode === 'splits' ? 'on' : '') + '">Splits</button></div>' : '') +
          (mode === 'splits' ? splitsHtml() :
          '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Game log"><table class="t compact gl"><thead><tr>' + head.map(function (x, i) { return '<th' + (i > 2 || i === 1 ? ' class="num"' : '') + '>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>' +
          (all.length > 10 ? '<p class="small"><button class="btn sm" type="button" data-glall>' + (showAll ? 'Show the last 10' : 'Show all ' + all.length + ' games') + '</button></p>' : ''));
        var b = U.qs('[data-glall]', card); if (b) b.addEventListener('click', function () { showAll = !showAll; paint(); });
        U.qsa('[data-glmode]', card).forEach(function (x) { x.addEventListener('click', function () { mode = x.dataset.glmode; paint(); }); });
      };
      paint();
    }
  }
  function seasonLog(p, el) {
    var E = DP.E, ns = E.history().weeks.map(function (w) { return w.n; });
    if (!DP.loadWeeks) return;
    var card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '14px';
    card.innerHTML = '<h2>This season in Dynasty Puck</h2><p class="small muted">Loading the weekly lines…</p>';
    el.appendChild(card);   // before the router adds the footer
    DP.loadWeeks(ns, function (details) {
      if (!document.body.contains(card)) return;
      var R = DP.playerSeasonLog(p, details);
      if (!R.length) { card.innerHTML = '<h2>This season in Dynasty Puck</h2><p class="small muted">Not in anyone\'s locked lineup in a week played so far.</p>'; return; }
      var G = p.G, heads = G ? ['GP', 'W', 'GA', 'SA', 'SV%', 'SO'] : ['GP', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
      var tot = null, cell = function (l) {
        if (!l) return heads.map(function () { return '<td class="num muted">0</td>'; }).join('');
        if (G) return [l[0], l[1], l[2], l[3], l[3] ? U.rate(U.gSv(l)) : '–', l[4]].map(function (v) { return '<td class="num">' + v + '</td>'; }).join('');
        return l.map(function (v, i) { return '<td class="num">' + (i === 9 ? U.fmt1(v) : U.fmt(v, 0)) + '</td>'; }).join('');
      };
      R.forEach(function (r) { if (!r.l || r.live) return; if (!tot) tot = []; r.l.forEach(function (v, i) { tot[i] = (tot[i] || 0) + v; }); });   // a goalie line may carry a 7th field (SVx)
      var nw = R.filter(function (r) { return !r.live; }).length;
      card.removeAttribute('data-fw'); card.setAttribute('data-fold', 'In a locked lineup in ' + nw + ' of ' + ns.length + (ns.length === 1 ? ' week' : ' weeks'));
      card.innerHTML = '<h2>This season in Dynasty Puck</h2><div class="hint">Every week he was in a locked Fantrax lineup, with what he did in NHL games that week (the lines that counted). ' + nw + ' of ' + ns.length + (ns.length === 1 ? ' week' : ' weeks') + ' played.</div>' +
        '<div class="tbl-wrap"><table class="t small"><thead><tr><th>Week</th><th>Team</th>' + heads.map(function (x) { return '<th class="num">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
        R.map(function (r, i) { return '<tr' + (i < R.length - 5 ? ' class="xrowm"' : '') + '><td><a href="' + U.hash('live', null, { w: r.n }) + '">W' + r.n + '</a>' + (r.live ? ' <span class="badge warn">so far</span>' : '') + '</td><td>' + U.teamLabel(r.t) + '</td>' + cell(r.l) + '</tr>'; }).join('') +
        (tot ? '<tr class="tot"><td colspan="2"><b>Total</b> (finished weeks)</td>' + cell(tot) + '</tr>' : '') + '</tbody></table></div>' + ui.xmore(R.length, 5, 'weeks');
    });
  }
  // what the player is worth to each team (roster fit x window) vs to his current team
  // (a few teams per turn: all 14 in one went 0.16 s on a phone-speed CPU)
  function market(p, box) {
    if (!box) return;
    var E = DP.E, me = DP.state.team, own = 0, rows = [], others = E.teams.filter(function (t) { return t !== p.gm; });
    DP.withOdds(function () { U.inTurns([p.gm].concat(others), function (t, i) {
      if (!i) own = -E.useValue(p.gm, [], [p]).total; else rows.push({ t: t, v: E.useValue(t, [p], []).total });
    }, function () { rows.sort(function (a, b) { return b.v - a.v; }); marketHtml(p, box, me, own, rows); }, function () { return document.body.contains(box); }); });
  }
  function marketHtml(p, box, me, own, rows) {
    var top = rows.slice(0, 5), mine = me && me !== p.gm ? rows.find(function (r) { return r.t === me; }) : null;
    var h = '<p class="small muted">Use value: what adding him does for each team\'s lineup (depth, positions, categories) across the seasons it would control him, × that team\'s win-now weight, minus cap cost. Market value (same for everyone): <b>' + U.fmt(p.DV, 1) + '</b>.</p>' +
      '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Worth to them</th><th class="num">vs ' + U.teamShort(p.gm) + '</th></tr></thead><tbody>' +
      '<tr class="' + (p.gm === me ? 'mine' : '') + '"><td>' + U.teamChip(p.gm, { b: 1 }) + ' <span class="nw">' + DP.tierBadge(p.gm, 1) + ' <span class="faint small">his team</span></span></td><td class="num"><b>' + U.fmt(own, 1) + '</b></td><td></td></tr>' +
      top.concat(mine && top.indexOf(mine) < 0 ? [mine] : []).map(function (r) {
        return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t) + ' ' + DP.tierBadge(r.t, 1) + '</td><td class="num">' + U.fmt(r.v, 1) + '</td><td class="num">' + ui.delta(r.v - own, 1) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    var best = rows[0];
    // (at under zero for all of them "worth most to" somebody was no reason for a deal: Bedard, -0.8 for the team with the most use for him)
    h += '<p class="small">' + (best && best.v > own + 0.5 && best.v < -0.05 ? 'At his salary he costs every team more than he adds. ' + U.teamChip(best.t, { b: 1 }) + ' would lose the least, ' + U.fmt(best.v - own, 1) + ' less than ' + esc(U.teamName(p.gm)) + ', so a deal there needs a pick or a prospect with him.' : best && best.v > own + 0.5 ? 'Worth most to ' + U.teamChip(best.t, { b: 1 }) + ' (+' + U.fmt(best.v - own, 1) + ' more than to ' + esc(U.teamName(p.gm)) + '), so a deal there can help both sides.' : esc(U.teamName(p.gm)) + ' values him about as much as anyone: no obvious trade surplus.') + ' ' +
      (p.gm === me ? '<a class="btn sm" href="' + U.hash('finder', null, { mode: 'give', p: p.id }) + '">Find deals for him</a>' : me ? '<a class="btn sm" href="' + U.hash('finder', null, { mode: 'get', p: p.id }) + '">What would it take?</a>' : '') + '</p>';
    box.innerHTML = h;
    if (best) box.closest('.card').setAttribute('data-fold', best.v > own + 0.5 ? 'Worth most to ' + U.teamName(best.t) + ', ' + U.fmt(best.v - own, 1) + ' more than to ' + U.teamName(p.gm) : 'Nobody has more use for him than ' + U.teamName(p.gm));
  }
})();
