/* Dynasty Puck HQ - other looks for the quick view (quick.js), the card a tap on a player's name opens. Same facts, same buttons, put
   together differently; each person picks one on the card itself or in Settings (dp_cardLook). DP.CARDS.<key>(p, C, S) returns the
   card's HTML; C = the parts quick.js made (head, own, inj, tiles, why, season, form, games, btns, foot), S = his season as
   [label, value] pairs or null. The owner asked for looks to choose from (docs/2026-12-24-new-decisions, number 13).
   Test: tools/test/cards_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, P = window.PAINT;

  // his club's colors behind his name; the words are white or dark, whichever can be read on both parts of it
  function banner(p) {
    var X = P && P.PRESETS[String(p.nt || p.t || '').toLowerCase()], a = (X && X[1]) || '#30363d', b = (X && X[2]) || '#8b949e';
    if (P && P.contrast(a, b) < 1.3) b = '#8b949e';
    var A = P && P.rgb(a), B = P && P.rgb(b), two = P ? P.hex(A.map(function (v, k) { return v * 0.8 + B[k] * 0.2; })) : a, low = function (c) { return P ? Math.min(P.contrast(c, a), P.contrast(c, two)) : 9; };
    var ink = low('#ffffff') >= 4.6 ? '#ffffff' : low('#0d1117') >= 4.6 ? '#0d1117' : '#ffffff'; if (low(ink) < 4.6) two = a;
    var n = p.n.split(' ');
    return '<div class="cl-top" style="--ca:' + a + ';--c2:' + two + ';--cb:' + b + ';--ci:' + ink + '"><div class="cl-pic">' + DP.headshot(p, 104) + '</div><h2><small>' + esc(n[0]) + '</small>' + esc(n.slice(1).join(' ') || n[0]) + '</h2><p>' + esc([p.nt || p.t || 'No NHL team', { F: 'Forward', D: 'Defenseman', G: 'Goalie' }[p.slot] || '', p.age ? 'age ' + U.fmt(U.ageNow(p), 1) : ''].filter(Boolean).join(' · ')) + '</p></div>';
  }
  // where he stands in each category this season: per game, among the players at his position who have played enough
  var IDX = { F: [['G', 2], ['A', 3], ['PIM', 4], ['SOG', 5], ['STP', 6], ['Hit', 7], ['Blk', 8], ['Tk', 9], ['Cor', 10]], G: [['W', 1], ['GAA', 2], ['SV%', 3], ['SHO', 4]] }, pools = {}, at = null;
  IDX.D = [['Pt-D', 1]].concat(IDX.F);
  function per(x, l, i) { return l === 'GAA' ? -x.ytd[i] : l === 'SV%' ? x.ytd[i] : x.ytd[i] / x.ytd[0]; }
  DP.catRank = function (p) {
    var E = DP.E, need = p.slot === 'G' ? 8 : 15; if (!p.ytd || p.ytd[0] < need || !IDX[p.slot]) return null;
    if (at !== E.version) { at = E.version; pools = {}; }
    var L = pools[p.slot] || (pools[p.slot] = E.P.filter(function (x) { return x.slot === p.slot && x.ytd && x.ytd[0] >= need; })); if (L.length < 10) return null;
    return { n: L.length, need: need, by: IDX[p.slot].map(function (c) {
      var v = per(p, c[0], c[1]), low = L.filter(function (x) { return per(x, c[0], c[1]) < v; }).length; return { l: c[0], v: DP.catFmt(c[0], p.ytd[c[1]]), q: Math.round(100 * low / (L.length - 1)), top: low === L.length - 1 }; }) };
  };
  function bars(p, S) {
    var R = DP.catRank(p); if (!R) return '';
    return '<div class="cl-bars">' + R.by.map(function (x) { return '<div><span>' + esc(x.l) + '</span><span class="cl-bar" aria-hidden="true"><i class="' + (x.q >= 67 ? 'hi' : x.q >= 34 ? 'mid' : 'lo') + '" style="width:' + Math.max(3, x.q) + '%"></i></span><b class="num">' + x.v + '</b><span class="small muted">' + (x.top ? 'the best of all' : 'better than ' + Math.min(99, x.q) + '%') + '</span></div>'; }).join('') + '</div><p class="small muted">' + (S ? S[0][1] + ' games. ' : '') + 'Per game this season, among ' + R.n + ' ' + DP.slotText(p) + ' with ' + R.need + ' or more.</p>';
  }
  function best(p) {
    var R = DP.catRank(p); if (!R) return ''; var T = R.by.slice().sort(function (a, b) { return b.q - a.q; }), k = p.slot === 'G' ? 1 : 3, lo = T.slice(-Math.min(2, k)).filter(function (x) { return x.q < 50; }), hi = T.slice(0, k).filter(function (x) { return x.q >= 50; }), names = function (L) { return '<b>' + L.map(function (x) { return esc(x.l); }).join(', ') + '</b>'; };
    return '<p class="cl-say">' + [hi.length ? 'Best at ' + names(hi) + '.' : '', lo.length ? 'Weakest: ' + names(lo) + '.' : hi.length ? 'No weak spot.' : ''].filter(Boolean).join(' ') + '</p>';
  }
  var two = function (C) { return C.tiles.replace('class="stats"', 'class="stats cl-two"'); };
  var end = function (C) { return C.form + C.games + C.btns + C.foot; };
  var line = function (S) { return S ? DP.quickCells(S) : ''; };
  function cost(p) { if (!p.gm) return p.wv ? 'On waivers' : 'Free agent'; var n = p.cy ? p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true) : -1; return p.ct === 'MNR' ? '$0' + (p.fs === 'M' ? ', in the minors' : ' (minors contract)') : U.m(p.sal26) + (n >= 0 ? ' through ' + DP.sy(n) : ''); }
  function ask(q, a, more) { return '<div class="cl-q"><h3>' + q + '</h3>' + (a ? '<p class="cl-a">' + a + '</p>' : '') + (more || '') + '</div>'; }
  var small = function (t) { return t ? '<p class="small muted">' + t + '</p>' : ''; };

  DP.CARDS = {
    hockey: function (p, C, S) { return C.grab + banner(p) + C.own + C.inj + two(C) + C.why + (S ? line(S) : C.season) + end(C); },
    mix: function (p, C, S) { return C.grab + banner(p) + C.own + C.inj + two(C) + C.why + (bars(p, S) || (S ? line(S) : C.season)) + end(C); },
    bars: function (p, C, S) { return C.grab + C.head + C.own + C.inj + best(p) + (bars(p, S) || C.season) + C.tiles + C.why + end(C); },
    plain: function (p, C, S) {
      var r = DP.dvRankText(p), g = p.ct === 'MNR' ? DP.E.graduation(p) : null, n = p.slot === 'G' ? 4 : 3;
      return C.grab + C.head + C.inj + '<div class="cl-qs">' + ask('How good is he?', p.r ? U.ord(p.posRank) + ' among ' + DP.slotText(p) : r || 'No NHL projection', small(p.r ? 'This season. Over seven seasons: ' + (r || 'dynasty value ' + U.fmt(p.DV, 1)) : g ? (p.cgp || 0) + ' of ' + g.thr + ' NHL games before he graduates' : 'dynasty value ' + U.fmt(p.DV, 1)) + C.why) +
        ask('What does he cost?', esc(cost(p)), p.gm ? '<div class="qv-c">' + U.teamChip(p.gm, { b: 1 }) + ' ' + ui.pill(p.ct) + (DP.fsTag ? ' ' + DP.fsTag(p) : '') + '</div>' : '') + ask('How is he doing?', S ? S.slice(0, n).map(function (x) { return x[1] + ' ' + esc(x[0]); }).join(', ') : '', (S ? '' : C.season) + C.form) + (C.games ? ask('When does he play?', '', C.games) : '') + '</div>' + C.btns + C.foot;
    },
    sheet: function (p, C, S) {
      var R = DP.catRank(p), q = {}, yrs = (p.cy || []).slice(0, 6), ix = {}; if (R) R.by.forEach(function (x) { q[x.l] = x.top ? 'all' : Math.min(99, x.q) + '%'; }); (IDX[p.slot] || []).forEach(function (x) { ix[x[0]] = x[1]; });
      return C.grab + C.head + C.own + C.inj + (S ? '<div class="tbl-wrap u-mts"><table class="cl-t"><thead><tr><th>' + DP.sy(0) + '</th><th class="num">So far</th><th class="num">Per game</th><th class="num">Better than</th></tr></thead><tbody>' + S.map(function (x) { var i = ix[x[0]], rate = i && x[0] !== 'GAA' && x[0] !== 'SV%'; return '<tr><td>' + esc(x[0]) + '</td><td class="num"><b>' + x[1] + '</b></td><td class="num">' + (rate && p.ytd[0] ? (p.ytd[i] / p.ytd[0]).toFixed(2) : '') + '</td><td class="num">' + (q[x[0]] || '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : C.season) +
        (p.gm && yrs.some(function (x) { return typeof x === 'number'; }) ? '<div class="tbl-wrap u-mts"><table class="cl-t"><thead><tr>' + yrs.map(function (x, i) { return '<th class="num">' + DP.sy(i).slice(2) + '</th>'; }).join('') + '</tr></thead><tbody><tr>' + yrs.map(function (x) { return '<td class="num">' + (typeof x === 'number' ? U.m(x) : '–') + '</td>'; }).join('') + '</tr></tbody></table></div>' : '') + C.tiles + C.why + end(C);
    }
  };
})();
