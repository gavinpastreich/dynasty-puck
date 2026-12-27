// The teams' own badges (assets/js/badge.js and badge-art.js, teams[].badge in config/league.json), about 20 seconds:
//   node tools/test/check_badge.js        (the page where they are designed: badge_check.js)
// 1. a code is read strictly, and what was read writes the same code again; tools/league_notes.py knows the same shapes, patterns and drawings
// 2. every shape with every pattern, letters and drawing, with a ribbon and without, large and small, in 400 pairs of colors: the letters can be read
//    (4.5 to 1, and 4 to 1 for color-blind eyes), nothing leaves the box, letters stay inside the shape and off the pattern below them, the edge shows
//    on dark and on white. A logo without a frame: its outline or what is in it shows on both
// 3. without a badge the site's HTML is what it always was
const path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const B = require('../../assets/js/badge.js'), P = require('../../assets/js/paint.js');
const ALSO = B.SYMBOLS.length; global.window = { BADGE: B }; require('../../assets/js/badge-art.js'); const ART = global.window.BADGE_ART; delete global.window;
let n = 0, fails = 0; const ok = (c, m, more) => { n++; if (!c) { fails++; if (fails <= 25) console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 400)); } };
const S = B.SHAPES.map((x) => x[0]), T = B.PATTERNS.map((x) => x[0]), D = B.SYMBOLS.map((x) => x[0]);

// ---- the code
const GOOD = 'shield-stripe-0b2a5c-f2b632-crown'; ok(S.length === 12 && T.length === 12 && ALSO === 16 && D.length === 16 + Object.keys(ART).length && D.length > 100 && new Set(D).size === D.length && D.every((x) => /^[a-z]{4,10}$/.test(x)), 'twelve shapes, twelve patterns, sixteen drawings and those of badge-art.js; a drawing\'s name can\'t be mistaken for letters', [S.length, T.length, ALSO, D.length]);
ok(B.SYMBOLS.every((x) => x[1] && x[1].length < 26) && new Set(B.SYMBOLS.map((x) => x[1])).size === D.length && Object.values(ART).every((x) => /^M[-0-9.,MLCQZ]+Z$/.test(x[1]) && x[1].length < 9000 && x[2] && x[3] === x[3].toLowerCase()), 'each with a name of its own, a closed path and a group', D.filter((k) => ART[k] && !/^M[-0-9.,MLCQZ]+Z$/.test(ART[k][1])));
{ const f = 'free-plain-14613a-ffd54a-', x = B.read(f + 'gator-WG'); ok(x && x.y === 'gator' && x.l === 'WG' && B.code(x) === f + 'gator-WG' && B.code(B.read(f + 'crown')) === f + 'crown' && !B.read(f + 'crown-') && !B.read(f + 'crown-WXYZ') && !B.read(f + 'WG-crown') && !B.read(f + 'crown-W G'), 'a drawing with letters'); ok(!B.read(f + 'nothing') && B.read(f + 'nothing', true).a === '#14613a' && !B.read(f + 'no thing', true) && !B.read('triangle-plain-14613a-ffd54a-nothing', true), 'a drawing that isn\'t here: only when asked to');
  const had = B.SYMBOLS.length; B.more({ toolonganame: 'M0,0Z', evil: 'M0,0"/><script>Z', okay: 7, crown: ['No', 'M0,0L1,1Z', 'x'], constructor: 'M0,0Z' }); ok(B.SYMBOLS.length === had && !B.read(f + 'evil') && !B.read(f + 'okay') && B.SYMBOLS.find((z) => z[0] === 'crown')[1] === 'Crown', 'and only a path can be added, never in place of one that is there'); }
S.forEach((s) => T.forEach((p) => ['A', 'B7', 'SPG', D[(S.indexOf(s) * 12 + T.indexOf(p)) % D.length], 'bear-SPG'].forEach((m) => { const c = `${s}-${p}-0b2a5c-f2b632-${m}`, b = B.read(c); ok(b && B.code(b) === c && b.s === s && b.p === p && [b.y, b.l].filter(Boolean).join('-') === m && c.length < 48, 'reads and writes ' + c); })));
ok(JSON.stringify(B.read(GOOD.toUpperCase())) === JSON.stringify(B.read(GOOD)) && B.code(B.read('shield-stripe-0b2a5c-f2b632-spg')) === 'shield-stripe-0b2a5c-f2b632-SPG', 'large or small letters: the same badge');
const BAD = ['', ' ', null, undefined, 7, {}, [], [GOOD], true, 'shield', GOOD + ' ', ' ' + GOOD, GOOD + '\n', GOOD + '-', GOOD + '-wxyz', GOOD + '-star', GOOD.replace('crown', 'crow'), GOOD.replace('crown', 'constructor'), GOOD.replace('shield', 'valueOf'), GOOD.replace('stripe', 'toString'), GOOD.replace('shield', 'triangle'), GOOD.replace('stripe', 'stripes'), GOOD.replace('0b2a5c', '#0b2a5c'),
  GOOD.replace('0b2a5c', '0b2a5'), GOOD.replace('0b2a5c', '0b2a5g'), GOOD.replace('0b2a5c', 'fff'), GOOD.replace('crown', ''), GOOD.replace('crown', 'A B'), GOOD.replace('crown', '<b>'), GOOD.replace('crown', '\u00c9'), GOOD.replace('crown', '\u212a'), GOOD.replace('shield', '\u017fhield'), 'a'.repeat(1e6), '<img src=x onerror=alert(1)>'];
