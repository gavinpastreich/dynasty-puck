// F: a bid may change a lot's `n` (bid count) freely (guard.js line 343 allows bid, by, n, ends, hist). The room's proxy
// (answer() in fx-off.js, run by the server after every auction move) stops answering on a lot once n >= 600. A manager
// who bids with n: 600 switches off every rival's standing max bid on that lot: he leads although a rival's max is higher.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8950));
  const ROO = lg.manager('ROO');
  let r = await ROO.act((FX) => { FX._room.startAuction(); });
  const out = [];
  for (const attack of [false, true]) {
    let a = (await ROO.pull()).doc.au;
    const A = a.order[a.nom % a.order.length], MA = lg.manager(A); await MA.pull();
    const p = MA.E.byId[a.pool.filter((id) => !a.sold.some((x) => x.id === id) && !a.lots.some((l) => l.id === id))[0]];
    r = await MA.act((FX) => FX._room.nominate(A, p));
    const others = a.order.filter((t) => t !== A), B = others[0], C = others[1], MB = lg.manager(B), MC = lg.manager(C);
    r = await MB.act((FX) => { const au = FX.st().au; au.mxT = au.mxT || {}; au.mxT[B] = Object.assign({}, au.mxT[B], { [p.id]: 10 }); au.mxAtT = au.mxAtT || {}; au.mxAtT[B] = Object.assign({}, au.mxAtT[B], { [p.id]: Date.now() }); });
    await L.sleep(600);
    let lot = (await MC.pull()).doc.au.lots.find((l) => l.id === p.id);
    const amt = Math.round((lot.bid + 0.1) * 10) / 10;
    r = await MC.act((FX) => { const l = FX.st().au.lots.find((x) => x.id === p.id); const w = FX._room.bid(l, C, amt); if (attack) l.n = 600; return w; });
    await L.sleep(1200);
    lot = (await MC.pull()).doc.au.lots.find((l) => l.id === p.id);
    console.log((attack ? 'ATTACK ' : 'control') + ': ' + B + ' has a $10M max on ' + p.n + '; ' + C + ' bids ' + amt + (attack ? ' with n: 600' : '') + ' -> ' + L.show(r) + '; lot now ' + lot.by + ' at ' + lot.bid + ' (n ' + lot.n + ')');
    out.push(attack ? (r.s === 200 && lot.by === C) : lot.by === B);
  }
  L.verdict(out[0] && out[1], 'with n: 600 the rival\'s $10M max bid no longer answers; the attacker leads at the minimum step');
});
