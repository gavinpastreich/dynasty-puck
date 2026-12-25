// One projected season per player: the pages that show a season total, a rate from here or a shooting % must all say what
// the player's own page says. Draws Players (each view and its CSV), the player page, Compare, Leaderboards (put away), Free
// Agents and Buy Low / Sell High without a browser and reads the numbers off them, for every player with a projection; then
// each team's projected record on the Standings against the simulated seasons. Exits non-zero on failure.
//   node tools/test/check_proj.js        (a few seconds)
// What the fields mean (2026-12-23: Players and Leaderboards had Draisaitl for 50 goals, his own page 58, and Buy Low / Sell
// High had the projection expecting 1.4% shooting from Luke Hughes, not 8.4%):
//   p.p26  a whole season at the rest-of-season rates; its GP = games so far + games left. Neither his season total nor
//          what is left: only the engine reads it, through p.r and p.projGP
//   p.r    those rates, per game from here on
//   DP.finProj(p, i)  where his season ends up: so far + games left x p.r
const fs = require('fs'), path = require('path');
const load = require('./load.js');
const ROOT = path.join(__dirname, '..', '..');
global.location = { hash: '', href: '' }; global.addEventListener = () => {}; global.requestAnimationFrame = () => 0;
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; }, createElement() { return { getContext() { return null; }, style: {} }; }, head: { appendChild() {} }, body: { contains() { return true; } }, documentElement: { dataset: {} } };
const scripts = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])
  .filter((f) => !/auction|live\.js|app\.js|jump\.js|needs\.js/.test(f) && fs.existsSync(path.join(ROOT, f)));
load(scripts.concat('assets/js/parked/leaders.js'));   // Leaderboards is put away, but kept right
const E = DP.E, U = DP.U; E.init();
DP.pageHead = (r) => r;   // (app.js, which knows the pages' names, isn't loaded)
DP.state = Object.assign(DP.state || {}, { team: null });
DP.live = { state: 'off', changes: [] };   // live.js isn't loaded: the nightly data as published
let fails = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fails++; if (fails <= 25) console.log('FAIL', msg); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9);

// ---- a page drawn into a stand-in element; ui.table keeps the table it was given, so its cells can be read
const node = () => { const k = {}; return { innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, querySelector(s) { return s[0] === '[' ? null : (k[s] = k[s] || node()); }, querySelectorAll() { return []; }, addEventListener() {}, appendChild() {}, classList: { toggle() {}, add() {}, remove() {} } }; };
let TABLES = [];
DP.ui.table = (el, o) => { o.cols = o.cols.filter(Boolean); TABLES.push(o); return { update() {}, redraw() {}, state() {} }; };
const draw = (page, q, team) => { TABLES = []; DP.state.team = team || null; const el = node(); DP.pages[page].render(el, { q: q || {}, arg: null, route: page }); DP.state.team = null; return { el, t: TABLES.slice() }; };
const txt = (h) => String(h === null || h === undefined ? '' : h).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const cell = (T, l, p) => { const c = T.cols.find((x) => x.l === l); return c ? txt(c.f ? c.f(p) : c.v(p)) : undefined; }, val = (T, l, p) => T.cols.find((x) => x.l === l).v(p);

// ---- the season total worked out here from what he has and the rates from here, not with the app's own function
const SK = ['GP', 'Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'], GK = ['GP', 'W', 'GAA', 'SV%', 'SHO'];
const RK = [null, 'PtD', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
function season(p, l) {
  const Y = p.ytd || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], left = Math.max(0, p.projGP - Y[0]);
  if (l === 'GP') return p.projGP;
  if (!p.G) return l === '2G+A' ? 2 * season(p, 'G') + season(p, 'A') : Y[SK.indexOf(l)] + left * p.r[RK[SK.indexOf(l)]];
  if (l === 'W') return Y[1] + left * p.r.w;
  if (l === 'SHO') return Y[4] + left * p.r.sho;
  // goals against and 60-minute games so far (from his shots, SV% and GAA), then the games left at his rates
  const sa = p.sa || 0, ga = Math.round(sa * (1 - Y[3])), h = ga ? ga / Y[2] : Y[0];
  return l === 'GAA' ? (ga + left * p.r.gaa) / (h + left) : 1 - (ga + left * p.r.gaa) / (sa + left * p.r.sa);
}

const P = E.P.filter((p) => p.r && p.projGP > 0);
const proj = draw('players', { view: 'proj' }).t[0], rates = draw('players', { view: 'rates' }).t[0], last = draw('players', { view: 'last' }).t[0];
ok(proj.rows.length === P.length && P.length > 300, `players: every player with a projection is listed (${proj.rows.length})`);
ok(rates.rows.length === P.filter((p) => p.p26[0] >= 5).length, `players: per-game rates list everyone projected for 5+ games (${rates.rows.length})`);

