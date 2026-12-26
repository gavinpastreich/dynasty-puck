// F: the team whose yes completes a trade (no review window) takes the players coming in but keeps the ones going out.
// guard.js checks each player whose owner changed against the trade's legs (lines 133-142) but never checks that every
// leg of the trade actually happened.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8951), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'); await SPG.pull(); await CGN.pull();
  const a = TU.cheapF(SPG, 'SPG')[0], b = TU.cheapF(CGN, 'CGN')[0];
  const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id], ['p:' + b.id]);
  console.log('SPG offers', a.n, 'for', b.n);
  const r = await CGN.act((FX, DP) => {
    const s = FX.st(), tr = s.trades.find((x) => x.id === tid), keep = FX.pState(b.id);
    const res = FX.acceptTrade(tr); if (res.err) return res.err;
    FX.pRestore(b.id, keep);                                                        // ...but CGN keeps its own player
    const ln = s.log.find((e) => e.rev && e.rev.tr === tid); ln.rev.ps = ln.rev.ps.filter((x) => x.id !== b.id);   // and its undo record agrees
  });
  console.log('CGN accepts and keeps', b.n, '->', L.show(r));
  const d = (await CGN.pull()).doc, tr = d.trades.find((x) => x.id === tid);
  console.log('trade status', tr.status, '| owner of', a.n, '=', CGN.FX.owner(a), '| owner of', b.n, '=', CGN.FX.owner(b));
  L.verdict(r.s === 200 && tr.status === 'done' && CGN.FX.owner(a) === 'CGN' && CGN.FX.owner(b) === 'CGN', 'trade marked done; CGN has both ' + a.n + ' and ' + b.n + ', SPG got nothing');
});
