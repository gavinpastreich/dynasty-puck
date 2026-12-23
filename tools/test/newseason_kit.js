// The site moved to next season in a scratch folder, the way the New season checklist (docs/COMMISSIONER.md) has it: the raw folder,
// Fantrax's exports, the schedule (this season's, 364 days on) and the settings. The build reads no NHL site: its cache is filled
// from data/league.js (last season's lines = this season so far; shot attempts are stand-ins; nothing of it is published).
//   check_newseason.js, check_auction_roundtrip.js
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), vm = require('vm');
const REPO = path.resolve(__dirname, '../..');
const CFG = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8'));
const Y1 = +CFG.season.slice(0, 4) + 1, sy = (y) => y + '-' + String(y + 1).slice(2), sid = (y) => y * 10000 + y + 1;   // the new season's first year
const read = (f) => { const c = { window: {} }; c.window.window = c.window; vm.createContext(c.window); vm.runInContext(fs.readFileSync(f, 'utf8'), c.window); return c.window.DP; };
const HQ = read(path.join(REPO, 'data/league.js'));
// opts.last: this season's folder and the older ones come along too (without their nightly logs, but for Fantrax's), as on GitHub
function scratch(dir, opts) {
  const R0 = path.join(REPO, CFG.rawFolder), RN = 'raw/' + sy(Y1), R1 = path.join(dir, RN), PRE = 'Fantrax-Players-Dynasty Puck_', two = (y) => String(y % 100).padStart(2, '0') + String((y + 1) % 100).padStart(2, '0');
  fs.mkdirSync(path.join(R1, 'fantrax'), { recursive: true }); fs.mkdirSync(path.join(dir, 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'config'));
  fs.cpSync(path.join(REPO, 'tools'), path.join(dir, 'tools'), { recursive: true, filter: (f) => !/[\\/](cache|test|guide|app-server|auction-server|node_modules|legacy_scripts)$/.test(f) });
  const seasons = fs.readdirSync(path.join(REPO, 'raw')).filter((f) => /^20\d\d-\d\d$/.test(f) && f <= CFG.season).sort(), league = (f) => path.join(REPO, 'raw', f, 'league');
  seasons.filter((f) => fs.existsSync(league(f))).forEach((f) => fs.cpSync(league(f), path.join(R1, 'league'), { recursive: true }));
  if ((opts || {}).last) {
    seasons.forEach((s) => {
      const A = path.join(REPO, 'raw', s), L = path.join(dir, 'raw', s); fs.mkdirSync(path.join(L, 'fantrax'), { recursive: true });
      fs.readdirSync(A).filter((f) => fs.statSync(path.join(A, f)).isFile()).concat(['fantrax/snapshot.json', 'fantrax/moves.json'].filter((f) => fs.existsSync(path.join(A, f)))).forEach((f) => fs.copyFileSync(path.join(A, f), path.join(L, f)));
      if (fs.existsSync(league(s))) fs.cpSync(league(s), path.join(L, 'league'), { recursive: true });
    });
  }
  // (an empty line at the end: the build stops at a file that is last season's to the letter)
  const next = (a, b) => fs.writeFileSync(path.join(R1, b), fs.readFileSync(path.join(R0, a), 'utf8') + '\n');
  for (const k of ['Skaters', 'Goalies']) {
    next(`${PRE}${k}_Official${two(Y1 - 2)}.csv`, `${PRE}${k}_Official${two(Y1 - 1)}.csv`);
    next(`${PRE}${k}_Projected${two(Y1 - 1)}.csv`, `${PRE}${k}_Projected${two(Y1)}.csv`);
  }
  const later = (d) => new Date(d.getTime() + 364 * 864e5), M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  fs.writeFileSync(path.join(R1, 'h2h_schedule_fantrax.txt'), fs.readFileSync(path.join(R0, 'h2h_schedule_fantrax.txt'), 'utf8')
    .replace(/([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/g, (_, m, d, y) => { const x = later(new Date(Date.UTC(+y, M.indexOf(m), +d))); return `${M[x.getUTCMonth()]} ${x.getUTCDate()}, ${x.getUTCFullYear()}`; }));
  const cfg = JSON.parse(JSON.stringify(CFG)); cfg.season = sy(Y1); cfg.rawFolder = RN; cfg.contractSheet = `Contract Sheet ${sy(Y1)}.xlsx`;
  const dl = cfg.hometownDiscount.tradeDeadline; cfg.hometownDiscount.tradeDeadline = later(new Date(dl.slice(0, 10) + 'T12:00:00Z')).toISOString().slice(0, 10) + dl.slice(10);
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
module.exports = { REPO, CFG, HQ, Y1, sy, sid, read, scratch, build };