let pageCells = 0, cmpCells = 0, maxGap = 0, gapWho = '';
P.forEach((p) => {
  const labs = p.G ? GK : SK.concat(['2G+A']), Y = p.ytd;
  // the player page's table: label -> [shown cells]
  const rows = {}; const tbl = (DP.playerHtml(p, true).match(/<table class="t pstat">[\s\S]*?<\/table>/) || [''])[0];
  const head = [...tbl.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => txt(m[1])), at = head.findIndex((h) => h === 'Final proj' || h === DP.sy(0) + ' proj');
  [...tbl.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].forEach((m) => { const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => txt(x[1])); if (c.length) rows[c[0]] = c; });
  ok(at > 0 && head[at] === (Y ? 'Final proj' : DP.sy(0) + ' proj'), `${p.n}: his page has a projection column`);
  labs.forEach((l) => {
    const want = season(p, l), v = val(proj, l, p), ratio = l === 'GAA' || l === 'SV%';
    // p26 is rounded to 0.01 (rates to 0.001), so the two ways of adding up can differ by a hair
    ok(near(v, want, ratio ? 0.002 : 0.02), `${p.n} ${l}: Players' season projection ${v} = so far + the games left (${want})`);
    if (Y && !ratio && l !== 'Cor') ok(v >= (l === '2G+A' ? 2 * Y[2] + Y[3] : Y[labs.indexOf(l)]) - 1e-6, `${p.n} ${l}: the season projection isn't below what he already has`);
    if (rows[l] && !(l === 'Pt-D' && !p.D)) { pageCells++; const a = rows[l][at], b = cell(proj, l, p); ok(a === b, `${p.n} ${l}: his page says ${a}, the Players list ${b}`); }
    // per game from here: the engine's rates, which the matchups, lineups and values use
    if (l !== 'GP' && l !== '2G+A') { const r = val(rates, l, p), e = p.G ? { W: p.r.w, GAA: p.r.gaa, 'SV%': p.r.sv, SHO: p.r.sho }[l] : p.r[RK[SK.indexOf(l)]]; ok(near(r, e, 1e-9), `${p.n} ${l}: per-game rate ${r} = the engine's ${e}`); }
    if (!ratio && l === 'G' && !p.G) { const d = Math.abs(v - p.p26[2]); if (d > maxGap) { maxGap = d; gapWho = p.n; } }
  });
  ok(near(val(proj, 'GP', p), p.projGP), `${p.n}: projected games are the season's`);
});
ok(pageCells > 3000, `player pages read (${pageCells} cells)`);
// a veteran projected for a handful of games (out for the season): the model gives him no later seasons at all, and his page says that
// the zeros mean unknown (Igor Shesterkin, 5 games and on IR: 0.0 through 2032-33 with nothing beside it. 2026-12-25)
{
  // (since the models of 2026-12-25 only for one who was no regular last season, or, in other words, for a regular of E.SHORT.none and up)
  const says = (p) => /(under 20|up to 10) the model makes no forecast for the later seasons|gave next to nothing in the seasons after, so no later season counts/.test(txt(DP.playerHtml(p, true))), blank = (p) => !p._pros && p.yWar.slice(1).every((w) => w === 0);
  const v = P.filter((p) => p.G && !p._pros && p.projGP >= 40 && p.yWar[1] > 1)[0], q = Object.assign(Object.create(v), { projGP: 5 }); q.yWar = E.projectYears(q).war;
  ok(v && !says(v), `${v && v.n}: a full season projected, no such line`);
  // (and why a good goalie's next season is so much less than this one: only beside a goalie's own path)
  const pack = (p) => /later seasons start closer to an average starter/.test(txt(DP.playerHtml(p, true))), sk = P.find((p) => !p.G && p.projGP >= 60); ok(pack(v) === (E.G_KEEP.share < 1) && !pack(sk), `${v.n}, ${sk.n}: the line about a goalie's later seasons`);
  ok(says(q) === blank(q), `${q.n} with 5 games: later seasons ${q.yWar.slice(1, 4)}, the line ${says(q) ? 'stands' : 'is missing'}`);
  const y = Object.assign(Object.create(v), { projGP: 5, age: 29, dob: null }), o = Object.assign(Object.create(v), { projGP: 5, age: 36, dob: null }); [y, o].forEach((x) => { x.yWar = E.projectYears(x).war; });
  ok(!E.wasRegular(v) || (y.yWar[1] > 0 && !says(y)), `a regular of 29 with 5 games keeps later seasons (${y.yWar.slice(1, 4)}), without the line`);
  ok(!E.wasRegular(v) || (blank(o) && /next to nothing in the seasons after/.test(DP.laterNote(o))), `a regular of 36 with 5 games: none (${o.yWar.slice(1, 4)}), and why: ${DP.laterNote(o)}`);
  P.forEach((p) => ok((DP.laterNote(p) !== '') === (p.projGP < 20 && blank(p)), `${p.n}: the line about later seasons where they are blank, and only there`));
}
E.P.filter((p) => p.s25[0] > 0).slice(0, 400).forEach((p) => (p.G ? GK : SK).forEach((l, i) => ok(val(last, l, p) === p.s25[i], `${p.n} ${l}: last season's total`)));

