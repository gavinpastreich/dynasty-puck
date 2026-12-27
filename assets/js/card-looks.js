/* Dynasty Puck HQ - the looks of the quick view (quick.js), the card a tap on a player's name opens. Same facts, same buttons, put
   together differently; each person picks one on the card itself or in Settings (dp_cardLook). 'hockey' is the one everybody starts
   with (the owner's choice, December 24, 2026). DP.CARDS.<key>(p, C, S) returns the
   card's HTML; C = the parts quick.js made (head, own, inj, tiles, why, season, form, games, btns, notes, set; foot = the last two), S = his season as
   [label, value] pairs or null. The owner asked for looks to choose from (docs/2026-12-24-new-decisions, number 13).
   Test: tools/test/cards_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, P = window.PAINT;

  // his club's colors, for a style="": --ca its first color, --cb its second, --ci and --cj the words on them: white or dark, whichever
  // can be read. Without a club: grays
  function club(p) {
    var X = P && P.PRESETS[String(p.nt || p.t || '').toLowerCase()], a = (X && X[1]) || '#30363d', b = (X && X[2]) || '#8b949e';
    if (P && P.contrast(a, b) < 1.3) b = '#8b949e';
    var ink = function (c) { return !P || P.contrast('#ffffff', c) >= 4.6 || P.contrast('#ffffff', c) >= P.contrast('#0d1117', c) ? '#ffffff' : '#0d1117'; };
    return '--ca:' + a + ';--cb:' + b + ';--ci:' + ink(a) + ';--cj:' + ink(b);
  }
  // the top of the hockey card: his picture in front of the second color, his name on the first
  function banner(p) {
    var n = p.n.split(' '), k = String(p.nt || p.t || '').toLowerCase(), l = n.slice(1).join(' ') || n[0], w = Math.max.apply(null, l.split(/[ -]/).map(function (x) { return x.length; })), h = [l.length > 15 ? 'xl' : l.length > 11 ? 'l' : '', w > 10 ? 'ww' : w > 7 ? 'w' : ''].filter(Boolean).join(' ');
    return '<div class="cl-top" style="' + club(p) + '"><div class="cl-pic">' + DP.headshot(p, 136) + '</div><p class="cl-c">' + esc((P && P.CLUB.test(k) && P.PRESETS[k] ? P.PRESETS[k][0] : p.nt || p.t) || 'No NHL club') + '</p><h2' + (h ? ' class="' + h + '"' : '') + '>' + (n.length > 1 ? '<small>' + esc(n[0]) + '</small> ' : '') + esc(l) + '</h2><p>' + esc([p.fd ? 'Forward and defenseman' : { F: 'Forward', D: 'Defenseman', G: 'Goalie' }[p.slot] || '', p.age ? 'age ' + U.fmt(U.ageNow(p), 1) : ''].filter(Boolean).join(' · ')) + '</p></div>';
  }

  // ------------------------------------------------------------ the rows of the hockey card. One grid of four columns for all of them:
  // two halves (team and contract, the two values), four numbers a line, or a word in the first column and what it says in the other three
  var cell = function (k, v, d, big) { return '<div' + (big ? ' class="v"' : '') + '><dt>' + k + '</dt><dd>' + v + (d ? '<small>' + d + '</small>' : '') + '</dd></div>'; };
  var row = function (k, h, cls) { return h ? '<div class="hc-r' + (cls ? ' ' + cls : '') + '"><div class="hc-k">' + k + '</div><div>' + h + '</div></div>' : ''; };
  var lab = function (l, r) { return '<h3 class="hc-h"><span>' + l + '</span>' + (r ? '<span>' + r + '</span>' : '') + '</h3>'; };
  var many = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
  var one = { F: 'forward', D: 'defenseman', G: 'goalie' };
  // the halves: a word, what it says, and (over a big number's rank) a few words more
  function team(p) { return cell('Team', p.gm ? U.teamChip(p.gm, { b: 1 }) : '<b>' + (p.wv ? 'On waivers' : 'Free agent') + '</b>'); }
  function contract(p) {
    var E = DP.E, n = p.gm && p.cy ? p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true) : -1, g = p.ct === 'MNR' && p.gm ? E.graduation(p) : null;
    var c = !p.gm ? '<b>' + U.usd(E.RULES.minSalary) + '</b> and up' : g ? '<b>$0</b> until ' + (g.status === 'graduated' ? 'the summer' : 'he graduates') : '<a class="hc-a" href="' + U.hash('player', p.id, { at: 'pc-cy' }) + '" title="What he costs each season"><b>' + U.sal(p.sal26) + '</b> ' + (n > 0 ? 'to ' + DP.sy(n) : 'this season') + '</a>';
    return cell(p.gm ? 'Contract ' + ui.pill(p.ct) + (DP.fsTag ? DP.fsTag(p) : '') : 'To sign him', c);
  }
  function dynasty(p) { var r = DP.dvRank(p); return cell('Dynasty value', U.fmt(p.DV, 1), r ? U.ord(r.all) + ' overall, ' + U.ord(r.pos) + ' ' + one[p.slot] : esc(DP.dvAfter(p) || 'over 7 seasons'), 1); }
  function season(p) {
    var g = ui.ct(p) === 'MNR' ? DP.E.graduation(p) : null;
    return p.r ? cell('Season value (WAR)', U.fmt(p.WAR, 1), U.ord(p.posRank) + ' ' + one[p.slot], 1) : g ? cell('NHL games', p.cgp || 0, g.status === 'graduated' ? 'graduated' : 'of ' + g.thr + ' to graduate', 1) : cell('Season value (WAR)', '–', 'no NHL projection', 1);
  }
  var halves = function (h) { return h ? '<dl class="hc-2">' + h + '</dl>' : ''; }, facts = function (p) { return halves(team(p) + contract(p) + dynasty(p) + season(p)); };
  var four = function (L) { return '<dl class="hc-4">' + L.map(function (x) { return cell(esc(x[0]), x[1]); }).join('') + '</dl>'; };
  // S: his season in our categories. Points stand with them for a forward too (a defenseman's are a category): twelve numbers, three full lines
  function numbers(p, S) {
    var c = S ? null : DP.clubNow(p); if (c) return lab(DP.sy(0) + ', ' + esc(c[2]) + ' (' + esc(c[1]) + ')', many(c[3], 'game')) + four(p.G ? [['W', c[4]], ['GAA', c[5] ? c[5].toFixed(2) : '–'], ['SV%', c[6] ? U.rate(c[6]) : '–'], ['SO', c[7]]] : [['G', c[4]], ['A', c[5]], ['P', c[6]], ['PIM', c[7]]]);
    if (!S) return lab(DP.sy(0) + ' so far') + '<p class="hc-p">No NHL games yet.</p>';
    if (p.G) return lab(DP.sy(0) + ' so far', many(p.ytd[0], 'game')) + four(S.slice(1));
    var at = {}; S.forEach(function (x) { at[x[0]] = x; });
    return lab(DP.sy(0) + ' so far') + four([at.GP, at.G, at.A, at['Pt-D'] || ['P', p.ytd[2] + p.ytd[3]], at['2G+A']].concat(S.filter(function (x) { return !/^(GP|G|A|Pt-D|2G\+A)$/.test(x[0]); })).filter(Boolean));
  }
  // the bars on the same grid: the category, his number, and a bar over the other two columns
  // (after: the numbers of 'tot' stand right above them, his games with those)
  function barRows(p, after) {
    var R = DP.catRank(p); if (!R) return '';
    return lab(DP.sy(0) + (after && !p.G ? '' : ', ' + many(p.ytd[0], 'game')) + (after ? ', against ' + R.n + ' ' + DP.slotText(p) : ''), 'better than') + '<div class="cl-bars hc-b">' + R.by.map(function (x) { return '<div><span>' + esc(x.l) + '</span><b class="num">' + x.v + '</b><span class="cl-bar" aria-hidden="true"><i class="' + (x.q >= 67 ? 'hi' : x.q >= 34 ? 'mid' : 'lo') + '" style="width:' + Math.max(3, x.q) + '%"></i></span><span class="num">' + (x.top ? 'all' : Math.min(99, x.q) + '%') + '</span></div>'; }).join('') + '</div><p class="hc-p small muted">Per game, among ' + (after ? 'those' : R.n + ' ' + DP.slotText(p)) + ' with ' + R.need + ' games or more.</p>';
  }
  function form(p) {
    var a = p.l14, F = DP.league.form, f = DP.formOf ? DP.formOf(p) : null; if (!a || !F || !a[0]) return '';
    var d = function (x) { return U.date(new Date(x + 'T12:00:00Z')); }, L = p.G ? [[a[1], 'W'], [DP.catFmt('GAA', a[2]), 'GAA'], [DP.catFmt('SV%', a[3]), 'SV%'], a[4] ? [a[4], 'SHO'] : 0] : [[2, 'G'], [3, 'A'], [5, 'SOG'], [6, 'STP'], [7, 'Hit'], [8, 'Blk'], [4, 'PIM']].map(function (x) { return a[x[0]] ? [a[x[0]], x[1]] : 0; });
    var vs = !f ? '' : f.kind === 'S' && f.pct !== null ? '<b class="' + (f.pct > 0 ? 'good' : 'bad') + '">' + U.sgn(f.pct * 100, 0) + '%</b> vs projection' : f.kind === 'G' ? '<b class="' + (f.gsax > 0 ? 'good' : 'bad') + '">' + U.sgn(f.gsax, 1) + '</b> goals saved vs projection' : '';
    return row('<span title="' + esc(d(F.from) + ' to ' + d(F.to)) + '">Last 14 days</span>', '<p>' + many(a[0], 'game') + ': ' + (L.filter(Boolean).map(function (x, i, A) { return '<span class="nw">' + x[0] + ' ' + x[1] + (i < A.length - 1 ? ',' : '') + '</span>'; }).join(' ') || 'nothing yet') + '</p>' + (vs ? '<p>' + vs + ' ' + DP.formBadge(p) + '</p>' : ''));
  }
  function games(p) {
    var E = DP.E, sc = p.nt26 && DP.nhl.sched[p.nt26]; if (!sc || E.seasonOver()) return '';
    if (DP.offNhl(p)) return row('Next 7 days', '<p>No NHL games until he\'s called up.</p>');
    var t = E.dayIndex(E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })), G = sc.filter(function (r) { return r[0] >= t && r[0] < t + 7; }), has = {}; sc.forEach(function (r) { has[r[0]] = 1; });
    var up = 0, down = 0;   // (what the signs mean stands under them: a phone has no pointer to hold over them)
    return row('Next 7 days', G.length ? '<ul class="hc-g">' + G.map(function (r) {
      var o = DP.dayEase(p, r[0]), e = o === null || Math.abs(o - 1) < 0.03 ? '' : o > 1 ? ++up && ' <span class="good" title="Soft matchup for him">▲<span class="sr-only">soft matchup</span></span>' : ++down && ' <span class="bad" title="Tough matchup for him">▼<span class="sr-only">tough matchup</span></span>', d = E.dateOfDay(r[0]);
      return '<li><small>' + d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }) + ' ' + (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '</small>' + (r[2] ? 'vs ' : '@ ') + '<b>' + esc(r[1]) + '</b>' + e + (has[r[0] - 1] ? '<small>2nd night</small>' : '') + '</li>'; }).join('') + '</ul>' + (DP.outNow(p) ? '<p class="muted">His club\'s games: he\'s out for now.</p>' : '') + (up + down ? '<p class="cp-key" aria-hidden="true">' + (up ? '<span><b class="good">▲</b> easier</span>' : '') + (down ? '<span><b class="bad">▼</b> harder</span>' : '') + '</p>' : '') : '<p>No games.</p>');
  }
  var why = function (C) { return row('His value', C.why); };
  // four buttons in a line, their signs over the words, and what is needed less often without boxes
  var btns = function (C) { return C.btns.replace('">Full page', '">' + ui.icon('layout') + 'Full page'); };
  var card = function (C, h) { return C.grab + '<div class="hc">' + h + btns(C) + '<div class="hc-f">' + C.notes + '</div>' + C.set + '</div>'; };

  // where he stands in each category this season: per game, among the players at his position who have played enough
  var IDX = { F: [['G', 2], ['A', 3], ['PIM', 4], ['SOG', 5], ['STP', 6], ['Hit', 7], ['Blk', 8], ['Tk', 9], ['Cor', 10]], G: [['W', 1], ['GAA', 2], ['SV%', 3], ['SHO', 4]] }, pools = {}, at = null;
  IDX.D = [['Pt-D', 1]].concat(IDX.F);
  function per(x, l, i) { return l === 'GAA' ? -x.ytd[i] : l === 'SV%' ? x.ytd[i] : x.ytd[i] / x.ytd[0]; }
  DP.catRank = function (p) {
    var E = DP.E, need = p.slot === 'G' ? 8 : 15; if (!p.ytd || p.ytd[0] < need || !IDX[p.slot]) return null;
    if (at !== E.version) { at = E.version; pools = {}; }
    var L = pools[p.slot] || (pools[p.slot] = E.P.filter(function (x) { return x.slot === p.slot && x.ytd && x.ytd[0] >= need; })); if (L.length < 10) return null;
    return { n: L.length, need: need, by: IDX[p.slot].map(function (c) {
      var v = per(p, c[0], c[1]), low = 0, up = 0; L.forEach(function (x) { var y = per(x, c[0], c[1]); if (y < v) low++; else if (y > v) up++; });
      return { l: c[0], v: DP.catFmt(c[0], p.ytd[c[1]]), q: Math.round(100 * low / (L.length - 1)), at: up + 1, top: low === L.length - 1 }; }) };   // (at: his place, 1 = the best)
  };
  function bars(p, S) {
    var R = DP.catRank(p); if (!R) return '';
    return '<div class="cl-bars">' + R.by.map(function (x) { return '<div><span>' + esc(x.l) + '</span><span class="cl-bar" aria-hidden="true"><i class="' + (x.q >= 67 ? 'hi' : x.q >= 34 ? 'mid' : 'lo') + '" style="width:' + Math.max(3, x.q) + '%"></i></span><b class="num">' + x.v + '</b><span class="small muted">' + (x.top ? 'the best of all' : x.q < 1 ? 'nobody below him' : 'better than ' + Math.min(99, x.q) + '%') + '</span></div>'; }).join('') + '</div><p class="small muted">' + (S ? S[0][1] + ' games. ' : '') + 'Per game this season, among ' + R.n + ' ' + DP.slotText(p) + ' with ' + R.need + ' or more.</p>';
  }
  function best(p) {
    var R = DP.catRank(p); if (!R) return ''; var T = R.by.slice().sort(function (a, b) { return b.q - a.q; }), k = p.slot === 'G' ? 1 : 3, lo = T.slice(-Math.min(2, k)).filter(function (x) { return x.q < 50; }), hi = T.slice(0, k).filter(function (x) { return x.q >= 50; }), names = function (L) { return '<b>' + L.map(function (x) { return esc(x.l); }).join(', ') + '</b>'; };
    return '<p class="cl-say">' + [hi.length ? 'Best at ' + names(hi) + '.' : '', lo.length ? 'Weakest: ' + names(lo) + '.' : hi.length ? 'No weak spot.' : ''].filter(Boolean).join(' ') + '</p>';
  }
  var end = function (C) { return C.form + C.games + C.btns + C.foot; };
  function cost(p) { if (!p.gm) return p.wv ? 'On waivers' : 'Free agent'; var n = p.cy ? p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true) : -1; return p.ct === 'MNR' ? '$0' + (p.fs === 'M' ? ', in the minors' : ' (minors contract)') : U.sal(p.sal26) + (n >= 0 ? ' through ' + DP.sy(n) : ''); }
  function ask(q, a, more) { return '<div class="cl-q"><h3>' + q + '</h3>' + (a ? '<p class="cl-a">' + a + '</p>' : '') + (more || '') + '</div>'; }
  var small = function (t) { return t ? '<p class="small muted">' + t + '</p>' : ''; };

  // (card-parts.js makes more looks of these, and each person's own card)
  DP.cardBits = { club: club, banner: banner, cell: cell, row: row, lab: lab, many: many, one: one, halves: halves, team: team, contract: contract, dynasty: dynasty, season: season, numbers: numbers, bars: barRows, form: form, games: games, why: why, btns: btns };

  DP.CARDS = {
    hockey: function (p, C, S) { return card(C, banner(p) + row('Injury', C.inj, 'inj') + facts(p) + numbers(p, S) + '<div class="hc-l">' + form(p) + games(p) + why(C) + '</div>'); },
    mix: function (p, C, S) { return card(C, banner(p) + row('Injury', C.inj, 'inj') + facts(p) + (barRows(p) || numbers(p, S)) + '<div class="hc-l">' + form(p) + games(p) + why(C) + '</div>'); },
    bars: function (p, C, S) { return C.grab + C.head + C.own + C.inj + best(p) + (bars(p, S) || C.season) + C.tiles + C.why + end(C); },
    plain: function (p, C, S) {
      var r = DP.dvRankText(p), g = ui.ct(p) === 'MNR' ? DP.E.graduation(p) : null, n = p.slot === 'G' ? 4 : 1 + (S || []).findIndex(function (x) { return x[0] === 'A'; });   // (up to his assists: a defenseman's points come before his goals)
      return C.grab + C.head + C.inj + '<div class="cl-qs">' + ask('How good is he?', p.r ? U.ord(p.posRank) + ' among ' + DP.slotText(p) : r || 'No NHL projection', small(p.r ? 'This season. Over seven seasons: ' + (r || 'dynasty value ' + U.fmt(p.DV, 1)) : g ? (p.cgp || 0) + ' of ' + g.thr + ' NHL games before he graduates' : 'dynasty value ' + U.fmt(p.DV, 1)) + C.why) +
        ask('What does he cost?', esc(cost(p)), p.gm ? '<div class="qv-c">' + U.teamChip(p.gm, { b: 1 }) + ' ' + ui.pill(p.ct) + (DP.fsTag ? ' ' + DP.fsTag(p) : '') + '</div>' : '') + ask('How is he doing?', S ? S.slice(0, n).map(function (x) { return x[1] + ' ' + esc(x[0]); }).join(', ') : '', (S ? '' : C.season) + C.form) + (C.games ? ask('When does he play?', '', C.games) : '') + '</div>' + C.btns + C.foot;
    },
    sheet: function (p, C, S) {
      var R = DP.catRank(p), q = {}, yrs = (p.cy || []).slice(0, 6), ix = {}; if (R) R.by.forEach(function (x) { q[x.l] = x.top ? 'all' : Math.min(99, x.q) + '%'; }); (IDX[p.slot] || []).forEach(function (x) { ix[x[0]] = x[1]; });
      return C.grab + C.head + C.own + C.inj + (S ? '<div class="tbl-wrap u-mts"><table class="cl-t"><thead><tr><th>' + DP.sy(0) + '</th><th class="num">So far</th><th class="num">Per game</th><th class="num">Better than</th></tr></thead><tbody>' + S.map(function (x) { var i = ix[x[0]], rate = i && x[0] !== 'GAA' && x[0] !== 'SV%'; return '<tr><td>' + esc(x[0]) + '</td><td class="num"><b>' + x[1] + '</b></td><td class="num">' + (rate && p.ytd[0] ? (p.ytd[i] / p.ytd[0]).toFixed(2) : '') + '</td><td class="num">' + (q[x[0]] || '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : C.season) +
        (p.gm && yrs.some(function (x) { return typeof x === 'number'; }) ? '<div class="tbl-wrap u-mts"><table class="cl-t cl-y"><thead><tr>' + yrs.map(function (x, i) { return '<th class="num">' + DP.sy(i).slice(2) + '</th>'; }).join('') + '</tr></thead><tbody><tr>' + yrs.map(function (x) { return '<td class="num">' + (typeof x === 'number' ? U.m(x) : '–') + '</td>'; }).join('') + '</tr></tbody></table></div>' : '') + C.tiles + C.why + end(C);
    }
  };
})();
