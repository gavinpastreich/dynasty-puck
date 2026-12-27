/* The drawings for the teams' badges that come from game-icons.net (Lorc, Delapouite, Skoll, Caro Asercion and others, CC BY 3.0: free to use and
   change, with their names on the site: under the drawings on Team colors and in "Where the data comes from" on Data & Updates). Writes assets/js/badge-art.js:
     npm pack @iconify-json/game-icons@1.2.4 && tar -xzf iconify-json-game-icons-1.2.4.tgz
     node tools/badge_art.js package/icons.json
   A new one: a line in LIST, run this, node tools/test/check_badge.js. A name has 4 to 10 small letters (three would be a team's letters).
   Every drawing is written with absolute M L C Q Z only, one decimal, in the middle of a box of 48 by 48, as large as it can be without leaving any shape. */
'use strict';
const fs = require('fs'), path = require('path');
// our name: [its name there, what people read, the words of a team's name it goes with]
const LIST = {
  Animals: {
    kangaroo: ['kangaroo', 'Kangaroo', 'kanga roo'], gator: ['croc-jaws', 'Gator', 'gator croc'], rats: ['rat', 'Rat', 'rat mice mouse'], hound: ['hound', 'Hound', 'dog wag'], basset: ['basset-hound-head', 'Basset hound', 'dog wag'],
    wolf: ['wolf-head', 'Wolf', 'wolves'], howl: ['wolf-howl', 'Howling wolf', 'wolf wolves moon'], foxes: ['fox-head', 'Fox', 'fox'], bearhead: ['bear-head', 'Bear, from the side', 'bear cub'], lion: ['lion', 'Lion', ''], tiger: ['tiger-head', 'Tiger', 'cat'],
    eagle: ['eagle-head', 'Eagle', 'bird'], falcon: ['hawk-emblem', 'Falcon', 'hawk bird wing'], owls: ['owl', 'Owl', 'owl night'], raven: ['raven', 'Raven', 'crow bird'], ducks: ['duck', 'Duck', 'duck'],
    shark: ['shark-jaws', 'Shark', 'jaws'], sharkfin: ['shark-fin', 'Shark fin', 'shark'], whale: ['whale-tail', 'Whale', ''], octopus: ['octopus', 'Octopus', 'kraken'], turtle: ['turtle', 'Turtle', ''],
    stag: ['deer-head', 'Stag', 'deer buck'], rams: ['ram-profile', 'Ram', 'ram'], goat: ['goat', 'Goat', ''], charge: ['charging-bull', 'Charging bull', 'bull'], buffalo: ['buffalo-head', 'Buffalo', 'bison'], horse: ['horse-head', 'Horse', 'mustang colt stallion'], unicorn: ['unicorn', 'Unicorn', ''],
    rhino: ['rhinoceros-horn', 'Rhino', ''], gorilla: ['gorilla', 'Gorilla', 'ape kong'], boar: ['boar', 'Boar', 'hog pig'], badger: ['badger', 'Badger', ''], raccoon: ['raccoon-head', 'Raccoon', 'trash'], beaver: ['beaver', 'Beaver', ''], squirrel: ['squirrel', 'Squirrel', ''], rabbit: ['rabbit-head', 'Rabbit', 'bunny hare'],
    snake: ['snake', 'Snake', 'viper cobra'], scorpion: ['scorpion', 'Scorpion', ''], hornet: ['wasp-sting', 'Hornet', 'wasp bee sting'], dragon: ['spiked-dragon-head', 'Dragon', ''], griffin: ['griffin-symbol', 'Griffin', '']
  },
  'Hockey and heroes': {
    stickpuck: ['hockey', 'Stick and puck', 'hockey puck hc'], whistle: ['whistle', 'Whistle', 'ref'], trophy: ['trophy', 'Cup', 'cup champion'], spartan: ['spartan-helmet', 'Spartan', 'trojan warrior'], viking: ['viking-head', 'Viking', 'norse'], samurai: ['samurai-helmet', 'Samurai', 'shogun'], knight: ['black-knight-helm', 'Knight', 'knights'],
    fleur: ['fleur-de-lys', 'Fleur-de-lis', 'musketeer royal french'], plume: ['robin-hood-hat', 'Hat with a feather', 'musketeer robin'], blades: ['swords-emblem', 'Swords and shield', 'musketeer guard'], axes: ['crossed-axes', 'Axes', 'axe lumber'], hammer: ['thor-hammer', 'Hammer', 'thor'], trident: ['trident', 'Trident', 'poseidon devil'],
    boxing: ['boxing-glove', 'Boxing glove', 'bully bullies fight box'], fist: ['mailed-fist', 'Iron fist', 'bully bullies fight fist'], pirate: ['pirate-skull', 'Pirate', 'buccaneer'], bones: ['skull-crossed-bones', 'Skull and bones', 'pirate dead death'], dinosaur: ['t-rex-skull', 'T. rex', 'rex dino raptor'], jester: ['jester-hat', 'Jester', 'joker fool']
  },
  'Food and luck': {
    cake: ['cake-slice', 'Slice of cake', 'cake'], tiercake: ['stairs-cake', 'Cake', 'cake party'], cupcake: ['cupcake', 'Cupcake', 'cake'], gravy: ['pouring-pot', 'Gravy jug', 'gravy sauce'], ladle: ['ladle', 'Ladle', 'gravy sauce soup'], kettle: ['camp-cooking-pot', 'Pot on the fire', 'gravy cook'], cheese: ['cheese-wedge', 'Cheese', 'cheese cheddar milwaukee wisconsin'], pretzel: ['pretzel', 'Pretzel', 'philly'],
    hotdog: ['hot-dog', 'Hot dog', 'wiener'], chili: ['chili-pepper', 'Chili', 'pepper hot'], beer: ['beer-stein', 'Beer', 'beer brew milwaukee'], horseshoe: ['horseshoe', 'Horseshoe', 'luck lucky'], dice: ['rolling-dices', 'Dice', 'luck lucky gambl']
  },
  'Places and sky': {
    book: ['open-book', 'Open book', 'book read'], story: ['black-book', 'Book', 'book read'], bell: ['ringing-bell', 'Bell', 'philly liberty'], castle: ['castle', 'Castle', 'king'], lighthouse: ['lighthouse', 'Lighthouse', 'harbor coast'], helm: ['ship-wheel', 'Ship\'s wheel', 'captain sail'], pine: ['pine-tree', 'Pine tree', 'forest wood'], oakleaf: ['oak-leaf', 'Leaf', 'oak'],
    snow: ['snowflake-2', 'Snowflake', 'ice frost winter'], tornado: ['tornado', 'Tornado', 'storm cyclone hurricane'], storm: ['lightning-trio', 'Lightning', 'thunder bolt'], comet: ['comet-spark', 'Comet', 'star'], rocket: ['rocket', 'Rocket', 'space']
  }
};

