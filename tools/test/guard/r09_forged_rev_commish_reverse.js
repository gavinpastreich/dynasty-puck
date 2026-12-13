// F: guard.js line 311 lets a manager change the `rev` (undo record) of any line already in the league log; only NEW
// lines' records are checked (lines 288-308). A manager drops a spare player (an ordinary move with an undo record),
// then rewrites that line's record to also "restore" a rival's star to his team and give him $20M of traded cap. When
// the commissioner reverses the drop (FX.reverse, e.g. "I dropped him by mistake"), the rival's star and the cap move.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8958));
  const ROO = lg.manager('ROO'), SPG = lg.manager('SPG'); await SPG.pull();
  const FX = SPG.FX, E = SPG.E;
  const spare = E.P.filter((x) => FX.owner(x) === 'SPG' && FX.slot(x) === 'BN' && !FX.deadOf(x).some((v) => v > 0)).sort((a, b) => (a.DV || 0) - (b.DV || 0))[0]
    || E.P.filter((x) => FX.owner(x) === 'SPG' && FX.slot(x) === 'MIN' && !FX.deadOf(x).some((v) => v > 0))[0];
  const star = E.P.filter((x) => FX.owner(x) === 'BHHC' && !x.G).sort((a, b) => (b.DV || 0) - (a.DV || 0))[0];
  let r = await SPG.act((FX) => FX.drop(spare));
  console.log('1. SPG drops', spare.n, '->', L.show(r));
  r = await SPG.act((FX) => {
    const ln = FX.st().log.find((e) => e.kind === 'drop' && e.rev && e.rev.ps.some((x) => x.id === spare.id));
    ln.rev.ps.push({ id: star.id, b: { own: 'SPG', slot: 'BN', blk: 0, wv: null }, a: FX.pState(star.id) });
    ln.rev.cap = { SPG: -20 };
  });
  console.log('2. SPG rewrites the undo record of its own drop line (adds', star.n, 'of BHHC and $20M of cap) ->', L.show(r));
  const c0 = SPG.FX.cap('SPG').space;
  r = await ROO.act((FX) => { const ln = FX.st().log.find((e) => e.kind === 'drop' && e.rev && e.rev.ps.some((x) => x.id === spare.id)); return FX.reverse(ln, 'SPG asked: dropped by mistake'); });
  console.log('3. the commissioner reverses SPG\'s drop ->', L.show(r), r.why || '');
  await SPG.pull();
  console.log('owner of', star.n, '=', SPG.FX.owner(star), '| owner of', spare.n, '=', SPG.FX.owner(spare), '| SPG cap space', c0.toFixed(2), '->', SPG.FX.cap('SPG').space.toFixed(2), '| capX', JSON.stringify(SPG.FX.st().capX));
  L.verdict(SPG.FX.owner(star) === 'SPG' && (SPG.FX.st().capX || {}).SPG === 20, star.n + ' moved from BHHC to SPG and SPG got $20M of cap when the commissioner reversed a drop');
});
