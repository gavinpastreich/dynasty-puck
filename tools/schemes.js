#!/usr/bin/env node
/* The color schemes of the Settings page ("Color scheme"), each in dark and light: writes their variables into assets/app.css, between
   the lines "schemes: start" and "schemes: end". The first scheme (Puck) is the two themes at the top of that file and isn't written.

     node tools/schemes.js            write the block (assets/app.css) and say how each scheme does
     node tools/schemes.js --check    only compare: does the file hold what this makes? (tools/test/check_schemes.js)

   A scheme is a hue for the surfaces, how strongly they are tinted, and an accent for each theme. The lightness of every surface and
   text stays that of the two themes, so what is readable there stays so; what falls short all the same is moved until it isn't.
   Good, bad, warning, the contract colors, the categories and the charts are the same in every scheme: they mean something. */
'use strict';
const fs = require('fs'), path = require('path'), CSS = path.join(__dirname, '..', 'assets', 'app.css');
// key, name, [hue, tint] dark and light, accent dark and light, and what differs from the rule
const SCHEMES = [
  ['bw', 'Black and white', [0, 0], [0, 0], '#f4f4f5', '#18181b', { d: { bg: '#000000', card: '#0c0c0d', card2: '#18181a', line: '#3a3a3e', line2: '#262629', ink: '#ffffff' }, l: { bg: '#ffffff', card: '#ffffff', card2: '#f2f2f3', line: '#c4c4c8', line2: '#dcdcdf', ink: '#0a0a0b' } }],
  ['graphite', 'Graphite', [265, 0.25], [265, 0.3], '#a9bdd6', '#43597a'],
  ['ice', 'Ice', [228, 1.7], [225, 2.6], '#86d3ff', '#0f4c75'],
  ['midnight', 'Midnight', [272, 3.1], [275, 2.6], '#aab4ff', '#4b4ec2'],
  ['harbor', 'Harbor', [200, 1.9], [195, 2.6], '#4fd3cf', '#0a6a70'],
  ['pine', 'Pine', [160, 1.7], [150, 2.6], '#e9c9a0', '#4a3420'],
  ['paper', 'Paper', [70, 1.0], [85, 4.2], '#a9c3ee', '#26437a'],
  ['sunset', 'Sunset', [330, 1.9], [55, 3.0], '#ffb27a', '#a3410f'],
  ['maroon', 'Maroon', [15, 2.0], [20, 2.2], '#f3c6b4', '#7c2140'],
  ['rose', 'Rose', [350, 1.5], [350, 2.8], '#ff9ccb', '#ad2470'],
  ['royal', 'Royal', [300, 2.6], [300, 2.6], '#cdaeff', '#6f35c4']
];
const SURF = ['bg', 'card', 'card2', 'line', 'line2'], TEXT = ['ink', 'ink2', 'muted', 'faint'], MEAN = ['good', 'bad', 'warn', 'link', 'accent2', 'ct-bid', 'ct-mnr', 'ct-elc', 'ct-rfa'];
// ---- colors: sRGB <-> OKLab (Björn Ottosson's numbers, public domain)
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), hex = (c) => '#' + c.map((v) => ('0' + Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16)).slice(-2)).join('');
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const lab = (h) => { const [r, g, b] = rgb(h).map(lin), c = Math.cbrt, l = c(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = c(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = c(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const unlab = ([L, a, b]) => { const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return hex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => gam(Math.max(0, v)))); };
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const far = (a, b) => { const x = lab(a), y = lab(b); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };   // (difference as in the chart rules: 100 x OKLab)
// ---- the two themes as they stand in the file
function theme(css, t) { const i = css.indexOf(t === 'd' ? ':root, [data-theme="dark"] {' : '[data-theme="light"] {'), s = css.slice(i, css.indexOf('}', i)), o = {}; s.replace(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi, (_, k, v) => { o[k] = v.toLowerCase(); }); return o; }
function make(css) {
  const base = { d: theme(css, 'd'), l: theme(css, 'l') }, out = {};
  SCHEMES.forEach(([k, name, dk, lt, ad, al, own]) => {
    out[k] = { name };
    ['d', 'l'].forEach((t) => {
      const [h, c] = t === 'd' ? dk : lt, B = base[t], o = {}, a = h * Math.PI / 180, X = (own || {})[t] || {};
      const tint = (v, base0) => { const L = lab(v)[0], C = base0 * c; return unlab([L, C * Math.cos(a), C * Math.sin(a)]); };
      // (the surfaces of the dark theme carry a tint of .012 to .02, the light ones .002 to .01: c times that)
      const S = t === 'd' ? { bg: 0.014, card: 0.015, card2: 0.02, line: 0.018, line2: 0.016 } : { bg: 0.0055, card: 0, card2: 0.007, line: 0.012, line2: 0.008 };
      SURF.forEach((v) => { o[v] = X[v] || (t === 'l' && v === 'card' ? '#ffffff' : tint(B[v], S[v])); });
      const G = [o.bg, o.card, o.card2], ok = (v) => G.every((g) => contrast(v, g) >= 4.6), push = (v) => { let x = lab(v), n = 0; while (!ok(v) && n++ < 60) { x[0] += t === 'd' ? 0.005 : -0.005; v = unlab(x); } return v; };
      TEXT.forEach((v) => { o[v] = push(X[v] || tint(B[v], v === 'ink' ? 0.006 : 0.01)); });
      o.accent = push(t === 'd' ? ad : al); o['on-accent'] = t === 'd' ? o.bg : '#ffffff'; o.seq0 = o.card2; o.grid = o.line2; o.axis = o.line;
      out[k][t] = o;
    });
  });
  return { base, out };
}
const START = '/* schemes: start (written by tools/schemes.js: change the table there, then run it) */', END = '/* schemes: end */';
const block = (out) => START + '\n' + Object.keys(out).map((k) => ['d', 'l'].map((t) => '[data-scheme="' + k + '"][data-theme="' + (t === 'd' ? 'dark' : 'light') + '"] { ' + Object.keys(out[k][t]).map((v) => '--' + v + ': ' + out[k][t][v]).join('; ') + '; }').join('\n')).join('\n') + '\n' + END;
module.exports = { SCHEMES, SURF, TEXT, MEAN, contrast, far, theme, make, block, START, END, CSS };
if (require.main === module) {
  const css = fs.readFileSync(CSS, 'utf8'), M = make(css), b = block(M.out), i = css.indexOf(START), j = css.indexOf(END);
  if (process.argv.includes('--check')) { const same = i >= 0 && css.slice(i, j + END.length) === b; console.log(same ? 'the same' : 'assets/app.css differs from tools/schemes.js: run it'); process.exit(same ? 0 : 1); }
  if (i < 0 || j < 0) { console.error('no "schemes: start" and "schemes: end" in assets/app.css'); process.exit(1); }
  fs.writeFileSync(CSS, css.slice(0, i) + b + css.slice(j + END.length));
  const G = (o) => [o.bg, o.card, o.card2], low = (v, o) => Math.min(...G(o).map((g) => contrast(v, g)));
  Object.keys(M.out).forEach((k) => ['d', 'l'].forEach((t) => {
    const o = M.out[k][t], B = M.base[t];
    console.log(k.padEnd(9), t, o.bg, o.card, o.card2, 'accent', o.accent, low(o.accent, o).toFixed(1), '| text', TEXT.map((v) => low(o[v], o).toFixed(1)).join(' '), '| meaning', Math.min(...MEAN.map((v) => low(B[v], o))).toFixed(1), '| button', contrast(o.accent, o['on-accent']).toFixed(1), '| accent to good, bad, warn', ['good', 'bad', 'warn'].map((v) => far(o.accent, B[v]).toFixed(0)).join(' '), '| to blue good', far(o.accent, t === 'd' ? '#35bdf2' : '#0069a8').toFixed(0));
  }));
}
