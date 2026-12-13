// F: guard.js line 42 accepts any change that puts the league back exactly as it was before the same team's last change
// (server.js passes PREV only while nothing else has happened since, line 1098). Nothing limits what that last change
// was, so the undo also takes back moves the rules say are final:
//   a) a trade that went through on his yes (the other team's players go back; the deal returns to "pending")
//   b) a draft pick ("picks can't be taken back (the commissioner can reset the draft)", line 378)
//   c) an auction bid ("a bid has to be higher than the last one", line 344)
const L = require('./lib.js'), TU = require('./tradeutil.js');
const strip = (d) => { const o = Object.assign({}, d); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete o[k]); return o; };
async function undo(m, before, after) { return m.raw(m.SY.diff(strip(after), strip(before)), m.v()); }
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8955), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'), ROO = lg.manager('ROO'); await SPG.pull(); await CGN.pull();
  const res = {};
  // a) the trade
  const a = TU.cheapF(SPG, 'SPG')[0], b = TU.cheapF(CGN, 'CGN')[0];
  const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id], ['p:' + b.id]);
  let d0 = (await CGN.pull()).doc;
  let r = await CGN.act((FX) => { const x = FX.acceptTrade(FX.st().trades.find((t) => t.id === tid)); return x.err || ''; });
  let d1 = (await CGN.pull()).doc;
  console.log('a) CGN accepts; trade', d1.trades.find((t) => t.id === tid).status, '; ' + a.n + ' on', CGN.FX.owner(a), '->', L.show(r));
  let u = await undo(CGN, d0, d1);
  await CGN.pull();
  const trA = CGN.FX.st().trades.find((t) => t.id === tid);
  console.log('   CGN "undoes" ->', L.show(u), '; trade now', trA.status, '; ' + a.n + ' on', CGN.FX.owner(a), ', ' + b.n + ' on', CGN.FX.owner(b));
  res.trade = r.s === 200 && u.s === 200 && trA.status === 'pending' && CGN.FX.owner(a) === 'SPG';
  // b) a draft pick
  await ROO.act((FX) => { FX._room.startDraft(); });
  let dd = (await ROO.pull()).doc.dr; const T = dd.order[dd.i].owner, MT = lg.manager(T);
  d0 = (await MT.pull()).doc;
  const first = MT.FX._room.avail()[0];
  r = await MT.act((FX) => FX._room.makePick(first));
  d1 = (await MT.pull()).doc;
  u = await undo(MT, d0, d1);
  dd = (await MT.pull()).doc.dr;
  console.log('b) ' + T + ' drafts ' + first.name + ' ->', L.show(r), '; then undoes ->', L.show(u), '; picks now', dd.picks.length, ', on the clock', dd.order[dd.i].owner);
  res.pick = r.s === 200 && u.s === 200 && dd.picks.length === 0;
  await ROO.act((FX) => { FX.st().dr.run = 0; });
  // c) an auction bid
  await ROO.act((FX) => { FX._room.startAuction(); });
  let au = (await ROO.pull()).doc.au; const A = au.order[au.nom % au.order.length], MA = lg.manager(A); await MA.pull();
  const p = MA.E.byId[au.pool[0]];
  await MA.act((FX) => FX._room.nominate(A, p));
  const C = au.order.find((t) => t !== A), MC = lg.manager(C);
  d0 = (await MC.pull()).doc;
  r = await MC.act((FX) => FX._room.bid(FX.st().au.lots[0], C, 9));
  await L.sleep(300);
  d1 = (await MC.pull()).doc;
  u = await undo(MC, d0, d1);
  const lot = (await MC.pull()).doc.au.lots[0];
  console.log('c) ' + C + ' bids $9M on ' + p.n + ' ->', L.show(r), '; then undoes ->', L.show(u), '; lot now', lot.by, 'at', lot.bid);
  res.bid = r.s === 200 && u.s === 200 && lot.by === A && lot.bid === 1;
  console.log(JSON.stringify(res));
  L.verdict(res.trade && res.pick && res.bid, 'a completed trade, a draft pick and an auction bid were each taken back by "undo"');
});
