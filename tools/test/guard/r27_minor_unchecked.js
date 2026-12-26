// Minor unchecked fields (low): each is accepted by the guard.
//  a) a max bid's time backdated by 59 s (guard.js line 323 allows +-60 s): of two equal max bids the earlier wins
//  b) a new offer dated far in the future (guard.js lines 60-67 don't look at tr.d): FX.runDue never expires it
//  c) the auction's own log (au.log, guard.js line 318 "free") rewritten
//  d) a "__proto__" key inside the roster map: keysOf() (line 29) can't see it, so nothing under it is checked
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8959));
  const ROO = lg.manager('ROO'), SPG = lg.manager('SPG');
  const res = {};
  await ROO.act((FX) => { FX._room.startAuction(); });
  const a = (await ROO.pull()).doc.au, A = a.order[a.nom % a.order.length], MA = lg.manager(A); await MA.pull();
  const p = MA.E.byId[a.pool[0]];
  await MA.act((FX) => FX._room.nominate(A, p));
  const B = a.order.find((t) => t !== A), C = a.order.filter((t) => t !== A)[1], MB = lg.manager(B), MC = lg.manager(C);
  await MB.act((FX) => { const au = FX.st().au; au.mxT = { [B]: { [p.id]: 7.7 } }; au.mxAtT = { [B]: { [p.id]: Date.now() } }; });
  await L.sleep(2000);
  let r = await MC.act((FX) => { const au = FX.st().au; au.mxT = { [C]: { [p.id]: 7.7 } }; au.mxAtT = { [C]: { [p.id]: Date.now() - 59000 } }; });
  await L.sleep(800);
  const lot = (await ROO.pull()).doc.au.lots.find((l) => l.id === p.id);
  console.log('a) ' + C + ' sets the same $7.7M max as ' + B + ' two seconds later, dated 59 s earlier ->', L.show(r), '; lot leader', lot.by, 'at', lot.bid);
  res.a = r.s === 200 && lot.by === C;
  r = await MC.act((FX) => { FX.st().au.log = ['The commissioner awarded every remaining player to ' + C]; });
  console.log('c) ' + C + ' rewrites the auction\'s log ->', L.show(r));
  res.c = r.s === 200;
  await ROO.act((FX) => { FX.st().au.run = 0; });
  await SPG.pull();
  const x = TU.cheapF(SPG, 'SPG')[0], y = TU.cheapF(lg.manager('M.M'), 'M.M')[0];
  r = await SPG.act((FX) => { const tr = FX.send({ from: 'SPG', to: 'M.M', give: ['p:' + x.id], get: ['p:' + y.id] }); tr.d = '2099-01-01T00:00:00.000Z'; });
  console.log('b) SPG sends an offer dated 2099 (offers expire after ' + SPG.FX.st().set.offerHours + ' h) ->', L.show(r));
  res.b = r.s === 200;
  const own = (await SPG.pull()).doc.own;
  const body = JSON.stringify({ base: SPG.v(), label: 'SPG', ops: [{ o: 'set', p: ['own'], v: '@@OWN@@' }] }).replace('"@@OWN@@"', JSON.stringify(own).replace(/^\{/, '{"__proto__":{"anything":"SPG"},').replace(',}', '}'));
  const rr = await fetch('http://localhost:' + (+(process.argv[2] || 8959)) + '/api/commit', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lg.tok.SPG }, body }).then((q) => q.json().then((j) => ({ s: q.status, b: j })));
  const own2 = await fetch('http://localhost:' + (+(process.argv[2] || 8959)) + '/api/doc', { headers: { Authorization: 'Bearer ' + lg.tok.SPG } }).then((q) => q.text());
  console.log('d) SPG writes a "__proto__" key into the roster map ->', L.show(rr), '; stored:', /"__proto__":\{"anything":"SPG"\}/.test(own2));
  res.d = rr.s === 200;
  console.log(JSON.stringify(res));
  L.verdict(res.a && res.b && res.c && res.d, 'all four minor fields accepted');
});
