// Back-to-back goalie starts, from the nightly game logs (data/gl/*.js) and the league weeks (data/league.js).
//   node tools/research/b2b_goalies.js            (from the repo root)
//   node tools/research/b2b_goalies.js --lock     also part 3 (needs a full clone: git fetch --unshallow)
// 1) How each team's main starter (50%+ of starts) is used in back-to-back pairs vs other games.
// 2) Weekly starts for the finished fantasy weeks, plain share x games against a split (for a team's top two goalies
//    each back-to-back leg's start chance moves part of the way toward 50%; other games rise to keep the season total),
//    with each goalie's actual share from the other weeks.
// 3) The test that decides: the same split on top of the model's own projection on each lock night (that night's
//    data/league.js from git, its availability shares), against the games each goalie played that week.
// docs/BUILD_NOTES.md "Back-to-back goalie starts": tried and left out (2026-12-12).
global.window = global; global.DP = {};
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
require(path.join(ROOT, 'data/league.js'));
fs.readdirSync(path.join(ROOT, 'data/gl')).forEach((f) => require(path.join(ROOT, 'data/gl', f)));
const isG = {}, nameOf = {}; DP.players.forEach((p) => { isG[p.id] = p.pos === 'G'; nameOf[p.id] = p.n; });
const day0 = Date.parse(DP.gl[Object.keys(DP.gl)[0]].day0 + 'T12:00:00Z');
const weeks = DP.meta.weeks.filter((w) => !w.po).map((w) => ({ a: Math.round((Date.parse(w.start + 'T12:00:00Z') - day0) / 864e5), b: Math.round((Date.parse(w.end + 'T12:00:00Z') - day0) / 864e5) }));
const tdays = {}, starts = {}, byDay = {}; let lastDay = 0;
Object.keys(DP.gl).forEach((t) => { const T = DP.gl[t]; Object.keys(T.p).forEach((id) => { if (!isG[id]) return; T.p[id].forEach((r) => {
  (tdays[r[1]] = tdays[r[1]] || new Set()).add(r[0]); lastDay = Math.max(lastDay, r[0]);
  if (r[4]) { (starts[id] = starts[id] || []).push([r[0], r[1]]); (byDay[r[1]] = byDay[r[1]] || {})[r[0]] = id; } }); }); });

// 1) usage of the main starter
const u = { pairs: 0, s1: 0, s2: 0, both: 0, single: 0, sSingle: 0 }, perTeam = [];
Object.keys(byDay).forEach((t) => {
  const days = Object.keys(byDay[t]).map(Number).sort((a, b) => a - b), cnt = {};
  days.forEach((d) => { cnt[byDay[t][d]] = (cnt[byDay[t][d]] || 0) + 1; });
  const g1 = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  if (cnt[g1] / days.length < 0.5) return;
  const leg = {}, tm = { t, g: nameOf[g1], pairs: 0, both: 0 };
  days.forEach((d, i) => { if (days[i + 1] === d + 1) { leg[d] = leg[d + 1] = 1; const a = byDay[t][d] === g1, b = byDay[t][d + 1] === g1;
    u.pairs++; u.s1 += a; u.s2 += b; u.both += a && b; tm.pairs++; tm.both += a && b; } });
  days.forEach((d) => { if (!leg[d]) { u.single++; u.sSingle += byDay[t][d] === g1; } });
  perTeam.push(tm);
});
console.log('Main starters (50%+ of starts) on ' + perTeam.length + ' teams, ' + u.pairs + ' back-to-back pairs:');
console.log('  started leg 1 ' + (u.s1 / u.pairs).toFixed(3) + ', leg 2 ' + (u.s2 / u.pairs).toFixed(3) + ', both ' + (u.both / u.pairs).toFixed(3) +
  '; starts per pair ' + ((u.s1 + u.s2) / u.pairs).toFixed(3) + ' vs ' + (2 * u.sSingle / u.single).toFixed(3) + ' for two other games (' + u.single + ' games)');
