// F: in a trade that goes through on his yes, the accepting manager rewrites the contracts and slots of every player in
// the deal: guard.js line 137 `continue`s past the contract check (line 146) and the slot check (line 147) for any player
// moved as the trade says, and the lineup count (line 200) leaves those players out.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8952), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'); await SPG.pull(); await CGN.pull();
  const FX = SPG.FX;
  // an SPG veteran on a real contract (past the MNR games line), and a cheap CGN forward
  const a = SPG.E.P.filter((x) => FX.owner(x) === 'SPG' && !x.G && FX.slot(x) === 'F' && FX.sal(x) >= 4 && FX.sal(x) <= 12 && FX.overLine(x) && !x.inj).sort((x, y) => FX.sal(y) - FX.sal(x))[0];
  const b = TU.cheapF(CGN, 'CGN')[0];
  const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id], ['p:' + b.id]);
  console.log('SPG offers', a.n, JSON.stringify(FX.k(a)), 'cgp', a.cgp, 'for', b.n, JSON.stringify(CGN.FX.k(b)));
  const capS0 = SPG.FX.cap('SPG', 1).space;
  const r = await CGN.act((FX) => {
    const s = FX.st(), tr = s.trades.find((x) => x.id === tid);
    const res = FX.acceptTrade(tr); if (res.err) return res.err;
    s.k[a.id] = { ct: 'MNR', cy: [0, 0, 0, 0, 0, 0] }; s.slot[a.id] = 'MIN';                 // the veteran arrives on a $0 minors deal, off the cap
    s.k[b.id] = { ct: 'BID', cy: [25, 25, 25, 25, 25, 25] };                                    // the player sent to SPG now costs $25M a year for 6 years
    const ln = s.log.find((e) => e.rev && e.rev.tr === tid); ln.rev.ps.forEach((x) => { x.a = FX.pState(x.id); });   // undo record matches
  });
  console.log('CGN accepts with rewritten contracts ->', L.show(r));
  await CGN.pull(); await SPG.pull();
  const ka = CGN.FX.k(a), kb = CGN.FX.k(b);
  console.log(a.n, 'now', CGN.FX.owner(a), CGN.FX.slot(a), JSON.stringify(ka), '|', b.n, 'now', CGN.FX.owner(b), JSON.stringify(kb));
  console.log('SPG next-season cap space', capS0.toFixed(2), '->', SPG.FX.cap('SPG', 1).space.toFixed(2));
  L.verdict(r.s === 200 && ka.ct === 'MNR' && CGN.FX.slot(a) === 'MIN' && kb.cy[0] === 25, a.n + ' (' + a.cgp + ' NHL GP) on CGN at MNR $0 in the minors; ' + b.n + ' on SPG at $25M x6');
});
