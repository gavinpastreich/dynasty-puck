// F: a drop's waiver entry is accepted with an end time anywhere from half the league's waiver period to the full period
// plus 10 minutes (guard.js line 166: u >= now + wh * 1800e3). A manager drops a player with a 24-hour waiver period in a
// 48-hour league, so the other teams get half the time to claim him (or a friend can sign him as a free agent sooner).
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8953));
  const SPG = lg.manager('SPG'); await SPG.pull();
  const p = SPG.E.P.filter((x) => SPG.FX.owner(x) === 'SPG' && SPG.FX.slot(x) === 'MIN' && !SPG.FX.deadOf(x).some((v) => v > 0))[0];
  const r = await SPG.act((FX) => { FX.drop(p); FX.st().wv[p.id].until = new Date(Date.now() + 24 * 3600e3 + 60e3).toISOString(); const ln = FX.st().log[0]; ln.rev.ps[0].a = FX.pState(p.id); });
  console.log('drop ->', L.show(r));
  await SPG.pull();
  const w = (SPG.FX.st().wv || {})[p.id], h = w ? (Date.parse(w.until) - Date.now()) / 3600e3 : NaN;
  console.log('SPG drops ' + p.n + ' with his waivers ending in ' + h.toFixed(2) + ' h (league: ' + SPG.FX.st().set.waiverHours + ' h) ->', L.show(r));
  L.verdict(r.s === 200 && h < 25, 'waiver period cut to ' + (w ? h.toFixed(1) + ' h' : 'half') + ' of the league\'s 48 h');
});
