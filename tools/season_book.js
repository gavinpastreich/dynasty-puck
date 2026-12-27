// The league's past seasons. When a new season starts, HQ starts over: tables, records, playoffs and the season in review
// are all about the season going on. This keeps the finished one, for the Record Book's "Past seasons" view:
//   raw/seasons/<season>.json   one season for good: names and colors as they were, the final table, the playoffs, the
//                               records, the auction price line, and every card of its review, as rows (the page's own, assets/js/pages-review.js)
//   data/seasons/<season>.js    the same for the site, read when somebody opens that season
//   data/seasons.js             a few lines per season: champion, table, records
//
//   node tools/season_book.js           the nightly, after the value history. Files this season from the night its regular
//                                       season is over, again every night until a week after the final
//   node tools/season_book.js --check   builds this season's book as it stands today, says what is in it, writes nothing
//
// A season from before HQ can be typed in by hand: raw/seasons/2025-26.json with {"season", "champion", "runnerUp",
// "first", "table": [["Team", W, L, T], ...], "note"}, everything but the season optional (docs/COMMISSIONER.md "Past seasons").
// A finished season's file is never replaced by one that knows less. docs/BUILD_NOTES.md "Past seasons"
const fs = require('fs'), path = require('path');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..'), at = (f) => path.join(ROOT, f), RAW = at('raw/seasons'), CHECK = process.argv.includes('--check');
const pad = (n) => (n < 10 ? '0' : '') + n;

// the site's own code, without a browser
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
global.window = global; global.self = global;
const run = (f) => (0, eval)(fs.readFileSync(at(f), 'utf8') + '\n//# sourceURL=' + f), opt = (f) => { if (fs.existsSync(at(f))) run(f); };
run('data/league.js'); run('data/prospects.js'); opt('data/career.js'); opt('data/values.js');
['util', 'engine', 'ui', 'charts', 'dash', 'pages-overview', 'pages-trade', 'pages-weekly', 'pages-season', 'pages-race', 'pages-records', 'pages-movers', 'pages-flow', 'pages-wire', 'pages-power', 'player', 'player-page', 'pages-regret', 'pages-grades', 'pages-scorecard', 'pages-feed', 'pages-trophies', 'pages-review'].forEach((f) => run('assets/js/' + f + '.js'));
const DP = global.DP, E = DP.E, U = DP.U; DP.state = DP.state || {}; if (process.env.DP_NOW) DP.nowOverride = process.env.DP_NOW;   // (DP_NOW: another day, for the test)
E.init();

/** A card as plain data: players by id and name, teams by code and name, week links as words. */
function pack(c) {
  if (!c) return null;
  // "4.3 now" is tonight on the page and the season's end here
  const then = (x) => x.replace(/(\d) now\b/g, '$1 at the end').replace(' and tonight;', ' and at the season\'s end;').replace('ELC contract now.', 'ELC contract at the end.');
  const part = (x) => (typeof x === 'string' ? then(x) : Array.isArray(x) ? x.map((y) => (typeof y === 'string' ? then(y) : y.p ? { p: y.p.id, n: y.p.n } : y.t ? { t: y.t, n: U.teamName(y.t) } : y.s)) : x);
  const o = { id: c.id, title: c.title, sub: c.sub, rows: c.rows.map((r) => { const x = Object.assign({}, r); ['text', 'sub'].forEach((k) => { if (x[k] !== undefined) x[k] = part(x[k]); }); return x; }) };
  if (c.t) o.t = c.t;
  if (c.note && c.id !== 'team') o.note = then(c.note);
  return o;
}
/** The auction this season's prices go by: the summer, its contracts and money, $M per win of three-season value, the cap space and
 *  value on the market then, and how far prices land from the line. Undefined when there is none (E.auction.none). */
