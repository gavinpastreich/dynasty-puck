/* The commissioner's list for the week (Commissioner Checks): each kind of line, made to happen, with its message; nothing
   invented when nothing is wrong. Usage: node tools/test/commish_check.js   (PORT= for another port) */
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), PORT = +process.env.PORT || 8990;
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r)); const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.goto(`http://127.0.0.1:${PORT}/#/rules`); await p.waitForFunction(() => window.DP && DP.E && DP.E.P && DP.E.P.length && document.querySelector('#main h1'));
  const draw = (f, a) => p.evaluate(async ([src, x]) => { const w = (k) => new Promise((r) => setTimeout(r, k)); location.hash = '#/rules'; await w(150); (new Function('x', 'return (' + src + ')(x)'))(x); location.hash = '#/commish'; for (let i = 0; i < 60 && !document.querySelector('#cm-week'); i++) await w(100); return { t: document.querySelector('#cm-week').textContent.replace(/\s+/g, ' '), rows: document.querySelectorAll('.cm-l > li').length, first: (document.querySelector('.cm-l .badge') || {}).textContent || '', wide: document.documentElement.scrollWidth, list: DP.commishWeek(DP.commishChecks()).map((q) => [q.lv, q.to, q.say]) }; }, [String(f), a]);
  // as it is today: every line comes from the checks further down the page
  const now = await draw(() => 0), X = await p.evaluate(() => { const x = DP.commishChecks(); return { cap: x.teams.filter((r) => r.space < 0).length, ros: x.teams.filter((r) => r.ar > x.lim).length, soon: x.soon.length, late: x.late.length, lu: x.lineups.filter((r) => !r.c || r.c.hurt.length || r.c.dead.length || r.c.gFailSet > 0.12).length, ir: new Set(x.irHealthy.map((r) => r.t)).size, clash: x.clash.length, back: x.teams.filter((r) => r.space >= 0 && DP.E.capWithIR(r.t).low < -0.0005).length }; });
  ok(now.list.filter((q) => q[0] >= 2).length === X.cap + X.ros + X.late && now.list.filter((q) => q[2]).length === X.cap + X.ros + X.soon + X.lu + X.ir, `today: ${now.rows} lines, as many as the checks find ${JSON.stringify(X)}`);
  ok(now.wide <= 390, 'it fits a phone');
  // in an IR slot but on no injury list: a line and a message for each team, in the text for the chat too
  const I = await p.evaluate(() => { const by = {}; DP.commishChecks().irHealthy.forEach((x) => { (by[x.t] = by[x.t] || []).push(x.p.n); }); return Object.entries(by).map(([t, n]) => [t, DP.U.teamName(t), n]); });
  await p.click('#cm-week h2 [data-chat]'); const chat0 = await p.evaluate(() => navigator.clipboard.readText());
  ok(I.every(([t, , ns]) => { const m = now.list.filter((q) => q[1] === t && /off IR/.test(q[2])); return m.length === 1 && ns.every((x) => m[0][2].includes(x)); }) && I.every(([, nm, ns]) => { const l = chat0.split('\n').filter((x) => x.includes(nm)).join(); return ns.every((x) => l.includes(x)); }), 'on IR but not on the injury list: ' + I.length + ' teams, a message each, all of them in the text for the chat');
  { const L = now.list.filter((q) => /IR slot/.test(q[2])), c = await p.evaluate(() => [...document.querySelectorAll('#main .card')].filter((x) => /not on the injury list/.test((x.querySelector('h2') || {}).textContent)).map((x) => x.textContent)[0] || ''), all = [].concat(...I.map((x) => x[2]));
    ok(L.every((q) => /(Is he|Are they) still out\? If (he|they)'/.test(q[2])) && (now.t.match(/still out\?/g) || []).length === L.length && all.every((x) => c.includes(x)) && (!all.length || /it's a question/.test(c)), '... asked, not told (the list can be behind), and all ' + all.length + ' are in their own card too'); }
  // a contract type the sheet has otherwise: named under This week, and Data & Updates doesn't say all match
  const C = await p.evaluate(() => { const q = DP.E.P.filter((x) => x.gm && x.c && x.c.src === 'sheet' && !x.c.sct && x.ct === 'BID')[0], one = DP.typeClash().map((x) => x.p.n); q.c.sct = 'RFA1'; return { id: q.id, n: q.n, had: one }; });
  let cl = await draw(() => 0); ok(C.had.concat(C.n).every((x) => cl.t.includes('Fantrax and the contract sheet disagree on ' + x)), 'the contract sheet and Fantrax disagree: ' + C.had.concat(C.n).join(', ') + ', under This week');
  const qc = () => p.evaluate(() => new Promise((r) => DP.loadQC((Q) => { const d = document.createElement('div'); d.innerHTML = DP.qcHtml(Object.assign({}, Q, { checks: Q.checks.map((c) => Object.assign({}, c, { ok: c.n, skip: 0, bad: [] })) })); r(d.textContent); })));
  let q1 = await qc(); ok(!/all match/.test(q1) && q1.includes(C.n), 'Data & Updates: not "all match", and names them');
  await p.evaluate((x) => { delete DP.E.byId[x].c.sct; window.__sct = DP.typeClash().map((y) => [y.p.id, y.p.c.sct]); __sct.forEach((y) => { delete DP.E.byId[y[0]].c.sct; }); }, C.id);
  cl = await draw(() => 0); q1 = await qc(); ok(!/contract sheet disagree/.test(cl.t) && /all match/.test(q1), 'once they agree: no line, and "all match"'); await p.evaluate(() => { __sct.forEach((y) => { DP.E.byId[y[0]].c.sct = y[1]; }); });
  // under the cap only while somebody is on IR: a note with the amount the Trade Deadline has, no message and no violation
  const N0 = await p.evaluate(() => DP.E.teams.map((t) => { const c = DP.E.capWithIR(t); return [DP.U.teamName(t), c.space, c.low, c.back.map((x) => x.p.n)]; })), over = N0.filter((x) => x[1] >= 0 && x[2] < -0.0005);
  ok(over.every((x) => now.t.includes(x[0] + ' has ') && now.t.includes('$' + (-x[2]).toFixed(2) + 'M over once ' + x[3][0])) && N0.every((x) => over.includes(x) || !new RegExp(x[0].replace(/[^\w ]/g, '.') + ' has \\$[\\d.]+M of cap space now').test(now.t)), 'over the cap once IR is back: ' + (over.map((x) => x[0] + ' ' + x[2].toFixed(2)).join() || 'nobody'));
  // a prospect who was up when he graduated and is in the minors now: against the rule; one who never was up: not
  const G = await p.evaluate(() => { const g = DP.E.P.filter((q) => q.gm && q.ct === 'MNR' && q.cgp >= q.gradThr); return g.length > 1 ? [g[0].id, g[1].id, g[0].n, g[1].n, g[0].gm] : null; });
  if (G) {
    const r = await draw((x) => { DP.league.grads = {}; DP.league.grads[x[0]] = ['2026-10-16', 'A', 1, '2026-12-20']; DP.league.grads[x[1]] = ['2026-10-16', 'M', 0, null]; DP.E.byId[x[0]].fs = 'M'; DP.E.byId[x[1]].fs = 'M'; }, G);
    ok(r.first === 'Rule' && r.t.includes(G[2] + ' is in the minors, but has to stay up') && !r.t.includes(G[3] + ' is in the minors, but'), 'sent down after graduating on the active roster: said first; one who was never up isn\'t');
    ok(r.list[0][1] === G[4] && /can't go back to the minors/.test(r.list[0][2]), 'with a message for his team');
    await p.click('.cm-l li [data-chat]'); const one = await p.evaluate(() => navigator.clipboard.readText()); ok(one.includes(G[2]) && !/<|undefined|null/.test(one), 'Copy: ' + one);
    await p.click('#cm-week h2 [data-chat]'); const all = await p.evaluate(() => navigator.clipboard.readText()), teams = new Set(r.list.filter((q) => q[2]).map((q) => q[1])); ok(all.split('\n').slice(2).length === teams.size && !/<|undefined|null/.test(all), `Copy for the chat: one line for each of the ${teams.size} teams`);
    const back = await draw((x) => { DP.E.byId[x[0]].fs = 'A'; }, G); ok(!/has to stay up/.test(back.t), 'moved back up: the line is gone'); ok(await p.evaluate(() => /nobody has gone back down/.test(document.querySelector('#main').textContent)), 'and the page says it was checked');
  }
  // a dropped contract with dead cap: the amount of the penalty on the site
  const d = await p.evaluate(() => { const q = DP.league.penalties[0]; return q ? [q.gm, q.n, q.amt[0]] : null; });
  if (d) { const r = await draw((x) => { DP.league.moves.push({ d: DP.E.now().toISOString().slice(0, 10), id: 'zz', type: 'drop', from: x[0], ct: 'BID', sal: 1, n: x[1] }); DP.league.moves.push({ d: DP.E.now().toISOString().slice(0, 10), id: 'zy', type: 'drop', from: x[0], ct: 'FA', sal: 1, n: 'Nobody Special' }); }, d); ok(r.t.includes('dropped ' + d[1]) && r.t.includes('$' + d[2].toFixed(2) + 'M') && !r.t.includes('Nobody Special'), 'a dropped contract\'s dead cap is on the list, a free drop isn\'t'); await p.evaluate(() => { DP.league.moves.length -= 2; }); }
  // a team with another name in Fantrax (from the build): said, as text, without a message to anybody
  const rn = await draw(() => { DP.league.fantrax.renamed = { CGN: 'Ice <b>Cold</b> FC' }; }); ok(/is called Ice <b>Cold<\/b> FC in Fantrax\. If that is the new name.*settings file.*If it's the old one/.test(rn.t) && !/renamed/.test(await p.evaluate(() => { delete DP.league.fantrax.renamed; return JSON.stringify(DP.league.fantrax); })), 'a team with two names: a line that says where to change it, whichever is the new one');
  // something in the settings the build couldn't use (tools/league_notes.py): said, as text, without a message to anybody
  const sn = await draw(() => { DP.meta.setNotes = ['`dates`, "<b>Draft</b>" is left out: its date can\'t be read.']; }), snl = sn.list.filter((q) => /can't be read/.test(q[2]));
  ok(/In the settings file: dates, "<b>Draft<\/b>" is left out: its date can't be read\./.test(sn.t) && !snl.length, 'a slip in the settings file: a line, no message'); await p.evaluate(() => { delete DP.meta.setNotes; });
  const dn = await draw(() => { DP.meta.draftNotes = ['draft.csv, line 5 (<i>Somebody</i>) is left out: "four" under Overall is no number this draft has.']; }); ok(/In the draft's file: draft\.csv, line 5 \(<i>Somebody<\/i>\) is left out/.test(dn.t) && !dn.list.some((q) => /Somebody/.test(q[2])), 'a line of the draft\'s file nobody could read: said, no message'); await p.evaluate(() => { delete DP.meta.draftNotes; });
  // hardly any of the auction on the contract sheet (from the build): said here and on Data & Updates, without a message to anybody
  const fw = await draw(() => { DP.meta.fewSales = [12, 28]; }), said = fw.list.filter((q) => /auction/.test(q[2])); ok(/auction is mostly missing from the contract sheet: it has 12 contracts won there.*at least 28, two a team/.test(fw.t) && !said.length, 'few auction contracts on the sheet: a line that says how many, and what to do');
  await p.evaluate(() => { location.hash = '#/data'; }); await p.waitForSelector('#few-sales'); ok(/it has 12 contracts won there/.test(await p.textContent('#few-sales')), 'and on Data & Updates'); await p.evaluate(() => { delete DP.meta.fewSales; location.hash = '#/commish'; }); await p.waitForSelector('#cm-week');
  // the season over: no lock, no lineup lines
  const end = await draw(() => { DP.__lw = DP.E.lockWeek; DP.E.lockWeek = () => null; }); ok(!end.list.some((q) => /locks/.test(q[2])) && !/before week/.test(end.t), 'no lock left: no lineup lines'); await p.evaluate(() => { DP.E.lockWeek = DP.__lw; });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); srv.close(); console.log(`${n - bad}/${n} commissioner list checks passed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
