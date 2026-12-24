/* Do the points come when an underused scorer (the Ice time page: points per 60 minutes in the top quarter of his position,
   less than the median ice time, 10+ games) gets more minutes? From this season's game logs (raw/<season>/gamelog): who was one
   on a morning, and his next three weeks (5+ games) against his season up to then. Mornings ten days apart, from the first with
   100 skaters at 10+ games to three weeks before the last stored day. By hand: node tools/research/underused_after.js
   (2026-12-24: docs/BUILD_NOTES.md "Underused scorers") */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
require('../test/load.js')(['data/league.js', 'assets/js/engine.js']); const DP = global.DP; DP.E.init();
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/league.json'), 'utf8')), DIR = path.join(ROOT, cfg.rawFolder, 'gamelog');
const pos = {}, log = {}; DP.E.P.forEach((p) => { if (p.nhl && !p.G) pos[p.nhl] = p.pos === 'D' ? 'D' : 'F'; });
const days = fs.readdirSync(DIR).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().map((f) => f.slice(0, 10));
days.forEach((d) => { const s = JSON.parse(fs.readFileSync(path.join(DIR, d + '.json'), 'utf8')).s || {}; Object.keys(s).forEach((i) => { const r = s[i]; if (pos[i]) (log[i] = log[i] || []).push([d, r[3] + r[4], r[14]]); }); });
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), sum = (v) => v.reduce((a, b) => a + b, 0), mean = (v) => sum(v) / v.length;
const line = (g) => { const pts = sum(g.map((x) => x[1])), toi = sum(g.map((x) => x[2])); return { gp: g.length, ppg: pts / g.length, toi: toi / g.length, p60: pts * 60 / toi }; };
const q = (v, k) => { v = v.slice().sort((a, b) => a - b); const i = (v.length - 1) * k, l = Math.floor(i); return v[l] + ((l + 1 < v.length ? v[l + 1] : v[l]) - v[l]) * (i - l); };
const out = [];
for (let d = days[0]; add(d, 21) <= add(days[days.length - 1], 1); d = add(d, 10)) {
  const pre = Object.keys(log).map((i) => [i, line(log[i].filter((x) => x[0] < d))]).filter((x) => x[1].gp >= 10); if (pre.length < 100) continue;
  ['F', 'D'].forEach((g) => {
    const G = pre.filter((x) => pos[x[0]] === g), p75 = q(G.map((x) => x[1].p60), 0.75), med = q(G.map((x) => x[1].toi), 0.5);
    G.forEach(([i, a]) => { const next = log[i].filter((x) => x[0] >= d && x[0] < add(d, 21)); if (next.length >= 5) out.push({ d, i, u: a.p60 >= p75 && a.toi < med, a, b: line(next) }); });
  });
}
const say = (name, v) => { if (v.length) console.log(name + ': ' + v.length + ' cases; points per 60 ' + mean(v.map((x) => x.a.p60)).toFixed(2) + ' -> ' + mean(v.map((x) => x.b.p60)).toFixed(2) + ', lower for ' + v.filter((x) => x.b.p60 < x.a.p60).length + '; points a game ' + mean(v.map((x) => x.a.ppg)).toFixed(2) + ' -> ' + mean(v.map((x) => x.b.ppg)).toFixed(2) + ', lower for ' + v.filter((x) => x.b.ppg < x.a.ppg).length); };
console.log('mornings: ' + out.map((x) => x.d).filter((x, i, a) => a.indexOf(x) === i).join(', '));
[['underused scorers', true], ['everybody else', false]].forEach(([n, u]) => {
  const v = out.filter((x) => x.u === u); say(n, v); say('  a minute a game more, or beyond', v.filter((x) => x.b.toi - x.a.toi >= 1)); say('  less than a minute either way', v.filter((x) => Math.abs(x.b.toi - x.a.toi) < 1));
});
