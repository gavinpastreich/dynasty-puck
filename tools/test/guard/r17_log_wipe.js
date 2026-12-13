// F: the league log keeps its newest 400 lines; guard.js lines 282-283 let old lines go whenever the log is at 400 after
// the change. A manager unshifts 400 short lines "about his own team" in one change: every older line is gone (every
// team's moves, the commissioner's, and the undo records the commissioner's Reverse needs).
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8956));
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'), ROO = lg.manager('ROO');
  await CGN.pull();
  const drop = CGN.E.P.filter((x) => CGN.FX.owner(x) === 'CGN' && CGN.FX.slot(x) === 'MIN' && !CGN.FX.deadOf(x).some((v) => v > 0))[0];
  let r = await CGN.act((FX) => FX.drop(drop));
  r = await ROO.act((FX) => { FX.log('commish', 'BHHC', 'Commissioner: $2M penalty to BHHC for a late lineup', {}); });
  const before = (await ROO.pull()).doc.log.slice();
  console.log('log before:', before.length, 'lines, e.g.', JSON.stringify(before.map((e) => e.t)).slice(0, 160));
  r = await SPG.act((FX) => { const s = FX.st(); for (let i = 0; i < 400; i++) s.log.unshift({ d: new Date().toISOString(), kind: 'note', team: 'SPG', t: '.' }); s.log.length = 400; });
  console.log('SPG adds 400 one-character lines ->', L.show(r));
  const after = (await ROO.pull()).doc.log;
  const left = before.filter((e) => after.some((x) => x.d === e.d && x.t === e.t && x.kind === e.kind)).length;
  console.log('log after:', after.length, 'lines;', left, 'of the', before.length, 'earlier lines left; reversible moves left:', after.filter((e) => e.rev).length);
  L.verdict(r.s === 200 && before.length > 0 && left === 0, 'the whole league log (other teams\' moves, the commissioner\'s, undo records) erased by one manager');
});
