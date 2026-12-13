/* Dynasty Puck league server: the feed for the nightly data build (staging prototype).
 *
 * Today the nightly build (tools/build_data.py) takes the league's rosters, contracts, lineup slots, picks, team caps
 * and standings from Fantrax (tools/fantrax_api.py, a snapshot in raw/<season>/fantrax/snapshot.json). A league living
 * on the app has them on the league server instead, so the server hands them out in the same shape:
 *   GET /api/feed   (Authorization: Bearer <feed key>; the commissioner makes the key on the League server page)
 * and tools/fantrax_api.py reads it instead of Fantrax when DP_LEAGUE_SERVER (the server's address) and DP_LEAGUE_KEY
 * are set. Everything in it is public in any fantasy league (who owns whom, on what contract, in which slot; picks,
 * caps, standings, the lineups each week locked); nothing private (max bids, queues, claims, offers, messages).
 *
 * Fantrax's shape, with what only the app knows added:
 *   rosters  {fantrax id: {gm, ct, sal ($), slot A/R/M/IR, pos, cy (7 seasons: $M, 'RFA', 'UFA' or null), term, signed}}
 *   lineups  {period: {team: [[fantrax id, 'F'|'D'|'G'], ...]}}   each week's starters as they locked (s.lus)
 *   out      {period: {fantrax id: [team, last day counted, how]}} a locked starter dropped or traded mid-week
 *   sched    the next season's schedule from the schedule maker, if the commissioner saved one
 * The build then takes each player's contract years from cy (the app is the contract sheet). */
'use strict';
const SLOT = { F: 'A', D: 'A', G: 'A', BN: 'R', MIN: 'M', IR: 'IR' };
const bare = (id) => String(id).replace(/^\*+|\*+$/g, '');
const clone = (x) => JSON.parse(JSON.stringify(x));
const iso = (d) => d.toISOString().replace(/\.\d+Z$/, '+00:00');   // 2026-10-05T23:00:00+00:00 (Python reads it)

// DP: the app loaded in the league clock's sandbox (clock.js app()); doc: the whole league; opts.name, opts.v
function feed(DP, doc, opts) {
  opts = opts || {};
  const FX = DP.FX, E = DP.E, L = DP.league || {}, fxL = L.fantrax || {};
  FX._set(clone(doc));
  const s = FX.st(), teams = {}, rosters = {}, names = {}, elig = {}, caps = {};
  const div = fxL.divisions || {};
  E.teams.forEach((t) => {
    teams[t] = { code: t, name: (DP.U.teamName && DP.U.teamName(t)) || t, div: div[t] || null };
    caps[t] = Math.round((E.capOf(t, 0) + ((s.capX || {})[t] || 0)) * 1e6);
  });
  E.P.forEach((p) => {
    const t = FX.owner(p); if (!t || !teams[t]) return;
    const k = FX.k(p), id = bare(p.id), mine = !!(s.k || {})[p.id];
    const cy = E.YEARS.map((_, i) => { const v = (k.cy || [])[i]; return typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : (v === 'RFA' || v === 'UFA' ? v : null); });
    const c = p.c || {};
    rosters[id] = { gm: t, ct: k.ct || p.ct || '', sal: Math.round(FX.sal(p, 0) * 1e6), slot: SLOT[FX.slot(p)] || 'R', pos: p.pos,
      cy, term: mine ? (k.term || null) : (c.term || null), signed: mine ? (k.signed || null) : (c.signed || null) };
    names[id] = { n: p.n, t: p.nt || p.t || '', pos: p.pos };
    if (p.fd) elig[id] = 'F,D';
  });
  const now = E.now().getTime(), waivers = Object.keys(s.wv || {}).filter((id) => Date.parse(s.wv[id].until) > now && E.byId[id] && !FX.owner(E.byId[id])).map(bare).sort();
  const periods = E.weeks.map((w, i) => { const lt = E.lockTime(i); return { n: w.n, start: lt ? iso(lt) : w.start, end: w.end }; });
  const lockW = E.lockWeek(), nowW = E.nowWeek();
  // standings: the finished weeks of the regular season only (Fantrax's standings move once a week is over)
  let upTo = Math.min(nowW - 1, E.REG_WEEKS - 1);
  if (nowW >= 0 && nowW < E.REG_WEEKS) { const sc = FX.scoreWeek ? FX.scoreWeek(nowW) : null; if (sc && sc.final) upTo = nowW; }
  const st = [];
  if (FX.ownStandings && upTo >= 0) {
    const rows = FX.ownStandings(upTo).rows, top = rows[0];
    rows.forEach((r) => st.push({ t: r.t, rank: r.rank, W: r.W, L: r.L, T: r.T, gb: top ? ((top.W - r.W) + (r.L - top.L)) / 2 : 0, pct: Math.round(r.pct * 1e3) / 1e3 }));
  }
  const lineups = {}, out = {};
  Object.keys(s.lus || {}).forEach((w) => {
    const lu = s.lus[w], wk = E.weeks[+w]; if (!lu || !lu.t || !wk) return;
    const o = {}; Object.keys(lu.t).forEach((t) => { o[t] = Object.keys(lu.t[t]).map((id) => [bare(id), lu.t[t][id]]); });
    lineups[wk.n] = o;
    const left = lu.out || (FX.lusOut ? FX.lusOut(+w) : {});
    if (left && Object.keys(left).length) { const x = {}; Object.keys(left).forEach((id) => { x[bare(id)] = left[id]; }); out[wk.n] = x; }
  });
  let current = null;
  if (nowW >= 0 && lineups[(E.weeks[nowW] || {}).n]) {
    const n = E.weeks[nowW].n, a = {}; Object.keys(lineups[n]).forEach((t) => { a[t] = lineups[n][t].map((x) => x[0]).sort(); });
    current = { period: n, active: a };
  }
  // future picks only, as Fantrax lists them: this season's draft (the summer after it) until the app's draft room
  // has held it, and the years after
  const y0 = +String(E.YEARS[0]).slice(0, 4), held = s.dr && s.dr.done ? y0 + 1 : y0;
  const picks = (L.picks || []).filter((pk) => pk.year > held).map((pk) => ({ year: pk.year, round: pk.round, orig: pk.orig, owner: FX.pickOwner(pk) }))
    .sort((a, b) => a.year - b.year || a.round - b.round || (a.orig < b.orig ? -1 : a.orig > b.orig ? 1 : 0));
  const w0 = E.weeks[0] || {}, wN = E.weeks[E.weeks.length - 1] || {};
  return {
    source: 'league-server', fetched: iso(new Date(now)), v: opts.v || 0,
    period: lockW === null || !E.weeks[lockW] ? null : E.weeks[lockW].n, current,
    league: { id: '', name: opts.name || 'Dynasty Puck', url: opts.url || '', season: E.YEARS[0], start: w0.start || null, end: wN.end || null,
      playoffs: fxL.playoffs || null, roster: Object.assign({}, fxL.roster || {}, { maxTotalPlayers: (s.set && s.set.rosterMax) || (fxL.roster || {}).maxTotalPlayers }) },
    teams, periods, rosters, names, elig, waivers, caps, picks, standings: st, lineups, out,
    sched: s.nextSched ? clone(s.nextSched) : null,
  };
}
module.exports = { feed, SLOT };
