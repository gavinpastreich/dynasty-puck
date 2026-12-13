// F: a manager drops a BID/RFA1/ELC player (dead cap by the league's rules) and sends the drop without the dead cap.
// guard.js only checks dead cap when the change touches s.dead (line 170: if (!same(B.dead, A.dead))).
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8950));
  const SPG = lg.manager('SPG'); await SPG.pull();
  const FX = SPG.FX, E = SPG.E;
  const p = E.P.filter((x) => FX.owner(x) === 'SPG' && E.deadCapCounts({ ct: FX.k(x).ct }) && FX.deadOf(x)[0] > 0 && !FX.promised(x.id)).sort((a, b) => FX.deadOf(b)[0] - FX.deadOf(a)[0])[0];
  const dead0 = JSON.stringify((FX.st().dead || {}).SPG || []), cap0 = FX.cap('SPG').space;
  const honest = FX.deadOf(p);
  const r = await SPG.act((FX) => {
    FX.drop(p);
    const s = FX.st(); s.dead.SPG.pop(); if (!s.dead.SPG.length) delete s.dead.SPG;   // no dead cap
    if (s.log[0] && s.log[0].rev) s.log[0].rev.dead = [];                                  // the log line's undo record agrees
  });
  console.log('drop of', p.n, JSON.stringify(FX.k(p)), 'rule dead cap', JSON.stringify(honest), '->', L.show(r));
  await SPG.pull();
  const dead1 = JSON.stringify((SPG.FX.st().dead || {}).SPG || []), cap1 = SPG.FX.cap('SPG').space;
  console.log('SPG dead before', dead0, 'after', dead1, '| cap space', cap0.toFixed(2), '->', cap1.toFixed(2), '| owner now', SPG.FX.owner(p));
  L.verdict(r.s === 200 && dead0 === dead1 && !SPG.FX.owner(p), p.n + ' dropped with $0 dead cap instead of ' + honest.filter((v) => v > 0).map((v) => v.toFixed(2)).join('/') + ' ($M by season)');
});
