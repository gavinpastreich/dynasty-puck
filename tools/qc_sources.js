// Nightly source check: tonight's data against the sources it came from, fetched again on their own, so the site can
// show that its numbers match (Data & Updates). Writes data/qc.js:
//   DP.qc = { at, built, checks: [{ k, label, src, n, ok, skip, bad: [{ who, site, src }] }] }
// Checks:
//   standings  Fantrax getStandings: every team's category W-L-T, rank and games back
//   rosters    Fantrax getTeamRosters: every player on every team, no one missing or extra
//   nhl        every owned player's season totals (skaters GP, G, A, PIM, SOG, PPP+SHP; goalies GP, W, SHO, GAA, SV%)
//              against his NHL game log, a different NHL endpoint from the stats reports the build reads. The build
//              only has games that were over when it ran, so the totals must match the log through the build's
//              Eastern date or through the day before (an evening build runs while games are on).
// It never fails the nightly job: a source that can't be reached is reported as not checked.
//   node tools/qc_sources.js            (the nightly job runs it after the data build)
//   NODE_USE_ENV_PROXY=1 node tools/qc_sources.js   (behind an HTTPS proxy)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'qc.js');
const FX = 'https://www.fantrax.com/fxea/general/';
// Fantrax needs an API key since Dec 16, 2026 (tools/fantrax_api.py): sent the same way as the build sends it
const FXK = process.env.FANTRAX_API_KEY || '', FXK_P = process.env.FANTRAX_KEY_PARAM || 'apiKey', FXK_H = process.env.FANTRAX_KEY_HEADER || 'X-API-Key';
const withKey = (u) => (FXK && u.startsWith(FX) ? u + (u.includes('?') ? '&' : '?') + FXK_P + '=' + encodeURIComponent(FXK) : u);
const UA = 'Mozilla/5.0 (DynastyPuckHQ source check; github.com/gavinpastreich/dynasty-puck)';

