// F: guard.js line 345 lets a manager's change make another team the lot's leader at any amount up to that team's
// standing max bid ("a rival's standing max bid may answer in the same change"), with no bid of his own in it. The
// refusal text tells him when he went over. So he binary-searches a rival's private max bid with a few refused changes
// and leaves the rival leading at its whole max: the rival pays its max instead of one step over the next bid.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8951));
  const ROO = lg.manager('ROO');
  await ROO.act((FX) => { FX._room.startAuction(); });
  const a = (await ROO.pull()).doc.au, A = a.order[a.nom % a.order.length], MA = lg.manager(A); await MA.pull();
  const p = MA.E.byId[a.pool[0]];
  await MA.act((FX) => FX._room.nominate(A, p));
  const B = a.order.filter((t) => t !== A)[0], C = a.order.filter((t) => t !== A)[1], MB = lg.manager(B), MC = lg.manager(C);
  const SECRET = 7.7;
  await MB.act((FX) => { const au = FX.st().au; au.mxT = au.mxT || {}; au.mxT[B] = { [p.id]: SECRET }; au.mxAtT = au.mxAtT || {}; au.mxAtT[B] = { [p.id]: Date.now() }; });
  await L.sleep(600);
  const seen = (await MC.pull()).doc.au;
  console.log(C + '\'s app sees ' + B + '\'s max bids as', JSON.stringify(seen.mxT || {}), '(private)');
  let lo = Math.round(seen.lots.find((l) => l.id === p.id).bid * 10), hi = 300, tries = 0;   // tenths of $1M
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2), amt = mid / 10; tries++;
    const lots = (await MC.pull()).doc.au.lots, i = lots.findIndex((l) => l.id === p.id), lot = lots[i];
    const r = await MC.raw([{ o: 'set', p: ['au', 'lots', i, 'bid'], v: amt }, { o: 'set', p: ['au', 'lots', i, 'by'], v: B }, { o: 'set', p: ['au', 'lots', i, 'hist'], v: [[B, amt]].concat(lot.hist).slice(0, 12) }], MC.v());
    if (r.s === 200) lo = mid; else hi = mid;
    if (r.s !== 200 && !/its own max bid/.test(r.b.error || '')) console.log('  probe', amt, L.show(r));
  }
  await L.sleep(800);
  const lot = (await MC.pull()).doc.au.lots.find((l) => l.id === p.id);
  console.log('after ' + tries + ' probes: ' + C + ' found ' + B + '\'s max = ' + (lo / 10) + '; lot leader ' + lot.by + ' at ' + lot.bid + ' (bid history ' + JSON.stringify(lot.hist.slice(0, 3)) + ')');
  L.verdict(lot.by === B && Math.abs(lot.bid - SECRET) < 1e-9 && Math.abs(lo / 10 - SECRET) < 1e-9, C + ' learned ' + B + '\'s private $' + SECRET + 'M max and made ' + B + ' lead at all of it');
});
