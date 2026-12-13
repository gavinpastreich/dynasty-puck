// F: with a pick (np === 1), guard.js (lines 380-389) checks the pick but not what the change does to dr.ends, dr.otcAt or
// dr.over; they are checked only when no pick is made (line 390). A team makes its pick and sets the next team's clock
// (dr.ends) in the past: the server's room (dtick) picks for the next team at once ("time ran out"), from its queue or
// the best available, with none of its 25 seconds (hours in a real league) to choose.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8953));
  const ROO = lg.manager('ROO');
  let r = await ROO.act((FX) => { FX._room.startDraft(); });
  let d = (await ROO.pull()).doc.dr;
  const T = d.order[d.i].owner, next = d.order[d.i + 1].owner, MT = lg.manager(T); await MT.pull();
  console.log('pick clock', ROO.FX.st().set.pickClock, 's;', T, 'is on the clock, then', next);
  r = await MT.act((FX) => { const x = FX._room.avail()[0]; FX._room.makePick(x); const dd = FX.st().dr; dd.ends = Date.now() - 1000; });
  console.log(T, 'picks and sets dr.ends one second in the past ->', L.show(r));
  const t0 = Date.now();
  const ok = await L.until(async () => { d = (await ROO.pull()).doc.dr; return d.picks.length >= 2; }, 6000);
  const p2 = d.picks[1] || {};
  console.log('after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s: pick 2 by ' + p2.owner + ' = ' + p2.name + ' (made by the room: ' + p2.by + ')');
  L.verdict(r.s === 200 && ok && p2.owner === next && p2.by === 'time' && (Date.now() - t0) < 10000, next + '\'s pick was made for it by the room ("time") a second after ' + T + '\'s pick');
});