// ---- Compare, four at a time: the players with the most to disagree about (furthest from a season at their rates), and goalies
const far = P.filter((p) => !p.G && p.ytd).sort((a, b) => Math.abs(season(b, 'G') - b.p26[2]) - Math.abs(season(a, 'G') - a.p26[2])).slice(0, 40);
const gk = P.filter((p) => p.G && p.ytd).sort((a, b) => b.projGP - a.projGP).slice(0, 40), cmp = [];
[far, gk].forEach((L) => { for (let i = 0; i < L.length; i += 4) cmp.push(L.slice(i, i + 4)); });
cmp.forEach((four) => {
  const h = draw('compare', { ids: four.map((p) => p.id).join(',') }).el.innerHTML, R = {};
  [...h.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].forEach((m) => { const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => txt(x[1])); if (c.length) R[c[0]] = c.slice(1); });
  (four[0].G ? GK.slice(1) : SK.slice(1).concat(['2G+A'])).filter((l) => l !== 'Pt-D' || four.some((p) => p.D)).forEach((l) => {
    const c = R[l + ' (proj)']; ok(c && c.length === four.length, `compare: a ${l} row`);
    if (c) four.forEach((p, i) => { cmpCells++; const a = parseFloat(c[i].replace(/,/g, '')), v = val(proj, l, p), d = (c[i].split('.')[1] || '').length; ok(near(a, v, 0.5 * Math.pow(10, -d) + 1e-6), `${p.n} ${l}: Compare says ${c[i]}, the Players list ${cell(proj, l, p)}`); });
  });
});

// its other two views: what he has, and what is left (the two add up to the season; a goalie's rates are the rest-of-season ones)
{
  const rows = (four, s) => { const R = {}; [...draw('compare', { ids: four.map((p) => p.id).join(','), s }).el.innerHTML.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].forEach((m) => { const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => txt(x[1])); if (c.length) R[c[0]] = c.slice(1).map((x) => parseFloat(x.replace(/,/g, ''))); }); return R; };
  [far.slice(0, 4), far.slice(4, 8), gk.slice(0, 4)].forEach((four) => {
    const all = rows(four, ''), left = rows(four, 'rest'), so = rows(four, 'far');
    (four[0].G ? ['W', 'SHO'] : SK.slice(1).filter((l) => l !== 'Pt-D' || four.some((p) => p.D))).concat(['Games']).forEach((l) => four.forEach((p, i) => ok(near(left[l + ' (left)'][i] + so[l + ' (so far)'][i], all[l + ' (proj)'][i], 1.01), `${p.n} ${l}: ${so[l + ' (so far)'][i]} so far + ${left[l + ' (left)'][i]} left = ${all[l + ' (proj)'][i]}`)));
    if (four[0].G) four.forEach((p, i) => ok(near(left['GAA (left)'][i], p.r.gaa, 0.006) && near(so['SV% (so far)'][i], p.ytd[3], 0.0006), `${p.n}: rates left and so far`));
  });
}

