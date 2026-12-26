// F: a manager adds log lines "about his own team" (guard.js line 284 only checks e.team) carrying a made-up `cm` record
// (a commissioner move) for each of his opponent's locked starters, dated just after this week's lock. guard.js never
// looks at `cm` (only `rev`, lines 288-308). FX.lusOut (fx-score.js) reads `cm` records from the log and treats each of
// those starters as moved off the team on the week's first day, so their later games stop counting: the week's matchup
// flips. The lines can be private (priv: 1), so other managers' apps show only a hidden stand-in.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8957));
  const ROO = lg.manager('ROO'), SPG = lg.manager('SPG');
  let r = await ROO.raw([{ o: 'set', p: ['at'], v: '2026-09-01T00:00:00.000Z' }]);   // the league began before this week's lock
  const w = SPG.E.nowWeek();
  if (!(await L.until(async () => !!(((await SPG.pull()).doc.lus || {})[w]), 8000))) throw new Error('week did not lock');
  const m = (SPG.DP.meta.h2h || []).find((x) => x[0] === w + 1 && (x[1] === 'SPG' || x[2] === 'SPG')), opp = m[1] === 'SPG' ? m[2] : m[1];
  const sc0 = SPG.FX.scoreWeek(w), g0 = sc0.games.find((g) => g.a === 'SPG' || g.b === 'SPG');
  const rec = (g) => (g.a === 'SPG' ? g.sa : g.sb), recT = (o) => o.W + '-' + o.L + '-' + o.T;
  console.log('week', w + 1, 'SPG vs', opp, 'before:', recT(rec(g0)), '| ' + opp + ' goals', sc0.tot[opp].G, 'SOG', sc0.tot[opp].SOG);
  const starters = Object.keys(SPG.FX.st().lus[w].t[opp]);
  const day1 = new Date(SPG.E.lockTime(w).getTime() + 60e3).toISOString();
  r = await SPG.act((FX) => {
    const s = FX.st();
    starters.forEach((id) => s.log.unshift({ d: day1, kind: 'claim', team: 'SPG', t: 'SPG put in a waiver claim', priv: 1, cm: { type: 'p', id, before: { own: opp }, after: { own: null } } }));
  });
  console.log('SPG adds', starters.length, 'private log lines with forged cm records ->', L.show(r));
  await SPG.pull();
  const out = SPG.FX.lusOut(w), cut = Object.keys(out).filter((id) => out[id][0] === opp).length;
  const sc1 = SPG.FX.scoreWeek(w), g1 = sc1.games.find((g) => g.a === 'SPG' || g.b === 'SPG');
  console.log('after: ' + cut + ' of ' + opp + '\'s starters counted as gone after day 1; SPG', recT(rec(g1)), '| ' + opp + ' goals', sc1.tot[opp].G, 'SOG', sc1.tot[opp].SOG);
  const vM = (await lg.req('GET', 'doc', null, lg.tok['M.M'])).b.doc;
  console.log('another manager (M.M) sees the lines as:', JSON.stringify(vM.log.slice(0, 1)));
  L.verdict(r.s === 200 && cut === starters.length && sc1.tot[opp].SOG < sc0.tot[opp].SOG, opp + '\'s starters stop scoring after day 1; SPG\'s record ' + recT(rec(g0)) + ' -> ' + recT(rec(g1)));
});