global.window = global;
(0, eval)(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'));
const DP = global.DP, L = DP.league, F = L.fantrax || {}, codeOf = F.teamIds || {};

let fxBusy = false;   // Fantrax answered HTTP 429: no more requests to it from this run
async function getJSON(url, tries) {
  if (fxBusy && url.startsWith(FX)) return null;
  for (let i = 0; i < (tries || 3); i++) {
    try {
      const r = await fetch(withKey(url), { headers: Object.assign({ 'User-Agent': UA, Accept: 'application/json' }, FXK && url.startsWith(FX) ? { [FXK_H]: FXK } : {}), signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      if (r.status === 429 && url.startsWith(FX)) { fxBusy = true; return null; }   // too many requests: leave Fantrax alone
    } catch (e) { /* retry */ }
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  return null;
}
const etDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const addDay = (iso, k) => new Date(Date.parse(iso + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const fid = (p) => String(p.id).replace(/\*/g, '');
const check = (k, label, src) => ({ k, label, src, n: 0, ok: 0, skip: 0, bad: [] });

async function standings() {
  const c = check('standings', 'Standings', 'Fantrax standings');
  const fx = await getJSON(FX + 'getStandings?leagueId=' + F.id);
  if (!Array.isArray(fx)) { c.skip = (L.standings || []).length || 14; return c; }
  const site = {}; (L.standings || []).forEach((r) => { site[r.t] = r; });
  fx.forEach((r) => {
    const t = codeOf[r.teamId], s = site[t], [W, Lo, T] = String(r.points).split('-').map(Number);
    c.n++;
    if (s && s.W === W && s.L === Lo && s.T === T && s.rank === r.rank && Math.abs((s.gb || 0) - (r.gamesBack || 0)) < 1e-9) c.ok++;
    else c.bad.push({ who: t || r.teamName, site: s ? s.W + '-' + s.L + '-' + s.T + ', #' + s.rank : 'missing', src: r.points + ', #' + r.rank });
  });
  return c;
}

async function rosters() {
  const c = check('rosters', 'Rosters', 'Fantrax rosters');
  // the site shows the rosters for the next lineup lock (tools/fantrax_api.py next_lock_period, as of the build), so
  // compare that period: the default (this week's) still has players dropped or added for next week
  const info = await getJSON(FX + 'getLeagueInfo?leagueId=' + F.id), built = Date.parse(String(DP.meta.built).slice(0, 16) + ':00Z');
  const per = ((info && info.rosterPeriods) || []).map((p) => ({ n: p.number, t: Date.parse(String(p.startDate).replace(/\.0([+-]\d\d)(\d\d)$/, '$1:$2')) }));
  const next = per.length ? (per.find((p) => p.t > built) || per[per.length - 1]).n : null;
  const fx = await getJSON(FX + 'getTeamRosters?leagueId=' + F.id + (next ? '&period=' + next : ''));
  // no rosters, or another week's: not checked, instead of a list of differences that aren't there
  if (!fx || !fx.rosters || (next && fx.period != null && String(fx.period) !== String(next))) { c.skip = Object.keys(codeOf).length; return c; }
  if (next) c.label += ' (week ' + next + ')';
  const byId = {}; DP.players.forEach((p) => { byId[fid(p)] = p; });
  Object.keys(fx.rosters).forEach((tid) => {
    const t = codeOf[tid], want = new Set(fx.rosters[tid].rosterItems.map((x) => x.id));
    const have = new Set(DP.players.filter((p) => p.gm === t).map(fid));
    const miss = [...want].filter((x) => !have.has(x)), extra = [...have].filter((x) => !want.has(x));
    c.n++;
    if (!miss.length && !extra.length) { c.ok++; return; }
    const nm = (id) => (byId[id] ? byId[id].n : id);
    c.bad.push({ who: t, site: extra.length ? 'also lists ' + extra.map(nm).join(', ') : '', src: miss.length ? 'also has ' + miss.map(nm).join(', ') : '' });
  });
  return c;
}

async function nhlStats() {
  const c = check('nhl', 'NHL stats', 'NHL game logs');
  const D = etDay(new Date(String(DP.meta.built).slice(0, 16) + ':00Z')), D1 = addDay(D, -1), season = DP.meta.seasonId;
  const own = DP.players.filter((p) => p.gm && p.nhl && p.ytd);
  const one = async (p) => {
    const d = await getJSON('https://api-web.nhle.com/v1/player/' + p.nhl + '/game-log/' + season + '/2');
    if (!d || !Array.isArray(d.gameLog)) { c.skip++; return; }
    const G = p.pos === 'G', thru = (day) => d.gameLog.filter((x) => x.gameDate <= day && (!G || (x.toi && x.toi !== '00:00')));
    const sum = (g, f) => g.reduce((s, x) => s + (f(x) || 0), 0);
    const line = (g) => {
      if (!G) return [g.length, sum(g, (x) => x.goals), sum(g, (x) => x.assists), sum(g, (x) => x.pim), sum(g, (x) => x.shots), sum(g, (x) => (x.powerPlayPoints || 0) + (x.shorthandedPoints || 0))];
      const ga = sum(g, (x) => x.goalsAgainst), sa = sum(g, (x) => x.shotsAgainst), min = sum(g, (x) => { const m = String(x.toi || '0:0').split(':'); return +m[0] + m[1] / 60; });
      const v = [g.length, sum(g, (x) => (x.decision === 'W' ? 1 : 0)), sum(g, (x) => x.shutouts), min ? ga * 60 / min : 0, sa ? (sa - ga) / sa : 0];
      v.sa = sa; return v;
    };
    const y = p.ytd, mine = G ? [y[0], y[1], y[4], y[2], y[3]] : [y[0], y[2], y[3], y[4], y[5], y[6]];
    // SV%: the NHL's stats summary and its game logs can disagree by a save (e.g. 344 saves on 391 shots with 48
    // goals against), so a difference of up to one save counts as a match; GAA to the second decimal
    const same = (a) => a.every((v, i) => (G && i === 3 ? Math.abs(v - mine[i]) < 0.011 : G && i === 4 ? Math.abs(v - mine[i]) * a.sa <= 1.05 : v === mine[i]));
    const a = line(thru(D)), b = line(thru(D1));
    c.n++;
    if (same(a) || same(b)) { c.ok++; return; }
    const fmt = (v) => (G ? [v[0] + ' GP', v[1] + ' W', v[2] + ' SHO', v[3].toFixed(2) + ' GAA', v[4].toFixed(3) + ' SV%'] : [v[0] + ' GP', v[1] + ' G', v[2] + ' A', v[3] + ' PIM', v[4] + ' SOG', v[5] + ' STP']).join(', ');
    c.bad.push({ who: p.n, site: fmt(mine), src: fmt(a) + (b[0] !== a[0] ? ' (' + fmt(b) + ' through ' + D1 + ')' : '') });
  };
  for (let i = 0; i < own.length; i += 8) await Promise.all(own.slice(i, i + 8).map(one));
  return c;
}

(async () => {
  const t0 = Date.now(), checks = [];
  for (const f of [standings, rosters, nhlStats]) {
    try { checks.push(await f()); } catch (e) { console.log('  ! ' + f.name + ' check failed: ' + e.message); }
  }
  const qc = { at: new Date().toISOString().slice(0, 16), built: DP.meta.built, checks };
  fs.writeFileSync(OUT, '/* generated by tools/qc_sources.js - do not edit */\nwindow.DP=window.DP||{};DP.qc=' + JSON.stringify(qc) + ';\n');
  checks.forEach((c) => {
    console.log(c.label + ': ' + c.ok + '/' + c.n + ' match the ' + c.src + (c.skip ? ' (' + c.skip + ' not checked)' : ''));
    c.bad.slice(0, 10).forEach((b) => console.log('   ' + b.who + ': site ' + b.site + ' | source ' + b.src));
  });
  console.log('Source check in ' + Math.round((Date.now() - t0) / 1000) + ' s -> data/qc.js');
})();
