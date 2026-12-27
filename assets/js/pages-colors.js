/* Dynasty Puck HQ - Team colors: a manager picks the team's color and designs its badge (shape, pattern, a second color, letters, a drawing or
   both: badge.js; most drawings: badge-art.js, which comes with this page), sees both where the site uses them, and copies the answer for the group chat; whoever keeps the site puts the answers together
   below and gets the lines for config/league.json.
   (The owner, 2026-12-24: "Not sure if we have clubs colors, I could send out a survey for people to decide team colors if they want".)
   Until then the fourteen colors are the site's own pick, and the badge is the square with the letters. An answer stays on the device
   ('teamcolor': {team: {c: color, c2: a backup, a: letters, b: the badge's code, or ''}}); nothing is sent. "Use it on my device" ('mybadge',
   U.tryBadge) puts the badge on every page of this device, until the settings have a badge for the team. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  // white letters stand on the color: 4.5 to 1 at least. Two colors nearer than SAME look alike on a badge, nearer than NEAR in a thin line
  // and a line in it has to show on a dark page (DIM to 1)
  var INK = 4.5, DIM = 1.8, SAME = 5, NEAR = 7, HEX = /#[0-9a-f]{6}\b/ig, KEY = 'teamcolor', FILE = 'https://github.com/gavinpastreich/dynasty-puck/edit/main/config/league.json';
  var P = function () { return window.PAINT; }, B = function () { return window.BADGE; };

  // a color made dark enough for white letters, no darker than that; the same hue
  function deep(c) {
    var x = P().polar(c), n = 0; while (P().contrast('#ffffff', c) < INK && n++ < 100) { x[0] -= 0.008; c = P().of(x[0], x[1], x[2]); } return c;
  }
  DP.teamInk = deep;
  // the plain colors on offer: twelve hues, each strong and dark, then three without one
  function plain() {
    var names = ['Red', 'Orange', 'Bronze', 'Olive', 'Green', 'Pine', 'Teal', 'Sky', 'Blue', 'Indigo', 'Purple', 'Magenta'], hue = [25, 45, 70, 105, 145, 165, 195, 230, 260, 282, 308, 345], out = [];
    hue.forEach(function (h, i) { out.push([names[i], deep(P().of(0.62, 0.2, h * Math.PI / 180))]); });
    hue.forEach(function (h, i) { out.push(['Dark ' + names[i].toLowerCase(), P().of(0.45, 0.13, h * Math.PI / 180)]); });
    return out.concat([['Black', '#101418'], ['Slate', '#475569'], ['Stone', '#6b6257']]);
  }
  // the 32 NHL clubs' first colors, dark enough for white letters; one of each
  function clubs() {
    var S = P().PRESETS, seen = {}; return Object.keys(S).filter(function (k) { return P().CLUB.test(k); }).map(function (k) { return [S[k][0], deep(S[k][1])]; }).filter(function (x) { if (seen[x[1]]) return false; seen[x[1]] = 1; return true; });
  }
  // the team whose color is nearest to c among cols {team: color}, itself left out: [team, how far]
  function nearest(c, me, cols) {
    return Object.keys(cols).filter(function (t) { return t !== me; }).map(function (t) { return [t, P().far(c, cols[t])]; }).sort(function (a, b) { return a[1] - b[1]; })[0] || ['', 99];
  }
  function today() { var o = {}; DP.E.teams.forEach(function (t) { o[t] = U.teamColor(t).toLowerCase(); }); return o; }
  // (what is kept is read as it should be, or not at all)
  function mine(t) { var x = U.store.get(KEY, {})[t] || {}, hex = function (c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : ''; }; return { c: hex(x.c), c2: hex(x.c2), a: typeof x.a === 'string' ? letters(x.a) : '', b: x.b === '' ? '' : B().read(x.b) ? x.b : null }; }
  function keep(t, v) { var a = U.store.get(KEY, {}); a[t] = v; if (!U.store.set(KEY, a)) U.notKept(); else if (DP.lookUi && DP.lookUi.now().scheme === 'team') DP.applyLook(); }   // ("Your team's colors" follows)
  function letters(s) { return String(s || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase(); }
  function badge(c, a, size, code) { var b = code && B().read(code); return b ? U.drawnBadge(b, size, a) : square(c, a, size); }
  function square(c, a, size) { return '<span class="tbadge' + (size ? ' ' + size : '') + '" style="--tc:' + c + '" aria-hidden="true">' + esc(a) + '</span>'; }

  // ---- the badge. Its code has both colors in it; one of them is always the team's color (v.c), and the other one is the badge's own
  var PLAIN = { s: 'square', p: 'plain', d: '#ffffff', w: 0, y: '', r: 0 };   // the square with white letters: no code, the site draws it as it always has
  // what is picked, from a code: s shape, p pattern, d the second color, w: 1 = the two change places, y the drawing ('' = the letters), r: 1 = the letters
  // on a ribbon below the drawing
  function parse(code, c) { var b = B().read(code); if (!b) return Object.assign({}, PLAIN); var w = b.a !== c && b.b === c ? 1 : 0; return { s: b.s, p: b.p, d: w ? b.a : b.b, w: w, y: b.y, r: b.y && b.l ? 1 : 0 }; }
  function build(o, c, a) { return Object.keys(PLAIN).every(function (k) { return o[k] === PLAIN[k]; }) ? '' : B().code({ s: o.s, p: o.p, a: o.w ? o.d : c, b: o.w ? c : o.d, l: o.y && !o.r ? '' : a, y: o.y }); }
  // a badge whose team gets another color than it asked for: the same badge in that one
  function recolor(code, from, to) {
    var b = B().read(code); if (!b) return ''; if (b.a !== to && b.b !== to) { if (b.b === from) b.b = to; else b.a = to; }
    if (P().far(b.a, b.b) < NEAR) b[b.a === to ? 'b' : 'a'] = '#ffffff'; return B().code(b);
  }
  // every team's badge as it is now, the plain square too, to compare them
  function asBadge(t, cols) { return B().read(U.badgeCode(t)) || { s: 'square', p: 'plain', a: cols[t], b: '#ffffff', l: U.teamAbbr(t), y: '' }; }
  // light colors for the second one
  var LIGHT = [['White', '#ffffff'], ['Cream', '#f4e9c8'], ['Ice', '#cfe8f7'], ['Silver', '#b9c3cf'], ['Gold', '#f2b632'], ['Yellow', '#ffe45c'], ['Light orange', '#ff9d4d'], ['Coral', '#ff8f80'], ['Pink', '#ffb3d6'], ['Lavender', '#cfc0ff'], ['Light blue', '#8fc8ff'], ['Mint', '#a6f0df'], ['Lime', '#c8e86b'], ['Copper', '#d19a6a']];
  // the name of the nearest color that has one
  function named(c) { return LIGHT.concat(plain(), [['Navy', '#14213d'], ['Navy', '#0b2a5c'], ['Navy', '#2f4a80'], ['Brown', '#5c4030'], ['Dark gray', '#33363d']]).map(function (x) { return [P().far(c, x[1]), x[0]]; }).sort(function (a, b) { return a[0] - b[0]; })[0][1].toLowerCase(); }
  function nameOf(list, k) { return (list.filter(function (x) { return x[0] === k; })[0] || ['', ''])[1]; }
  function words(code) {
    var b = B().read(code); if (!b) return ''; var free = b.s === 'free', n = nameOf(B().SYMBOLS, b.y);
    return nameOf(B().SHAPES, b.s) + ', ' + (b.p === 'plain' || (free && b.p !== 'ring') ? '' : (free ? 'double outline' : nameOf(B().PATTERNS, b.p).toLowerCase()) + ', ') + named(b.a) + ' and ' + named(b.b) + ', ' + (b.y ? n.charAt(0).toLowerCase() + n.slice(1) + (b.l ? ' with ' + b.l + ' on a ribbon' : '') : 'letters ' + b.l);
  }
  // a dozen to start from: a team's letters go where there is no drawing. The first color carries white letters in all of them
  var READY = ['shield-ring-2f4a80-d5deeb-swords', 'crest-stripe-9a4d00-ffe2b0-', 'circle-ring-2f6b1a-f4f1de-paws', 'hexagon-checks-14613a-ffd54a-', 'square-sash-c23b12-ffd54a-', 'banner-stripe-1450a3-ffffff-',
    'puck-plain-0f5e73-bfeaf2-', 'circle-chevron-5a37a8-ffd54a-', 'diamond-ring-8c1f2f-f4e9c8-star', 'shield-half-4a4a55-f0b27a-bear', 'crest-plain-0b6b6b-a6f0df-wave', 'hexagon-chevron-a61e74-ffd1ea-',
    'sweater-stripe-b3122a-ffffff-', 'free-ring-6b4a00-ffe45c-eagle', 'seal-rays-1d4e89-ffe45c-', 'free-plain-17603a-ffd54a-dragon-', 'rink-hoops-4b3aa0-cfc0ff-', 'free-plain-0b4fa8-ffffff-stickpuck-'];
  // The drawings that go with a team's name (the words in badge-art.js, and these for the ones of badge.js), the best first; a name with none of
  // them gets some of these, other ones for each team
  var WORDS = { sticks: 'hockey hc stick', mask: 'goalie', crown: 'king queen royal', clover: 'luck irish clover', bear: 'bear cub', wildcat: 'cat lynx panther', bull: 'bull', paws: 'wag dog cat paw', swords: 'musketeer sword', star: 'star', flame: 'flame fire', bolt: 'bolt lightning thunder', anchor: 'anchor navy', peaks: 'mountain peak rock', wave: 'wave sea ocean' };
  var ANY = 'wolf eagle dragon shark viking tiger hornet spartan rams snake hammer raven griffin lion storm trident horse axes comet octopus samurai scorpion rocket buffalo falcon tornado boar goat'.split(' ');
  function fitting(t) {
    var name = U.teamName(t).toLowerCase(), A = window.BADGE_ART || {}, L = [], hit = function (w) { return w.split(' ').some(function (x) { return x && name.indexOf(x) >= 0; }); };
    Object.keys(A).forEach(function (k) { if (hit(A[k][3])) L.push(k); }); Object.keys(WORDS).forEach(function (k) { if (hit(WORDS[k])) L.push(k); }); return L;
  }
  // twelve badges for one team: its drawings, its letters, its color of today and a few others that nobody has
  function ideas(t, cols) {
    var L = fitting(t), n = L.length, i = DP.E.teams.indexOf(t), a = cols[t], ab = U.teamAbbr(t), at = function (k) { return n ? L[k % n] : ANY[(i * 5 + k) % ANY.length]; };
    var light = ['#ffffff', '#ffd54a', '#f4e9c8', '#bfeaf2', '#ffd1ea'].filter(function (c) { return B().sure(c, a); }), two = function (k) { return a.slice(1) + '-' + (light[k % (light.length || 1)] || '#ffffff').slice(1); };
    var pairs = PAIRS.filter(function (p) { return nearest('#' + p.slice(0, 6), t, cols)[1] >= NEAR; }), p = function (k) { return pairs.length ? pairs[(i * 3 + k * 5) % pairs.length] : two(k); };
    return ['free-plain-' + two(0) + '-' + at(0), 'shield-plain-' + two(1) + '-' + at(1) + '-' + ab, 'sweater-stripe-' + two(0) + '-' + ab, 'seal-ring-' + p(0) + '-' + at(2), 'free-plain-' + p(1) + '-' + at(n > 1 ? 1 : 3) + '-' + ab, 'crest-stripe-' + two(2) + '-' + at(n > 2 ? 2 : 0), 'puck-plain-' + p(2) + '-' + at(n > 1 ? 1 : 4), 'rink-hoops-' + two(1) + '-' + ab,
      'circle-rays-' + p(3) + '-' + at(n > 3 ? 3 : 0) + '-' + ab, 'free-ring-' + p(4) + '-' + at(n > 4 ? 4 : n > 1 ? 1 : 5), 'banner-half-' + p(5) + '-' + at(n > 5 ? 5 : n > 2 ? 2 : 6), 'free-ring-' + two(1) + '-' + ab];
  }
  // two colors that go together, dark first
  var PAIRS = ['2f4a80-d5deeb', '2b4f8c-f2b632', '1450a3-ffffff', '1d4e89-ffe45c', '0f5e73-bfeaf2', '0b6b6b-a6f0df', '14613a-ffd54a', '2f6b1a-f4e9c8', '17603a-ff9d4d', '5a6410-f4e9c8', '6b4a00-ffe45c', '9a4d00-ffe2b0', 'c23b12-ffd54a', 'b3122a-ffffff', '8c1f2f-f4e9c8', '8f2a50-ffb3d6', 'a61e74-ffd1ea', '7a2ea0-cfc0ff', '5a37a8-ffd54a', '4b3aa0-8fc8ff', '4a4a55-ff9d4d', '4b4f5c-c8e86b', '475569-ffe45c', '5c4030-d19a6a', 'a3410f-101418', '0b4fa8-ff9d4d'];
  function surprise(t, a, cols, was) {
    var one = function (L) { return L[Math.floor(Math.random() * L.length)]; }, free = PAIRS.filter(function (p) { return was.indexOf(p) < 0 && nearest('#' + p.slice(0, 6), t, cols)[1] >= NEAR; });
    var r = Math.random(), y = Math.random() < 0.5 && fitting(t).length ? one(fitting(t)) : one(B().SYMBOLS)[0]; return [one(B().SHAPES)[0], one(B().PATTERNS)[0], one(free.length ? free : PAIRS), r < 0.4 ? y : r < 0.7 ? y + '-' + a : a].join('-');
  }

  // one line for the chat; what `read` below understands again
  function answer(t, v) { return 'Team color, ' + U.teamName(t) + ': ' + v.c + (v.c2 ? ', or ' + v.c2 : '') + ', letters ' + v.a + (v.b ? ', badge ' + v.b : ''); }
  DP.askColors = function () { return 'Pick your team\'s color for the site, and design its badge: ' + location.href.replace(/#.*/, '') + '#/team-colors\nTap a color, a shape, a pattern, letters or a drawing, and a backup color in case somebody else has yours. Then tap "Copy my answer" and paste it here. No answer: your team keeps the square with its letters, in a color the site picks.'; };
  // the answers in a pasted chat: [{t, c, c2, a}], the first to answer first; a later one of the same team counts instead
  DP.readColors = function (text) {
    // line by line, a name from there to the next team's name: a chat pasted as one long line gave a team the next one's color as its second choice.
    // The longest name first: "Cake Eaters II" is no answer of a team called Cake Eaters. A phone's curly apostrophe is an apostrophe
    var by = {}, L = DP.E.teams.map(function (t) { var n = U.teamName(t).replace(/[\u2018\u2019]/g, "'").toLowerCase(); by[n] = t; return n; }).sort(function (a, b) { return b.length - a.length; }), last = {}, n = 0;
    var re = new RegExp(L.map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'ig');
    String(text || '').replace(/[\u2018\u2019]/g, "'").split(/[\r\n\u2028\u2029]+/).forEach(function (line) {
      var at = [], m; re.lastIndex = 0; while ((m = re.exec(line)) && m[0]) at.push([by[m[0].toLowerCase()], m.index, m.index + m[0].length]);
      // (a name in a sentence of its own is no answer: a color has to follow)
      at.forEach(function (x, i) {
        var s = line.slice(x[2], i + 1 < at.length ? at[i + 1][1] : line.length), c = (s.match(HEX) || []).map(function (h) { return h.toLowerCase(); }), a = /letters\s+([A-Za-z0-9]{1,3})\b/i.exec(s), b = B().read((/badge\s+([a-z0-9-]+)/i.exec(s) || [])[1]);
        if (c.length && x[0]) last[x[0]] = { t: x[0], i: n++, c: c[0], c2: c[1] && c[1] !== c[0] ? c[1] : '', a: a ? a[1].toUpperCase() : '', b: b ? B().code(b) : '' };
      });
    });
    return Object.keys(last).map(function (t) { return last[t]; }).sort(function (a, b) { return a.i - b.i; });
  };
  // who gets what: in the order of the answers, the first choice unless it looks like one already given, then the second; teams without an answer keep
  // today's. {color: {team: hex}, abbr, badge: {team: code, or ''}, note: {team: why}, clash: [[team, team]]}: too much alike, the color or the badge
  DP.sortColors = function (list) {
    var col = {}, ab = {}, bg = {}, note = {}, now = today(), clash = [];
    list.forEach(function (x) {
      var free = function (c) { return c && nearest(c, x.t, col)[1] >= SAME; }, c = deep(x.c), d = x.c2 && deep(x.c2);
      if (free(c)) col[x.t] = c; else if (free(d)) { col[x.t] = d; note[x.t] = 'the backup color: the first looks like ' + U.poss(U.teamName(nearest(c, x.t, col)[0])); } else { col[x.t] = c; note[x.t] = 'looks like ' + U.poss(U.teamName(nearest(c, x.t, col)[0])) + ', who answered first'; }
      if (col[x.t] !== x.c && col[x.t] !== x.c2) note[x.t] = (note[x.t] ? note[x.t] + '; ' : '') + 'a little darker, for the white letters';
      ab[x.t] = x.a || U.teamAbbr(x.t); bg[x.t] = x.b ? recolor(x.b, x.c, col[x.t]) : '';
    });
    // (no answer: today's color, unless it looks like one taken by now; then the plain color furthest from all of them)
    var pool = plain().map(function (x) { return x[1]; }), rest = DP.E.teams.filter(function (t) { return !col[t]; }); rest.forEach(function (t) { ab[t] = U.teamAbbr(t); if (nearest(now[t], t, col)[1] >= SAME) col[t] = now[t]; });
    rest.forEach(function (t) {
      if (col[t]) return; var n = nearest(now[t], t, col)[0], best = pool.map(function (c) { return [nearest(c, t, col)[1], c]; }).sort(function (a, b) { return b[0] - a[0]; })[0];
      col[t] = best[1]; note[t] = 'no answer, and today\'s looks like ' + U.poss(U.teamName(n)) + ': a free color instead';
    });
    rest.forEach(function (t) { bg[t] = recolor(U.badgeCode(t), now[t], col[t]); });
    DP.E.teams.forEach(function (t, i) { DP.E.teams.slice(i + 1).forEach(function (u) { var x = B().read(bg[t]), y = B().read(bg[u]); if (P().far(col[t], col[u]) < SAME || (x && y && B().apart(x, y) < SAME)) clash.push([t, u]); }); });
    return { color: col, abbr: ab, badge: bg, note: note, clash: clash };
  };
  // the lines for the settings file, as they stand there
  DP.colorLines = function (R) {
    var g = {}; (DP.meta.gms || []).forEach(function (x) { g[x.code] = x; });
    return '"teams": [\n' + (DP.meta.gms || []).map(function (x) { var b = (R.badge || {})[x.code]; return '    ' + JSON.stringify(Object.assign({ code: x.code, name: x.name, color: R.color[x.code] || x.color, abbr: R.abbr[x.code] || x.abbr }, b ? { badge: b } : {})).replace(/":/g, '": ').replace(/,"/g, ', "'); }).join(',\n') + '\n  ]';
  };

  // where the site shows a team's color and badge, on dark and on light: large, in a line of text, in the standings, on a matchup's card and its
  // bar, a line among the others
  function sample(t, v, cols) {
    var E = DP.E, H = E.history(), W = (H.weeks || []).filter(function (w) { return w.ap && w.games && w.games.length; }), others = E.teams.filter(function (u) { return u !== t; }), opp = others[0], g = (DP.meta.h2h || []).filter(function (x) { return x[1] === t || x[2] === t; }).slice(-1)[0]; if (g) opp = g[1] === t ? g[2] : g[1];
    var run = {}; E.teams.forEach(function (u) { var s = 0; run[u] = W.map(function (w) { return (s += w.ap[u][0]); }); });
    var n = (run[t] || []).length, near = others.slice().sort(function (a, b) { return Math.abs((run[a][n - 1] || 0) - run[t][n - 1]) - Math.abs((run[b][n - 1] || 0) - run[t][n - 1]); }).slice(0, 3);
    var mean = n ? run[t].map(function (x, i) { return E.sum(E.teams.map(function (u) { return run[u][i]; })) / E.teams.length; }) : [], X = 260, Y = 96, top = n ? Math.max.apply(null, E.teams.map(function (u) { return Math.max.apply(null, run[u].map(function (x, i) { return Math.abs(x - mean[i]); })); })) : 1;
    var path = function (u, c, w) { return '<path d="' + run[u].map(function (x, i) { return (i ? 'L' : 'M') + (4 + i / Math.max(1, n - 1) * (X - 8)).toFixed(1) + ',' + (Y / 2 - (x - mean[i]) / (top || 1) * (Y / 2 - 6)).toFixed(1); }).join('') + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"/>'; };
    var bdg = function (u, size) { return u === t ? badge(v.c, v.a, size, v.b) : U.teamBadge(u, size); }, who = function (u) { return bdg(u, 'sm') + ' ' + esc(U.teamName(u)); };
    // the standings around the team, and its last matchup: what is on file (H.wl, the last finished week)
    var wl = H.wl || {}, pts = function (u) { return wl[u] ? wl[u].W + wl[u].T / 2 : 0; }, rank = E.teams.slice().sort(function (a, b) { return pts(b) - pts(a); }), at = Math.max(0, Math.min(rank.length - 4, rank.indexOf(t) - 1)), lw = W[n - 1], lg = lw && lw.games.filter(function (x) { return x.a === t || x.b === t; })[0];
    var side = function (u, x, y) { return '<span class="mt' + (x.W > y.W ? ' lead' : '') + '">' + bdg(u, 'sm') + '<span class="tn">' + esc(U.teamName(u)) + '</span><b class="num">' + x.W + '</b></span>'; };
    var one = function (th, name) {
      return '<div class="tcl-s" data-theme="' + th + '"><div class="tcl-g">' + name + '</div><div class="tcl-h">' + bdg(t, 'tcl-xl') + '<b>' + esc(U.teamName(t)) + '</b></div>' +
        (lg ? '<p class="tcl-tx">In week ' + lw.n + ' ' + who(t) + ' played ' + who(lg.a === t ? lg.b : lg.a) + '.</p>' : '') +
        (n ? '<div class="tcl-row">' + rank.slice(at, at + 4).map(function (u, i) { return '<span' + (u === t ? ' class="on"' : '') + '><i class="num">' + (at + i + 1) + '</i>' + bdg(u, 'sm') + '<span class="tn">' + esc(U.teamName(u)) + '</span><span class="num">' + wl[u].W + '-' + wl[u].L + '-' + wl[u].T + '</span></span>'; }).join('') + '</div>' : '') +
        (lg ? '<div class="mg">' + side(lg.a, lg.sa, lg.sb) + side(lg.b, lg.sb, lg.sa) + '<span class="mp small muted">Week ' + lw.n + ', final</span></div>' : '') +
        '<div class="tcl-bar" role="img" aria-label="A matchup in both teams\' colors"><span style="background:' + v.c + ';width:56%">' + esc(v.a) + '</span><span style="background:' + cols[opp] + '">' + esc(U.teamAbbr(opp)) + '</span></div>' +
        (n > 1 ? '<svg viewBox="0 0 ' + X + ' ' + Y + '" role="img" aria-label="A line chart in the teams\' colors">' + others.filter(function (u) { return near.indexOf(u) < 0; }).map(function (u) { return path(u, 'currentColor', 0.4); }).join('') + near.map(function (u) { return path(u, cols[u], 2); }).join('') + path(t, v.c, 3) + '</svg>' : '') + '</div>';
    };
    return '<div class="tcl-both">' + one('dark', 'Dark') + one('light', 'Light') + '</div>' + (n > 1 ? '<p class="small muted">The numbers are real: each team\'s category record so far, its last matchup, and in the chart its category wins against everybody after each week, over or under the league\'s average.</p>' : '');
  }

  // which part of the choices is open, and what was picked before (a press on Undo goes back one step), as long as the page is
  var part = 'color', before = {};
  DP.pages['team-colors'] = {
    title: 'Team colors',
    render: function (el, h) {
      var E = DP.E, q = h.q, t = E.rosters[h.arg] ? h.arg : DP.state.team || E.teams[0], cols = today(), own = mine(t), had = U.badgeCode(t);
      var v = { c: own.c || cols[t], c2: own.c2 || '', a: own.a || U.teamAbbr(t) }, slot = q.two ? 'c2' : 'c', past = before[t] = before[t] || [];
      v.b = own.b === null ? had : own.b;
      // a badge that came with a link is shown, and kept with the next change (Undo goes back to one's own)
      var sent = q.badge && B().read(q.badge), linked = '';
      if (sent) { linked = B().code(sent); if (linked !== v.b) { past.push(JSON.stringify(v)); v.c = [sent.a, sent.b].filter(function (c) { return P().contrast('#ffffff', c) >= INK; })[0] || deep(sent.a); v.b = linked; if (sent.l) v.a = sent.l; } }
      var close = function (c) { return nearest(c, t, cols); };
      var bad = function (x) { return '<li>' + ui.icon('alert') + '<span>' + x + '</span></li>'; };
      var warn = function (c, what) {
        var n = close(c), h = P().contrast('#ffffff', c), out = [];
        if (h < INK) out.push(what + ' is light: the white letters are hard to read on it. <button type="button" class="btn sm" data-deep>Make it a little darker</button>');
        if (P().contrast('#161b22', c) < DIM) out.push(what + ' is very dark: on a dark page its line in a chart is hard to see.');
        var who = U.teamBadge(n[0], 'sm') + ' ' + esc(U.poss(U.teamName(n[0]))) + ' today';
        if (n[1] < NEAR && c === cols[t]) out.push('Your color today ' + (n[1] < SAME ? 'looks like ' : 'is close to ') + who.replace(/ today$/, '') + ': easy to mix up in a chart. A good reason to pick another one.');
        else if (n[1] < NEAR) out.push(what + (n[1] < 1 ? ' is ' + who : n[1] < SAME ? ' looks like ' + who : ' is close to ' + who + ': easy to mix up in a chart') + '. Teams can change, so pick it if you want it, with a backup color.');
        return out.map(bad).join('');
      };
      // the badge: too much like another team's (one the lines above don't name already), or its two colors too much alike
      var warnB = function () {
        var b = B().read(v.b), out = []; if (!b) return '';
        var n = E.teams.filter(function (u) { return u !== t; }).map(function (u) { return [u, B().apart(b, asBadge(u, cols))]; }).sort(function (x, y) { return x[1] - y[1]; })[0];
        if (n && n[1] < NEAR && close(v.c)[1] >= NEAR) out.push('Your badge looks a lot like ' + U.teamBadge(n[0], 'sm') + ' ' + esc(U.poss(U.teamName(n[0]))) + '. Another shape or second color helps.');
        if (P().far(b.a, b.b) < 12) out.push('The badge\'s two colors are close to each other: the ' + (b.p === 'plain' ? 'second one' : 'pattern') + ' hardly shows.');
        return out.map(bad).join('');
      };
      var sw = function (x) {
        var n = close(x[1]), on = (slot === 'd' ? parse(v.b, v.c).d : v[slot]) === x[1], tk = slot !== 'd' && n[1] < SAME, ink = P().contrast('#ffffff', x[1]) >= 3 ? '' : ';color:#101418';
        return '<button type="button" class="tcl-c' + (on ? ' on' : '') + '" data-c="' + x[1] + '" aria-pressed="' + on + '" style="background:' + x[1] + ink + '" title="' + esc(x[0] + (tk ? ', like ' + U.poss(U.teamName(n[0])) + ' today' : '')) + '"><span class="sr-only">' + esc(x[0]) + (tk ? ', like ' + esc(U.poss(U.teamName(n[0]))) + ' today' : '') + '</span>' + (on ? ui.icon('tick') : tk ? '<span aria-hidden="true">' + esc(U.teamAbbr(n[0])) + '</span>' : '') + '</button>';
      };
      var swatches = function (name, list) { return '<p class="lab tcl-hd">' + name + '</p><div class="tcl-cs" role="group" aria-label="' + name + '">' + list.map(sw).join('') + '</div>'; };
      // a choice as the badge would be with it; its name under it, or only said (the drawings)
      var tile = function (k, val, name, on, code, quiet) { return '<button type="button" class="tcl-t' + (on ? ' on' : '') + '" data-' + k + '="' + val + '" aria-pressed="' + on + '" title="' + esc(name) + '">' + badge(v.c, v.a, 'tcl-md', code) + '<span class="' + (quiet ? 'sr-only' : 'n') + '">' + esc(name) + '</span></button>'; };
      var PART = {
        color: function () {
          var c = slot === 'd' ? parse(v.b, v.c).d : v[slot] || v.c;
          return '<div class="seg tcl-slot" role="group" aria-label="Which color">' + [['c', 'Team color', v.c], ['d', 'Second color', parse(v.b, v.c).d], ['c2', 'Backup', v.c2]].map(function (x) { return '<button type="button" data-slot="' + x[0] + '" class="' + (slot === x[0] ? 'on' : '') + '" aria-pressed="' + (slot === x[0]) + '">' + (x[2] ? '<span class="tcl-dot" style="background:' + x[2] + '"></span>' : '') + x[1] + '</button>'; }).join('') + '</div>' +
            '<p class="small muted tcl-say">' + { c: 'For the badge, the charts and the matchups. Letters in a square: that team\'s color looks like it today.', d: 'For the badge only: the letters or the pattern.', c2: 'Your team gets this one if somebody else answered first with a color like yours.' }[slot] + '</p>' +
            (slot === 'd' ? swatches('Light colors', LIGHT) : '') + swatches('Plain colors', plain()) + (slot === 'd' ? '' : swatches('NHL clubs', clubs())) +
            '<div class="controls u-mts"><label class="cpick" id="tc-pickown"><input type="color" id="tc-own" value="' + c + '">Any other color</label><code>' + c + '</code>' + (slot === 'c2' && v.c2 ? '<button type="button" class="btn sm" data-no2>No backup</button>' : '') + (slot === 'd' && v.b ? '<button type="button" class="btn sm" data-swap>' + ui.icon('swap') + 'Swap the two colors</button>' : '') + '</div>';
        },
        shape: function () { var o = parse(v.b, v.c); return '<div class="tcl-ts" role="group" aria-label="Shape">' + B().SHAPES.map(function (x) { return tile('shape', x[0], x[1], o.s === x[0], build(Object.assign({}, o, { s: x[0] }), v.c, v.a)); }).join('') + '</div>'; },
        pattern: function () {
          var o = parse(v.b, v.c), b = B().read(v.b), free = o.s === 'free'; return (free ? '<p class="small muted">Without a frame there is no room for a pattern. "Ring" gives the drawing or the letters a second outline.</p>' : '') + '<div class="tcl-ts" role="group" aria-label="Pattern">' + B().PATTERNS.filter(function (x) { return !free || /^(plain|ring)$/.test(x[0]) || x[0] === o.p; }).map(function (x) { return tile('pattern', x[0], x[1], o.p === x[0], build(Object.assign({}, o, { p: x[0] }), v.c, v.a)); }).join('') + '</div>' +
            (b && b.p !== 'plain' && !B().parts(b, true).pattern ? '<p class="small muted">In a table the badge is too small for this pattern behind the ' + (b.y ? 'drawing' : 'letters') + ', so it is left out there.</p>' : '');
        },
        mark: function () {
          var o = parse(v.b, v.c); return '<div class="controls"><label>Letters <input id="tc-a" type="text" maxlength="3" size="4" autocomplete="off" autocapitalize="characters" value="' + esc(v.a) + '"></label></div><p class="small muted">One to three letters or numbers. In narrow tables they stand for your team, also when the badge has a drawing.</p>' + (o.y ? '<div class="controls"><button type="button" class="btn sm" data-ribbon="' + (o.r ? 0 : 1) + '">' + (o.r ? 'Take the letters off the badge' : 'Put them on a ribbon below the drawing') + '</button><button type="button" class="btn sm" data-sym="">Letters instead of the drawing</button></div>' : '');
        },
        draw: function () {
          var o = parse(v.b, v.c), S = B().SYMBOLS, L = fitting(t), one = function (x) { return tile('sym', x[0], x[1], o.y === x[0], build(Object.assign({}, o, { y: x[0], r: 0 }), v.c, v.a), 1); };
          var group = function (name, list) { return list.length ? '<p class="lab tcl-hd">' + esc(name) + '</p><div class="tcl-ts tcl-t5" role="group" aria-label="' + esc(name) + '">' + list.map(one).join('') + '</div>' : ''; }, rest = S.filter(function (x) { return L.indexOf(x[0]) < 0; });
          var by = rest.map(function (x) { return x[2] || ''; }).filter(function (g, i, G) { return G.indexOf(g) === i; });
          return '<label class="tcl-dev"><input type="checkbox" id="tc-rib"' + (o.r ? ' checked' : '') + (o.y ? '' : ' disabled') + '><span><b>With the letters ' + esc(v.a) + ' on a ribbon</b><span class="small muted">' + (o.y ? 'On the large badge. In a table it is the drawing alone.' : 'Once there is a drawing.') + '</span></span></label>' +
            group('For ' + U.teamName(t), [['', 'No drawing, your letters']].concat(L.map(function (k) { return S.filter(function (x) { return x[0] === k; })[0]; }).filter(Boolean))) + by.map(function (g) { return group(g || 'Simple ones', rest.filter(function (x) { return (x[2] || '') === g; })); }).join('') +
            '<p class="small muted">Most drawings: Lorc, Delapouite, Skoll, Caro Asercion and others, <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, with outlines and colors added.</p>';
        }
      };
      var fits = function (code) { return code + (/-$/.test(code) ? v.a : ''); }, IDEAS = ideas(t, cols), SETS = IDEAS.concat(READY);
      var row = function (name, list, from) {
        return '<p class="lab tcl-hd">' + esc(name) + '</p><div class="tcl-rs" role="group" aria-label="' + esc(name) + '">' + list.map(function (x, i) { var k = fits(x); return '<button type="button" class="tcl-t' + (v.b === k ? ' on' : '') + '" data-ready="' + (from + i) + '" aria-pressed="' + (v.b === k) + '" title="' + esc(words(k)) + '">' + badge('', v.a, 'tcl-md', k) + '<span class="sr-only">' + esc(words(k)) + '</span></button>'; }).join('') + '</div>';
      };
      var draw = function () {
        var w = warn(v.c, 'Your color') + (v.c2 ? warn(v.c2, 'Your backup color').replace('data-deep', 'data-deep="2"') : '') + warnB(), dev = U.tryBadge(), onDev = !!(dev && dev.t === t && v.b && dev.b === v.b);
        el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('team-colors') + '</h1><p class="sub"><b>Team colors.</b> Pick your team\'s color and design its badge. Today\'s fourteen colors were the site\'s own pick.</p></div>' +
          '<div class="tcl"><div class="card tcl-pick"><div class="controls"><label>Team <select id="tc-t">' + E.teams.slice().sort(function (a, b) { return U.teamName(a).toLowerCase() < U.teamName(b).toLowerCase() ? -1 : 1; }).map(function (x) { return '<option value="' + esc(x) + '"' + (x === t ? ' selected' : '') + '>' + esc(U.teamName(x)) + '</option>'; }).join('') + '</select></label></div>' +
          '<div class="tcl-now">' + badge(v.c, v.a, 'tcl-xl', v.b) + '<div class="tcl-nt"><b>' + esc(U.teamName(t)) + '</b><span class="small muted">' + esc(words(v.b) || 'Square with its letters, as today') + '</span></div><div class="tcl-nb"><button type="button" class="btn sm" data-undo' + (past.length ? '' : ' disabled') + '>Undo</button><button type="button" class="btn sm" data-dice>' + ui.icon('dice') + 'Surprise me</button></div></div>' +
          row('Made for ' + U.teamName(t), IDEAS, 0) + row('Or start from one of these', READY, IDEAS.length) +
          '<div class="seg tcl-parts" role="group" aria-label="What to change">' + [['color', 'Colors'], ['shape', 'Shape'], ['pattern', 'Pattern'], ['mark', 'Letters'], ['draw', 'Drawing']].map(function (x) { return '<button type="button" data-part="' + x[0] + '" class="' + (part === x[0] ? 'on' : '') + '" aria-pressed="' + (part === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div><div class="tcl-in">' + PART[part]() + '</div>' +
          (w ? '<ul class="tcl-w small">' + w + '</ul>' : '') + (v.c !== cols[t] || v.b !== had || v.a !== U.teamAbbr(t) ? '<p class="u-mb0"><button type="button" class="btn sm" data-back>Back to today\'s</button></p>' : '') + '</div>' +
          '<div class="tcl-r"><div class="card tcl-send"><h2>Your answer</h2><button type="button" class="btn primary" id="tc-copy">' + ui.icon('copy') + 'Copy my answer</button><p class="small muted">The site keeps today\'s colors until the league has picked. Paste yours into the group chat: <span id="tc-line">' + esc(answer(t, v)) + '</span></p>' +
          '<label class="tcl-dev"><input type="checkbox" id="tc-dev"' + (onDev ? ' checked' : '') + (v.b ? '' : ' disabled') + '><span><b>Use it on my device</b><span class="small muted">' + (v.b ? 'Your badge on every page and in the pictures you share, from now on. Everybody else sees it once it is in the league\'s settings. Charts keep today\'s color until then.' : 'First give it a shape, a pattern, a second color or a drawing.') + '</span></span></label>' +
          (v.b ? '<p class="u-mb0"><button type="button" class="btn sm" id="tc-link">' + ui.icon('link') + 'Copy a link to this badge</button></p>' : '') + '</div>' +
          '<div class="card tcl-see"><h2>How it looks</h2>' + sample(t, slot === 'c2' && v.c2 ? { c: v.c2, a: v.a, b: recolor(v.b, v.c, v.c2) } : v, cols) + '</div></div></div>' +
          '<details class="card" id="tc-all"' + (q.all ? ' open' : '') + '><summary><h2>Ask the league, and put the answers together</h2></summary><p class="small">First ask: <button type="button" class="btn sm" id="tc-ask">' + ui.icon('copy') + 'Copy a message for the group chat</button></p><p class="small">Then copy the answers out of the group chat, all at once, and paste them here. Whoever answered first gets the color when two look alike; the other one gets the backup color.</p>' +
          '<textarea id="tc-in" rows="6" aria-label="The answers from the chat" placeholder="' + esc(answer(t, v)) + '"></textarea><div id="tc-out"></div></details>';
        wire();
      };
      var all = function () {
        var L = DP.readColors(U.qs('#tc-in', el).value), out = U.qs('#tc-out', el); if (!L.length) { out.innerHTML = U.qs('#tc-in', el).value.trim() ? '<p class="small muted">No answer in there yet: a team\'s name with a color like #1c8271 after it.</p>' : ''; return; }
        var R = DP.sortColors(L), miss = E.teams.filter(function (x) { return !L.some(function (y) { return y.t === x; }); });
        out.innerHTML = '<p><b>' + L.length + ' of ' + E.teams.length + ' teams answered.</b>' + (miss.length ? ' Still to come: ' + miss.map(function (x) { return esc(U.teamName(x)); }).join(', ') + '. They keep today\'s color, or get a free one when somebody took it.' : '') + '</p><ul class="tcl-res">' + E.teams.map(function (x) { return '<li>' + badge(R.color[x], R.abbr[x], 'lg', R.badge[x]) + '<span><b>' + esc(U.teamName(x)) + '</b>' + (R.note[x] ? '<span class="small muted">' + esc(R.note[x]) + '</span>' : '') + '</span></li>'; }).join('') + '</ul>' +
          (R.clash.length ? '<div class="callout warn">Look alike: ' + R.clash.map(function (x) { return esc(U.teamName(x[0])) + ' and ' + esc(U.teamName(x[1])); }).join('; ') + '. Ask one of them to pick something else.</div>' : '') +
          '<div class="controls"><button type="button" class="btn" id="tc-json">' + ui.icon('copy') + 'Copy the lines for the settings file</button><a class="btn" href="' + FILE + '" target="_blank" rel="noopener">Open the settings file on GitHub</a></div><p class="small muted">In config/league.json they take the place of the block that starts with "teams": [. The site has the new colors and badges the next morning.</p>';
        U.qs('#tc-json', el).addEventListener('click', function () { U.copy(DP.colorLines(R), 'Copied: the lines for config/league.json'); });
      };
      // the badge on this device's other pages follows what is picked here, once it is switched on
      var device = function (on) { var d = U.tryBadge(); if (on ? !v.b : !(d && d.t === t)) return; var b = B().read(v.b), A = b && (window.BADGE_ART || {})[b.y]; if (!U.tryBadge(on && v.b ? Object.assign({ t: t, b: v.b, was: had }, A ? { art: A[1] } : {}) : null)) U.notKept(); if (DP.teamBtn) DP.teamBtn(); };
      var save = function () { var d = U.tryBadge(); keep(t, v); if (d && d.t === t && d.b !== v.b) device(!!v.b); };
      // one change: what was there goes on the pile for Undo
      var change = function (fn) { var was = JSON.stringify(v); fn(); if (JSON.stringify(v) === was) return; past.push(was); if (past.length > 60) past.shift(); save(); redraw(); U.say(words(v.b) || 'Square with its letters'); };
      var setC = function (c) { change(function () {
        c = c.toLowerCase(); var o = parse(v.b, v.c);
        if (slot === 'd') { if (c === v.c) o.d = '#ffffff'; else o.d = c; v.b = build(o, v.c, v.a); return; }
        if (slot === 'c2') { v.c2 = c === v.c ? '' : c; return; }
        if (o.d === c) o.d = v.c; v.b = build(o, c, v.a); v.c = c; if (v.c2 === c) v.c2 = '';
      }); };
      var pick = function (k, x) { change(function () { var o = parse(v.b, v.c); o[k] = x; v.b = build(o, v.c, v.a); }); };
      // a whole badge at once: its first color is the team's
      var whole = function (code) { change(function () { var b = B().read(code); v.c = b.a; v.b = code; if (v.c2 === v.c) v.c2 = ''; }); };
      var redraw = function () {
        var a = document.activeElement, k = '', y = window.scrollY, txt = (U.qs('#tc-in', el) || {}).value, op = (U.qs('#tc-all', el) || {}).open;
        if (a && a.id) k = '#' + a.id; else if (a && a.dataset) Object.keys(a.dataset).slice(0, 1).forEach(function (d) { k = '[data-' + d + '="' + a.dataset[d] + '"]'; });
        draw(); if (txt) { U.qs('#tc-in', el).value = txt; all(); } if (op) U.qs('#tc-all', el).open = true;
        var f = a && a !== document.body && (k && U.qs(k + ':not(:disabled)', el) || U.qs('[data-part="' + part + '"]', el)); if (f) f.focus({ preventScroll: true }); window.scrollTo(0, y);
      };
      var press = function (sel, fn) { U.qsa(sel, el).forEach(function (b) { b.addEventListener('click', function () { fn(b.dataset, b); }); }); };
      var wire = function () {
        U.qs('#tc-t', el).addEventListener('change', function () { location.hash = '#/team-colors/' + encodeURIComponent(this.value); });
        // the letters go in while they are typed: drawn again on leaving the field, the press that left it ("Copy my answer") hit a button that was gone
        var f = U.qs('#tc-a', el), was = JSON.stringify(v); if (f) {
          f.addEventListener('input', function () {
            v.a = letters(this.value) || U.teamAbbr(t); v.b = build(parse(v.b, v.c), v.c, v.a); save(); U.qs('#tc-line', el).textContent = answer(t, v);
            U.qsa('.tcl-now > .tbadge, .tcl-s .tcl-h > .tbadge', el).forEach(function (b) { b.outerHTML = badge(v.c, v.a, 'tcl-xl', v.b); }); U.qsa('.tcl-bar > span:first-child', el).forEach(function (b) { b.textContent = v.a; });
          });
          // (the tiles and the small ones follow when the field is left, a moment later: a press that left it finds its button)
          f.addEventListener('change', function () { this.value = v.a; if (JSON.stringify(v) === was) return; past.push(was); setTimeout(function () { if (f.isConnected) redraw(); }, 350); });
        }
        press('[data-part]', function (d) { part = d.part; redraw(); });
        press('[data-slot]', function (d) { slot = d.slot; redraw(); });
        press('[data-c]', function (d) { setC(d.c); });
        press('[data-shape]', function (d) { pick('s', d.shape); });
        press('[data-pattern]', function (d) { pick('p', d.pattern); });
        press('[data-sym]', function (d) { pick('y', d.sym); });
        press('[data-ribbon]', function (d) { pick('r', +d.ribbon); });
        var rib = U.qs('#tc-rib', el); if (rib) rib.addEventListener('change', function () { pick('r', this.checked ? 1 : 0); });
        press('[data-ready]', function (d) { whole(fits(SETS[+d.ready])); });
        press('[data-dice]', function () { whole(surprise(t, v.a, cols, v.b)); });
        press('[data-undo]', function () { if (!past.length) return; v = JSON.parse(past.pop()); if (v.c === cols[t] && !v.c2 && v.a === U.teamAbbr(t) && v.b === had) { keep(t, {}); device(false); } else save(); redraw(); U.say('Undone. ' + (words(v.b) || 'Square with its letters')); });
        press('[data-swap]', function () { change(function () { var o = parse(v.b, v.c); o.w = o.w ? 0 : 1; v.b = build(o, v.c, v.a); }); });
        press('[data-deep]', function (d) { change(function () { var k = d.deep === '2' ? 'c2' : 'c', c = deep(v[k]); if (k === 'c') v.b = recolor(v.b, v.c, c); v[k] = c; }); });
        press('[data-no2]', function () { change(function () { v.c2 = ''; }); });
        press('[data-back]', function () { change(function () { v = { c: cols[t], c2: '', a: U.teamAbbr(t), b: had }; }); slot = 'c'; keep(t, {}); device(false); redraw(); });
        var own = U.qs('#tc-own', el); if (own) own.addEventListener('change', function () { setC(this.value); });
        U.qs('#tc-dev', el).addEventListener('change', function () { device(this.checked); redraw(); U.toast(this.checked ? 'Your badge is on every page of this device' : 'Back to the badge everybody sees'); });
        U.qs('#tc-copy', el).addEventListener('click', function () { U.copy(answer(t, v), 'Copied. Paste it into the group chat.'); });
        var ln = U.qs('#tc-link', el); if (ln) ln.addEventListener('click', function () { U.copy(location.href.replace(/#.*/, '') + U.hash('team-colors', t, { badge: v.b }), 'Link copied'); });
        U.qs('#tc-in', el).addEventListener('input', all);
        U.qs('#tc-ask', el).addEventListener('click', function () { U.copy(DP.askColors(), 'Copied. Paste it into the group chat.'); });
      };
      draw();
    }
  };
})();
