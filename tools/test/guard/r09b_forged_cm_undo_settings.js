// F (same gap as r08/r09: log records a manager writes are trusted): a manager adds a log line of kind "commish" about
// his own team with a `cm` record of type "set" (guard.js checks only `rev` records, lines 288-308). The commissioner's
// own Commissioner log (fx-cmtools.js line 216) lists it with an Undo button; FX.cmUndo puts s.set back to the record's
// "before": settings the manager wrote (here: 40-man rosters, no waivers, no trade review, $0.1M free agents).
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8955));
  const SPG = lg.manager('SPG'); await SPG.pull();
  const set0 = SPG.FX.st().set;
  const evil = Object.assign({}, set0, { rosterMax: 40, waiverHours: 0, tradeReview: 'none', faSalary: 0.1 });
  const r = await SPG.act((FX) => { FX.st().log.unshift({ d: new Date().toISOString(), kind: 'commish', team: 'SPG', t: 'Commissioner: South Philly Gravy fined $0.5M (late lineup)', cm: { cid: 'cmX1', type: 'set', before: evil, after: JSON.parse(JSON.stringify(set0)) } }); });
  console.log('SPG adds a "Commissioner: ..." log line with a settings undo record ->', L.show(r));
  L.verdict(r.s === 200, 'a made-up commissioner log line with a settings record saved (the commissioner\'s Undo on it would put SPG\'s settings in)');
});
