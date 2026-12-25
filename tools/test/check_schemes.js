#!/usr/bin/env node
/* The color schemes of the Settings page (12 classic ones, 4 that are easier to tell apart, and the many worked out in the browser), by calculation: what stands in assets/app.css is what tools/schemes.js makes, the list the page
   offers is the same one, no two look the same, and in each scheme, dark and light, every text color and every color with a meaning can be read on the page, on a card and
   on a box in a card, the words on the main button too, and the accent isn't taken for good, bad or a warning (nor for the blue "good" of Settings).
   In the four, good, bad and warning, the contracts and the charts are far apart for the eyes each is made for, by the usual model of color blindness.
   Usage: node tools/test/check_schemes.js   (a second) */
'use strict';
const fs = require('fs'), path = require('path'), S = require('../schemes.js');
let good = 0; const bad = [], ok = (c, m) => { if (c) good++; else bad.push(m); };
const css = fs.readFileSync(S.CSS, 'utf8'), M = S.make(css), i = css.indexOf(S.START), j = css.indexOf(S.END);
ok(i > 0 && css.slice(i, j + S.END.length) === S.block(M.out), 'assets/app.css doesn\'t hold what tools/schemes.js makes: run node tools/schemes.js');
const look = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'js', 'look.js'), 'utf8'), list = eval(look.match(/DP\.SCHEMES = (\[\[.*?\]\]);/)[1]);   // (our own file)
ok(JSON.stringify(list.slice(1)) === JSON.stringify(S.SCHEMES.map((x) => [x[0], x[1]])) && list[0][0] === '' && list.length === 12, 'DP.SCHEMES in assets/js/look.js isn\'t the list of tools/schemes.js');
const four = eval(look.match(/DP\.CLEAR = (\[\[.*?\]\]);/)[1]), page = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
ok(JSON.stringify(four) === JSON.stringify(S.CLEAR.map((x) => [x[0], x[1]])) && page.includes('/^(' + four.map((x) => x[0]).join('|') + ')$/'), 'DP.CLEAR in assets/js/look.js and dpLook in index.html aren\'t the four of tools/schemes.js');
['d', 'l'].forEach((t) => Object.keys(S.P.BASE[t]).forEach((v) => ok(S.P.BASE[t][v] === M.base[t][v], 'BASE in assets/js/paint.js: --' + v + ' is ' + S.P.BASE[t][v] + ', in assets/app.css ' + M.base[t][v])));
const BLUE = { d: '#35bdf2', l: '#0069a8' }; ok(css.includes('--good: ' + BLUE.d) && css.includes('--good: ' + BLUE.l), 'the blue "good" of Settings has another color now: change it here');
const all = Object.assign({ puck: { name: 'Puck', d: M.base.d, l: M.base.l } }, M.out);
Object.keys(all).forEach((k) => ['d', 'l'].forEach((t) => {
  const o = Object.assign({}, M.base[t], all[k][t]), at = all[k].name + (t === 'd' ? ', dark' : ', light'), need = all[k].need || 4.5, clear = all[k].clear, G = { page: o.bg, card: o.card, box: o.card2 };
  S.TEXT.concat(S.MEAN, 'accent').forEach((v) => Object.keys(G).forEach((g) => { const c = S.contrast(o[v], G[g]); ok(c >= need, at + ': --' + v + ' ' + o[v] + ' on the ' + g + ' ' + G[g] + ' is ' + c.toFixed(2) + ' to 1 (' + need + ' needed)'); }));
  if (!clear) Object.keys(G).forEach((g) => { const c = S.contrast(BLUE[t], G[g]); ok(c >= 4.5, at + ': the blue "good" on the ' + g + ' is ' + c.toFixed(2)); });
  ok(S.contrast(o.accent, o['on-accent']) >= 4.5, at + ': the words on the main button');
  ['good', 'bad', 'warn'].map((v) => [v, o[v]]).concat(clear ? [] : [['the blue good', BLUE[t]]]).forEach(([v, c]) => ok(S.far(o.accent, c) >= 6.5, at + ': the accent ' + o.accent + ' is too close to ' + v + ' (' + S.far(o.accent, c).toFixed(1) + ', 6.5 needed)'));
  ok(S.contrast(o.ink, o.bg) > S.contrast(o.ink2, o.bg) && S.contrast(o.ink2, o.bg) > S.contrast(o.muted, o.bg), at + ': the three grays of the text are in order');
  if (!clear) return;
  // as those eyes see them (8 is little, 16 easy to tell). Light and dark is for no color at all, so there the lightness has to do it; the two words that stand side by side everywhere, good and bad, come first
  const eyes = [''].concat(all[k].eyes), D = (a, b) => Math.min(...eyes.map((e) => S.P.farAs(o[a], o[b], e))), far = (L, n) => L.forEach((a, i) => L.slice(i + 1).forEach((b) => { const x = D(a, b); ok(x >= n, at + ': --' + a + ' and --' + b + ' are ' + x.toFixed(1) + ' apart for those eyes (' + n + ' needed)'); }));
  far(['good', 'bad'], k === 'any' ? 14 : 18); far(['good', 'bad', 'warn'], k === 'any' ? 5 : 10); far(['ct-bid', 'ct-elc', 'ct-mnr', 'ct-rfa'], k === 'any' || k === 'high' ? 7 : 15); far(['good', 'ink'], k === 'any' ? 7 : 15); far(['bad', 'ink'], 19);
  if (all[k][t].s1) { const L = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 's' + n); far(L.slice(0, 4), k === 'any' ? 10 : 13); far(L, k === 'any' ? 4.5 : 9.5);   // (eight shades between the page and white, no more fit)
    L.forEach((v) => ['page', 'card'].forEach((g) => ok(S.contrast(o[v], G[g]) >= 3, at + ': the chart color --' + v + ' on the ' + g))); }
}));
// ---- the many more that are worked out in the browser (PRESETS in assets/js/paint.js, "Colored menu", "Hockey" and "NHL clubs"): every word and
// every color with a meaning on the page and in the menu, an accent that isn't taken for good, bad or a warning, keys dpLook lets through
const P = S.P, made = Object.keys(P.PRESETS), names = made.map((k) => P.PRESETS[k][0]).concat(list.map((x) => x[1]), four.map((x) => x[1])); let club = 0;
made.forEach((k) => {
  const X = P.PRESETS[k]; ok(/^[a-z]{2,9}$/.test(k) && !four.concat(list).some((x) => x[0] === k), k + ': a key dpLook in index.html doesn\'t take, or one that is taken'); if (P.CLUB.test(k)) club++; else ok(!club, k + ' stands after the clubs');
  ['d', 'l'].forEach((t) => {
    const o = P.preset(k, t), at = X[0] + (t === 'd' ? ', dark' : ', light'), read = (c, w) => S.TEXT.concat(S.MEAN, 'accent').forEach((v) => ['bg', 'card', 'card2'].forEach((g) => { const x = S.contrast(c[v], c[g]); ok(x >= 4.5, at + ': --' + v + ' ' + c[v] + ' on the ' + w + '\'s ' + g + ' ' + c[g] + ' is ' + x.toFixed(2)); }));
    read(o, 'page'); ok(S.contrast(o.accent, o['on-accent']) >= 4.5, at + ': the words on the main button'); ['good', 'bad', 'warn'].forEach((v) => ok(S.far(o.accent, o[v]) >= 6.5, at + ': the accent ' + o.accent + ' is too close to ' + v)); ok(S.far(o.accent, BLUE[t]) >= 6.5, at + ': the accent is too close to the blue "good"');
    if (X[1]) { const m = P.menu(X[1], Object.assign({}, o, { accent: P.polar(X[1])[0] < 0.64 ? X[2] : X[3] || X[2] })); read(m, 'menu'); ok(S.contrast(m.accent, m['on-accent']) >= 4.5, at + ': the words on a button in the menu'); ok(m.bg === P.menuBg(X[1]), at + ': the small picture shows another menu'); }
  });
});
// ---- "Your team's colors" (P.team): fourteen made-up teams, with the colors nobody should pick among them, alone and as a badge's two. The same is asked of them
[['#000000'], ['#ffffff'], ['#808080'], ['#ff0000'], ['#00ff00'], ['#0000ff'], ['#ffff00'], ['#ff00ff'], ['#3fb950'], ['#ff6b63'], ['#0b2a5c', '#f2b632'], ['#000000', '#008040'], ['#ffffff', '#c8102e'], ['#7f7f00', '#7f007f']].forEach((c) => {
  const X = P.team(...c); ok(X[1] === c[0] && X[0] === 'Your team\'s colors', c + ': the menu is in the team\'s color');
  ['d', 'l'].forEach((t) => {
    const o = P.preset(X, t), at = 'a team in ' + c.join(' and ') + (t === 'd' ? ', dark' : ', light'), read = (q, w) => S.TEXT.concat(S.MEAN, 'accent').forEach((v) => ['bg', 'card', 'card2'].forEach((g) => { const x = S.contrast(q[v], q[g]); ok(x >= 4.5, at + ': --' + v + ' ' + q[v] + ' on the ' + w + '\'s ' + g + ' ' + q[g] + ' is ' + x.toFixed(2)); }));
    const m = P.menu(X[1], Object.assign({}, o, { accent: P.polar(X[1])[0] < 0.64 ? X[2] : X[3] })); read(o, 'page'); read(m, 'menu'); [o, m].forEach((q) => ok(S.contrast(q.accent, q['on-accent']) >= 4.5, at + ': the words on a button'));
    ['good', 'bad', 'warn'].map((v) => o[v]).concat(BLUE[t]).forEach((v) => ok(S.far(o.accent, v) >= 6.5, at + ': the accent ' + o.accent + ' is too close to ' + v));
  });
});
{ const X = P.team('#0b2a5c', '#f2b632'), Y = P.team('#0b2a5c', '#ffffff'); ok(Math.abs(P.polar(X[2])[2] - P.polar('#f2b632')[2]) < 0.15 && Math.abs(P.polar(Y[2])[2] - P.polar('#0b2a5c')[2]) < 0.15 && P.polar(Y[2])[1] > 0.05, 'a badge\'s second color is the accent; white isn\'t one, then it is the first color, paler: ' + [X, Y]); }
// No two that nobody could tell apart: the menu, the page, the accent there and in the menu, by how much of the screen each fills (3 is what one sees
// without having them side by side). The four share their page on purpose, and High contrast is black and white
['d', 'l'].forEach((t) => {
  const L = Object.keys(all).map((k) => { const o = Object.assign({}, M.base[t], all[k][t]); return [all[k].name, o.bg, o.bg, o.accent, o.accent, all[k].clear || k === 'bw']; }).concat(made.map((k) => {
    const X = P.PRESETS[k], o = P.preset(k, t), m = X[1] ? P.menu(X[1], Object.assign({}, o, { accent: P.polar(X[1])[0] < 0.64 ? X[2] : X[3] || X[2] })) : o; return [X[0], m.bg, o.bg, o.accent, m.accent]; }));
  L.forEach((a, i) => L.slice(i + 1).forEach((b) => { if (a[5] && b[5]) return; const x = Math.max(...[1, 2.5, 0.6, 0.4].map((w, n) => w * S.far(a[n + 1], b[n + 1]))); ok(x >= 3, a[0] + ' and ' + b[0] + (t === 'd' ? ', dark' : ', light') + ', look the same (' + x.toFixed(1) + ', 3 needed)'); }));
});
ok(club === 32, club + ' clubs'); ok(new Set(names).size === names.length, 'two schemes have the same name');
const COUNT = made.length + list.length + four.length;
bad.forEach((m) => console.log('  ✗ ' + m)); console.log((bad.length ? '❌ ' : '✅ ') + good + ' of ' + (good + bad.length) + ' checks of the ' + COUNT + ' color schemes passed'); process.exit(bad.length ? 1 : 0);