const both = perTeam.filter((x) => x.both).map((x) => x.t + ' ' + x.g + ' ' + x.both + '/' + x.pairs);
console.log('  started both legs: ' + (both.length ? both.join(', ') : 'nobody'));

// 2) weekly backtest
const W = weeks.filter((w) => w.b < lastDay), wk = (d) => W.findIndex((w) => d >= w.a && d <= w.b);
const TW = {};
Object.keys(tdays).forEach((t) => { const set = tdays[t]; TW[t] = W.map(() => ({ n: 0, l: 0 })); set.forEach((d) => { const k = wk(d); if (k < 0) return; TW[t][k].n++; if (set.has(d - 1) || set.has(d + 1)) TW[t][k].l++; }); });
const gs = {};
Object.keys(starts).forEach((id) => { const c = {}; starts[id].forEach(([, t]) => { c[t] = (c[t] || 0) + 1; }); const t = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  const w = W.map(() => 0); starts[id].forEach(([d, tt]) => { const k = wk(d); if (k >= 0 && tt === t) w[k]++; }); gs[id] = { t, w }; });
const byTeam = {}; Object.keys(gs).forEach((id) => { (byTeam[gs[id].t] = byTeam[gs[id].t] || []).push(id); });
const C = [0, 0.3, 0.45, 0.6, 1], err = C.map(() => [0, 0, 0]), role = {};
Object.keys(byTeam).forEach((t) => { const ids = byTeam[t]; W.forEach((_, k) => {
  const tw = TW[t] && TW[t][k]; if (!tw || !tw.n) return;
  let G = 0, L = 0; TW[t].forEach((x, j) => { if (j !== k) { G += x.n; L += x.l; } });
  const sh = {}; ids.forEach((id) => { let s = 0; gs[id].w.forEach((v, j) => { if (j !== k) s += v; }); sh[id] = G ? s / G : 0; });
  const top = ids.slice().sort((a, b) => sh[b] - sh[a]).slice(0, 2), tandem = top.length === 2 && sh[top[0]] + sh[top[1]] >= 0.85;
  ids.forEach((id) => { const s = sh[id], act = gs[id].w[k]; if (!s && !act) return;
    C.forEach((c, i) => { let pr = s * tw.n;
      if (c && tandem && top.indexOf(id) >= 0 && G > L) { const h = s + (0.5 - s) * c, q = Math.min(1, Math.max(0, (s * G - h * L) / (G - L))); pr = q * (tw.n - tw.l) + h * tw.l; }
      err[i][0]++; err[i][1] += (act - pr) ** 2; err[i][2] += Math.abs(act - pr);
      if (c === 0 || c === 0.45) { const r = (id === top[0] ? 'starter' : id === top[1] ? 'backup' : 'other') + (tw.l ? ', b2b week' : ', no b2b'), g = role[r] = role[r] || { n: 0 }; g.n += c === 0 ? 1 : 0; g['b' + c] = (g['b' + c] || 0) + act - pr; }
    }); }); }); });
console.log('\nWeekly starts, ' + W.length + ' finished weeks, ' + err[0][0] + ' goalie-weeks (leave-one-week-out shares):');
C.forEach((c, i) => console.log('  ' + (c ? 'split ' + c : 'plain share x games').padEnd(20) + ' RMSE ' + Math.sqrt(err[i][1] / err[i][0]).toFixed(4) + '  MAE ' + (err[i][2] / err[i][0]).toFixed(4)));
console.log('  mean error (actual - projected), plain vs split 0.45:');
Object.keys(role).sort().forEach((r) => console.log('    ' + r.padEnd(20) + ' n ' + String(role[r].n).padStart(4) + '  ' + (role[r].b0 / role[r].n).toFixed(3).padStart(7) + '  ' + (role[r]['b0.45'] / role[r].n).toFixed(3).padStart(7)));

