// How much of a goalie's value is still there in later seasons? Backtest for the later seasons of a goalie's dynasty value
// (E.ageWar in assets/js/engine.js), started by a 24-year-old in his first big season who stood fifth in the league.
// Twenty-one NHL seasons (2005-06 to 2025-26, the NHL's goalie summary and bios reports in tools/cache, as goalie_aging.js).
//   base    the value the site gives him at the end of season s: the build's own mix (tools/build_data.py: his season with 20
//           games at the rates of a stand-in for the preseason projection, save % pulled to 0.6 and shutouts to 0.5 of the
//           gap to the average), against that season's replacement (the goalies ranked 29-42)
//   target  max(0, his real value) 1 to 6 seasons later against that season's replacement, 0 if he played no NHL games
// goalie_aging.js fitted a factor per horizon to every curve before comparing them, so it could not see that the level
// itself was too high. Here the model is scored as it stands: base x age ratio (E.ageRatio),
// then with the pull toward the middle that came out of it (E.G_KEEP).
//   node tools/research/goalie_keep.js          (needs the cached reports; tools/nhl_api.py stats_report() fetches them)
//   node tools/research/goalie_keep.js --mid    the same from the middle of a season (goalie game logs 2022-23 to 2025-26)
//   node tools/research/goalie_keep.js --short  goalies with 1 to 19 games after a season of 25 or more (E.SHORT), up to six seasons later (until the
//                                               evening of 2026-12-25 also 47 without any game, up to three seasons later: nothing 1.45, that day's rule 1.12)
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
require('../test/load.js')(['data/league.js', 'data/prospects.js', 'assets/js/engine.js']);
const E = DP.E; E.init();
const C = path.join(ROOT, 'tools', 'cache'), rd = (f) => { const d = JSON.parse(fs.readFileSync(path.join(C, f + '.json'))); return Array.isArray(d) ? d : d.data || []; };
const LEN = { 2012: 48, 2019: 70, 2020: 56 }, sum = (a) => a.reduce((x, y) => x + y, 0), mean = (a) => sum(a) / Math.max(1, a.length), f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
const Y = [], dob = {}, nm = {}, T = {};      // T[y][id] = his season's totals, a full 82-game season's worth
for (let y = 2005; y <= 2025; y++) {
  const S = y + '' + (y + 1), k = 82 / (LEN[y] || 82); Y.push(y); T[y] = {};
  rd(`stats_goalie_bios_${S}_2`).forEach((b) => { if (b.birthDate) dob[b.playerId] = b.birthDate; nm[b.playerId] = b.goalieFullName; });
  rd(`stats_goalie_summary_${S}_2`).forEach((r) => { if (r.gamesPlayed && r.shotsAgainst) T[y][r.playerId] = { gp: r.gamesPlayed * k, W: r.wins * k, SHO: r.shutouts * k, GA: r.goalsAgainst * k, SA: r.shotsAgainst * k, min: r.timeOnIce * k / 60 }; });
}
const ageOf = (id, y) => (new Date(y + '-12-31') - new Date(dob[id])) / (365.25 * 864e5);
const lgOf = (rows) => { const s = (k) => sum(rows.map((r) => r[k])); return { SV: 1 - s('GA') / s('SA'), GAA: s('GA') * 60 / s('min'), w: s('W') / s('gp'), sho: s('SHO') / s('gp'), sa: s('SA') / s('gp') }; };
// a table of { gp, W, SHO, GAA, SV, SA } rows -> each one's value against that table's own replacement (as computeValues in the engine)
function values(rows, lg) {
  const zero = { gp: 0, W: 0, SHO: 0, GAA: lg.GAA, SV: lg.SV }, l = Object.keys(rows).map((id) => ({ id, t: rows[id], raw: E.warOf({ G: true }, rows[id], zero).total })).sort((a, b) => b.raw - a.raw);
  const pool = l.slice(28, 42).map((x) => x.t), m = (k) => mean(pool.map((t) => t[k])), gp = m('gp'), R = { gp, W: m('W'), SHO: m('SHO'), GAA: sum(pool.map((t) => t.GAA * t.gp)) / sum(pool.map((t) => t.gp)), SV: sum(pool.map((t) => t.SV * t.SA)) / sum(pool.map((t) => t.SA)) };
  const out = {}; l.forEach((x) => { out[x.id] = E.warOf({ G: true }, x.t, R).total; }); return out;
}
const real = {}, LG = {};
Y.forEach((y) => { LG[y] = lgOf(Object.values(T[y])); const rows = {}; for (const id in T[y]) { const t = T[y][id]; rows[id] = { gp: t.gp, W: t.W, SHO: t.SHO, SA: t.SA, GAA: t.GA * 60 / t.min, SV: 1 - t.GA / t.SA }; } real[y] = values(rows, LG[y]); });
// the stand-in for Fantrax's preseason line: the three seasons before, 5/4/3 by games, with 30 games of an average goalie
function preOf(id, y) {
  const a = { gp: 30 * 4, W: 0, SHO: 0, GA: 0, SA: 0, min: 0 }, g = LG[y - 1] || LG[y]; let games = 0;
  a.W = a.gp * g.w * 0.9; a.SHO = a.gp * g.sho * 0.8; a.SA = a.gp * g.sa; a.GA = a.SA * (1 - g.SV); a.min = a.GA * 60 / g.GAA;
  [[1, 5, 0.55], [2, 4, 0.2], [3, 3, 0.1]].forEach(([b, w, q]) => { const t = T[y - b] && T[y - b][id]; if (!t) return; games += q * t.gp; ['gp', 'W', 'SHO', 'GA', 'SA', 'min'].forEach((k) => { a[k] += w * t[k]; }); });
  return { gp: 4 + games, w: a.W / a.gp, sho: a.SHO / a.gp, gaa: a.GA * 60 / a.min, sv: 1 - a.GA / a.SA };
}
// the build's rates from his games so far (h) and the stand-in; tot: his games of the whole season
function view(list, lg) {
  const K = 20, r = list.map((x) => { const g = x.h.gp, b = x.b, mix = (p, v) => (K * p + g * v) / (K + g); return { id: x.id, tot: x.tot, w: mix(b.w, x.h.W / g), gaa: mix(b.gaa, x.h.GA * 60 / x.h.min), sv: mix(b.sv, 1 - x.h.GA / x.h.SA), sho: mix(b.sho, x.h.SHO / g) }; });
  const tg = sum(r.map((x) => x.tot)), mu = (k) => sum(r.map((x) => x[k] * x.tot)) / tg, ms = mu('sv'), mo = mu('sho'), rows = {};
  r.forEach((x) => { const sv = ms + 0.6 * (x.sv - ms), sho = mo + 0.5 * (x.sho - mo); rows[x.id] = { gp: x.tot, W: x.w * x.tot, SHO: sho * x.tot, GAA: x.gaa, SV: sv, SA: x.gaa / (1 - sv) * x.tot }; });
  return values(rows, lg);
}
const looks = [], push = (y, V, tag) => { for (const id in V) { if (!dob[id]) continue; const age = ageOf(id, y); looks.push({ id, y, tag, age, base: V[id], first: Y.filter((q) => q < y).every((q) => !((real[q][id] || 0) >= 4)), tgt: [1, 2, 3, 4, 5, 6].map((k) => (y + k > 2025 ? null : Math.max(0, real[y + k][id] || 0))) }); } };
if (process.argv.includes('--mid')) {
  for (const y of [2022, 2023, 2024, 2025]) {
    const S = y + '' + (y + 1), G = rd(`goaliegames_summary_${S}_2`), days = rd(`teamgames_summary_${S}_2`).map((r) => r.gameDate.slice(0, 10)).sort(), cut = days[Math.round(days.length * 36 / 82)], h = {}, last = {};
    G.forEach((r) => { if (r.gameDate.slice(0, 10) >= cut) return; const t = h[r.playerId] = h[r.playerId] || { gp: 0, W: 0, SHO: 0, GA: 0, SA: 0, min: 0 }; t.gp++; t.W += r.wins; t.SHO += r.shutouts; t.GA += r.goalsAgainst; t.SA += r.shotsAgainst; t.min += r.timeOnIce / 60; last[r.playerId] = r.gameDate.slice(0, 10); });
    const list = Object.keys(h).filter((id) => h[id].SA).map((id) => { const b = preOf(id, y), av = Math.min(1, (5 * b.gp / 82 * 4 + h[id].gp) / (5 * 4 + 36)); return { id, h: h[id], b, tot: h[id].gp + av * 46 }; });
    push(y, view(list, LG[y]), 'mid');
  }
} else Y.slice(3).forEach((y) => push(y, view(Object.keys(T[y]).map((id) => ({ id, h: T[y][id], b: preOf(id, y), tot: T[y][id].gp })), LG[y]), 'end'));
const KS = [1, 2, 3, 4, 5, 6], w = (k) => Math.pow(E.DISCOUNT, k), ratio = (a0, a1) => E.ageRatio('G', a0, a1);
// the later season as the model has it: his value now pulled toward `to`, `share` of the gap left, times the age ratio (share 1: no pull)
const rule = (b, a0, a1, share, to) => Math.max(0, (to + share * (b - to)) * ratio(a0, a1));
const G = E.G_KEEP, err = (l, f) => { let q = 0; KS.forEach((k) => { const s = l.filter((r) => r.k === k); if (s.length) q += w(k) * mean(s.map((r) => Math.pow(f(r) - r.t, 2))); }); return q / sum(KS.map(w)); };
if (process.argv.includes('--short')) {
  // goalies with 25+ games in one season and 1 to 19 in the next (hurt, or not wanted): what the seasons after gave, next to the
  // rule on his value before and the part of it E.SHORT leaves (full up to an age, nothing from another)
  const at = {}, S = E.SHORT, fade = (a) => Math.max(0, Math.min(1, (S.none - a) / (S.none - S.full))), out = []; looks.forEach((r) => { at[r.id + '_' + r.y] = r.base; });
  Y.slice(4).forEach((y) => { for (const id in T[y - 1]) { const b = at[id + '_' + (y - 1)], g = (T[y][id] || { gp: 0 }).gp; if (T[y - 1][id].gp < 25 || b === undefined || g >= 20 || !g) continue; const age = ageOf(id, y); KS.forEach((k) => { if (y + k <= 2025) out.push({ k, age, t: Math.max(0, real[y + k][id] || 0), full: rule(b, age - 1, age + k, G.share, G.to) }); }); } });
  [[18, 26], [26, 28], [28, 31], [31, 34], [34, 50]].forEach(([a, b]) => console.log(`age ${a} to ${b}: ` + [1, 2, 3, 5].map((k) => { const s = out.filter((r) => r.k === k && r.age >= a && r.age < b); return `+${k} real ${f2(mean(s.map((r) => r.t)))}, whole path ${f2(mean(s.map((r) => r.full)))}, faded ${f2(mean(s.map((r) => r.full * fade(r.age))))} (${s.length})`; }).join(' | ')));
  console.log('squared error: nothing ' + f2(err(out, () => 0)) + ', the whole path ' + f2(err(out, (r) => r.full)) + ', faded by age ' + f2(err(out, (r) => r.full * fade(r.age))));
  // from E.SHORT.join games on it grows into the path of the goalies with 20: the share kept, and the games (his normal season less E.GP_CARRY.S of what he missed)
  const by = [], other = [], far = (r, a) => Math.max(0, Math.min(1, (r.g - a) / (20 - a)));
  Y.slice(4).forEach((y) => { for (const id in T[y - 1]) { const b = at[id + '_' + (y - 1)], g = (T[y][id] || { gp: 0 }).gp, full = T[y - 1][id].gp; if (full < 25 || b === undefined || g >= 20 || !g) continue; const age = ageOf(id, y); KS.forEach((k) => { if (y + k <= 2025) by.push({ k, age, g, b, back: (g + (1 - E.GP_CARRY.S) * (full - g)) / full, t: Math.max(0, real[y + k][id] || 0) }); }); } });
  looks.forEach((r) => { const g = T[r.y][r.id].gp; if (g < 20 && ((T[r.y - 1] || {})[r.id] || { gp: 0 }).gp < 25) KS.forEach((k) => { if (r.tgt[k - 1] !== null) other.push({ k, age: r.age, g, b: r.base, t: r.tgt[k - 1] }); }); });
  const mine = (a) => (r) => { const t = far(r, a), f = fade(r.age); return rule(r.b * (1 - t + t * r.back), r.age - 1, r.age + r.k, G.share, G.to) * (f + (1 - f) * t); }, his = (a) => (r) => rule(r.b, r.age, r.age + r.k, G.share, G.to) * far(r, a), n1 = (l) => l.filter((r) => r.k === 1).length;
  console.log(`growing into the whole path up to 20 games, squared error: regulars of the season before (${n1(by)}) with a hard edge ${err(by, mine(19.999)).toFixed(3)}, from 0 ${err(by, mine(0)).toFixed(3)}, from 10 ${err(by, mine(10)).toFixed(3)}; the others (${n1(other)}) ${err(other, () => 0).toFixed(3)}, ${err(other, his(0)).toFixed(3)}, ${err(other, his(10)).toFixed(3)}`);
  process.exit();
}
const rows = []; looks.forEach((r) => { if (T[r.y][r.id].gp >= 20) KS.forEach((k) => { if (r.tgt[k - 1] !== null) rows.push({ id: r.id, y: r.y, k, age: r.age, b: r.base, t: r.tgt[k - 1], first: r.first }); }); });
const before = (r) => rule(r.b, r.age, r.age + r.k, 1, 0), now = (r) => rule(r.b, r.age, r.age + r.k, G.share, G.to);
console.log(`${looks.length} looks at ${new Set(looks.map((r) => r.id)).size} goalies, ${rows.filter((r) => r.k === 1).length} with 20 or more games that season`);
const line = (lab, l) => console.log('  ' + lab.padEnd(24) + KS.map((k) => { const s = l.filter((r) => r.k === k); return s.length < 5 ? '' : `+${k} ${f1(mean(s.map((r) => r.t)))} | ${f1(mean(s.map(before)))} ${f1(mean(s.map(now)))} (${s.length})`; }).join('   '));
console.log(`\nreal value | the age curve alone, with E.G_KEEP (to ${G.to}, share ${G.share}), by season ahead (n):`);
[[-9, 0], [0, 2], [2, 4], [4, 6], [6, 8], [8, 99]].forEach(([a, b]) => line(a < 0 ? 'under a replacement' : b > 9 ? 'now worth 8+' : `now worth ${a} to ${b}`, rows.filter((r) => r.b >= a && r.b < b)));
[[18, 26], [26, 29], [29, 32], [32, 50]].forEach(([a, b]) => line(`4+, age ${a} to ${b - 1}`, rows.filter((r) => r.b >= 4 && r.age >= a && r.age < b)));
line('4+, any age', rows.filter((r) => r.b >= 4)); line('4+ first time, 22-25', rows.filter((r) => r.b >= 4 && r.first && r.age >= 21.5 && r.age < 26));
const best = (l) => { let m = null; for (let c = 0.2; c <= 1.001; c += 0.05) for (let t = 0; t <= 4; t += 0.5) { const e = err(l, (r) => rule(r.b, r.age, r.age + r.k, c, t)); if (!m || e < m.e) m = { e, c: +c.toFixed(2), t }; } return m; };
const b0 = best(rows); console.log(`\nsquared error, seasons weighted ${E.DISCOUNT}^k: curve alone ${f2(err(rows, before))}, with E.G_KEEP ${f2(err(rows, now))}, best fit share ${b0.c} to ${b0.t}: ${f2(b0.e)}`);
[['before 2015', (r) => r.y < 2015], ['odd years', (r) => r.y % 2 === 1]].forEach(([lab, f]) => [[f, lab], [(r) => !f(r), 'not ' + lab]].forEach(([tr, nm]) => { const a = rows.filter(tr), te = rows.filter((r) => !tr(r)), m = a.length && best(a); if (m && te.length) console.log(`  fitted on ${nm} (share ${m.c} to ${m.t}), on the others: ${f2(err(te, (r) => rule(r.b, r.age, r.age + r.k, m.c, m.t)))} against ${f2(err(te, before))}`); }));
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, by = {}; rows.forEach((r) => (by[r.id] = by[r.id] || []).push(r)); const ids = Object.keys(by), q = [];
for (let i = 0; i < 400; i++) { const s = []; ids.forEach(() => s.push(...by[ids[Math.floor(rnd() * ids.length)]])); q.push(err(s, now) / err(s, before)); } q.sort((a, b) => a - b);
console.log(`  error with it / without: ${f2(err(rows, now) / err(rows, before))}, 90% of ${q.length} resamples of the goalies ${f2(q[20])} to ${f2(q[380])}`);
