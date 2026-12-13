// F: when a trade with any cap-space leg ("c:") goes through on his yes, the accepting manager sets s.capX (every team's
// traded cap) to whatever he likes: guard.js line 190 only asks that some trade with a cap leg is going through.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8953), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'); await SPG.pull(); await CGN.pull();
  const a = TU.cheapF(SPG, 'SPG')[0], b = TU.cheapF(CGN, 'CGN')[0];
  const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id, 'c:0.1'], ['p:' + b.id]);
  console.log('SPG offers', a.n, '+ $0.1M of cap space for', b.n);
  const c0 = CGN.FX.cap('CGN').space, s0 = CGN.FX.cap('SPG').space, m0 = CGN.FX.cap('M.M').space;
  const r = await CGN.act((FX) => {
    const s = FX.st(), tr = s.trades.find((x) => x.id === tid);
    const res = FX.acceptTrade(tr); if (res.err) return res.err;
    s.capX = { CGN: 60, SPG: -0.1, 'M.M': -30 };                                     // $60M for CGN, $30M off a third team
    const ln = s.log.find((e) => e.rev && e.rev.tr === tid); ln.rev.cap = { CGN: 60, SPG: -0.1, 'M.M': -30 };
  });
  console.log('CGN accepts and writes capX ->', L.show(r));
  await CGN.pull();
  console.log('capX', JSON.stringify(CGN.FX.st().capX), '| CGN space', c0.toFixed(2), '->', CGN.FX.cap('CGN').space.toFixed(2), '| M.M (not in the deal)', m0.toFixed(2), '->', CGN.FX.cap('M.M').space.toFixed(2));
  L.verdict(r.s === 200 && (CGN.FX.st().capX || {}).CGN === 60, 'CGN gave itself $60M of cap space and took $30M from M.M, in a deal that moved $0.1M');
});