function priceLine() {
  const A = E.auction || {}, o = {}; if (!(A.k > 0) || !A.y) return undefined;
  ['y', 'n', 'spent', 'k', 'space26', 'supply26', 'lo', 'hi', 'lo10', 'hi90'].forEach((k) => { o[k] = +A[k].toFixed(6); }); return o;
}
/** This season's book as the data stands, or null before week 1 is on file. */
function book() {
  const R = DP.review, y = R.base(); if (!y.n) return null;
  const weeks = y.W.map((w) => { const f = 'data/weeks/w' + pad(w.n) + '.js'; opt(f); return (DP.weekDetail || {})[w.n]; }).filter(Boolean);
  if (weeks.length !== y.n) throw new Error('the lines of ' + (y.n - weeks.length) + ' of ' + y.n + ' weeks are missing in data/weeks');
  R.more(y, weeks);
  const cards = {}, team = {};
  Object.keys(R.card).forEach((k) => { const c = pack(R.card[k](y)); if (c) cards[k] = c; });
  E.teams.forEach((t) => { team[t] = pack(R.team(y, t)); });
  const last = E.NW - 1, fin = y.champ && E.poPairs(last)[0], sc = fin && E.poScore(fin[0], fin[1], last), up = fin && fin[0] !== y.champ, RD = DP.recordData();
  const teams = {}; E.teams.forEach((t) => { teams[t] = { n: U.teamName(t), c: U.teamColor(t), a: U.teamAbbr(t), b: U.badgeCode(t) || undefined }; });
  return {
    season: DP.sy(0), built: DP.meta.built, weeks: y.n, done: y.champ ? 2 : y.seeds ? 1 : 0, teams,   // done: 1 = regular season over, 2 = champion known
    champion: y.champ || null, runnerUp: fin ? (up ? fin[0] : fin[1]) : null, final: sc ? (up ? [sc[1], sc[0]] : sc) : null, seeds: y.seeds ? y.seeds.slice(0, (DP.meta.playoffs || {}).teams || 8) : null,
    table: y.table.map((r) => [r.t, r.W, r.L, r.T]),
    // each category's best single week: [category, number, [team, week], the teams level with it]
    records: RD.cats.filter((x) => x.best).map((x) => [E.CATS[x.c].k, +x.best.v.toFixed(4), [x.best.t, x.best.n]].concat(x.best.tied.length ? [x.best.tied.map((o) => [o.t, o.n])] : [])),
    streak: RD.streaks.slice().sort((a, b) => b.bestW - a.bestW).slice(0, 1).map((s) => [s.t, s.bestW])[0],
    // the auction price line as the season ended (engine.js calibrateAuction), for the next one until its own auction is on file
    auction: priceLine(),
    cards, team, teamNote: R.team(y, E.teams[0]).note,
  };
}
const txt = (o) => JSON.stringify(o).replace(/,"(teams|table|records|auction|cards|team|teamNote)":/g, ',\n"$1":') + '\n';
/** A book typed in by hand, in the same shape: team names become codes where the league still has them. */
function tidy(b, file) {
  const code = {}, old = (JSON.parse(fs.readFileSync(at('config/league.json'), 'utf8')).oldTeamNames) || {}, teams = Object.assign({}, b.teams), low = (s) => String(s).trim().toLowerCase();
  E.teams.forEach((t) => { code[low(t)] = t; code[low(U.teamName(t))] = t; }); Object.keys(old).forEach((n) => { if (typeof old[n] === 'string' && !code[low(n)]) code[low(n)] = old[n]; });
  Object.keys(teams).forEach((t) => { code[low(t)] = t; });
  const of = (x) => { if (!x) return null; const t = code[low(x)] || String(x).trim(); if (!teams[t]) teams[t] = E.teams.includes(t) ? { n: low(x) === low(t) ? U.teamName(t) : String(x).trim(), c: U.teamColor(t), a: U.teamAbbr(t), b: U.badgeCode(t) || undefined } : { n: String(x).trim() }; return t; };
  if (!/^\d{4}-\d\d$/.test(b.season || '') || file !== b.season + '.json') throw new Error('"season" has to be the file\'s name, like 2025-26');
  const o = Object.assign({ weeks: 0, done: b.champion ? 2 : 1, records: [], seeds: null, final: null }, b);
  o.champion = of(b.champion); o.runnerUp = of(b.runnerUp); o.table = (b.table || []).map((r) => [of(r[0])].concat(r.slice(1, 4).map(Number)));
  if (o.table.some((r) => r.length !== 4 || !r.slice(1).every(Number.isFinite))) throw new Error('a row of "table" isn\'t ["Team", wins, losses, ties]');
  if (b.first) o.first = of(b.first);
  o.teams = teams; return o;
}
module.exports = { book, tidy, pack };
if (require.main !== module) return;

const now = book(), size = (o) => Math.round(JSON.stringify(o).length / 1024) + ' KB';
if (CHECK) {
  if (!now) { console.log(DP.sy(0) + ': no week finished yet, nothing to keep'); process.exit(0); }
  console.log(`${now.season}: ${now.weeks} weeks, ${['still going', 'regular season over', 'champion ' + U.teamName(now.champion)][now.done]}, ${Object.keys(now.cards).length} cards, ${Object.keys(now.team).length} teams, ${now.records.length} records, ${size(now)}`);
  process.exit(0);
}
if (now && now.done) {
  const f = path.join(RAW, now.season + '.json'), was = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  // a week after the final (Fantrax's stat corrections are in by then) the book is closed: summer trades belong to the next season
  const shut = was && was.done === 2 && E.now().toISOString().slice(0, 10) > new Date(Date.parse(E.weeks[E.NW - 1].end + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
  if (shut && !process.argv.includes('--again')) console.log(`${now.season} is on file and closed (--again files it once more)`);
  else if (was && (was.done > now.done || was.weeks > now.weeks)) console.log(`${now.season}: tonight's book knows less than the one on file (${was.weeks} weeks), which stays`);
  else { fs.mkdirSync(RAW, { recursive: true }); fs.writeFileSync(f, txt(now)); console.log(`${now.season} is filed: ${now.weeks} weeks${now.champion ? ', champion ' + U.teamName(now.champion) : ''}, ${size(now)}`); }
}
const list = [], bad = [];
(fs.existsSync(RAW) ? fs.readdirSync(RAW) : []).filter((f) => f.endsWith('.json')).sort().forEach((f) => {
  try { list.push(tidy(JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8')), f)); } catch (e) { bad.push('raw/seasons/' + f + ': ' + e.message); }
});
if (list.length) {
  fs.mkdirSync(at('data/seasons'), { recursive: true });
  const js = (k, v) => '/* generated by tools/season_book.js - do not edit */\nwindow.DP=window.DP||{};' + k + '=' + JSON.stringify(v) + ';\n';
  list.forEach((b) => { if (b.cards) fs.writeFileSync(at('data/seasons/' + b.season + '.js'), js('DP.seasonBook=DP.seasonBook||{};DP.seasonBook[' + JSON.stringify(b.season) + ']', { teams: b.teams, cards: b.cards, team: b.team, teamNote: b.teamNote })); });
  fs.writeFileSync(at('data/seasons.js'), js('DP.seasons', list.map((b) => { const o = Object.assign({ read: b.cards ? 1 : 0 }, b); ['cards', 'team', 'teamNote', 'built', 'auction'].forEach((k) => delete o[k]); return o; })));
  console.log('data/seasons.js: ' + list.map((b) => b.season).join(', '));
} else console.log(DP.sy(0) + ' isn\'t over and no earlier season is on file: nothing to write');
bad.forEach((m) => console.log('::warning title=A past season can\'t be read::' + m));
