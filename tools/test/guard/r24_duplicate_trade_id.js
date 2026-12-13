// F: guard.js indexes trades by id, the last one in the list winning (line 51: tA[x.id] = x). A manager puts a made-up
// trade at the FRONT of the list with the id of a trade already there: tA[id] is still the old trade, unchanged, so the
// made-up one is never checked. The made-up trade is "in review" with its review over and takes a rival's player for
// a spare; the server's clock (FX.runDue) carries out every trade in review whose window has passed. One manager, one
// change, no other team involved.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8956));
  const SPG = lg.manager('SPG'); await SPG.pull();
  const FX = SPG.FX, E = SPG.E;
  // any trade id SPG can see: its own old offer (withdrawn), so the list has one
  const spare = TU.cheapF(SPG, 'SPG')[0], other = TU.cheapF(SPG, 'SPG', 2)[1];
  const tid = await TU.offer(lg, 'SPG', 'M.M', ['p:' + other.id], []);
  let r = await SPG.act((FX) => FX.withdraw(FX.st().trades.find((x) => x.id === tid), 'SPG'));
  // the target: BHHC's best forward whose salary fits SPG's cap for the spare
  const star = E.P.filter((x) => FX.owner(x) === 'BHHC' && !x.G && !x.D && FX.slot(x) === 'F' && FX.sal(x) <= FX.cap('SPG').space + FX.sal(spare) - 0.5).sort((a, b) => (b.DV || 0) - (a.DV || 0))[0];
  r = await SPG.act((FX) => {
    const s = FX.st();
    s.trades.unshift({ id: tid, from: 'BHHC', to: 'SPG', give: ['p:' + star.id], get: ['p:' + spare.id], d: new Date().toISOString(), status: 'review', reviewUntil: new Date(Date.now() - 1000).toISOString(), atS: 'review' });
  });
  console.log('SPG puts a made-up "BHHC gives ' + star.n + ' for ' + spare.n + '" trade in review, reusing id ' + tid + ' ->', L.show(r));
  const ok = await L.until(async () => { await SPG.pull(); return SPG.FX.owner(star) === 'SPG'; }, 8000);
  const done = SPG.FX.st().trades.filter((x) => x.id === tid).map((x) => x.status);
  console.log('after the clock: owner of ' + star.n + ' = ' + SPG.FX.owner(star) + ' | trades with that id: ' + JSON.stringify(done) + ' | board: ' + JSON.stringify(SPG.FX.st().board.slice(-1)[0].t));
  L.verdict(r.s === 200 && ok, star.n + ' taken from BHHC by the server\'s clock carrying out a trade BHHC never saw');
});
