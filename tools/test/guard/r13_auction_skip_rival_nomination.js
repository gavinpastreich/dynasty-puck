// F: au.nomAt (when the current team's time to nominate started) is in guard.js's free list (line 318) with no check:
// any manager can set it. The room (tick() in fx-off.js, run by the server every second) passes the turn on when
// now - nomAt is over the limit. A manager who isn't on the clock sets nomAt far in the past: the team whose turn it is
// loses it at once ("time to nominate ran out") and is counted as skipped.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8952));
  const ROO = lg.manager('ROO');
  await ROO.act((FX) => { FX._room.startAuction(); });
  await L.sleep(1500);   // the room starts the first team's time to nominate
  let a = (await ROO.pull()).doc.au;
  const onClock = a.order[a.nom % a.order.length], X = a.order.find((t) => t !== onClock), MX = lg.manager(X);
  console.log(onClock + ' is on the clock to nominate (nomAt ' + new Date(a.nomAt).toISOString() + ')');
  const r = await MX.act((FX) => { FX.st().au.nomAt = 1; });
  console.log(X + ' sets nomAt to 1 ->', L.show(r));
  const ok = await L.until(async () => { a = (await ROO.pull()).doc.au; return a.order[a.nom % a.order.length] !== onClock; }, 5000);
  console.log('room now: on the clock', a.order[a.nom % a.order.length], '| log', JSON.stringify(a.log[0]), '| skips', JSON.stringify(a.skips || {}));
  L.verdict(r.s === 200 && ok && (a.skips || {})[onClock] === 1, onClock + ' lost its turn to nominate because ' + X + ' rewound the room\'s clock');
});
