// Assertions for Buy Low / Sell High (DP.luck) and The Weekly (DP.weeklyData). Exits non-zero on failure.
//   node tools/test/check_weekly.js
const fs = require('fs'), path = require('path');
const load = require('./load.js');
const ROOT = path.join(__dirname, '..', '..');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return {}; }, head: { appendChild() {} } };
const opt = (f) => (fs.existsSync(path.join(ROOT, f)) ? [f] : []);
load(['data/league.js', 'data/prospects.js'].concat(opt('data/radar.js'), opt('data/draft.js'))
  .concat(['assets/js/util.js', 'assets/js/engine.js', 'assets/js/ui.js', 'assets/js/pages-radar.js', 'assets/js/pages-draft.js', 'assets/js/pages-luck.js', 'assets/js/pages-weekly.js', 'assets/js/pages-extras.js']));
const E = DP.E; E.init();
let fails = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fails++; if (fails <= 25) console.log('FAIL', msg); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9);

// ---- Buy Low / Sell High
const L = DP.luck(), K = DP.LUCK, prev = DP.meta.seasonId - 10001, first = DP.meta.seasonId - 3 * 10001;
ok(L.rows.length > 100, `regression watch covers ${L.rows.length} players`);
ok(L.lg.F > 0.06 && L.lg.F < 0.2 && L.lg.D > 0.02 && L.lg.D < 0.12 && L.lg.G > 0.86 && L.lg.G < 0.94, 'league rates are plausible');
ok(new Set(L.rows.map((r) => r.p.id)).size === L.rows.length, 'one row per player');
L.rows.forEach((r) => {
  const p = r.p, hist = (p.h || []).filter((x) => x[0] >= first && x[0] <= prev);
  if (r.kind === 'S') {
    const G0 = hist.reduce((s, x) => s + x[2], 0), S0 = hist.reduce((s, x) => s + x[5], 0), lg = p.D ? L.lg.D : L.lg.F;
    ok(!p.G && r.S === p.ytd[5] && r.G === p.ytd[2] && r.S >= K.minSOG, `${p.n}: this season's goals and shots`);
    ok(near(r.base, (G0 + lg * K.shPrior) / (S0 + K.shPrior)) && r.S0 === S0, `${p.n}: normal Sh% = last three seasons shrunk to the league`);
    ok(near(r.d, r.G - r.S * r.base) && near(r.z, r.d / Math.sqrt(r.S * r.base * (1 - r.base))), `${p.n}: goals vs expected and its z`);
    ok(r.ros === null || (r.ros >= 0 && r.ros <= 1), `${p.n}: the projection's rest-of-season Sh% is a real rate or blank`);
    const want = r.d >= K.sk.goals && r.z >= K.sk.z ? 'sell' : r.d <= -K.sk.goals && r.z <= -K.sk.z ? 'buy' : null;
    ok(r.sig === want, `${p.n}: flag follows the thresholds`);
  } else {
    ok(p.G && r.gp >= K.minGP && r.sv > 0 && r.sv < 1 && r.sa > 0, `${p.n}: goalie sample`);
    ok(r.base > 0.85 && r.base < 0.95 && near(r.d, r.sa * (r.sv - r.base)), `${p.n}: goals saved vs his normal save %`);
    const want = r.d >= K.g.goals && r.z >= K.g.z ? 'sell' : r.d <= -K.g.goals && r.z <= -K.g.z ? 'buy' : null;
    ok(r.sig === want, `${p.n}: goalie flag follows the thresholds`);
  }
});
ok(L.rows.some((r) => r.sig === 'sell') && L.rows.some((r) => r.sig === 'buy'), 'there are both sell-high and buy-low flags');
ok(L.rows.filter((r) => r.sig).every((r) => /goals|save %/.test(DP.luckWhy(r))), 'every flag has a plain-language reason');

// ---- who a team misses next week (the preview): counted out by the injury rule, and one of the starters if healthy
(() => {
  const wi = E.lockWeek(); if (wi === null || wi === undefined) return;
  let all = 0;
  E.teams.forEach((t) => {
    const ros = E.rosters[t], m = DP.missing(t, wi), fit = (ids) => ros.map((p) => (ids.includes(p.id) ? Object.assign({}, p, { inj: null, _ib: null, avail: p._al || p.avail }) : p));
    const starts = (ids) => { const l = E.lineup(fit(ids), wi, { injuries: true }); return l.F.concat(l.D, l.G).map((x) => x.p.id); };
    const out = ros.filter((p) => p.inj && p.r && E.injuredOut(p, wi) && E.games(p, wi).N); all += m.length;
    ok(m.every((p) => out.includes(p)), `${t}: everybody named is out in week ${wi + 1}`);
    const on = starts(out.map((p) => p.id)); ok(out.every((p) => on.includes(p.id) === m.includes(p)), `${t}: named = the ones who would start`);
  });
  ok(all > 0 || !E.P.some((p) => p.gm && p.inj && E.injuredOut(p, wi) && p.WAR > 2), 'a good player who is out is somebody\'s loss');
})();

