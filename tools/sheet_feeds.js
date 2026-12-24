// The league's numbers as small CSV files at addresses that never change, so a Google Sheet or Excel can read them:
//   =IMPORTDATA("https://gavinpastreich.github.io/dynasty-puck/sheet/rosters.csv")
// Written at every deploy (tools/assemble_site.sh) from the data files and the engine the site itself uses, so a sheet shows
// what the pages show. Nothing is committed. The page: Data & Updates > "In your own Google Sheet" (DP.sheetFeeds in
// assets/js/pages-about.js reads sheet/index.json). Check: tools/test/check_sheetfeeds.js.
//
//   node tools/sheet_feeds.js <site folder>     writes <site folder>/sheet/*.csv (run on the assembled site: it uses its data)
//
// Two rules for who changes this: a column keeps its place and its name (a sheet's formulas count on both), so new columns go
// at the end; and shot-quality numbers stay out (MoneyPuck's data isn't ours to hand on).
const fs = require('fs'), path = require('path');

// the engine on the data of one site folder
function load(site) {
  const g = global;
  g.window = g; g.self = g;
  if (!g.document) g.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} } };
  delete g.DP;
  const engine = [path.join(site, 'assets/js/engine.js'), path.join(__dirname, '..', 'assets/js/engine.js')].filter((f) => fs.existsSync(f))[0];   // (the bundled site has no separate engine.js)
  [path.join(site, 'data/league.js'), path.join(site, 'data/prospects.js'), engine].forEach((f) => (0, eval)(fs.readFileSync(f, 'utf8') + '\n//# sourceURL=' + f));
  g.DP.E.init();
  return g.DP;
}

const r = (v, d) => (typeof v === 'number' && isFinite(v) ? +v.toFixed(d) : '');
const SLOT = { A: 'Active', R: 'Reserve', IR: 'IR', M: 'Minors' };

// every file: what it holds in one sentence, its columns, its rows
function feeds(DP) {
  const E = DP.E, name = (t) => (t ? E.teamName[t] || t : 'Free agent'), Y = E.YEARS, out = {};
  const pos = (p) => (p.G ? 'G' : p.D ? 'D' : 'F'), nhl = (p) => p.nt || p.t || '';
  const rank = {}; (DP.league.standings || []).forEach((s) => { rank[s.t] = s.rank; });
  const teams = E.teams.slice().sort((a, b) => name(a).localeCompare(name(b)));
  const money = (v) => r(v, 3);

  // a contract's cells: the salary of every signed season, then once "RFA" or "UFA" for the summer it ends, then nothing
  const cells = (p) => {
    let ended = false;
    return Y.map((_, y) => {
      if (ended) return '';
      const v = p.cy[y];
      if (typeof v === 'number') return money(v);
      ended = true;
      return typeof v === 'string' && /UFA|RFA/.test(v) ? v.match(/UFA|RFA/)[0] : '';
    });
  };
  const owned = [].concat(...teams.map((t) => (E.rosters[t] || []).slice().sort((a, b) => (b.sal26 || 0) - (a.sal26 || 0) || (a.n < b.n ? -1 : 1))));
  out.rosters = {
    what: 'Every team\'s players: roster slot, contract and salary by season',
    cols: ['Team', 'Player', 'Pos', 'Slot', 'NHL team', 'Age', 'Contract'].concat(Y.map((y) => y + ' $M'), ['Career NHL games', 'Fantrax ID']),
    rows: owned.map((p) => [name(p.gm), p.n, pos(p), SLOT[p.fs] || '', nhl(p), Math.floor(p.age) || '', p.ct || ''].concat(cells(p), [p.cgp || 0, p.id]))
  };
  out.caps = {
    what: 'Cap, committed money and space for this season and the next two',
    cols: ['Team'].concat(...[0, 1, 2].map((y) => [Y[y] + ' cap $M', Y[y] + ' used $M', Y[y] + ' space $M']), ['Dead cap ' + Y[0] + ' $M', 'Space when IR players are back $M']),
    rows: teams.map((t) => { const c = E.teamCap(t); return [name(t)].concat(...[0, 1, 2].map((y) => [money(c[y].cap), money(c[y].total), money(c[y].space)]), [money(c[0].byType.Dead || 0), money(E.capWithIR(t).low)]); })
  };
  out.standings = {
    what: 'The standings from Fantrax',
    cols: ['Rank', 'Team', 'W', 'L', 'T', 'Win share', 'Games back'],
    rows: (DP.league.standings || []).slice().sort((a, b) => a.rank - b.rank).map((s) => [s.rank, name(s.t), s.W, s.L, s.T, r(s.pct, 3), s.gb])
  };
  const played = {}; E.history().weeks.forEach((w) => { if (w.final !== false) w.games.forEach((g) => { played[w.n + g.a + g.b] = g.sa; }); });
  const wk = {}; DP.meta.weeks.forEach((w) => { wk[w.n] = w; });
  out.schedule = {
    what: 'Every matchup of the season, with the score of the finished ones (categories won, lost, tied by the first team)',
    cols: ['Week', 'Starts', 'Ends', 'Team', 'Opponent', 'W', 'L', 'T'],
    rows: DP.meta.h2h.slice().sort((a, b) => a[0] - b[0]).map((g) => { const s = played[g[0] + g[1] + g[2]], w = wk[g[0]] || {}; return [g[0], w.start || '', w.end || '', name(g[1]), name(g[2])].concat(s ? [s.W, s.L, s.T] : ['', '', '']); })
  };
  // this season's totals: p.ytd = GP, then the skater categories (Pt-D, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor) or GP, W, GAA, SV%, SHO
  const ytd = (g) => E.P.filter((p) => !!p.G === g && p.ytd && p.ytd[0] > 0).sort((a, b) => b.ytd[0] - a.ytd[0] || (a.n < b.n ? -1 : 1));
  out.skaters = {
    what: 'Skaters: this season\'s totals in the league\'s categories, free agents too',
    cols: ['Player', 'Team', 'Pos', 'NHL team', 'GP', 'G', 'A', 'Pt-D', '2G+A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor (counted here)'],
    rows: ytd(false).map((p) => { const s = p.ytd; return [p.n, name(p.gm), pos(p), nhl(p), s[0], s[2], s[3], p.D ? s[1] : '', 2 * s[2] + s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10]]; })
  };
  out.goalies = {
    what: 'Goalies: this season\'s totals, free agents too',
    cols: ['Player', 'Team', 'NHL team', 'GP', 'W', 'GAA', 'SV%', 'SHO'],
    rows: ytd(true).map((p) => [p.n, name(p.gm), nhl(p), p.ytd[0], p.ytd[1], r(p.ytd[2], 3), r(p.ytd[3], 4), p.ytd[4]])
  };
  out.values = {
    what: 'The site\'s estimates: what a player should be worth in salary, and his dynasty value',
    cols: ['Player', 'Team', 'Pos', 'Age', Y[0] + ' salary $M', 'Worth on the market $M (estimate)', 'Dynasty value (estimate)', 'Fantrax ID'],
    rows: E.P.filter((p) => p.gm || p.DV > 0).sort((a, b) => (b.DV || 0) - (a.DV || 0) || (a.n < b.n ? -1 : 1)).map((p) => [p.n, name(p.gm), pos(p), Math.floor(p.age) || '', p.gm ? money(p.sal26) : '', money(p.mkt), r(p.DV, 1), p.id])
  };
  out.picks = {
    what: 'Who owns which rookie draft pick still to come',
    cols: ['Draft', 'Round', 'Pick of', 'Owner'],
    rows: DP.league.picks.filter((k) => k.year > E.Y0).sort((a, b) => a.year - b.year || a.round - b.round || name(a.orig).localeCompare(name(b.orig))).map((k) => [k.year, k.round, name(k.orig), name(k.owner)])
  };
  out.deadcap = {
    what: 'Cap hits from dropped contracts, by season',
    cols: ['Team', 'Player'].concat(Y.map((y) => y + ' $M')),
    rows: (DP.league.penalties || []).slice().sort((a, b) => name(a.gm).localeCompare(name(b.gm)) || (a.n < b.n ? -1 : 1)).map((x) => [name(x.gm), x.n].concat(Y.map((_, y) => money(x.amt[y] || 0))))
  };
  return out;
}

