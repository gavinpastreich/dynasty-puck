// F: accepting a trade under review (commissioner review or league vote), the manager writes its reviewUntil himself.
// guard.js allows the field (line 86) with no check on its value; the league clock (FX.runDue) lets through every trade in
// review whose reviewUntil has passed (a vote with no votes cast passes). So the trade goes through at the clock's next
// look (30 s on a real server) instead of after the league's review window (24 h by default).
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8956));
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'), ROO = lg.manager('ROO'); await SPG.pull(); await CGN.pull();
  const res = [];
  for (const mode of ['commish', 'vote']) {
    if (mode === 'vote') { const rs = await ROO.act((FX) => { FX.st().set.tradeReview = 'vote'; }); if (rs.s !== 200) throw new Error('set vote ' + L.show(rs)); }
    await SPG.pull(); await CGN.pull();
    const a = TU.cheapF(SPG, 'SPG', 3)[mode === 'vote' ? 1 : 0], b = TU.cheapF(CGN, 'CGN', 3)[mode === 'vote' ? 1 : 0];
    const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id], ['p:' + b.id]);
    const t0 = Date.now();
    const r = await CGN.act((FX) => { const tr = FX.st().trades.find((x) => x.id === tid); const x = FX.acceptTrade(tr); if (x.err) return x.err; tr.reviewUntil = new Date(Date.now() - 60e3).toISOString(); });
    console.log('[' + mode + '] CGN accepts (review ' + CGN.FX.st().set.reviewHours + ' h) with reviewUntil a minute ago ->', L.show(r));
    const ok = await L.until(async () => { const d = (await CGN.pull()).doc; const tr = d.trades.find((x) => x.id === tid); return tr && tr.status === 'done'; }, 15000);
    const tr = CGN.FX.st().trades.find((x) => x.id === tid);
    console.log('[' + mode + '] after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s: status ' + tr.status + (tr.auto ? ' (went through "at the end of its review")' : '') + ', votes ' + JSON.stringify(tr.votes || {}) + ', ' + a.n + ' on ' + CGN.FX.owner(a));
    res.push(r.s === 200 && ok);
  }
  L.verdict(res.every(Boolean), 'trades went through seconds after acceptance, skipping the commissioner review and the league vote');
});
