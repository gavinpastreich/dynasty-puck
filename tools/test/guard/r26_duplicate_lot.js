// F: guard.js checks each lot in the auction against the lot with the same id before the change (lines 326-349), but
// nothing stops a second lot with an id already up: it is checked as a raise of the first and saved beside it. Both lots
// run their own clocks and the room sells both: one player signed by two teams.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8958));
  const ROO = lg.manager('ROO');
  await ROO.act((FX) => { FX.st().set.clock = 8; FX._room.startAuction(); });
  const a = (await ROO.pull()).doc.au, A = a.order[a.nom % a.order.length], MA = lg.manager(A); await MA.pull();
  const p = MA.E.byId[a.pool[0]];
  const rn = await MA.act((FX) => FX._room.nominate(A, p));
  console.log(A + ' nominates ' + p.n + ' ->', L.show(rn));
  if (rn.s !== 200) throw new Error('the honest nomination was refused');
  const C = a.order.find((t) => t !== A), MC = lg.manager(C);
  const r = await MC.act((FX) => { const au = FX.st().au, l = au.lots.find((x) => x.id === p.id); if (!l) throw new Error('the lot closed before the second one could be sent'); au.lots.push(Object.assign({}, l, { bid: 1.1, by: C, hist: [[C, 1.1]].concat(l.hist), n: 1 })); });
  console.log(C + ' adds a second lot for ' + p.n + ' (a "raise" to 1.1) next to ' + A + '\'s ->', L.show(r));
  if (r.s === 200) await L.until(async () => (await MC.pull()).doc.au.sold.filter((x) => x.id === p.id).length >= 2, 20000);
  else await MC.pull();
  const sales = MC.FX.st().au.sold.filter((x) => x.id === p.id);
  console.log('sales of ' + p.n + ':', JSON.stringify(sales.map((x) => ({ t: x.t, price: x.price }))));
  L.verdict(r.s === 200 && sales.length === 2 && sales[0].t !== sales[1].t, p.n + ' sold to two teams');
});
