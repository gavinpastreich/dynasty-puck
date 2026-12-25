// node tools/test/check_newseason.js [--keep]   (needs Python with openpyxl; no browser, no network)
// The change to the next season, by the checklist (docs/COMMISSIONER.md "New season checklist"), in a scratch copy:
//   1. half done, or done wrong: the build stops before it writes anything, and its last line (the one GitHub mails) says what is
//      missing in words the commissioner can act on;
//   2. done: the site is the new season's (labels, caps, weeks, picks), nothing of last season's numbers is taken for this
//      season's, and what has to stay is there: every trade of the seasons before, the drafts, a renamed team's old name.
// check_auction_roundtrip.js follows the contracts through the same move; days_check.js newseason opens the pages.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const { REPO, CFG, HQ, Y1, sy, sid, read, scratch, build } = require('./newseason_kit');
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-newseason-')), dir = path.join(SP, 'site'), T0 = Date.now(), RN = 'raw/' + sy(Y1), OLD = CFG.rawFolder, SHEET = `Contract Sheet ${sy(Y1)}.xlsx`;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const get = (f) => fs.readFileSync(f, 'utf8'), put = (f, s) => fs.writeFileSync(f, s), edit = (f, a, b) => { const s = get(f), r = s.replace(a, b); if (r === s) throw new Error('nothing to change in ' + f + ': ' + a); put(f, r); };

// ------------------------------------------------------------------ the move, complete
const { R1 } = scratch(dir, { last: true }), cfgFile = 'config/league.json', TWO = String(Y1 % 100).padStart(2, '0') + String((Y1 + 1) % 100).padStart(2, '0'), ONE = String((Y1 - 1) % 100).padStart(2, '0') + String(Y1 % 100).padStart(2, '0');
// the contract sheet: last season's, tidied, with n made-up sales of this summer's auction pasted in: players nobody has now, three
// or so a team, $1M to $9M, each for the years his price buys (the sheet's first season column is the season before: empty)
const TEAMS = CFG.teams.length, MIN = 2 * TEAMS, SALES = 3 * TEAMS + 3, BANDS = CFG.auctionBands[Object.keys(CFG.auctionBands).filter((k) => /^\d+$/.test(k)).sort().pop()].bands;
const free = HQ.players.filter((p) => !p.gm && !p.c && p.nhl && p.dob && p.ytd).sort((a, b) => b.fx[0] - a.fx[0]).slice(0, SALES);
const price = (i) => [9, 7.5, 6, 4.5, 3.4, 2.6, 1.8, 1.2, 1][Math.floor(i / 5)] || 1;
const row = (p, i) => { const sal = price(i), term = BANDS.find((b) => sal >= b[0] && (b[1] === null || sal <= b[1] + 0.05))[2]; return [p.n, p.t, p.pos, CFG.teams[i % TEAMS].code, p.fxage, sal * 1e6, 'BID', Y1, term, ''].concat('', [0, 1, 2, 3, 4, 5].map((k) => (k < term ? sal : k === term ? 'UFA | BID' : ''))).join('\t'); };
function sheet(to, n) {
  const tsv = path.join(SP, `sales${n}.tsv`); put(tsv, free.slice(0, n).map(row).join('\n'));
  const made = spawnSync('python3', [path.join(__dirname, 'roundtrip_sheet.py'), path.join(REPO, OLD, CFG.contractSheet), to, tsv, String(Y1), '1'], { encoding: 'utf8' });
  if (made.status) { console.log('the new sheet: ' + made.stderr); process.exit(1); }
}
sheet(path.join(R1, SHEET), SALES);
// only the new season's files: the older trades and drafts stay where they are. This summer's draft as the Draft day tab's CSV
fs.rmSync(path.join(R1, 'league'), { recursive: true }); fs.mkdirSync(path.join(R1, 'league'));
const N = CFG.teams.map((t) => t.name), young = HQ.players.filter((p) => p.gm && p.ct === 'MNR').slice(0, 42);
put(path.join(R1, `league/dynasty-puck-draft-${Y1}.csv`), '\ufeffPick,Overall,Round,Team,From,Player,Position,Club,Status\n' + young.map((p, i) => [`${Math.floor(i / 14) + 1}.${i % 14 + 1}`, i + 1, Math.floor(i / 14) + 1, N[(i + (i % 5 ? 0 : 3)) % 14], i % 5 ? '' : N[i % 14], i === 7 ? '' : p.n, p.pos === 'G' ? 'G' : p.pos, '', i === 7 ? 'skipped' : 'picked'].join(',')).join('\n') + '\n');