BAD.forEach((x) => ok(B.read(x) === null, 'not a badge', String(x).slice(0, 60)));
const py = cp.spawnSync('python3', ['-c', 'import json, sys; sys.path.insert(0, "tools"); import league_notes as N; print(json.dumps([N.SHAPES, N.PATTERNS, list(N.DRAWINGS) + list(N.ART), [N.badge(x) for x in json.load(sys.stdin)], [N.read({"teams": [{"name": "A team", "badge": b}]}, 2026).get("setNotes") for b in ("shield", "", "' + GOOD + '")], [N.badge_of(b) for b in ("free-plain-14613a-ffd54a-Gator-WG", "' + GOOD + '", "x")]]))'],
  { cwd: ROOT, encoding: 'utf8', input: JSON.stringify([GOOD, GOOD.toUpperCase(), 'square-plain-000000-ffffff-A7'].concat(BAD.map((x) => (x === undefined ? null : x)))), env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' }) }), Y = JSON.parse(py.stdout || '[[],[],[],[],[],[]]');
ok(Y[0].join() === S.join() && Y[1].join() === T.join() && Y[2].join() === D.join(), 'the build knows the same words (SHAPES, PATTERNS, DRAWINGS in tools/league_notes.py)', py.stderr);
ok(Y[3].slice(0, 3).every(Boolean) && Y[3].length === BAD.length + 3 && Y[3].slice(3).every((x) => x === ''), 'and lets the same codes through', Y[3]);
ok(JSON.stringify(Y[5]) === JSON.stringify([{ badge: 'free-plain-14613a-ffd54a-Gator-WG', art: ART.gator[1] }, { badge: GOOD }, {}]), 'a drawing of badge-art.js comes along in data/league.js', JSON.stringify(Y[5]).slice(0, 200));
ok(Y[4][0] && Y[4][0].length === 1 && /A team/.test(Y[4][0][0]) && !Y[4][1] && !Y[4][2], 'one that can\'t be read is said on Commissioner Checks, by the team\'s name', Y[4]);

// ---- the drawing. Points of a path as they are drawn (a letter's line in steps, with its thickness around it), and whether an outline holds them
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const gap = (p, poly) => Math.min(...poly.map((b, i) => { const a = poly[(i || poly.length) - 1], d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1))); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); }));
const loops = (d) => d.split(/(?=M)/).filter(Boolean).map((x) => B.points(x));
const lines = (d) => loops(d).map((q) => { const o = []; q.forEach((p, i) => { const a = q[i - 1] || p, k = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 1.5) || 1; for (let t = 1; t <= k; t++) o.push([a[0] + (p[0] - a[0]) * t / k, a[1] + (p[1] - a[1]) * t / k]); }); return o; });
const around = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const drawnAt = (x) => (x.s ? lines(x.d).flat().flatMap((p) => around.map((q) => [p[0] + q[0] * x.w / 2, p[1] + q[1] * x.w / 2])) : lines(x.d).flat());
const eyes = ['protan', 'deutan', 'tritan', 'none'], seen = (c, e) => P.unlab(P.seen(c, e)), con = P.contrast, memo = {}, worst = (a, b) => memo[a + b] || (memo[a + b] = Math.min(...eyes.map((e) => con(seen(a, e), seen(b, e)))));
const MARKS = ['A', 'W', 'BB', 'WM', 'SPG', 'MWM', '111'].concat(D.slice(0, 16), 'wolf-W', 'kangaroo-MWM', 'viking-11'), MORE = D.slice(16);
let low = 99, lowEye = 99, count = 0; const out = { word: [], box: [], shape: [], pat: [], ink: [], eye: [], edge: [], two: [] };
// 1. where everything is: colors that need a rim around everything, and two where the letters get an edge or lose the pattern
[['101418', '14213d'], ['c23b12', 'ffd54a'], ['ffffff', 'f4e9c8']].forEach(([a, b]) => S.forEach((s, si) => T.forEach((p, pi) => MARKS.concat(a !== 'c23b12' ? [] : MORE.filter((x, i) => (i + si + pi) % 4 === 0)).forEach((m) => [false, true].forEach((small) => {
  const c = `${s}-${p}-${a}-${b}-${m}`, name = c + (small ? ' small' : ''), L = B.parts(B.read(c), small), svg = B.svg(B.read(c), small); count++;
  if (/NaN|undefined|Infinity|null/.test(svg) || !/^<svg viewBox="0 0 48 48" aria-hidden="true"/.test(svg)) out.box.push(name + ' ' + svg.slice(0, 90));
  L.forEach((x) => { if (x.all && !x.r && !x.m) return; if (drawnAt(x).some((q) => q[0] < -0.4 || q[0] > 48.4 || q[1] < -0.4 || q[1] > 48.4)) out.box.push(name + ' ' + x.d.slice(0, 40)); });
  // what the letters stand on: the last filled outline before them that isn't a pattern
  const w = L.findIndex((x) => x.word); if (/-.*-.*-.*-.*-/.test(m + c) && (w > 0) === small) out.word.push(name); if (w > 0) { const on = loops(L[w - 1].d)[0]; if (drawnAt(L[w]).some((q) => !inside(q, on))) out.word.push(name + ' over its ribbon'); }
  if (s === 'free') return;
  const i = L.findIndex((x) => x.mark), M = drawnAt(L[i]), hasPat = L.pattern && p !== 'ring', bg = L.slice(0, i).filter((x) => x.f), face = loops(bg[bg.length - (hasPat ? 2 : 1)].d)[0], away = Math.max(0, ...M.filter((q) => !inside(q, face)).map((q) => gap(q, face)));
  if (away > 0.6) out.shape.push(name + ' ' + away.toFixed(2));
  if (hasPat && /stripe|chevron|checks/.test(p)) { const pieces = loops(bg[bg.length - 1].d); if (M.some((q) => pieces.some((o) => inside(q, o)))) out.pat.push(name); }
})))));
ok(!out.word.length, 'the letters of a drawing are on its ribbon, on the large badge only', out.word.slice(0, 5).concat(out.word.length)); ok(!out.box.length, 'nothing leaves the box', out.box.slice(0, 5).concat(out.box.length)); ok(!out.shape.length, 'letters and drawings stay inside the shape', out.shape.slice(0, 8).concat(out.shape.length)); ok(!out.pat.length, 'and off a stripe, chevron or checks below them', out.pat.slice(0, 5).concat(out.pat.length));
// 2. colors: every pair of twenty, both ways
const COL = 'ffffff f4e9c8 b9c3cf f2b632 ffe45c ff9d4d ffb3d6 8fc8ff a6f0df 7d8590 c23b12 d3122a 8c1f2f 008a2e 0b6b6b 1450a3 5a37a8 6b4a00 14213d 000000'.split(' ');
COL.forEach((a) => COL.forEach((b) => ['plain', 'ring', 'stripe', 'half'].forEach((p) => ['square', 'puck', 'free'].forEach((s) => ['SPG', 'bear', 'bear-SPG'].forEach((m) => [false, true].forEach((small) => {
  const c = `${s}-${p}-${a}-${b}-${m}`, name = c + (small ? ' small' : ''), L = B.parts(B.read(c), small), on = L.edge ? [L.edge] : L.on; count++;
  on.forEach((x) => { const k = con(L.ink, x); low = Math.min(low, k); if (k < 4.5) out.ink.push(name + ' ' + k.toFixed(2)); const y = worst(L.ink, x); lowEye = Math.min(lowEye, y); if (y < 4) out.eye.push(name + ' ' + y.toFixed(2)); });
  if (L.word) { const k = con(L.word, L.band), y = worst(L.word, L.band); low = Math.min(low, k); lowEye = Math.min(lowEye, y); if (k < 4.5) out.ink.push(name + ' ribbon ' + k.toFixed(2)); if (y < 4) out.eye.push(name + ' ribbon ' + y.toFixed(2)); }
  if (s === 'free') { ['#161b22', '#ffffff'].forEach((pg) => { if (Math.max(con(L.ink, pg), con('#' + a, pg)) < 2) out.edge.push(name + ' on ' + pg); }); return; }
  if (L.edge && small) out.ink.push(name + ': an edge around letters that small');
  const im = L.findIndex((x) => x.mark); if (L.edge && !(L[im - 1].all && L[im - 1].s === L.edge && / fill="#[0-9a-f]{6}" stroke=/.test(B.svg(B.read(c), small)))) out.ink.push(name + ': a fleck of the pattern inside the letters');
  // its outline: the first thing drawn, and the second color where that reaches the edge, on a dark card and on a white one
  const rim = L[0].f; if (con(rim, '#161b22') < 1.3 || con(rim, '#ffffff') < 1.3) out.edge.push(name + ' ' + rim);
  if (a !== b && P.far('#' + a, '#' + b) > 20 && p !== 'plain' && !small && !L.pattern) out.two.push(name);
}))))));
ok(!out.ink.length, 'letters and drawings: 4.5 to 1 on whatever is right behind them (least ' + low.toFixed(2) + ')', out.ink.slice(0, 6).concat(out.ink.length)); ok(!out.eye.length, 'and never under 4 to 1 for color-blind eyes (least ' + lowEye.toFixed(2) + ')', out.eye.slice(0, 6).concat(out.eye.length));
ok(!out.edge.length, 'the outline shows on a dark page and on a white one', out.edge.slice(0, 6).concat(out.edge.length)); ok(!out.two.length, 'a large one always has its pattern', out.two.slice(0, 6));
// 3. two badges side by side
const X = B.read(GOOD), far = (c) => B.apart(X, B.read(c)); ok(far(GOOD) === 0 && far('shield-stripe-0b2a5c-f2b632-star') === 5 && far('shield-stripe-0c2b5e-f2b632-crown') < 5 && far('circle-ring-0b2a5c-f2b632-crown') < 8 && far('shield-stripe-c23b12-f2b632-crown') > 20, 'how much two look alike: the first color most');

