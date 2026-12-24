// how long one piece of a page's work takes, whatever machine the check runs on (auction_soak.js). A piece is one task of the
// page's own thread: nothing else on the page moves until it's done. Its processor time, from Chromium's trace, leaves out the time the
// machine gave to something else, and it's told in units, a fixed piece of work done in the same browser, slowed the same way, at about
// the same time: that leaves out how fast the machine is.
//   await browser.startTracing(null, { categories: kit.CATS }); ... every few seconds: await kit.unit(page, 'a name'); ...
//   kit.pieces(await browser.stopTracing())  ->  { 'a name': { ms: a unit's processor time, list: [the pieces, in units, longest first] } }
'use strict';
exports.CATS = ['disabled-by-default-devtools.timeline', 'blink.user_timing'];
// arithmetic, text, and a table of 600 cells laid out
exports.unit = (page, name) => page.evaluate((n) => {
  performance.mark('dp:unit:' + n);
  let s = 0; for (let i = 0; i < 8e5; i++) s = (s * 31 + i) % 1000003;
  const d = document.createElement('div'); let h = '<table>'; for (let r = 0; r < 60; r++) { h += '<tr>'; for (let c = 0; c < 10; c++) h += '<td class="num"><b>' + (r * c + s % 7) + '</b></td>'; h += '</tr>'; }
  d.innerHTML = h + '</table>'; document.body.appendChild(d); const y = d.offsetHeight; d.remove(); return y;
}, name);
exports.pieces = (trace) => {
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], tasks = {}, out = {}, who = {}, ev = JSON.parse(trace).traceEvents;
  ev.forEach((e) => { if (e.name === 'RunTask' && e.ph === 'X' && e.tdur) (tasks[e.pid + '|' + e.tid] = tasks[e.pid + '|' + e.tid] || []).push(e); });
  ev.forEach((e) => { const m = /^dp:unit:(.*)$/.exec(e.name), T = m && tasks[e.pid + '|' + e.tid], t = T && T.find((x) => x.ts <= e.ts && x.ts + x.dur >= e.ts); if (t) { t.unit = 1; const o = who[e.pid + '|' + e.tid] = who[e.pid + '|' + e.tid] || { name: m[1], u: [] }; o.u.push([t.ts, t.tdur / 1000]); } });
  Object.keys(who).forEach((k) => { const { name, u } = who[k], near = (ts) => med(u.slice().sort((a, b) => Math.abs(a[0] - ts) - Math.abs(b[0] - ts)).slice(0, 5).map((x) => x[1]));
    const list = tasks[k].filter((t) => !t.unit).map((t) => t.tdur / 1000 / near(t.ts)).sort((a, b) => b - a); if (!out[name] || out[name].list.length < list.length) out[name] = { ms: med(u.map((x) => x[1])), n: u.length, list }; });
  return out;
};