// ------------------------------------------------------------------ 1. half done
const HALF = [   // [what the commissioner has done, how the copy gets there, what the last line has to say]
  ['only the season is changed', (d, c) => { c.rawFolder = OLD; c.contractSheet = CFG.contractSheet; c.hometownDiscount.tradeDeadline = CFG.hometownDiscount.tradeDeadline; }, [/tradeDeadline/, /another season's schedule/]],
  ['only the folder is changed', (d, c) => { c.season = CFG.season; }, [/another season's schedule/]],
  ['the folder is not there', (d) => fs.rmSync(path.join(d, RN), { recursive: true }), [new RegExp('no folder ' + RN)]],
  ['an empty folder', (d) => { fs.rmSync(path.join(d, RN), { recursive: true }); fs.mkdirSync(path.join(d, RN)); }, [/Contract Sheet/, /Skaters_Official/, /Goalies_Projected/, /h2h_schedule_fantrax\.txt/]],
  ['the sheet has another name', (d) => fs.renameSync(path.join(d, RN, SHEET), path.join(d, RN, 'Sheet (1).xlsx')), [/not in raw/, /Sheet \(1\)\.xlsx is there/]],
  ['the sheet is not an Excel file', (d) => put(path.join(d, RN, SHEET), '<html>sign in</html>'), [/can't be opened as an Excel file/]],
  ['the sheet without the auction\'s results', (d) => sheet(path.join(d, RN, SHEET), 0), [new RegExp('"Contract Sheet [^"]+": the ' + Y1 + ' auction\'s results aren\'t on it \\(no BID contract with ' + Y1 + ' under Contract Signed\\)')]],
  ['last season\'s sheet, saved again', (d) => { const r = spawnSync('python3', ['-W', 'ignore', '-c', 'import openpyxl, sys; wb = openpyxl.load_workbook(sys.argv[1]); ws = wb["Contract Sheet"]; ws.cell(1, ws.max_column + 1).value = sys.argv[3]; ws.cell(2, 5).value = 99; wb.save(sys.argv[2])', path.join(REPO, OLD, CFG.contractSheet), path.join(d, RN, SHEET), sy(Y1 + 6)], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); },
    [new RegExp('is last season\'s sheet \\(' + CFG.season + '/' + CFG.contractSheet.replace('.', '\\.') + '\\) saved again: the ' + Y1 + ' auction\'s results aren\'t on it')]],
  ['last season\'s projections again', (d) => ['Skaters', 'Goalies'].forEach((k) => { const f = `Fantrax-Players-Dynasty Puck_${k}_Projected`; fs.rmSync(path.join(d, RN, f + TWO + '.csv')); fs.copyFileSync(path.join(d, OLD, f + ONE + '.csv'), path.join(d, RN, f + ONE + '.csv')); }), [/last season's file/]],
  ['last season\'s schedule again', (d) => fs.copyFileSync(path.join(d, OLD, 'h2h_schedule_fantrax.txt'), path.join(d, RN, 'h2h_schedule_fantrax.txt')), [/another season's schedule/]],
  ['a matchup lost in the schedule', (d) => edit(path.join(d, RN, 'h2h_schedule_fantrax.txt'), /^.* vs .*\n/m, ''), [new RegExp('week 1 has ' + (Math.floor(CFG.teams.length / 2) - 1) + ' matchups')]],
  ['no playoffs in the schedule', (d) => edit(path.join(d, RN, 'h2h_schedule_fantrax.txt'), /Playoffs - Round[^]*$/, ''), [new RegExp('playoffs are weeks ' + CFG.playoffs.weeks.join(', ') + '.*missing')]],
  ['the whole folder of last season copied', (d) => { fs.mkdirSync(path.join(d, RN, 'gamelog')); put(path.join(d, RN, `gamelog/${Y1 - 1}-10-07.json`), '{}'); }, [/last season's nightly files/]],
  ['the old trade deadline', (d, c) => { c.hometownDiscount.tradeDeadline = CFG.hometownDiscount.tradeDeadline; }, [/tradeDeadline/]],
  ['no cap for the new season', (d, c) => { delete c.capByYear[sy(Y1)]; }, [/capByYear/]],
  ['a season written another way', (d, c) => { c.season = Y1 + '/' + String(Y1 + 1).slice(2); }, [/is written like/]],
  ['a comma too few in the settings', (d) => edit(path.join(d, cfgFile), '",', '"'), [/config\/league\.json can't be read/, /line \d+/]],
];
const ends = ' (docs/COMMISSIONER.md, "New season checklist")';
function half(x) {
  const [name, how, says] = x, d = path.join(SP, name.replace(/\W+/g, '_')); fs.mkdirSync(path.join(d, 'config'), { recursive: true });
  fs.symlinkSync(path.join(dir, 'tools'), path.join(d, 'tools')); fs.cpSync(path.join(dir, 'raw'), path.join(d, 'raw'), { recursive: true });
  const c = JSON.parse(get(path.join(dir, cfgFile))); if (how.length > 1) how(d, c); put(path.join(d, cfgFile), JSON.stringify(c, null, 1)); if (how.length < 2) how(d);
  return new Promise((done) => {
    const p = spawn('python3', ['-W', 'ignore', '-c', 'import sys; sys.path.insert(0, "tools"); import build_data as B; B.check_setup(); print("nothing to say")'], { cwd: d, env: Object.assign({}, process.env, { DP_OFFLINE: '1', PYTHONDONTWRITEBYTECODE: '1' }) }); let o = ''; p.stdout.on('data', (b) => { o += b; }); p.stderr.on('data', (b) => { o += b; });
    p.on('close', (code) => {
      const last = o.trim().split('\n').pop();
      ok(code && says.every((r) => r.test(last)), `${name}: the build stops and says so. It said: ${last}`);
      ok(/the site stays as it was/.test(last) && !/Traceback|Error:/.test(last) && last.length < 700 && (/can't be read/.test(last) || last.endsWith(ends)), `${name}: in plain words, and where to read on: ${last}`);
      done();
    });
  });
}

(async () => {
  const todo = HALF.slice(); await Promise.all([0, 1, 2].map(async () => { while (todo.length) await half(todo.shift()); }));
  // Fantrax's side: nothing to fall back on in a new folder, and the old league's id
  const py = spawnSync('python3', ['-W', 'ignore', '-c', `import sys; sys.path.insert(0, "tools")
import build_data as B
def said(s):
    try: B.check_league(s)
    except SystemExit as e: return str(e)
    return "went on"
print(said(None)); print(said({"league": {"season": ${Y1 - 1}}, "newer": {"year": ${Y1}, "leagueId": "abc123"}})); print(said({"league": {"season": ${Y1 - 1}}})); print(said({"league": {"season": ${Y1}}}))
B.check_setup(); print("complete")`], { cwd: dir, encoding: 'utf8', env: Object.assign({}, process.env, { DP_OFFLINE: '' }) }), L = py.stdout.trim().split('\n');
  ok(/Fantrax didn't give the league's rosters.*the site stays as it was/.test(L[0]), 'the first night without an answer from Fantrax: the build stops: ' + (L[0] || py.stderr));
  ok(/"fantraxLeagueId" is still.*put abc123 there/.test(L[1]) && /doesn't list a .* league yet/.test(L[2]) && L[3] === 'went on', 'the old league\'s id: the build stops and gives the new one: ' + L.slice(1, 4).join(' | '));
  // the new folder is up, the settings not yet: the old season goes on, and nothing in the new folder is read
  const was = path.join(SP, 'was'); fs.mkdirSync(path.join(was, 'config'), { recursive: true }); ['tools', 'raw'].forEach((f) => fs.symlinkSync(path.join(dir, f), path.join(was, f))); put(path.join(was, cfgFile), JSON.stringify(CFG));
  const before = spawnSync('python3', ['-W', 'ignore', '-c', 'import sys; sys.path.insert(0, "tools"); import build_data as B; from team_names import league_files; B.check_setup(); print("goes on", [f for f in league_files(B.RAW).values() if B.sy(1) in f])'], { cwd: was, encoding: 'utf8', env: Object.assign({}, process.env, { DP_OFFLINE: '1', PYTHONDONTWRITEBYTECODE: '1' }) });
  ok(before.stdout.trim() === 'goes on []', 'the new folder alone changes nothing: ' + (before.stdout + before.stderr).trim().split('\n').pop());
  ok(L[4] === 'complete', 'with every step done the build has nothing to say: ' + (L[4] || py.stderr.trim().split('\n').pop()));

  // the same sheet saved with other kinds of cells: every number as text ("4.5", "$4,500,000", a year too), the years as a day or in a date format
  const ty = spawnSync('python3', ['-W', 'ignore', '-c', `import sys, datetime as dt; sys.path.insert(0, "tools")
import openpyxl, build_data as B
src = B.os.path.join(B.RAW, B.SHEET_NAME); num = lambda v: isinstance(v, (int, float)); text = lambda v: str(int(v)) if float(v).is_integer() else repr(v)
def read(ways):
    wb = openpyxl.load_workbook(src, data_only=True); ws = wb["Contract Sheet"]
    for r in range(2, ws.max_row + 1):
        for c, f in ways.items():
            v = ws.cell(r, c).value
            if num(v): ws.cell(r, c).value = f(v)
    return B.sheet_rows(wb)[0]
base, all_text = read({}), dict.fromkeys(range(5, 19), text); print(len(B.auction_deals(base)))
print(read(all_text) == base, read({**all_text, 6: lambda v: f"\${v:,.0f}"}) == base, read({8: text}) == base, B.check_auction(read(all_text)))
print(read({8: lambda v: dt.datetime(int(v), 8, 28) if v > 1999 else v}) == base, [r["signed"] for r in read({8: lambda v: dt.datetime(1899, 12, 30) + dt.timedelta(days=int(v))})] == [r["signed"] for r in base])`], { cwd: dir, encoding: 'utf8', env: Object.assign({}, process.env, { DP_OFFLINE: '1' }) }), Y = ty.stdout.trim().split('\n');
  ok(Y[0] === String(SALES) && Y[1] === 'True True True []' && Y[2] === 'True True', 'the sheet with its numbers as text, or its years as dates, reads the same: ' + (ty.stdout + ty.stderr).trim().split('\n').slice(-3).join(' | '));

  // ------------------------------------------------------------------ 2. done
  // Fantrax's new league: the teams, this season's rosters less the deals that are over, the picks of the new season's drafts; one team has a new name
  const snap = JSON.parse(get(path.join(REPO, OLD, 'fantrax/snapshot.json'))), by = {}, up = (d) => (d ? new Date(Date.parse(d.slice(0, 10) + 'T12:00:00Z') + 364 * 864e5).toISOString().slice(0, 10) + d.slice(10) : d); HQ.players.forEach((p) => { by[p.id.replace(/\*/g, '')] = p; });
  Object.keys(snap.rosters).forEach((k) => { const r = snap.rosters[k], y = by[k] && by[k].c && by[k].c.y[1]; if (r.ct !== 'MNR') { if (typeof y === 'number') r.sal = Math.round(y * 1e6); else delete snap.rosters[k]; } });
  free.forEach((p, i) => { snap.rosters[p.id.replace(/\*/g, '')] = { ct: 'BID', gm: CFG.teams[i % TEAMS].code, pos: p.pos, sal: price(i) * 1e6, slot: 'A' }; });   // this summer's sales
  const cap = CFG.capByYear[sy(Y1)] * 1e6; Object.keys(snap.caps).forEach((t) => { snap.caps[t] = cap; });
  Object.assign(snap, { fetched: Y1 + '-08-10T12:00:00+00:00', standings: snap.standings.map((s) => Object.assign({}, s, { W: 0, L: 0, T: 0, gb: 0, pct: 0 })), period: 1, current: {}, periods: snap.periods.map((p) => Object.assign({}, p, { start: up(p.start), end: up(p.end) })), picks: snap.picks.filter((p) => p.year > Y1) });
  delete snap.newer; delete snap.ahead; Object.assign(snap.league, { id: 'nextyear', season: Y1, start: up(snap.league.start), end: up(snap.league.end) });
  fs.mkdirSync(path.join(R1, 'fantrax'), { recursive: true }); put(path.join(R1, 'fantrax/snapshot.json'), JSON.stringify(snap)); put(path.join(R1, 'fantrax/moves.json'), '[]');
  const T = CFG.teams[3], NEW = 'A Whole New Name'; [path.join(R1, 'h2h_schedule_fantrax.txt'), path.join(R1, `league/dynasty-puck-draft-${Y1}.csv`)].forEach((f) => put(f, get(f).split(T.name).join(NEW)));
  const c = JSON.parse(get(path.join(dir, cfgFile))); c.teams[3].name = NEW; c.fantraxLeagueId = 'nextyear';
  // what the commissioner writes for the managers goes through the whole build: a notice, the rule changes on file, two dates and one that is no date
  c.notice = { text: 'Welcome to the new season', until: Y1 + '-10-01', link: '#/tour' }; c.dates = [{ date: Y1 + '-09-20T19:00', name: 'Draft night' }, { date: Y1 + '-09-31', name: 'No such day' }, { date: Y1 + '-09-10', name: 'Calls due' }];
  put(path.join(dir, cfgFile), JSON.stringify(c, null, 1));
  fs.cpSync(path.join(REPO, 'data'), path.join(dir, 'data'), { recursive: true });   // the last data of the old season is there, as on GitHub
  // the prices the pages show with that data: the engine and the notes as they are, `then` first (a line of JS)
  const prices = (then) => {
    const js = `const load = require(${JSON.stringify(path.join(__dirname, 'load.js'))}), D = ${JSON.stringify(dir)}; load(['assets/js/util.js']); ['league', 'prospects'].forEach((f) => (0, eval)(require('fs').readFileSync(D + '/data/' + f + '.js', 'utf8'))); load(['assets/js/engine.js']);
      const E = DP.E; DP.nowOverride = '${Y1}-09-01T15:00:00Z'; ${then || ''}; E.init(); DP.ui = {}; DP.pages = DP.pages || {}; try { load(['assets/js/pages-commish.js']); } catch (e) { if (!DP.fewSales) throw e; }
      const A = E.auction, P = E.P.filter((p) => p.yWar).map((p) => E.auctionPrice(p, 1)); console.log(JSON.stringify({ A, min: E.minSales(), priced: P.filter(Boolean).length, top: Math.max(0, ...P.filter(Boolean).map((x) => x.mid)), off: E.auctionOff(), note: DP.fewSales().replace(/<[^>]+>/g, '') }));`;
    const r = spawnSync('node', ['-e', 'const document = global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, documentElement: { dataset: {} } };' + js], { encoding: 'utf8', maxBuffer: 1e8 });
    try { return JSON.parse(r.stdout); } catch (e) { return { A: {}, off: r.stderr, note: '' }; }
  };
  const b = build(dir), said = b.log.trim().split('\n').pop(); ok(b.ok, 'the build runs: ' + said);
  if (b.ok) {
    const D = read(path.join(dir, 'data/league.js')), M = D.meta, G = D.league, H = HQ.league, own = D.players.filter((p) => p.gm), key = (t) => t.date + '|' + t.teams.join() + '|' + t.moves.map((m) => m.from + m.to + (m.id || [m.year, m.round, m.orig, m.amt].join())).sort().join();
    ok(M.season === sy(Y1) && M.seasonId === sid(Y1) && M.years[0] === sy(Y1) && M.years.length === 7 && M.cap === cap, `the season, its years and its cap: ${M.season}, ${M.seasonId}, ${M.cap}`);
    const set = M.setNotes || [], cal = get(path.join(dir, 'data/cal/league.ics')).replace(/\r\n /g, '');
    ok(M.notice && M.notice.link === '#/tour' && M.notice.until.startsWith(Y1 + '-10-02T00:00') && (M.ruleChanges || []).length === (CFG.ruleChanges || []).length && (M.dates || []).map((d) => d.name).join() === 'Calls due,Draft night', 'the notice, the rule changes and the dates are in the data: ' + JSON.stringify([M.notice, M.dates]));
    ok(set.length === 1 && /No such day/.test(set[0]) && b.log.includes('! config/league.json: ' + set[0]) && /SUMMARY:Dynasty Puck: Draft night/.test(cal) && /SUMMARY:Dynasty Puck: Calls due/.test(cal) && !/No such day/.test(cal), 'a date that can\'t be read stops nothing: it is named and left out of the calendars: ' + set.join(' '));
    ok(M.weeks.length === HQ.meta.weeks.length && M.weeks.every((w) => w.start >= Y1 + '-09' && w.start < (Y1 + 1) + '-05'), 'every week is the new season\'s: ' + M.weeks[0].start);
    ok(own.length > 300 && own.every((p) => !p.ytd && !p.l14 && !p.ice), `no player has games this season yet (${own.filter((p) => p.ytd || p.l14 || p.ice).length} of ${own.length} had)`);
    if (HQ.players.filter((p) => p.ytd && p.ytd[0]).length > 300) ok(own.filter((p) => p.h && p.h.length && p.h[p.h.length - 1][0] === sid(Y1 - 1)).length > 150, 'last season\'s NHL lines are the newest in the histories');
    ok(!(G.hist || []).length && !(G.moves || []).length && !Object.keys(G.fxWeeks || {}).length && G.standings.every((s) => !s.W && !s.L), 'no results, moves or standings of last season');
    const left = fs.readdirSync(path.join(dir, 'data/weeks')); ok(!left.length, 'last season\'s weeks are out of data/weeks (the new week 1 is short: the data gate would hold it back): ' + left.slice(0, 3).join(', '));
    // the trades: every one the site had, under its own season
    const a = H.trades.map(key).sort(), z = G.trades.map(key).sort(), lost = H.trades.filter((t) => z.indexOf(key(t)) < 0);
    ok(a.length === z.length && !lost.length, `every trade so far is still in the history (${z.length} of ${a.length}; lost: ${lost.map((t) => t.date + ' ' + t.teams.join('/')).join(', ')})`);
    const right = (d) => { const y = +d.slice(0, 4), m = d.slice(5); return m >= '07-01' && m < '10-01' ? y + ' offseason' : sy(m < '07-01' ? y - 1 : y); }, odd = G.trades.filter((t) => t.season !== right(t.date));
    ok(!odd.length && G.trades.some((t) => t.season === CFG.season) && G.trades.every((t) => t.season !== sy(Y1)), 'each under the season it was made in: ' + odd.slice(0, 3).map((t) => t.date + ' says ' + t.season).join(', '));
    ok(!/trade row with unknown team/.test(b.log) && G.trades.some((t) => t.teams.includes(T.code)), 'a team with a new name keeps its old trades');
    // the picks of this summer's draft, used by now: who had each of them last
    const last = {}; H.picks.filter((p) => p.year === Y1).forEach((p) => { last[p.round + p.orig] = p.owner; });
    const wrong = G.picks.filter((p) => p.year === Y1 && last[p.round + p.orig] && last[p.round + p.orig] !== p.owner); ok(!wrong.length && G.picks.some((p) => p.year === Y1), 'the ' + Y1 + ' picks are with the team that had them: ' + wrong.map((p) => `${p.round} ${p.orig}: ${p.owner}`).join(', '));
    const dr = G.drafts || {}, d1 = (dr[Y1] || {}).picks || []; ok(Object.keys(H.drafts || {}).every((y) => dr[y] && dr[y].picks.length === H.drafts[y].picks.length), 'the older drafts are there: ' + Object.keys(dr).join(', '));
    ok(d1.length === 41 && d1.every((p) => p.id && p.owner && p.orig) && d1.filter((p) => p.owner !== p.orig).length === 9 && !d1.some((p) => p.ov === 8), `the Draft day tab's CSV as this summer's draft: ${d1.length} picks, a skipped one left out`);
    // the nightly keeps the players' values from the first night on, but no odds before the auction; in a season under way it does
    const VH = require('../value_history.js'), files = (d) => ['data/league.js', 'data/prospects.js'].map((f) => fs.readFileSync(path.join(d, f), 'utf8')), nx = VH.score(...files(dir), true, 20), live = HQ.league.standings.some((s) => s.W || s.L), td = live ? VH.score(...files(REPO), true, 20) : null;
    ok(Object.keys(nx.rows).length > 300 && !Object.keys(nx.odds).length && (!live || Object.keys(td.odds).length === CFG.teams.length), `no odds kept before the auction (${Object.keys(nx.odds).length} teams${live ? '; today ' + Object.keys(td.odds).length : ''})`);
    // the site's formulas change in the new season: every night is scored again from git, this season's only (last season's nights
    // came in too, with its title odds)
    const old = path.join(SP, 'git'), g = (at, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: old, env: Object.assign({}, process.env, { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }) });
    ['data', 'config', 'raw'].forEach((f) => fs.mkdirSync(path.join(old, f), { recursive: true })); fs.cpSync(path.join(dir, 'tools'), path.join(old, 'tools'), { recursive: true, filter: (f) => !/cache$/.test(f) }); fs.symlinkSync(path.join(REPO, 'assets'), path.join(old, 'assets')); fs.copyFileSync(path.join(dir, cfgFile), path.join(old, cfgFile)); g('', 'init', '-q');
    [[REPO, `${Y1}-08-28T12:00:00Z`], [dir, `${Y1}-09-01T15:00:00Z`]].forEach(([d, t]) => { ['league', 'prospects'].forEach((f) => fs.copyFileSync(path.join(d, `data/${f}.js`), path.join(old, `data/${f}.js`))); g(t, 'add', 'data'); g(t, 'commit', '-qm', 'night'); });
    const bf = spawnSync('node', ['tools/value_history.js', '--backfill'], { cwd: old, encoding: 'utf8' }), hf = path.join(old, RN, 'values/history.json'), dates = fs.existsSync(hf) ? JSON.parse(get(hf)).dates : [];
    ok(dates.length === 1 && dates[0] === M.built.slice(0, 10), `an engine change in the new season: only its own nights are scored again (${dates.join(', ')}) ${bf.stderr.slice(-200)}`);
    // ... the Prospect Radar too, the newest night first; when the nightly's time runs out it keeps what it has and goes on from there
    // the next night (here: one night each time), to the same history as in one go
    const RH = path.join(old, RN, 'prospects/history.json'), lg = get(path.join(old, 'data/league.js')), mon = new Date(Date.UTC(Y1, 9, 1)); while (mon.getUTCDay() !== 1) mon.setUTCDate(mon.getUTCDate() + 1);
    const nights = [0, 2, 9, 23, 37, 38].map((n) => new Date(+mon + n * 864e5).toISOString().slice(0, 10)), want = [M.built.slice(0, 10), nights[0], nights[3], nights[4], nights[5]];   // three weeks back, Mondays and the first one
    nights.forEach((d) => { put(path.join(old, 'data/league.js'), lg.replace(/"built":"[^"]*"/, `"built":"${d}T12:00"`)); g(d + 'T13:00:00Z', 'add', 'data'); g(d + 'T13:00:00Z', 'commit', '-qm', 'night'); });
    const radar = (secs, ...a) => { const r = spawnSync('node', ['tools/prospect_radar.js', ...a], { cwd: old, encoding: 'utf8', env: Object.assign({}, process.env, { DP_RADAR_SECS: secs }) }), h = fs.existsSync(RH) ? JSON.parse(get(RH)) : { dates: [] }; return { h, log: h.dates.join(' ') + ' | ' + (r.stdout + r.stderr).slice(-300) }; };
    const all = radar('', '--backfill'), whole = fs.existsSync(RH) ? get(RH) : ''; ok(all.h.dates.join() === want.join() && !all.h.from, 'the Radar: this season\'s nights are scored again: ' + all.log);
    // (the nightly's checkout has the last commit only: the first run fetches the others)
    const far = path.join(SP, 'far.git'); fs.renameSync(path.join(old, '.git'), far); g('', 'clone', '-q', '--depth', '1', '--no-checkout', 'file://' + far, path.join(SP, 'near')); fs.renameSync(path.join(SP, 'near/.git'), path.join(old, '.git'));
    ok(String(g('', 'rev-parse', '--is-shallow-repository').stdout).trim() === 'true', 'a checkout like the nightly\'s');
    put(RH, JSON.stringify({ model: 0, engine: 'before', dates: [`${Y1}-09-01`], p: {} })); const runs = want.concat(0).map(() => radar('0.001'));   // (the last one finds nothing left of this season)
    ok(runs.every((r, i) => r.h.engine === all.h.engine && r.h.dates.join() === want.slice(-1 - i).join() && !r.h.from === (i === want.length)), 'out of time after one night: it is kept, and the next run goes on: ' + runs.map((r) => r.h.dates.length + (r.h.from ? ' from ' + r.h.from : '')).join(', ') + ' | ' + runs[0].log);
    ok(whole && get(RH) === whole, 'and ends at the same history as in one go');
    // Market Movers likewise: values, odds and calls. What the old formulas gave is gone at once, but for the calls as they were made
    const moved = (secs, ...a) => { const r = spawnSync('node', ['tools/value_history.js', ...a], { cwd: old, encoding: 'utf8', env: Object.assign({}, process.env, { DP_VALUES_SECS: secs }) }), t = get(hf); return { t, h: JSON.parse(t), V: read(path.join(old, 'data/values.js')).values, log: (r.stdout + r.stderr).slice(-400) }; };
    const v1 = moved('', '--backfill'), wk = Object.keys(v1.h.calls || {}); ok(v1.h.dates.join() === want.join() && !v1.h.from && wk.length >= 4 && Object.values(v1.h.odds).every((o) => o.po[4] !== null && o.po[3] !== null), `Market Movers: the same nights, with odds, and the calls of weeks ${wk.join(', ')}: ${v1.h.dates.join(' ')} | ${v1.log}`);
    put(hf, JSON.stringify({ engine: 'before', dates: [`${Y1}-09-01`], p: { gone: { v: [9], w: [9], o: [''], c: [''] } }, odds: { gone: { po: [1], ch: [1] } }, calls: { 3: { n: 3, d: `${Y1}-10-18`, t: `${Y1}-10-18T12:00`, g: [] } }, asCalled: v1.h.asCalled }));
    const v2 = moved('0.001'), v3 = moved('');
    ok(v2.h.dates.join() === want[4] && v2.h.from && !v2.t.includes('gone') && !(v2.h.calls || {})[3] && v2.V.dates.join() === want[4] && !v2.V.stale && v2.V.half === 1 && !v1.V.half && v2.V.ref.every((i) => i === 0), `out of time after one night: only the new formulas' numbers are left: ${v2.h.dates.join(' ')}, from ${v2.h.from} | ${v2.log}`);
    ok(v3.t === v1.t && JSON.stringify(Object.assign({}, v3.V, { built: 0 })) === JSON.stringify(Object.assign({}, v1.V, { built: 0 })), 'the next run ends at the same history as in one go: ' + v3.log);
    ok(Object.keys(D.nhl.sched).length === 32 && Object.values(D.nhl.sched).every((g) => g.length > 70), 'the NHL\'s new schedule');
    // the auction: a full one gives this season's prices and no note
    const x = prices(); ok(!M.fewSales && !M.lastAuction && x.A.n === SALES && x.A.y === Y1 && x.priced > 500 && x.top > 3 && x.note === '' && x.min === MIN, `${SALES} sales on the sheet: prices of the ${Y1} auction, no note: ${JSON.stringify(x).slice(0, 300)}`);
    // ... 20 of its sales on the sheet, and the season before on file with its price line (what tools/season_book.js files)
    const bk = spawnSync('node', ['-e', `const B = require(${JSON.stringify(path.join(REPO, 'tools/season_book.js'))}).book(), A = DP.E.auction; console.log(JSON.stringify(B ? { on: B.auction, k: A.k, y: A.y } : { none: 1, on: { y: ${Y1 - 1}, n: 62, spent: 145, k: 0.15, space26: 268, supply26: 733, lo: 0.6, hi: 1.2, lo10: 0.5, hi90: 1.8 } }))`], { encoding: 'utf8' }), on = JSON.parse(bk.stdout || '{}');
    ok(on.none || (on.on && Math.abs(on.on.k - on.k) < 1e-6 && on.on.y === on.y && on.on.n >= MIN), 'this season\'s book keeps its price line: ' + (bk.stdout || bk.stderr));
    fs.mkdirSync(path.join(dir, 'raw/seasons'), { recursive: true }); put(path.join(dir, `raw/seasons/${CFG.season}.json`), JSON.stringify({ season: CFG.season, auction: on.on })); put(path.join(dir, `raw/seasons/${sy(Y1 - 2)}.json`), JSON.stringify({ season: sy(Y1 - 2), table: [] }));
    // (the draft as the draft room's file this time, in the season's folder itself, with a line in it nobody can read)
    { const f = path.join(R1, `league/dynasty-puck-draft-${Y1}.csv`), L = get(f).split('\n'); L[4] = L[4].replace(/^([^,]*),4,/, '$1,four,'); fs.rmSync(f); put(path.join(R1, `draft-${Y1}.csv`), L.join('\n')); }
    sheet(path.join(R1, SHEET), 20); const b2 = build(dir), M2 = b2.ok ? read(path.join(dir, 'data/league.js')).meta : {};
    ok(b2.ok && /only 20 contracts won at the .* auction/.test(b2.log) && String(M2.fewSales) === '20,' + MIN && JSON.stringify(M2.lastAuction) === JSON.stringify(on.on), `20 sales: the build goes on with a note: ${M2.fewSales} ${b2.ok ? '' : b2.log.trim().split('\n').pop()}`);
    const D2 = b2.ok ? ((read(path.join(dir, 'data/league.js')).league.drafts || {})[Y1] || {}).picks || [] : []; ok(!M.draftNotes && D2.length === 40 && !D2.some((p) => p.ov === 4) && (M2.draftNotes || []).length === 1 && M2.draftNotes[0].startsWith(`draft-${Y1}.csv, line 5 (`) && /"four" under Overall/.test(M2.draftNotes[0]), 'a line of the draft\'s file that can\'t be read: the others are there, and the site says which: ' + JSON.stringify([D2.length, M2.draftNotes]));
    const n1 = prices(); ok(n1.A.y === Y1 && n1.A.n === SALES && /has 20 contracts won there/.test(n1.note) && n1.note.includes(`Fantrax has ${SALES - 20} more`) && !/prices/.test(n1.note), 'the others are on Fantrax: the prices are this auction\'s all the same, the note says what is missing: ' + n1.note);
    // ... and not on Fantrax either: the line of the season before, or no price at all. Never a line through 20 sales
    const gone = `DP.players.filter((p) => p.gm && p.c && p.c.src === 'fantrax' && p.ct === 'BID').forEach((p) => { p.gm = null; })`;
    const n2 = prices(gone); ok(n2.A.y === Y1 - 1 && n2.A.sold === 20 && Math.abs(n2.A.k - on.on.k) < 1e-9 && n2.priced > 500 && n2.off.startsWith(`Too few contracts from the ${Y1} auction`) && n2.off.includes(`at the ${Y1 - 1} auction half`) && n2.note.includes(`prices go by the ${Y1 - 1} auction`), 'too few sales: the prices go by the season before, and say so: ' + n2.off.slice(0, 160) + ' | ' + n2.note);
    const n3 = prices(gone + '; delete DP.meta.lastAuction'); ok(n3.A.none && n3.priced === 0 && /^No price estimates yet/.test(n3.off) && /no projected auction prices/.test(n3.note), 'and with none on file there are no prices: ' + n3.off + ' | ' + n3.note);
  }
  console.log(`check_newseason: ${pass}/${pass + fail} ok (${Math.round((Date.now() - T0) / 1000)} s)${fail || process.argv.includes('--keep') ? '; files in ' + SP : ''}`);
  if (!fail && !process.argv.includes('--keep')) fs.rmSync(SP, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
