// shared trade setup: SPG offers a 1-for-1 to the team `to`; returns {lg, SPG, TO, tid, give, get}
const L = require('./lib.js');
const cheapF = (m, t, n) => m.E.P.filter((x) => m.FX.owner(x) === t && !x.G && !x.D && m.FX.slot(x) === 'F' && !m.FX.promised(x.id)).sort((a, b) => m.FX.sal(a) - m.FX.sal(b)).slice(0, n || 1);
async function offer(lg, from, to, give, get, extra) {
  const F = lg.manager(from); let tid = null;
  const r = await F.act((FX) => { const tr = FX.send(Object.assign({ from, to, give, get }, extra || {})); tid = tr.id; });
  if (r.s !== 200) throw new Error('offer refused ' + L.show(r));
  return tid;
}
module.exports = { cheapF, offer };
