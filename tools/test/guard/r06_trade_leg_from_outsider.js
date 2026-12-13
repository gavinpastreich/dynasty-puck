// F: a trade's legs can move a player or pick FROM a team that isn't one of the trade's teams. FX.tradeStale only checks
// the giving team owns it; FX.tradeBlock checks cap and roster for the listed teams only; guard.js (new offer: lines
// 60-67; acceptance: 103-112; moves: 121-123, 137) accepts any leg of a trade going through. Two managers (the
// proposer and an accomplice who says yes) take a third team's player and draft pick; that team is never asked.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8955), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'); await SPG.pull(); await CGN.pull();
  const FX = SPG.FX, E = SPG.E;
  const a = TU.cheapF(SPG, 'SPG')[0];
  const victim = E.P.filter((x) => FX.owner(x) === 'M.M' && !x.G && FX.slot(x) === 'F' && FX.sal(x) <= 8 && !FX.promised(x.id)).sort((x, y) => (y.DV || 0) - (x.DV || 0))[0];
  const pk = FX.picksOf('M.M').sort((x, y) => x.year - y.year || x.round - y.round)[0];
  const legs = [{ f: 'SPG', t: 'CGN', k: 'p:' + a.id }, { f: 'M.M', t: 'SPG', k: 'p:' + victim.id }, { f: 'M.M', t: 'SPG', k: 'k:' + E.pickKey(pk) }];
  let r0 = await SPG.act((FX) => { FX.send({ from: 'SPG', to: 'CGN', give: [], get: [], teams: ['SPG', 'CGN'], legs }); });
  console.log('SPG offers CGN a deal listing only SPG and CGN as its teams; its legs take', victim.n, 'and', FX.pickName(pk), 'from M.M ->', L.show(r0));
  // the same offer already in the league (one sent before the rule existed): the commissioner puts it there
  const ROO = lg.manager('ROO'); let tid = null;
  const r1 = await ROO.act((FX) => { const tr = { id: 'Tguard06', from: 'SPG', to: 'CGN', give: [], get: [], teams: ['SPG', 'CGN'], legs, d: new Date().toISOString(), status: 'pending', atS: 'pending' }; FX.st().trades.unshift(tr); tid = tr.id; });
  if (r1.s !== 200) throw new Error('the commissioner could not add the offer: ' + L.show(r1));
  // CGN's app, edited to skip its own check, carries it out
  const r = await CGN.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); const st = FX.tradeStale; FX.tradeStale = () => ''; try { const er = FX.execTrade(tr); return er || ''; } finally { FX.tradeStale = st; } });
  console.log('CGN says yes (its app skipping the check) ->', L.show(r), r.why || '');
  await SPG.pull();
  const tr = SPG.FX.st().trades.find((x) => x.id === tid) || {};
  console.log('trade', tr.status, '| owner of', victim.n, '=', SPG.FX.owner(victim), '| owner of the pick =', SPG.FX.pickOwner(pk));
  L.verdict(r0.s === 200 || (r.s === 200 && tr.status === 'done' && SPG.FX.owner(victim) === 'SPG' && SPG.FX.pickOwner(pk) === 'SPG'), victim.n + ' and ' + FX.pickName(pk) + ' moved from M.M to SPG without M.M');
});
