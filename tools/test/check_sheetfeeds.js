// The files a Google Sheet reads (tools/sheet_feeds.js): written once into a folder like the published site's, read back with
// an own small CSV reader, and added up against each other and against the data files. Also: the columns people's formulas
// count on are still where they were, and the page (Data & Updates > In your own Google Sheet) lists the same files.
//   node tools/test/check_sheetfeeds.js
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
let n = 0, bad = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log('✗ ' + what + (got === undefined ? '' : ' → ' + JSON.stringify(got).slice(0, 300))); } };

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-sheets-'));
process.on('exit', () => fs.rmSync(site, { recursive: true, force: true }));
fs.mkdirSync(path.join(site, 'data'));
['league.js', 'prospects.js'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'data', f), path.join(site, 'data', f)));
const run = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'sheet_feeds.js'), site], { encoding: 'utf8' });
ok(run.status === 0, 'the files are written', run.stderr);
if (run.status !== 0) process.exit(1);
ok(cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'sheet_feeds.js')], { encoding: 'utf8' }).status === 2, 'without a folder it says how to start it');

const read = (k) => {   // every cell as text
  const s = fs.readFileSync(path.join(site, 'sheet', k + '.csv'), 'utf8'), rows = [[]]; let c = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (q) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === ',') { rows[rows.length - 1].push(c); c = ''; }
    else if (x === '\n') { rows[rows.length - 1].push(c); c = ''; rows.push([]); }
    else c += x;
  }
  rows.pop();
  return rows;
};
const idx = JSON.parse(fs.readFileSync(path.join(site, 'sheet', 'index.json'), 'utf8')), T = {}, H = {};
idx.files.forEach((f) => { const r = read(f.k); H[f.k] = r[0]; T[f.k] = r.slice(1).map((x) => { const o = {}; r[0].forEach((h, i) => { o[h] = x[i]; }); return o; }); ok(r.every((x) => x.length === f.cols) && r.length === f.rows + 1, f.k + ': every row has ' + f.cols + ' cells, ' + f.rows + ' rows', r.filter((x) => x.length !== f.cols)[0]); ok(new Set(r[0]).size === r[0].length && r[0].every(Boolean), f.k + ': every column has its own name'); });
ok(fs.readdirSync(path.join(site, 'sheet')).filter((f) => /\.csv$/.test(f)).length === idx.files.length, 'one file for each entry');

const { load } = require('../sheet_feeds.js'), DP = load(site), E = DP.E, Y = E.YEARS, num = (v) => (v === '' ? 0 : +v), near = (a, b, d) => Math.abs(a - b) < (d || 0.0051);
ok(idx.built === DP.meta.built, 'the time of the numbers is the build\'s');

// the columns, in order: somebody's sheet counts on them. New ones go at the end; nothing here is renamed or moved
const Y3 = [].concat(...[0, 1, 2].map((y) => [Y[y] + ' cap $M', Y[y] + ' used $M', Y[y] + ' space $M'])), YM = Y.map((y) => y + ' $M');
const COLS = {
  rosters: ['Team', 'Player', 'Pos', 'Slot', 'NHL team', 'Age', 'Contract'].concat(YM, 'Career NHL games', 'Fantrax ID'), caps: ['Team'].concat(Y3, 'Dead cap ' + Y[0] + ' $M', 'Space when IR players are back $M'),
  standings: ['Rank', 'Team', 'W', 'L', 'T', 'Win share', 'Games back'], schedule: ['Week', 'Starts', 'Ends', 'Team', 'Opponent', 'W', 'L', 'T'],
  skaters: ['Player', 'Team', 'Pos', 'NHL team', 'GP', 'G', 'A', 'Pt-D', '2G+A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor (counted here)'], goalies: ['Player', 'Team', 'NHL team', 'GP', 'W', 'GAA', 'SV%', 'SHO'],
  values: ['Player', 'Team', 'Pos', 'Age', Y[0] + ' salary $M', 'Worth on the market $M (estimate)', 'Dynasty value (estimate)', 'Fantrax ID'], picks: ['Draft', 'Round', 'Pick of', 'Owner'], deadcap: ['Team', 'Player'].concat(YM)
};
Object.keys(COLS).forEach((k) => ok(H[k] && COLS[k].every((c, i) => H[k][i] === c), k + ': the columns are where they were', H[k]));
ok(Object.keys(H).every((k) => COLS[k]), 'a new file is listed in this check too', Object.keys(H).filter((k) => !COLS[k]));

