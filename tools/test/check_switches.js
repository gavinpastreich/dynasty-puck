// The seven model changes that came with the new site (docs/MODEL_CHANGES.md) can each be left out. The four that live in engine.js,
// by the line docs/GO_LIVE.md names: each is turned off here and has to bring back what it replaced, and nothing else may break.
// (1, 2 and 6 are in tools/build_data.py and only show after a build.) Two later ones in engine.js the same way: `goalies` (later seasons come back toward
// the middle, E.G_KEEP) and `short` (a regular with under 20 games this season keeps later seasons, E.SHORT), both 2026-12-25, docs/BUILD_NOTES.md.
//   node tools/test/check_switches.js
const { execFile } = require('child_process');
const OFF = {
  '': () => {},
  3: (E) => { E.SHO_COUNT = false; },
  4: (E) => { E.FREE_GRAD = false; },
  5: (E) => { E.SEASON_NOISE = 0.035; },
  7: (E) => { E.nextShare = () => null; },
  goalies: (E) => { E.G_KEEP.share = 1; },
  short: (E) => { E.SHORT = null; }
};
if (process.argv[2] === 'one') {
  require('./load.js')(['data/league.js', 'data/prospects.js', 'assets/js/engine.js']);
  const E = DP.E; OFF[process.argv[3] || ''](E); E.init();
  const wk = E.baseline, T = E.teams, wi = Math.max(...DP.meta.h2h.map((m) => m[0])) - 1; let tie = 0, n = 0;
  T.forEach((a, i) => T.slice(i + 1).forEach((b) => { const o = E.matchupProbs(wk[a][wi], wk[b][wi]), s = o[14]; tie += s.t; n++; if (o.some((x) => !(Math.abs(x.w + x.t + x.l - 1) < 1e-6))) throw new Error('chances don\'t add up'); }));
  const own = [].concat(...T.map((t) => E.rosters[t])), mnr = own.filter((p) => p.ct === 'MNR'), g = own.filter((p) => p.G && p.WAR > 5), sim = E.baseSim();
  const s = { z: [], w: 0.08 }; let draws = 0; for (let k = 1; k < 200; k++) draws += E.shoDraw(s, 3, -3 + 6 * k / 200);
  console.log(JSON.stringify({ tie: tie / n, gain: E.W8.SHO, low: Math.min(...mnr.map((p) => p.DV)), neg: mnr.filter((p) => p.DV < -1e-9).length, goalies: g.reduce((a, p) => a + p.WAR, 0), sure: sim.reduce((a, r) => a + Math.abs((r.po === undefined ? r.playoff : r.po) - 0.5), 0) / sim.length,
    skaters: own.filter((p) => !p.G).reduce((a, p) => a + p.DV, 0), next: E.P.filter((p) => p.r && p.war && p.projGP < 20 && !p._pros && p.yWar[1] !== 0).length,
    dv: Object.fromEntries(own.map((p) => [p.id, +p.DV.toFixed(6)])), bad: own.filter((p) => !isFinite(p.DV)).length, draws, keys: Object.keys(sim[0]), out: [E.G_KEEP.share === 1 && 'goalies', !E.SHORT && 'short'].filter(Boolean) }));
  return;
}
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const run = (k) => new Promise((res, rej) => execFile(process.execPath, [__filename, 'one', k], { maxBuffer: 1e8 }, (e, out, err) => (e ? rej(new Error('without ' + (k || 'none') + ': ' + (err || e))) : res(JSON.parse(out.trim().split('\n').pop())))));
(async () => {
  const [on, s3, s4, s5, s7] = await Promise.all(['', '3', '4', '5', '7'].map(run)), [gk, sh] = await Promise.all(['goalies', 'short'].map(run));
  const moved = (x) => Object.keys(on.dv).filter((i) => Math.abs(on.dv[i] - x.dv[i]) > 0.005).length, show = (x) => JSON.stringify({ ...x, dv: undefined, keys: undefined });
  if (process.argv.includes('-v')) [on, s3, s4, s5, s7].forEach((x, i) => console.log(['all on', 'without 3', 'without 4', 'without 5', 'without 7'][i], show(x), 'values moved', moved(x)));
  [on, s3, s4, s5, s7].forEach((x) => ok(x.bad === 0, 'every value is a number'));
  ok(on.tie - s3.tie > 0.05 && s3.gain > 0.5 && on.gain <= 0.5, `without 3 the shutout category ends level less often and a shutout is worth more than half a win again (${show(s3)})`);
  ok(s3.goalies > on.goalies, 'without 3 goalies are worth more');
  ok(on.neg === 0 && s4.neg > 0 && s4.low < 0, `without 4 fringe prospects go below zero again, and none do with it (${s4.neg}, lowest ${s4.low})`);
  ok(Math.abs(s4.tie - on.tie) < 1e-9 && s4.sure === on.sure, 'without 4 no odds move');
  ok(s5.sure > on.sure, `without 5 the playoff odds are surer (${s5.sure} against ${on.sure})`);
  ok(moved(s5) < Object.keys(on.dv).length / 20 && Math.abs(s5.tie - on.tie) < 1e-9, 'without 5 values and matchups stay as they are');
  ok(moved(s7) > 50 && Math.abs(s7.tie - on.tie) < 1e-9, 'without 7 later seasons are counted the old way, this season isn\'t touched');
  if (on.out.length) console.log('  (left out in engine.js already, so not tried: ' + on.out.join(', ') + ')');
  if (!on.out.includes('goalies')) ok(gk.bad === 0 && moved(gk) >= 10 && Math.abs(gk.skaters - on.skaters) < 1e-6 && Math.abs(gk.tie - on.tie) < 1e-9 && gk.sure === on.sure, `without the goalies' pull toward the middle only goalies' values move (${moved(gk)})`);
  if (!on.out.includes('short')) ok(sh.bad === 0 && on.next > 0 && sh.next === 0 && Math.abs(sh.tie - on.tie) < 1e-9 && sh.sure === on.sure, `without E.SHORT a veteran with under 20 games has no later season again (${on.next} have one with it)`);
  console.log(fails ? `❌ ${fails} of ${n} checks failed` : `✅ ${n}/${n}: each model change in engine.js can be left out by itself`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('❌', e.message); process.exit(1); });
