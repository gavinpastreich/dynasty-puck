// F: a player drafted in this change by the picking team skips the contract and slot checks (guard.js line 140
// `continue`s past lines 144-147, and line 146 also exempts drafted[id] === T). The app's makePick signs him MNR at $0 in
// the minors; the drafting manager can write any contract instead, e.g. a negative salary that adds cap space every season.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8954));
  const ROO = lg.manager('ROO');
  let r = await ROO.act((FX) => { FX._room.startDraft(); });
  const d = (await ROO.pull()).doc.dr, T = d.order[d.i].owner, MT = lg.manager(T); await MT.pull();
  const x = MT.FX._room.avail().find((y) => y.p);
  if (!x) throw new Error('no draftable prospect who is in the player list');
  const c0 = [0, 1, 2].map((y) => MT.FX.cap(T, y).space);
  r = await MT.act((FX) => { FX._room.makePick(x); FX.st().k[x.p.id] = { ct: 'BID', cy: [-30, -30, -30, -30, -30, -30] }; });
  console.log(T, 'drafts', x.name, 'and signs him at -$30M a season for six seasons ->', L.show(r));
  await MT.pull();
  const c1 = [0, 1, 2].map((y) => MT.FX.cap(T, y).space);
  console.log(x.name, MT.FX.owner(x.p), MT.FX.slot(x.p), JSON.stringify(MT.FX.k(x.p)), '| cap space by season', c0.map((v) => v.toFixed(1)).join('/'), '->', c1.map((v) => v.toFixed(1)).join('/'));
  L.verdict(r.s === 200 && MT.FX.k(x.p).cy[1] === -30 && c1[1] - c0[1] > 29, T + ' gained $30M of cap space next season and after from a drafted prospect\'s made-up contract');
});