// a path as absolute M L C Q Z: [[letter, numbers…]]
function absolute(d) {
  const T = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g), out = [], N = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = '';
  // (the two flags of an arc may stand together: "a5 5 0 01.4.2")
  const raw = d.replace(/([aA])([^a-zA-Z]*)/g, (m, a, s) => { const o = []; let r = s; const num = /^[\s,]*(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)/, flag = /^[\s,]*([01])/; while (/\d/.test(r)) for (const k of [num, num, num, flag, flag, num, num]) { const q = k.exec(r); o.push(q[1]); r = r.slice(q[0].length); } return a + o.join(' ') + ' '; }), tk = raw.match(/[a-zA-Z](?!-?\d*e)|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g);
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) c = tk[i++]; else if (c === 'M') c = 'L'; else if (c === 'm') c = 'l';
    const K = c.toUpperCase(), rel = c !== K, v = tk.slice(i, i += N[K]).map(Number), ox = rel ? x : 0, oy = rel ? y : 0; if (v.some(isNaN) || v.length < N[K]) throw new Error('not a path at ' + i);
    if (K === 'Z') { out.push(['Z']); x = sx; y = sy; last = K; continue; }
    if (K === 'H') { x = v[0] + ox; out.push(['L', x, y]); } else if (K === 'V') { y = v[0] + oy; out.push(['L', x, y]); }
    else if (K === 'A') { arc(x, y, v[0], v[1], v[2], v[3], v[4], v[5] + ox, v[6] + oy).forEach((s) => out.push(['C'].concat(s))); x = v[5] + ox; y = v[6] + oy; }
    else {
      const a = v.map((n, j) => n + (j % 2 ? oy : ox));
      if (K === 'S') { const r = /[CS]/.test(last) ? [2 * x - px, 2 * y - py] : [x, y]; out.push(['C', r[0], r[1]].concat(a)); px = a[0]; py = a[1]; } else if (K === 'T') { const r = /[QT]/.test(last) ? [2 * x - px, 2 * y - py] : [x, y]; out.push(['Q', r[0], r[1]].concat(a)); px = r[0]; py = r[1]; }
      else { out.push([K].concat(a)); if (K === 'C') { px = a[2]; py = a[3]; } if (K === 'Q') { px = a[0]; py = a[1]; } }
      x = a[a.length - 2]; y = a[a.length - 1]; if (K === 'M') { sx = x; sy = y; }
    }
    last = K;
  }
  return out;
}
// an arc as curves (the SVG standard's own way from the ends to the middle)
function arc(x1, y1, rx, ry, deg, big, sweep, x2, y2) {
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]]; const f = deg * Math.PI / 180, co = Math.cos(f), si = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, a = co * dx + si * dy, b = co * dy - si * dx; rx = Math.abs(rx); ry = Math.abs(ry);
  const l = a * a / rx / rx + b * b / ry / ry; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); } const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a))) * (big === sweep ? -1 : 1), u = q * rx * b / ry, w = -q * ry * a / rx, X = co * u - si * w + (x1 + x2) / 2, Y = si * u + co * w + (y1 + y2) / 2;
  const t1 = Math.atan2((b - w) / ry, (a - u) / rx); let t = Math.atan2((-b - w) / ry, (-a - u) / rx) - t1; if (sweep && t < 0) t += 2 * Math.PI; if (!sweep && t > 0) t -= 2 * Math.PI; const n = Math.ceil(Math.abs(t) / (Math.PI / 2) - 1e-9), s = t / n, k = 4 / 3 * Math.tan(s / 4), at = (p, q2) => [X + co * p * rx - si * q2 * ry, Y + si * p * rx + co * q2 * ry], out = [];
  for (let i = 0; i < n; i++) { const g = t1 + i * s, h = g + s; out.push([].concat(at(Math.cos(g) - k * Math.sin(g), Math.sin(g) + k * Math.cos(g)), at(Math.cos(h) + k * Math.sin(h), Math.sin(h) - k * Math.cos(h)), at(Math.cos(h), Math.sin(h)))); } return out;
}

