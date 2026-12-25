// A player's card says what his own page says: every number that stands on both, for every owned player and every free agent worth
// something, and his age on every card design; and what a player who was dropped is said to be. Both are read as text, as somebody would who opens the one and then the other.
// (From $10M on the site gives one decimal: $10.85M is $10.8M everywhere.) About 10 s.   node tools/test/check_cardpage.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..', '..');
// the site's files in the page's own order, with a page that takes everything and shows nothing
const el = () => ({ style: {}, dataset: {}, children: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, appendChild() {}, setAttribute() {}, insertAdjacentHTML() {}, getContext: () => null, querySelector: () => null, querySelectorAll: () => [] }), G = global, LS = {}, none = () => {};
Object.assign(G, { window: G, self: G, addEventListener: none, removeEventListener: none, matchMedia: () => ({ matches: false, addEventListener: none }), innerWidth: 1360, innerHeight: 900, requestAnimationFrame: () => 0, getComputedStyle: () => ({ getPropertyValue: () => '' }), CSS: { supports: () => true, escape: (s) => s },
  history: { replaceState: none, pushState: none }, location: { hash: '', href: 'http://x/', search: '', protocol: 'http:', hostname: 'x', pathname: '/' }, sessionStorage: { getItem: () => null, setItem: none, removeItem: none }, localStorage: { getItem: (k) => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); }, removeItem: (k) => { delete LS[k]; }, key: (i) => Object.keys(LS)[i], get length() { return Object.keys(LS).length; } },
  document: { addEventListener: none, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: el, createElementNS: el, createTextNode: () => ({}), head: el(), body: el(), documentElement: el(), readyState: 'loading', activeElement: null, visibilityState: 'visible', cookie: '', contains: () => true } });