// ---- the site: exactly the old HTML without a badge, or with one that can't be read; the drawn one in the same place with one
require('./load.js')(['data/league.js', 'data/prospects.js', 'assets/js/util.js', 'assets/js/engine.js']); const DP = window.DP, U = DP.U; window.PAINT = P; window.BADGE = B;
const old = (t, size) => '<span class="tbadge' + (size ? ' ' + size : '') + '" style="--tc:' + U.teamColor(t) + '" aria-hidden="true">' + U.esc(U.teamAbbr(t)) + '</span>', G = DP.meta.gms, each = (f) => G.every((g) => ['', 'sm', 'lg', 'xl'].every((s) => f(g, s))), own = G.map((g) => g.badge); G.forEach((g) => delete g.badge);
ok(each((g, s) => U.teamBadge(g.code, s) === old(g.code, s)), 'no badge in the settings: every team\'s square as it always was');
G.forEach((g, i) => { g.badge = [GOOD + 'x', 7, null, {}, '<b>'][i % 5]; }); ok(each((g, s) => U.teamBadge(g.code, s) === old(g.code, s)), 'one that can\'t be read: the same');
window.BADGE = undefined; G.forEach((g) => { g.badge = GOOD; }); ok(each((g, s) => U.teamBadge(g.code, s) === old(g.code, s)), 'a saved copy of the site without badge.js: the same'); window.BADGE = B;
ok(each((g, s) => { const h = U.teamBadge(g.code, s); return h === '<span class="tbadge drawn' + (s ? ' ' + s : '') + '" aria-hidden="true"><i>' + U.esc(U.teamAbbr(g.code)) + '</i>' + B.svg(X, !/l/.test(s)) + '</span>'; }), 'one that can: drawn, the small way at the small sizes');
// tried on this device: only that team, and only until the settings have another one
G.forEach((g) => delete g.badge); const t = G[3].code, u = G[4].code; U.tryBadge({ t, b: GOOD, was: '' }); ok(/drawn/.test(U.teamBadge(t)) && U.teamBadge(u) === old(u, ''), 'tried on the device: that team\'s, nobody else\'s');
G[3].badge = 'circle-plain-c23b12-ffffff-AB'; ok(U.badgeOf(t).s === 'circle', 'the settings get a badge for the team: that one from then on'); delete G[3].badge; U.tryBadge(null); ok(U.teamBadge(t) === old(t, ''), 'switched off: the square again');
G.forEach((g, i) => { if (own[i]) g.badge = own[i]; }); G.forEach((g) => { if (g.badge) ok(B.read(g.badge) && Object.values(B.read(g.badge)).includes(U.teamColor(g.code).toLowerCase()), g.name + ': the badge in the settings can be read and has the team\'s color', g.badge); });
console.log(`${fails ? '✗' : '✓'} ${n - fails}/${n} badge checks passed (${count} badges drawn; letters at least ${low.toFixed(2)} to 1, ${lowEye.toFixed(2)} for color-blind eyes)`); process.exit(fails ? 1 : 0);
