/* Dynasty Puck HQ - a player's card in pieces: "My own card", which everybody puts together like a puzzle, and more looks made of the
   same pieces. They stand on the hockey card's grid (card-looks.js), so any of them goes with any other.
   DP.CARD_PARTS: [key, name, one line about it, size, draw(p, C, S)]. Size: 'h' half a row (two of them stand side by side), 'r' a word and what
   it says, 'f' a whole block. C and S are what quick.js made: its own parts, and his season as [label, value] pairs or null. draw() returns
   '' when there is nothing to say about this player: a prospect without an NHL game gets a shorter card, not an empty box. No number is made
   here, they come from the functions his page uses. What needs a file that comes later (the value history, the career lines) keeps its
   place free until DP.fillCard.
   My own card: dp_cardOwn = { v: 1, top: a DP.CARD_TOPS key, rows: 'n' | 't', lines: true | false, parts: [keys], faces: true or not there }.
   Faces: the halves stay on top, every other piece stands behind the tab of its subject (FACES). 'hat', the look everybody starts with, is
   such a card (DP.CARD_STARTS, the first).
   Test: tools/test/cards_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, P = window.PAINT, B = DP.cardBits, cell = B.cell, many = B.many;
  var sec = function (k, l, r, h) { return h ? '<section class="cp cp-' + k + '">' + (l ? B.lab(l, r) : '') + h + '</section>' : ''; };
  var num = function (x) { return typeof x === 'number' && isFinite(x); };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var today = function () { return DP.E.dayIndex(DP.E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })); };
  var wday = function (d) { return DP.E.dateOfDay(d).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }); };
  var day = function (iso) { return U.date(new Date(iso + 'T12:00:00Z')).replace(/,.*/, ''); };
  var NAMES = { F: 'forwards', D: 'defensemen', G: 'goalies' };
  function clubName(p) { var k = String(p.nt || p.t || '').toLowerCase(), X = P && P.CLUB.test(k) && P.PRESETS[k]; return X ? X[0] : 'No NHL club'; }
  DP.cardClub = clubName;
  function rank(p) { var r = DP.dvRank(p); return r ? U.ord(r.all) + ' overall, ' + U.ord(r.pos) + ' ' + B.one[p.slot] : 'Value ' + U.fmt(p.DV, 1); }
  function nameTwo(p, cls) { var n = p.n.split(' '), l = n.slice(1).join(' ') || n[0]; return '<h2' + (cls ? ' class="' + cls + '"' : '') + '>' + (n.length > 1 ? '<small>' + esc(n[0]) + '</small> ' : '') + esc(l) + '</h2>'; }
  function under(p) { return esc([clubName(p), p.fd ? 'Forward and defenseman' : cap(B.one[p.slot] || ''), p.age ? 'age\u00a0' + U.fmt(U.ageNow(p), 1) : ''].filter(Boolean).join(' · ')); }
  // his NHL club's games count for him (not in the minors, not at a junior club)
  var playsHere = function (p) { return !!(p.nt26 && DP.nhl.sched[p.nt26]) && !DP.offNhl(p) && !DP.E.seasonOver(); };
  function nextGame(p) { var t = today(); return playsHere(p) ? DP.nhl.sched[p.nt26].filter(function (r) { return r[0] >= t; })[0] || null : null; }
  var signed = function (p, y) { return p.ct === 'MNR' ? (p.yStatus || [])[y] === 'MNR' : num((p.cy || [])[y]); };
  function lastSigned(p) { var n = -1; if (p.gm) for (var y = 0; y < 7; y++) if (signed(p, y)) n = y; return n; }

  // ------------------------------------------------------------ halves
  function next(p) { var g = nextGame(p), d, out = DP.outNow(p); if (!g) return ''; d = out ? null : DP.dayEase(p, g[0]); return cell(out ? 'His club\'s next' : 'Next game', (g[2] ? 'vs ' : '@ ') + esc(g[1]), DP.E.dateOfDay(g[0]).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) + (d === null || Math.abs(d - 1) < 0.03 ? '' : d > 1 ? ', <span class="good">▲</span> easier than most' : ', <span class="bad">▼</span> harder than most'), 1); }
  function hot(p) {
    var f = DP.formOf(p); if (!f || (f.kind === 'S' && f.pct === null)) return '';
    return cell('Last 14 days', f.kind === 'S' ? U.sgn(f.pct * 100, 0) + '%' : U.sgn(f.gsax, 1), (f.kind === 'S' ? 'vs projection' : 'goals saved vs projection') + ' ' + DP.formBadge(p), 1);
  }
  // (nobody is priced under the smallest salary, so somebody on $0 who adds no wins looked like "a bargain by $1.0M")
  var none = function (p, d) { return !(p.WAR > 0) && d >= 0.5; };
  function worthIt(p) { if (!p.r) return ''; var c = p.gm ? p.sal26 : DP.E.RULES.minSalary, d = p.mkt - c; return cell('Worth this season', U.m(p.mkt, 1), none(p, d) ? 'the smallest price: no better than a free agent' : Math.abs(d) < 0.5 ? 'about what he costs' : U.m(Math.abs(d), 1) + (d > 0 ? ' more' : ' less') + ' than he costs', 1); }
  function drafted(p) { var d = p.dr || []; return d[0] && d[2] ? cell('Drafted', U.ord(d[2]), 'in ' + d[0] + (d[3] ? ' by ' + esc(d[3]) : ''), 1) : ''; }

  // ------------------------------------------------------------ rows
  function best(p) {
    var R = DP.catRank(p); if (!R) return ''; var T = R.by.slice().sort(function (a, b) { return b.q - a.q; }), k = p.G ? 1 : 3, names = function (L) { return L.map(function (x) { return '<b>' + esc(x.l) + '</b>'; }).join(', '); }, hi = T.slice(0, k).filter(function (x) { return x.q >= 50; }), lo = T.slice(-Math.min(2, k)).filter(function (x) { return x.q < 50; });
    return (hi.length ? B.row('Best at', '<p>' + names(hi) + '</p>') : '') + B.row('Weakest', '<p>' + (lo.length ? names(lo) : 'No weak spot') + '</p>');
  }

  // ------------------------------------------------------------ his dynasty value, night by night
  function later(k, p, h, low) { return '<section class="cp cp-' + k + '" data-cpw="' + k + '"' + (low ? ' data-low="1"' : '') + ' data-p="' + esc(p.id) + '" style="min-height:' + h + 'px"></section>'; }
  // (low: on a card with faces, without the three changes: why it moved stands under it)
  function line(p, low) {
    var V = DP.values; if (!V && !DP.noValues) return later('line', p, low ? 152 : 210, low);
    var o = V && V.p[p.id], L = [], now = V && DP.valueNow(p.id);
    if (o) o.v.forEach(function (v, i) { if (num(v)) L.push([Date.parse(V.dates[i]), i === o.v.length - 1 && num(now) ? now : v, V.dates[i]]); });
    if (L.length < 3) return '';
    var vs = L.map(function (x) { return x[1]; }), hi = Math.max.apply(null, vs), lo = Math.min.apply(null, vs), room = Math.max(hi - lo, 2, Math.abs(hi) * 0.12), mid = (hi + lo) / 2, W = 360, H = low ? 72 : 96;
    var X = function (t) { return 5 + (t - L[0][0]) / (L[L.length - 1][0] - L[0][0]) * (W - 10); }, Y = function (v) { return H - 10 - (v - mid + room / 2) / room * (H - 20); };
    var path = L.map(function (x, i) { return (i ? 'L' : 'M') + X(x[0]).toFixed(1) + ',' + Y(x[1]).toFixed(1); }).join(''), z = L[L.length - 1], top = L.filter(function (x) { return x[1] === hi; })[0];
    var hits = L.map(function (x, i) { var a = i ? (X(L[i - 1][0]) + X(x[0])) / 2 : 0, b = i < L.length - 1 ? (X(x[0]) + X(L[i + 1][0])) / 2 : W; return '<rect class="hit" x="' + a.toFixed(1) + '" y="0" width="' + (b - a).toFixed(1) + '" height="' + H + '" data-tip="' + esc(ui.tip(U.fmt(x[1], 1), day(x[2]))) + '"/>'; }).join('');
    var chg = [2, 3, 4].map(function (j) { var v = o.v[V.ref[j]]; return num(v) && num(now) ? [j === 4 ? 'since ' + day(V.dates[V.ref[4]]) : 'in ' + DP.valueWin(j), now - v] : null; }).filter(Boolean);
    // (nobody's player with next to no value isn't kept any more: after a drop his line ends there, and its last night isn't his value now)
    var ends = !num(o.v[o.v.length - 1]), last = ends && num(p.DV) ? p.DV : z[1];
    return sec('line', 'Dynasty value', 'now ' + U.fmt(last, 1), '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="His dynasty value from ' + day(L[0][2]) + ' (' + U.fmt(L[0][1], 1) + ') to ' + day(z[2]) + ' (' + U.fmt(z[1], 1) + ')"><path class="ar" d="' + path + 'L' + X(z[0]).toFixed(1) + ',' + H + 'L' + X(L[0][0]).toFixed(1) + ',' + H + 'Z"/><path class="ln" d="' + path + '"/><circle cx="' + X(z[0]).toFixed(1) + '" cy="' + Y(z[1]).toFixed(1) + '" r="4.5"/>' + hits + '</svg>' +
      '<p class="cp-ax"><span>' + day(L[0][2]) + ': ' + U.fmt(L[0][1], 1) + '</span><span>' + (ends ? U.fmt(z[1], 1) + ' on ' + day(z[2]) + ', the last on file' : top === z ? 'the highest so far' : 'highest ' + U.fmt(hi, 1) + ' on ' + day(top[2])) + '</span></p>' +
      (low ? '' : '<dl class="hc-3">' + chg.map(function (x) { return '<div><dd>' + (Math.abs(x[1]) < 0.05 ? '0.0' : '<span class="' + (x[1] > 0 ? 'good' : 'bad') + '">' + (x[1] > 0 ? '▲ ' : '▼ ') + U.fmt(Math.abs(x[1]), 1) + '</span>') + '</dd><dt>' + x[0] + '</dt></div>'; }).join('') + '</dl>') + DP.valuesOff(p.id));
  }
  DP.fillCard = function (root) {
    if (root) U.qsa('.fcs', root).forEach(function (x) { if (U.qs('[data-cpw], .qv-why.wait', x)) x.style.minHeight = x.getBoundingClientRect().height + 'px'; });   // (a card with faces keeps its height, also when there is nothing to fill in)
    if (!root) return; if (!U.qs('[data-cpw]', root)) { if (U.qs('.fcs-p .qv-why.wait', root)) DP.loadValues(function () { bare(root); }); return; }
    DP.loadValues(function (V) { DP.noValues = !V; U.qsa('[data-cpw]', root).forEach(function (b) { var t = PART[b.dataset.cpw][4](DP.E.byId[b.dataset.p], null, null, { faces: b.dataset.low, parts: [] }); b.outerHTML = b.dataset.pc ? pin(t, b.dataset.pc) : t; }); DP.noValues = false; bare(root); });   // (without a connection: nothing in its place, and the next card asks again)
  };
  // a face that was only waiting for his value, and nothing came (a free agent without a club: "Lately" opened on nothing): its tab goes, as on the card drawn later
  function bare(root) {
    U.qsa('.fcs-p[id]', root).forEach(function (x) {
      var b = U.qs('[aria-controls="' + x.id + '"]', root), T = b && b.parentNode, f = front, had = b === document.activeElement; if (!b || x.textContent.trim() || U.qs('[data-cpw], .wait', x)) return;
      var to = U.qsa('[data-face]', T).filter(function (y) { return y !== b; })[0]; if (to && x.classList.contains('on')) { turnTo(to); front = f; if (had) to.focus({ preventScroll: true }); }
      x.remove(); b.remove();
    });
  }

  // ------------------------------------------------------------ the last two weeks beside his season, a game
  function lately(p) {
    var a = p.l14, y = p.ytd, F = DP.league.form; if (!a || !y || !F || !a[0] || y[0] <= a[0]) return '';
    var r2 = function (x) { return x.toFixed(x >= 10 ? 1 : 2).replace(/^0/, ''); }, gm = many(a[0], 'game');
    if (p.G) return sec('now', 'Last 14 days and his season', gm, '<dl class="hc-3">' + [['Wins', a[1] + ' of ' + a[0], y[1] + ' of ' + y[0]], ['GAA', DP.catFmt('GAA', a[2]), DP.catFmt('GAA', y[2])], ['SV%', DP.catFmt('SV%', a[3]), DP.catFmt('SV%', y[3])]].map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '<small>season ' + x[2] + '</small></dd></div>'; }).join('') + '</dl>');
    return sec('now', 'Last 14 days and his season', gm, '<ul>' + (p.D ? [['Pt-D', 1]] : [['G', 2], ['A', 3]]).concat([['SOG', 5], ['STP', 6], ['Hit', 7], ['Blk', 8]], p.D ? [['Tk', 9]] : []).map(function (c) {
      var u = a[c[1]] / a[0], v = y[c[1]] / y[0], m = Math.max(u, v) || 1; return '<li><span>' + c[0] + '</span><i aria-hidden="true"><i style="height:' + Math.round(100 * v / m) + '%"></i><i class="k2" style="height:' + Math.round(100 * u / m) + '%"></i></i><b class="num">' + r2(u) + '</b><small>' + r2(v) + '</small></li>'; }).join('') + '</ul><p class="cp-key"><span><i class="k2"></i>last 14 days, a game</span><span><i></i>season, a game</span></p>');
  }

  // ------------------------------------------------------------ what he costs, what he's worth, and for how long
  // worth in a later season: the market price of the wins the model has for him then, as in the contract decisions on his page (E.optionValue)
  function worth(p, y) { var E = DP.E; return y === 0 && p.r ? p.mkt : num((p.yWar || [])[y]) ? E.RULES.minSalary + Math.max(0, p.yWar[y]) * E.dpwY(y) : null; }
  function cost(p) {
    if (!p.r) return '';
    var c = (p.gm ? p.sal26 : DP.E.RULES.minSalary) || 0, w = p.mkt || 0, d = w - c, m = Math.max(c, w, 1), bar = function (n, v, k) { return '<div><span>' + n + '</span><i aria-hidden="true"><i class="' + k + '" style="width:' + Math.max(1, Math.round(100 * v / m)) + '%"></i></i><b class="num">' + (!v ? '$0' : k ? U.m(v, 1) : p.gm ? U.sal(v) : U.usd(v)) + '</b></div>'; };   // (his salary as in the contract line: $3.55M there was $3.5M here; and below, each signed season to the cent: 13.05, not 13.1)
    return '<section class="cp cp-cost"><h3 class="cp-h">' + (none(p, d) ? 'No better than a free agent' : Math.abs(d) < 0.5 ? 'About what he\'s worth' : d > 0 ? 'A bargain by ' + U.m(d, 1) : 'Overpaid by ' + U.m(-d, 1)) + '</h3><p class="hc-p muted">This season. Worth: our league\'s price for his wins' + (none(p, d) ? ', never under the smallest salary' : '') + '.</p>' + bar(p.gm ? 'He costs' : 'To sign him', c, '') + bar('He\'s worth', w, 'k2') + '</section>';
  }
  // (full: a second row of numbers, what he's worth)
  function years(p, full) {
    var E = DP.E; if (!p.gm || !p.yCost) return '';
    var n = lastSigned(p), W = E.YEARS.map(function (_, y) { return worth(p, y); }), top = Math.max.apply(null, p.yCost.concat(W).filter(num).concat([1])), H = function (v) { return Math.max(1.5, Math.round(1000 * v / top) / 10); }, guess = false;
    var h = '<ol>' + (full ? '<li class="yl" aria-hidden="true"><span class="yb"></span><span class="cp-key"><i class="k2"></i>costs</span><span class="cp-key"><i class="ku"></i>worth</span><small>&nbsp;</small></li>' : '') + E.YEARS.map(function (s, y) {
      var c = p.yCost[y], sg = y <= n && signed(p, y), g = !sg && num(c), w = W[y]; if (g) guess = true;
      var end = y === n + 1 ? (p.ct === 'MNR' ? 'ELC' : g && /^RFA/.test(p.yStatus[y]) ? 'RFA' : g ? 'ELC up' : (p.yDec || []).some(function (d) { return d.y === y && d.opts; }) ? 'RFA' : 'UFA') : '';
      return '<li' + (sg ? '' : ' class="' + (g ? 'g' : 'no') + '"') + '><span class="yb" aria-hidden="true">' + (num(c) ? '<i style="height:' + H(c) + '%"></i>' : '') + (num(w) && (num(c) || y === n + 1) ? '<u style="bottom:' + H(w) + '%"></u>' : '') + (end ? '<em>' + end + '</em>' : '') + '</span><b class="num">' + (num(c) ? (sg ? '' : '~') + +(sg || c < 10 ? c.toFixed(2) : c.toFixed(1)) : '–') + '</b>' + (full ? '<span class="yw"><span class="sr-only">worth </span>' + (num(w) && (num(c) || y === n + 1) ? w.toFixed(1) : '–') + '</span>' : '') + '<small>' + s.slice(2) + '</small></li>'; }).join('') + '</ol>';
    return sec(full ? 'yrs cp-yw' : 'yrs', 'What he costs each season', '$ millions', h + (full && !guess ? '' : '<p class="cp-key">' + (full ? '' : '<span><i class="k2"></i>signed</span>') + (guess ? '<span><i class="kg"></i>~ our guess at his next deal</span>' : '') + (full ? '' : '<span><i class="ku"></i>what he\'s worth then</span>') + '</p>'));
  }
  function terms(p) {
    var E = DP.E, n = lastSigned(p), d = E.nextDecision(p), g = p.ct === 'MNR' ? E.graduation(p) : null, R = E.RULES, r = function (k, t) { return B.row(k, '<p>' + t + '</p>'); };
    if (!p.gm) return p.wv ? r('Waivers', 'Another team just dropped him.') : r('To drop him', 'Costs nothing: a free agent\'s contract leaves no dead cap.');
    var dc = E.sum(E.deadCap(p)), drop = r('To drop him', dc > 0.004 ? U.m(dc) + ' of dead cap' + (n > 0 ? ' over ' + many(n + 1, 'season') : '') : 'Costs nothing');
    if (g) return r('$0 until', g.status === 'graduated' ? 'This summer: ' + (p.cgp || 0) + ' NHL games, over the line of ' + g.thr : 'The summer after his ' + U.ord(g.thr) + ' NHL game. So far: ' + (p.cgp || 0)) + r('Then', U.usd(R.elcSalary) + ' a season for one or two years, or he\'s let go') + drop;
    return r('Runs out', 'Summer of ' + DP.yr(n + 1)) + r('Then', !d || d.why === 'age' || d.y !== n + 1 ? 'Back to the auction, for everybody' : d.kind === 'elcUp' ? 'His team can keep him 1 to 6 years, at set prices' : 'His team can keep him, at a set price') + drop;
  }

  // ------------------------------------------------------------ for my team
  function fit(p) {
    var E = DP.E, me = DP.state.team, wi = E.lockWeek(); if (!me || wi === null || E.seasonOver()) return null;
    // the lineup the site says to set, with him in it or without him (DP.weekLu, as on the Team Hub). Against one picked from the whole roster, a
    // forward in the minors "played" without his goalie, and he replaced somebody who wasn't starting
    var mine = p.gm === me, of = function (L) { return L.F.concat(L.D, L.G); }, out = {}, set = DP.weekLu(me, wi).lu; out[p.id] = 1;
    var A = mine ? set : E.lineup(of(set).map(function (x) { return x.p; }).concat(p), wi, { injuries: true }), Z = mine ? DP.weekLu(me, wi, out).lu : set;
    var g = ['F', 'D', 'G'].filter(function (s) { return A[s].some(function (x) { return x.p.id === p.id; }); })[0], has = {}, L = g ? A[g].slice().sort(function (a, b) { return b.v - a.v; }) : [];
    of(A).forEach(function (x) { has[x.p.id] = 1; });
    var other = g ? of(Z).filter(function (x) { return !has[x.p.id]; })[0] : null, G = p.r ? E.gain(me, mine ? [] : [p], mine ? [p] : []) : null;
    return { mine: mine, wk: U.wk(E.weeks[wi], 'in').replace(/^W/, 'w'), on: !!g, g: g, at: L.map(function (x) { return x.p.id; }).indexOf(p.id) + 1, of: E.RULES.lineup[g || p.slot], other: other && other.p, gain: G, out: E.injuredOut(p, wi) };
  }
  function myTeam(p) {
    var E = DP.E, me = DP.state.team; if (!me) return '<section class="cp cp-team"><p class="cp-h">For which team?</p><p class="hc-p">Pick yours, and this says whether he\'d start for you and where he\'d help. <button type="button" class="btn sm" data-act="pick-team">Pick your team</button></p></section>';
    var f = fit(p), n = NAMES[p.slot]; if (!f) return '';
    var say = !p.r ? 'Too early to help you' : f.out && !f.on ? (f.mine ? 'Hurt: he sits for now' : 'Hurt: he couldn\'t start now') : f.mine ? (f.on ? (p.fs === 'A' ? 'He starts for you' : 'He\'d start for you') : { A: 'He\'d sit for you', M: 'He\'s in the minors', IR: 'He\'s in an IR slot' }[p.fs] || 'He\'s on your bench') : f.on ? 'He\'d start for you' : 'He wouldn\'t start for you';
    var sub = !p.r ? 'No NHL games projected this season' : f.on ? (f.at === 1 ? 'The best' : U.ord(f.at) + ' best') + ' of your ' + f.of + ' ' + NAMES[f.g] + ' in ' + f.wk : f.out ? '' : 'Your ' + f.of + ' ' + n + ' are worth more in ' + f.wk;
    var h = '<div class="cp-hero" style="' + U.heroTc(me) + '">' + U.teamBadge(me, 'lg') + '<p><b class="cp-h">' + say + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</p></div>', G = f.gain;
    if (f.on && f.other) h += '<div class="hc-rs">' + B.row(f.mine ? 'Without him' : 'He\'d replace', '<p>' + ui.plink(f.other) + (f.mine ? ' plays' : ', who\'d go to the bench') + '</p>') + '</div>';
    if (G) {
      var sg = f.mine ? -1 : 1, T = DP.teamSummary()[me], grp = p.G ? 'G' : 'S', his = E.CATS.map(function (_, i) { return i; }).filter(function (i) { return E.CATS[i].grp === grp && (E.CATS[i].k !== 'PtD' || p.D || p.fd); }), by = function (i) { return sg * G.byCat[i]; };
      var weak = DP.weakCats(T, E.NC).filter(function (i) { return his.indexOf(i) >= 0; }).slice(0, 4), helps = his.filter(function (i) { return weak.indexOf(i) < 0 && by(i) >= 0.05; }).sort(function (a, b) { return by(b) - by(a); }).slice(0, 3), mx = Math.max.apply(null, his.map(function (i) { return Math.abs(by(i)); }).concat([0.3]));
      var row = function (i) { var v = by(i); return '<li><span>' + esc(E.CATS[i].l) + '</span><small>you\'re ' + U.ord(T.rank[i]) + '</small><i aria-hidden="true"><i class="' + (v < -0.049 ? 'lo' : 'k2') + '" style="width:' + Math.round(100 * Math.abs(v) / mx) + '%"></i></i><b class="num">' + (Math.abs(v) < 0.05 ? '0' : U.sgn(v, 1)) + '</b></li>'; };
      h += (weak.length ? B.lab('Where you\'re weak', 'category wins') + '<ul class="cp-cat">' + weak.map(row).join('') + '</ul>' : '') + (helps.length ? B.lab(weak.length ? 'Where he helps most' : 'Where he helps', weak.length ? '' : 'category wins') + '<ul class="cp-cat">' + helps.map(row).join('') + '</ul>' : '') +
        '<p class="hc-p muted">All together <b>' + U.sgn(sg * G.total, 1) + '</b> category wins over the rest of the season' + (f.mine ? ', against your team without him.' : p.gm ? ', before what you\'d give up for him.' : '.') + '</p>';
    }
    return '<section class="cp cp-team">' + h + '</section>';
  }
  // his place among my players at his position, season by season (the model's wins for each season, players whose rights have ended left out)
  function places(p) {
    var E = DP.E, me = DP.state.team; if (!me || !p.gm || !p.yWar) return '';
    var n = E.RULES.lineup[p.slot], L = E.rosters[me].filter(function (q) { return q.id !== p.id && q.slot === p.slot && q.yWar; });
    var at = E.YEARS.map(function (_, y) { return !num(p.yCost[y]) ? 'gone' : p.yWar[y] <= 0 ? null : 1 + L.filter(function (q) { return num(q.yCost[y]) && q.yWar[y] > p.yWar[y]; }).length; });
    if (!at.some(num)) return '';
    return sec('plc', 'His place among your ' + NAMES[p.slot], '', '<ol>' + at.map(function (a, y) { return '<li class="' + (num(a) && a <= n ? 'in' : '') + '"><b>' + (num(a) ? U.ord(a) : '–') + '</b><small>' + E.YEARS[y].slice(2) + '</small></li>'; }).join('') + '</ol><p class="hc-p muted">Filled: one of your ' + n + ' starters that season, with the players you have now.' + (at.every(num) ? '' : ' A dash: no help yet, or his contract has run out.') + '</p>');
  }

  // ------------------------------------------------------------ his fantasy week, and the one after it
  function week(p) {
    var E = DP.E, wi = DP.planWeek ? DP.planWeek() - 1 : 0, sc = {}, t0 = today(), lw = E.lockWeek(); if (E.seasonOver() || !E.weeks[wi]) return '';
    if (!playsHere(p)) { var no = B.games(p); return no ? '<div class="hc-l">' + no + '</div>' : ''; }
    DP.nhl.sched[p.nt26].forEach(function (r) { sc[r[0]] = r; });
    var wk = function (i) {
      var w = E.weeks[i], h = '', n = 0; if (!w) return '';
      for (var d = w.d0; d < w.d0 + w.days; d++) {
        var r = sc[d], t = E.dateOfDay(d), o = r && d >= t0 ? DP.dayEase(p, d) : null, e = o === null || Math.abs(o - 1) < 0.03 ? '' : o > 1 ? 's' : 't'; if (r) n++;
        h += '<li class="' + [r ? (r[2] ? 'h' : 'a') : '', d < t0 ? 'past' : '', d === t0 ? 'now' : '', r && sc[d - 1] && d > w.d0 && (d - w.d0) % 7 ? 'bb' : ''].join(' ') + '"><small>' + wday(d) + '<span> ' + t.getUTCDate() + '</span></small>' + (r ? '<b><span>' + (r[2] ? 'vs' : '@') + '</span> ' + esc(r[1]) + '</b>' + (e ? '<em class="' + (e === 's' ? 'good' : 'bad') + '">' + (e === 's' ? '▲<span class="sr-only"> an easier game</span>' : '▼<span class="sr-only"> a harder game</span>') + '</em>' : '') : '<b class="faint" aria-label="no game">·</b>') + '</li>';
      }
      return B.lab(U.wk(w) + (i === lw ? ', the next lineup' : i === E.nowWeek() ? ', now' : ''), many(n, 'game')) + '<ol>' + h + '</ol>';
    };
    return '<section class="cp cp-wk">' + wk(wi) + wk(wi + 1) + '<p class="cp-key"><span><i class="k2"></i>at home</span><span><i class="ko"></i>away</span><span><b class="good">▲</b> easier</span><span><b class="bad">▼</b> harder</span></p></section>';
  }

  // ------------------------------------------------------------ against his position: a dot per category, from the worst to the best
  function dots(p) {
    var R = DP.catRank(p); if (!R) return ''; var n = R.by.length, over = R.by.filter(function (x) { return x.q >= 50; }).length;
    return sec('dots', DP.sy(0) + ', against ' + R.n + ' ' + DP.slotText(p), 'place', '<div class="dh" aria-hidden="true"><span class="t"><span>worst</span><span>middle</span><span>best</span></span></div><div class="db"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + R.by.map(function (x, i) { return x.q + ',' + (100 * (i + 0.5) / n).toFixed(2); }).join(' ') + '"/></svg><ul>' + R.by.map(function (x) {
      return '<li><span>' + esc(x.l) + '</span><b class="num">' + x.v + '</b><span class="t" aria-hidden="true"><i' + (x.q >= 50 ? ' class="k2"' : '') + ' style="left:' + x.q + '%"></i></span><small class="num">' + U.ord(x.at) + '</small></li>'; }).join('') + '</ul></div><p class="hc-p muted">Per game, ' + R.need + ' games or more. Better than the middle in ' + (over === n ? 'everything' : over + ' of ' + n) + '.</p>');
  }

  // ------------------------------------------------------------ his seasons in leagues, tournaments left out (NHL.com's lines, as on his page)
  // this season and the three before it: older ones come only once a player's page has been open (DP.withCareer), and a card is the same either way
  function seasons(p) { return (p.car || []).filter(function (s) { return s[0] >= (DP.E.Y0 - 3) * 1e4 && (s[1] === 'NHL' || (DP.E.nhleFactor(s[1]) !== null && !/WJC|Hlinka|Prospects|Olympic|Spengler|Champions/i.test(s[1]))); }).slice(-5).reverse(); }
  function careerTable(p, L) {   // two clubs in one season and league: each with its name, or the season seems to stand there twice
    L = L || seasons(p); if (!L.length) return ''; var two = function (s) { return L.filter(function (x) { return x[0] === s[0] && x[1] === s[1]; }).length > 1; };
    return '<table class="cl-t"><thead><tr><th>Season</th><th>League</th>' + (p.G ? ['GP', 'W', 'GAA', 'SV%'] : ['GP', 'G', 'A', 'P']).map(function (x) { return '<th class="num">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + L.map(function (s) {
      return '<tr><td class="nw">' + U.season(s[0]).slice(2) + '</td><td title="' + esc(s[2]) + '">' + esc(s[1]) + (two(s) ? ' <small class="muted">' + esc(String(s[2]).split(' ').pop()) + '</small>' : '') + '</td>' + (p.G ? [s[3], s[4], DP.catFmt('GAA', s[5]), DP.catFmt('SV%', s[6])] : [s[3], s[4], s[5], s[6]]).map(function (v) { return '<td class="num">' + v + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }

  // what the bars leave out: his games, points, 2G+A and ice time. Only beside bars: in his season's numbers they are there already
  function beside(p, S) {
    if (!S || p.G || !DP.catRank(p)) return ''; var y = p.ytd, at = {}, I = DP.iceOf && DP.iceOf(p); S.forEach(function (x) { at[x[0]] = x[1]; });
    return '<dl class="hc-4 cp-tot">' + cell('GP', at.GP) + (p.D ? cell('P a game', ((y[2] + y[3]) / y[0]).toFixed(2)) : cell('P', y[2] + y[3])) + cell('2G+A', at['2G+A']) + (I && I.toi ? cell('Ice time', DP.mmss(I.toi)) : '') + '</dl>';
  }
  // the seasons before this one, for who has no long list of bars: a goalie, a prospect
  function before(p) {
    if (DP.partDue && DP.partDue('more') || !p.G && DP.catRank(p)) return '';
    return sec('car', 'The seasons before', '', careerTable(p, seasons(p).filter(function (s) { return s[0] < DP.E.Y0 * 1e4; })));
  }

  // ------------------------------------------------------------ all the pieces
  var KIND = { h: 'Half a row', r: 'A line', f: 'A block' }, LIST = DP.CARD_PARTS = [
    ['team', 'Team', 'Whose he is', 'h', function (p) { return B.team(p); }],
    ['contract', 'Contract', 'What he costs, and until when', 'h', function (p) { return B.contract(p); }],
    ['dv', 'Dynasty value', 'All his seasons to come in one number, and his rank', 'h', function (p) { return B.dynasty(p); }],
    ['war', 'Season value', 'This season in one number, or how far a prospect is from graduating', 'h', function (p) { return B.season(p); }],
    ['worth', 'Worth in dollars', 'What our league pays for a season like his', 'h', worthIt],
    ['next', 'Next game', 'When, against whom, and how hard', 'h', next],
    ['hot', 'Hot or cold', 'His last 14 days against his projection', 'h', hot],
    ['draft', 'Drafted', 'His place in his NHL draft', 'h', drafted],
    ['season', 'Season numbers', 'Every category so far', 'f', function (p, C, S) { return B.numbers(p, S); }],
    ['tot', 'Beside the bars', 'What bars leave out: games, points, 2G+A, ice time', 'f', function (p, C, S) { return beside(p, S); }],
    ['bars', 'Bars', 'How many at his position he beats, a bar for each category', 'f', function (p, C, S, o) { return B.bars(p, o && o.parts.indexOf('tot') >= 0); }],
    ['dots', 'Worst to best', 'A dot for each category between the worst and the best at his position', 'f', dots],
    ['best', 'Best and weakest', 'His best categories and his weakest', 'r', best],
    ['form', 'Last 14 days', 'What he did in the last two weeks', 'r', function (p) { return B.form(p); }],
    ['now', 'Two weeks and season', 'The last 14 days beside his season, in small bars', 'f', lately],
    ['games', 'Next 7 days', 'His next games', 'r', function (p) { return B.games(p); }],
    ['week', 'Two-week calendar', 'At home, away, easier, harder', 'f', week],
    ['why', 'Why his value moved', 'One sentence', 'r', function (p, C) { return B.why(C); }],
    ['line', 'Value over time', 'His dynasty value since September', 'f', function (p, C, S, o) { return line(p, !!(o && o.faces)); }],
    ['cost', 'Cost against worth', 'A bargain, or overpaid, and by how much', 'f', cost],
    ['years', 'Contract, season by season', 'What he costs in each of seven seasons, and what he\'s worth', 'f', function (p, C, S, o) { return years(p, o && o.faces); }],
    ['terms', 'What happens after', 'When his contract ends, what comes then, what dropping him costs', 'r', terms],
    ['mine', 'For my team', 'Would he start for you, and where he helps', 'f', myTeam],
    ['place', 'His place on my team', 'Where he\'d rank at his position, season by season', 'f', places],
    ['career', 'His last seasons', 'This one and the three before it, in every league', 'f', function (p) { return DP.partDue && DP.partDue('more') ? '' : sec('car', 'His last seasons', '', careerTable(p)); }],
    ['past', 'The seasons before', 'For goalies and prospects: a skater\'s bars need the room', 'f', before],
    ['btns', 'Buttons', 'Full page, Compare, Watch, Trade', 'f', function (p, C) { return B.btns(C); }]
  ], PART = Object.create(null); LIST.forEach(function (x) { PART[x[0]] = x; }); DP.CARD_SIZES = KIND;

  // ------------------------------------------------------------ the faces: what isn't always in sight stands behind a few buttons, one above the other
  // in the same place, so the card stays as high as its longest face whichever one is in front
  var FACES = [['season', 'Season', 'season tot bars dots best career past'], ['contract', 'Contract', 'years terms cost'], ['lately', 'Lately', 'form now games week why line'], ['team', 'My team', 'mine place']], front = 'season', nth = 0;
  // (the one last looked at stays in front for the next player; a new visit starts with his season)
  function faced(p, F) {
    var L = FACES.filter(function (f) { return F[f[0]]; }), on = L.some(function (f) { return f[0] === front; }) ? front : (L[0] || [])[0], id = 'fc' + (++nth) + '-'; if (!L.length) return '';
    return (L.length > 1 ? '<div class="seg fcs-t" role="tablist" aria-label="' + esc(p.n) + '">' + L.map(function (f) { var y = f[0] === on; return '<button type="button" role="tab" id="' + id + f[0] + '" aria-controls="' + id + f[0] + '-p" aria-selected="' + y + '" tabindex="' + (y ? 0 : -1) + '"' + (y ? ' class="on"' : '') + ' data-face="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' : '') +
      '<div class="fcs">' + L.map(function (f) { return '<div class="fcs-p' + (f[0] === on ? ' on' : '') + '"' + (L.length > 1 ? ' role="tabpanel" id="' + id + f[0] + '-p" aria-labelledby="' + id + f[0] + '"' : '') + ' data-fp="' + f[0] + '">' + F[f[0]] + '</div>'; }).join('') + '</div>';
  }
  function turnTo(b) {
    var T = b.parentNode, k = b.dataset.face; if (b.getAttribute('aria-selected') === 'true') return; front = k;
    U.qsa('[data-face]', T).forEach(function (x) { var y = x === b; x.classList.toggle('on', y); x.setAttribute('aria-selected', String(y)); x.tabIndex = y ? 0 : -1; });
    U.qsa('.fcs-p', T.nextElementSibling).forEach(function (x) { x.classList.toggle('on', x.dataset.fp === k); });
  }
  // a click, or the arrow keys (app.js moves the keyboard along a row of tabs; here the face comes with it)
  ['click', 'focusin'].forEach(function (ev) { document.addEventListener(ev, function (e) { var b = e.target.closest && e.target.closest('[data-face]'); if (b) turnTo(b); }); });

  // ------------------------------------------------------------ the tops
  var TOPS = DP.CARD_TOPS = [
    ['club', 'Club colors', function (p) { return B.banner(p); }],
    ['stripes', 'Club stripes', stripes],
    ['big', 'Big picture', function (p) { return '<div class="co-big" style="' + B.club(p) + '"><div class="cl-pic">' + DP.headshot(p, 168) + '</div>' + nameTwo(p) + '<p>' + under(p) + '</p></div>'; }],
    ['slim', 'One slim line', slim],
    ['name', 'Name only', function (p) { return '<div class="co-name" style="' + B.club(p) + '"><h2>' + esc(p.n) + '</h2><p>' + under(p) + '</p></div>'; }]
  ];
  // his last name as large as there is room for it beside the picture: --n is the width of its longest word at a size of 1 (app.css divides by it).
  // One size for so many letters broke "Thompson" in two on a phone, and left room beside "Celebrini"
  var ink = null, wide = {};
  function ems(w) {
    if (wide[w]) return wide[w]; if (ink === null) { ink = document.createElement('canvas').getContext('2d') || false; if (ink) ink.font = '800 100px ' + getComputedStyle(document.body).fontFamily; }
    return (wide[w] = ink ? ink.measureText(w).width / 100 : w.length * 0.62);
  }
  function stripes(p) {
    var l = p.n.split(' ').slice(1).join(' ') || p.n, n = Math.max.apply(null, l.replace(/-/g, '- ').split(' ').map(ems));
    return '<div class="co-str" style="' + B.club(p) + ';--n:' + n.toFixed(2) + '"><div class="cl-pic">' + DP.headshot(p, 188) + '</div><div><p class="cl-c">' + esc(clubName(p)) + '</p>' + nameTwo(p) + '<p>' + esc([p.fd ? 'F and D' : cap(B.one[p.slot] || ''), p.age ? 'age\u00a0' + U.fmt(U.ageNow(p), 1) : ''].filter(Boolean).join(', ')) + '</p></div></div>';
  }
  function slim(p) { return '<div class="co-slim" style="' + B.club(p) + '"><div class="cl-pic">' + DP.headshot(p, 72) + '</div><h2>' + esc(p.n) + '</h2><p>' + under(p) + '</p></div>'; }

  // the pieces in their order: halves next to each other share a row, lines stand together. A piece with nothing to say about him leaves no hole
  // (mark: every piece says which one it is, for whoever puts a card together: pages-trycards.js). With faces the halves stay on top,
  // the rest goes behind its face, and the buttons stand under all of them
  var pin = function (t, k) { return t.replace(/^<\w+/, '$& data-pc="' + k + '"'); }, FACE = DP.CARD_FACE = {}; FACES.forEach(function (f) { f[2].split(' ').forEach(function (k) { FACE[k] = f; }); });
  function build(p, C, S, keys, mark, o) {
    if (o && o.faces && !o.in) {
      var q = { parts: keys, faces: true, in: true }, F = {}, of = function (t) { return build(p, C, S, keys.filter(function (k) { return PART[k] && t(k); }), mark, q); };
      FACES.forEach(function (f) { F[f[0]] = of(function (k) { return FACE[k] === f; }); });
      return of(function (k) { return PART[k][3] === 'h'; }) + faced(p, F) + of(function (k) { return k === 'btns'; });
    }
    var h = '', run = '', kind = '', shown = {}, all = (o && o.parts) || keys, flush = function () { if (run) h += kind === 'h' ? B.halves(run) : '<div class="hc-l">' + run + '</div>'; run = ''; };
    keys.forEach(function (k) {
      var x = PART[k], t; if (!x || shown[k]) return; shown[k] = 1; t = x[4](p, C, S, o) || '';
      if (!t && (k === 'bars' || k === 'dots') && all.indexOf('season') < 0 && !shown.season) { shown.season = 1; t = B.numbers(p, S); }   // (too few games for a comparison: his numbers)
      if (!t && k === 'years' && !p.gm && all.indexOf('cost') < 0) t = cost(p);   // (no contract: what he'd cost, and what he's worth)
      if (!t) return; if (mark) t = pin(t, k);
      if (x[3] === 'f') { flush(); kind = 'f'; h += t; } else { if (x[3] !== kind) flush(); kind = x[3]; run += t; }
    });
    flush(); return h;
  }
  function card(k, p, C, S, top, keys, o, mark) {
    return C.grab + '<div class="hc hc-' + k + (o && o.rows === 't' ? ' tight' : '') + (o && o.lines === false ? ' nolines' : '') + (o && o.faces ? ' faced' : '') + '">' + top + B.row('Injury', C.inj, 'inj') + build(p, C, S, keys, mark, o) + '<div class="hc-f">' + C.notes + '</div>' + C.set + '</div>';
  }

  // ------------------------------------------------------------ each person's own card
  // what one can start from: the hockey card, and others put together for one question each
  var STARTS = DP.CARD_STARTS = [
    ['hat', 'Hat trick', 'stripes', ['team', 'contract', 'dv', 'war', 'tot', 'bars', 'past', 'years', 'terms', 'form', 'games', 'line', 'why', 'btns'], 1],
    ['hockey', 'The hockey card', 'club', ['team', 'contract', 'dv', 'war', 'season', 'form', 'games', 'why', 'btns']],
    ['mix', 'With bars', 'club', ['team', 'contract', 'dv', 'war', 'bars', 'form', 'games', 'why', 'btns']],
    ['trade', 'For a trade', 'club', ['team', 'contract', 'mine', 'dv', 'worth', 'years', 'terms', 'btns']],
    ['week', 'For my lineup', 'slim', ['next', 'hot', 'week', 'form', 'season', 'btns']],
    ['trend', 'Who\'s going up', 'club', ['dv', 'hot', 'line', 'why', 'now', 'team', 'contract', 'btns']],
    ['short', 'Only the least', 'slim', ['team', 'contract', 'dv', 'next', 'btns']]
  ];
  // the value made safe: from this device, from another one (Settings), or undefined when it isn't a card
  DP.cardOwnClean = function (v) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.parts)) return undefined;
    var L = v.parts.filter(function (k, i, a) { return typeof k === 'string' && PART[k] && a.indexOf(k) === i; }); if (L.indexOf('btns') < 0) L.push('btns');   // (without the buttons there'd be no way on)
    var o = { v: 1, top: TOPS.some(function (t) { return t[0] === v.top; }) ? v.top : TOPS[0][0], rows: v.rows === 't' ? 't' : 'n', lines: v.lines !== false, parts: L }; if (v.faces) o.faces = true; return o;
  };
  DP.cardStart = function (k) { var s = STARTS.filter(function (x) { return x[0] === k; })[0] || STARTS[0], o = { v: 1, top: s[2], rows: 'n', lines: true, parts: s[3].slice() }; if (s[4]) o.faces = true; return o; };
  DP.cardOwn = function () { return DP.cardOwnClean(U.store.get('cardOwn', null)) || DP.cardStart('hat'); };
  DP.cardOwnHtml = function (p, o, mark, k) { var X = DP.cardKit(p); return card(k || 'own', p, X[0], X[1], TOPS.filter(function (t) { return t[0] === o.top; })[0][2](p), o.parts, o, mark); };
  DP.cardPiece = function (p, k) { var X = DP.cardKit(p); return '<div class="hc">' + (build(p, X[0], X[1], [k]) || '<p class="small muted">Nothing to say about ' + esc(p.n) + '.</p>') + '</div>'; };   // one of them, on its own
  DP.CARDS.own = function (p) { return DP.cardOwnHtml(p, DP.cardOwn()); };
  // the one everybody starts with: the pieces of F (the bars), B (the club's colors, the plain numbers) and the first "own card" (the large
  // picture, the contract season by season), behind three faces. It is a card out of pieces like any other, so everybody can change it
  DP.CARDS.hat = function (p) { return DP.cardOwnHtml(p, DP.cardStart('hat'), false, 'hat'); };

  // ------------------------------------------------------------ more looks, each made for one thing
  // the season in three numbers: [what they cover, [[name, number] x 3]]
  function three(p, S) {
    var y = p.ytd, c = S ? null : DP.clubNow(p), d = p.dr || [];
    if (S) return [many(y[0], 'game') + ' in ' + DP.sy(0), p.G ? [['Wins', y[1]], ['GAA', DP.catFmt('GAA', y[2])], ['Save %', DP.catFmt('SV%', y[3])]] : [['Goals', y[2]], ['Assists', y[3]], ['Points', y[2] + y[3]]]];
    if (c) return [many(c[3], 'game') + ' for ' + c[2] + ' (' + c[1] + ')', p.G ? [['Wins', c[4]], ['GAA', DP.catFmt('GAA', c[5])], ['Save %', DP.catFmt('SV%', c[6])]] : [['Goals', c[4]], ['Assists', c[5]], ['Points', c[6]]]];
    return ['No games in ' + DP.sy(0) + ' yet', [p.age ? ['Age', U.fmt(U.ageNow(p), 1)] : null, d[2] ? ['Drafted', U.ord(d[2])] : null, p.cgp || !p.cgps ? ['NHL games', p.cgp || 0] : null, ['Dynasty value', U.fmt(p.DV, 1)]].filter(Boolean).slice(0, 3)];
  }
  var dl = function (L, cls) { return '<dl class="' + cls + '">' + L.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>'; };

  // the trading card: a front like a printed one, and a back when it is turned over
  function back(p) {
    var R = DP.catRank(p); if (R) R = R.by.filter(function (x) { return x.q >= 50; }).sort(function (a, b) { return b.q - a.q; }).slice(0, 3);
    var d = p.dr || [], c = cap(B.one[p.slot] || ''), bio = [p.sh ? (p.G ? 'catches ' : 'shoots ') + { L: 'left', R: 'right' }[p.sh] : '', p.ht ? Math.floor(p.ht / 12) + '\'' + p.ht % 12 + '"' : '', p.wt ? p.wt + '\u00a0lb' : ''].filter(Boolean).join(', ');
    return '<div class="tcd-bh"><b>' + esc(p.n) + '</b><span>' + esc(clubName(p)) + '</span></div><div class="tcd-bb"><p>' + esc([c, p.age ? 'age ' + U.fmt(U.ageNow(p), 1) : '', bio].filter(Boolean).join(', ')) + '.' + (d[0] && d[2] ? ' Drafted ' + U.ord(d[2]) + ' in ' + d[0] + (d[3] ? ' by ' + esc(d[3]) : '') + '.' : '') + (p.cgp ? ' ' + many(p.cgp, 'NHL game') + '.' : '') + '</p>' + (careerTable(p) || '<p>No season on file.</p>') + (R ? '<p>' + (R.length ? 'Best at ' + R.map(function (x) { return '<b>' + esc(x.l) + '</b>'; }).join(', ') + ' this season.' : '') + '</p>' : '') + '</div><p class="tcd-z"><span>Dynasty Puck</span><span>' + DP.sy(0) + '</span></p>';
  }
  function tcard(p, S) {
    var T = three(p, S), late = !!(DP.partDue && DP.partDue('more')), l = p.n.length;   // (his height and career lines come a second after the first page)
    return '<div class="tcd" data-tcd="' + esc(p.id) + '" style="' + B.club(p) + '"><div class="tcd-in"><div class="tcd-f"><div class="tcd-w"><span class="tcd-c">' + esc(clubName(p)) + '</span><span class="tcd-p">' + esc(p.fd ? 'F/D' : p.pos) + '</span>' + DP.headshot(p, 224) + '</div><div class="tcd-n">' + nameTwo(p, l > 19 ? 'l' : '') + '</div>' +
      dl(T[1], 'tcd-3') + '<p class="tcd-r">' + esc(T[0]) + '</p><p class="tcd-r"><b>' + esc(rank(p)) + '</b> in dynasty value</p></div><div class="tcd-b"' + (late ? ' data-late="1"' : '') + ' inert>' + (late ? '' : back(p)) + '</div></div></div>' +
      '<button type="button" class="btn tcd-go" data-flip="1">' + ui.icon('swap') + '<span>Turn over</span></button>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-flip]'); if (!b) return;
    var T = b.previousElementSibling, k = U.qs('.tcd-b', T);
    var turn = function () {
      if (k.dataset.late) { k.innerHTML = back(DP.E.byId[T.dataset.tcd]); delete k.dataset.late; }
      var on = T.classList.toggle('on'); k.toggleAttribute('inert', !on); U.qs('.tcd-f', T).toggleAttribute('inert', on); b.lastElementChild.textContent = on ? 'Turn back' : 'Turn over'; U.say(on ? 'The back: ' + k.innerText : 'The front');
    };
    if (!(k.dataset.late && DP.waitParts && DP.waitParts(['more'], turn))) turn();
  });

  // the scoreboard: his season on dark plates, in both themes
  function board(p, S) {
    var T = three(p, S), g = nextGame(p), r = DP.dvRank(p), rest = S && !p.G ? S.filter(function (x) { return ['G', 'A', 'P', 'GP', 'Pt-D'].indexOf(x[0]) < 0; }) : [];
    return '<div class="sb" style="' + B.club(p) + '"><div class="sb-t"><div class="cl-pic">' + DP.headshot(p, 104) + '</div><div>' + nameTwo(p) + '<p>' + under(p) + '</p></div></div>' + dl(T[1], 'sb-3') + '<p class="sb-n">' + esc(T[0]) + (S && p.G ? ', ' + many(p.ytd[4], 'shutout') : '') + '</p>' + (rest.length ? dl(rest, 'sb-r') : '') +
      dl([['Value', U.fmt(p.DV, 1)], ['Rank', r ? U.ord(r.all) : '–'], g ? [(DP.outNow(p) ? 'Club, ' : 'Next, ') + wday(g[0]), (g[2] ? 'vs ' : '@ ') + esc(g[1])] : ['Age', p.age ? U.fmt(U.ageNow(p), 1) : '–']], 'sb-f') + '</div>';
  }

  // one glance: whose he is, and three facts
  function facts(p) {
    var r = DP.dvRank(p), n = lastSigned(p), g = nextGame(p), c = DP.clubNow(p), L = [r ? [U.ord(r.all), 'in dynasty value'] : [U.fmt(p.DV, 1), 'dynasty value']];
    L.push(!p.gm ? [U.usd(DP.E.RULES.minSalary), 'and up, to sign him'] : [p.ct === 'MNR' ? '$0' : U.sal(p.sal26), p.ct === 'MNR' ? (DP.E.graduation(p).status === 'graduated' ? 'until the summer' : 'until he graduates') : n > 0 ? 'to ' + DP.sy(n) : 'this season only']);
    L.push(g ? [(g[2] ? 'vs ' : '@ ') + g[1], (DP.outNow(p) ? 'his club\'s next, on ' : 'next, on ') + wday(g[0])] : c && !p.ytd ? [p.G ? c[4] + ' W' : c[6] + ' P', 'in ' + many(c[3], c[1] + ' game')] : ['–', 'no NHL game ahead']);
    return '<p class="cp-own">' + (p.gm ? U.teamChip(p.gm, { b: 1 }) + ' ' + ui.pill(p.ct) : '<b>' + (p.wv ? 'On waivers' : 'Free agent') + '</b>') + '</p><ul class="cp-3">' + L.map(function (x) { return '<li><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></li>'; }).join('') + '</ul>';
  }

  var X = DP.CARDS;
  X.card = function (p, C, S) { return card('card', p, C, S, tcard(p, S), ['team', 'contract', 'btns']); };
  X.deal = function (p, C, S) { return card('deal', p, C, S, B.banner(p), [p.r || p.gm ? '' : 'season', 'cost', 'team', 'contract', 'years', 'terms', 'dv', 'war', 'btns']); };
  X.team = function (p, C, S) { return card('team', p, C, S, slim(p), ['mine', DP.state.team && p.gm ? 'place' : 'season', 'team', 'contract', 'dv', 'next', 'btns']); };
  X.board = function (p, C, S) { return card('board', p, C, S, board(p, S), ['team', 'contract', 'form', 'btns']); };
  X.glance = function (p, C, S) {
    return C.grab + '<div class="hc hc-glance">' + slim(p) + B.row('Injury', C.inj, 'inj') + facts(p) + B.btns(C) + '<details class="fine cp-more"><summary>Season and notes</summary>' + build(p, C, S, ['season', 'form', 'games']) + '<div class="hc-f">' + C.notes + '</div></details>' + C.set + '</div>';
  };
})();