const read = (f) => vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
[...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((f) => !/live\.js$|app\.js$|auction|rooms|pieces/.test(f)).forEach(read);
DP.go = none; DP.SLOT_NAME = DP.SLOT_NAME || { A: 'Active', R: 'Bench', M: 'Minors', IR: 'IR' }; DP.state = DP.state || {};
const E = DP.E, U = DP.U; E.init(); DP.state.team = E.teams[0]; read('data/values.js');

const seen = {}, bad = {}, ok = (k, c, p, ...x) => { seen[k] = (seen[k] || 0) + 1; if (!c) (bad[k] = bad[k] || []).push(p.n + ': ' + x.map(String).join(' | ')); };
const txt = (h) => String(h || '').replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim(), one = (re, s) => { const m = re.exec(s); return m ? m[1] : null; };
const part = (k, p) => { const X = DP.cardKit(p); return txt(DP.CARD_PARTS.find((q) => q[0] === k)[4](p, X[0], X[1])); }, stats = (s) => (s.match(/[\d.]+ [A-Z0-9+%-]+/g) || []).map((x) => x.replace(/ SO$/, ' SHO').replace('SHOG', 'SOG')).filter((x) => !/^0 /.test(x)).sort().join(', '), dol = (s) => +String(s).replace(/[$M~]/g, '');
const list = E.P.filter((p) => p.gm || p.DV > 1);
for (const p of list) {
  const P = txt(DP.playerHtml(p, true)), from = P.slice(P.indexOf('So far'));
  // what he is worth, and his place
  const dv = part('dv', p); ok('dynasty value', one(/Dynasty value (-?[\d.]+)/, P) === one(/Dynasty value (-?[\d.]+)/, dv), p, dv); ok('its place', one(/Dynasty value -?[\d.]+ (\d+\w\w overall, \d+\w\w)/, P) === one(/(\d+\w\w overall, \d+\w\w)/, dv), p, dv);
  const war = part('war', p), w = one(/\(WAR\) (-?[\d.]+)/, war); if (w !== null) { ok('season value', one(/Season value \(WAR\) (-?[\d.]+)/, P) === w, p, war); ok('its place', one(/Season value \(WAR\) -?[\d.]+ (\d+\w\w)/, P) === one(/\(WAR\) -?[\d.]+ (\d+\w\w)/, war), p, war); }
  // the contract: salary, every season's cap hit
  if (p.gm) {
    const c = part('contract', p); ok('salary', Math.abs(dol(one(/(\$[\d.]+M?)/, c)) - p.sal26) < (p.sal26 >= 10 ? 0.051 : 0.001), p, c, p.sal26);
    const cap = /Cap hit (.*?) Status/.exec(P), y = part('years', p), r = (x) => (x[0] === '–' ? x : (x[0] === '~' ? '~' : '') + dol(x).toFixed(1));
    if (cap && y) ok('every season', (cap[1].match(/~?\$[\d.]+M?|–/g) || []).map(r).join() === (y.replace(/^.*?\$ millions/, '').match(/~?\d[\d.]* (?=\d\d-\d\d)|– (?=\d\d-\d\d)/g) || []).map((x) => r(x.trim())).join(), p, cap[1], y);
  }
  // a minors contract: how long it is $0 and how far he is ("Until: He has played 84 NHL games. Now: 0"); "Straight answers": every skater's goals and assists
  // (a defenseman's stopped at his goals). December 25
  if (p.gm && p.ct === 'MNR') { const t = part('terms', p), g = E.graduation(p); ok('$0 until', g.status === 'graduated' ? /\$0 until This summer: \d+ NHL games, over the line of \d+ Then/.test(t) : t.includes('$0 until The summer after his ' + U.ord(g.thr) + ' NHL game. So far: ' + (p.cgp || 0) + ' Then'), p, t); }
  const SL = DP.seasonLine(p); if (SL && !p.G) { const t = txt(DP.quickHtml(p, 'plain')), v = (k) => SL.find((x) => x[0] === k)[1] + ' ' + k; ok('straight answers', t.includes(v('G') + ', ' + v('A') + ' ') && (p.slot !== 'D' || t.includes(v('Pt-D'))), p, t.slice(0, 400)); }
  // his last 14 days, his next seven, this week
  const l = /Last 14 days \([^)]*\): (\d+) GP, (.*?)(?: · | Hot &| Ice time| Availability| How| Next 7)/.exec(P), f = part('form', p); if (l || f) { ok('last 14 days, games', l && l[1] === one(/(\d+) games?/, f), p, l && l[0], f); ok('last 14 days', stats(l ? l[2] : '') === stats((f.split(':')[1] || '').split(/[+-±]\d+%|vs/)[0]), p, l && l[2], f); }
  const days = (s) => (s.match(/\d+\/\d+ (?:vs|@) \w+/g) || []).join(), N = (/Next 7 days (.*?)(?: Week \d+| Opponents| Career| Dynasty)/.exec(P) || [])[1] || ''; ok('next 7 days', days(N) === days(part('games', p)), p, N, part('games', p));
  // the season so far, category by category
  const S = part('season', p); if (/So far Preseason/.test(P)) for (const k of p.slot === 'G' ? ['W', 'GAA', 'SV%', 'SHO'] : ['G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor']) { const a = new RegExp(' ' + k + ' (\\S+) (\\S+) ').exec(from), b = new RegExp(' ' + k + ' (\\S+)').exec(S); if (a && b) ok('season so far', a[2] === b[1], p, k, a[0], b[0]); }
  // the same numbers beside the bars, what stands above them (Hat trick), and the season before of a goalie
  if (/So far Preseason/.test(P)) {
    const at = (k) => { const m = new RegExp(' ' + k.replace('+', '\\+') + ' (\\S+) (\\S+) ').exec(from); return m && m[2]; }, B = part('bars', p), T = part('tot', p);
    if (B) for (const k of p.slot === 'G' ? ['W', 'GAA', 'SV%', 'SHO'] : ['G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor']) ok('beside the bars', at(k) === one(new RegExp(' ' + k + ' (\\S+) (?:\\d+%|all)'), B), p, k, at(k), B);
    if (T) { ok('above the bars', one(/GP (\d+)/, T) === at('GP') && one(/2G\+A (\d+)/, T) === at('2G+A'), p, T); const g = +at('G') + +at('A'); ok('above the bars', (/P a game/.test(T) ? one(/P a game ([\d.]+)/, T) === (g / at('GP')).toFixed(2) : +one(/ P (\d+)/, T) === g), p, T, g); ok('ice time', one(/Ice time (\d+:\d\d)/, T) === one(/Ice time : (\d+:\d\d) a game/, P), p, T, one(/Ice time : (.{20})/, P)); }
    const Z = p.slot === 'G' ? [...part('past', p).matchAll(new RegExp(DP.sy(-1).slice(2) + ' NHL ([A-Z][a-z]+ )?(\\d+) (\\d+) ([\\d.]+) ([\\d.]+)', 'g'))] : [], Y = Z.length === 1 && Z[0], was = (k) => { const m = new RegExp(' ' + k + ' (\\S+) ').exec(from); return m && m[1]; }; if (Y) ok('the season before', !Y[1] && [was('GP'), was('W'), was('GAA'), was('SV%')].join() === Y.slice(2).join(), p, Y[0], was('GP'), was('W'), was('GAA'), was('SV%'));
    if (Z.length > 1) ok('the season before, two clubs', Z.every((z) => z[1]) && [2, 3].map((i) => Z.reduce((q, z) => q + +z[i], 0)).join() === [was('GP'), was('W')].join(), p, Z.map((z) => z[0]).join(' / '), was('GP'), was('W'));
  }
  // hurt or away: the club's next game isn't called his; and nobody who adds no wins is a bargain, whatever he costs
  const nx = part('next', p); if (nx) ok('whose next game', /His club's next/.test(nx) === DP.outNow(p) && /Next game/.test(nx) !== DP.outNow(p), p, nx);
  if (p.r && !(p.WAR > 0)) ok('no bargain', !/A bargain|\d more than he costs/.test(part('cost', p) + part('worth', p)), p, part('cost', p));
  // when and by whom he was drafted
  const d = /Drafted (\d+) #(\d+) \(R\d+\)(?: by (\w+))?/.exec(P), e = part('draft', p); ok('draft', d ? e.includes(' in ' + d[1]) && one(/Drafted (\d+)/, e) === d[2] && (!d[3] || e.includes('by ' + d[3])) : !e, p, d && d[0], e);
  const age = one(/Age (\d+\.?\d*)/, P); if (age) DP.CARD_LOOKS.forEach((x) => { const a = one(/age (\d+\.?\d*)/i, txt(DP.quickHtml(p, x[0]))); if (a) ok('age, every design', +a === +age, p, x[0], a, age); });
}
// shot quality: the difference beside its two numbers is the difference of the two as they stand there ("1.2 expected, 0 (-1.1)", 48 players, December 25)
read('data/mp.js'); for (const p of E.P) {
  const t = txt(DP.shotLine(p)), m = p.G ? /([+-]?[\d.]+) goals saved above expected on \d+ shots \((\d+) allowed, ([\d.]+) expected/.exec(t) : /(\d+) goals? on ([\d.]+) expected \( ?([+-]?[\d.]+) ?\)/.exec(t); if (!m) continue;
  ok('shot quality adds up', p.G ? (+m[3] - +m[2]).toFixed(1) === (+m[1]).toFixed(1) : (+m[1] - +m[2]).toFixed(1) === (+m[3]).toFixed(1), p, m[0]);
}
// a player his team drops: the data keeps his old deal, and the page of a free agent said "MNR, already graduated: he signs an ELC", "BID" or "2027 decision";
// his value line ended where his team's did ("now -5.0" under a dynasty value of 0.0). December 25; here with one player of each contract, dropped on the spot
const V = DP.values, kinds = ['BID', 'RFA1', 'ELC1', 'MNR'].map((k) => E.P.filter((p) => p.gm && p.ct === k && p.act27 && V.p[p.id])[0] || E.P.filter((p) => p.gm && p.ct === k && V.p[p.id])[0]).concat(E.P.filter((p) => p.gm && p.ct === 'MNR' && E.graduation(p).status === 'graduated')[0]).filter(Boolean);
for (const p of kinds) {
  const v = V.p[p.id] && V.p[p.id].v, was = p.ct; p.gm = ''; p.DV = 0; if (v) v[v.length - 1] = null;
  const P = txt(DP.playerHtml(p, true)); ok('dropped, his page', /Free agent FA /.test(P) && !new RegExp('Free agent ' + was).test(P) && !/graduated|signs (his|an) ELC|\d{4} decision/.test(P), p, was, P.slice(0, 200));
  DP.CARD_LOOKS.forEach((x) => { const t = txt(DP.quickHtml(p, x[0])); ok('dropped, every design', !/graduate|to graduate/.test(t) && !new RegExp('(Free agent|Contract) ' + was + ' ').test(t), p, was, x[0], t.slice(0, 200)); });
  const l = part('line', p); if (l) ok('dropped, his value line', /now 0\.0 /.test(l) && /the last on file/.test(l), p, l);
}
// a free agent whose NHL games were never read: no "0" made up for him
for (const p of E.P.filter((q) => q.cgps && !q.cgp && !q.gm)) ok('NHL games not on file', /Career NHL GP – no NHL record on file/.test(txt(DP.playerHtml(p, true))), p);
// (each of them has to have been on both for enough players: a text that changed would otherwise pass by not being found)
const least = { 'dynasty value': 500, 'its place': 500, 'season value': 300, salary: 500, 'every season': 300, 'next 7 days': 500, draft: 500, 'beside the bars': 3000, 'above the bars': 500, 'ice time': 300, 'the season before': 25, 'whose next game': 400, 'no bargain': 20, '$0 until': 100, 'straight answers': 300, 'age, every design': 3000, 'shot quality adds up': 500, 'dropped, his page': 4, 'dropped, every design': 40, 'dropped, his value line': 3 }; let n = 0, fails = 0;
Object.keys(least).forEach((k) => { if ((seen[k] || 0) < least[k]) { fails++; console.log('✗ ' + k + ': read on ' + (seen[k] || 0) + ' cards only: has the text changed?'); } });
for (const k in seen) { n += seen[k]; if (bad[k]) { fails += bad[k].length; console.log('✗ ' + k + ': ' + bad[k].length + ' of ' + seen[k] + ' differ'); bad[k].slice(0, 5).forEach((x) => console.log('    ' + x.slice(0, 300))); } }
console.log((fails ? '❌ ' + fails + ' differences: ' : '✅ ') + n + ' numbers on the cards of ' + list.length + ' players say what their pages say'); process.exit(fails ? 1 : 0);
