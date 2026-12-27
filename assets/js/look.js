/* Dynasty Puck HQ - the look of the site as it was chosen on the Settings page (pages-settings.js), for every page from the
   first one on: the color schemes, the accent in your team's color, and what follows the device or another tab. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, S = U.store;

  // ------------------------------------------------------------ the schemes, and the parts of the colors somebody picks themselves
  // to choose from (their colors: tools/schemes.js writes them into assets/app.css). The first one has no key: the site as it is
  DP.SCHEMES = [['', 'Puck'], ['bw', 'Black and white'], ['graphite', 'Graphite'], ['ice', 'Ice'], ['midnight', 'Midnight'], ['harbor', 'Harbor'], ['pine', 'Pine'], ['paper', 'Paper'], ['sunset', 'Sunset'], ['maroon', 'Maroon'], ['rose', 'Rose'], ['royal', 'Royal']];
  // easier to tell apart: in these the colors that mean something are others too (dpLook in index.html knows the same four keys)
  DP.CLEAR = [['rg', 'Red-green'], ['by', 'Blue-yellow'], ['any', 'Light and dark'], ['high', 'High contrast']];
  var P = window.PAINT, HEX = /^#[0-9a-f]{6}$/i, polar = P.polar, of = P.of, MADE = P.PRESETS, isMade = function (k) { if (k === 'team') teamLook(); return !!k && Object.prototype.hasOwnProperty.call(MADE, k); };
  // many more, worked out here when one is picked (paint.js): in three groups, by where they start in the table
  DP.LOOKS = [['menu', 'Colored menu', []], ['ice', 'Hockey', []], ['nhl', 'NHL clubs', []]]; (function () { var g = 0; Object.keys(MADE).forEach(function (k) { g = P.CLUB.test(k) ? 2 : k === 'freshice' ? 1 : g; DP.LOOKS[g][2].push([k, MADE[k][0]]); }); DP.LOOKS[2][2].sort(function (a, b) { return a[1] < b[1] ? -1 : 1; }); })();
  // "Your team's colors" ('team') stands in that table while the team has a color: the badge's two, else the one in the settings (the site's plain gray is
  // none). Until the settings have a badge for the team, what was picked on this device in the color survey comes first (pages-colors.js)
  function teamKey() {
    var t = DP.state && DP.state.team, b = t && U.badgeOf(t), c = t ? U.teamColor(t).toLowerCase() : ''; if (/^#[0-9a-f]{3}$/.test(c)) c = c.replace(/[0-9a-f]/g, '$&$&'); c = c.slice(0, 7);
    var own = t && !U.badgeCode(t) && (S.get('teamcolor', {}) || {})[t]; if (own && typeof own.c === 'string' && HEX.test(own.c)) { c = own.c.toLowerCase(); b = own.b && window.BADGE ? window.BADGE.read(own.b, true) : null; }
    return b ? (b.b === c ? [b.b, b.a] : [b.a, b.b]).join() : c === '#6e7681' ? '' : c;
  }
  var teamNow = '';
  function teamLook() { var k = teamKey(); if (k === teamNow) return; teamNow = k; ['teamd', 'teaml'].forEach(function (x) { delete made[x]; }); delete MADE.team; if (k) MADE.team = P.team.apply(null, k.split(',')); }
  DP.schemeOk = function (k) { return !!k && (isMade(k) || DP.SCHEMES.concat(DP.CLEAR).some(function (s) { return s[0] === k; })); };
  DP.contrast = P.contrast;
  // a scheme's colors as the style sheet has them, in one of the two themes (or as they are worked out, once)
  var made = {};
  function sheet(k, th) {
    if (isMade(k)) return made[k + th] || (made[k + th] = P.preset(k, th));
    var e = document.createElement('i'), o = {}, B = P.BASE[th]; e.dataset.theme = th === 'd' ? 'dark' : 'light'; if (DP.schemeOk(k)) e.dataset.scheme = k; document.documentElement.appendChild(e);
    var c = getComputedStyle(e); Object.keys(B).forEach(function (v) { var x = c.getPropertyValue('--' + v).trim(); o[v] = HEX.test(x) ? x : B[v]; }); e.remove(); return o;
  }
  // The page in a color of your own. Its hue and as much of it as a page can take; how light it is stays near the theme's own, so
  // that a photo, a chart and a warning look right on it. Every word and every meaning color is moved until it can be read
  // (no lighter than 0.23 in the dark theme: from 0.29 the red had to go so far that it was nearly white)
  function page(color, S, th) {
    var x = polar(color), d = th === 'd', C = Math.min(x[1], d ? 0.075 : 0.045), a = x[2], L = d ? Math.min(x[0], 0.23) : Math.max(x[0], 0.925), o = {};
    o.bg = of(L, C, a); o.card = d ? of(L + 0.035, C * 1.05, a) : of(Math.min(1, L + (1 - L) * 0.8), C * 0.2, a); o.card2 = d ? of(L + 0.065, C * 1.1, a) : of(Math.min(0.975, L + (1 - L) * 0.25), C * 0.8, a);
    o.line = d ? of(L + 0.15, C * 1.1, a) : of(L - 0.1, C * 1.4, a); o.line2 = d ? of(L + 0.09, C, a) : of(L - 0.045, C * 1.2, a);
    return P.words(P.rest(o, S, th), th, a, Math.min(4, C / 0.012));
  }
  // what is on now: { page, menu, accent } as they are chosen, and what the page shows for them ({ d, l }: the variables of each theme, or null)
  DP.paint = function (L) {
    var t = L.accent === 'team' && DP.state.team, own = t ? U.teamColor(t) : HEX.test(L.accent || '') ? L.accent : ''; own = /^#[0-9a-f]{3}$/i.test(own) ? own.replace(/[0-9a-f]/gi, '$&$&') : own.slice(0, 7);
    var pre = isMade(L.scheme), menu = L.menu || (pre && MADE[L.scheme][1]); if (!own && !HEX.test(L.page || '') && !menu && !pre) return null;
    var out = {}; ['d', 'l'].forEach(function (th) {
      var S = Object.assign({}, sheet(L.scheme, th)), v = {}, o = null, G;
      // (what "good" looks like is a choice of its own, "Good and bad"; the page's own style may still be the one before it)
      if (!DP.CLEAR.some(function (s) { return s[0] === L.scheme; })) S.good = L.gb === 'b' ? (th === 'd' ? '#35bdf2' : '#0069a8') : pre ? S.good : P.BASE[th].good;
      if (HEX.test(L.page || '')) o = page(L.page, S, th); if (o || pre) Object.keys(o || S).forEach(function (k) { if (o || k !== 'good' || L.gb !== 'b') v['--' + k] = (o || S)[k]; });
      G = o || S; if (own) { v['--accent'] = tone(own, [G.bg, G.card, G.card2], th); v['--on-accent'] = P.finish({ bg: G.bg, card: G.card, card2: G.card2 }, th, v['--accent'])['on-accent']; }
      if (menu) { var A = Object.assign({}, S, o || {}); if (own) A.accent = v['--accent']; else if (pre && !L.menu) A.accent = P.polar(menu)[0] < 0.64 ? MADE[L.scheme][2] : MADE[L.scheme][3] || MADE[L.scheme][2]; var x = polar(A.accent), m = P.menu(HEX.test(menu) ? menu : th === 'd' ? of(0.27, Math.min(0.08, x[1]), x[2]) : A.accent, A); Object.keys(m).forEach(function (k) { v['--m-' + k] = m[k]; }); }
      out[th] = v;
    });
    return out;
  };
  // what a small picture of one of those needs (Settings): its surfaces, its words, its accent and its menu
  DP.lookPic = function (k, th) {
    if (!isMade(k)) return null; var t = th === 'light' ? 'l' : 'd', o = P.preset(k, t, true), v = {}; ['bg', 'card', 'line', 'ink', 'muted', 'accent'].forEach(function (x) { v['--' + x] = o[x]; });
    if (MADE[k][1]) v['--m-bg'] = P.menuBg(MADE[k][1]); return v;
  };
  // A color as text and thin lines need it: 4.6:1 against the least helpful ground, lighter in the dark theme, darker in the light one
  function tone(hex, G, th) {
    var to = th === 'd' ? 255 : 0, c = P.rgb(hex).map(function (v) { return v * 255; }), h = hex;
    for (var k = 0; k <= 100; k++) { h = '#' + c.map(function (v) { return ('0' + Math.round(v + (to - v) * k / 100).toString(16)).slice(-2); }).join(''); if (G.every(function (g) { return P.contrast(h, g) >= 4.6; })) break; }
    return h;
  }
  DP.tint = function (color) { var hex = /^#[0-9a-f]{3}$/i.test(color) ? color.replace(/[0-9a-f]/gi, '$&$&') : color.slice(0, 7), k = (S.get('look', {}) || {}).scheme, o = {}; ['d', 'l'].forEach(function (th) { var G = sheet(k, th); o[th] = tone(hex, [G.bg, G.card, G.card2], th); }); return o; };
  DP.applyLook = function (L) {   // (L: a look to try on, while a color is being picked; nothing is kept then)
    if (L) { window.dpLook(L, DP.paint(L)); return; }
    // (worked out again only for another choice, another team or another day's data: it takes a slow phone a tenth of a second)
    var X = S.get('look', {}) || {}, was = S.get('paint', null), k = [X.scheme, X.accent, X.page, X.menu, X.gb, X.accent === 'team' && DP.state.team ? U.teamColor(DP.state.team) : '', X.scheme === 'team' ? teamKey() : '', (DP.league && DP.league.meta || {}).built].join('|'), now;
    if (!was || was.k !== k) { now = DP.paint(X); if (now) now.k = k; if (JSON.stringify(now) !== JSON.stringify(was) && !S.set('paint', now) && now) { window.dpLook(X, now); return false; } }   // (the storage is full: the scheme's name went in and its colors didn't, and the page said "On now Maple Leafs" in the site's own)
    if (window.dpLook) window.dpLook();
  };
  // the device changes between day and night, or another tab changed the look
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () { if (S.get('theme', null) === 'auto') { window.dpLook(); DP.renderSoon(); } }); } catch (e) { /* old browser: at the next visit */ } }
  window.addEventListener('storage', function (e) { if (/^dps?_(theme|look|paint)$/.test(e.key || '') && window.dpLook) window.dpLook(); });
})();