// ---- Leaderboards (or the Dashboard, where they're shown there): the top five of every category are the Players list's
{
  let box = draw('leaders').el.querySelector('#leaders').innerHTML;
  if (!box) { const sc = DP.league.score; DP.league.score = null; box = draw('home').el.querySelector('#leaders').innerHTML; DP.league.score = sc; }   // (without the live week's card)
  const blocks = [...box.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3><ol[^>]*>([\s\S]*?)<\/ol>/g)];
  ok(blocks.length === 15, `leaderboards: 15 categories (${blocks.length})`);
  blocks.forEach((b) => {
    const l = txt(b[1]), low = l === 'GAA', goalie = ['W', 'GAA', 'SV%', 'SHO'].includes(l);
    const pool = P.filter((p) => p.G === goalie && (l !== 'Pt-D' || p.D) && (!(low || l === 'SV%') || p.projGP >= 30)).sort((x, y) => (low ? 1 : -1) * (val(proj, l, x) - val(proj, l, y))).slice(0, 5);
    const shown = [...b[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => ({ id: (m[1].match(/data-pid="([^"]+)"/) || [])[1], v: txt((m[1].match(/<span class="muted">([\s\S]*?) · /) || [])[1]) }));
    ok(shown.length === 5 && shown.every((s, i) => U.esc(pool[i].id) === s.id || near(val(proj, l, pool[i]), val(proj, l, E.byId[s.id] || pool[i]))), `leaderboards ${l}: the Players list's top five`);
    shown.forEach((s, i) => ok(s.v === cell(proj, l, pool[i]), `leaderboards ${l} #${i + 1} ${pool[i].n}: ${s.v}, the Players list says ${cell(proj, l, pool[i])}`));
  });
}

// ---- Free Agents: its season totals
{
  const T = draw('fa').t.slice(-1)[0];
  T.rows.forEach((p) => [['G', p.G ? 'W' : 'G'], ['A', 'A'], ['Hit', 'Hit'], ['Blk', 'Blk']].forEach((x) => { if (p.G && x[0] !== 'G') return; const a = cell(T, x[0], p), b = cell(proj, x[1], p); ok(a === b, `free agents: ${p.n} ${x[1]} ${a}, the Players list ${b}`); }));
}

// ---- Buy Low / Sell High: the shooting % the projection assumes from here is the per-game view's goals over its shots, and
// playing the season out at it gives the season projection
{
  const L = DP.luck().rows.filter((r) => r.kind === 'S'), shown = L.filter((r) => r.ros !== null);
  ok(!L.length || shown.length >= 0.9 * L.length, `buy low: a projected shooting % for nearly everyone with games left (${shown.length} of ${L.length})`);
  shown.forEach((r) => {
    const p = r.p, want = val(rates, 'G', p) / val(rates, 'SOG', p), dg = season(p, 'G') - p.ytd[2], ds = season(p, 'SOG') - p.ytd[5];
    ok(near(r.ros, want, 1e-9), `buy low: ${p.n} the projection assumes ${(100 * r.ros).toFixed(1)}%, his per-game projection says ${(100 * want).toFixed(1)}%`);
    if (ds > 5) ok(near(r.ros, dg / ds, 0.004), `buy low: ${p.n} ${(100 * r.ros).toFixed(1)}% = the goals over the shots still to come (${(100 * dg / ds).toFixed(1)}%)`);
    ok(DP.luckWhy(r).includes('projected at ' + U.pct(want, 1) + ' from here'), `buy low: ${p.n}'s line on the Team Hub and The Weekly`);
  });
}

// ---- Hot & Cold: a goalie's projected save % is the Player Rater's (the preseason one at this season's scoring level), so
// goalies as a group aren't all "cold" (2026-12-23: 41 goals below their projections between them, over two weeks)
{
  const G = E.P.filter((p) => p.G && p.pre).map((p) => ({ p, f: DP.formOf(p), r: DP.raterPre.G(p) })).filter((x) => x.f && !x.f.lgAvg && x.r);
  G.forEach((x) => ok(near(x.f.svP, x.r[3], 1e-9) && near(x.f.gaaP, x.r[2], 1e-9), `hot & cold: ${x.p.n} projected ${x.f.svP.toFixed(4)}, ${x.f.gaaP.toFixed(2)}, the Player Rater says ${x.r[3].toFixed(4)}, ${x.r[2].toFixed(2)}`));
}

// ---- a team's projected final record on the Standings (the expected result of every matchup left) and the average of the
// simulated seasons say about the same
{
  const X = {}; const T = E.baseSim(); E.expStandings.forEach((r) => { X[r.t] = r; });
  T.forEach((r) => ok(Math.abs(r.W - X[r.t].W) < 2 && Math.abs(r.pct - X[r.t].pct) < 0.006, `season sim: ${U.teamName(r.t)}'s simulated average is within two categories of its projected record (${r.W.toFixed(1)} and ${X[r.t].W.toFixed(1)} wins)`));
}

// ---- nothing else shows p.p26: a new page that reads it is asked to use DP.finProj (a season total) or p.r (from here)
{
  const FINE = { 'engine.js': 'turns it into p.r and p.projGP', 'player.js': 'DP.finProj', 'player-page.js': 'players like him: both at their current rates', 'pages-players.js': 'the per-game view, and the 30-game floor for GAA and SV%',
    'pages-agedrift.js': 'next season against this one, both at his current rates', 'pages-form.js': 'preseason, with no games yet', 'pages-rater.js': 'preseason, with no games yet',
    'pages-info.js': 'reading in an uploaded projection', 'pages-overview.js': 'only when an older offline copy has no DP.finProj' };
  const dir = path.join(ROOT, 'assets', 'js');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !FINE[f]).forEach((f) => ok(!/\bp26\b/.test(fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')), `${f} reads p.p26, a whole season at the rest-of-season rates: show DP.finProj(p, i) for a season total or p.r for a rate from here (or list it in check_proj.js with the reason)`));
}
console.log(`biggest gap between a season at his rates and where his season ends up: ${gapWho}, ${maxGap.toFixed(1)} goals; ${cmpCells} Compare cells read`);
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
