// "Who could want him" and the reasons beside a deal (assets/js/pages-suitors.js), and the players who are probably not for sale
// (DP.core, DP.holdSay, DP.paid in pages-dealkit.js; their list itself is checked in check_deals.js). Every sentence is worked out
// here again from the engine's own numbers. About 20 s.   node tools/test/check_suitors.js [TEAM ...]
const load = require('./load.js');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
global.addEventListener = global.addEventListener || (() => {});
load(['data/league.js', 'data/prospects.js', 'assets/js/engine.js', 'assets/js/util.js', 'assets/js/charts.js', 'assets/js/ui.js', 'assets/js/dash.js', 'assets/js/notes.js', 'assets/js/pages-overview.js', 'assets/js/pages-season.js', 'assets/js/pages-trade.js', 'assets/js/pages-dealkit.js', 'assets/js/pages-suitors.js']);
// DP_NOW=<ISO time>: the same on another day (it runs itself once more for the day after the trade deadline, for three teams)
if (process.env.DP_NOW) DP.nowOverride = process.env.DP_NOW;
const E = DP.E, U = DP.U; E.init(); DP.state = DP.state || {};
let n = 0, fails = 0; const ok = (c, m, x) => { n++; if (!c) { fails++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
const L = E.tradeL(E.LENS_MODEL), txt = (h) => h.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const list = process.argv.slice(2).length ? process.argv.slice(2) : E.teams, y1 = E.nextOnly();
let nPro = 0, nCon = 0, nHole = 0, nSend = 0, nOut = 0, bare = 0, said = 0;
// "a hole": the healthy ones better than a free agent at his position, counted from the roster, are at least a sixth fewer than the spots (2 forwards, a
// defenseman, a goalie), on a team with a 10% chance of the playoffs or more; and the sentence is there whenever that is so and he would start
const SPOTS = E.RULES.lineup || { F: 12, D: 6, G: 2 }, NAMES = { F: 'forward', D: 'defense', G: 'goalie' };
function hole(t, p, T, w) {
  const lw = E.lockWeek(), well = (q) => lw === null || !E.injuredOut(q, lw + 1), at = E.rosters[t].filter((q) => q.r && q.slot === p.slot && well(q)), k = at.filter((q) => E.seasonWar(q) > 0).length, S = SPOTS[p.slot], pos = at.filter((q) => q !== p && E.seasonWar(q) > E.seasonWar(p)).length + 1;
  const po = E.simSeason ? E.baseSim().find((r) => r.t === t).po : 0, want = !y1 && p.r && E.seasonWar(p) > 0 && pos <= S && well(p) && (S - k) * 6 >= S && po >= 0.1, m = /would (?:be (?:their|your) No\. \d+ \w+, with|fill a hole:) (?:only (\d+) ?(\w*)|none) worth starting (?:for (\d+) spots|now)/.exec(T);
  if (want) nHole++; ok(!!m === !!want && /worth starting/.test(T) === !!want, `${w}: a hole at his position or not (${k} of ${S}, playoffs ${(100 * po).toFixed(0)}%)`, T); if (m) ok(+(m[1] || 0) === k && (!m[1] || +m[3] === S) && (!m[2] || m[2].indexOf(NAMES[p.slot]) === 0), `${w}: ${k} worth starting for ${S} spots`, m[0]);
}
// the cap space I could send along with a player: what I'd have left without him, today and with my injured back
function spare(me, p) { const R = E.rosters[me].filter((q) => q !== p), c = E.capWithIR(me, R); return Math.min(E.teamCap(me, R)[0].space, c.low); }
for (const me of list) {
  DP.state.team = me;
  // the players a manager would look up first: the three worth most, and the three oldest regulars
  const R = E.rosters[me].filter((p) => p.r), P = R.slice().sort((a, b) => E.dvWith(b, L) - E.dvWith(a, L)).slice(0, 3).concat(R.filter((p) => p.WAR > 3).sort((a, b) => U.ageNow(b) - U.ageNow(a)).slice(0, 3));
  for (const p of new Set(P)) {
    const use = {}, all = DP.suitors(p, me, { L, use: (t) => use[t] || (use[t] = E.useValue(t, [p], [], L)), deals: {} }), of = (k) => all.filter((x) => x.tier === k);
    ok(all.length + E.teams.filter((t) => t !== me && DP.sentBack(p, t)).length === E.teams.length - 1 && new Set(all.map((x) => x.t)).size === all.length && !all.some((x) => x.t === me || DP.sentBack(p, x.t)), `${me} ${p.n}: every other team once, not the one he just came from`, all.map((x) => x.t));
    ok(!of('yes').length && of('maybe').every((x) => x.u.total >= DP.DEAL_MIN) && of('no').every((x) => x.u.total < DP.DEAL_MIN), `${me} ${p.n}: who wants him by what he does for them (no deals given: nobody has a return)`);
    [of('maybe'), of('no')].forEach((l) => ok(l.every((x, i) => !i || x.u.total <= l[i - 1].u.total + 1e-9), `${me} ${p.n}: the most first`));
    for (const x of all) {
      const t = x.t, pro = x.pro.map(txt), con = x.con.map(txt), T = pro.concat(con).join(' | '), C = E.contention()[t].at(y1 && E.YEARS[1] ? 1 : 0), w = `${me} ${p.n} to ${t}`; nPro += pro.length; nCon += con.length;
      ok(!/undefined|NaN|null|\[object|\(–\)|defensemans| {2}/.test(T), `${w}: readable`, T);
      // the weak categories: the ranks of the Team Hub, eighth or worse, and he adds to them there
      const rk = DP.teamSummary()[t].rank, wk = /weak: (.*)/.exec(pro.find((s) => /weak: /.test(s)) || '');
      if (wk) { const N = [...wk[1].matchAll(/\((\d+)\w\w\)/g)].map((m) => +m[1]); ok(N.length > 0 && N.length < 3 && N.every((r) => r >= 8 && rk.includes(r)), `${w}: weak categories`, [wk[1], rk]); }
      // where he stands on their depth chart: the players at his position with more WAR
      const no = /their No\. (\d+) |\(No\. (\d+) of (\d+) /.exec(T), better = E.rosters[t].filter((q) => q.r && q.slot === p.slot && E.seasonWar(q) > E.seasonWar(p) && !q._out).length + 1, LU = E.RULES.lineup || { F: 12, D: 6, G: 2 };
      if (no && !y1) { const k = +(no[1] || no[2]); ok(k <= better && k <= LU[p.slot], `${w}: No. ${k}, at most ${better} by projected WAR`); if (no[3]) ok(+no[3] === LU[p.slot], `${w}: of ${no[3]} spots`); }
      hole(t, p, T, w); if (/wouldn't start/.test(T)) { nOut++; ok(y1 || x.u.g0 < 0.3, `${w}: "wouldn't start" beside ${x.u.g0.toFixed(1)} category wins the rest of this season`, T); }
      if (/title race/.test(T)) ok(C.tier === 'contender', `${w}: in the title race`); if (/playoff spot|make the playoffs/.test(T)) ok(/Likely to make the playoffs/.test(T) === (!y1 && DP.strategy(t).key === 'in') && C.tier === 'bubble' && /\(\d+%\)|\(<1%\)|\(>99%\)/.test(T), `${w}: fighting for a playoff spot`, T);
      if (/most from /.test(T)) ok(x.u.later >= 0.7 * x.u.total && pro.length === 1, `${w}: helps most later`, [x.u.later, x.u.total, T]);
      const room = / in \d{4}-\d\d: \$([\d.]+)M left after it/.exec(T); if (room) { const c = DP.tradeCap(t, [p], []); ok(y1 && c.y === 1 && c.ok && Math.abs(+room[1] - c.space) < 0.051, `${w}: next season's cap room with him`, [T, c.space]); }
      ok(!y1 || !/this season|weak: |Adds most|No\. \d|playoff/.test(T), `${w}: nothing about a season trades can no longer change`, T);
      if (x.tier !== 'no' && !pro.length && y1) ok(con.some((s) => /cap/i.test(s)) || C.tier === 'out', `${w}: worth ${x.u.total.toFixed(1)} to them from next season on, and not a word why`, T);
      if (x.tier !== 'no' && !pro.length) { bare++; if (x.u.later >= 0.7 * x.u.total && !y1) ok(false, `${w}: worth ${x.u.total.toFixed(1)} to them, and not a word why`, T); } else if (x.tier !== 'no') said++;
      if (/^Not contending|Building for later/m.test(pro.concat(con).join('\n'))) ok(C.tier !== 'contender' && C.tier !== 'bubble', `${w}: not contending`);
      // the cap: what has to come back is what they would be over by today (the number beside the deals below), then once their injured are back
      const cap = DP.tradeCap(t, [p], []), near = (s, need) => Math.abs(+s - need) < (need < 9.995 ? 0.006 : 0.051), m = /No cap room: \$([\d.]+)M has to come back(?:, \$([\d.]+)M once their injured are back)?/.exec(T), r = /Cap room today, but \$([\d.]+)M over once their injured are back/.exec(T);
      if (m) ok(!cap.ok && near(m[1], -cap.space) && (m[2] ? near(m[2], -cap.low) : cap.space - cap.low < 0.0051), `${w}: short by ${(-cap.space).toFixed(2)}, later ${(-cap.low).toFixed(2)}`, T); else if (r) ok(!cap.ok && cap.space > -0.0005 && near(r[1], -cap.low), `${w}: over later by ${(-cap.low).toFixed(2)}`, T); else ok(cap.ok, `${w}: cap room, or it says so`, T);
      // or the cap space goes with him: said when I'd have that much to spare, today and once my injured are back, and only then
      if (!cap.ok) { const s = spare(me, p), need = Math.max(-cap.space, -cap.low); if (y1) ok(!/send cap space/.test(T), `${w}: no cap space to send now`); else if (Math.abs(s - need) > 0.11) { ok(/(?:, or|, unless) you send cap space( \| |$)/.test(T) === s > need, `${w}: he needs ${need.toFixed(2)}, I have ${s.toFixed(2)} to send`, T); if (s > need) nSend++; } } else ok(!/send cap space/.test(T), `${w}: it fits, no cap space to send`, T);
      const mk = /A good contract: \$([\d.]+)M, and the market would pay \$([\d.]+)M/.exec(T); if (mk) ok(Math.abs(+mk[1] - p.sal26) < 0.051 && +mk[2] > +mk[1], `${w}: a good contract`, mk[0]);
    }
  }
}
ok(nPro > 0 && nCon > 0, 'reasons on both sides', [nPro, nCon]);
// a goalie for a skater: what the skater who left cost in a category is no help from the goalie ("helps where you are weak: Corsi differential", for Dylan
// Garand), nor the other way round
if (!y1) {
  let nSwap = 0; const G = E.teams.map((t) => E.rosters[t].filter((p) => p.r && p.slot === 'G' && E.seasonWar(p) > 0).slice(0, 1)[0]).filter(Boolean), GC = /wins|average|save percentage|shutouts/i;
  for (const me of list) { DP.state.team = me; const sk = E.rosters[me].filter((p) => p.r && p.slot === 'D').sort((a, b) => (a.r[10] || 0) - (b.r[10] || 0)).slice(0, 2);
    for (const g of G.filter((p) => !E.rosters[me].includes(p)).slice(0, 4)) for (const d of sk) for (const [get, give, goalie] of [[g, d, true], [d, g, false]]) {
      const t = goalie ? me : E.teams.find((x) => E.rosters[x].includes(g)), T = DP.fitSay(t, [get], [give], E.useValue(t, [get], [give], L)).pro.map(txt).find((s) => /weak: |Adds most in/.test(s)); if (!T) continue; nSwap++;
      T.replace(/^.*?(?:weak: |most in )/, '').split(/, | and /).forEach((c) => ok(GC.test(c) === goalie, `${me}: ${get.n} for ${give.n}: ${c}`, T)); } }
  ok(nSwap > 0 || list.length < 3, 'goalies for skaters looked at', nSwap);
}
// the other side, on "Acquire": would his team let him go. Every sentence against the engine's numbers, for everybody worth something
{ let k = 0, none = 0; const LU = E.RULES.lineup || { F: 12, D: 6, G: 2 }, lw = E.lockWeek(), seen = {};
  for (const p of E.P.filter((q) => q.gm && E.dvWith(q, L) > 0.5)) { const t = p.gm; DP.state.team = E.teams.find((x) => x !== t); const u = E.useValue(t, [], [p], L), x = DP.partSay(t, p, u), pro = x.pro.map(txt), con = x.con.map(txt), T = pro.concat(con).join(' | '), w = `${p.n} of ${t}`, tier = E.contention()[t].at(y1 && E.YEARS[1] ? 1 : 0).tier; k++; if (!T) none++;
    ok(!/undefined|NaN|&#|&amp;| {2}/.test(T), `${w}: clean text`, T);
    if (/title race/.test(T)) { ok(tier === 'contender', `${w}: title race`, T); seen.title = 1; } if (/playoff race/.test(T)) { ok(tier === 'bubble' && u.g0 <= -1, `${w}: playoff race`, T); seen.race = 1; } if (/Not contending/.test(T)) { ok(tier === 'out' && !DP.core(p), `${w}: not contending, and not one they build around`, T); seen.out = 1; }
    const age = / he is (\d+)$/.exec(pro[0] || ''); if (age) ok(+age[1] === Math.floor(U.ageNow(p)) && +age[1] >= 28, `${w}: his age`, T);
    if (/contract ends this season/.test(T)) ok(DP.pendingUFA(p), `${w}: his contract ends`, T);
    const m = /costs more than the market would pay: \$([\d.]+)M against \$([\d.]+)M/.exec(T); if (m) { ok(+m[1] > +m[2] + 0.9 && Math.abs(+m[1] - p.sal26) < 0.051, `${w}: dearer than the market`, T); seen.dear = 1; }
    ok(DP.core(p) === con.some((s) => s === txt(DP.holdSay(p)).replace(/^\d/, (c) => 'He is ' + c).replace(/^they /, 'They ')), `${w}: one they build around, said or not`, T);
    const no = /his? (?:is|starts for).*?No\. (\d+)|he is their No\. (\d+)|He is their No\. (\d+)|starts for them \(No\. (\d+) of/.exec(T); if (no) { const r = +(no[1] || no[2] || no[3] || no[4]), better = E.rosters[t].filter((q) => q !== p && q.r && q.slot === p.slot && E.seasonWar(q) > E.seasonWar(p) && !(lw !== null && E.injuredOut(q, lw + 1))).length; ok(r === better + 1 && r <= LU[p.slot], `${w}: No. ${r}`, T); seen.no = 1; }
    if (/best lineup/.test(T)) { const b = +/(\d+) better/.exec(T)[1]; ok(b >= LU[p.slot] && u.g0 > -0.3, `${w}: ${b} better, and nothing lost without him (${u.g0.toFixed(1)})`, T); } if (/doesn't help them this season/.test(T)) ok(!p.r || E.seasonWar(p) <= 0, `${w}: no help this season`, T);
    ok(!(/adds little|doesn't help|isn't in/.test(T) && /their No\. |starts for them/.test(T)), `${w}: not both a starter and no help`, T); }
  ok(none < k / (y1 ? 2 : 5) && (y1 || Object.keys(seen).length === 5), 'most players have a reason, and every kind comes up', [none, k, seen]); console.log(k + ' players looked at from their own team\'s side, ' + none + ' without a reason'); }
// one ranked below their starters over the whole season (games he missed count in it) who helps their lineups from here on: "wouldn't start" isn't said
// a hole that isn't there tonight: three of every team's defensemen left worth starting, and somebody good on the market
if (!y1) { const real = E.seasonWar, off = new Set(), lw = E.lockWeek(), had = nHole; E.teams.forEach((t) => E.rosters[t].filter((q) => q.r && q.slot === 'D').sort((a, b) => real(b) - real(a)).slice(3).forEach((q) => off.add(q)));
  const top = E.P.filter((q) => q.gm && q.r && q.slot === 'D' && !(lw !== null && E.injuredOut(q, lw + 1))).sort((a, b) => real(b) - real(a)).slice(0, 3); E.seasonWar = (q) => off.has(q) ? -1 : real(q);
  E.teams.forEach((t) => top.filter((p) => p.gm !== t).forEach((p) => hole(t, p, txt(DP.fitSay(t, [p], [], E.useValue(t, [p], [], L), p.gm).pro.join(' | ')), `${t} with three defensemen, ${p.n}`))); E.seasonWar = real; ok(nHole > had, 'a hole is said where there is one'); }
if (!y1) { const lw = E.lockWeek(), S = (E.RULES.lineup || { F: 12 }).F; let k = 0; E.teams.forEach((t) => { const F = E.rosters[t].filter((q) => q.r && q.slot === 'F' && E.seasonWar(q) > 0 && !(lw !== null && E.injuredOut(q, lw + 1))).sort((a, b) => E.seasonWar(b) - E.seasonWar(a)); if (F.length < S) return;
    const p = E.P.find((q) => q.gm && q.gm !== t && q.r && q.slot === 'F' && E.seasonWar(q) > 0 && E.seasonWar(q) < E.seasonWar(F[S - 1]) && !(lw !== null && E.injuredOut(q, lw + 1))); if (!p) return; k++; const say = (g0) => txt(DP.fitSay(t, [p], [], { g0, total: 1 }).con.join(' | '));
    ok(/^(?:.* \| )?He wouldn't start for (?:them|you): \d+ better forwards, 12 spots/.test(say(0)) && !/wouldn't start/.test(say(2.3)), `${p.n} to ${t}: no place for him, unless he helps their lineups`, [say(0), say(2.3)]); }); ok(k > 0, 'a team with twelve better forwards'); }
ok(bare < said / 10, 'a team that could use him nearly always comes with a reason', [bare, said]);
// the hole, on made-up rosters: a team in the race left with fewer and fewer defensemen (none, one short, enough), said by the best of another team's and by a
// lesser one; a team without a chance has none to fill; one for one of its own fills none
if (!y1) { const lw = E.lockWeek(), po = Object.fromEntries(E.baseSim().map((r) => [r.t, r.po])), t = E.teams.slice().sort((a, b) => po[b] - po[a])[0], R0 = E.rosters[t], good = E.P.filter((p) => p.r && p.slot === 'D' && p.gm && p.gm !== t && E.seasonWar(p) > 0 && !(lw !== null && E.injuredOut(p, lw + 1))).sort((a, b) => E.seasonWar(b) - E.seasonWar(a)), rest = R0.filter((q) => q.slot !== 'D'), best = good[0], last = good[good.length - 1], say = (p, k, out) => { E.rosters[t] = rest.concat(good.slice(1, 1 + k)); try { return DP.fitSay(t, [p], out ? [good[1]] : [], { g0: 0, total: 1 }).pro.map(txt).join(' | '); } finally { E.rosters[t] = R0; } };
  ok(/would be their No\. 1 defenseman, with none worth starting now/.test(say(best, 0)) && /No\. 1 defenseman, with only 1 worth starting for 6 spots/.test(say(best, 1)) && /No\. 1 defenseman, with only 5 worth starting for 6 spots/.test(say(best, 5)) && /No\. 1 defenseman(?!,)/.test(say(best, 6)), 'none, one, five and six worth starting', [0, 1, 5, 6].map((k) => say(best, k)));
  ok(/He would fill a hole: only 5 defensemen worth starting for 6 spots/.test(say(last, 5)) && /would start for them \(No\. 6 of 6 defensemen\)|would fill a hole/.test(say(last, 5)) && !/worth starting/.test(say(last, 6)), 'one who would be the sixth', [say(last, 5), say(last, 6)]);
  ok(!/worth starting/.test(say(best, 5, 1) + say(best, 6, 1)) && /No\. 1 defenseman/.test(say(best, 5, 1)), 'one for one of their own: no hole filled, nor one the deal itself makes', [say(best, 5, 1), say(best, 6, 1)]);
  const C0 = E.contention; E.contention = () => Object.fromEntries(Object.entries(C0()).map(([k, v]) => [k, Object.assign({}, v, { po: 0.05 })])); try { ok(!/worth starting/.test(say(best, 2)), 'a team without a chance: no hole to fill', say(best, 2)); } finally { E.contention = C0; } }
// cap space with him: a team $5M short once he is there; the sender with $4M to spare, with $6M, and with $6M today but $1M once its injured are back
if (!y1) { const t = E.teams.find((x) => x !== list[0]), T0 = DP.tradeCap, p = E.rosters[list[0]].filter((q) => q.r)[0]; DP.state.team = list[0];
  const say = (space, low, who, from) => { DP.tradeCap = (x) => x === t ? { ok: false, space: who[0], low: who[1] } : { ok: true, space, low }; try { return DP.fitSay(t, [p], [], { g0: 0, total: 1 }, from === undefined ? list[0] : from).con.map(txt).find((s) => /ap room/.test(s)); } finally { DP.tradeCap = T0; } };
  ok(say(6, 6, [-5, -5]) === 'No cap room: $5.00M has to come back, or you send cap space' && say(4, 4, [-5, -5]) === 'No cap room: $5.00M has to come back' && say(6, 1, [-5, -5]) === 'No cap room: $5.00M has to come back' && say(6, 6, [-5, -5], null) === 'No cap room: $5.00M has to come back', 'the sender has it to spare, or not', [say(6, 6, [-5, -5]), say(4, 4, [-5, -5]), say(6, 1, [-5, -5])]);
  ok(say(9, 9, [-1, -8]) === 'No cap room: $1.00M has to come back, $8.00M once their injured are back, or you send cap space' && say(6, 6, [-1, -8]).endsWith('injured are back') && say(9, 9, [2, -8]) === 'Cap room today, but $8.00M over once their injured are back, unless you send cap space', 'counted with their injured back', [say(9, 9, [-1, -8]), say(9, 9, [2, -8])]); }
// "theirs for years", said to a team that builds for later: signed past next season, in the minors, or rights to sign him again. From the
// contract as it is on file (Luke Evangelista, one more season and then the auction, was "24 and theirs for years"). Every young player
{ const C0 = E.contention, t = list[0], at = () => ({ tier: 'out' }), u = { g0: 0, total: 1 }; E.contention = () => Object.fromEntries(E.teams.map((x) => [x, { tier: 'out', po: 0, k: [1, 1], at }])); let yes = 0, no = 0;
  try { E.P.filter((p) => p.gm && p.gm !== t && p.age && U.ageNow(p) < DP.HOLD_AGE).forEach((p) => {
    const say = DP.fitSay(t, [p], [], u).pro.some((s) => /for years/.test(s)), y = (p.c && p.c.y) || [], k = y.filter((v) => typeof v === 'number').length, held = p.ct === 'MNR' || k > 2 || (/^RFA/.test(y[k] || '') && !!E.nextDecision(p));
    if (say) yes++; else no++; ok(!say || held, `${p.n}: theirs for years`, y); ok(say || p.ct !== 'MNR', `${p.n}, in the minors: theirs for years`); }); } finally { E.contention = C0; }
  ok(yes > 20 && no > 0, 'some are, some aren\'t', [yes, no]); }
// "Could send": what fits both caps first, a player the list below calls hard to get after the others, and his button says so
{ const me = list[0], t = E.teams.find((x) => x !== me), by = (a, b) => E.dvWith(b, L) - E.dvWith(a, L), x = E.rosters[me].filter((p) => p.r && !DP.cameBy(p)).sort(by)[0], q = E.rosters[t].filter((p) => p.r).sort(by), cap = (ok, v) => ({ mine: { ok, space: ok ? 1 : -(v || 2), low: -5 }, theirs: { ok: true, space: 1, low: 1 } });
  DP.state.team = me; const deal = (p, built, ok) => ({ mine: 1, theirs: 1, p, built: built ? p : null, fit: cap(ok) }), A = deal(q[0], 1, true), B = deal(q[1], 0, false), D = deal(q[2], 0, true), far = deal(q[3], 0, false), close = deal(q[4], 0, false), run = (d) => DP.suitors(x, me, { L, use: () => ({ total: 5, g0: 0 }), deals: { [t]: d } }).find((s) => s.t === t);
  const r = run([A, B, D]), one = run([A]), html = (s) => txt(DP.suitorsHtml([s], x, me, { link: () => '#', name: (d) => d.p.n })), says = (d, s) => html(s).split(d.p.n)[1] || '';
  ok(r.deals.join() === [D, B].join() && r.deals[0] === D && r.deals[1] === B, 'a player who is hard to get comes after the others', r.deals.map((d) => d.p.n));
  ok(one.deals[0] === A && /^ hard to get/.test(says(A, one)) && /^ you need \$2\.0M cap space$/.test(says(B, r).trimEnd()) && !/hard to get/.test(html(r)), 'and his button says it', html(one).slice(-120));
  far.fit = cap(false, 1.9); close.fit = cap(false, 0.3); const n2 = run([B, far, close]).deals; ok(n2.length === 2 && n2[0] === B && n2[1] === close, 'nothing fits: the best one, and the one closest to fitting', n2.map((d) => d.p.n));
  far.fit = cap(false, 1.2); ok(run([B, far]).deals[1] === far && run([B, far, D]).deals[0] === D, 'and what fits stays first'); }
// somebody who is hurt is said to be, and nobody else is
{ const lw = E.lockWeek(), say = (p) => DP.fitSay(E.teams.find((t) => t !== p.gm), [p], [], { g0: 0, total: 1 }).con.filter((s) => / is (out hurt|holding out)/.test(s)); let yes = 0;
  if (!y1 && lw !== null) E.P.filter((p) => p.r && p.gm).forEach((p) => { const h = E.injuredOut(p, lw + 1); if (h) yes++; ok(say(p).length === (h ? 1 : 0), `${p.n}: out hurt or not`, [p.inj, say(p)]); });
  console.log(yes + ' players out hurt');
  // ... and his place in the lineup is from when he is back: nothing about it for one whose season is over ("would start for them" stood beside "is out hurt, for months").
  // Everybody who is out now, and three healthy regulars of every team with an injury made up; alone and with a prospect beside him
  const line = (p, t) => DP.fitSay(t, [p], [], { g0: 0, total: 1 }), about = (f) => f.pro.concat(f.con).map(txt).filter((x) => /would (be|start|fill)|wouldn't start/.test(x)), other = (p) => E.teams[(E.teams.indexOf(p.gm) + 5) % E.teams.length], W = (p) => E.seasonWar(p); let nb = 0;
  if (!y1 && lw !== null) E.P.filter((p) => p.r && p.gm && W(p) > 0 && E.injuredOut(p, lw + 1)).concat(E.teams.flatMap((t) => E.rosters[t].filter((p) => p.r && W(p) > 0 && !E.injuredOut(p, lw + 1)).sort((a, b) => W(b) - W(a)).slice(0, 3))).forEach((p) => {
    const was = p.inj, t = other(p), S = (E.RULES.lineup || { F: 12, D: 6, G: 2 })[p.slot]; [was].concat(['Season', 'Months', 'Week-to-week'].map((r) => ['OUT', '', r])).forEach((inj) => { p.inj = inj; const out = E.injuredOut(p, lw + 1), T = about(line(p, t)); if (out) nb++;
      ok(out && inj[2] === 'Season' ? !T.length : T.length === 1 && / once he is back/.test(T[0]) === (out && !/wouldn't start/.test(T[0])), `${p.n} to ${t}, ${inj ? inj[2] || inj[0] : 'healthy'}: his place in the lineup`, T); }); p.inj = was; });
  ok(y1 || lw === null || nb > 100, 'injuries tried', nb); }
// a team that isn't contending hears first what is for later: the young player who comes, also beside a veteran who would start for it
{ const y = y1 && E.YEARS[1] ? 1 : 0, T = E.teams.filter((t) => E.contention()[t].at(y).tier === 'out'), K = E.P.filter((p) => p.gm && p.ct === 'MNR' && p.age && U.ageNow(p) < 22).slice(0, 12), V = E.P.filter((p) => p.gm && p.r && p.WAR > 4 && U.ageNow(p) >= 28).slice(0, 12); let k = 0;
  T.forEach((t) => K.forEach((q, i) => { const v = V[i]; if (!v || q.gm === t || v.gm === t) return; [[q], [v, q]].forEach((P) => { const u = E.useValue(t, P, [], L), r = DP.fitSay(t, P, [], u).pro.map(txt); k++; ok(/^Building for later, and /.test(r[0]) && (P.length === 1 || r[0].includes(q.n)), `${P.map((p) => p.n).join(' + ')} to ${t}: what is for later first`, r); }); }));
  ok(!T.length || k > 20, 'some to look at', k); }
// "most of what he gives comes too early": said of a player of 28 and up to every team that isn't contending, when half of his projected value over the seasons is
// in by the end of the next one, and only then (it stood beside +20 category wins for Cale Makar, 28 and signed for years)
{ const y = y1 && E.YEARS[1] ? 1 : 0, T = E.teams.filter((t) => E.contention()[t].at(y).tier === 'out'), half = (P) => { const Y = (E.YEARS || []).map((_, i) => E.sum(P.map((p) => Math.max(0, (p.yVal || [])[i] || 0)))).slice(y), all = E.sum(Y); let s0 = 0; const i = Y.findIndex((v) => (s0 += v) >= all / 2); return i < 0 ? 0 : i; }; let yes = 0, no = 0;
  T.slice(0, 2).forEach((t) => { const O = E.P.filter((p) => p.gm && p.gm !== t && p.age && U.ageNow(p) >= 28 && E.dvWith(p, L) > 0.5), one = (P, w) => { const say = DP.fitSay(t, P, [], { g0: 0, total: 1 }).con.some((x) => /too early for /.test(x)), is = half(P) < 2; if (is) yes++; else no++; ok(say === is, `${w} to ${t}: too early or not`, P.map((p) => p.yVal)); };
    O.forEach((p, i) => { one([p], p.n); if (i % 5 === 0 && O[i + 1]) one([p, O[i + 1]], p.n + ' + ' + O[i + 1].n); }); });
  ok(!T.length || (yes > 50 && (y || no > 0)), 'some come too early, some don\'t', [yes, no]); console.log(`"too early" said ${yes} times, and ${no} times not, for players of 28 and up`); }
// what a team paid: on made-up trades. A haul (this season, 1.5 times him and a first-round pick's worth) counts until it is last season's
{ const me = list[0]; DP.state.team = me; const T0 = DP.league.trades, by = (a, b) => E.dvWith(b, L) - E.dvWith(a, L);
  const p = E.rosters[me].filter((q) => q.r && U.ageNow(q) >= 27 && E.dvWith(q, L) > 1).sort(by)[3] || E.rosters[me].filter((q) => q.r && U.ageNow(q) >= 27).sort(by)[0], from = E.teams.find((t) => t !== me), big = E.rosters[from].filter((q) => q.r).sort(by).slice(0, 2), day = (k) => new Date(Date.parse(U.today()) - k * 864e5).toISOString().slice(0, 10);
  const made = (d, sent) => { DP.league.trades = [{ date: d, teams: [from, me], moves: [{ from, to: me, kind: 'player', id: p.id, n: p.n }].concat(sent.map((q) => ({ from: me, to: from, kind: 'player', id: q.id, n: q.n }))) }].concat(T0); const r = { core: DP.core(p), say: DP.holdSay(p), paid: DP.paid(p), want: DP.noRefuseText(p) }; DP.league.trades = T0; return r; };
  const none = { core: DP.core(p), say: DP.holdSay(p) }, haul = made(day(30), big), little = made(day(30), []), old = made((E.Y0 - 1) + '-11-01', big), v = E.sum(big.map((q) => E.dvWith(q, L)));
  ok(!none.core && none.say === '', `${p.n}, 27 or older, came long ago: like anybody else`, none);
  ok(haul.core && Math.abs(haul.paid.v - v) < 1e-9 && haul.say === `you sent ${big[0].n} and ${big[1].n} for him on ${new Date(day(30) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}`, 'a haul: probably not a thing, and what it was', haul);
  { const M0 = DP.league.moves, off = (k) => ({ d: day(k), id: p.id, type: 'drop', from: me, n: p.n }); DP.league.moves = (M0 || []).concat([off(12), { d: day(8), id: p.id, type: 'add', to: me, n: p.n }]); const again = made(day(30), big); DP.league.moves = (M0 || []).concat([off(50)]); const first = made(day(30), big); DP.league.moves = M0;
    ok(!again.core && again.say === '' && first.core, 'dropped since and claimed again: what was sent for him then holds nobody to a price now (dropped before the trade: it does)', [again, first.core]); }
  ok(!little.core && !old.core, 'nothing sent for him, or last season: nothing to say', [little, old]); DP.core(p);
  ok(/no less than what was sent for him/.test(haul.want) && !/what was sent/.test(little.want + old.want + DP.noRefuseText()), 'the offer in words asks for the haul back, as the rule does', [haul.want, little.want]);
  // a player who isn't on file any more (retired: only his name in the trade) is a player, not a pick
  DP.league.trades = [{ date: day(30), teams: [from, me], moves: [{ from, to: me, kind: 'player', id: p.id, label: p.n }, { from: me, to: from, kind: 'player', label: 'Anze Kopitar' }, { from: me, to: from, kind: 'pick', year: 1999, round: 1, orig: me, label: '1999 R1' }].concat(big.map((q) => ({ from: me, to: from, kind: 'player', id: q.id, label: q.n }))) }].concat(T0);
  const gone = DP.paid(p); ok(gone && gone.sent.join('; ') === ['Anze Kopitar', ...big.map((q) => q.n), 'a pick'].join('; '), 'a retired player in the trade stands there by his name', gone && gone.sent); DP.league.trades = T0; DP.core(p);
  // who came with him, and the cap space that went along, are part of the sentence (2026-12-24: "They sent Hagel and Broberg for him" stood on each of four players of one trade)
  { const w = E.rosters[me].filter((q) => q !== p && q.r).sort(by).slice(-2), got = (l) => { DP.league.trades = [{ date: day(30), teams: [from, me], moves: [{ from, to: me, kind: 'player', id: p.id }, { from: me, to: from, kind: 'cap', amt: 3 }].concat(l, big.map((q) => ({ from: me, to: from, kind: 'player', id: q.id }))) }].concat(T0); const t = DP.holdSay(p); DP.league.trades = T0; DP.core(p); return t; }, who = w.map((q) => ({ from, to: me, kind: 'player', id: q.id }));
    const A = got(who.slice(0, 1)), B = got(who.concat([{ from, to: me, kind: 'pick', year: 1999, round: 3, orig: from }]));
    ok(A.includes(`${big[1].n} and $3.00M of cap space for him and ${w[0].n} on `) && B.includes(' for him, 2 more players and a pick on '), 'and what else was in the trade', [A, B]); }
  const x = E.dvWith(p, L); DP.league.trades = [{ date: day(30), teams: [from, me], moves: [{ from, to: me, kind: 'player', id: p.id }].concat(big.map((q) => ({ from: me, to: from, kind: 'player', id: q.id }))) }].concat(T0); DP.core(p);
  ok(!DP.noRefuse([x, x * 1.3], null, 2, [p]) && DP.noRefuse([x, v + 0.01], null, 2, [p]) && DP.noRefuse([x, x * 1.3], null, 2, []), 'and at least the haul has to come back for him'); DP.league.trades = T0; DP.core(p);
}
// beside a deal the reasons run on after "For them: " (low() in pages-dealkit.js): only a name keeps its capital ("For you: They would help
// you most"), and the race a team is in stays out ("For them: Likely to make the playoffs (97%)")
{ const src = require('fs').readFileSync(require('path').join(__dirname, '../../assets/js/pages-dealkit.js'), 'utf8'), re = new RegExp(/function low\(x\) \{ return \/(.+?)\/\.test/.exec(src)[1]), skip = new RegExp(/skip = \/(.+?)\/i/.exec(src)[1], 'i'), bad = new Set(), T = E.P.filter((p) => p.gm && p.cy).filter((p, i) => i % 9 === 0); let k = 0;
  E.teams.forEach((t) => T.forEach((p, i) => { const q = T[(i + 1) % T.length]; if (p.gm === t || q.gm === t) return; [[p], [p, q]].forEach((G) => { const u = E.useValue(t, G, [], L), f = DP.fitSay(t, G, [], u), g = DP.fitSay(t, G, [], { g0: 0, total: 1, later: 1 });
    f.pro.concat(f.con, g.pro, g.con).filter((x) => !skip.test(x)).forEach((x) => { k++; if (/^[A-Z]/.test(x) && !re.test(x) && !E.P.some((z) => txt(x).startsWith(z.n))) bad.add(txt(x)); }); }); }));
  ok(k > 1000 && !bad.size && ['In the title race, so', 'Likely to make the playoffs (', 'Fighting for a playoff spot ('].every((x) => skip.test(x)), `beside a deal only a name starts with a capital (${k} reasons)`, [...bad].slice(0, 4)); }
// the day after the trade deadline: only next season counts, and a team that wants him still says why (half the cards were empty)
if (!y1 && !process.env.DP_NOW && E.RULES.tradeDeadline) { const r = require('child_process').spawnSync(process.execPath, [__filename].concat(list.slice(0, 3)), { encoding: 'utf8', env: Object.assign({}, process.env, { DP_NOW: new Date(Date.parse(E.RULES.tradeDeadline) + 12 * 36e5).toISOString() }) });
  ok(r.status === 0, 'the day after the trade deadline', (r.stdout + r.stderr).split('\n').filter((l) => /FAIL|Error/.test(l)).slice(0, 4).join(' / ')); }
// the site's own words for the deals: both sides, two reasons at most
console.log(`${fails ? '✗' : '✓'} ${n - fails}/${n} checks passed: who could want a player (${nPro} reasons for, ${nCon} against; a hole to fill ${nHole} times, cap space to send ${nSend} times, no place for him ${nOut} times)`);
process.exit(fails ? 1 : 0);