module.exports = { LIST, absolute };
if (require.main === module) {
  const I = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).icons, B = require('../assets/js/badge.js'), out = {}, r1 = (v) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$10.');
  const inside = (p, o) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const a = o[i], b = o[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const flat = (S) => { const o = []; let a = [0, 0]; S.forEach((s) => { const n = s.slice(1); if (s[0] === 'Z') return; if (n.length === 2) { o.push(a = n); return; } for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; o.push(n.length === 6 ? [0, 1].map((j) => u * u * u * a[j] + 3 * u * u * t * n[j] + 3 * u * t * t * n[2 + j] + t * t * t * n[4 + j]) : [0, 1].map((j) => u * u * a[j] + 2 * u * t * n[j] + t * t * n[2 + j])); } a = n.slice(-2); }); return o; };
  const forms = Object.keys(B.SHAPE).filter((k) => k !== 'free').map((k) => { const s = B.SHAPE[k]; return [B.points(s.face || s.d), s.y, s.yl]; });
  Object.keys(LIST).forEach((g) => Object.keys(LIST[g]).forEach((k) => {
    const [from, name, words] = LIST[g][k], body = (I[from] || {}).body || '', ds = [...body.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]); if (!/^[a-z]{4,10}$/.test(k) || ds.length !== 1 || /transform|fill-rule|opacity/.test(body)) throw new Error(k + ': ' + body.slice(0, 120));
    const S = absolute(ds[0]), P = flat(S), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2, full = 48 / Math.max(box[2] - box[0], box[3] - box[1]); let z = 1;
    const ok = () => forms.every(([o, y, yl]) => [y, yl].every((b) => P.every((p) => inside([b[0] + (p[0] - mx) * full * z * b[2] / 48, b[1] + (p[1] - my) * full * z * b[2] / 48], o)))); while (!ok() && z > 0.6) z -= 0.01;
    const f = full * z, d = S.map((s) => s[0] + s.slice(1).map((v, i) => r1((v - (i % 2 ? my : mx)) * f + 24)).join(',')).join('').replace(/([^Z])(?=M|$)/g, '$1Z');   // (every part closed: an outline goes around it)
    out[k] = [name, d, g, words]; console.log(k.padEnd(11), 'size', z.toFixed(2), ' ', d.length, 'letters');
  }));
  const file = path.join(__dirname, '../assets/js/badge-art.js'), text = '/* Dynasty Puck HQ - more drawings for the teams\' badges, written by tools/badge_art.js (never by hand). Drawings by Lorc, Delapouite, Skoll, Caro Asercion and others,\n   https://game-icons.net, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/), cut to the badge\'s box. {name: [title, path, group, words of a team\'s name]}\n   Only the page Team colors loads this file. A badge in the settings brings its drawing along in data/league.js (tools/league_notes.py). */\nwindow.BADGE_ART = ' + JSON.stringify(out).replace(/\],"/g, '],\n"') + ';\nif (window.BADGE) window.BADGE.more(window.BADGE_ART);\n';
  fs.writeFileSync(file, text); console.log(Object.keys(out).length + ' drawings, ' + Math.round(text.length / 1024) + ' KB, ' + Math.round(require('zlib').gzipSync(text).length / 1024) + ' KB packed');
}
