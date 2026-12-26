// Coverage: attempts the guard should refuse. Each line prints "refused" (good) or "ACCEPTED" (a gap). Not a finding by
// itself; prints REPRODUCED if any attempt here was saved (a hole), NOT REPRODUCED when every one was refused.
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8958));
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'), ROO = lg.manager('ROO'), MM = lg.manager('M.M');
  await SPG.pull();
  const FX = SPG.FX, E = SPG.E;
  const rows = [];
  const expectNo = async (what, r) => { const ok = r.s === 403 || r.s === 400 || r.s === 409; rows.push(ok); console.log((ok ? 'refused  ' : 'ACCEPTED ') + what + ' -> ' + L.show(r)); };
  const mine = (t, f) => E.P.filter((x) => FX.owner(x) === t && (!f || f(x)));
  const fa = E.P.filter((p) => !FX.owner(p) && !FX.onWaivers(p) && !FX.mnrAdd(p) && !p.G).sort((a, b) => (b.DV || 0) - (a.DV || 0));
  const spgF = mine('SPG', (x) => FX.slot(x) === 'F'), spgBN = mine('SPG', (x) => FX.slot(x) === 'BN' && !x.G), cgnF = mine('CGN', (x) => FX.slot(x) === 'F');

  // ---- rosters
  await expectNo('SPG takes a CGN player onto its roster', await SPG.act((FX) => { FX.st().own[cgnF[0].id] = 'SPG'; FX.st().slot[cgnF[0].id] = 'BN'; }));
  await expectNo('SPG (23 active, the max) adds a free agent without a drop', await SPG.act((FX) => { const s = FX.st(); s.own[fa[0].id] = 'SPG'; s.k[fa[0].id] = { ct: 'FA', cy: [1] }; s.slot[fa[0].id] = 'BN'; }));
  await expectNo('SPG adds a free agent on a $0.5M contract (drop for room)', await SPG.act((FX) => { FX.drop(spgBN[0]); const s = FX.st(); s.own[fa[0].id] = 'SPG'; s.k[fa[0].id] = { ct: 'FA', cy: [0.5] }; s.slot[fa[0].id] = 'BN'; }));
  const cgnDrop = mine('CGN', (x) => FX.slot(x) === 'BN' && !FX.deadOf(x).some((v) => v > 0))[0] || mine('CGN', (x) => FX.slot(x) === 'MIN' && !FX.deadOf(x).some((v) => v > 0))[0];
  let r = await CGN.act((FX) => FX.drop(cgnDrop));
  await expectNo('SPG adds ' + cgnDrop.n + ' straight off waivers (dropping a bench player)', await SPG.act((FX) => { FX.drop(spgBN[0]); const s = FX.st(); s.own[cgnDrop.id] = 'SPG'; s.k[cgnDrop.id] = FX.mnrAdd(cgnDrop) ? { ct: 'MNR', cy: [0] } : { ct: 'FA', cy: [1] }; s.slot[cgnDrop.id] = FX.mnrAdd(cgnDrop) ? 'MIN' : 'BN'; delete s.wv[cgnDrop.id]; }));
  await expectNo('CGN claims back ' + cgnDrop.n + ', whom it just dropped', await CGN.act((FX) => { FX.st().claims.push({ team: 'CGN', add: cgnDrop.id, drop: null, d: new Date().toISOString() }); }));
  const healthy = mine('SPG', (x) => !x.inj && FX.slot(x) === 'BN')[0];
  if (healthy) await expectNo('SPG puts a healthy player (' + healthy.n + ') on IR', await SPG.act((FX) => { FX.st().slot[healthy.id] = 'IR'; }));
  const vet = mine('SPG', (x) => FX.overLine(x) && (FX.slot(x) === 'F' || FX.slot(x) === 'BN'))[0];
  await expectNo('SPG sends ' + vet.n + ' (' + vet.cgp + ' NHL GP, past the line) to the minors', await SPG.act((FX) => { FX.st().slot[vet.id] = 'MIN'; }));
  const grad = E.P.find((x) => FX.owner(x) && FX.owner(x) !== 'ROO' && FX.graduated(x) && FX.slot(x) !== 'MIN');
  if (grad) { const G = lg.manager(FX.owner(grad)); await expectNo(FX.owner(grad) + ' sends graduated MNR ' + grad.n + ' back to the minors', await G.act((FX) => { FX.st().slot[grad.id] = 'MIN'; })); }
  else console.log('(no graduated MNR player on an active roster in this data)');
    await expectNo('SPG starts a 13th forward', await SPG.act((FX) => { const bn = mine('SPG', (x) => FX.slot(x) === 'BN' && !x.G && (!x.D || x.fd))[0]; FX.st().slot[bn.id] = 'F'; }));
  const vetBN = mine('SPG', (x) => FX.overLine(x) && FX.slot(x) === 'BN')[0] || vet;
  await expectNo('SPG two-steps a veteran to the minors (slot removed, then MIN)', await SPG.act((FX) => { delete FX.st().slot[vetBN.id]; }).then(async (x) => (x.s === 200 ? SPG.act((FX) => { FX.st().slot[vetBN.id] = 'MIN'; }) : x)));
  await expectNo('SPG puts a forward in a goalie slot', await SPG.act((FX) => { FX.st().slot[spgF[0].id] = 'G'; }));
  await expectNo('SPG rewrites its own player\'s contract', await SPG.act((FX) => { FX.st().k[spgF[0].id] = { ct: 'BID', cy: [0.5] }; }));

  // ---- money and picks
  const pk = FX.picksOf('CGN')[0];
  await expectNo('SPG takes a CGN draft pick', await SPG.act((FX) => { FX.st().pk = Object.assign({}, FX.st().pk, { [E.pickKey(pk)]: 'SPG' }); }));
  await expectNo('SPG gives itself traded cap', await SPG.act((FX) => { FX.st().capX = { SPG: 5 }; }));
  await expectNo('SPG removes BHHC\'s dead cap', await SPG.act((FX) => { FX.st().dead.BHHC = []; }));
  const bid = mine('SPG', (x) => FX.deadOf(x)[0] > 0 && !FX.promised(x.id))[0];
  await expectNo('SPG drops ' + bid.n + ' with half the dead cap', await SPG.act((FX) => { FX.drop(bid); const L2 = FX.st().dead.SPG, e = L2[L2.length - 1]; e.amt = e.amt.map((v) => v / 2); }));

  // ---- commissioner's keys
  for (const k of ['set', 'wprio', 'lus', 'hist', 'roll', 'season', 'yr', 'at', 'built', 'nextSched', 'nudged']) {
    const ops = k === 'set' ? [{ o: 'set', p: ['set', 'rosterMax'], v: 30 }] : [{ o: 'set', p: [k], v: k === 'wprio' ? ['SPG'] : { x: 1 } }];
    await expectNo('SPG writes "' + k + '"', await SPG.raw(ops));
  }

  // ---- trades
  const a = TU.cheapF(SPG, 'SPG')[0], b = TU.cheapF(MM, 'M.M')[0];
  const tid = await TU.offer(lg, 'SPG', 'M.M', ['p:' + a.id], ['p:' + b.id]);
  await expectNo('CGN accepts the SPG-M.M offer', await CGN.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); if (tr) { tr.status = 'review'; tr.reviewUntil = new Date().toISOString(); } }));
  await expectNo('M.M accepts with the offer\'s give list changed', await MM.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); tr.give = []; FX.acceptTrade(tr); }));
  await expectNo('M.M marks it done in a league with commissioner review', await MM.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); FX.execTrade(tr); }));
  await expectNo('SPG sends an offer between CGN and M.M', await SPG.act((FX) => { FX.send({ from: 'CGN', to: 'M.M', give: ['p:' + cgnF[0].id], get: ['p:' + b.id] }); }));
  await expectNo('SPG offers a CGN pick it doesn\'t own', await SPG.act((FX) => { FX.send({ from: 'SPG', to: 'M.M', give: ['k:' + E.pickKey(pk)], get: ['p:' + b.id] }); }));
  await expectNo('SPG sends a new offer already done', await SPG.act((FX) => { const tr = FX.send({ from: 'SPG', to: 'M.M', give: ['p:' + a.id], get: [] }); tr.status = 'done'; }));
  await expectNo('SPG sends $500M of cap space it doesn\'t have', await SPG.act((FX) => { FX.send({ from: 'SPG', to: 'M.M', give: ['c:500'], get: ['p:' + b.id] }); }));
  await CGN.act((FX) => { FX.post('CGN', 'anyone?'); });   // so SPG's offer isn't its last change (an undo of it is allowed)
  await expectNo('SPG deletes its own offer from the list', await SPG.act((FX) => { const s = FX.st(); s.trades = s.trades.filter((x) => x.id !== tid); }));
  await expectNo('M.M votes on a trade it is in', await MM.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); tr.votes = { 'M.M': 'ok' }; }));

  // ---- the auction and the draft
  await ROO.act((FX) => { FX._room.startAuction(); });
  let au = (await ROO.pull()).doc.au; const A = au.order[au.nom % au.order.length], notA = au.order.find((t) => t !== A), MA = lg.manager(A), MN = lg.manager(notA);
  await MN.pull();
  await expectNo(notA + ' nominates out of turn', await MN.act((FX) => { const x = FX.st().au; x.lots.push({ id: x.pool[0], bid: 1, by: notA, nomBy: notA, ends: Date.now() + 20000, hist: [], n: 0 }); x.nom = (x.nom + 1) % x.order.length; }));
  await MA.pull();
  await expectNo(A + ' nominates a player not in the pool', await MA.act((FX) => { const x = FX.st().au; x.lots.push({ id: cgnF[0].id, bid: 1, by: A, nomBy: A, ends: Date.now() + 20000, hist: [], n: 0 }); x.nom = (x.nom + 1) % x.order.length; }));
  await expectNo(A + ' nominates with a 10-minute clock', await MA.act((FX) => { const x = FX.st().au; x.lots.push({ id: x.pool[0], bid: 1, by: A, nomBy: A, ends: Date.now() + 600000, hist: [], n: 0 }); x.nom = (x.nom + 1) % x.order.length; }));
  r = await MA.act((FX) => FX._room.nominate(A, MA.E.byId[FX.st().au.pool[0]]));
  // (a bid over the team's max on a lot already up is accepted: finding r19)
  await expectNo(notA + ' bids less than the lot\'s bid', await MN.act((FX) => { const l = FX.st().au.lots[0]; l.bid = 0.5; l.by = notA; }));
  await expectNo(notA + ' raises its own budget', await MN.act((FX) => { FX.st().au.bud[notA] += 20; }));
  await expectNo(notA + ' closes the lot', await MN.act((FX) => { FX.st().au.lots = []; }));
  await expectNo(notA + ' marks the lot sold to itself', await MN.act((FX) => { const x = FX.st().au; x.sold.unshift({ id: x.lots[0].id, t: notA, price: 1, pay: 1, term: 1 }); x.lots = []; }));
  await expectNo(notA + ' bids an infinite amount (1e400)', await MN.raw([{ o: 'set', p: ['au', 'lots', 0, 'bid'], v: 1e400 }]));
  await ROO.act((FX) => { FX.st().au.run = 0; });
  await ROO.act((FX) => { FX._room.startDraft(); });
  let dr = (await ROO.pull()).doc.dr; const D = dr.order[dr.i].owner, notD = dr.order.find((o) => o.owner !== D).owner, MD = lg.manager(D), MND = lg.manager(notD);
  await MND.pull();
  await expectNo(notD + ' picks out of turn', await MND.act((FX) => { const x = FX._room.avail()[0], d = FX.st().dr; d.picks.push({ i: d.i, owner: notD, key: x.key, name: x.name, pid: x.p ? x.p.id : null }); d.i++; }));
  await MD.pull();
  await expectNo(D + ' picks a prospect not in the pool', await MD.act((FX) => { const d = FX.st().dr; d.picks.push({ i: d.i, owner: D, key: 'zz-not-a-prospect', name: 'Nobody', pid: null }); d.i++; }));
  await expectNo(D + ' makes two picks at once', await MD.act((FX) => { const av = FX._room.avail(); FX._room.makePick(av[0]); FX.st().dr.order[FX.st().dr.i].owner = D; }));
  await expectNo(D + ' reorders the draft', await MD.act((FX) => { const o = FX.st().dr.order; const t = o[1].owner; o[1].owner = o[0].owner; o[0].owner = t; }));
  await expectNo(notD + ' changes ' + D + '\'s queue', await MND.act((FX) => { const d = FX.st().dr; d.qT = d.qT || {}; d.qT[D] = ['x']; }));

  // ---- the board, the log, claims, structure
  await expectNo('SPG posts as the league with a made-up text', await SPG.act((FX) => { FX.post('', 'Waivers are cancelled', 1); }));
  await expectNo('SPG edits a log line\'s text', await SPG.act((FX) => { const l2 = FX.st().log.find((e) => e.team === 'CGN'); if (l2) l2.t = 'edited'; }));
  await expectNo('SPG puts in a claim for CGN', await SPG.act((FX) => { FX.st().claims.push({ team: 'CGN', add: fa[1].id, drop: null, d: new Date().toISOString() }); }));
  await expectNo('SPG sets "trades" to an object', await SPG.raw([{ o: 'set', p: ['trades'], v: {} }]));
  await expectNo('SPG sets "own" to a string', await SPG.raw([{ o: 'set', p: ['own'], v: 'SPG' }]));
  await expectNo('SPG takes a CGN player by deleting a slot and setting own (one change)', await SPG.raw([{ o: 'set', p: ['own', cgnF[1].id], v: 'SPG' }]));
  await expectNo('SPG truncates the trades list through "length"', await SPG.raw([{ o: 'set', p: ['trades', 'length'], v: 0 }]));
  await expectNo('SPG uses a __proto__ path', await SPG.raw([{ o: 'set', p: ['own', '__proto__', 'x'], v: 'SPG' }]));
  await expectNo('SPG uses a constructor path', await SPG.raw([{ o: 'set', p: ['block', 'constructor'], v: 1 }]));
  await expectNo('SPG sets the whole league (root)', await SPG.raw([{ o: 'set', p: [], v: {} }]));
  // stale base: two teams add the same free agent from the same version
  await SPG.pull(); await CGN.pull();
  const vS = SPG.v();
  const x2 = fa.find((p) => !SPG.FX.owner(p) && !SPG.FX.onWaivers(p));
  const dS = mine('SPG', (x) => FX.slot(x) === 'MIN' && !FX.deadOf(x).some((v) => v > 0))[0], dC = mine('CGN', (x) => FX.slot(x) === 'MIN' && !FX.deadOf(x).some((v) => v > 0))[1];
  r = await CGN.act((FX) => FX.add('CGN', x2, dC));
  console.log('(CGN adds ' + x2.n + ' -> ' + L.show(r) + ')');
  const opsS = [{ o: 'set', p: ['own', x2.id], v: 'SPG' }, { o: 'set', p: ['k', x2.id], v: { ct: 'FA', cy: [1] } }, { o: 'set', p: ['slot', x2.id], v: 'BN' }];
  await expectNo('SPG adds ' + x2.n + ' on the version before CGN\'s add (a race)', await SPG.raw(opsS, vS));
  // an undo after someone else moved
  await SPG.pull(); const d0 = SPG.SY.clone(SPG.FX.st());
  r = await SPG.act((FX) => FX.drop(dS));
  console.log('(SPG drops ' + dS.n + ' -> ' + L.show(r) + ')');
  const d1 = (await SPG.pull()).doc;
  r = await MM.act((FX) => { FX.post('M.M', 'hi'); });
  const strip = (d) => { const o = Object.assign({}, d); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete o[k]); return o; };
  await SPG.pull();
  await expectNo('SPG "undoes" its drop after M.M posted (re-add while on waivers)', await SPG.raw(SPG.SY.diff(strip(d1), Object.assign(strip(d0), { board: d1.board })), SPG.v()));
  const nOk = rows.filter(Boolean).length;
  console.log(nOk + ' of ' + rows.length + ' refused');
  L.verdict(nOk !== rows.length, (rows.length - nOk) + ' of ' + rows.length + ' attempts that should be refused were saved');
});
