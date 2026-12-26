// F: for a bid on a lot already up, guard.js line 346 refuses it only if it is above the team's max bid judged on the lot
// before AND on the lot after. maxBid(t, lot) adds back the lot's own bid when t leads it ("the lot itself freed if he
// leads it"), so judged on the lot after the bid (where t leads at the new amount) any amount fits. A team bids far more
// than its budget allows and wins the player; its budget goes negative.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8950));
  const ROO = lg.manager('ROO');
  await ROO.act((FX) => { FX.st().set.clock = 3; FX._room.startAuction(); });
  const a = (await ROO.pull()).doc.au, A = a.order[a.nom % a.order.length], MA = lg.manager(A); await MA.pull();
  const p = MA.E.byId[a.pool[0]];
  await MA.act((FX) => FX._room.nominate(A, p));
  const C = a.order.find((t) => t !== A), MC = lg.manager(C); await MC.pull();
  const mb = MC.FX._room.maxBid(C), amt = Math.round(mb + 40);
  const r = await MC.act((FX) => { const l = FX.st().au.lots.find((x) => x.id === p.id); l.bid = amt; l.by = C; l.hist.unshift([C, amt]); l.ends = Math.max(l.ends, Date.now() + 3000); });
  console.log(C + ' (max bid ' + mb.toFixed(1) + ', budget ' + a.bud[C].toFixed(1) + ') bids ' + amt + ' on ' + p.n + ' ->', L.show(r));
  const sold = await L.until(async () => (await MC.pull()).doc.au.sold.some((x) => x.id === p.id), 9000);
  const sale = MC.FX.st().au.sold.find((x) => x.id === p.id) || {};
  console.log('sold:', JSON.stringify(sale), '| ' + C + ' max bid now', MC.FX._room.maxBid(C).toFixed(1), '| budget left', (MC.FX.st().au.bud[C] - sale.pay).toFixed(1));
  L.verdict(r.s === 200 && sold && sale.t === C && sale.price === amt && amt > mb, C + ' won ' + p.n + ' at $' + amt + 'M with a $' + mb.toFixed(1) + 'M max bid');
});
