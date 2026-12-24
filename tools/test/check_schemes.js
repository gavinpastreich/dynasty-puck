#!/usr/bin/env node
/* The 12 color schemes (Settings, "Color scheme"), by calculation: what stands in assets/app.css is what tools/schemes.js makes, the list the page
   offers is the same one, and in each scheme, dark and light, every text color and every color with a meaning can be read on the page, on a card and
   on a box in a card, the words on the main button too, and the accent isn't taken for good, bad or a warning (nor for the blue "good" of Settings).
   Usage: node tools/test/check_schemes.js   (a second) */
'use strict';
const fs = require('fs'), path = require('path'), S = require('../schemes.js');
let good = 0; const bad = [], ok = (c, m) => { if (c) good++; else bad.push(m); };
const css = fs.readFileSync(S.CSS, 'utf8'), M = S.make(css), i = css.indexOf(S.START), j = css.indexOf(S.END);
ok(i > 0 && css.slice(i, j + S.END.length) === S.block(M.out), 'assets/app.css doesn\'t hold what tools/schemes.js makes: run node tools/schemes.js');
const look = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'js', 'look.js'), 'utf8'), list = eval(look.match(/DP\.SCHEMES = (\[\[.*?\]\]);/)[1]);   // (our own file)
ok(JSON.stringify(list.slice(1)) === JSON.stringify(S.SCHEMES.map((x) => [x[0], x[1]])) && list[0][0] === '' && list.length === 12, 'DP.SCHEMES in assets/js/look.js isn\'t the list of tools/schemes.js');
const BLUE = { d: '#35bdf2', l: '#0069a8' }; ok(css.includes('--good: ' + BLUE.d) && css.includes('--good: ' + BLUE.l), 'the blue "good" of Settings has another color now: change it here');
const all = Object.assign({ puck: { name: 'Puck', d: M.base.d, l: M.base.l } }, M.out);
Object.keys(all).forEach((k) => ['d', 'l'].forEach((t) => {
  const o = Object.assign({}, M.base[t], all[k][t]), at = all[k].name + (t === 'd' ? ', dark' : ', light'), G = { page: o.bg, card: o.card, box: o.card2 };
  S.TEXT.concat(S.MEAN, 'accent').forEach((v) => Object.keys(G).forEach((g) => { const c = S.contrast(o[v], G[g]); ok(c >= 4.5, at + ': --' + v + ' ' + o[v] + ' on the ' + g + ' ' + G[g] + ' is ' + c.toFixed(2) + ' to 1 (4.5 needed)'); }));
  Object.keys(G).forEach((g) => { const c = S.contrast(BLUE[t], G[g]); ok(c >= 4.5, at + ': the blue "good" on the ' + g + ' is ' + c.toFixed(2)); });
  ok(S.contrast(o.accent, o['on-accent']) >= 4.5, at + ': the words on the main button');
  ['good', 'bad', 'warn'].map((v) => [v, o[v]]).concat([['the blue good', BLUE[t]]]).forEach(([v, c]) => ok(S.far(o.accent, c) >= 6.5, at + ': the accent ' + o.accent + ' is too close to ' + v + ' (' + S.far(o.accent, c).toFixed(1) + ', 6.5 needed)'));
  ok(S.contrast(o.ink, o.bg) > S.contrast(o.ink2, o.bg) && S.contrast(o.ink2, o.bg) > S.contrast(o.muted, o.bg), at + ': the three grays of the text are in order');
}));
bad.forEach((m) => console.log('  ✗ ' + m)); console.log((bad.length ? '❌ ' : '✅ ') + good + ' of ' + (good + bad.length) + ' checks of the 12 color schemes passed'); process.exit(bad.length ? 1 : 0);