// added up: teams, rosters, caps, standings, scores
const names = DP.meta.gms.map((g) => g.name).sort(), by = (k, c) => T[k].reduce((o, x) => { (o[x[c]] = o[x[c]] || []).push(x); return o; }, {}), ros = by('rosters', 'Team'), dead = by('deadcap', 'Team');
['rosters', 'caps', 'standings'].forEach((k) => ok(JSON.stringify([...new Set(T[k].map((x) => x.Team))].sort()) === JSON.stringify(names), k + ': all ' + names.length + ' teams by name, nobody else'));
ok(T.rosters.length === DP.players.filter((p) => p.gm).length, 'every owned player once', T.rosters.length);
ok(new Set(T.rosters.map((x) => x['Fantrax ID'])).size === T.rosters.length, 'nobody twice');
T.caps.forEach((c) => {
  [0, 1, 2].forEach((y) => {
    const used = ros[c.Team].filter((p) => y > 0 || !/IR|Minors/.test(p.Slot)).reduce((a, p) => a + (+p[YM[y]] || 0), 0) + (dead[c.Team] || []).reduce((a, d) => a + num(d[YM[y]]), 0);
    ok(near(used, +c[Y3[3 * y + 1]], 0.02), c.Team + ' ' + Y[y] + ': the salaries and the dead cap add up to "used"', [used, c[Y3[3 * y + 1]]]);
    ok(near(+c[Y3[3 * y]] - c[Y3[3 * y + 1]], +c[Y3[3 * y + 2]]), c.Team + ' ' + Y[y] + ': cap minus used is the space');
  });
  ok(+c['Space when IR players are back $M'] <= +c[Y3[2]] + 0.001, c.Team + ': less space, never more, when the injured are back');
});
T.rosters.forEach((p) => { const v = YM.map((y) => p[y]), end = v.findIndex((x) => /FA$/.test(x)); if (end >= 0 && !(v.slice(0, end).every((x) => x !== '' && isFinite(x)) && v.slice(end + 1).every((x) => x === ''))) ok(false, p.Player + ': salaries, then RFA or UFA once, then nothing', v); });
ok(T.rosters.every((p) => p.Slot && /^[FDG]$/.test(p.Pos)), 'a roster slot and a position for everybody', T.rosters.filter((p) => !p.Slot)[0]);
const tot = {}; T.schedule.forEach((g) => { if (g.W === '') return; [[g.Team, 'W', 'L'], [g.Opponent, 'L', 'W']].forEach((x) => { const o = tot[x[0]] = tot[x[0]] || { W: 0, L: 0, T: 0 }; o.W += +g[x[1]]; o.L += +g[x[2]]; o.T += +g.T; }); });
ok(T.schedule.length === DP.meta.h2h.length && T.schedule.every((g) => g.Starts < g.Ends && names.includes(g.Team) && names.includes(g.Opponent)), 'every matchup with its dates');
const nFx = E.history().nFx;   // (0: no week with Fantrax's own score yet, nothing to add up)
if (nFx && nFx === T.schedule.filter((g) => g.W !== '').length) T.standings.forEach((s) => ok(['W', 'L', 'T'].every((k) => !tot[s.Team] && +s[k] === 0 || tot[s.Team][k] === +s[k]), s.Team + ': the weeks add up to the standings', [tot[s.Team], s]));
ok(T.standings.every((s, i) => +s.Rank === i + 1), 'the standings in order');

