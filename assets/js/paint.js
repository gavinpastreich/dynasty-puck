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

  // (as strong as a screen can show it at that lightness: only cut off, a dark orange turned red, and a red stopped getting darker)
  function fit(x) { var y = x.slice(); for (var n = 0; n < 60 && !toLin(y).every(function (v) { return v > -0.002 && v < 1.002; }); n++) { y[1] *= 0.95; y[2] *= 0.95; } return unlab(y); }
  // v, made lighter (dark theme) or darker (light theme) until it has `need` to 1 on every ground
  function push(v, G, t, need) { var x = lab(v), n = 0; while (!G.every(function (g) { return contrast(v, g) >= need; }) && n++ < 200) { x[0] += t === 'd' ? 0.005 : -0.005; v = fit(x); } return v; }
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
      while (low() && n++ < 200) { x[0] += t === 'd' ? 0.005 : -0.005; h = fit(x); } o[v] = h;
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
  // ---- a color by its lightness, strength and hue
  var polar = function (h) { var x = lab(h); return [x[0], Math.sqrt(x[1] * x[1] + x[2] * x[2]), Math.atan2(x[2], x[1])]; }, of = function (L, C, a) { return fit([L, C * Math.cos(a), C * Math.sin(a)]); };
  function rest(o, S, th) { finish(o, th, S.accent); return mean(o, th, S); }
  // The menu (and the bar at the top, and a phone's at the bottom) in a color of its own, light words on a dark one and the other way
  // round. One in the middle, on which neither can be read, is made darker or lighter
  function menuBg(color) { var x = polar(color), d = x[0] < 0.64, to = d ? '#ffffff' : '#0d1117', L = x[0]; while (contrast(of(L, x[1], x[2]), to) < 8.2 && L > 0 && L < 1) L += d ? -0.01 : 0.01; return of(L, x[1], x[2]); }
  function menuTop(color) {   // its surfaces
    var y = polar(color), d = y[0] < 0.64, o = { bg: menuBg(color) }, L = lab(o.bg)[0], C = y[1], a = y[2]; o.card = of(L + (d ? 0.05 : -0.035), C, a); o.card2 = of(L + (d ? 0.09 : -0.065), C, a); o.line = of(L + (d ? 0.17 : -0.16), C, a); o.line2 = of(L + (d ? 0.11 : -0.1), C, a); return o;
  }
  function menu(color, S) {
    var y = polar(color), th = y[0] < 0.64 ? 'd' : 'l', o = menuTop(color), C = y[1], a = y[2];
    words(o, th, a, Math.min(5, C / 0.012)); var M = {}; MEAN.forEach(function (v) { M[v] = S[v]; }); M.accent = far(S.accent, o.bg) < 22 ? o.ink : S.accent; return words(rest(o, M, th), th, a, Math.min(5, C / 0.012));
  }
  // ---- more looks than the style sheet holds: worked out when somebody picks one (look.js), so that the file stays small.
  // name, menu (or '': like the page), accent in the dark and in the light theme, and the page: hue in degrees, how much of it dark and light.
  // Without the last three the page takes a little of the menu's own color. The clubs in their own colors (Wikipedia, "Module:Sports color/ice hockey"); where the only second color is red or green, which mean bad and good here, the accent is white or black, and orange is a lighter one, under dark words: darkened it would be brown. Seven clubs have a red menu and six a navy one: their pages or accents differ, tools/test/check_schemes.js measures it
  var PRESETS = {
    // a menu in color, a quiet page
    eggplant: ['Eggplant', '#4a154b', '#e8a9e6', '#7a2a7c'], grape: ['Grape', '#4b2a86', '#c9b0ff', '#5a35a8'], blueberry: ['Blueberry', '#2b3a8f', '#a9b8ff', '#2b3a8f'], cobalt: ['Cobalt', '#0b4fa8', '#8fc1ff', '#0b4fa8'],
    ocean: ['Ocean', '#0a5f8a', '#7fd0f5', '#0a5f8a'], lagoon: ['Lagoon', '#0a6b5e', '#74dccb', '#0a6b5e'], spruce: ['Spruce', '#14532d', '#ffd9a0', '#7a3b10'], moss: ['Moss', '#4a5d23', '#f3c98b', '#54420f'],
    pumpkin: ['Pumpkin', '#f29a5b', '#ffb98a', '#a3410f'], brick: ['Brick', '#8c2f1f', '#ffc2ab', '#6e2a1a'], cherry: ['Cherry', '#9b1c31', '#ffc0cf', '#7a1f3a'], raspberry: ['Raspberry', '#a01e5c', '#ff9ccb', '#a01e5c'],
    espresso: ['Espresso', '#3e2a20', '#eec7a2', '#5f3d28'], slate: ['Slate', '#334155', '#b7c7de', '#43597a'], nightfall: ['Nightfall', '#0f172a', '#8fd3ff', '#1f4f8f'], charcoal: ['Charcoal', '#26262a', '#f0883e', '#a3410f'],
    butter: ['Butter', '#f3e2a4', '#ffe9b0', '#6a4a00'], sand: ['Sand', '#dcc9a3', '#f1d9ae', '#6b4a1f'], mint: ['Mint', '#a6ddc5', '#a6f0df', '#0b5f5f'], bluesky: ['Sky', '#a9d3f2', '#a9d8ff', '#0f4c75'],
    lavender: ['Lavender', '#c3b6ee', '#cfc0ff', '#5a35a8'], bubblegum: ['Bubblegum', '#f3a6c8', '#ffb3d6', '#a01e5c'], peach: ['Peach', '#f6c3a0', '#ffc9a6', '#8a3d12'], silver: ['Silver cup', '#c5ccd6', '#d7dee8', '#3f4a59', 250, 0.3, 0.6],
    // hockey
    freshice: ['Fresh ice', '', '#d6e4ff', '#1f4fa8', 245, 1.6, 2], pond: ['Frozen pond', '', '#9fe6ea', '#12383a', 205, 2.7, 3.2], blueline: ['Blue line', '#0033a0', '#8fb6ff', '#0033a0', 260, 0.3, 0.2], redline: ['Red line', '#b3122a', '#ffc3c9', '#7d1026', 230, 1.8, 2.4],
    goallight: ['Goal light', '#7f0d1c', '#ffb8a8', '#7f0d1c', 22, 2.2, 2.6], overtime: ['Overtime', '#101013', '#ff9b52', '#a3410f', 295, 2, 0.6], zamboni: ['Zamboni', '#1d4e89', '#ffe08a', '#26303c', 245, 1.4, 2], penalty: ['Penalty box', '#1c1d20', '#ffe45c', '#3b3b40', 95, 0.6, 1.6],
    barn: ['The old barn', '#5c3a14', '#f0c48a', '#7b4a12', 60, 1.7, 3.4], sweater: ['Vintage sweater', '#5b1a24', '#ecd9b0', '#5b1a24', 82, 1.1, 4.4], outdoor: ['Winter classic', '#23395b', '#d5e6ff', '#23395b', 240, 2, 1.8], aurora: ['Northern lights', '', '#c4a7ff', '#5b3fb0', 170, 2.6, 2.6],
    morning: ['Morning skate', '', '#ffd9a6', '#7c4a14', 90, 0.9, 3.2], locker: ['Locker room', '#2f3640', '#9adcf5', '#2f4a63', 255, 0.9, 1], nightgame: ['Night game', '#0a1a33', '#e4f58a', '#1d3b63', 262, 3.2, 1.2], twilight: ['Twilight', '', '#ffb3d9', '#8d2a78', 312, 3, 3],
    road: ['Road trip', '#5a6470', '#f2c9a0', '#4d5560', 60, 0.4, 1.4], victory: ['Victory lap', '#6b4fa0', '#ffd6f2', '#6b3fa0', 285, 1.8, 2],
    // the clubs
    ana: ['Ducks', '#fd8b40', '#89734c'], bos: ['Bruins', '#010101', '#ffb81c'], buf: ['Sabres', '#003087', '#ffb81c'], cgy: ['Flames', '#c8102e', '#f1be48', '#f1be48', 85, 0.5, 2], car: ['Hurricanes', '#000000', '#f4f4f5', '#18181b', 22, 2.4, 2.6], chi: ['Blackhawks', '#ce1126', '#f4f4f5', '#18181b', 80, 0, 3], col: ['Avalanche', '#8a2432', '#236093'], cbj: ['Blue Jackets', '#041e42', '#041e42'],
    dal: ['Stars', '#00823e', '#f4f4f5', '#18181b'], det: ['Red Wings', '#c8102e', '#f4f4f5', '#18181b', 255, 1.6, 0.8], edm: ['Oilers', '#00205b', '#d14520'], fla: ['Panthers', '#c8102e', '#b9975b', '#b9975b', 262, 1.8, 2.4], lak: ['Kings', '#010101', '#a2aaad'], min: ['Wild', '#0e4431', '#ddc9a3'], mtl: ['Canadiens', '#a6192e', '#001e62', '#001e62', 262, 2.2, 3.4], nsh: ['Predators', '#ffb81c', '#041e42'],
    njd: ['Devils', '#cc0000', '#f4f4f5', '#18181b', 20, 2.4, 4], nyi: ['Islanders', '#003087', '#fc4c02', '#003087'], nyr: ['Rangers', '#154b94', '#154b94', '#18181b', 20, 0.9, 1.4], ott: ['Senators', '#010101', '#f4f4f5', '#18181b', 60, 1, 1.4], phi: ['Flyers', '#ff8a2a', '#d24303'], pit: ['Penguins', '#000000', '#ffb81c'], sjs: ['Sharks', '#00778b', '#00778b'], sea: ['Kraken', '#001425', '#96d8d8'],
    stl: ['Blues', '#006ac6', '#ffb81c', '#004986'], tbl: ['Lightning', '#00205b', '#00205b', '#00205b', 240, 2.6, 4], tor: ['Maple Leafs', '#00205b', '#00205b', '#00205b', 262, 0.1, 0.1], uta: ['Mammoth', '#010101', '#7ab2e0'], van: ['Canucks', '#00205b', '#046a38'], vgk: ['Golden Knights', '#333f48', '#b9975b'], wsh: ['Capitals', '#c8102e', '#041e42'], wpg: ['Jets', '#041e42', '#004a98']
  };
  var CLUB = /^[a-z]{3}$/, BLUE = { d: '#35bdf2', l: '#0069a8' };   // (the blue "good" of the Settings page)
  // An accent nobody takes for good, bad or a warning: a club's red, gold or green becomes a paler one on a dark page, a deeper one on a
  // light page, as little as it takes, and turns its hue a little where that isn't enough (red towards rose or rust)
  function own(h, o, t) {
    var m = [BASE[t].good, BASE[t].bad, BASE[t].warn, BLUE[t]], G = [o.bg, o.card, o.card2], x = polar(push(h, G, t, NEED)), best = null, few = 1e9;
    for (var i = 0; i <= 24; i++) for (var j = -8; j <= 8; j++) {
      var c = of(x[0] + (t === 'd' ? 0.01 : -0.01) * i, x[1] * Math.pow(0.97, i), x[2] + j * 0.07), cost = i + Math.abs(j) * 1.5; if (cost >= few || !G.every(function (g) { return contrast(c, g) >= NEED; }) || m.some(function (v) { return far(c, v) < 7.5; })) continue; best = c; few = cost;
    }
    return best || push(h, G, t, NEED);
  }
  // the page of one of them (or of a list like theirs), as the style sheet has it for a scheme (quick: only the surfaces, the grays and the accent, for a picture of it)
  function preset(k, t, quick) {
    var X = PRESETS[k] || k, l = t === 'l', m = polar(X[1] || '#808080'), a = X[4], c = l ? X[6] : X[5], acc = (l && X[3]) || X[2], b = polar(acc);
    if (a === undefined) { a = (m[1] > 0.03 ? m[2] : b[2]) * 180 / Math.PI; c = m[1] < 0.03 && b[1] < 0.03 ? 0 : l ? 0.9 : 1.1; }
    var o = scheme(t, a, c, '#808080'); finish(o, t, own(acc, o, t)); words(o, t, a * Math.PI / 180, c); return quick ? o : mean(o, t, BASE[t]);
  }
  // "Your team's colors": a list like theirs out of a team's color, or the two of its badge. The first one is the menu; the accent is the second one when it has a
  // hue, else the first, paler on a dark page and deeper on a light one. What could be taken for good, bad or a warning gives way: to the other one, then to white or black
  function team(c, c2) {
    var x = polar(c), y = c2 ? polar(c2) : [0, 0, 0], hue = x[1] >= 0.03, X = ['Your team\'s colors', c], mt = x[0] < 0.64 ? 'd' : 'l', top = menuTop(c);
    var button = function (a) { var m = finish(Object.assign({}, top), mt, a); return far(a, top.bg) < 22 || contrast(m.accent, m['on-accent']) >= NEED; };   // (in the menu; too near its color, the menu's words' color is taken)
    ['d', 'l'].forEach(function (t, i) {
      var L = [t === 'd' ? '#f4f4f5' : '#18181b']; if (hue) L.unshift(of(t === 'd' ? Math.max(x[0], 0.8) : Math.min(x[0], 0.45), Math.min(x[1], 0.13), x[2])); if (y[1] >= 0.04) L.unshift(c2, of(y[0] + (t === 'd' ? 0.05 : -0.05), y[1] * 0.9, y[2]));   // (gold is near a warning; a little paler it isn't)
      for (var n = 0; n < L.length - 1; n++) { var o = preset([X[0], c, L[n], L[n]], t); if ((t !== mt || button(L[n])) && [o.good, o.bad, o.warn, BLUE[t]].every(function (v) { return far(o.accent, v) >= 6.6; })) break; }
      X[2 + i] = L[n];
    });
    return X;
  }
  return { team: team, polar: polar, of: of, rest: rest, menu: menu, menuBg: menuBg, PRESETS: PRESETS, CLUB: CLUB, preset: preset, rgb: rgb, hex: hex, lab: lab, unlab: unlab, lum: lum, contrast: contrast, far: far, farAs: farAs, seen: seen, EYES: EYES, push: push, scheme: scheme, words: words, mean: mean, finish: finish, SURF: SURF, TEXT: TEXT, MEAN: MEAN, BASE: BASE, NEED: NEED };
});
