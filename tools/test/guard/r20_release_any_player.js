// F: guard.js compares with J(x) = JSON.stringify(x === undefined ? null : x) (line 28), so "no entry" and null look the
// same, but the app tells them apart: s.own[id] missing = the player is on his Fantrax team (p.gm); s.own[id] = null = a
// free agent (FX.ownerIn, fx-core.js line 139). A manager sets own[id] = null for another team's player who has no entry
// yet (every player who hasn't moved since the league began): the player list (pids, line 128) leaves him out, so
// nothing is checked, and he becomes a free agent with no waivers. In the next change the manager signs him at the FA
// minimum like any free agent. The same blind spot works the other way (step 3): deleting the null entry of a player a
// rival dropped puts him back on the rival's roster at his full salary, on top of the dead cap the rival already took.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8959));
  const SPG = lg.manager('SPG'); await SPG.pull();
  const FX = SPG.FX, E = SPG.E;
  const own0 = FX.st().own;
  const star = E.P.filter((x) => FX.owner(x) && FX.owner(x) !== 'SPG' && !x.G && !Object.prototype.hasOwnProperty.call(own0, x.id)).sort((a, b) => (b.DV || 0) - (a.DV || 0))[0];
  const was = FX.owner(star), k0 = JSON.stringify(FX.k(star));
  let r = await SPG.raw([{ o: 'set', p: ['own', star.id], v: null }]);
  console.log('1. SPG sets own["' + star.id + '"] = null for ' + star.n + ' of ' + was + ' ' + k0 + ' ->', L.show(r));
  await SPG.pull();
  console.log('   now: owner', SPG.FX.owner(star), '| on waivers?', SPG.FX.onWaivers(star), '| ' + was + ' active roster', SPG.FX.nonMinors(was));
  const drop = E.P.filter((x) => SPG.FX.owner(x) === 'SPG' && SPG.FX.slot(x) === 'BN' && !x.G && !SPG.FX.promised(x.id)).sort((a, b) => (a.DV || 0) - (b.DV || 0))[0];
  const r2 = await SPG.act((FX) => { const why = FX.add('SPG', star, drop); return why; });
  await SPG.pull();
  console.log('2. SPG adds him (dropping ' + drop.n + ') ->', L.show(r2), r2.why || '', '| owner', SPG.FX.owner(star), JSON.stringify(SPG.FX.k(star)), SPG.FX.slot(star));
  const CGN = lg.manager('CGN'); await CGN.pull();
  const bad = E.P.filter((x) => CGN.FX.owner(x) === 'CGN' && CGN.FX.deadOf(x)[0] > 0 && !CGN.FX.promised(x.id) && CGN.FX.slot(x) !== 'MIN').sort((a, b) => CGN.FX.sal(b) - CGN.FX.sal(a))[0];
  const r3a = await CGN.act((FX) => FX.drop(bad));
  await CGN.pull(); const c0 = CGN.FX.cap('CGN').space;
  const r3 = await SPG.raw([{ o: 'del', p: ['own', bad.id] }]);
  await CGN.pull();
  console.log('3. CGN drops ' + bad.n + ' ($' + CGN.FX.sal(bad) + 'M, dead cap taken) -> ' + L.show(r3a) + '; SPG deletes his own entry -> ' + L.show(r3) + '; owner ' + CGN.FX.owner(bad) + ', CGN cap space ' + c0.toFixed(2) + ' -> ' + CGN.FX.cap('CGN').space.toFixed(2));
  L.verdict(r.s === 200 && r2.s === 200 && SPG.FX.owner(star) === 'SPG' && r3.s === 200 && CGN.FX.owner(bad) === 'CGN', star.n + ' taken from ' + was + ' (contract ' + k0 + ') and signed by SPG at the FA minimum, ' + JSON.stringify(SPG.FX.k(star)));
});