// the statistics against the players' own lines
const id = {}; DP.players.forEach((p) => { (id[p.n] = id[p.n] || []).push(p); });
// (there are two Elias Petterssons, who once had the same games and goals: any one of the name whose whole line it is)
T.skaters.forEach((s) => { const his = (p) => p.pos !== 'G' && p.ytd && [[0, 'GP'], [2, 'G'], [3, 'A'], [7, 'Hit'], [10, 'Cor (counted here)']].every((c) => p.ytd[c[0]] === +s[c[1]]); if (!(id[s.Player] || []).some(his) || +s['2G+A'] !== 2 * s.G + +s.A || (s.Pos === 'D') !== (s['Pt-D'] !== '')) ok(false, s.Player + ': his line', s); });
ok(T.skaters.length > 300 && T.goalies.length > 30 || !E.dayIndex || E.dayIndex() < 14, 'skaters and goalies with games', [T.skaters.length, T.goalies.length]);
T.goalies.forEach((g) => { if (!(+g['SV%'] >= 0 && +g['SV%'] <= 1 && +g.GP > 0 && +g.W <= +g.GP)) ok(false, g.Player + ': his line', g); });
ok(T.picks.every((k) => +k.Draft > E.Y0 && names.includes(k.Owner) && names.includes(k['Pick of'])), 'only picks still to come');
ok(!/moneypuck|xg\b|expected goals|high.danger/i.test(JSON.stringify(H) + JSON.stringify(idx)), 'no shot-quality numbers (not ours to hand on)');
ok(!Object.values(T).some((t) => t.some((x) => Object.values(x).some((v) => /^[=+@]|NaN|undefined|null|\[object/.test(v)))), 'no formulas, no broken cells');
ok(fs.readdirSync(path.join(site, 'sheet')).every((f) => fs.statSync(path.join(site, 'sheet', f)).size < 400e3), 'small files');

// the page lists the same files, and the column it filters by is the team's
const src = fs.readFileSync(path.join(ROOT, 'assets/js/pages-about.js'), 'utf8'), m = src.match(/DP\.SHEETS = (\[\[[\s\S]*?\]\]);/), L = m ? (0, eval)(m[1]) : [];
ok(JSON.stringify(L.map((x) => x[0]).sort()) === JSON.stringify(idx.files.map((f) => f.k).sort()), 'the page has a formula for each file', L.map((x) => x[0]));
ok(L.every((x) => !/['"]/.test(x[0])), 'plain file names');
L.forEach((x) => ok(x[3] ? /^(Team|Owner)$/.test(H[x[0]][x[3] - 1]) : ['standings', 'schedule'].includes(x[0]), x[1] + ': "only my team" looks in the team\'s column', x[3]));
ok(/sheet_feeds\.js" _site/.test(fs.readFileSync(path.join(ROOT, 'tools/assemble_site.sh'), 'utf8')), 'the site\'s assembly writes them');
// a new season before its first game: nobody has played, and each deploy starts from an empty folder. The files are all there, with
// their header row (without them every sheet that reads one shows errors from the summer to October). A table with a fault goes alone
{
  const s2 = path.join(site, 'later'), js = (D) => 'window.DP=window.DP||{};' + Object.keys(D).map((k) => 'DP.' + k + '=' + JSON.stringify(D[k]) + ';').join('\n');
  const again = (change) => {
    const w = {}; w.window = w; require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'data/league.js'), 'utf8'), w); change(w.DP);
    fs.rmSync(s2, { recursive: true, force: true }); fs.mkdirSync(path.join(s2, 'data'), { recursive: true }); fs.writeFileSync(path.join(s2, 'data/league.js'), js(w.DP)); fs.copyFileSync(path.join(ROOT, 'data/prospects.js'), path.join(s2, 'data/prospects.js'));
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'sheet_feeds.js'), s2], { encoding: 'utf8' }), have = fs.existsSync(path.join(s2, 'sheet')) ? fs.readdirSync(path.join(s2, 'sheet')).filter((f) => /csv$/.test(f)).map((f) => f.slice(0, -4)).sort() : [];
    return { r, have, lines: (k) => fs.readFileSync(path.join(s2, 'sheet', k + '.csv'), 'utf8').trim().split('\n') };
  };
  const all = Object.keys(COLS).sort().join(), a = again((D) => { D.players.forEach((p) => { delete p.ytd; }); D.league.standings = []; });
  ok(a.r.status === 0 && a.have.join() === all, 'before the first game: every file is there', a.r.stderr || a.have);
  if (a.have.join() === all) ok(['skaters', 'goalies', 'standings'].every((k) => a.lines(k).length === 1 && a.lines(k)[0] === H[k].join(',')) && a.lines('rosters').length === T.rosters.length + 1, 'the ones with nothing to say yet have their header row');
  const b = again((D) => { D.meta.h2h = []; });
  ok(b.r.status === 0 && b.have.join() === Object.keys(COLS).filter((k) => k !== 'schedule').sort().join() && /::warning[^\n]*schedule: no rows/.test(b.r.stdout), 'a table with a fault is left out alone, and the run says so', b.r.stderr || b.r.stdout);
}
console.log((bad ? '❌ ' : '') + 'check_sheetfeeds: ' + (n - bad) + '/' + n + ' ok'); process.exit(bad ? 1 : 0);
