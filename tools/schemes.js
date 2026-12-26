#!/usr/bin/env node
/* The color schemes of the Settings page ("Color scheme"), each in dark and light: writes their variables into assets/app.css, between
   the lines "schemes: start" and "schemes: end". The first scheme (Puck) is the two themes at the top of that file and isn't written.

     node tools/schemes.js            write the block (assets/app.css) and say how each scheme does
     node tools/schemes.js --check    only compare: does the file hold what this makes? (tools/test/check_schemes.js)

   A scheme is a hue for the surfaces, how strongly they are tinted, and an accent for each theme. The lightness of every surface and
   text stays that of the two themes, so what is readable there stays so; what falls short all the same is moved until it isn't.
   Good, bad, warning, the contract colors, the categories and the charts are the same in every one of them: they mean something. The four of
   CLEAR are the exception, for color-blind people and for high contrast. The arithmetic is in assets/js/paint.js. */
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
// Four that are easier to tell apart: the colors that mean something change with them (good, bad, warning, links, contracts, charts). Looked for by
// calculation, against the way each kind of color blindness sees them (paint.js, EYES): green and red are 3 apart for the commonest kind,
// where 8 is little; here good and bad are 16 and more. `eyes`: who it is for, `need`: the words' contrast
const CLEAR = [
  ['rg', 'Red-green', { eyes: ['protan', 'deutan'],
    d: { good: '#5a9fff', bad: '#f07b28', warn: '#fce67c', link: '#c2caff', accent2: '#b9a5ff', 'ct-bid': '#a9dcff', 'ct-elc': '#ffdb5a', 'ct-mnr': '#8f93f5', 'ct-rfa': '#e2801f', s1: '#3f80e6', s2: '#c06a12', s3: '#8df0ea', s4: '#f3d02a', s5: '#95698f', s6: '#8fb84a', s7: '#c299ff', s8: '#eaaca5' },
    l: { good: '#1261db', bad: '#9a5012', warn: '#3e3700', link: '#22206e', accent2: '#5a48b0', 'ct-bid': '#2f66c2', 'ct-elc': '#342700', 'ct-mnr': '#251a78', 'ct-rfa': '#a15200', s1: '#3a86f3', s2: '#592300', s3: '#66938f', s4: '#756416', s5: '#521c4e', s6: '#778e00', s7: '#350d8b', s8: '#694545' } }],
  ['by', 'Blue-yellow', { eyes: ['tritan'],
    d: { good: '#2fe6cf', bad: '#ff6a52', warn: '#e0bd30', link: '#8ea6ff', accent2: '#c39bff', 'ct-bid': '#5fe9f2', 'ct-elc': '#7db13a', 'ct-mnr': '#ffb7ff', 'ct-rfa': '#fa695c', s1: '#3f76d2', s2: '#d5502c', s3: '#3deee2', s4: '#ffcd1a', s5: '#9a6b8b', s6: '#34c97a', s7: '#ba88ff', s8: '#fd8298' },
    l: { good: '#00705a', bad: '#c40a0a', warn: '#5c3802', link: '#2e2f9a', accent2: '#7a2fb0', 'ct-bid': '#006e92', 'ct-elc': '#23400a', 'ct-mnr': '#6d0e62', 'ct-rfa': '#bc2e27', s1: '#1d83e2', s2: '#dd5f20', s3: '#0a3a28', s4: '#6e5120', s5: '#5c1238', s6: '#077826', s7: '#a463d6', s8: '#af244c' } }],
  ['any', 'Light and dark', { eyes: ['none', 'protan', 'deutan', 'tritan'],
    d: { good: '#9adbff', bad: '#f27636', warn: '#e2ba52', link: '#dfe7ff', accent2: '#c9b6ff', 'ct-bid': '#e3f3fd', 'ct-elc': '#ccbe8a', 'ct-mnr': '#decefd', 'ct-rfa': '#e67d58', s1: '#8cc3fc', s2: '#a3591c', s3: '#eee6d0', s4: '#9f82d2', s5: '#a4dfe2', s6: '#b5695d', s7: '#c697c1', s8: '#f0fbec' },
    l: { good: '#0a346e', bad: '#9a4312', warn: '#584100', link: '#15133e', accent2: '#513899', 'ct-bid': '#000835', 'ct-elc': '#2f2706', 'ct-mnr': '#522288', 'ct-rfa': '#974426', s1: '#003160', s2: '#ae6329', s3: '#171103', s4: '#5f418b', s5: '#00282c', s6: '#974e43', s7: '#5e355a', s8: '#6e9a65' } }],
  ['high', 'High contrast', { need: 7,
    d: { good: '#5fe07a', bad: '#ff9a94', warn: '#ffcf5c', link: '#9ecbff', accent2: '#d3b8ff', 'ct-bid': '#a8d6ff', 'ct-elc': '#7ee58c', 'ct-mnr': '#e0c4ff', 'ct-rfa': '#f5cb62' },
    l: { good: '#0a4d20', bad: '#8c0f19', warn: '#5c3900', link: '#00419a', accent2: '#5a2fb0', 'ct-bid': '#003d86', 'ct-elc': '#0c4a1e', 'ct-mnr': '#4d2496', 'ct-rfa': '#5c3900' } }]
];
const P = require('../assets/js/paint.js'), { SURF, TEXT, MEAN, contrast, far } = P;
// ---- the two themes as they stand in the file
function theme(css, t) { const i = css.indexOf(t === 'd' ? ':root, [data-theme="dark"] {' : '[data-theme="light"] {'), s = css.slice(i, css.indexOf('}', i)), o = {}; s.replace(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi, (_, k, v) => { o[k] = v.toLowerCase(); }); return o; }
const BW = SCHEMES[0][6];
const BG = { d: [['good', '#2ea043', 0.15], ['bad', '#f85149', 0.13], ['warn', '#d29922', 0.15]], l: [['good', '#1f883d', 0.12], ['bad', '#cf222e', 0.1], ['warn', '#d4a72c', 0.18]] };   // (--good-bg and so on, as app.css has them)
function make(css) {
  const base = { d: theme(css, 'd'), l: theme(css, 'l') }, out = {};
  SCHEMES.forEach(([k, name, dk, lt, ad, al, own]) => { out[k] = { name, d: P.scheme('d', dk[0], dk[1], ad, (own || {}).d), l: P.scheme('l', lt[0], lt[1], al, (own || {}).l) }; 
    // your team's rows are the accent at 9%: less where a warning on one could no longer be read
    ['d', 'l'].forEach((t) => { const o = out[k][t], mix = (h, g, p) => P.hex(P.rgb(h).map((v, i) => v * p + P.rgb(g)[i] * (1 - p))); let p = 9; while (p > 4 && BG[t].some(([v, c, x]) => contrast(base[t][v], mix(c, mix(o.accent, o.card, p / 100), x)) < 4.55)) p--; if (p < 9) o.mine = 'color-mix(in srgb, var(--accent) ' + p + '%, transparent)'; });
  });
  CLEAR.forEach(([k, name, X]) => {
    out[k] = { name, eyes: X.eyes || [], need: X.need || 4.5, clear: 1 };
    ['d', 'l'].forEach((t) => {
      const hi = X.need, o = hi ? P.scheme(t, 0, 0, t === 'd' ? '#ffffff' : '#000000', Object.assign({}, BW[t], t === 'd' ? { ink2: '#e4e4e7', muted: '#c9c9cf', faint: '#bdbdc4', line: '#77777f', line2: '#4c4c52' } : { ink: '#000000', ink2: '#1f1f22', muted: '#3a3a3f', faint: '#45454b', line: '#6c6c73', line2: '#a3a3aa' })) : P.scheme(t, 265, t === 'd' ? 0.25 : 0.3, t === 'd' ? '#f4f4f5' : '#18181b', {}, true);
      const c = X[t], a = (h, v) => 'rgba(' + P.rgb(h).map((x) => Math.round(x * 255)).join(',') + ',' + v + ')';
      const M = P.mean(Object.assign({}, o), t, Object.assign({}, base[t], c)); if (!hi) P.MEAN.forEach((v) => { if (c[v]) c[v] = M[v]; });   // (high has 7 to 1 anyway)
      Object.assign(o, c, { 'good-bg': a(c.good, 0.1), 'bad-bg': a(c.bad, 0.1), 'warn-bg': a(c.warn, 0.1), mine: 'color-mix(in srgb, var(--accent) 5%, transparent)' }); delete o.soft; out[k][t] = o;
    });
  });
  return { base, out };
}
const START = '/* schemes: start (written by tools/schemes.js: change the table there, then run it) */', END = '/* schemes: end */';
const block = (out) => START + '\n' + Object.keys(out).map((k) => ['d', 'l'].map((t) => '[data-scheme="' + k + '"][data-theme="' + (t === 'd' ? 'dark' : 'light') + '"] { ' + Object.keys(out[k][t]).map((v) => '--' + v + ': ' + out[k][t][v]).join('; ') + '; }').join('\n')).join('\n') + '\n' + END;
module.exports = { SCHEMES, CLEAR, SURF, TEXT, MEAN, contrast, far, theme, make, block, START, END, CSS, P };
if (require.main === module) {
  const css = fs.readFileSync(CSS, 'utf8'), M = make(css), b = block(M.out), i = css.indexOf(START), j = css.indexOf(END);
  if (process.argv.includes('--check')) { const same = i >= 0 && css.slice(i, j + END.length) === b; console.log(same ? 'the same' : 'assets/app.css differs from tools/schemes.js: run it'); process.exit(same ? 0 : 1); }
  if (i < 0 || j < 0) { console.error('no "schemes: start" and "schemes: end" in assets/app.css'); process.exit(1); }
  fs.writeFileSync(CSS, css.slice(0, i) + b + css.slice(j + END.length));
  const G = (o) => [o.bg, o.card, o.card2], low = (v, o) => Math.min(...G(o).map((g) => contrast(v, g)));
  Object.keys(M.out).forEach((k) => ['d', 'l'].forEach((t) => {
    const o = M.out[k][t], B = M.base[t];
    console.log(k.padEnd(9), t, o.bg, o.card, o.card2, 'accent', o.accent, low(o.accent, o).toFixed(1), '| text', TEXT.map((v) => low(o[v], o).toFixed(1)).join(' '), '| meaning', Math.min(...MEAN.map((v) => low(o[v] || B[v], o))).toFixed(1), '| button', contrast(o.accent, o['on-accent']).toFixed(1), '| accent to good, bad, warn', ['good', 'bad', 'warn'].map((v) => far(o.accent, o[v] || B[v]).toFixed(0)).join(' '), '| to blue good', far(o.accent, t === 'd' ? '#35bdf2' : '#0069a8').toFixed(0));
  }));
}