// text that a spreadsheet would take for a formula gets a space in front; a number is a number
const cell = (v) => { let s = v === null || v === undefined ? '' : String(v); if (typeof v === 'string' && /^[=+@-]/.test(s)) s = ' ' + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = (f) => [f.cols].concat(f.rows).map((row) => row.map(cell).join(',')).join('\n') + '\n';

// Tables that can be empty: nobody has played yet (a new season, from the summer's move to the first game), no dead cap, no standings of
// a league just renewed. They get their header row. Every other table without rows is a fault
const MAY_BE_EMPTY = ['standings', 'skaters', 'goalies', 'picks', 'deadcap'];
/** Writes the files. Each deploy puts the site together from nothing, so a file left out is gone from its address, and with it every
 *  sheet that reads it: a table with a fault is left out alone. -> { F: the tables written, bad: what is wrong with the others } */
function write(site) {
  const DP = load(site), F = feeds(DP), dir = path.join(site, 'sheet'), bad = [];
  Object.keys(F).forEach((k) => {
    const f = F[k], odd = f.rows.find((row) => row.length !== f.cols.length || row.some((v) => typeof v === 'number' && !isFinite(v)));
    if (odd) bad.push(k + ': a broken row: ' + odd.join(',')); else if (!f.rows.length && !MAY_BE_EMPTY.includes(k)) bad.push(k + ': no rows'); else return;
    delete F[k];
  });
  fs.mkdirSync(dir, { recursive: true });
  Object.keys(F).forEach((k) => fs.writeFileSync(path.join(dir, k + '.csv'), csv(F[k])));
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ built: DP.meta.built, files: Object.keys(F).map((k) => ({ k: k, what: F[k].what, rows: F[k].rows.length, cols: F[k].cols.length })) }) + '\n');
  return { F, bad };
}

module.exports = { load, feeds, csv, write };
if (require.main === module) {
  const site = path.resolve(process.argv[2] || '');
  if (!process.argv[2] || !fs.existsSync(path.join(site, 'data', 'league.js'))) { console.error('Usage: node tools/sheet_feeds.js <site folder>'); process.exit(2); }
  const { F, bad } = write(site);
  console.log('sheet feeds: ' + Object.keys(F).map((k) => k + ' ' + F[k].rows.length).join(', '));
  bad.forEach((m) => console.log('::warning title=A file for spreadsheets is missing::' + m));
}