// ---- The Weekly
const H = E.history(), weeks = H.weeks.filter((w) => w.games && w.games.length), W = DP._weekly;
ok(weeks.length >= 1, `${weeks.length} finished weeks`);
weeks.forEach((w) => {
  const D = DP.weeklyData(w.n);
  ok(D && D.games.length === E.teams.length / 2, `week ${w.n}: one game per pair of teams`);
  ok(D.games.every((x) => ['sa', 'sb'].every((k) => x.g[k].W + x.g[k].L + x.g[k].T === E.NC)), `week ${w.n}: every side has ${E.NC} category results`);
  ok(D.games.every((x) => x.margin === Math.abs(x.g.sa.W - x.g.sb.W) && (x.win === null) === (x.margin === 0)), `week ${w.n}: winners and margins`);
  ok(D.blow.margin >= D.close.margin && D.sorted.every((x, i) => i === 0 || x.margin <= D.sorted[i - 1].margin), `week ${w.n}: results sorted by margin`);
  ok(D.after.list.map((r) => r.rank).join() === E.teams.map((_, i) => i + 1).join() && D.after.list.every((r, i) => i === 0 || r.W + r.T / 2 <= D.after.list[i - 1].W + D.after.list[i - 1].T / 2), `week ${w.n}: standings ranked by W + T/2`);
  ok(E.teams.every((t) => D.after.by[t].W + D.after.by[t].L + D.after.by[t].T === D.before.by[t].W + D.before.by[t].L + D.before.by[t].T + E.NC), `week ${w.n}: every team adds ${E.NC} decisions`);
  ok(!D.unlucky || D.unlucky.sl === W.strength(w, D.unlucky.lose), `week ${w.n}: hard luck uses the loser's all-play`);
  ok(D.best.every((t, i) => i === 0 || W.strength(w, t) <= W.strength(w, D.best[i - 1])), `week ${w.n}: team of the week has the best all-play`);
  // league highs: every team that had the best number, and none under the goalie minimum in the categories it decides
  D.cats.forEach((x, c) => {
    const v = E.teams.filter((t) => w.vec[t][c] !== null && !(E.GMIN[c] && (w.tot[t].GGP || 0) < (E.RULES.goalieMinGP || 2))).map((t) => [t, w.vec[t][c]]);
    const top = (x.cat.low ? Math.min : Math.max)(...v.map((y) => y[1]));
    ok(x.top.v === top && x.ts.slice().sort().join() === v.filter((y) => near(y[1], top)).map((y) => y[0]).sort().join(), `week ${w.n}: league high in ${x.cat.k} (${x.ts.join(', ')} ${x.top.v})`);
  });
  // the nightly sync logs a move the next morning; one first seen after days without a snapshot carries its window
  const inWk = (m) => { const hi = new Date(Date.parse(w.to + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10), s = DP.U.moveSpan(m), d = m.d || m.date; return s ? s[0].toISOString().slice(0, 10) <= hi && s[1].toISOString().slice(0, 10) >= w.from : d >= w.from && d <= hi; };
  ok(D.trades.every(inWk) && D.adds.every((x) => x.m.type === 'add' && inWk(x.m)), `week ${w.n}: moves fall in the week`);
});
{ // every trade and pickup in one recap at most, and a pickup made in a gap goes to the week that holds most of the gap
  const seen = {}; let twice = 0;
  weeks.forEach((w) => { const D = DP.weeklyData(w.n); D.trades.map((t) => 't' + t.id).concat(D.adds.map((x) => x.m.d + x.m.id + x.m.to)).forEach((k) => { if (seen[k]) twice++; seen[k] = 1; }); });
  ok(!twice, `no move in two weeks' recaps (${twice} were)`);
  const wk = (from, to) => ({ from, to }), gap = { d: '2026-12-22', prev: '2026-12-15T12:32:56+00:00', seen: '2026-12-22T21:13:32+00:00' };
  ok(DP.moveInWeek(gap, wk('2026-12-14', '2026-12-20')) && !DP.moveInWeek(gap, wk('2026-12-21', '2026-12-27')), 'a move from the Dec 15-22 gap belongs to week 12');
  ok(DP.U.moveDate(gap) === 'Dec 15\u201322' && DP.U.moveDate({ d: '2026-12-14' }) === 'Dec 14' && DP.U.moveDate({ d: '2027-01-02', prev: '2026-12-30T12:00:00Z', seen: '2027-01-02T12:00:00Z' }) === 'Dec 30\u2013Jan 2' && DP.U.moveDate({ d: '2026-12-23', prev: '2026-12-22T21:13:32Z', seen: '2026-12-23T10:00:00Z' }) === 'Dec 23', 'a move first seen after a gap shows the gap, any other its day');
  // a clock time never splits over two lines: no plain space in it (the date before it may stand on the line above)
  { const T = (s) => DP.U.tie(s).replace(/\u00a0/g, '_'); ok(T('Mon, Dec 28, 2:00 PM ET') === 'Mon, Dec 28, 2:00_PM_ET' && T('Sat 4:59 AM your time') === 'Sat 4:59_AM your_time' && T('Dec 28, 11:00\u202fAM GMT+1') === 'Dec 28, 11:00_AM_GMT+1' && T('8:30 p.m. ET') === '8:30_p.m._ET' && T('Week 14 locks at 2:00 PM (in 3d 5h)') === 'Week 14 locks at 2:00_PM (in 3d 5h)', 'a time, its AM or PM and its zone are one piece: ' + T('Mon, Dec 28, 2:00 PM ET')); }
  ok(DP.U.moveDate({ d: '2026-12-23', prev: '2026-12-22T21:13:32Z', seen: '2026-12-23T02:01:10Z' }) === 'Dec 22' && DP.U.moveDay({ d: '2026-12-14' }) === '2026-12-14', 'a move seen at 9 PM Eastern has that day, not tomorrow');
}
// ---- the sentences of The Weekly, read by somebody who doubts them (2026-12-24)
load(opt('data/values.js').concat(['assets/js/charts.js', 'assets/js/pages-movers.js', 'assets/js/pages-power.js', 'assets/js/pages-scorecard.js', 'assets/js/pages-flow.js', 'assets/js/pages-trophies.js']));
weeks.forEach((w) => {
  load(opt('data/weeks/d' + String(w.n).padStart(2, '0') + '.js').concat(opt('data/weeks/w' + String(w.n).padStart(2, '0') + '.js')));
  const D = DP.weeklyData(w.n), res = {}, U = DP.U, tn = (t) => U.teamName(t);
  w.games.forEach((g) => { res[g.a] = Math.sign(g.sa.W - g.sb.W); res[g.b] = -res[g.a]; });   // (more categories than the other team, also when both lost GAA and SV% to the goalie minimum: E.seat)
  // odds that went against the result say so (week 4: "Kalamazoo Kangaroo 25% -> 58%" after a lost week)
  const nx = new Date(Date.parse(w.to + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10), O = DP.oddsBetween && DP.oddsBetween(w.from, nx, true);
  if (O && DP.powerAfter) { const P = DP.powerAfter(w.n); E.teams.forEach((t) => { if (res[t] === undefined) return; const b = DP.powerBlurb(t, w.n, P, null, null, O), m = /Playoff odds /.test(b), against = m && res[t] && Math.sign(O[t].d) !== res[t]; ok(!!against === /despite the (win|loss) \(/.test(b), `week ${w.n}, power rankings: ${tn(t)}'s odds ${O[t].a} -> ${O[t].b} after a ${res[t]}: ${b.slice(0, 200)}`); }); }
  if (O) { const M = W.oddsMoves(D, O); M.up.concat(M.dn).forEach((x) => { if (res[x.t] === undefined) return; const against = res[x.t] && Math.sign(x.b - x.a) !== res[x.t]; ok(against ? new RegExp(res[x.t] > 0 ? '^won \\d' : '^lost \\d').test(x.why) : !x.why, `week ${w.n}: ${tn(x.t)}'s odds went ${x.a} -> ${x.b}, its result ${res[x.t]}: "${x.why}"`); }); }
  // "biggest" is only said of one team, or of two that moved two places or more
  const mv = E.teams.map((t) => D.before.by[t].rank - D.after.by[t].rank), same = (d) => mv.filter((x) => x === d).length;
  [D.ups, D.downs].forEach((L) => L.length && ok(L.length === same(L[0].d) && (L.length === 1 || (L.length === 2 && Math.abs(L[0].d) > 1)) && Math.abs(L[0].d) === Math.max(...mv.map((x) => Math.max(0, x * Math.sign(L[0].d)))), `week ${w.n}: the biggest move is shared by ${same(L[0].d)} teams`));
  // a close call is close to read, too (Corsi 7 vs -4)
  W.closest(w).forEach((x) => ok(Math.abs(x.vw - x.vl) <= (x.c === 10 ? 5 : x.c === 12 ? 0.3 : 4), `week ${w.n}: "${DP.closeTxt(x)}" is no close call`));
  D.adds.forEach((x) => ok(!/-\d|\(0\.0/.test(W.pickTxt(x)), `week ${w.n}: a pickup worth less than nothing: ${x.p.n}${W.pickTxt(x)}`));
  D.trades.forEach((t) => ok(!/ and .* and /.test(W.dealTxt(t)), `week ${w.n}: ${W.dealTxt(t)}`));
  // upset: the lowest odds of a winner as the site gave them before the lock (League History's "Against the odds" tells
  // the same number); comeback: the lowest during the week, never the one before it
  const F = DP.matchFlow ? D.sorted.map((x) => { const f = DP.matchFlow(w.n, x.g.a, x.g.b, 300); return f && f.ok && f.done ? { f, s: DP.flowSwing(f), x } : null; }).filter((y) => y && y.s && y.s.low) : [];
  const B = W.swingBits(w.n, F), C = (DP.modelCalls ? DP.modelCalls() || [] : []).filter((m) => m.n === w.n && m.res === 0 && !m.re).map((m) => m.pd);
  ok(!C.length || Math.min(...C) >= 0.35 ? !B.upset : B.upset && B.upset.pd === Math.min(...C), `week ${w.n}: the upset of the week is the site's own longest odds (${B.upset && B.upset.pd} of ${C.join(' ')})`);
  ok(!B.comeback || (B.comeback.low.d && B.comeback.low.p < 0.35 && res[B.comeback.t] === 1), `week ${w.n}: a comeback is a winner who was behind during the week`);
  { // the odds before the week are not part of it: 8% before it and never under 60% in it is no comeback, 8% and then 30% is one from 30%
    const F1 = (ps) => [{ f: { a: 'A', b: 'B', pts: ps.map((p, i) => ({ d: i ? '2026-10-0' + i : null, win: p, loss: 1 - p })) }, s: { t: 'A' } }], a = W.swingBits(-1, F1([0.08, 0.6, 0.7, 1])), b = W.swingBits(-1, F1([0.08, 0.3, 0.7, 1]));
    ok(!a.comeback && a.low.low.p === 0.6 && b.comeback && b.comeback.low.p === 0.3 && b.comeback.low.d === '2026-10-01', 'a comeback counts from the first day of the week, not from the odds before it');
  }
  ok(!B.wire || B.wire.z.f.pts.slice(0, -1).every((p) => p.d === null || (B.wire.t === B.wire.z.f.a ? p.win : p.loss) >= Math.max(0.5, B.wire.low.p)), `week ${w.n}: wire to wire`);
  ok(U.an('8%') === 'an 8%' && U.an('18%') === 'an 18%' && U.an('80%') === 'an 80%' && U.an('22%') === 'a 22%' && U.an('1%') === 'a 1%', 'a or an before a chance');
  const txt = W.chatText(D, {}, []);
  ok(!/undefined|NaN|null/.test(txt) && (!/Stole one/.test(txt) || D.lucky.sw < 0.45), `week ${w.n}: the text for the chat`);
});
const last = weeks[weeks.length - 1], fin = W.standingsAfter(H, last.n);
ok(E.teams.every((t) => fin.by[t].W === H.wl[t].W && fin.by[t].L === H.wl[t].L && fin.by[t].T === H.wl[t].T), 'standings after the last week = the season totals');
ok(!DP.weeklyData(weeks[0].n).up && !DP.weeklyData(weeks[0].n).down, 'week 1: no climb or drop, everyone started level');
ok(weeks.length < 3 || weeks.slice(1).some((w) => DP.weeklyData(w.n).up), 'later weeks have a biggest climb');
ok(weeks.length < 2 || DP.weeklyData(weeks[0].n).before.list.every((r) => r.W + r.L + r.T === 0), 'standings before week 1 are empty');
// players of the week, from the locked starters' lines of the latest week
const wf = path.join(ROOT, 'data', 'weeks', 'w' + String(last.n).padStart(2, '0') + '.js');
if (fs.existsSync(wf)) {
  load(['data/weeks/w' + String(last.n).padStart(2, '0') + '.js']);
  const WD = DP.weekDetail[last.n], st = W.stars(WD), all = [];
  Object.keys(WD.teams).forEach((t) => Object.keys(WD.teams[t].pl || {}).forEach((id) => { const p = E.byId[id]; if (p && !p.G) all.push(WD.teams[t].pl[id]); }));
  ok(st.skater && all.every((l) => l[1] + l[2] <= st.skater.l[1] + st.skater.l[2]), 'star of the week has the most points among locked starters');
  ok(!st.d || st.d.p.D, 'top defenseman is a defenseman');
  ok(!st.goalie || st.goalie.p.G, 'goalie of the week is a goalie');
  { // three wins at .879 don't beat two at .950; one good night doesn't beat a week of two games; a shutout and a win count (one week each)
    const g = (id, t, l) => ({ p: { n: id, G: true }, t, l }), T = E.teams, rest = T.slice(4).map((t, i) => g('r' + i, t, [2, 1, 5 + (i % 3), 56, 0, 120])), who = (...L) => W.goalieOfWeek(L.concat(rest)).p.n;
    ok(who(g('wins', T[0], [3, 3, 7, 58, 0, 186]), g('good', T[1], [2, 2, 3, 60, 0, 121])) === 'good', 'goalie of the week: .879 on three wins is no week of a .950');
    ok(who(g('one', T[0], [1, 1, 0, 30, 1, 60]), g('two', T[1], [2, 2, 4, 60, 0, 120])) === 'two', 'goalie of the week: two games at least where anybody has them');
    ok(who(g('no', T[0], [2, 1, 4, 60, 0, 120]), g('so', T[1], [2, 1, 4, 60, 1, 120])) === 'so' && who(g('w1', T[0], [2, 1, 4, 60, 0, 120]), g('w2', T[1], [2, 2, 4, 60, 0, 120])) === 'w2', 'goalie of the week: shutouts and wins count');
    ok(who(g('few', T[0], [2, 2, 5, 50, 0, 120]), g('lot', T[1], [2, 2, 5, 70, 0, 120])) === 'lot' && who(g('gaa', T[0], [2, 2, 3, 45, 0, 125]), g('leak', T[1], [2, 2, 5, 75, 0, 118])) === 'gaa', 'goalie of the week: save percentage and goals against count');
  }
}
// ---- both teams under the goalie minimum: each loses GAA and SV%, so the standings say 5-6-4 of one and 4-7-4 of the other. The week is said from the categories the
// two sides won ("5-4-4"), one team has it on every page, and The Weekly says where the other two categories went
{
  const g = last.games[0], keep = [g.sa, g.sb], C = (W1, L1, T1) => ({ W: W1, L: L1, T: T1 }), U = DP.U;
  const plain = last.games.every((x) => { const s = E.seat(x, x.a), o = E.seat(x, x.b); return E.lostByBoth(x) || JSON.stringify([s.W, s.L, s.T, o.W, o.L, o.T]) === JSON.stringify([x.sa.W, x.sa.L, x.sa.T, x.sb.W, x.sb.L, x.sb.T]); });
  ok(plain, 'a week\'s result from a team\'s seat is the standings\' own whenever nobody missed the goalie minimum together');
  [[C(5, 6, 4), C(4, 7, 4), '5-4-4', 1], [C(4, 7, 4), C(5, 6, 4), '4-5-4', -1], [C(5, 7, 3), C(5, 7, 3), '5-5-3', 0]].forEach(([a, b, want, r]) => {
    g.sa = a; g.sb = b; try {
      const D = DP.weeklyData(last.n), x = D.games.find((y) => y.g === g), chat = W.chatText(D, { moves: [], trades: [] }, []).split('\n').find((l) => l.indexOf(U.teamName(g.a)) >= 0 && l.indexOf(U.teamName(g.b)) >= 0) || '', me = DP.seasonRows(g.a).find((y) => y.n === last.n), op = DP.seasonRows(g.b).find((y) => y.n === last.n), P = DP.powerAfter(last.n), say = DP.powerBlurb(g.a, last.n, P, null, null, null);
      const w3 = 'WTL'.charAt(1 - r), l3 = 'WTL'.charAt(1 + r); ok(x.win === (r > 0 ? g.a : r < 0 ? g.b : null) && me.res === w3 && op.res === l3 && [me.W, me.L, me.T].join('-') === want && say.indexOf((r > 0 ? 'Beat ' : r < 0 ? 'Lost to ' : 'Tied ') + U.esc(U.teamName(g.b)) + ' ' + want + '.') === 0, `both under the goalie minimum, ${a.W}-${a.L}-${a.T} and ${b.W}-${b.L}-${b.T}: ${want}, the same everywhere (${say.slice(0, 70)})`);
      ok(!/5-6-4|4-7-4|5-7-3/.test(chat) && /5-4-4|5-5-3/.test(chat) && chat.indexOf(E.gMinLabel() + ' lost by both teams') > 0, '...and the text for the chat adds up: ' + chat);
      const s = D.after.by[g.a], b4 = D.before.by[g.a]; ok(s.L - b4.L === a.L && s.W - b4.W === a.W, '...while the standings keep both losses');
    } finally { g.sa = keep[0]; g.sb = keep[1]; }
  });
  g.sa = C(12, 3, 0); g.sb = C(1, 14, 0); try { const b = DP.trophies(true)[g.a].filter((x) => x.n === last.n && x.k === 'blowout')[0]; ok(b && b.why.indexOf('Week ' + last.n + ': 12-1 over ' + U.teamName(g.b)) === 0, '...and a blowout\'s badge has the same score: ' + (b || {}).why); } finally { g.sa = keep[0]; g.sb = keep[1]; }
}
const X = W.nowBits(last.n);
// each side from its own seat: under the goalie minimum both teams missing it both lose GAA and SV%, so the two can add
// up to less than 15 (never more), and B's side is A's computed with the teams swapped
// (the page's own lineups: on a Monday before the lock the next week's are the ones to set, not the projection's: red every Monday morning)
const exC = (P) => E.sum(P.map((z) => z.w + z.t / 2)), mq = X.next && X.next.marquee, nwi = last.n;
ok(!X.next || (X.next.n === last.n + 1 && mq && mq.ea + mq.eb <= E.NC + 1e-6 && mq.ea + mq.eb > E.NC - 2.5 &&
  near(mq.eb, exC(E.matchupProbs(DP.weekLu(mq.b, nwi), DP.weekLu(mq.a, nwi))), 1e-9)), 'next week: projected categories add up to 15 or less, each side from its own seat');

// ---- shutouts are counted (cv.sho), not rounded from a bell curve: the expected number is still the projection's, the odds in a
// matchup are the exact ones of two such counts, and the draws of the simulations follow the same counts
{
  const w = Math.max(0, E.openFrom()), S = E.CATS.findIndex((c) => c.k === 'SHO'), H = DP.meta.h2h.filter((g) => g[0] === Math.min(E.REG_WEEKS, w + 1));
  const cv = {}; E.teams.forEach((t) => { cv[t] = E.catVec(E.baseline[t][Math.min(E.REG_WEEKS, w + 1) - 1]); });
  ok(E.teams.every((t) => near(E.sum(cv[t].sho.p), 1, 1e-9) && cv[t].sho.p.every((x) => x > -1e-12) && near(E.sum(cv[t].sho.p.map((x, k) => k * x)), cv[t].mu[S], 1e-6)), 'shutouts: chances add to 1 and average to the projected shutouts, every team');
  H.forEach((g) => {
    const x = E.matchupProbs(E.baseline[g[1]][g[0] - 1], E.baseline[g[2]][g[0] - 1])[S], a = cv[g[1]].sho.p, b = cv[g[2]].sho.p;
    ok(near(x.w + x.t + x.l, 1, 1e-9) && near(x.t, E.sum(a.map((v, k) => v * (b[k] || 0))), 1e-9), `shutouts ${g[1]}-${g[2]}: won, level and lost add to 1, level = both have the same number`);
  });
  const r = E.rng(5), nr = E.normalSampler(r), t0 = E.teams.slice().sort((x, y) => cv[y].mu[S] - cv[x].mu[S])[0], pm = cv[t0].gpmf, N = 60000, got = [0, 0, 0];
  for (let i = 0; i < N; i++) { let u = r(), g = 0, acc = pm[0]; while (g < pm.length - 1 && u > acc) acc += pm[++g]; const k = g ? E.shoDraw(cv[t0].sho, g, nr()) : 0; got[Math.min(2, k)]++; }
  ok(near(got[0] / N, cv[t0].sho.p[0], 0.01) && near(got[1] / N, cv[t0].sho.p[1], 0.01), `shutouts: drawn as often as the chances say (${got.map((x) => (x / N).toFixed(3)).join(' ')} vs ${cv[t0].sho.p.slice(0, 2).map((x) => x.toFixed(3)).join(' ')})`);
  // the draw itself, start by start: from a bell-curve z to the number of shutouts whose chance (binomial) that z falls in
  let off = 0; [0.05, 0.2, 0.5].forEach((w) => { for (let g = 1; g < 5; g++) { const c = []; for (let k = 0, m = 1, q = 0; k <= g; m = m * (g - k) / ++k) { q += m * w ** k * (1 - w) ** (g - k); c.push(q); } const S = { w, z: [] }; for (let z = -3.505; z < 3.5; z += 0.01) if (E.shoDraw(S, g, z) !== c.findIndex((q, k) => k === g || E.Phi(z) <= q)) off++; } });
  ok(!off, `shutouts: one to four starts drawn as the binomial chances say (${off} draws off)`);
  ok(E.W8.SHO > 0 && E.W8.SHO <= 0.5, `one more shutout is worth at most half a category win (${E.W8.SHO.toFixed(3)})`);
}

// ---- Opponent factors in the weekly projections (DP.nhl.opp from the build, E.om / E.omDay in the engine)
const O = DP.nhl.opp;
ok(!!O && O.t && Object.keys(O.t).length >= 32, 'opponent factors cover every NHL team');
if (O && O.t) {
  const KS = ['SOG', 'Hit', 'Blk', 'G', 'SF', 'GF'];
  Object.keys(O.t).forEach((t) => KS.forEach((k) => ok(O.t[t][k] > 0.6 && O.t[t][k] < 1.6, `${t} ${k} factor ${O.t[t][k]} is plausible`)));
  KS.forEach((k) => { const v = Object.keys(O.t).map((t) => O.t[t][k]), m = v.reduce((a, b) => a + b, 0) / v.length; ok(m > 0.95 && m < 1.05, `${k} factors average about 1 across teams (${m.toFixed(3)})`); });
  Object.keys(E.omDay).forEach((t) => {
    const days = Object.keys(E.omDay[t]);
    KS.forEach((k) => { const m = days.reduce((a, d) => a + E.omDay[t][d][k], 0) / days.length; ok(near(m, 1, 1e-9), `${t}: ${k} multipliers average exactly 1 over its season, so season totals don't move`); });
    E.om[t].forEach((w, wi) => { if (w) KS.forEach((k) => ok(w[k] > 0.6 && w[k] < 1.6, `${t} week ${wi + 1}: ${k} multiplier ${w[k].toFixed(3)} is plausible`)); });
  });
  // a week's multiplier is the average over that team's games that week, and E.games carries it
  const p = E.P.find((x) => x.r && !x.G && x.nt26 && E.wg[x.nt26][2] > 0), wi = 2, rows = DP.nhl.sched[p.nt26].filter((r) => E.dayWeek[r[0]] === wi);
  const avg = rows.reduce((a, r) => a + E.omDay[p.nt26][r[0]].SOG, 0) / rows.length;
  ok(near(E.games(p, wi).k.SOG, avg, 1e-9), `${p.n}: week 3 shots multiplier = his team's average over that week's ${rows.length} games`);
  // the skater aggregate uses it: the same player with and without the multipliers differs by exactly that factor
  const g = E.games(p, wi), agg1 = E.teamWeek([p], wi, { only: { [p.id]: 1 } });
  ok(near(agg1.m.SOG, g.m * p.r.SOG * g.k.SOG, 1e-6), `${p.n}: projected shots = games x rate x opponent multiplier`);
  ok(near(agg1.m.Tk, g.m * p.r.Tk, 1e-6), `${p.n}: takeaways have no opponent term`);
  // the in-progress week counts only the games still to play
  const d0 = E.weeks[wi].d0 + 3, gf = E.gamesFrom(p, wi, d0), left = rows.filter((r) => r[0] >= d0);
  ok(left.length ? near(gf.k.SOG, left.reduce((a, r) => a + E.omDay[p.nt26][r[0]].SOG, 0) / left.length, 1e-9) : gf.k === null, `${p.n}: rest-of-week multiplier covers only the games left`);
  // goalies: shots and goals against scale with the opponents' offense; save % follows from the two
  const gk = E.P.find((x) => x.G && x.r && x.nt26 && E.wg[x.nt26][wi] > 0), gg = E.games(gk, wi), gr = E.gRates(gk, gg);
  ok(near(gr.sa, gk.r.sa * gg.k.SF, 1e-9) && near(gr.ga, gk.r.ga * gg.k.GF, 1e-9) && near(gr.sv, 1 - gr.ga / gr.sa, 1e-9), `${gk.n}: goalie shots/goals against follow the opponents' offense`);
  // goalie wins: the opponents' wins-against factor (W, the share of games teams win against that team over .5; 2026-12-12)
  const KW = Object.keys(O.t).filter((t) => O.t[t].W !== undefined);
  KW.forEach((t) => ok(O.t[t].W > 0.3 && O.t[t].W < 2.5, `${t} W factor ${O.t[t].W} is plausible`));
  if (KW.length) { const m = KW.reduce((a, t) => a + O.t[t].W, 0) / KW.length; ok(KW.length >= 32 && m > 0.9 && m < 1.1, `W factors cover every team and average about 1 (${m.toFixed(3)})`); }
  ok(near(gr.w, Math.min(0.9, gk.r.w * (gg.k.W || 1)), 1e-12), `${gk.n}: goalie wins per start follow the opponents' wins factor`);
}
// without the factors (an old data file, a failed fetch) the engine runs as before: no multipliers anywhere
{
  const keep = DP.nhl.opp; delete DP.nhl.opp; E.init();
  const p = E.P.find((x) => x.r && !x.G && x.nt26 && E.wg[x.nt26][2] > 0), g = E.games(p, 2), agg = E.teamWeek([p], 2, { only: { [p.id]: 1 } });
  ok(g.k === null && near(agg.m.SOG, g.m * p.r.SOG, 1e-6) && E.gRates(p, g) === p.r, 'no opponent data: plain games x rate');
  DP.nhl.opp = keep; E.init();
}
// goalie wins with a W factor on every team (the build adds it from 2026-12-12; older files have none): the week's
// factor is the average over that week's games of the opponent's W over the team's season average, and the goalie's
// projected wins move by it
{
  const keep = JSON.stringify(DP.nhl.opp.t), T = Object.keys(DP.nhl.opp.t).sort();
  T.forEach((t, i) => { DP.nhl.opp.t[t].W = 0.7 + 0.15 * (i % 5); });
  E.init();
  const gk = E.P.find((x) => x.G && x.r && x.r.w > 0.2 && x.nt26 && E.wg[x.nt26][2] > 0), g = E.games(gk, 2);
  const rows = DP.nhl.sched[gk.nt26], wk = rows.filter((r) => E.dayWeek[r[0]] === 2);
  const avg = rows.reduce((a, r) => a + DP.nhl.opp.t[r[1]].W, 0) / rows.length, want = wk.reduce((a, r) => a + DP.nhl.opp.t[r[1]].W / avg, 0) / wk.length;
  ok(near(g.k.W, want, 1e-9), `${gk.n}: week 3 wins factor = the average over his team's ${wk.length} games of the opponent's W / its season average`);
  ok(near(E.gRates(gk, g).w, Math.min(0.9, gk.r.w * want), 1e-12), `${gk.n}: wins per start scale with it`);
  const agg = E.teamWeek([gk], 2, { only: { [gk.id]: 1 } });
  // teamWeek with `only` is a locked lineup: an injured goalie's starts there are E.games(.., true) (E.INJ_ADJ.set)
  ok(near(agg.m.W, E.games(gk, 2, true).m * Math.min(0.9, gk.r.w * want), 1e-9), `${gk.n}: projected wins = starts x wins per start x the factor`);
  const days = Object.keys(E.omDay[gk.nt26]), mw = days.reduce((a, d) => a + E.omDay[gk.nt26][d].W, 0) / days.length;
  ok(near(mw, 1, 1e-9), `${gk.nt26}: wins multipliers average exactly 1 over its season`);
  DP.nhl.opp.t = JSON.parse(keep); E.init();
}
// availability from the build (p.av): the engine uses it as is; a player with no NHL games yet keeps his preseason rates
// over fewer games; old files without p.av fall back to projected GP / 84
{
  const R = DP.league.ros || {}, withAv = E.P.filter((p) => typeof p.av === 'number');
  if (R.av) {
    ok(withAv.length > 500, `availability from the build for most players (${withAv.length})`);
    ok(withAv.every((p) => p.av >= 0 && p.av <= 1 && p.avail === p.av), 'every p.av is a share and the engine uses it');
    const zero = withAv.filter((p) => !p.ytd && p.pre && p.pre[0] > 0 && p.p26[0] > 0);
    ok(zero.length > 20, `players with no NHL games yet get an availability too (${zero.length})`);
    ok(zero.every((p) => p.p26[0] <= p.pre[0] + 0.1 && p.p26[0] <= 84 * p.av + 0.1), 'no NHL games yet: projected GP = availability x games left, never above preseason');
    // SOG and Blk: scaled by how the preseason projections have done so far this season (league.ros.tk.proj)
    const lv = ((R.tk || {}).proj) || {}, mult = { 5: lv.SOG || 1, 8: lv.Blk || 1 };
    ok(lv.SOG > 0.7 && lv.SOG < 1.3 && lv.Blk > 0.7 && lv.Blk < 1.3, `SOG and Blk projection levels published (x${lv.SOG}, x${lv.Blk})`);
    ok(R.av.k > 0 && R.av.lam > 0 && R.av.lam <= 1 && R.avG && R.avG.k > 0, 'availability parameters published for the Rules page');
    // takeaways: this season's league level scales the preseason Tk rate (the NHL's 2024-25 tracking change, BUILD_NOTES)
    const tk = R.tk || {};
    ok(tk.env > 0.6 && tk.env < 1.3 && (!tk['20232024'] || tk['20232024'] > (tk['20252026'] || 0)), `takeaway levels published (this season x${tk.env} vs ${DP.sy(-1)}; 2023-24, while it is loaded, on the old scale)`);
    // goalies: preseason SV% and GAA moved by this season's goalie level (league.ros.tk.proj)
    const zg = zero.filter((p) => p.G && p.pre[0] > 0);
    ok(lv.GoalsPerShot > 0.7 && lv.GoalsPerShot < 1.4 && lv.GAA > 0.7 && lv.GAA < 1.4, `goalie levels published (goals per shot x${lv.GoalsPerShot}, GAA x${lv.GAA})`);
    ok(zg.length > 3 && zg.every((p) => { const sv0 = p.pre[3] <= 1 ? p.pre[3] : p.pre[3] / 1000; return near(p.p26[2], p.pre[2] * lv.GAA, 0.006); }), `no NHL games yet (${zg.length} goalies): GAA = preseason x this season's goalie level`);
    // every rest-of-season rate pulled toward its category's average (BUILD_NOTES "Projection spread")
    const SH = R.shrink || {}, MU = R.shrinkMu || {}, IX = { PtD: 1, G: 2, A: 3, PIM: 4, SOG: 5, STP: 6, Hit: 7, Blk: 8, Tk: 9, Cor: 10 };
    ok(Object.keys(IX).every((k) => SH[k] > 0.5 && SH[k] <= 1) && Object.keys(SH).every((k) => SH[k] === 1 || typeof MU[k] === 'number'), 'shrink factors and their averages published for every skater category');
    if (R.ice) ok(Object.keys(R.ice).length > 3 && Object.keys(R.ice).every((k) => IX[k] && R.ice[k] > 0.4 && R.ice[k] <= 1), `the pull toward players with his ice time published (${Object.keys(R.ice).join(', ')})`);
    ok(zero.filter((p) => !p.G && p.pre[0] > 0).every((p) => Object.keys(IX).every((k) => {
      const c = IX[k], base = p.pre[c] / p.pre[0] * (c === 5 ? lv.SOG : c === 8 ? lv.Blk : c === 9 ? tk.env : 1);
      if (k === 'PtD' && p.pos !== 'D') return p.p26[c] === 0;
      // both p26 figures are rounded to 0.01, so the rate can be off by (0.005 + 0.005 x rate) / GP
      const want = SH[k] === 1 ? base : MU[k] + SH[k] * (base - MU[k]);
      return near(p.p26[c] / p.p26[0], want, 0.006 * (1 + Math.abs(want)) / p.p26[0] + 1e-9);
    })), 'no NHL games yet: every rate = average + shrink x (preseason rate x level - average)');
    // little NHL history: the preseason number counts for less (ROS_K_NEW). Hits have no level and no pull, so the blend shows
    // (games are rounded to 0.1, totals to 0.01)
    if (SH.Hit === 1 && R.k) {
      const y3 = E.Y0 - 3, share = (p) => !R.kNew ? 1 : Math.min(1, R.kNew[0] + (1 - R.kNew[0]) * (p.h || []).reduce((s, h) => s + (h[0] >= y3 * 10000 + y3 + 1 ? h[1] : 0), 0) / R.kNew[1]);
      const sk = withAv.filter((p) => !p.G && p.ytd && p.ytd[0] > 0 && p.pre && p.pre[0] > 0 && p.p26[0] - p.ytd[0] > 5);
      const off = sk.filter((p) => { const k = R.k.Hit * share(p), w = (k * p.pre[7] / p.pre[0] + p.ytd[7]) / (k + p.ytd[0]); return !near(p.p26[7] / p.p26[0], w, (0.006 + 0.055 * w) / p.p26[0]); });
      ok(sk.length > 300 && !off.length, `hits: the preseason rate counts as k games, fewer with little NHL history (${sk.filter((p) => share(p) < 1).length} of ${sk.length} skaters; off: ${off.slice(0, 3).map((p) => p.n).join(', ') || 'none'})`);
      ok(!R.kNew || (R.kNew[0] > 0 && R.kNew[0] <= 1 && R.kNew[1] > 0), 'the share for little NHL history is published for the Rules page');
    }
    const sg = R.shrinkG || {};
    ok(sg.SV > 0.3 && sg.SV <= 1 && typeof MU.SV === 'number', `goalie SV% pulled toward ${MU.SV} (x${sg.SV})`);
    ok(zg.every((p) => { const sv0 = p.pre[3] <= 1 ? p.pre[3] : p.pre[3] / 1000, b = 1 - (1 - sv0) * lv.GoalsPerShot; return near(p.p26[3], MU.SV + sg.SV * (b - MU.SV), 0.0006); }), 'no NHL games yet: goalie SV% = average + shrink x (level-adjusted preseason - average)');
    // a skater out of the lineup who has missed his team's recent games sits well below one who plays every night
    const regulars = withAv.filter((p) => !p.G && p.ytd && p.dep && p.dep.ln && !p.inj && p.ytd[0] >= 25);
    ok(regulars.length > 100 && regulars.filter((p) => p.av > 0.8).length / regulars.length > 0.9, `lineup regulars with 25+ GP are mostly above 80% availability (${regulars.length})`);
    const p = withAv[0], keep = p.av; delete p.av; E.init();
    ok(near(p.avail, Math.min(1, p.projGP / E.GP_SEASON), 1e-12), 'without p.av: availability = projected GP / 84');
    p.av = keep; E.init();
  }
}

// ---- injuries week by week: a listed player's games are the chance he is back by each game x his long-run share
if (DP.league.ros && DP.league.ros.inj) {
  const C = DP.league.ros.inj.curves, lw = E.lockWeek() === null ? E.NW - 1 : E.lockWeek();
  const listed = E.P.filter((p) => p._ib);
  ok(listed.length > 20 && listed.every((p) => p.inj && C[E.injGroup(p)] && typeof p.al === 'number'), `listed players carry a return curve and a long-run share (${listed.length})`);
  ok(E.P.filter((p) => p.r && p.nt26 && p.inj && E.injGroup(p) && C[E.injGroup(p)]).every((p) => p._ib), 'every listed player with a curve gets week-by-week games');
  listed.forEach((p) => {
    const w = [0, 1, 2, 3].map((o) => lw + o).filter((wi) => wi < E.NW), g = w.map((wi) => E.games(p, wi));
    ok(g.every((x, i) => x.m >= -1e-12 && x.m <= x.N * p._al + 1e-9 && x.v >= -1e-12), `${p.n}: weekly games between 0 and his share of the team's (${g.map((x) => x.m.toFixed(2)).join(' ')})`);
    if (E.injGroup(p) === 'Season') ok(g.every((x) => x.m < 1e-9), `${p.n}: out for the season = no games`);
  });
  // the chance of being back only rises, so per game a later week never counts less
  const ir = listed.find((p) => E.injGroup(p) === 'IR (no estimate)');
  if (ir) {
    const per = [0, 1, 2, 3, 4, 5].map((o) => lw + o).filter((wi) => wi < E.NW && E.wg[ir.nt26][wi]).map((wi) => E.games(ir, wi).m / E.wg[ir.nt26][wi]);
    ok(per.every((x, i) => !i || x >= per[i - 1] - 1e-9), `${ir.n} (IR): games per team game rise week by week (${per.map((x) => x.toFixed(2)).join(' ')})`);
  }
  // the return-time moments: a hand case
  const x = E.injGames([0.3, 0.5, 0.7, 0.8], null, 1, true);
  ok(near(x.m, 2.3, 1e-12) && near(x.v, 2.21, 1e-12) && near(x.pmf.reduce((a, b) => a + b, 0), 1, 1e-12) && near(x.pmf.reduce((a, q, i) => a + i * q, 0), 2.3, 1e-12), 'injGames: mean, variance and distribution of a hand case');
  const y = E.injGames([1, 1, 1], null, 0.8, true), z = E.games({ r: 1, nt26: null }, 0);
  ok(near(y.m, 2.4, 1e-12) && near(y.v, 3 * 0.8 * 0.2, 1e-12) && near(y.pmf[3], 0.512, 1e-12) && z.m === 0, 'injGames: back for every game = the plain binomial');
  // a goalie on the list: his GP distribution is the mixture, and sums to one
  const gl = listed.find((p) => p.G);
  if (gl) { const gg = E.games(gl, lw); ok(gg.pmf && near(gg.pmf.reduce((a, b) => a + b, 0), 1, 1e-9) && near(gg.pmf.reduce((a, q, i) => a + i * q, 0), gg.m, 1e-9), `${gl.n}: goalie GP distribution sums to 1 and matches his expected games`); }
  // a lineup already set keeps an injured starter (with those games); one the app chooses leaves him out while the rule says so
  const out = listed.find((p) => p.gm && E.injuredOut(p, lw) && E.games(p, lw).N > 0);
  if (out) {
    // (from the bench: with nobody healthy for the place, one in the lineup already keeps it. Without this the check failed on the nights the first such player is a starter: December 21, 2026)
    const fs0 = out.fs, by = (slot, o) => { out.fs = slot; const l = E.lineup([out], lw, o); out.fs = fs0; return l.F.concat(l.D, l.G).some((q) => q.p === out); };
    ok(by('A', { only: { [out.id]: 1 }, injuries: true }) && !by('R', { injuries: true }), `${out.n}: kept in a set lineup, left out of a suggested one`);
    ok(!(E.weeklyValue(out, lw) > 0) || by('A', { injuries: true }), `${out.n}: a starter with a chance to be back keeps a place nobody healthy is there for`);
  }
  // managers know more than the list (E.INJ_ADJ): before the lock a day-to-day listing counts as healthy; in a set
  // lineup a short-term listing moves 0.4 of the way from the curve to full health; longer listings keep the curve
  const back = (p, wi, lam) => { const W = E.weeks[wi], bs = (DP.nhl.sched[p.nt26] || []).filter((r) => r[0] >= W.d0 && r[0] < W.d0 + W.days).map((r) => { const b = p._ib[r[0]] || 0; return b + lam * (1 - b); }); return E.injGames(bs, null, p._al, false).m; };
  listed.filter((p) => !p.G).slice(0, 60).forEach((p) => {
    const grp = E.injGroup(p), pre = E.INJ_ADJ.pre[grp] || 0, st = E.INJ_ADJ.set[grp] || 0, a = E.games(p, lw), s = E.games(p, lw, true);
    ok(near(a.m, back(p, lw, pre), 1e-9) && near(s.m, back(p, lw, st), 1e-9), `${p.n} (${grp}): games before the lock use ${pre}, in a set lineup ${st} (${a.m.toFixed(2)} / ${s.m.toFixed(2)})`);
    if (grp === 'Day-to-day' || grp === 'DTD (no estimate)') ok(near(a.m, a.N * p._al, 1e-9), `${p.n}: day-to-day counts as healthy before the lock`);
    if (/week|Months|Season/i.test(grp)) ok(near(s.m, back(p, lw, 0), 1e-9), `${p.n}: a ${grp} listing keeps the curve in a set lineup`);
  });
  // E.injWeek (the injury badge and player page): the week being set, the list's history and a set lineup's games
  listed.filter((p) => !p.G && E.games(p, lw).N > 0).slice(0, 40).forEach((p) => {
    const iw = E.injWeek(p, lw);
    ok(iw && iw.N === E.games(p, lw).N && near(iw.curve, back(p, lw, 0), 1e-9) && near(iw.set, E.games(p, lw, true).m, 1e-9), `${p.n}: injury badge week ${lw + 1} = ${iw && iw.curve.toFixed(2)} by the list, ${iw && iw.set.toFixed(2)} locked in`);
  });
  ok(E.injWeek(E.P.find((p) => p.r && p.nt26 && !p._ib), lw) === null, 'no injury listing, no injury week');
  ok(Object.keys(E.INJ_ADJ.set).every((g) => C[g]) && Object.keys(E.INJ_ADJ.pre).every((g) => C[g]), 'the adjustments name groups the build has curves for');
  // the set-lineup flag reaches the team totals: a set lineup holding a short-term listing projects more of his games
  const dtd = listed.find((p) => !p.G && E.INJ_ADJ.set[E.injGroup(p)] && !E.INJ_ADJ.pre[E.injGroup(p)] && E.games(p, lw).N > 0 && E.games(p, lw, true).m > E.games(p, lw).m + 0.05);
  if (dtd) {
    const one = { [dtd.id]: 1 }, s1 = E.teamWeek([dtd], lw, { only: one, locked: true }), s0 = E.teamWeek([dtd], lw, {});
    const r = E.games(dtd, lw, true).m / E.games(dtd, lw).m;
    ok(s0.m.SOG > 0 && near(s1.m.SOG / s0.m.SOG, r, 1e-6), `${dtd.n}: a locked lineup counts more of his games than a suggested one (shots ${s0.m.SOG.toFixed(2)} -> ${s1.m.SOG.toFixed(2)})`);
    // before the lock a lineup as set is scored like a suggested one (tenth data audit: the lineup check compared the two
    // under different rules), and E.weekLocked says which weeks have locked
    const s2 = E.teamWeek([dtd], lw, { only: one });
    if (E.lockWeek() !== null && lw > 0) ok(!E.weekLocked(lw) && E.weekLocked(lw - 1) && near(s2.m.SOG, s0.m.SOG, 1e-9), `${dtd.n}: before week ${lw + 1} locks, a lineup as set counts his games like a suggested one (${s2.m.SOG.toFixed(2)})`);
  }
  // without the curves (an old data file) nothing changes: full share of every game
  const keep = DP.league.ros.inj; delete DP.league.ros.inj; E.init();
  ok(E.P.every((p) => !p._ib) && listed.slice(0, 5).every((p) => { const g = E.games(p, lw); return near(g.m, g.N * p.avail, 1e-12); }), 'no curves: every player gets his share of every game');
  DP.league.ros.inj = keep; E.init();
}

// a set lineup (opts.only) keeps everyone in it: a dual F/D player started at forward stays at forward instead of
// pushing a real defenseman out of the projection
{
  const wi = 2, t = E.teams.find((x) => { const r = E.rosters[x].filter((p) => p.r); return r.filter((p) => !p.G && !p.D && !p.fd).length >= 11 && r.filter((p) => p.D && !p.fd).length >= 7 && r.filter((p) => p.G).length >= 2; });
  const r = E.rosters[t].filter((p) => p.r).sort((a, b) => (b.WAR || 0) - (a.WAR || 0));
  const Fs = r.filter((p) => !p.G && !p.D && !p.fd).slice(0, 11), Ds = r.filter((p) => p.D && !p.fd), Gs = r.filter((p) => p.G).slice(0, 2);
  const dual = Ds[Ds.length - 1], keepFd = dual.fd; dual.fd = true;   // treat the weakest D as an F/D player started at F
  const only = {}; Fs.concat(Ds.slice(0, 6), Gs, [dual]).forEach((p) => { only[p.id] = 1; });
  const lu = E.lineup(E.rosters[t], wi, { only: only });
  const inLu = {}; lu.F.concat(lu.D, lu.G).forEach((x) => { inLu[x.p.id] = 1; });
  ok(lu.F.length === 12 && lu.D.length === 6 && lu.G.length === 2, `${t}: set lineup with an F/D player at forward projects 12 F, 6 D, 2 G (${lu.F.length}/${lu.D.length}/${lu.G.length})`);
  ok(Object.keys(only).every((id) => inLu[id]), `${t}: every player in the set lineup is projected`);
  ok(lu.F.some((x) => x.p === dual), `${t}: the F/D player plays forward`);
  if (keepFd === undefined) delete dual.fd; else dual.fd = keepFd;
}

// ---- schedules follow the NHL's current team, not the preseason Fantrax list (39 players had moved by 2026-12-12 and
// were projected with their old team's games)
{
  const moved = E.P.filter((p) => p.nt && p.ft && p.nt !== p.ft && E.wg[p.nt] && E.wg[p.ft]);
  ok(moved.every((p) => p.nt26 === p.nt), `schedules: players who changed NHL teams use the new team (${moved.filter((p) => p.nt26 !== p.nt).map((p) => p.n).slice(0, 5).join(', ')})`);
  ok(E.P.every((p) => !p.nt || !E.wg[p.nt] || p.nt26 === p.nt), 'schedules: every player with a current NHL team uses it');
  ok(moved.every((p) => p.t === p.nt && p.ft && p.ft !== p.nt), 'labels: a player who changed teams shows the new one, the export\'s kept in p.ft');
  E.init();
  ok(moved.every((p) => p.t === p.nt && p.ft !== p.nt), 'labels: a second E.init keeps the export\'s team in p.ft');
}

// ---- the league's goalie starts and shots in a playoff week (what a goalie's GAA and SV% weigh in a lineup): the regular
// season's average for its number of days, not week 1's (six days: 2.9 starts a team against 3.6)
{ const R = E.REG_WEEKS, day = E.sum(E.weeks.slice(0, R).map((w) => w.days)); let g = 0, s = 0; E.teams.forEach((t) => { for (let w = 0; w < R; w++) { const x = E.teamWeek(E.rosters[t], w).m; g += x.GGP; s += x.SA; } });
  for (let w = R; w < E.NW; w++) { const k = E.weeks[w].days / day / E.teams.length; ok(near(E.lg.teamGGP[w] / (g * k), 1, 0.03) && near(E.lg.teamSA[w] / (s * k), 1, 0.03), `playoff week ${w + 1}: an average team's goalie starts (${E.lg.teamGGP[w].toFixed(2)}) and shots`); } }
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
