// F: guard.js lines 194-197 check the roster limit and the cap after a change only when no trade goes through in it
// ("a trade going through was checked as a whole"). Each add is judged alone on the league before the change
// (FX.canAdd, line 156), so a manager who completes any trade can add several free agents in the same change and end
// up over the roster limit (and the cap). Control: the same adds without the trade are refused.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8954), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'); await SPG.pull(); await CGN.pull();
  const FX = CGN.FX;
  const fas = CGN.E.P.filter((p) => !FX.owner(p) && !FX.onWaivers(p) && !FX.mnrAdd(p) && !p.G).sort((x, y) => (y.DV || 0) - (x.DV || 0)).slice(0, 5);
  const addAll = (FX) => { const s = FX.st(); fas.forEach((p) => { s.own[p.id] = 'CGN'; s.k[p.id] = { ct: 'FA', cy: [s.set.faSalary] }; }); };
  const n0 = FX.nonMinors('CGN');
  const ctl = await CGN.act((FX) => { addAll(FX); });
  console.log('control: CGN (' + n0 + ' active, max 23) adds ' + fas.length + ' free agents at once, no trade ->', L.show(ctl));
  const a = TU.cheapF(SPG, 'SPG')[0], b = TU.cheapF(CGN, 'CGN')[0];
  const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id], ['p:' + b.id]);
  const r = await CGN.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); const res = FX.acceptTrade(tr); if (res.err) return res.err; addAll(FX); });
  console.log('CGN accepts a 1-for-1 and adds the same ' + fas.length + ' in that change ->', L.show(r));
  await CGN.pull();
  const n1 = CGN.FX.nonMinors('CGN');
  console.log('CGN active roster', n0, '->', n1, '(max', CGN.FX.st().set.rosterMax + ') | added:', fas.map((p) => p.n).join(', '));
  L.verdict(ctl.s === 403 && r.s === 200 && n1 > CGN.FX.st().set.rosterMax, 'CGN has ' + n1 + ' players on the active roster (max 23)');
});
