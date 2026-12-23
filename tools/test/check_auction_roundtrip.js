// node tools/test/check_auction_roundtrip.js   (needs Playwright, Python with openpyxl; PORT=8971 and the next one)
// The whole way round: an auction set up from HQ, contract calls and sales of every length, the two copies on the Results
// page pasted into next season's contract sheet, the site moved to the new season (tools/build_data.py run on a scratch
// copy), and HQ then has every player won or kept on the right team with the right salary, years and ending. Also: every
// team's cap space is what the auction left it with, and the "Enter on Fantrax" list checks itself.
// And the short way: the whole sheet downloaded from the Results page (pages-auctionrecap.js) and used just as it is gives
// every player on a roster, the minors and deals that just run on too, the same contract, and the same dead cap.
// The build reads no NHL site here: its cache is filled from data/league.js (last season's lines = this season so far;
// shot attempts are stand-ins; nothing of it is published).
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-roundtrip-'));
const PORT = +process.env.PORT || 8971, URL0 = 'http://localhost:' + PORT, URL1 = 'http://localhost:' + (PORT + 1);
const CFG = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8'));
const Y1 = +CFG.season.slice(0, 4) + 1, sy = (y) => y + '-' + String(y + 1).slice(2), sid = (y) => y * 10000 + y + 1;   // the auction's first season
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const T0 = Date.now(), lap = (m) => console.log(`-- ${m} (${((Date.now() - T0) / 1000).toFixed(0)} s)`);

