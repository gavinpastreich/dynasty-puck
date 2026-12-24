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
  DP.schemeOk = function (k) { return !!k && DP.SCHEMES.concat(DP.CLEAR).some(function (s) { return s[0] === k; }); };
  var P = window.PAINT, MEAN = P.MEAN, HEX = /^#[0-9a-f]{6}$/i, polar = function (h) { var x = P.lab(h); return [x[0], Math.sqrt(x[1] * x[1] + x[2] * x[2]), Math.atan2(x[2], x[1])]; };
  var of = function (L, C, a) { return P.unlab([L, C * Math.cos(a), C * Math.sin(a)]); };
  DP.contrast = P.contrast;
  // a scheme's colors as the style sheet has them, in one of the two themes
  function sheet(k, th) {
    var e = document.createElement('i'), o = {}, B = P.BASE[th]; e.dataset.theme = th === 'd' ? 'dark' : 'light'; if (DP.schemeOk(k)) e.dataset.scheme = k; document.documentElement.appendChild(e);
    var c = getComputedStyle(e); Object.keys(B).forEach(function (v) { var x = c.getPropertyValue('--' + v).trim(); o[v] = HEX.test(x) ? x : B[v]; }); e.remove(); return o;
  }
  // The page in a color of your own. Its hue and as much of it as a page can take; how light it is stays near the theme's own, so
  // that a photo, a chart and a warning look right on it. Every word and every meaning color is moved until it can be read
  function page(color, S, th) {
    var x = polar(color), d = th === 'd', C = Math.min(x[1], d ? 0.075 : 0.045), a = x[2], L = d ? Math.min(x[0], 0.29) : Math.max(x[0], 0.925), o = {};
    o.bg = of(L, C, a); o.card = d ? of(L + 0.045, C * 1.05, a) : of(Math.min(1, L + (1 - L) * 0.8), C * 0.2, a); o.card2 = d ? of(L + 0.085, C * 1.1, a) : of(Math.min(0.975, L + (1 - L) * 0.25), C * 0.8, a);
    o.line = d ? of(L + 0.16, C * 1.1, a) : of(L - 0.1, C * 1.4, a); o.line2 = d ? of(L + 0.105, C, a) : of(L - 0.045, C * 1.2, a);
    P.words(o, th, a, Math.min(4, C / 0.012)); return rest(o, S, th);
  }
  function rest(o, S, th) { MEAN.forEach(function (v) { o[v] = P.push(S[v], [o.bg, o.card, o.card2], th, 4.6); }); return P.finish(o, th, S.accent); }
  // The menu (and the bar at the top, and a phone's at the bottom) in a color of its own, light words on a dark one and the other way
  // round. One in the middle, on which neither can be read, is made darker or lighter
  function menu(color, S) {
    var x = polar(color), th = x[0] < 0.64 ? 'd' : 'l', d = th === 'd', to = d ? '#ffffff' : '#0d1117', L = x[0], C = x[1], a = x[2], o = {}; while (P.contrast(of(L, C, a), to) < 8.2 && L > 0 && L < 1) L += d ? -0.01 : 0.01;
    o.bg = of(L, C, a); o.card = of(L + (d ? 0.05 : -0.035), C, a); o.card2 = of(L + (d ? 0.09 : -0.065), C, a); o.line = of(L + (d ? 0.17 : -0.16), C, a); o.line2 = of(L + (d ? 0.11 : -0.1), C, a);
    P.words(o, th, a, Math.min(5, C / 0.012)); var M = {}; MEAN.forEach(function (v) { M[v] = S[v]; }); M.accent = P.far(S.accent, o.bg) < 22 ? o.ink : S.accent; return rest(o, M, th);
  }
  // what is on now: { page, menu, accent } as they are chosen, and what the page shows for them ({ d, l }: the variables of each theme, or null)
  DP.paint = function (L) {
    var t = L.accent === 'team' && DP.state.team, own = t ? U.teamColor(t) : HEX.test(L.accent || '') ? L.accent : ''; own = /^#[0-9a-f]{3}$/i.test(own) ? own.replace(/[0-9a-f]/gi, '$&$&') : own.slice(0, 7);
    if (!own && !HEX.test(L.page || '') && !L.menu) return null;
    var out = {}; ['d', 'l'].forEach(function (th) {
      var S = sheet(L.scheme, th), v = {}, o = null, G; if (HEX.test(L.page || '')) { o = page(L.page, S, th); Object.keys(o).forEach(function (k) { v['--' + k] = o[k]; }); }
      G = o || S; if (own) { v['--accent'] = tone(own, [G.bg, G.card, G.card2], th); v['--on-accent'] = P.finish({ bg: G.bg, card: G.card, card2: G.card2 }, th, v['--accent'])['on-accent']; }
      if (L.menu) { var A = Object.assign({}, S, o || {}); if (own) A.accent = v['--accent']; var x = polar(A.accent), m = menu(HEX.test(L.menu) ? L.menu : th === 'd' ? of(0.27, Math.min(0.08, x[1]), x[2]) : A.accent, A); Object.keys(m).forEach(function (k) { v['--m-' + k] = m[k]; }); }
      out[th] = v;
    });
    return out;
  };
  // A color as text and thin lines need it: 4.6:1 against the least helpful ground, lighter in the dark theme, darker in the light one
  function tone(hex, G, th) {
    var to = th === 'd' ? 255 : 0, c = P.rgb(hex).map(function (v) { return v * 255; }), h = hex;
    for (var k = 0; k <= 100; k++) { h = '#' + c.map(function (v) { return ('0' + Math.round(v + (to - v) * k / 100).toString(16)).slice(-2); }).join(''); if (G.every(function (g) { return P.contrast(h, g) >= 4.6; })) break; }
    return h;
  }
  DP.tint = function (color) { var hex = /^#[0-9a-f]{3}$/i.test(color) ? color.replace(/[0-9a-f]/gi, '$&$&') : color.slice(0, 7), k = (S.get('look', {}) || {}).scheme, o = {}; ['d', 'l'].forEach(function (th) { var G = sheet(k, th); o[th] = tone(hex, [G.bg, G.card, G.card2], th); }); return o; };
  DP.applyLook = function (L) {   // (L: a look to try on, while a color is being picked; nothing is kept then)
    var now = DP.paint(L || S.get('look', {}) || {});
    if (L) { window.dpLook(L, now); return; }
    if (JSON.stringify(now) !== JSON.stringify(S.get('paint', null))) S.set('paint', now);
    if (window.dpLook) window.dpLook();
  };
  // the device changes between day and night, or another tab changed the look
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () { if (S.get('theme', null) === 'auto') { window.dpLook(); DP.renderSoon(); } }); } catch (e) { /* old browser: at the next visit */ } }
  window.addEventListener('storage', function (e) { if (/^dps?_(theme|look|paint)$/.test(e.key || '') && window.dpLook) window.dpLook(); });
})();
