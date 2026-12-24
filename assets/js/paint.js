/* Dynasty Puck HQ - the arithmetic of colors: what makes a scheme out of a color, and keeps every word on it readable. Used on the
   Settings page (look.js: the parts of the colors somebody picks themselves) and by tools/schemes.js (the ready-made schemes).
   No page and no storage in here. Test: tools/test/check_schemes.js */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.PAINT = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // sRGB <-> OKLab (Björn Ottosson's numbers, public domain): equal steps look equal
  var rgb = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); };
  var hex = function (c) { return '#' + c.map(function (v) { return ('0' + Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16)).slice(-2); }).join(''); };
  var lin = function (v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, gam = function (v) { return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
  function ofLin(c) {
    var r = c[0], g = c[1], b = c[2], l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function toLin(x) {
    var L = x[0], a = x[1], b = x[2], l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  var lab = function (h) { return ofLin(rgb(h).map(lin)); }, unlab = function (x) { return hex(toLin(x).map(function (v) { return gam(Math.max(0, v)); })); };
  var lum = function (h) { var c = rgb(h).map(lin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  var contrast = function (a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // (a difference as in the chart rules: 100 x the distance in OKLab)
  var apart = function (x, y) { return 100 * Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2)); }, far = function (a, b) { return apart(lab(a), lab(b)); };
  // a color as somebody sees it whose eyes lack one kind of cone (Machado, Oliveira and Fernandes 2009, complete loss)
  var EYES = { protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]], none: [[0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722]] };
  var seen = function (h, eyes) { var c = rgb(h).map(lin), M = EYES[eyes]; return M ? ofLin(M.map(function (r) { return Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])); })) : lab(h); };
  var farAs = function (a, b, eyes) { return apart(seen(a, eyes), seen(b, eyes)); };

  // v, made lighter (dark theme) or darker (light theme) until it has `need` to 1 on every ground
  function push(v, G, t, need) { var x = lab(v), n = 0; while (!G.every(function (g) { return contrast(v, g) >= need; }) && n++ < 200) { x[0] += t === 'd' ? 0.005 : -0.005; v = unlab(x); } return v; }
  var SURF = ['bg', 'card', 'card2', 'line', 'line2'], TEXT = ['ink', 'ink2', 'muted', 'faint'], MEAN = ['good', 'bad', 'warn', 'link', 'accent2', 'ct-bid', 'ct-mnr', 'ct-elc', 'ct-rfa'], NEED = 4.6;
  // the two themes as they stand in the style sheet (the Settings page needs no file): surfaces and texts
  var BASE = {
    d: { bg: '#0d1117', card: '#161b22', card2: '#1c2330', line: '#30363d', line2: '#21262d', ink: '#e6edf3', ink2: '#b1bac4', muted: '#8b949e', faint: '#868f9b', accent: '#f0883e', good: '#3fb950', bad: '#ff6b63', warn: '#d29922', link: '#58a6ff', accent2: '#a371f7', 'ct-bid': '#79c0ff', 'ct-mnr': '#d2a8ff', 'ct-elc': '#56d364', 'ct-rfa': '#e3b341' },
    l: { bg: '#f6f8fa', card: '#ffffff', card2: '#f3f4f6', line: '#d0d7de', line2: '#e5e7eb', ink: '#1f2328', ink2: '#3b4250', muted: '#59636e', faint: '#5f6773', accent: '#bc4c00', good: '#14692f', bad: '#b31d28', warn: '#7d4e00', link: '#0a5cc2', accent2: '#8250df', 'ct-bid': '#0550ae', 'ct-mnr': '#6639ba', 'ct-elc': '#116329', 'ct-rfa': '#7d4e00' }
  };
  // how strongly each surface takes the color (the dark theme's carry a tint of .012 to .02 by themselves, the light ones .002 to .01)
  var TINT = { d: { bg: 0.014, card: 0.015, card2: 0.02, line: 0.018, line2: 0.016 }, l: { bg: 0.0055, card: 0, card2: 0.007, line: 0.012, line2: 0.008 } };
  var mix = function (a, b, p) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v * p + y[i] * (1 - p); })); };
  // where words stand: the page, a card, a box in a card, and the last two in your team's rows (9% of the accent, --mine; 5% where o.soft, see CLEAR in tools/schemes.js)
  function grounds(o) { return [o.bg, o.card, o.card2].concat(o.accent ? [mix(o.accent, o.card, o.soft ? 0.05 : 0.09), mix(o.accent, o.card2, o.soft ? 0.05 : 0.09)] : []); }
  // a surface no lighter than the site's own of that name (no darker in the light theme): what can be read there can be read here
  function calm(v, h, t) { var x = lab(h), b = lum(BASE[t][v]), n = 0; while ((t === 'd' ? lum(h) > b : lum(h) < b) && n++ < 60) { x[0] += t === 'd' ? -0.003 : 0.003; h = unlab(x); } return h; }
  // the colors with a meaning: on all of these, and as a badge, on a tint of themselves (o.soft: also in a yellow box)
  function mean(o, t, from) {
    MEAN.forEach(function (v) {
      var h = from[v], G = grounds(o), n = 0, x = lab(h), low = function () { return G.concat(G.slice(1).map(function (g) { return mix(h, g, o.soft ? 0.1 : 0.15); })).concat(o.soft ? [mix(h, mix(from.warn, o.card, 0.1), 0.1), mix(h, mix(from.warn, o.bg, 0.1), 0.1)] : []).some(function (g, i) { return contrast(h, g) < (i < G.length ? NEED : 4.5); }); };
      while (low() && n++ < 200) { x[0] += t === 'd' ? 0.005 : -0.005; h = unlab(x); } o[v] = h;
    });
    return o;
  }
  // the words on some surfaces: in their gray, and moved until they can be read
  function words(o, t, a, c, own) {
    TEXT.forEach(function (v) { var L = lab(BASE[t][v])[0], C = (v === 'ink' ? 0.006 : 0.01) * c; o[v] = push((own || {})[v] || unlab([L, C * Math.cos(a), C * Math.sin(a)]), grounds(o), t, NEED); });
    return o;
  }
  // a scheme: hue in degrees and how much of it, theme 'd' or 'l', its accent, and what differs from the rule
  function scheme(t, hue, c, accent, own, soft) {
    var o = soft ? { soft: 1 } : {}, a = hue * Math.PI / 180, X = own || {};
    SURF.forEach(function (v) { var L = lab(BASE[t][v])[0], C = TINT[t][v] * c; o[v] = X[v] || (t === 'l' && v === 'card' ? '#ffffff' : unlab([L, C * Math.cos(a), C * Math.sin(a)])); if (!X[v] && /^(bg|card2?)$/.test(v)) o[v] = calm(v, o[v], t); });
    finish(o, t, accent); return words(o, t, a, c, X);
  }
  function finish(o, t, accent) { o.accent = push(accent, [o.bg, o.card, o.card2], t, NEED); o['on-accent'] = contrast('#ffffff', o.accent) >= contrast('#0d1117', o.accent) ? '#ffffff' : t === 'd' && contrast(o.bg, o.accent) >= NEED ? o.bg : '#0d1117'; o.seq0 = o.card2; o.grid = o.line2; o.axis = o.line; return o; }
  return { rgb: rgb, hex: hex, lab: lab, unlab: unlab, lum: lum, contrast: contrast, far: far, farAs: farAs, seen: seen, push: push, scheme: scheme, words: words, mean: mean, finish: finish, SURF: SURF, TEXT: TEXT, MEAN: MEAN, BASE: BASE, NEED: NEED };
});
