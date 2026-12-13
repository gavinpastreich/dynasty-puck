// F (same gap as r08): FX.lastMove / htdOf (fx-off.js lines 73-101) read the log's `cm` records to decide which team
// gets the hometown discount (10% off its winning auction bid). A manager adds one log line about his own team with a
// made-up commissioner move of a rival's player dated after the trade deadline: the rival loses its hometown discount
// on that player. (Backdating one for his own late pickup would give himself the discount the same way.)
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8951));
  const SPG = lg.manager('SPG'); await SPG.pull();
  const FX = SPG.FX, E = SPG.E;
  const p = E.P.find((x) => FX.owner(x) && FX.owner(x) !== 'SPG' && FX.htdOf(x) === FX.owner(x) && E.auctionValue(x, 1) > 5);
  const rival = FX.owner(p), dl = FX.deadlineDate();
  console.log(p.n + ' of ' + rival + ': hometown discount team before =', FX.htdOf(p), '(deadline ' + dl.toISOString() + ')');
  const r = await SPG.act((FX) => { FX.st().log.unshift({ d: new Date(dl.getTime() + 864e5).toISOString(), kind: 'commish', team: 'SPG', t: 'SPG put in a waiver claim', priv: 1, cm: { type: 'p', id: p.id, before: { own: 'SPG' }, after: { own: rival } } }); });
  console.log('SPG adds one private log line with a forged cm record ->', L.show(r));
  await SPG.pull();
  console.log('hometown discount team after =', SPG.FX.htdOf(p));
  L.verdict(r.s === 200 && SPG.FX.htdOf(p) === null, rival + ' no longer gets the hometown discount on ' + p.n);
});