// 3) the model's own shares on each lock night
if (process.argv.includes('--lock')) {
  const vm = require('vm'), { execSync } = require('child_process');
  const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
  if (git('rev-parse --is-shallow-repository').trim() === 'true') { console.error('shallow clone: run git fetch --unshallow first'); process.exit(1); }
  const ENG = fs.readFileSync(path.join(ROOT, 'assets/js/engine.js'), 'utf8');
  const load = (lsrc, psrc) => { const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.self = ctx; vm.runInContext(lsrc, ctx); vm.runInContext(psrc, ctx); vm.runInContext(ENG, ctx); ctx.DP.nowOverride = ctx.DP.meta.built + ':00Z'; ctx.DP.E.init(); return ctx.DP; };
  const gpDays = {}; Object.keys(DP.gl).forEach((t) => Object.keys(DP.gl[t].p).forEach((id) => { if (isG[id]) DP.gl[t].p[id].forEach((r) => { (gpDays[id] = gpDays[id] || []).push(r[0]); }); }));
  const nights = []; git('log --format=%H_%cI -- data/league.js').trim().split('\n').forEach((l) => { const [h, d] = l.split('_'); nights.push({ h, t: Date.parse(d) }); }); nights.sort((a, b) => a.t - b.t);
  const S = {}, add = (k, act, a, b) => { const s = S[k] = S[k] || [0, 0, 0, 0, 0]; s[0]++; s[1] += (act - a) ** 2; s[2] += (act - b) ** 2; s[3] += act - a; s[4] += act - b; };
  const SPLIT = 0.45, E0 = load(fs.readFileSync(path.join(ROOT, 'data/league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data/prospects.js'), 'utf8')).E;
  E0.weeks.forEach((w, wi) => {
    if (w.po) return;
    const a = Math.round((Date.parse(w.start + 'T12:00:00Z') - day0) / 864e5), b = Math.round((Date.parse(w.end + 'T12:00:00Z') - day0) / 864e5);
    if (b >= lastDay) return;
    const night = nights.filter((x) => x.t < E0.lockTime(wi).getTime()).pop(); if (!night) return;
    const D = load(git('show ' + night.h + ':data/league.js'), git('show ' + night.h + ':data/prospects.js')), E = D.E, S2 = D.nhl.sched;
    const by = {}; E.P.forEach((p) => { if (p.G && p.r && p.nt26) (by[p.nt26] = by[p.nt26] || []).push(p); });
    Object.keys(by).forEach((t) => {
      const days = new Set((S2[t] || []).map((r) => r[0])), G = days.size, legD = new Set([...days].filter((d) => days.has(d - 1) || days.has(d + 1))), Lg = legD.size;
      const nW = [...days].filter((d) => E.dayWeek[d] === wi), nL = nW.filter((d) => legD.has(d)).length;
      const L2 = by[t].sort((x, y) => y.avail - x.avail), tandem = L2.length > 1 && L2[0].avail + L2[1].avail >= 0.85;
      L2.forEach((p, i) => {
        const m0 = E.games(p, wi).m, act = (gpDays[p.id] || []).filter((d) => d >= a && d <= b).length;
        let m1 = m0;
        if (tandem && i < 2 && G > Lg) { const av = p.avail, h = av + (0.5 - av) * SPLIT, q = Math.min(1, Math.max(0, (av * G - h * Lg) / (G - Lg))); m1 = q * (nW.length - nL) + h * nL; }
        if (!m0 && !m1 && !act) return;
        add('all', act, m0, m1); add((i === 0 ? 'No.1' : i === 1 ? 'No.2' : 'other') + (nL ? ', b2b week' : ', no b2b'), act, m0, m1);
      });
    });
  });
  console.log('\nGoalie games per week with the model\'s own shares on each lock night (plain vs split ' + SPLIT + '):');
  Object.keys(S).sort().forEach((k) => { const s = S[k]; console.log('  ' + k.padEnd(18) + ' n ' + String(s[0]).padStart(4) + '  RMSE ' + Math.sqrt(s[1] / s[0]).toFixed(4) + ' -> ' + Math.sqrt(s[2] / s[0]).toFixed(4) + '  bias ' + (s[3] / s[0]).toFixed(3) + ' -> ' + (s[4] / s[0]).toFixed(3)); });
}
