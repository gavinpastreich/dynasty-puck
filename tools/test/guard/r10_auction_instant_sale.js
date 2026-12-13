// F: a nomination is checked for the turn, the pool, an end time no LATER than the league's clock, and a bid no higher
// than the team's max (guard.js lines 332-339). Nothing checks the opening bid against the league minimum (the app's
// nominate() requires $1M) or the end time against now. A manager nominates a star at $0.1M with the lot's clock already
// over: the server's room closes it at its next tick (within a second) and signs him, before anyone can bid (bids on a
// lot whose clock ran out are refused, line 348). (A negative opening bid is accepted too; the server's proxy pass then
// raises it to $0 with a fresh clock, so that variant only opens a lot below the minimum.)
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8959));
  const ROO = lg.manager('ROO');
  let r = await ROO.act((FX) => { FX._room.startAuction(); });
  if (r.s !== 200) throw new Error('open auction ' + L.show(r));
  const results = [];
  for (const bidAmt of [0.1]) {
    const a = (await ROO.pull()).doc.au, T = a.order[a.nom % a.order.length], M = lg.manager(T); await M.pull();
    const FX = M.FX, E = M.E;
    const pool = a.pool.filter((id) => !a.sold.some((x) => x.id === id) && !a.lots.some((l) => l.id === id)).map((id) => E.byId[id]).sort((x, y) => E.auctionValue(y, 1) - E.auctionValue(x, 1));
    const p = pool[0], mb0 = FX._room.maxBid(T);
    r = await M.act((FX) => {
      const au = FX.st().au, now = Date.now();
      au.lots.push({ id: p.id, bid: bidAmt, by: T, nomBy: T, ends: now - 5000, hist: [[T, bidAmt]], n: 0 });
      au.nom = (au.nom + 1) % au.order.length; au.nomAt = now;
    });
    console.log(T, 'nominates', p.n, '(model price ' + E.auctionValue(p, 1).toFixed(1) + ') at', bidAmt, 'with the lot\'s clock already over ->', L.show(r));
    const t0 = Date.now(); const sold = await L.until(async () => (await M.pull()).doc.au.sold.some((x) => x.id === p.id), 6000);
    const sale = M.FX.st().au.sold.find((x) => x.id === p.id) || {};
    console.log('  sold after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s:', JSON.stringify(sale), '| ' + T + ' max bid', mb0.toFixed(1), '->', M.FX._room.maxBid(T).toFixed(1));
    results.push(r.s === 200 && sold && sale.t === T && sale.price === bidAmt);
  }
  L.verdict(results.every(Boolean), 'a top player signed at $0.1M with no chance for anyone else to bid (league minimum $' + lg.boot.E.RULES.minSalary + 'M)');
});