// ------------------------------------------------------------------ next season's scratch copy of the build
const HQ = (() => { const c = { window: {} }; c.window.window = c.window; vm.createContext(c.window); vm.runInContext(fs.readFileSync(path.join(REPO, 'data/league.js'), 'utf8'), c.window); return c.window.DP; })();
function scratch(dir) {
  const R0 = path.join(REPO, CFG.rawFolder), RN = 'raw/' + sy(Y1), R1 = path.join(dir, RN), PRE = 'Fantrax-Players-Dynasty Puck_', two = (y) => String(y % 100).padStart(2, '0') + String((y + 1) % 100).padStart(2, '0');
  fs.mkdirSync(path.join(R1, 'fantrax'), { recursive: true }); fs.mkdirSync(path.join(dir, 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'config'));
  fs.cpSync(path.join(REPO, 'tools'), path.join(dir, 'tools'), { recursive: true, filter: (f) => !/[\\/](cache|test|guide|app-server|auction-server|node_modules|legacy_scripts)$/.test(f) });
  fs.cpSync(path.join(R0, 'league'), path.join(R1, 'league'), { recursive: true });
  for (const k of ['Skaters', 'Goalies']) {
    fs.copyFileSync(path.join(R0, `${PRE}${k}_Official${two(Y1 - 2)}.csv`), path.join(R1, `${PRE}${k}_Official${two(Y1 - 1)}.csv`));
    fs.copyFileSync(path.join(R0, `${PRE}${k}_Projected${two(Y1 - 1)}.csv`), path.join(R1, `${PRE}${k}_Projected${two(Y1)}.csv`));
  }
  const later = (d) => new Date(d.getTime() + 364 * 864e5), M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  fs.writeFileSync(path.join(R1, 'h2h_schedule_fantrax.txt'), fs.readFileSync(path.join(R0, 'h2h_schedule_fantrax.txt'), 'utf8')
    .replace(/([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/g, (_, m, d, y) => { const x = later(new Date(Date.UTC(+y, M.indexOf(m), +d))); return `${M[x.getUTCMonth()]} ${x.getUTCDate()}, ${x.getUTCFullYear()}`; }));
  const cfg = JSON.parse(JSON.stringify(CFG)); cfg.season = sy(Y1); cfg.rawFolder = RN; cfg.contractSheet = `Contract Sheet ${sy(Y1)}.xlsx`;
  fs.writeFileSync(path.join(dir, 'config/league.json'), JSON.stringify(cfg, null, 1));
  // the NHL reports the build reads, from data/league.js
  const cache = path.join(dir, 'tools/cache'), put = (k, d) => fs.writeFileSync(path.join(cache, k.replace(/[^A-Za-z0-9_.-]+/g, '_') + '.json'), JSON.stringify(d)); fs.mkdirSync(cache);
  const P = HQ.players.filter((p) => p.nhl), rosters = {}, G = (p) => p.pos === 'G';
  for (let y = Y1 - 4; y < Y1; y++) {
    const s = sid(y), sk = { summary: [], realtime: [], summaryshooting: [], timeonice: [], bios: [] }, gk = { summary: [], bios: [] };
    P.forEach((p) => {
      const h = (p.h || []).find((r) => r[0] === s), t = p.ytd, now = y === Y1 - 1 && t && t[0] > 0, id = { playerId: p.nhl, seasonId: s };
      if (!h && !now) return;
      const bio = Object.assign({ skaterFullName: p.n, goalieFullName: p.n, birthDate: p.dob, positionCode: G(p) ? 'G' : p.pos === 'D' ? 'D' : 'C', currentTeamAbbrev: p.nt || p.t, shootsCatches: p.sh, height: p.ht, weight: p.wt, nationalityCode: p.nat }, id);
      if (G(p)) {
        const r = h || [s, t[0], t[1], t[2], t[3], t[4], p.sa || 100, p.nt || p.t]; gk.bios.push(bio);
        gk.summary.push(Object.assign({ gamesPlayed: r[1], gamesStarted: r[1], wins: r[2], goalsAgainst: Math.round(r[3] * r[1]), shotsAgainst: r[6], shutouts: r[5], goalsAgainstAverage: r[3], savePct: r[4], saves: Math.round(r[6] * r[4]), timeOnIce: r[1] * 3600, teamAbbrevs: r[7] }, id));
      } else {
        const r = h || [s, t[0], t[2], t[3], t[4], t[5], t[6], t[7], t[8], t[9], t[5] * 2 + t[0], t[6] * 3, t[0], p.nt || p.t]; sk.bios.push(bio);
        sk.summary.push(Object.assign({ gamesPlayed: r[1], goals: r[2], assists: r[3], points: r[2] + r[3], penaltyMinutes: r[4], shots: r[5], ppPoints: r[6], shPoints: 0, teamAbbrevs: r[13], positionCode: bio.positionCode }, id));
        sk.realtime.push(Object.assign({ hits: r[7], blockedShots: r[8], takeaways: r[9] }, id)); sk.summaryshooting.push(Object.assign({ satTotal: r[10] }, id));
        sk.timeonice.push(Object.assign({ ppTimeOnIce: r[11] * 60, shTimeOnIce: r[12] * 60, timeOnIce: r[1] * 900 }, id));
      }
    });
    Object.keys(sk).forEach((k) => put(`stats_skater_${k}_${s}_2`, { data: sk[k], total: sk[k].length })); Object.keys(gk).forEach((k) => put(`stats_goalie_${k}_${s}_2`, { data: gk[k], total: gk[k].length }));
  }
  P.forEach((p) => {
    const nm = /^(\S+) (.*)$/.exec(p.n) || [0, p.n, ''], t = p.nt || p.t;
    if (t) (rosters[t] = rosters[t] || { forwards: [], defensemen: [], goalies: [] })[G(p) ? 'goalies' : p.pos === 'D' ? 'defensemen' : 'forwards'].push({ id: p.nhl, firstName: { default: nm[1] }, lastName: { default: nm[2] }, positionCode: G(p) ? 'G' : p.pos === 'D' ? 'D' : 'C', birthDate: p.dob });
    put('landing_' + p.nhl, { birthDate: p.dob, shootsCatches: p.sh, heightInInches: p.ht, weightInPounds: p.wt, birthCountry: p.nat, currentTeamAbbrev: p.nt, position: G(p) ? 'G' : p.pos === 'D' ? 'D' : 'C', playerSlug: p.slug, careerTotals: { regularSeason: { gamesPlayed: p.cgp || 0 } },
      seasonTotals: (p.car || []).map((r) => (G(p) ? { gameTypeId: 2, season: r[0], leagueAbbrev: r[1], teamName: { default: r[2] }, gamesPlayed: r[3], wins: r[4], goalsAgainstAvg: r[5], savePctg: r[6], shutouts: r[7] } : { gameTypeId: 2, season: r[0], leagueAbbrev: r[1], teamName: { default: r[2] }, gamesPlayed: r[3], goals: r[4], assists: r[5], points: r[6], pim: r[7] })) });
  });
  const d0 = Date.parse(HQ.meta.weeks[0].start + 'T12:00:00Z') + 364 * 864e5;
  Object.keys(HQ.nhl.sched).forEach((t) => {
    if (rosters[t]) put(`roster_${t}_${sid(Y1)}`, rosters[t]);
    put(`sched_${t}_${sid(Y1)}`, { games: HQ.nhl.sched[t].map((r) => ({ gameType: 2, gameDate: new Date(d0 + r[0] * 864e5).toISOString().slice(0, 10), homeTeam: { abbrev: r[2] ? t : r[1] }, awayTeam: { abbrev: r[2] ? r[1] : t } })) });
  });
  return { RN, R1 };
}
function build(dir) {
  const r = spawnSync('python3', ['-W', 'ignore', 'tools/build_data.py'], { cwd: dir, encoding: 'utf8', timeout: 90000, env: Object.assign({}, process.env, { DP_OFFLINE: '1', DP_TODAY: Y1 + '-09-01', DP_NOW: Y1 + '-09-01T15:00:00Z', FANTRAX_API_KEY: '' }) });
  return { ok: r.status === 0, log: (r.stdout || '') + (r.stderr || '') };
}

(async () => {
  // ------------------------------------------------------------------ this summer: the auction, on HQ as it is now
  const DIR = path.join(SP, 'auction'); fs.mkdirSync(DIR);
  proc = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--no-alerts', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [];
  const mk = async (name, origin) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const pg = await ctx.newPage(); pg.setDefaultTimeout(20000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message)); onAsk(pg, (d) => d.accept()); return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const cm = await mk('cm', URL0), act = (a) => cm.evaluate((x) => DP.AU.act(x).then((r) => (r.ok ? '' : r.err)), a);
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw'); await cm.click('text=Done');
  lap('set up');
  // contract calls: one of each kind and length there is, some let go, one graduate who didn't; the rest left to HQ's projection
  const calls = await cm.evaluate(() => DP.AU.v.calls.map((c) => ({ id: c.id, n: c.n, t: c.t, kind: c.kind, opts: c.opts })));
  const by = (k) => calls.filter((c) => c.kind === k), rfa = by('rfa'), elc = by('elc'), grad = by('grad'), made = [];
  const call = async (c, y) => { const e = await act({ type: 'cm.call', pid: c.id, y }); if (e) ok(false, c.n + ': ' + e); made.push([c, y]); };
  for (const y of [1, 2, 3, 4, 5, 6]) if (rfa[y - 1]) await call(rfa[y - 1], y);
  for (const c of rfa.slice(6, 9)) await call(c, 0);
  if (elc[0]) await call(elc[0], 1); if (elc[1]) await call(elc[1], 2);
  for (const [i, y] of [[0, 1], [1, 2], [2, 0], [3, -1]]) if (grad[i]) await call(grad[i], y);
  await act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } });
  if (await act({ type: 'cm.start', force: true })) ok(false, 'the auction starts');
  // sales: both ends of every band, the sellers' own teams (hometown discount) and others, a player let go in the calls,
  // goalies, and two players dropped with years left on their deals: one goes back to the team paying his dead cap
  const dead = HQ.league.penalties.filter((x) => x.amt[1] > 0).map((x) => ({ gm: x.gm, p: HQ.players.find((p) => p.n === x.n), amt: x.amt })).filter((x) => x.p && x.p.pos);
  for (const d of dead) if (!(await cm.evaluate((id) => !!DP.AU.pool[id], d.p.id))) { const e = await act({ type: 'cm.pool', add: { id: d.p.id, n: d.p.n, pos: d.p.pos, nhl: d.p.nt || d.p.t } }); if (e) ok(false, e); await cm.waitForFunction((id) => !!DP.AU.pool[id], d.p.id); }
  const pool = await cm.evaluate(() => Object.values(DP.AU.pool).filter((p) => DP.E.byId[p.id]).sort((a, b) => (b.v || 0) - (a.v || 0)).map((p) => ({ id: p.id, n: p.n, pos: p.pos, htd: p.htd, from: p.from })));
  const codes = CFG.teams.map((t) => t.code), used = new Set(), sales = [], bids = [100, 290, 300, 440, 450, 740, 750, 990, 1000, 1390, 1400, 1720, 110, 250, 310, 815, 100, 100, 100, 130];
  const sell = async (p, t, amt) => { used.add(p.id); const e = await act({ type: 'cm.assign', pid: p.id, team: t, amt, force: true }); if (e) ok(false, 'sale of ' + p.n + ': ' + e); else sales.push([p.id, t, amt]); };
  if (dead[0]) await sell(pool.find((p) => p.id === dead[0].p.id), dead[0].gm, 320);
  if (dead[1]) await sell(pool.find((p) => p.id === dead[1].p.id), codes.find((t) => t !== dead[1].gm), 180);
  const odd = pool.filter((p) => /[^A-Za-z .-]/.test(p.n)).slice(0, 2), goalies = pool.filter((p) => p.pos === 'G').slice(0, 2), letgo = pool.filter((p) => made.some(([c, y]) => c.id === p.id && y === 0)).slice(0, 2), fa = pool.filter((p) => !p.from).slice(0, 2);
  const list = [...odd, ...goalies, ...letgo, ...fa, ...pool].filter((p, i, a) => a.indexOf(p) === i && !used.has(p.id)).slice(0, bids.length);
  for (let i = 0; i < list.length; i++) await sell(list[i], i % 2 && list[i].htd ? list[i].htd : codes[(i * 5) % codes.length], bids[i]);
  // one sale put right afterwards, one given back
  const fix = sales[4], back = sales.pop(), lotOf = (pid) => cm.evaluate((p) => DP.AU.v.done.find((d) => d.pid === p && !d.ret).id, pid);
  await act({ type: 'cm.fixsale', lot: await lotOf(fix[0]), amt: 460, force: true }); await act({ type: 'cm.unsell', lot: await lotOf(back[0]) });
  await act({ type: 'cm.end' }); await cm.waitForFunction(() => DP.AU.v.status === 'done');
  lap(`${made.length} calls made of ${calls.length}, ${sales.length} players sold`);
  // the two copies a commissioner pastes into the sheet
  await go(cm, 'auction-results', '[data-cpk]');
  ok(await cm.inputValue('#aur-r0') === String(Y1 - 1), `the copies start at ${sy(Y1 - 1)}, as a ${sy(Y1)} sheet does`);
  const clip = async (sel) => { await cm.evaluate(() => navigator.clipboard.writeText('')); await cm.click(sel); await cm.waitForFunction(() => navigator.clipboard.readText().then((t) => !!t)); return cm.evaluate(() => navigator.clipboard.readText()); };
  const tsv = (await clip('[data-cpk]')) + (await clip('[data-cp=sheet]'));
  const want = await cm.evaluate(() => { const S = DP.AU.state(); return { entries: DPA.entries(S), won: DPA.results(S).map((r) => ({ pid: r.pid, bid: r.bid, htd: r.htd })), teams: S.teams.map((t) => ({ t: t.t, room: S.settings.caps.map((_, k) => DPA.seasonRoom(S, t.t, k)), spots: DPA.room(S, t.t).spotsLeft })), calls: S.calls.map((c) => ({ id: c.id, t: c.t, n: c.n, pick: c.pick })), gone: Object.keys(DP.AU.pool) }; });
  ok(tsv.split('\n').filter(Boolean).length === want.entries.length, `the copies hold every contract: ${want.entries.length} (${want.won.length} won, ${want.entries.length - want.won.length} kept)`);
  // the whole sheet in one file: the check before it, then the download
  await cm.click('[data-nsheet=check]'); await cm.waitForSelector('#aur-nsl');
  const chk = await cm.evaluate(() => ({ warn: [...document.querySelectorAll('#aur-nsl li.warn')].map((x) => x.innerText), all: document.querySelector('#modal-body').innerText }));
  // (what it may say here: a team these made-up calls and sales put over the cap, and a prospect Fantrax has as something else)
  const broke = want.teams.filter((w) => w.room[0] < 0).map((w) => CFG.teams.find((t) => t.code === w.t).name), oddOnes = HQ.players.filter((p) => p.gm && !p.sal && p.ct !== 'MNR' && p.c && p.c.sct === 'MNR').map((p) => p.n), says = (x, n) => chk.warn.some((w) => w.includes(n) && x.test(w));
  const extra = chk.warn.filter((w) => !broke.some((n) => w.includes(n) && /is over the cap/.test(w)) && !oddOnes.some((n) => w.includes(n)));
  ok(!extra.length && broke.every((n) => says(/is over the cap/, n)) && oddOnes.every((n) => says(/minors/, n)) && /cap space and open spots come out as the auction left them/.test(chk.all), `the check before the new sheet: every team's cap space and spots agree with the room, and it names the ${broke.length} team over its cap` + (extra.length ? ', but also: ' + extra.join(' | ') : ''));
  const FILE = path.join(SP, 'downloaded.xlsx'), [dl] = await Promise.all([cm.waitForEvent('download'), cm.click('[data-nsheet=get]')]); await dl.saveAs(FILE); await cm.evaluate(() => DP.ui.closeModal(true));
  ok(dl.suggestedFilename() === `Contract Sheet ${sy(Y1)}.xlsx`, 'it downloads as ' + dl.suggestedFilename());
  const rfaOn = await cm.evaluate(() => { const S = DP.AU.state(), n = (t) => t.split('\n').filter((l) => /\tBID\t/.test(l) && /\tRFA/.test(l)).length, off = n(DP.AU.sheetCopy(S)); S.settings.wonRfa = true; return [off, n(DP.AU.sheetCopy(S)), S.done.filter((d) => !d.ret && !d.void && DP.E.ageJune30(DP.E.byId[d.pid], d.term + 1) < 27).length]; });
  ok(rfaOn[0] === 0 && rfaOn[1] === rfaOn[2] && rfaOn[1] > 0, `a player won goes back to the auction when his deal ends; with the league setting on, the ${rfaOn[1]} still under 27 are RFAs`);
  // ------------------------------------------------------------------ Fantrax's new league once the list is typed in, and the new sheet
  const snap = JSON.parse(fs.readFileSync(path.join(REPO, CFG.rawFolder, 'fantrax/snapshot.json'), 'utf8')), fid = (id) => id.replace(/\*/g, ''), E1 = {};
  want.entries.forEach((e) => { E1[e.pid] = e; });
  want.gone.forEach((id) => { if (!E1[id]) delete snap.rosters[fid(id)]; });
  want.entries.forEach((e) => { const p = HQ.players.find((x) => x.id === e.pid), k = fid(e.pid); snap.rosters[k] = { ct: e.ct, gm: e.t, pos: p.pos, sal: e.sal * 10000, slot: 'A' }; snap.names[k] = snap.names[k] || { n: p.n, t: p.t }; });
  Object.values(snap.rosters).forEach((r) => { if (r.ct !== 'MNR') r.slot = 'A'; });
  Object.keys(snap.caps).forEach((t) => { snap.caps[t] = 113500000; }); snap.fetched = new Date(Date.now() + 6e4).toISOString(); snap.periods = []; snap.standings = []; snap.current = {}; snap.period = 1; snap.league.season = Y1;
  const capY1 = CFG.capByYear[sy(Y1)]; Object.keys(snap.caps).forEach((t) => { snap.caps[t] = Math.round(capY1 * 1e6); });
  fs.writeFileSync(path.join(SP, 'rows.tsv'), tsv);
  const sites = [];
  for (const tidy of [0, 1, 2]) {   // 2: the downloaded file, just as it is
    const dir = path.join(SP, 'next' + tidy), x = scratch(dir);
    fs.writeFileSync(path.join(x.R1, 'fantrax/snapshot.json'), JSON.stringify(snap)); fs.writeFileSync(path.join(x.R1, 'fantrax/moves.json'), '[]');
    if (tidy === 2) fs.copyFileSync(FILE, path.join(x.R1, `Contract Sheet ${sy(Y1)}.xlsx`));
    const r = tidy === 2 ? {} : spawnSync('python3', [path.join(__dirname, 'roundtrip_sheet.py'), path.join(REPO, CFG.rawFolder, CFG.contractSheet), path.join(x.R1, `Contract Sheet ${sy(Y1)}.xlsx`), path.join(SP, 'rows.tsv'), String(Y1), String(tidy)], { encoding: 'utf8' });
    if (r.status) ok(false, 'the new sheet: ' + r.stderr);
    const b = build(dir); ok(b.ok, `the data build runs on the ${sy(Y1)} sheet (${['old rows all left in', 'old rows of ended deals deleted', 'the downloaded file'][tidy]})` + (b.ok ? '' : ': ' + b.log.slice(-1200)));
    fs.writeFileSync(path.join(dir, 'build.log'), b.log); sites.push(dir);
  }
  // the rows pasted one column off (a sheet that starts with another season): the build stops and says so
  { const dir = path.join(SP, 'off'), x = scratch(dir); fs.writeFileSync(path.join(x.R1, 'fantrax/snapshot.json'), JSON.stringify(snap)); fs.writeFileSync(path.join(SP, 'off.tsv'), tsv.replace(/^((?:[^\t]*\t){10})/gm, '$1\t'));
    spawnSync('python3', [path.join(__dirname, 'roundtrip_sheet.py'), path.join(REPO, CFG.rawFolder, CFG.contractSheet), path.join(x.R1, `Contract Sheet ${sy(Y1)}.xlsx`), path.join(SP, 'off.tsv'), String(Y1), '0']);
    const b = build(dir); ok(!b.ok && /salaries in the wrong season columns/.test(b.log) && !fs.existsSync(path.join(dir, 'data/league.js')), 'pasted a season off, the build stops and says so, and the site keeps its old data'); }
  lap('four builds');
  // ------------------------------------------------------------------ HQ on the new season
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' }; let SITE = sites[0];
  const web = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'), f = p.startsWith('/data/') ? path.join(SITE, p) : path.join(REPO, p); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); }); });
  await new Promise((r) => web.listen(PORT + 1, r));
  for (let i = 0; i < 3; i++) {
    SITE = sites[i]; const tag = ['old rows left in: ', 'tidy sheet: ', 'downloaded file: '][i], hq = await mk('new ' + i, URL1);
    await hq.goto(URL1 + '/#/auction-setup'); await hq.waitForFunction(() => window.DP && DP.E && DP.E.P && DP.E.P.length && document.querySelector('#aur-lt, #aur-lf, form'));
    const got = await hq.evaluate((ids) => { const o = {}; ids.forEach((id) => { const p = DP.E.byId[id]; o[id] = p && { n: p.n, gm: p.gm, sal: p.sal, ct: p.ct, cy: p.cy, signed: p.c && p.c.signed, term: p.c && p.c.term }; }); return { season: DP.meta.season, p: o, teams: DP.E.teams.map((t) => { const y = DP.E.teamCap(t); return { t, space: y.map((x) => Math.round(x.space * 100)), n: DP.E.rosters[t].filter((p) => p.ct !== 'MNR').length }; }) }; }, want.entries.map((e) => e.pid));
    ok(got.season === sy(Y1), tag + 'HQ is on ' + got.season);
    const bad = [], end = {}, after = {}; tsv.split('\n').forEach((l) => { const c = l.split('\t'); after[c[0]] = c.slice(10).find((x) => /FA/.test(x) || 0); after[c[0]] = after[c[0]] && after[c[0]].replace(' | BID', ''); });
    want.entries.forEach((e) => {
      const g = got.p[e.pid]; if (!g) { bad.push(e.n + ' is missing'); return; }
      const yrs = g.cy.filter((x) => typeof x === 'number'), mark = g.cy[e.y];
      if (g.gm !== e.t || g.sal !== e.sal * 10000 || g.ct !== e.ct || g.signed !== Y1 || g.term !== e.y || yrs.length !== e.y || yrs.some((x) => Math.abs(x - e.sal / 100) > 1e-9) || mark !== after[e.n]) bad.push(`${e.n} (${e.why}, ${e.t} ${e.sal} ${e.ct} ${e.y}y) is ${JSON.stringify(g)}`);
      (end[e.why + ' ' + e.ct + ' ' + mark] = end[e.why + ' ' + e.ct + ' ' + mark] || []).push(e.n);
    });
    ok(!bad.length, tag + `all ${want.entries.length} players won or kept have the right team, salary, contract and years, and what comes after` + (bad.length ? ':\n      ' + bad.slice(0, 8).join('\n      ') : ''));
    if (!i) console.log('    ' + Object.keys(end).map((k) => k + ' ' + end[k].length).join(' · '));
    const capBad = want.teams.map((w) => { const g = got.teams.find((x) => x.t === w.t); return g.space[0] === w.room[0] ? '' : `${w.t}: the auction left $${w.room[0] / 100}M, HQ has $${g.space[0] / 100}M`; }).filter(Boolean);
    ok(!capBad.length, tag + `every team's ${sy(Y1)} cap space is what the auction left it with, to the cent` + (capBad.length ? ': ' + capBad.join('; ') : ''));
    const max = ((HQ.league.fantrax || {}).roster || {}).maxTotalPlayers || 23, spBad = want.teams.filter((w) => max - got.teams.find((x) => x.t === w.t).n !== w.spots).map((w) => w.t);
    ok(!spBad.length, tag + 'every team\'s open roster spots too' + (spBad.length ? ': ' + spBad.join(', ') : ''));
    // the downloaded file against the sheet made by hand: every player on a roster (those whose deals just run on and the
    // minors too) with the same contract, the same dead cap, and nobody the build had to guess years for
    if (i === 2) {
      const read = (d) => { const c = { window: {} }; c.window.window = c.window; vm.createContext(c.window); vm.runInContext(fs.readFileSync(path.join(d, 'data/league.js'), 'utf8'), c.window); return c.window.DP; }, H = read(sites[0]), D = read(sites[2]), own = (X) => X.players.filter((p) => p.gm);
      const line = (p) => (!p ? 'missing' : p.ct === 'MNR' ? p.gm + ' MNR' : JSON.stringify([p.gm, p.ct, p.sal, p.c && [p.c.y, p.c.signed, p.c.term, p.c.src]])), dif = own(H).filter((p) => line(p) !== line(D.players.find((q) => q.id === p.id))).map((p) => `${p.n}: by hand ${line(p)}, file ${line(D.players.find((q) => q.id === p.id))}`);
      ok(own(D).length === own(H).length && !dif.length, tag + `all ${own(H).length} players on a roster read the same as from the sheet made by hand, ${own(D).filter((p) => p.ct === 'MNR' && p.c && p.c.src === 'sheet' && p.c.y[0] === 0).length} of them in the minors at $0` + (dif.length ? ` except ${dif.length}:\n      ` + dif.slice(0, 8).join('\n      ') : ''));
      const pen = (X) => X.league.penalties.map((x) => x.gm + ' ' + x.n + ' ' + x.amt.join('/')).sort().join('; ');
      ok(pen(D) === pen(H) && dead.every((d) => D.league.penalties.some((x) => x.gm === d.gm && x.n === d.p.n && x.amt[0] === d.amt[1])), tag + `the dead cap too (${dead.length} players dropped with years left)` + (pen(D) === pen(H) ? '' : ':\n      ' + pen(H) + '\n      ' + pen(D)));
      const L = fs.readFileSync(path.join(sites[2], 'build.log'), 'utf8').split('\n').filter((l) => /not on contract sheet|salary differs|contract type differs|not a year|on contract sheet .* but not on/.test(l) && ![...oddOnes, ...dead.map((d) => d.p.n)].some((n) => l.includes(n)));
      ok(!L.length, tag + 'the build has nothing to say about it' + (L.length ? ': ' + L.slice(0, 6).join(' | ') : ''));
    }
    if (i) continue;
    // the "Enter on Fantrax" list on the new season's site, signed in to the same auction: it checks itself against the rosters
    await hq.fill('#aur-url', URL0); await hq.click('#aur-cf button'); await hq.waitForSelector('#aur-lt');
    await hq.selectOption('#aur-lt', '*commish*'); await hq.fill('#aur-lp', 'commish-pass-1'); await hq.click('#aur-lf2 button'); await hq.waitForFunction(() => DP.AU.live === 'live');
    await go(hq, 'auction-results', '#aur-ent .card');
    const ent = await hq.locator('#aur-ent').innerText();
    ok(new RegExp(`${want.entries.length} of ${want.entries.length} done`).test(ent) && /Every team, salary and contract matches/.test(ent), 'the "Enter on Fantrax" list on the new season\'s site ticks every one itself');
    const again = (await hq.evaluate(() => { const S = DP.AU.state(); return DP.AU.sheetCopy(S); }));
    ok(again === tsv, 'the copies for the sheet read the same from the new season\'s site');
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close(); web.close(); await new Promise((r) => { proc.once('exit', r); proc.kill(); });
  if (fail) console.log('  files kept in ' + SP); else fs.rmSync(SP, { recursive: true, force: true, maxRetries: 5 });
  lap(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
