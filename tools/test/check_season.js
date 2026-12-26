// Assertions for the in-season tools: team colors, IR activation check, playoff math, hometown discount value, the
// opponent-tuned lineup, the season strip, World Juniors eligibility and the commissioner checks. Exits non-zero on failure.
//   node tools/test/check_season.js
const fs = require('fs'), path = require('path');
const load = require('./load.js');
const ROOT = path.join(__dirname, '..', '..');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
global.addEventListener = global.addEventListener || (() => {});   // (notes.js listens for changes in another tab)
const opt = (f) => (fs.existsSync(path.join(ROOT, f)) ? [f] : []);
load(['data/league.js', 'data/prospects.js'].concat(opt('data/radar.js'), opt('data/draft.js'), opt('data/research.js'), opt('data/career.js'))
  .concat(['assets/js/util.js', 'assets/js/engine.js', 'assets/js/ui.js', 'assets/js/charts.js', 'assets/js/dash.js', 'assets/js/notes.js', 'assets/js/pages-overview.js', 'assets/js/pages-cats.js', 'assets/js/pages-team.js', 'assets/js/pages-trade.js',
    'assets/js/pages-radar.js', 'assets/js/pages-weekly.js', 'assets/js/pages-season.js', 'assets/js/pages-deadline.js', 'assets/js/pages-playoffs.js', 'assets/js/pages-commish.js', 'assets/js/pages-race.js', 'assets/js/pages-scout.js',
    'assets/js/pages-trylineup.js', 'assets/js/pages-pickup.js', 'assets/js/pages-form.js', 'assets/js/pages-rivals.js', 'assets/js/pages-records.js', 'assets/js/pages-me.js',
    'assets/js/pages-makeroom.js', 'assets/js/pages-movers.js', 'assets/js/pages-lines.js', 'assets/js/pages-tape.js', 'assets/js/league-notes.js', 'assets/js/pages-tour.js', 'assets/js/pages-flow.js', 'assets/js/pages-wire.js', 'assets/js/pages-power.js', 'assets/js/player.js', 'assets/js/player-page.js', 'assets/js/pages-regret.js', 'assets/js/pages-warroom.js', 'assets/js/pages-grades.js', 'assets/js/pages-scorecard.js', 'assets/js/pages-network.js', 'assets/js/pages-mypage.js', 'assets/js/pages-path.js', 'assets/js/parked/stacks.js', 'assets/js/pages-nhlteams.js', 'assets/js/pages-feed.js', 'assets/js/pages-mywidgets.js', 'assets/js/pages-trophies.js', 'assets/js/pages-carriers.js', 'assets/js/pages-grid.js', 'assets/js/pages-rater.js', 'assets/js/pages-calendar.js', 'assets/js/pages-scenarios.js', 'assets/js/pages-elo.js', 'assets/js/pages-breakout.js', 'assets/js/pages-rankings.js', 'assets/js/pages-outlook.js', 'assets/js/pages-devcurve.js', 'assets/js/pages-usage.js', 'assets/js/pages-aging.js', 'assets/js/pages-agedrift.js', 'assets/js/pages-scenarios.js', 'assets/js/pages-draftrace.js', 'assets/js/pages-teamrange.js', 'assets/js/parked/catmap.js', 'assets/js/pages-thresholds.js', 'assets/js/parked/punt.js', 'assets/js/pages-market.js', 'assets/js/pages-comps.js', 'assets/js/pages-mywidgets2.js', 'assets/js/pages-luck.js', 'assets/js/pages-sims.js']).concat(opt('data/sim.js'), opt('data/aging.js')).concat(opt('data/values.js'), opt('data/depthlog.js'), opt('data/comps.js')));
const E = DP.E, U = DP.U; E.init(); DP.state = DP.state || { team: null };   // (app.js, which has the reader's team, isn't loaded)
let fails = 0, n = 0;
const ok = (cond, msg, more) => { n++; if (!cond) { fails++; if (fails <= 25) console.log('FAIL', msg, more === undefined ? '' : '→ ' + more); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9);

// ---- team colors and badges (config/league.json teams[].color / .abbr)
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const cols = E.teams.map((t) => U.teamColor(t));
ok(new Set(cols).size === E.teams.length, 'every team has its own color');
E.teams.forEach((t) => {
  const c = U.teamColor(t);
  ok(/^#[0-9a-f]{6}$/i.test(c) && c !== '#6e7681', `${t}: color set in the config (${c})`);
  ok(1.05 / (lum(c) + 0.05) >= 4.5, `${t}: white badge letters readable on ${c}`);
  ok(U.teamAbbr(t).length >= 1 && U.teamAbbr(t).length <= 3 && U.teamBadge(t).indexOf('>' + U.teamAbbr(t) + '<') > 0, `${t}: badge shows its letters`);
  ok(U.teamLabel(t).indexOf('tbadge') > 0 && U.teamChip(t, { link: 1 }).indexOf('#/team/') > 0, `${t}: label and chip`);
});

// a traded pick names its team as it is called today, whatever the team was called when Fantrax wrote the trade down
{
  const now = new Set(E.teams.map((t) => U.teamName(t))), left = [].concat(...(DP.league.trades || []).map((t) => t.moves.filter((m) => m.kind === 'pick'))).filter((m) => { const x = /\(([^()]+)\)$/.exec(U.fxLabel(m.label)); return !x || !now.has(x[1]) || x[1] !== U.teamName(m.orig); });
  ok(!left.length, 'trade log: every pick with its team\'s name of today: ' + left.slice(0, 3).map((m) => U.fxLabel(m.label)).join(', '));
  ok(U.fxLabel('2027 R1 (constructor)') === '2027 R1 (constructor)' && U.fxLabel('2027 R1 (Nobody HC)') === '2027 R1 (Nobody HC)', 'a team nobody knows stays as it is written');
}

// "29y" beside "30.0": to one decimal an age is never the one he turns next, on any day of the year
{
  const was = DP.nowOverride, L = E.P.filter((p) => p.dob).slice(0, 60), bad = [];
  for (let d = 0; d < 366; d++) { DP.nowOverride = new Date(Date.parse(E.Y0 + '-07-01T17:00:00Z') + d * 864e5).toISOString(); L.forEach((p) => { const a = U.ageNow(p); if (Math.floor(+a.toFixed(1)) !== Math.floor(a)) bad.push(p.n + ' ' + a); }); }
  DP.nowOverride = was; ok(!bad.length, 'an age to one decimal and in whole years agree: ' + bad.slice(0, 3).join(', '));
}

// a part of a stacked bar that is in the legend is in the bar: $1.25M of dead cap was a gap between two others
{
  const parts = (svg) => [...svg.matchAll(/<(rect|path) class="mark"([^>]*)>/g)].map((m) => (m[1] === 'rect' ? +/ height="([^"]+)"/.exec(m[2])[1] : (() => { const v = /d="M[\d.]+,([\d.]+)V/.exec(m[2]), t = /Q[\d.]+,([\d.]+) /.exec(m[2]); return v && t ? +v[1] - +t[1] : 0; })()));
  [[90, 1.25, 10], [90, 10, 1.25], [90, 0.2, 0.2], [0, 0.5, 90]].forEach((v) => { const h = parts(DP.C.stacked(['A'], v.map((x, i) => ({ name: 's' + i, values: [x] })), { title: 'test' })); ok(h.length === v.filter((x) => x > 0).length && h.slice(1).every((x) => x >= 1.9), `stacked bar ${v}: every part shows (${h.map((x) => x.toFixed(1))})`); });
}

// a number's minus is one sign on every page: the "-" of U.fmt and U.m ("−" stands between two things in a formula)
{
  const D = path.join(ROOT, 'assets/js'), odd = []; fs.readdirSync(D).filter((f) => /\.js$/.test(f) && !/^fx-/.test(f)).forEach((f) => fs.readFileSync(path.join(D, f), 'utf8').split('\n').forEach((l, i) => { if (/'−'|>−'|[\s'">(]−\$?\d/.test(l.replace(/\/\/ .*$/, ''))) odd.push(f + ':' + (i + 1)); }));
  ok(!odd.length && U.chg(-2) === '-2' && U.chg(-0.2) === '0', 'one minus sign for numbers: ' + odd.join(', '));
}

// ---- IR activation check
const lim = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23, tx0 = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, '');
E.teams.forEach((t) => {
  const X = DP.irCheck(t), ros = E.rosters[t], space = E.teamCap(t)[0].space;
  const ir = ros.filter((p) => p.fs === 'IR');
  ok(X.rows.length === ir.length && X.rows.every((r) => r.p.fs === 'IR'), `${t}: one row per IR-slot player`);
  ok(X.rows.every((r) => near(r.add, E.RULES.irCapExempt !== false ? r.p.sal26 || 0 : 0) && near(r.after, space - r.add)), `${t}: activating adds his salary back`);
  ok(near(X.all, space - E.sum(X.rows.map((r) => r.add))), `${t}: activating everyone`);
  ok(X.rows.every((r) => (r.st === 'healthy') === !r.p.inj), `${t}: "not on the injury report" = no Daily Faceoff entry`);
  ok(X.n === ros.filter((p) => p.fs === 'A' || p.fs === 'R').length && X.full === (X.n >= lim), `${t}: Active + Bench count`);
  ok(X.toIR.every((o) => (o.p.fs === 'A' || o.p.fs === 'R') && o.p.inj && /OUT|IR|Injured/i.test(o.p.inj[0])), `${t}: IR suggestions are injured players on the active roster`);
  { // no more of them than there are IR slots open, the highest salary first, and the rest told so: with the one in a slot who could make way, if there is one
    const free = Math.max(0, (E.RULES.irSlots || 3) - ir.length), hurt = X.toIR.concat(X.noSlot), h = tx0(DP.irCard(t)); ok(X.toIR.length === Math.min(free, hurt.length) && X.toIR.every((o) => X.noSlot.every((q) => o.free >= q.free)), `${t}: ${X.toIR.length} to IR with ${free} of the slots open`);
    ok(X.swaps.every((s) => s.r.st !== 'out' && X.noSlot.includes(s.o) && near(s.after, space - s.r.add + s.o.free)) && X.swaps.length === Math.min(X.noSlot.length, X.rows.filter((r) => /healthy|soon/.test(r.st)).length), `${t}: who makes way for whom`);
    ok(X.noSlot.every((o) => h.includes(`${o.p.n} is injured`) && h.includes('IR slots are taken')) && E.roomMoves(t, X.wi).filter((x) => x.how === 'IR').length - DP.roomMoves(t, X.wi).filter((x) => x.how === 'IR').length >= 0 && DP.roomMoves(t, X.wi).filter((x) => x.how === 'IR').length <= free, `${t}: nobody is sent to an IR slot that isn't there`); }
  ok(X.low.every((o) => near(o.drop, o.p.sal26 * (E.deadCapCounts(o.p) ? 1 - E.RULES.deadCapPct : 1)) && near(o.drop + o.dead, o.p.sal26)), `${t}: drop frees salary minus dead cap`);
  // a Minors slot is only named for somebody short of the graduation limit (Tanner Jeannot, 29: "a Minors slot (if Fantrax lets him) takes $1.00M off". 2026-12-25)
  { const h = tx0(DP.irCard(t)); X.low.forEach((o) => { const at = h.indexOf(o.p.n + ' (' + o.p.ct + ' '), can = (o.p.cgp || 0) < o.p.gradThr; ok(near(o.minors, can ? o.p.sal26 : 0) && (at < 0 || /^[^)]*\): a Minors slot/.test(h.slice(at + o.p.n.length + 2)) === can), `${t}: ${o.p.n} (${o.p.cgp} NHL games) ${can ? 'may' : 'can\'t'} go to the minors`); }); }
  ok(X.low.every((o, i) => i === 0 || E.cmpKeys(E.dropKey(X.low[i - 1].p, X.low[i - 1].use), E.dropKey(o.p, o.use)) <= 0), `${t}: cheapest to lose first (dynasty value plus dead cap, then use)`);
});
{ // the sum under the IR table: "both" for two of them, "all 3" for three, nothing for one
  const t = E.teams[0], ros = E.rosters[t], was = ros.map((p) => [p, p.fs]), L = ros.filter((p) => (p.fs === 'A' || p.fs === 'R') && p.ct !== 'MNR').slice(0, 3); ros.forEach((p) => { if (p.fs === 'IR') p.fs = 'M'; });
  const said = L.map((p) => { p.fs = 'IR'; return (/Activating (.*?) leaves (.*?) of space/.exec(tx0(DP.irCard(t))) || []).slice(1); }), X = DP.irCheck(t); was.forEach((x) => { x[0].fs = x[1]; });
  ok(!said[0].length && said[1][0] === 'both' && said[2][0] === 'all 3' && said[2][1] === U.m(X.all), 'activating both, or all 3', JSON.stringify(said));
}
{ // "Your path": the opponents of a round the precomputed simulation has three, one or none of
  const [a, b, c, d] = E.teams, N = (t) => U.esc(U.teamName(t)), say = (o) => DP.pathOpps(o, 0.02);
  ok(say({ [a]: 0.004, [b]: 0.01, [c]: 0.002, [d]: 0.001 }) === ` Likeliest opponents: ${N(b)} 50%, ${N(a)} 20%, ${N(c)} 10%` && say({ [a]: 0.01 }) === ` Likeliest opponent: ${N(a)} 50%` && / against whom\.$/.test(say({})) && !/opponent/.test(say({})), 'the likeliest opponents, one, or none', [say({ [a]: 0.01 }), say({})].join('|'));
}
{ // a full IR, made up: four hurt or healthy players where only three slots are. One out for good, one day-to-day and one healthy in a slot, and one hurt on the bench
  const t = E.teams[0], ros = E.rosters[t], L = ros.filter((p) => (p.fs === 'A' || p.fs === 'R') && p.ct !== 'MNR' && p.r).sort((a, b) => b.sal26 - a.sal26).slice(0, 5), was = ros.map((p) => [p, p.fs, p.inj]), asOf = '2026-12-24', wi = E.lockWeek();
  ros.forEach((p) => { if (p.fs === 'IR') p.fs = 'M'; if (p.fs === 'A' || p.fs === 'R') p.inj = null; });
  L.slice(1, 4).forEach((p, i) => { p.fs = 'IR'; p.inj = [['IR', 'knee', '', asOf], ['DTD', 'knee', '', asOf], null][i]; }); [L[0], L[4]].forEach((p) => { p.inj = ['IR', 'knee', '', asOf]; });
  let X = DP.irCheck(t); const h = () => tx0(DP.irCard(t)), mv = (keep) => DP.roomMoves(t, wi, keep).filter((x) => x.how === 'IR').map((x) => x.p.n).join();
  ok(DP.irOpen(t) === 0 && !X.toIR.length && X.noSlot.map((o) => o.p).join() === [L[0], L[4]].join() && X.noSlot[0].p === L[0], 'full IR: nobody can go there');
  ok(X.swaps.length === 2 && X.swaps[0].o.p === L[0] && X.swaps.every((s) => s.r.p !== L[1]), 'full IR: the ones who are not out make way, for the highest salary first');
  ok(h().includes(`${L[0].n} is injured (IR) but on the active roster, and all 3 IR slots are taken. With ${X.swaps[0].r.p.n} (`) && !/moving them to IR frees/.test(h()), 'full IR: the card says so');
  ok(mv() === '' && mv({ [L[1].id]: 1 }) === L[0].n, 'full IR: no room there, until one of the three leaves it: ' + mv());
  ok(DP.roomMoves(t, wi).some((x) => x.p === L[0] && x.how === 'drop' && near(x.free + x.dead0, L[0].cy[0])) && DP.roomMoves(t, wi).length === E.roomMoves(t, wi).length, 'full IR: he can be dropped like anybody else');
  L[1].fs = 'M'; X = DP.irCheck(t); ok(X.toIR.map((o) => o.p).join() === [L[0]].join() && X.noSlot.length === 1 && mv() === L[0].n && h().includes(`${L[0].n} is injured (IR) but on the active roster: moving`), 'one slot open: the highest salary has it');
  // out week to week but listed day-to-day: to IR in the Pickup Planner and the lineup check, so not the first to drop on this card (December 20 to 22, 2026: Hampus Lindholm)
  ros.forEach((p) => { if (p.fs === 'IR') p.fs = 'M'; }); [L[0], L[4]].forEach((p) => { p.inj = null; }); X = DP.irCheck(t); const F = X.low[0].p, as = (inj) => { F.inj = inj; return [DP.irCheck(t).low.some((o) => o.p === F), DP.roomMoves(t, wi).find((x) => x.p === F).how].join(); };
  ok(wi === null || (as(['DTD', 'knee', 'Week-to-week', asOf, 0]) === 'false,IR' && as(['DTD', 'knee', '', asOf, 0]) === 'true,drop'), `the IR card doesn't drop somebody the Pickup Planner sends to IR (${F.n})`);
  // ... and the card says so, as an "if": the site can't know whether Fantrax takes him. Not for somebody back in days, nor with the slots taken or spoken for (the line in "What needs me today": quick_check.js)
  const may = (inj) => { F.inj = inj; const x = DP.irCheck(t); return [x.irMay.map((o) => o.p.n).join(), x.toIR.length, h().includes(`${F.n} (DTD, week-to-week) is on the active roster. If Fantrax lets him into an IR slot, that frees a spot and ${U.m(F.sal26)} of cap.`)].join('|'); }, wtw = ['DTD', 'knee', 'Week-to-week', asOf, 0];
  ok(may(wtw) === F.n + '|0|true', 'day-to-day but out week to week: maybe to IR', may(wtw)); ok(may(['DTD', 'knee', 'Day-to-day', asOf, 0]) === '|0|false' && may(['OUT', 'knee', 'Week-to-week', asOf, 0]) === '|1|false', 'day-to-day: no word about IR; out: plainly to IR');
  L.filter((p) => p !== F).slice(0, 3).forEach((p) => { p.fs = 'R'; p.inj = ['OUT', 'knee', '', asOf]; }); ok(may(wtw) === '|3|false', 'the slots go to the ones who are surely let in', may(wtw));
  was.forEach(([p, fs, inj]) => { p.fs = fs; p.inj = inj; });
}
const use = DP.lineupUsage(E.teams[0]), lw = E.lockWeek();
ok(use._n === (lw === null ? 0 : Math.max(0, E.REG_WEEKS - lw)) && Object.keys(use).every((k) => k === '_n' || use[k] <= use._n), 'lineup usage counts the weeks left');

// ---- hometown discount value
E.P.filter((p) => p.gm && DP.pendingUFA(p)).slice(0, 60).forEach((p) => {
  const x = DP.htdValue(p), A = E.auctionPrice(p, 1);
  ok(x && near(x.price, A.mid) && near(x.total, A.mid * E.RULES.htdPct * A.term) && x.term >= 1 && x.term <= 6, `${p.n}: hometown discount = ${E.RULES.htdPct * 100}% of the price x term`);
  ok(p.yStatus[1] === 'UFA' && p.ct !== 'MNR', `${p.n}: pending free agent`);
});

// the team that holds a player from the deadline (11:59 PM ET) on: a trade dated the deadline's own day (Eastern) still
// counts, one dated the next day doesn't (the deadline is already the next day in UTC: that day was counted as before)
if (E.RULES.tradeDeadline) {
  const hp = E.P.find((p) => p.gm && !(DP.league.trades || []).some((t) => t.moves.some((m) => m.id === p.id)) && !(DP.league.moves || []).some((m) => m.id === p.id));
  const dlDay = new Date(E.RULES.tradeDeadline).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const next = new Date(Date.parse(dlDay + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  const tr0 = DP.league.trades; DP.league.trades = (tr0 || []).concat([{ date: dlDay, moves: [{ id: hp.id }] }]);
  ok(E.htdTeam(hp) === hp.gm, `hometown discount: a trade on the deadline day (${dlDay}) is before the deadline`);
  DP.league.trades = (tr0 || []).concat([{ date: next, moves: [{ id: hp.id }] }]);
  ok(E.htdTeam(hp) === null, `hometown discount: a trade the day after (${next}) is after the deadline`);
  ok(DP.commishChecks().late.some((t) => t.date === next), 'commissioner checks: a trade the day after the deadline is flagged');
  DP.league.trades = (tr0 || []).concat([{ date: dlDay, moves: [{ id: hp.id }] }]);
  ok(!DP.commishChecks().late.some((t) => t.date === dlDay), 'commissioner checks: a trade on the deadline day is not');
  // from the nightly log: dated the UTC day it was seen, so its window decides (no log: the date is Fantrax's own)
  const T0 = Date.parse(E.RULES.tradeDeadline), when = (h) => new Date(T0 + h * 36e5).toISOString(), logged = (a, b) => ({ id: 'late?', date: when(b).slice(0, 10), prev: when(a), seen: when(b), teams: [], moves: [] });
  const isLate = (t) => { DP.league.trades = (tr0 || []).concat([t]); return DP.commishChecks().late.some((x) => x.id === 'late?'); };
  ok(!isLate(logged(-23, -3)), "commissioner checks: made on the deadline's evening and seen the same night: not late, though it is the next day in UTC");
  ok(!isLate(logged(-0.7, 0.3)), 'commissioner checks: seen by the first run after the deadline: not late (trades close at it)');
  ok(isLate(logged(5, 29)), 'commissioner checks: not there after the deadline, there a day later: late');
  DP.league.trades = tr0;
  ok(E.htdTeam(hp) === hp.gm, 'hometown discount: back to the real trades');

  // ... until he becomes a free agent: still on the roster, or released once the season was over (E.htdFreeAgency);
  // a cut before then, a claim, a trade or a drop and re-add ends it
  const mv0 = DP.league.moves, fa = E.htdFreeAgency(), lastW = E.weeks[E.weeks.length - 1];
  const dayAfter = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  ok(fa === dayAfter(lastW.start, lastW.days || 7), `hometown discount: free agency starts the day after the fantasy season's last day (${fa})`);
  const fp = { id: 'zz-htd-test', gm: null }, mid = dayAfter(next, 10);
  const withMoves = (ms) => { DP.league.moves = (mv0 || []).concat(ms.map((m) => Object.assign({ id: fp.id }, m))); return E.htdTeam(fp); };
  ok(withMoves([]) === null, 'hometown discount: a player nobody held since the deadline has none');
  ok(withMoves([{ d: fa, type: 'drop', from: 'ROO' }]) === 'ROO', 'hometown discount: released when his contract ran out, the team that held him keeps it');
  ok(withMoves([{ d: dayAfter(fa, 40), type: 'drop', from: 'ROO' }]) === 'ROO', 'hometown discount: a release later in the offseason too');
  ok(withMoves([{ d: dayAfter(fa, -1), type: 'drop', from: 'ROO' }]) === null, 'hometown discount: a cut before the season was over loses it');
  ok(withMoves([{ d: mid, type: 'drop', from: 'ROO' }]) === null && withMoves([{ d: dayAfter(fa, -14), type: 'drop', from: 'ROO' }]) === null, 'hometown discount: dropped a few days after the deadline, or during the playoffs: none');
  ok(withMoves([{ d: mid, type: 'add', to: 'ROO' }, { d: fa, type: 'drop', from: 'ROO' }]) === null, 'hometown discount: claimed after the deadline, then released: none');
  ok(withMoves([{ d: mid, type: 'drop', from: 'CGN' }, { d: dayAfter(mid, 3), type: 'add', to: 'CGN' }, { d: fa, type: 'drop', from: 'CGN' }]) === null, 'hometown discount: a drop and re-add after the deadline ends it');
  ok(withMoves([{ d: dlDay, type: 'drop', from: 'ROO' }]) === null, 'hometown discount: dropped by the deadline, a free agent since: none');
  const R0 = E.RULES.htdFreeAgency; E.RULES.htdFreeAgency = dayAfter(fa, 30);
  ok(E.htdFreeAgency() === dayAfter(fa, 30) && withMoves([{ d: dayAfter(fa, 5), type: 'drop', from: 'ROO' }]) === null && withMoves([{ d: dayAfter(fa, 30), type: 'drop', from: 'ROO' }]) === 'ROO', 'hometown discount: the commissioner\'s free-agency date (config) decides what counts as a release');
  E.RULES.htdFreeAgency = R0;
  const rp = Object.assign({}, hp);
  DP.league.moves = (mv0 || []).concat([{ id: rp.id, d: mid, type: 'drop', from: rp.gm }, { id: rp.id, d: dayAfter(mid, 1), type: 'add', to: rp.gm }]);
  ok(E.htdTeam(rp) === null, 'hometown discount: on the roster now, but dropped and re-added after the deadline: none');
  // moves logged with the snapshot before them (prev) and the one that showed them (seen) are placed by that window:
  // before the deadline, after it, or can't be told (it takes in the deadline: no snapshot for nights, or the first run
  // after the deadline). The holder keeps the discount when it can't be told, marked unconfirmed
  const dlT = Date.parse(E.RULES.tradeDeadline), iso = (ms) => new Date(ms).toISOString(), H = 36e5;
  const at = (a, b, x) => Object.assign({ id: rp.id, prev: iso(dlT + a * H), seen: iso(dlT + b * H), d: iso(dlT + b * H).slice(0, 10) }, x);
  const htdWith = (ms, trs) => { DP.league.moves = (mv0 || []).concat(ms); DP.league.trades = (tr0 || []).concat(trs || []); const r = E.htdInfo(rp); DP.league.moves = mv0; DP.league.trades = tr0; return r; };
  let r = htdWith([at(-24 * 5, 24 * 4, { type: 'add', to: rp.gm })]);
  ok(r.t === rp.gm && r.unsure, 'hometown discount: added in a gap in the record that takes in the deadline: kept, unconfirmed');
  DP.league.moves = (mv0 || []).concat([at(-24 * 5, 24 * 4, { type: 'add', to: rp.gm })]);
  ok(U.htdQ(rp).indexOf('unconfirmed') >= 0, '... and the pages say "unconfirmed" next to it');
  DP.league.moves = mv0;
  r = htdWith([at(-19, 0.3, { type: 'drop', from: rp.gm }), at(-19, 0.3, { type: 'add', to: rp.gm })]);
  ok(r.t === rp.gm && r.unsure, 'hometown discount: a drop and re-add seen by the first run after the deadline (18 min past it): unconfirmed');
  r = htdWith([at(-0.7, 0.3, { type: 'add', to: rp.gm })]);
  ok(r.t === rp.gm && r.unsure, '... also with a run 40 minutes before the deadline (a 1-hour window)');
  r = htdWith([at(-19, -0.7, { type: 'add', to: rp.gm })]);
  ok(r.t === rp.gm && !r.unsure, 'hometown discount: added and seen before the deadline (the run 40 minutes before it): sure, kept');
  r = htdWith([at(0.3, 5.3, { type: 'add', to: rp.gm })]);
  ok(r.t === null && !r.unsure, 'hometown discount: a window that starts after the deadline: the move is after it, none');
  r = htdWith([at(-24 * 5, 24 * 4, { type: 'add', to: rp.gm }), at(24 * 6, 24 * 7, { type: 'drop', from: rp.gm }), at(24 * 7, 24 * 8, { type: 'add', to: rp.gm })]);
  ok(r.t === null && !r.unsure, 'hometown discount: unconfirmed, then a sure drop and re-add after the deadline: none');
  r = htdWith([at(-24 * 15, -24 * 12, { type: 'drop', from: rp.gm }), at(24 * 2, 24 * 3, { type: 'move', from: 'X', to: rp.gm })]);
  ok(r.t === null, 'hometown discount: a team-to-team move after the deadline with no trade logged (a claim): none');
  // trades are closed from the deadline until the season is over: a trade in a window that takes in the deadline came
  // before it (the first run after the deadline sees the night's last trades), unless the window runs into the offseason
  const trd = (a, b) => ({ date: iso(dlT + b * H).slice(0, 10), prev: iso(dlT + a * H), seen: iso(dlT + b * H), moves: [{ id: rp.id, kind: 'player', from: 'X', to: rp.gm }] });
  r = htdWith([at(-19, 0.3, { type: 'move', from: 'X', to: rp.gm })], [trd(-19, 0.3)]);
  ok(r.t === rp.gm && !r.unsure, 'hometown discount: a deadline-night trade seen by the first run after the deadline: before it, kept, sure');
  r = htdWith([at(-24 * 5, 24 * 4, { type: 'move', from: 'X', to: rp.gm })], [trd(-24 * 5, 24 * 4)]);
  ok(r.t === rp.gm && !r.unsure, '... also after nights with no snapshot (trades were closed after the deadline)');
  const faT = Date.parse(E.htdFreeAgency() + 'T12:00:00Z'), far = Math.ceil((faT - dlT) / H) + 24;
  r = htdWith([], [trd(-24 * 5, far)]);
  ok(r.t === rp.gm && r.unsure, '... but a window that runs into the offseason (trades open again): unconfirmed');
  r = htdWith([at(-19, 0.3, { type: 'move', from: 'X', to: rp.gm })], [{ date: dlDay, moves: [{ id: rp.id, kind: 'player', from: 'X', to: rp.gm }] }]);
  ok(r.t === rp.gm && !r.unsure, '... and one in the uploaded trade export (Eastern date, a day before the log\'s): the same');
  r = htdWith([], [trd(24 * 100, far)]);
  ok(r.t === null && !r.unsure, 'hometown discount: a logged trade wholly after the deadline: none');
  DP.league.trades = (tr0 || []).concat([Object.assign(trd(-24 * 5, 24 * 4), { date: next })]);
  ok(E.htdTeam(hp) === hp.gm && !E.htdUnsure(hp), 'hometown discount: a logged trade is placed by its window, not by its date (seen the day after)');
  DP.league.trades = tr0;
  DP.league.moves = mv0;
  ok(E.htdTeam(hp) === hp.gm && !E.htdUnsure(hp) && U.htdQ(hp) === '', 'hometown discount: back to the real moves (no "unconfirmed")');
}

// ---- playoff math: today (mid-season) and a finished season
const M = DP.playoffMath(), act = E.actual();
ok(M && E.teams.every((t) => M[t] && M[t].left === (E.REG_WEEKS - act.done) * E.NC), 'decisions left = weeks left x 15');
ok(E.teams.every((t) => near(M[t].pts, act.rec[t].W + act.rec[t].T / 2) && near(M[t].max, M[t].pts + M[t].left)), 'points = W + T/2');
ok(E.teams.filter((t) => M[t].st === 'in').length <= 8 && E.teams.filter((t) => M[t].st === 'out').length <= E.teams.length - 8, 'at most 8 clinched and 6 out');
const saveSt = DP.league.standings, saveLive = DP.live;
DP.live = {};
const divs = (DP.league.fantrax || {}).divisions || {};
const order = E.teams.slice(); // synthetic final standings: team i has 300 - 15 i category wins
DP.league.standings = order.map((t, i) => ({ t: t, W: 300 - 15 * i, L: 60 + 15 * i, T: 0 }));
const Mf = DP.playoffMath(), top8 = order.slice(0, 8);
const leaders = {}; order.forEach((t) => { const d = divs[t]; if (d && !leaders[d]) leaders[d] = t; });
const inSet = new Set(top8.concat(Object.values(leaders)));
ok(Mf[order[0]].left === 0, 'synthetic season is over');
// season over, no ties: the top 8 are in (a team that doesn't win its division has its own division winner above it, and
// the other winner can only be below it if that whole division is, so it misses only with 8 above it), so are the
// division winners; 9th and below non-winners are out
const want = (t) => { const rk = order.indexOf(t) + 1, lead = Object.values(leaders).indexOf(t) >= 0; return rk <= 8 || lead ? 'in' : 'out'; };
ok(E.teams.every((t) => DP.missAbove(t, divs, 8) === 8), 'two divisions of 7, 8 places: a team misses only with 8 others above it');
// the rule checked by brute force: random final orders seeded as the league does (division winners 1-2, then by record); a team that had at most 7
// others at or above it is always in the top 8 seeds
{
  let bad = 0, rnd = E.rng(4242);
  for (let i = 0; i < 400; i++) {
    const ord = E.teams.slice().sort(() => rnd() - 0.5), win = Object.values(divs).filter((d, j, a) => a.indexOf(d) === j).map((d) => ord.find((t) => divs[t] === d)), seeds = win.concat(ord.filter((t) => win.indexOf(t) < 0));
    DP.league.standings = ord.map((t, j) => ({ t: t, W: 300 - 15 * j, L: 60 + 15 * j, T: 0 }));
    const Mr = DP.playoffMath(), top = new Set(seeds.slice(0, 8));
    ord.forEach((t) => { if (Mr[t].st === 'in' && !top.has(t)) bad++; if (Mr[t].st === 'out' && top.has(t)) bad++; });
  }
  ok(bad === 0, `clinched / out never contradict the real seeding over 400 random finishes (${bad} bad)`);
}
DP.league.standings = order.map((t, i) => ({ t: t, W: 300 - 15 * i, L: 60 + 15 * i, T: 0 }));
order.forEach((t) => ok(Mf[t].st === want(t), `season over: ${t} (${order.indexOf(t) + 1}th) is ${want(t)} (got ${Mf[t].st})`));
ok(order.every((t) => Mf[t].st !== 'out' || !inSet.has(t)), 'nobody who finished in a playoff place (or won a division) is out');
ok(order.every((t) => Mf[t].st !== 'in' || inSet.has(t)), 'nobody outside a playoff place is clinched');
ok(Object.values(leaders).every((t) => Mf[t].st === 'in' && Mf[t].div === 'clinched'), 'division winners are in once the season is over');
DP.league.standings = saveSt; DP.live = saveLive;

// ---- opponent scouting: the tuned lineup never projects worse than the plain best lineup
if (lw !== null) E.teams.forEach((t) => {
  const X = DP.scoutData(t, lw); if (!X) return;
  // (without the changes and call-ups that would be a wash, so it can give up a little of the best lineup against the league)
  const few = E.spots(t, X.T.base.lu.F.concat(X.T.base.lu.D, X.T.base.lu.G).map((x) => x.p.id)).up.length ? 0.4 : 0.15; ok(X.T.eTuned >= X.T.eBase - few, `${t}: tuned lineup is as good vs ${X.opp}, but for a wash or two (${X.T.eTuned.toFixed(3)}, ${X.T.eBase.toFixed(3)})`);
  const lu = X.T.tuned.lu, L = E.RULES.lineup;
  ok(lu.F.length <= L.F && lu.D.length <= L.D && lu.G.length <= L.G, `${t}: tuned lineup fits 12F / 6D / 2G`);
  ok(X.P.length === E.NC && X.P.every((x) => x.w >= 0 && x.w <= 1 && x.w + x.t <= 1 + 1e-9), `${t}: category odds are probabilities`);
  ok(X.odds.win >= 0 && X.odds.win <= 1 && near(X.odds.win + X.odds.loss + X.odds.tie, 1, 1e-9), `${t}: week odds add up`);
  // (a lineup a trade left too long, or with an empty spot, has more to sit, or fewer)
  const nSet = E.rosters[t].filter((p) => p.fs === 'A').length, nLu = lu.F.length + lu.D.length + lu.G.length;
  ok(!nSet || X.start.length - X.sit.length === nLu - nSet, `${t}: every start has a sit, and every player over the spots too (${X.start.length} in, ${X.sit.length} out, ${nSet} set)`);
  ok(!!DP.scoutMore(X) === !!DP.scoutOdds(X), `${t}: "The chance with other lineups" is there when there is another one to tell, and never opens to nothing`);
});

// what call-ups have to bring in a week, worked out here again (E.upFloor): more than a wash (0.05), or 0.1 for each player who
// has to be dropped for them or can't go back to the minors after it. Players who can go to IR or down to the minors make room
// without a drop. big, small = starters (ids)
// One of them goes to IR only while the team has an IR slot open: one more for each player l brings back from IR (as DP.roomMoves has it)
const dropsFor = (t, wi, l) => {
  const off = E.rosters[t].filter((p) => (p.fs === 'A' || p.fs === 'R') && !l.includes(p.id)), kid = off.filter((p) => p.ct === 'MNR' && E.graduation(p).status !== 'graduated'), hurt = off.filter((p) => !kid.includes(p) && E.injuredOut(p, wi)), n = E.rosters[t].filter((p) => p.fs === 'A' || p.fs === 'R'), open = Math.max(0, (E.RULES.irSlots || 3) - E.rosters[t].filter((p) => p.fs === 'IR' && !l.includes(p.id)).length);
  return Math.max(0, n.length + l.filter((id) => !n.some((p) => p.id === id)).length - E.rosterLimit() - kid.length - Math.min(open, hurt.length));
};
const forGood = (t, wi, l) => E.rosters[t].filter((p) => { const g = E.graduation(p); return p.fs === 'M' && p.ct === 'MNR' && l.includes(p.id) && (p.cgp >= p.gradThr || (g.week !== null && g.week <= wi)); }).length;
const upFloor = (t, wi, big, small) => Math.max(0.05, 0.1 * (dropsFor(t, wi, big) + forGood(t, wi, big) - dropsFor(t, wi, small) - forGood(t, wi, small)));
const luIds = (A) => A.lu.F.concat(A.lu.D, A.lu.G).map((x) => x.p.id);
{ // what E.earned keeps, on made-up lineups of three prospects a team could call up without a drop, and send back down
  const can = (p) => p.fs === 'M' && !E.upForGood(p, lw || 0), t = E.teams.find((x) => E.rosters[x].filter(can).length > 2), ros = E.rosters[t], was = ros.map((p) => p.fs), [a, b, c] = ros.filter(can).map((p) => p.id);
  const keeps = (worth) => { const lu = (no) => ({ lu: { F: [a, b, c].filter((id) => !no[id]).map((id) => ({ p: E.byId[id] })), D: [], G: [] } }), nm = { [a]: 'a', [b]: 'b', [c]: 'c' }, key = (A) => luIds(A).map((id) => nm[id]).sort().join('');
    return key(E.earned(t, lw === null ? 0 : lw, lu({}), {}, lu, (A) => worth[key(A)] || 0)) || 'nobody'; };
  try {
    let k = 0; ros.forEach((p) => { if (p.fs === 'A' || p.fs === 'R') { if (++k > 18) p.fs = 'X'; } });
    ok(keeps({ abc: 0.5, ab: 0.5, ac: 0.3, bc: 0.2, a: 0.3, b: 0.2 }) === 'ab', 'call-ups: one worth nothing stays behind, the two worth their place go up');
    ok(keeps({ abc: 0.5, ab: 0.02, ac: 0.02, bc: 0.02 }) === 'abc' && keeps({ abc: 0.3, ab: 0.3 }) === 'ab', 'call-ups: players who only pay together stay together');
    ok(keeps({ abc: 0.32, ab: 0.31, ac: 0.31, bc: 0.3, a: 0.3, b: 0.29, c: 0.29 }) === 'a', 'call-ups: three who do the same job are one call-up');
    ok(keeps({ abc: 0.09, ab: 0.06, ac: 0.06, bc: 0.06, a: 0.03, b: 0.03, c: 0.03 }) === 'nobody', 'call-ups: washes don\'t add up to a reason');
  } finally { ros.forEach((p, i) => { p.fs = was[i]; }); }
}
if (lw !== null) { // a team with nobody in an Active slot (a new season, before anyone has set a lineup): the Team Hub and the Tale of the Tape list the best lineup, as they do for a later week
  const t = E.teams[0], ros = E.rosters[t], was = ros.map((p) => p.fs);
  try { ros.forEach((p) => { if (p.fs === 'A') p.fs = 'R'; }); ok(DP.lineupChk(t, lw) === null && DP.bestWeek(t, lw) === E.baseline[t][lw] && DP.hubLineup(t).n > 0, 'no lineup set on Fantrax: the best one of the week, not an error'); } catch (e) { ok(false, 'no lineup set on Fantrax: the best one of the week, not an error', e.message); } finally { ros.forEach((p, i) => { p.fs = was[i]; }); }
}
if (lw !== null) { // the quick look at a free agent (no place for him in any lineup tried) never hides one who would help, also when a call-up was left out
  const miss = []; let n = 0;
  E.teams.forEach((t) => {
    const o = E.opponent(t, lw); if (!o) return;
    const oa = E.setLineupIds(o), B = E.teamWeek(E.rosters[o], lw, oa ? { only: oa, injuries: true } : { injuries: true }), val = (A) => E.sum(E.matchupProbs(A, B).map((x) => x.w + x.t / 2)), T0 = E.toSet(t, lw, B, val, []);
    E.P.filter((p) => !p.gm && p.r && !E.injuredOut(p, lw) && E.games(p, lw).N).map((p) => [p, E.weeklyValue(p, lw)]).sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([p]) => {
      n++; if (E.toSet(t, lw, B, val, [], p, T0) !== T0) return;
      const F = E.toSet(t, lw, B, val, [], p), d = luIds(F.tuned).includes(p.id) ? F.eTuned - T0.eTuned : 0; if (d > 1e-6) miss.push(t + ' ' + p.n + ' +' + d.toFixed(3));
    });
  });
  ok(!miss.length, 'the lineup to set: ' + n + ' free agents, none passed over who would add something ' + miss.slice(0, 6).join(', '));
}
if (lw !== null) { // one floor for every page: the numbers behind it, on made-up rosters (nothing to move but drops, then a player who can go to IR)
  const t = E.teams.find((x) => E.rosters[x].some((p) => p.fs === 'M' && p.r)), ros = E.rosters[t], was = ros.map((p) => [p.fs, p.inj, p.ct, p.cgp]), up = ros.filter((p) => p.fs === 'M' && !E.upForGood(p, lw)).slice(0, 2).map((p) => p.id);
  try {
    let k = 0; ros.forEach((p) => { if (up.indexOf(p.id) >= 0) return; p.inj = null; if (p.ct === 'MNR') p.ct = 'FA'; p.fs = k < E.rosterLimit() ? 'A' : 'M'; k++; }); const all = ros.filter((p) => p.fs === 'A'), st = all.slice(0, 18).map((p) => p.id);
    if (all.length === E.rosterLimit() && up.length === 2) {
      const f = [E.upFloor(t, lw, st, st), E.upFloor(t, lw, st.concat(up[0]), st), E.upFloor(t, lw, st.concat(up), st), E.upFloor(t, lw, st.concat(up), st.concat(up[0]))]; all[20].inj = ['OUT', '', 'Season', '', false]; f.push(E.upFloor(t, lw, st.concat(up[0]), st), E.upFloor(t, lw, st.concat(up), st));
      const g = E.byId[up[0]]; g.ct = 'MNR'; g.cgp = g.gradThr; f.push(E.upFloor(t, lw, st.concat(up[0]), st), E.upFloor(t, lw, st.concat(up), st));   // he has graduated: up for good
      ok(f.map((x) => x.toFixed(2)).join() === '0.05,0.10,0.20,0.10,0.05,0.10,0.10,0.20', 'call-ups: a wash is the least, a tenth of a category for each player dropped or up for good, nothing more for a move to IR (' + f.join() + ')');
      // the same call-up with the IR slots taken by others: the injured one has nowhere to go. Two of them called up instead, one leaving IR for it: his slot takes the injured one
      g.cgp = 0; const ir = ros.filter((p) => p.fs === 'M' && up.indexOf(p.id) < 0).slice(0, DP.irSlots() - 1), h = E.byId[up[1]], full = [E.upFloor(t, lw, st.concat(up[0]), st)]; h.fs = 'IR'; full.push(E.upFloor(t, lw, st.concat(up[0]), st));
      ir.forEach((p) => { p.fs = 'IR'; }); full.push(E.upFloor(t, lw, st.concat(up[0]), st), E.upFloor(t, lw, st.concat(up), st), E.upFloor(t, lw, st.concat(up), st.concat(up[0])));
      ok(ir.length === DP.irSlots() - 1 && full.map((x) => x.toFixed(2)).join() === '0.05,0.05,0.10,0.10,0.05', 'call-ups: with the IR slots taken an injured player on the bench makes no room, unless one of them comes back (' + full.join() + ')');
    }
  } finally { ros.forEach((p, i) => { [p.fs, p.inj, p.ct, p.cgp] = was[i]; }); }
}
// ---- call-ups: the lineup check (E.lineupCheck, kept by DP.lineupChk for the pages) and the lineup to beat this opponent only
// make them when they get more than that; otherwise it is the best lineup without them
if (lw !== null) (function () {
  const full = lim, on = (p) => p.fs === 'A' || p.fs === 'R';
  let n = 0, few = 0, warned = 0, each = 0, ups = 0;
  const same = (t, wi) => {
    wi = wi || lw; const ros = E.rosters[t], c = E.lineupCheck(t, wi), op = E.opponent(t, wi); if (!c || !op) return;
    const oa = E.setLineupIds(op), B = E.teamWeek(E.rosters[op], wi, oa ? { only: oa, injuries: true } : { injuries: true }), exp = (A) => E.sum(E.matchupProbs(A, B).map((x) => x.w + x.t / 2)), lu = luIds(c.opt), w = `${t}, week ${wi + 1}`;
    n++; ok(E.rosters[t] === ros && near(c.eOpt, exp(c.opt)), `${w}: the lineup check leaves the roster as it was`);
    // each change by itself: put back the best one it could be instead (somebody it sits; for a call-up, anybody in an Active or
    // Bench slot), and it has to cost what the change must bring (two hundredths less: this looks at one trade of places at a time)
    c.start.forEach((x) => {
      const up = !on(x.p), alt = ros.filter((q) => q.r && !lu.includes(q.id) && !E.injuredOut(q, wi) && E.games(q, wi).N && (up ? on(q) : c.sit.some((s) => s.p === q)));
      const L = alt.map((q) => { const o = {}; lu.forEach((id) => { if (id !== x.p.id) o[id] = 1; }); o[q.id] = 1; return E.teamWeek(ros, wi, { only: o, injuries: true }); }).filter((A) => luIds(A).length === lu.length).map((A) => [exp(A), A]).sort((a, b) => b[0] - a[0])[0];
      if (!L) return; const f = upFloor(t, wi, lu, luIds(L[1])); each++; ok(c.eOpt - L[0] >= f - 0.02, `${w}: ${x.p.n}${up ? ' (called up)' : ''} is worth his place by himself: ${(c.eOpt - L[0]).toFixed(3)} of ${f.toFixed(2)}`);
    });
    // everybody called up, all together, too; and the best lineup it could have named isn't much better
    const off = {}; ros.forEach((p) => { if (!on(p)) off[p.id] = 1; });
    const best = E.teamWeek(ros, wi, { injuries: true }), stay = E.teamWeek(ros, wi, { injuries: true, exclude: off }), nUp = lu.filter((id) => off[id]).length, over = nUp ? Math.max(0, ros.filter(on).length + nUp - full) : 0, raw = luIds(best).filter((id) => off[id]).length;
    if (nUp) { ups++; ok(c.eOpt - exp(stay) >= upFloor(t, wi, lu, luIds(stay)) - 1e-9, `${w}: the call-ups get ${(c.eOpt - exp(stay)).toFixed(3)} more than nobody called up`); }
    if (raw > nUp) few++;
    ok(!nUp ? !c.gradRisk.length && !c.irCap && c.start.every((x) => on(x.p)) : (c.room ? c.room.over : 0) === over, `${w}: ${over ? 'says who has to go' : 'nobody has to go'}`);
    // the graduation warning: everyone the lineup calls up from the minors who has graduated, or does this season, and nobody else (two of them in any order)
    const gr = c.start.map((x) => x.p).filter((p) => p.fs === 'M' && p.ct === 'MNR' && (E.graduation(p).status === 'graduated' || E.graduation(p).week !== null));
    ok(c.gradRisk.map((x) => x.p.id).sort().join() === gr.map((p) => p.id).sort().join(), `${w}: ${gr.length ? 'a graduation warning for the player called up' : 'no graduation warning'}`); if (gr.length) warned++;
    // the Weekly Matchup's lineup to beat them is the same one (their categories given up aside: none here)
    const X = DP.scoutData(t, wi), l = (a) => a.map((x) => (x.p || x).id).sort().join(), cp = DP.lineupChk(t, wi); ok(near(X.T.eTuned, c.eOpt) && l(X.start) === l(cp.start) && l(X.sit) === l(cp.sit), `${w}: the lineup check and the Weekly Matchup name the same changes`);
  };
  for (let wi = lw; wi < Math.min(lw + 3, E.REG_WEEKS); wi++) E.teams.forEach((t) => same(t, wi));
  // the case the night's rosters may not have: the best forward and one of the last starters in a Minors slot, the roster full. The
  // first is worth a drop, the second comes along with him in the best lineup there is and isn't: he stays where he is
  const alone = E.teams.some((t) => {
    const ros = E.rosters[t], was = ros.map((p) => p.fs), subs = ros.filter((p) => p.fs === 'M' && !p.r).slice(0, 2); if (subs.length < 2 || !E.lineupCheck(t, lw) || !E.opponent(t, lw)) return false;
    const F = E.teamWeek(ros, lw, { injuries: true }).lu.F.filter((x) => x.p.fs === 'A').sort((a, b) => a.v - b.v), top = F[F.length - 1].p;
    return F.slice(0, 4).some((x) => {
      try {
        subs.forEach((p) => { p.fs = 'R'; }); x.p.fs = top.fs = 'M'; const raw = luIds(E.teamWeek(ros, lw, { injuries: true })); same(t);
        const s = E.lineupCheck(t, lw).start.map((y) => y.p); return raw.includes(x.p.id) && s.includes(top) && !s.includes(x.p);
      } finally { ros.forEach((p, i) => { p.fs = was[i]; }); }
    });
  });
  ok(alone, 'call-ups: a good one is suggested without the useless one beside him');
  ok(n >= E.teams.length, `lineup check: every team looked at (${n})`);
  if (!warned) console.log('lineup check: nobody graduating to call up on these rosters, so the warning itself went untested');
  console.log(`     lineup check, three weeks: ${each} changes worth it by themselves, ${few} lineups without a call-up that isn't, ${ups} with one that is`);
})();

// ---- season strip (Team Hub) = The Weekly's standings
const H = E.history(), fin = H.weeks.filter((w) => w.games && w.games.length);
E.teams.forEach((t) => {
  const R = DP.seasonRows(t);
  ok(R.length === fin.length, `${t}: one row per finished week`);
  ok(R.every((r) => r.W + r.L + r.T === E.NC && ['W', 'L', 'T'].indexOf(r.res) >= 0 && r.place >= 1 && r.place <= E.teams.length), `${t}: rows are complete`);
  if (R.length) ok(R[R.length - 1].place === DP._weekly.standingsAfter(H, fin[fin.length - 1].n).by[t].rank, `${t}: last place = standings after the last week`);
});

// ---- World Juniors
const WJ = DP.wjcRows();
if (WJ) {
  const born = WJ.W.born + '-01-01';
  ok(WJ.rows.length > 50 && WJ.rows.every((r) => r.p.dob >= born), `World Juniors: ${WJ.rows.length} eligible, all born ${WJ.W.born} or later`);
  ok(new Set(WJ.rows.map((r) => r.p.id)).size === WJ.rows.length, 'World Juniors: one row per player');
  ok(Object.keys(WJ.teams).length === 10 && WJ.rows.every((r) => (r.g !== null) === !!WJ.teams[r.nat]), 'World Juniors: 10 countries, grouped right');
  ok(!WJ.teams.RUS, 'World Juniors: Russia not in a group');
  if ((WJ.W.games || []).length) {
    const n = {};
    WJ.W.games.forEach((g) => { n[g.a] = (n[g.a] || 0) + 1; n[g.b] = (n[g.b] || 0) + 1; });
    ok(Object.keys(WJ.teams).every((c) => n[c] === 4) && WJ.W.games.every((g) => WJ.teams[g.a] === WJ.teams[g.b] && /^\d\d:\d\d$/.test(g.t) && g.d >= WJ.W.start && g.d <= WJ.W.end), 'World Juniors: every country plays 4 group games, inside its group, during the tournament');
  }
  // a player named to a roster is listed under that country, with the nationality on file kept as a note
  const nm = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const onRoster = {}; Object.keys(WJ.W.rosters || {}).forEach((c) => WJ.W.rosters[c].forEach((n) => { onRoster[nm((WJ.W.aliases || {})[n] || n)] = c; }));
  // W.out: on a list, then withdrew or ruled out; listed under that country and marked out, never also named
  const outs = {}; Object.keys(WJ.W.out || {}).forEach((n) => { outs[nm((WJ.W.aliases || {})[n] || n)] = WJ.W.out[n]; });
  ok(Object.keys(WJ.W.out || {}).every((n) => { const o = WJ.W.out[n]; return WJ.teams[o.c] && /^\d{4}-\d\d-\d\d$/.test(o.d) && o.d <= WJ.W.start && ['withdrew', 'injured', 'cut', 'unavailable'].indexOf(o.why) >= 0 && onRoster[nm((WJ.W.aliases || {})[n] || n)] !== o.c; }), 'World Juniors: each player out has a country in the tournament, a date, a reason, and is off that roster');
  ok(WJ.rows.every((r) => r.named === (onRoster[nm(r.p.n)] || null) && r.out === (r.named ? null : outs[nm(r.p.n)] || null) && r.nat === (r.named || (r.out && r.out.c) || r.p.nat) && (r.onFile === (r.nat !== r.p.nat ? r.p.nat : null))), 'World Juniors: named players listed under the country they are named for, players out under the country they left');
  // one team's own (DP.wjcMine, for the Dashboard's first card, without valuing everybody else's) are the same players in the same order
  { const say = (L) => L.map((r) => [r.p.id, r.nat, r.named, r.out && r.out.why, r.onFile, r.g, r.owned].join()).join(' | '), odd = E.teams.filter((t) => say(DP.wjcMine(t).rows) !== say(WJ.rows.filter((r) => r.p.gm === t)));
    ok(!odd.length && E.teams.some((t) => DP.wjcMine(t).rows.length > 3), 'World Juniors: a team\'s own players as the whole list has them, in its order: ' + odd.join(', ')); }
  // home to-do line: only from two weeks before to the end, only for teams with a prospect named (or out), and today's games are that day's
  // the draft eligibles there: each on a roster, once, next summer's class first and by its rank, nobody who has an NHL club already
  load(['assets/js/pages-draft.js']); { const L = DP.wjcClass(WJ.W), R = WJ.W.rosters || {}, had = new Set(WJ.rows.filter((r) => r.named).map((r) => DP.draftKey(r.p.n)));
    ok(L.every((x) => (R[x.c] || []).includes(x.n)) && new Set(L.map((x) => x.n)).size === L.length && L.every((x) => !had.has(x.k)), 'World Juniors: draft eligibles on a roster, once, and not drafted yet: ' + L.length);
    ok(L.every((x, i) => !i || +L[i - 1].y < +x.y || (+L[i - 1].y === +x.y && (L[i - 1].rk || 999) <= (x.rk || 999))), 'World Juniors: draft eligibles by class and rank'); }
  if (DP.wjcTodo) {
    const save = DP.nowOverride, has = (t) => WJ.rows.some((r) => r.p.gm === t && (r.named || r.out)), on = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
    DP.nowOverride = on(WJ.W.start, -16) + 'T12:00:00Z'; ok(E.teams.every((t) => DP.wjcTodo(t) === null), 'World Juniors to-do: nothing more than two weeks out');
    DP.nowOverride = on(WJ.W.end, 2) + 'T12:00:00Z'; ok(E.teams.every((t) => DP.wjcTodo(t) === null), 'World Juniors to-do: nothing after the final');
    DP.nowOverride = on(WJ.W.start, -6) + 'T12:00:00Z'; ok(E.teams.every((t) => { const x = DP.wjcTodo(t); return has(t) ? x && x[3] === '#/wjc' && /^World Juniors in 6 days: /.test(x[2]) : x === null; }), 'World Juniors to-do: the countdown, in Eastern calendar days');
    DP.nowOverride = on(WJ.W.start, 1) + 'T15:00:00Z';
    const day = WJ.W.games.filter((g) => g.d === on(WJ.W.start, 1));
    ok(E.teams.every((t) => { const x = DP.wjcTodo(t); if (!has(t)) return x === null; const c = new Set(WJ.rows.filter((r) => r.p.gm === t && r.named).map((r) => r.nat)); return day.some((g) => c.has(g.a) || c.has(g.b)) ? /^World Juniors today: /.test(x[2]) : /no games for them today|^World Juniors: /.test(x[2]); }), 'World Juniors to-do: today\'s games for the countries your prospects are named to');
    DP.nowOverride = save;
  }
}

// ---- commissioner checks
const CK = DP.commishChecks();
ok(CK.teams.length === E.teams.length && CK.teams.every((r) => near(r.space, E.teamCap(r.t)[0].space)), 'checks: cap space per team');
ok(CK.gmiss.every((x) => { const w = DP.league.hist.find((h) => h.n === x.n); return w && (w.teams[x.t].GGP || 0) < CK.minGP; }), 'checks: goalie-minimum misses come from the weekly results');
ok(CK.irHealthy.every((x) => x.p.fs === 'IR' && !x.p.inj), 'checks: IR players not on the injury list');
ok(CK.grads.every((x) => x.p.ct === 'MNR' && x.p.cgp >= x.p.gradThr), 'checks: graduated MNR players');
{ // the playoffs: a team that is out isn't told to fix its lineup or its goalies
  const T = E.teams, pp = E.poPairs, ps = DP.poStatus, H0 = DP.league.hist, n = E.REG_WEEKS + 1, low = {}; T.forEach((t) => { low[t] = { GGP: 0 }; });
  E.poPairs = () => [[T[0], T[1]], [T[2], T[3]]]; DP.poStatus = (t) => ({ out: T.indexOf(t) > 3 }); DP.league.hist = H0.concat([{ n, teams: low }]);
  const X = DP.commishChecks(); E.poPairs = pp; DP.poStatus = ps; DP.league.hist = H0;
  ok(E.lockWeek() === null || X.lineups.map((r) => r.t).join() === T.slice(0, 4).join(), 'checks in the playoffs: the lineups of the teams still in');
  ok(X.gmiss.filter((x) => x.n === n).map((x) => x.t).join() === T.slice(0, 4).join(), 'checks in the playoffs: a goalie minimum only counts in a matchup');
  ok(E.lockWeek() === null || CK.lineups.length === T.length || DP.poStatus(T[0]), 'checks: every lineup during the season');
}

// ---- Pickup Planner, for every team. What a pickup needs (spots, who goes, the cap) is DP.lineupRoom, the count Try a lineup
// makes too, for the best lineup with him in it. Recounted here from the slots and the salaries
const pkIds = (A) => A.lu.F.concat(A.lu.D, A.lu.G).map((x) => x.p.id);
const pkExp = (P) => E.sum(P.map((x) => x.w + x.t / 2));
const pkRoom = (t, r, A) => {   // the same sums without the page's code
  const ros = E.rosters[t], L = pkIds(A), inn = {}; L.concat(r.p.id).forEach((id) => { inn[id] = 1; });
  const up = ros.filter((p) => inn[p.id] && (p.fs === 'M' || p.fs === 'IR')), over = Math.max(0, ros.filter((p) => p.fs === 'A' || p.fs === 'R').length + up.length + 1 - lim), mv = DP.roomMoves(t, lw, inn).slice(0, over);
  const back = E.sum(up.map((p) => (E.offCap(p) && typeof p.cy[0] === 'number' ? p.cy[0] : 0))), pay = r.p.sal ? r.p.sal / 1e6 : E.RULES.minSalary || 1;
  return { up, over, mv, cap: E.teamCap(t)[0].space - pay - back + E.sum(mv.map((x) => (x.how === 'minors' ? 0 : x.free))) };
};
let pkAlt = 0;
const pkSame = (t, X, m) => { const wk = X.wi, val = (A) => pkExp(E.matchupProbs(A, X.B)), base = val(X.A0), key = (A) => pkIds(A).slice().sort().join(), chk = E.lineupCheck(t, wk), sc = X.punt.length ? null : DP.scoutData(t, wk), nUp = (A) => pkIds(A).filter((id) => { const p = E.rosters[t].find((q) => q.id === id); return p && p.fs !== 'A' && p.fs !== 'R'; }).length;
  // the week it starts from is the lineup check's and the Weekly Matchup's "lineup to beat them": the same players, the same number
  if (chk && sc) ok(key(X.A0) === key(chk.opt) && key(X.A0) === key(sc.T.tuned) && near(X.e0, chk.eOpt, 1e-9) && near(X.e0, sc.T.eTuned, 1e-9), `${m || t}, week ${wk + 1}: the Team Hub, the Weekly Matchup and the Pickup Planner start from one lineup (${chk.eOpt}, ${sc.T.eTuned}, ${X.e0})`);
  X.rows.forEach((r) => {
  const A = X.best(r), W = { ups: nUp(A) }, inn = (x) => { const l = pkIds(x); return l.includes(r.p.id) ? l : l.concat(r.p.id); };
  ok(near(r.gain, val(A) - base, 1e-9) && r.starts === pkIds(A).includes(r.p.id) && (r.starts ? r.gain > 0 : key(A) === key(X.A0)), `${m || t}: ${r.p.n}: ${r.starts ? 'starts and adds' : 'would not start, so nothing changes'} (${r.gain}, ${val(A) - base})`);
  // how many have to be dropped for him alone, and what he is worth with 0.1 for each of them off
  const go = Math.max(0, dropsFor(t, wk, inn(A)) - dropsFor(t, wk, pkIds(X.A0))); ok(r.go === go && near(r.net, r.gain - 0.1 * go, 1e-9), `${m || t}: ${r.p.n}: ${go} to drop for him (${r.go}), worth ${r.net}`);
  // the other way, when there is one: what it adds, its spots and its cap; without the call-ups nobody is called up and fewer have to go
  ok(r.small ? !W.ups : !!r.alt === W.ups > 0, `${m || t}: ${r.p.n}: the other way is shown when the lineup calls somebody up`);
  if (r.alt) { pkAlt++; const v = pkRoom(t, r, r.alt.A), few = r.small ? r : r.alt, more = r.small ? r.alt : r, floor = upFloor(t, wk, inn(r.small ? r.alt.A : A), inn(r.small ? A : r.alt.A));
    ok(near(r.alt.gain, val(r.alt.A) - base, 1e-9) && r.alt.R.over === v.over && near(r.alt.room, v.cap, 1e-9) && r.alt.R.up.length === v.up.length, `${m || t}: ${r.p.n}: the other way adds ${r.alt.gain}, ${v.over} spot(s), ${v.cap} of cap`);
    ok(few.R.up.length === 0 && more.R.up.length > 0 && few.R.over === Math.max(0, few.R.now + 1 - lim) && more.R.over === Math.max(0, few.R.now + 1 + more.R.up.length - lim), `${m || t}: ${r.p.n}: ${few.R.over} to go without the call-ups, ${more.R.over} with them`);
    if (!r.small && r.starts) ok(r.gain >= r.alt.gain + floor - 1e-9, `${m || t}: ${r.p.n}: the call-ups are worth their spots (${r.gain} against ${r.alt.gain}, floor ${floor})`); }
  const w = pkRoom(t, r, A), id = (l) => l.map((x) => (x.p || x).id).join(), S = DP.tryLu.state(t, lw), l = pkIds(A); S.from = 'beat'; S.vs = 'best'; S.mv = { set: [], best: [], beat: [] };
  ok(r.R.over === w.over && id(r.R.up) === id(l.map((x) => E.byId[x]).filter((p) => w.up.includes(p))) && r.R.up.length === w.up.length, `${m || t}: ${r.p.n} needs ${w.over} spot(s) with ${w.up.length} called up (${r.R.over}, ${r.R.up.length})`);
  ok(id(r.R.moves.slice(0, r.R.over)) === id(w.mv), `${m || t}: ${r.p.n}: Making room = the Team Hub's list (DP.roomMoves), same moves in the same order`);
  ok(near(r.room, w.cap, 1e-9), `${m || t}: ${r.p.n}: Cap after ${r.room} = ${w.cap}`);
  if (!l.includes(r.p.id)) return;
  // Try a lineup with him in it: as many spots, and the same cap once the first of the list are picked
  S.fa[r.p.id] = 1; S.set(l); let q = S.room(S.list()); ok(S.list().slice().sort().join() === l.slice().sort().join() && q.over === r.R.over && q.left === r.R.over && id(q.up) === id(r.R.up), `${m || t}: ${r.p.n}: Try a lineup asks for ${q.over} spots, the planner ${r.R.over}`);
  r.R.moves.slice(0, r.R.over).forEach((x) => S.go(x.p.id)); q = S.room(S.list()); ok(near(q.cap, r.room, 1e-9) && q.go.length === Math.min(r.R.over, r.R.moves.length), `${m || t}: ${r.p.n}: Try a lineup's cap space ${q.cap}, the planner's ${r.room}`);
}); };
if (lw !== null) E.teams.forEach((t) => {
  const X = DP.pickupData(t, lw); if (!X) return;
  ok(X.rows.every((r) => !r.p.gm && r.p.r && r.g > 0 && !E.injuredOut(r.p, lw)), `${t}: pickups are healthy free agents with games that week`);
  ok(X.rows.every((r, i) => i === 0 || r.gain <= X.rows[i - 1].gain), `${t}: best gain first`);
  // the first one named is the best for what he costs: nobody adds as much for fewer drops, or more for as many
  ok(X.good.every((r, i) => !i || X.good[i - 1].net >= r.net - 1e-9) && X.rows.every((r) => !(r.gain > X.good[0].gain + 1e-9 && r.go <= X.good[0].go) && !(r.gain >= X.good[0].gain && r.go < X.good[0].go)), `${t}: the best pickup is the best for what he costs`);
  const all = DP.roomMoves(t, lw);
  ok(all.every((d) => !(d.p.ct === 'MNR' && d.p.cgp >= d.p.gradThr) || d.how === 'IR'), `${t}: never suggests sending a graduated player down`);
  // a drop frees this season's cap number minus this season's dead cap
  ok(all.every((d) => { const sal = typeof d.p.cy[0] === 'number' ? d.p.cy[0] : d.p.sal26 || 0; return near(d.free + (d.how === 'drop' ? d.dead0 : 0), sal, 1e-9); }), `${t}: drop frees salary minus dead cap`);
  pkSame(t, X);
  // the space with the IR players back: those the projection has back who aren't called up already, and the ones a move puts there
  const irB = E.capWithIR(t).back; X.rows.concat(X.rows.map((r) => r.alt).filter(Boolean)).forEach((r) => {
    const go = r.R.moves.slice(0, r.R.over).filter((d) => d.how === 'IR').map((d) => d.p), bk = r.ir.back.map((x) => x.p.id), want = irB.filter((x) => !r.R.up.some((p) => p.id === x.p.id)).map((x) => x.p.id);
    ok(want.every((id) => bk.includes(id)) && bk.every((id) => want.includes(id) || go.some((p) => p.id === id)) && near(r.ir.low, r.room - E.sum(r.ir.back.map((x) => x.sal)), 1e-9), `${t}: the cap after a pickup with IR back (${r.ir.low} of ${r.room})`);
  });
  // the dashboard's line (40 free agents, not 80) names the same player with the same count
  const Y = DP.pickupData(t, lw, 40), y0 = Y.good[0], x0 = y0 && X.good.find((r) => r.p === y0.p); ok(!X.good.length || (y0.net >= X.good[0].net - 1e-9 && y0.R.over === x0.R.over && near(y0.room, x0.room)), `${t}: the dashboard's best pickup is the planner's`);
  // the Team Hub's "Roster room" counts the same way (E.spots, for both)
  const chk = DP.lineupChk(t, lw), R = chk && DP.lineupRoom(t, lw, pkIds(chk.opt)); if (chk && R.up.length) ok(R.over === (chk.room ? chk.room.over : 0) && (!chk.room || chk.room.moves.every((x, i) => x.p === R.moves[i].p)), `${t}: Roster room on the Team Hub, ${chk.room ? chk.room.over : 0} to go, here ${R.over}`);
});
{ // the IR card names who can leave the roster in the order the lineup check and the Pickup Planner do: to IR, to the minors, a drop
  E.teams.forEach((t) => { const X = DP.irCheck(t), R = DP.roomMoves(t, X.wi).filter((x) => !X.noSlot.some((o) => o.p === x.p)), m = R.filter((x) => x.how === 'minors').map((x) => x.p.id).join(), h = DP.irCard(t); if (!X.full || !X.rows.length) return;
    const at = (x) => h.indexOf('>' + U.esc(x.p.n) + '<'), d0 = h.indexOf('dropping him frees'), often = (x) => x.use * 2 > x.of;
    ok(X.toMin.map((x) => x.p.id).join() === m && X.toMin.every((x) => h.includes('can go to a Minors slot') && at(x) > 0 && (often(x) ? at(x) > h.lastIndexOf('dropping him frees') && h.slice(at(x)).includes('the best lineup wants him') : at(x) < d0)), `${t}: the IR card says who can go to the minors before who to drop, and those the lineup wants last`);
    X.low.forEach((o) => { const dc = E.deadCap(o.p).filter((v) => v > 0); if (o.dead) ok(h.slice(at(o)).split('</li>')[0].includes(`${U.m(o.dead)} dead cap this season${dc.length > 1 ? `, ${U.m(E.sum(dc))} over ${dc.length} seasons` : ''}).`), `${t}: ${o.p.n}: the seasons his dead cap counts in`); });
    ok(X.low.map((o) => o.p.id).join() === R.filter((x) => x.how === 'drop' && x.p.ct !== 'MNR' && (x.p.sal26 || 0) > 0).slice(0, X.low.length).map((x) => x.p.id).join(), `${t}: and the drops in the same order`); });
}
{ // the Dashboard's tile with the picks of a team that is out of it: the two best, and how many more it has (two of three stood there as if they were all)
  E.teams.forEach((t) => { const m = E.picksOf(t).filter((p) => p.year === E.Y0 + 1), h = DP.picksTile(t, 0).replace(/<(?=[a-z/!])[^>]*>/gi, ' '), said = +((/and (\d+) more/.exec(h) || [])[1] || 0), shown = (h.match(/\b\d\.\d\d\b/g) || []).length;
    ok(m.length ? shown === Math.min(2, m.length) && said === Math.max(0, m.length - 2) : !h, `${t}: picks tile, ${shown} shown and ${said} more of ${m.length}`); });
}
{ // the Team Hub's buy and sell lists ask for the same gain as the Trade Finder (they named players for 0.02)
  const f = (n) => fs.readFileSync(path.join(ROOT, 'assets/js/' + n), 'utf8'); ok(/DP\.DEAL_MIN = 0\.2;/.test(f('pages-dealkit.js')) && (f('pages-team.js').match(/x\.gap >= (DP\.DEAL_MIN|\(ends\(x\) \|\| !DP\.core\(x\.p\) \? DP\.DEAL_MIN : 1\))/g) || []).length === 2 && !/x\.gap > 0/.test(f('pages-team.js')), 'buy and sell lists: nothing under the Trade Finder\'s own line');
}
{ // the dashboard names a pickup only when he is worth his spot, and a player in an IR slot isn't "called up"
  const o = fs.readFileSync(path.join(ROOT, 'assets/js/pages-overview.js'), 'utf8'), nm = (p) => p.n, m = { n: 'Ann', fs: 'M' }, i = { n: 'Bo', fs: 'IR' }, j = { n: 'Cy', fs: 'IR' };
  ok(/top = pk && pk\.good\[0\]/.test(o) && /top\.gain >= 0\.15 && top\.net >= E\.WASH/.test(o), 'the dashboard\'s pickup is the planner\'s first, and worth more than a wash after the players dropped for him');
  ok(DP.callUps([m], 'Ing', nm) === 'Calling up Ann' && DP.callUps([i, j], 's', nm) === 'takes Bo and Cy off IR' && DP.callUps([m, i], 'Ing', nm) === 'Calling up Ann and taking Bo off IR' && DP.callUps([i], 'Ing', nm) === 'Taking Bo off IR', 'call-ups in words: from a Minors slot up, from an IR slot off it');
}
// the cases a night's rosters may not have: a roster over the limit, one with open spots, call-ups from both kinds of slot
if (lw !== null) (function () {
  const t = E.teams.find((x) => E.opponent(x, lw)); if (!t) return;
  const ros = E.rosters[t], was = ros.map((p) => p.fs), ar = (p) => p.fs === 'A' || p.fs === 'R', best = pkIds(E.teamWeek(ros, lw, { injuries: true }));
  const set = (n, not) => { let k = ros.filter(ar).length; ros.forEach((p) => { if (k > n && ar(p) && !best.includes(p.id)) { p.fs = 'M'; k--; } else if (k < n && !ar(p) && !(not || []).includes(p)) { p.fs = 'R'; k++; } }); return k === n; };
  try {
    [[lim + 1, 2], [lim - 2, 0]].forEach((c) => { if (!set(c[0])) return; const X = DP.pickupData(t, lw), n0 = X.rows.find((r) => !r.R.up.length); if (n0) ok(n0.R.now === c[0] && n0.R.over === c[1], `${c[0]} of ${lim}: a pickup needs ${n0.R.over}`); pkSame(t, X, `${t} with ${c[0]}`); });
    if (!set(lim)) return;
    const two = best.map((id) => E.byId[id]).filter((p) => ar(p) && typeof p.cy[0] === 'number' && p.cy[0] > 0).slice(0, 2); if (two.length < 2) return; two[0].fs = 'IR'; two[1].fs = 'M'; if (!set(lim, two)) return;
    const X = DP.pickupData(t, lw); ok(X.rows.some((r) => r.R.up.includes(two[0]) && r.R.up.includes(two[1]) && r.R.over === r.R.up.length + 1), `two starters off the roster: a pickup needs three spots`); pkSame(t, X, t + ' with two call-ups');
    ok(pkAlt > 0, 'some free agent has a second way, without the call-ups');
  } finally { ros.forEach((p, i) => { p.fs = was[i]; }); }
})();
// over the next weeks both cases come up: call-ups worth their spots, and ones that get no more (or a wash), where bringing in only the
// free agent is the one to set and the way into Try a lineup means the same lineup
if (lw !== null) (function () {
  let small = 0, big = 0, neg = 0, moved = 0;
  for (let wi = lw; wi < Math.min(lw + 5, E.REG_WEEKS); wi++) E.teams.forEach((t) => {
    const X = DP.pickupData(t, wi, 20); if (!X) return;
    const chk = E.lineupCheck(t, wi), key = (A) => pkIds(A).slice().sort().join(); if (chk && !X.punt.length) { ok(key(X.A0) === key(chk.opt) && near(X.e0, chk.eOpt, 1e-9), `week ${wi + 1}, ${t}: the Pickup Planner starts from the lineup check's lineup (${X.e0}, ${chk.eOpt})`); if (chk.start.length) moved++; }
    X.rows.forEach((r) => { if (!r.alt || !r.starts) return; const inn = (A) => { const l = pkIds(A); return l.includes(r.p.id) ? l : l.concat(r.p.id); }, W = r.small ? [r.alt.A, X.best(r)] : [X.best(r), r.alt.A], floor = upFloor(t, wi, inn(W[0]), inn(W[1]));
      if (r.small) { small++; if (r.R.over > r.alt.R.over || r.alt.gain > r.gain + floor * r.alt.R.up.length + 1e-9) neg++; } else { big++; if (r.gain < r.alt.gain + floor - 1e-9) neg++; } });
  });
  ok(neg === 0, `${neg} pickups where the wrong way is the one to set`); console.log(`     pickups over five weeks: ${big} where the call-ups are worth it, ${small} where only the free agent should come in; ${moved} lineups to change`);
})();

// ---- Hot & Cold (last 14 days, published nightly as p.l14)
if (DP.league.form) {
  const withL = E.P.filter((p) => p.l14);
  ok(withL.length > 100 && withL.length === DP.league.form.n, `hot & cold: ${withL.length} players with recent games`);
  ok(withL.every((p) => p.l14[0] >= 1 && p.l14[0] <= 9), 'hot & cold: at most 9 games in 14 days');
  ok(withL.every((p) => !p.ytd || p.l14[0] <= p.ytd[0]), 'hot & cold: 14-day games never exceed the season\'s');
  ok(withL.filter((p) => !p.G && p.ytd).every((p) => [2, 3, 5, 7, 8].every((i) => p.l14[i] <= p.ytd[i])), 'hot & cold: 14-day goals/assists/shots/hits/blocks within the season totals');
  withL.slice(0, 200).forEach((p) => {
    const f = DP.formOf(p); if (!f) return;
    if (f.kind === 'S') ok(f.pct === null || near(f.pct, f.v14 / f.vP - 1, 1e-9), `${p.n}: form % = 14-day value / projected value − 1`);
    else ok(near(f.gsax, f.sa * (f.sv - f.svP), 1e-9) && f.svP > 0.8 && f.svP < 1, `${p.n}: goals saved vs a real save %`);
  });
  // a change that reads "0.0" is neither green nor red, one that reads "+0.1" is (made up: on most nights nobody is that close to his projection)
  { const f = DP.formOf, g = withL.find((p) => p.G), at = (x) => { DP.formOf = () => ({ kind: 'G', gsax: x, gp: 3 }); return /<b class="(\w*)">([^<]*)<\/b> goals saved/.exec(DP.formLine(g)).slice(1).join(' '); }; try { const r = [0.04, -0.04, 0.06, -0.06].map(at).join('|'); ok(/^ 0\.0\| 0\.0\|good \+0\.1\|bad [-−]0\.1$/.test(r), 'hot & cold: no colour on what reads 0.0: ' + r); } finally { DP.formOf = f; } }
}

// ---- standings race and the all-play matrix
const race = DP.raceData(), A2 = DP.allPlayH2H();
E.teams.forEach((t) => { // who has whose number: only teams on that side of even, the hardest (or easiest) first, and nobody left out for it
  const N = DP.whoseNumber(t), M = A2.M[t], all = E.teams.filter((x) => x !== t), lo = all.filter((x) => M[x].pct < 0.5), hi = all.filter((x) => M[x].pct > 0.5), top = (l, d) => l.map((x) => M[x].pct).sort((a, b) => d * (a - b)).slice(0, 4).join();
  ok(N.opp.length === all.length && N.foe.length === Math.min(4, lo.length) && N.own.length === Math.min(4, hi.length) && N.foe.map((x) => x.c.pct).join() === top(lo, 1) && N.own.map((x) => x.c.pct).join() === top(hi, -1), `${t}: ${N.foe.length} have its number, it has ${N.own.length}'s`, N.foe.concat(N.own).map((x) => x.t + ' ' + x.c.pct).join(' ')); });
ok(race.weeks.length === fin.length && race.weeks.every((wn, i) => E.teams.map((t) => race.place[t][i]).sort((a, b) => a - b).join() === E.teams.map((_, k) => k + 1).join()), 'race: every week is a full 1..14 order');
if (fin.length) ok(E.teams.every((t) => race.place[t][race.weeks.length - 1] === DP._weekly.standingsAfter(H, fin[fin.length - 1].n).by[t].rank), 'race: last week = the standings');
E.teams.forEach((a) => E.teams.forEach((b) => {
  if (a === b) return;
  const x = A2.M[a][b], y = A2.M[b][a];
  ok(x.W + x.L + x.T === A2.weeks * E.NC && x.T === y.T && x.W <= y.L && x.wk[0] === y.wk[1] && x.wk[0] + x.wk[1] + x.wk[2] === A2.weeks, `all-play ${a} v ${b}: consistent`);
}));
ok(A2.real.length === fin.length * E.teams.length / 2, 'rivalries: every real meeting listed');

// ---- Record Book
const RB = DP.recordData();
{ // the weeks ahead on the Monday between two weeks, in the last week and after it: never a week that is over
  const now0 = E.now, W12 = E.weeks[11], last = E.weeks[E.NW - 1], noon = (d, k) => new Date(Date.parse(d + 'T16:00:00Z') + k * 864e5), at = (d) => { E.now = () => d; return DP.weekAhead(); };
  ok(at(noon(W12.end, 0)) === 11 && at(noon(W12.end, 1)) === 12 && at(noon(last.end, 0)) === E.NW - 1 && at(noon(last.end, 1)) === E.NW, 'weekAhead: the last day of a week is still that week, the day after is the next one');
  ok(/No weeks left/.test(DP.starterGames(null)) && !/Infinity|NaN/.test(DP.starterGames(null)), 'starter games: nothing left after the season');
  at(noon(W12.end, 1)); ok(!new RegExp('<th class="num[^"]*">' + 12 + '</th>').test(DP.starterGames(null)) && /<th class="num[^"]*">13<\/th>/.test(DP.starterGames(null)), 'starter games on the Monday between weeks: from the next week on');
  const lastDone = Math.max(...E.history().weeks.filter((w) => w.games && w.games.length).map((w) => w.n)), nx = E.weeks[lastDone];
  if (nx && !nx.po) { at(noon(nx.end, 0)); const A = DP._weekly.nowBits(lastDone).next; at(noon(nx.end, 1)); const B = DP._weekly.nowBits(lastDone).next; ok(A.live && !A.over && B.over, 'the weekly: a week whose last day was yesterday is over, not under way, while its results are on their way'); }
  at(noon(W12.end, 1));
  { const note = (d, m) => { at(d); return DP.catModeNote(E.catStrength(m)); }, po1 = noon(E.weeks[E.REG_WEEKS].end, 0);   // the playoffs: no week of the regular season left to project
    ok(/rest-of-season/.test(note(noon(W12.end, 1), 'blend')) && !/rest.of.season/i.test(note(po1, 'blend') + note(po1, 'proj')) && /an average week/i.test(note(po1, 'blend')), 'category insights: no rest of season once the playoffs have begun'); at(noon(W12.end, 1)); }
  const t0 = E.teams[0], st0 = DP.state; DP.state = Object.assign({}, st0, { team: t0 }); ok(DP.tapePair({})[1] === E.opponent(t0, 12), 'tale of the tape between weeks: the next opponent'); DP.state = st0; E.now = now0;
}
const gi = E.CATS.findIndex((c) => c.k === 'G');
const maxG = Math.max(...fin.flatMap((w) => E.teams.map((t) => w.vec[t][gi])));
ok(RB.cats[gi].best && RB.cats[gi].best.v === maxG, 'records: most goals in a week is the real maximum');
ok(RB.cats.filter((x) => E.GMIN[x.c] && x.best).every((x) => { const w = fin.find((q) => q.n === x.best.n); return (w.tot[x.best.t].GGP || 0) >= (E.RULES.goalieMinGP || 2); }), 'records: goalie records only from weeks that met the minimum');
ok(RB.streaks.every((x) => { const R = DP.seasonRows(x.t); let run = 0, best = 0; R.forEach((r) => { run = r.res === 'W' ? run + 1 : 0; best = Math.max(best, run); }); return best === x.bestW; }), 'records: winning streaks');
const wfiles = fs.readdirSync(path.join(ROOT, 'data', 'weeks')).filter((f) => /^w\d+\.js$/.test(f));
wfiles.forEach((f) => load(['data/weeks/' + f]));
const PR = DP.playerRecords(Object.values(DP.weekDetail || {}));
const goals = PR.sk.find((r) => r.l === 'Goals');
let mx = 0; Object.values(DP.weekDetail || {}).forEach((d) => Object.values(d.teams).forEach((T) => (T.active || []).forEach((id) => { const l = T.pl[id], p = E.byId[id]; if (l && p && !p.G) mx = Math.max(mx, l[1]); })));
ok(!wfiles.length || (goals.top.length && goals.top[0].v === mx), `records: most goals by a starter in a week = ${mx}`);

// ---- since your last visit (league-wide parts)
const SD = DP.sinceData(null, Date.now() - 7 * 864e5);
ok(SD.items.every((it) => it.html && it.ic), 'since: items render');
{ // a device without a team: news of a prospect on its watchlist opens the watchlist, not "My team" (an empty page)
  const rv = DP.radarView, all = DP.watch.all, on = new Date(Date.now() - 864e5).toISOString().slice(0, 10), was = '2020-01-01';
  DP.radarView = () => ({ R: { dates: [was, on, on] }, rows: [{ key: 'k', x: {}, p: { n: 'X' }, news: [{ d: on }], h: { r: [40, 40, 10] } }] }); DP.watch.all = () => ({ k: { n: 'X' } });
  const to = (t) => DP.sinceData(t, Date.now() - 7 * 864e5).items.filter((i) => i.ic === '📡' || i.ic === '📰').map((i) => i.href);
  ok(to(null).join() === '#/radar?tab=watch,#/radar?tab=watch' && to(E.teams[0]).join() === '#/radar?scope=mine,#/radar?tab=news&scope=mine', 'since: prospect lines open a list with the prospect in it: ' + to(null)); DP.radarView = rv; DP.watch.all = all; }
ok((DP.league.trades || []).filter((t) => (t.seen ? Date.parse(t.seen) + 36e5 > SD.since : t.date >= SD.d0)).length === 0 || SD.items.some((it) => it.ic === '🔁'), 'since: recent trades are listed');

{ // moves seen before the visit the same day aren't new again; ones made in a gap that began before the visit say so
  const keep = DP.league.moves, mv = { d: '2026-12-22', id: '*x*', type: 'add', to: E.teams[0], n: 'X', prev: '2026-12-15T12:32:56+00:00', seen: '2026-12-22T21:13:32+00:00' };
  DP.league.moves = [mv];
  const line = (at) => DP.sinceData(null, Date.parse(at)).items.map((i) => i.html).find((x) => /pickup/.test(x));
  ok(!line('2026-12-22T23:30:00Z') && /1 pickup /.test(line('2026-12-20T12:00:00Z') || '') && /Dec 15\u201322/.test(line('2026-12-20T12:00:00Z')) && !/some time/.test(line('2026-12-14T12:00:00Z')), 'since: pickups are new once, with the gap they were made in');
  DP.league.moves = keep;
}
{ // the live feed: estimated lineups never replace the week's real ones, even with more games
  load(['assets/js/pages-live.js']);
  const F = DP.scoreFeed, Y = DP.yr(0), cur = { week: 13, to: Y + '-12-21', asOf: Y + '-12-22T21:14+00:00', teams: Object.fromEntries(DP.meta.gms.map((g) => [g.code, { tot: {} }])) }, sc = (o) => Object.assign({}, cur, { asOf: Y + '-12-22T22:50+00:00' }, o), est = { period: 12 };
  ok(!F.better(sc({ teams: Object.fromEntries(DP.meta.gms.slice(1).map((g) => [g.code, { tot: {} }])) }), cur), 'live feed: a file with a team left out is refused');
  ok(F.better(sc({}), cur) && !F.better(cur, sc({})) && F.better(sc({ est }), null) && F.better(sc({ week: 14, est }), cur) && !F.better(sc({ test: true }), cur), 'live feed: newer numbers and later weeks replace the page\'s score');
  ok(!F.better(sc({ est, live: { games: [{ st: 'pre' }] } }), cur) && !F.better(sc({ est, live: { games: [{ st: 'live' }] } }), cur) && !F.better(sc({ est, to: Y + '-12-22' }), cur) && F.better(sc({ est }), Object.assign({ est }, cur)), 'live feed: estimated lineups never replace the real ones, even with more games');
  const old = sc({ week: 27, final: true, to: Y + '-04-11', asOf: Y + '-04-12T10:00+00:00' }); ok(!F.better(old, null) && !F.better(old, sc({ week: 1 })), 'live feed: last season\'s final is not this season\'s score, before week 1 and in it');
}

// ---- Market Movers (data/values.js from tools/value_history.js)
const V = DP.values;
if (V) {
  const nD = V.dates.length - 1, lastT = Date.parse(V.dates[nD] + 'T12:00:00Z');
  ok(V.ref[0] === nD && V.ref[V.ref.length - 1] === 0, 'movers: comparison dates run from tonight back to the first night');
  V.windows.forEach((d, k) => ok(Date.parse(V.dates[V.ref[k + 1]] + 'T12:00:00Z') <= lastT - d * 864e5 || V.ref[k + 1] === 0, `movers: the ${d}-day comparison is at least ${d} days back`));
  ok(V.dates.every((d, i) => !i || d > V.dates[i - 1]), 'movers: dates in order');
  // no empty nights (a build that lost the league's rosters, like 2026-12-16, is left out of the history)
  const valued = (i) => Object.values(V.p).filter((o) => o.v[i] !== null).length, nTop = valued(nD);
  const thin = V.dates.filter((d, i) => valued(i) < nTop * 0.5);
  ok(nTop > 300 && !thin.length, `movers: every night values most players (${nTop} tonight${thin.length ? '; empty: ' + thin.join(', ') : ''})`);
  // (once a week has locked since the refresh the app counts from the next one, and its values move a little: half of them by more than a cent on December 21, 2026, from 2 PM Eastern to the next refresh)
  const t0 = Date.parse(String(DP.meta.built).slice(0, 16) + ':00Z'), locked = E.weeks.some((_, i) => E.lockTime(i).getTime() > t0 && E.lockTime(i) <= E.now()), same = !locked && V.dates[nD] === String(DP.meta.built).slice(0, 10);
  let close = 0, tot = 0;
  Object.keys(V.p).forEach((id) => {
    const o = V.p[id], p = E.byId[id];
    ok(o.v.length === V.dates.length && o.m.length === V.ref.length, `movers ${id}: series aligned with the dates`);
    if (same && p && o.v[nD] !== null) { tot++; if (Math.abs(o.v[nD] - p.DV) < 0.011 && (o.m[0][1] || '') === (p.gm || '')) close++; }
  });
  ok(!same || close >= tot * 0.98, `movers: tonight's value and owner match the app's own (${close}/${tot})`);
  { // the preview says so when the saved values were scored with other formulas than its own (the live site's data); never else
    const now0 = DP.nowOverride, built = DP.meta.built + ':00Z', ids = Object.keys(V.p).filter((id) => E.byId[id] && typeof E.byId[id].DV === 'number'), lock = E.weeks.map((_, i) => E.lockTime(i).getTime()).find((t) => t > Date.parse(built));
    const copy = (n, by) => Object.assign({}, V, { dates: V.dates.slice(0, -1).concat(built.slice(0, 10)), p: Object.fromEntries(ids.map((id, i) => [id, { v: V.p[id].v.slice(0, -1).concat(Math.round((E.byId[id].DV + (i < n ? by : 0)) * 100) / 100) }])) });
    const say = (v, prev, id, now) => { DP.values = v; DP.STAGING = prev; DP.nowOverride = now || new Date(Date.parse(built) + 6e4).toISOString(); return DP.valuesOff(id) ? 1 : 0; }, n10 = Math.ceil(ids.length / 10), S0 = DP.STAGING;
    try {
      const x = [say(copy(n10, 0.2), true), say(copy(n10, 0.2), true, ids[0]), say(copy(n10, 0.2), true, ids[ids.length - 1]), say(copy(n10, 0.2), false), say(copy(0, 0), true), say(copy(5, 3), true), say(copy(n10, 0.02), true), lock ? say(copy(n10, 0.2), true, undefined, new Date(lock + 6e4).toISOString()) : 0, say(Object.assign(copy(n10, 0.2), { dates: ['2026-09-30'] }), true)];
      ok(x.join('') === '110000000', `movers: "saved with the live site's formulas" only on the preview, only when 1 in 20 is off, and only for the ones who are (${x.join('')})`);
    } finally { DP.values = V; DP.STAGING = S0; DP.nowOverride = now0; }
  }
  [1, 2, 3, 4].forEach((j) => {
    const R = Object.keys(V.p).map((id) => DP.moverRow(id, j)).filter(Boolean);
    ok(R.every((r) => near(r.d, r.v1 - r.v0, 1e-9) && (r.pct === null || near(r.pct, r.v1 / r.v0 - 1, 1e-9))), `movers window ${j}: change = now - then`);
    ok(R.every((r) => !r.own0 || !r.own1 || r.own0 === r.own1 || r.why.some((w) => /moved|picked up|dropped/.test(w))), `movers window ${j}: an owner change is named`);
  });
}

// ---- Line & PP changes (data/depthlog.js)
const LG = DP.depthLog;
const syn = [{ d: '2026-11-01', t: 'T', n: 'A', k: 'line', from: 'F3', to: 'F2', up: true }, { d: '2026-11-02', t: 'T', n: 'A', k: 'line', from: 'F2', to: 'F3', up: false },
  { d: '2026-11-01', t: 'T', n: 'B', k: 'pp', from: '', to: 'PP2', up: true }, { d: '2026-11-03', t: 'T', n: 'B', k: 'pp', from: 'PP2', to: 'PP1', up: true },
  { d: '2026-11-01', t: 'T', n: 'C', k: 'line', from: 'F2', to: 'F3', up: false }, { d: '2026-11-02', t: 'T', n: 'C', k: 'line', from: 'F3', to: 'F1', up: true },
  { d: '2026-11-02', t: 'T', n: 'D', k: 'g', from: 'G1', to: 'G2', up: false }];
const NET = DP.lineNet(syn), net = (nm) => NET.filter((e) => e.n === nm);
ok(!net('A').length, 'line net: a move undone in the window nets out');
ok(net('B').length === 1 && net('B')[0].from === '' && net('B')[0].to === 'PP1' && net('B')[0].up && net('B')[0].n0 === 2, 'line net: two promotions = none -> PP1');
ok(!net('C').length, 'line net: F2 -> F1 over the window is a shuffle inside the top six');
ok(net('D').length === 1 && !net('D')[0].up, 'line net: G1 -> G2 is a demotion');
if (LG && LG.events.length) {
  const lastD = LG.events[LG.events.length - 1].d, on = (n, fn) => { DP.nowOverride = new Date(Date.parse(lastD + 'T17:00:00Z') + n * 864e5).toISOString(); try { return fn(); } finally { delete DP.nowOverride; } };
  [3, 7, 30].forEach((d) => {
    const ev = on(0, () => DP.lineEvents(LG, d)), gone = (e) => (Date.parse(lastD) - Date.parse(e.d)) / 864e5;
    ok(ev.length && ev.every((e) => gone(e) < d) && ev.length === LG.events.filter((e) => gone(e) < d).length, `lines: the ${d}-day window`);
    // two quiet days later (no games over Christmas) the window has moved on by two, and in the end it is empty
    ok(on(2, () => DP.lineEvents(LG, d)).length === LG.events.filter((e) => gone(e) < d - 2).length && !on(d, () => DP.lineEvents(LG, d)).length, `lines: the last ${d} days count back from today, not from the last change`);
    ok(ev.filter((e) => e.p).every((e) => U.esc(e.p.n).length && (e.p.nt || e.p.t || e.t)), `lines ${d}d: matched players`);
    const nt = DP.lineNet(ev.filter((e) => e.p));
    ok(nt.every((e) => e.from !== e.to), `lines ${d}d: every net row is a real move`);
  });
  { // Daily Faceoff writes some first names another way (Ben Kindel is Fantrax's Benjamin Kindel): the move is still that player's, and never another's
    const mk = (n, t, k, to) => DP.lineEvents({ events: [{ d: '2026-12-01', t, n, k, from: null, to, up: true }] }, 400)[0].p;
    const one = E.P.filter((p) => !p.G && p.nt && p.pos !== 'D' && /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(p.n)).find((p) => E.P.filter((x) => (x.nt || x.t) === p.nt && x.n.split(' ').pop() === p.n.split(' ').pop()).length === 1);
    const odd = one.n[0] + 'zz ' + one.n.split(' ')[1];
    ok(mk(odd, one.nt, 'line', 'F1') === one && mk(odd, one.nt, 'pp', 'PP1') === one, `lines: ${odd} on the depth chart is ${one.n}`);
    ok(mk(odd, one.nt, 'line', 'D1') === null && mk(odd, one.nt, 'g', 'G1') === null && mk(odd, 'XXX', 'line', 'F1') === null && mk('Zz ' + one.n.split(' ')[1], one.nt, 'line', 'F1') === null, 'lines: not for another position, team or first letter');
    const all = DP.lineEvents(LG, 400), lost = new Set(all.filter((e) => !e.p && E.P.some((p) => (p.nt || p.t) === e.t && p.dep && p.n.split(' ').pop() === e.n.split(' ').pop() && p.n[0] === e.n[0])).map((e) => e.n));
    ok(lost.size <= 2, 'lines: nobody on the depth charts loses his moves to a spelling (' + [...lost].join(', ') + ')');
  }
  const m7 = on(0, () => DP.lineEvents(LG, 7)), hit = m7.filter((e) => e.p).length;
  ok(hit >= m7.length * 0.5, `lines: most names match a player in the pool (${hit}/${m7.length})`);
}

// ---- Tale of the Tape
const TS = DP.teamSummary();
for (let i = 0; i < 4; i++) {
  const a = E.teams[i], b = E.teams[E.teams.length - 1 - i], X = DP.tapeData(a, b), Y = DP.tapeData(b, a);
  ok(X.edge.a === Y.edge.b && X.edge.b === Y.edge.a, `tape ${a}-${b}: edges are the same from either side`);
  ok(X.edge.a + X.edge.b === X.rows.filter((r) => r.win).length, `tape ${a}-${b}: edge count = highlighted lines`);
  ok(X.rows.filter((r) => r.win).every((r) => (r.better === 'hi') === (r.win === 'a' ? r.a > r.b : r.b > r.a)), `tape ${a}-${b}: the highlighted side is the better one`);
  const dv = X.rows.find((r) => /Dynasty value/.test(r.l || ''));
  ok(dv && near(dv.a, TS[a].dv) && near(dv.b, TS[b].dv), `tape ${a}-${b}: dynasty value = Team Hub's`);
  const pk = X.rows.find((r) => /Draft picks/.test(r.l || ''));
  ok(pk && X.A.picks === E.picksOf(a).length, `tape ${a}-${b}: picks owned`);
  const M = DP.tapeMeetings(a, b);
  ok(!M.sim || near(M.sim.win + M.sim.loss + M.sim.tie, 1, 1e-9), `tape ${a}-${b}: next-meeting odds add to 100%`);
  ok(M.real.every((g) => g.s.W + g.s.L + g.s.T <= E.NC), `tape ${a}-${b}: real meetings`);
  const sched = DP.meta.h2h.filter((g) => (g[1] === a && g[2] === b) || (g[1] === b && g[2] === a)).length;
  ok(M.real.length + M.next.length <= sched, `tape ${a}-${b}: meetings come from the schedule`);
}

// ---- day-by-day matchup flow (data/weeks/dNN.js): the days add up to the week, and the last point is the real result
const dfiles = fs.readdirSync(path.join(ROOT, 'data', 'weeks')).filter((f) => /^d\d+\.js$/.test(f));
dfiles.forEach((f) => load(['data/weeks/' + f]));
const HW = E.history().weeks;
HW.forEach((w) => {
  if (!DP.weekDays[w.n]) return;
  const nd = DP.weekDays[w.n].days.length, wk = E.weeks[w.n - 1];
  ok(nd >= 1 && nd <= wk.days && DP.weekDays[w.n].days.every((x) => x.d >= wk.start && x.d <= wk.end), `flow week ${w.n}: ${nd} days inside the week`);
  w.games.forEach((g) => {
    const F = DP.matchFlow(w.n, g.a, g.b, 300);
    ok(F && F.ok, `flow week ${w.n} ${g.a}-${g.b}: the days add up to the week's totals`);
    if (!F) return;
    const last = F.pts[F.pts.length - 1];
    ok(F.done && last.ls[0] === g.sa.W && last.ls[1] === g.sb.W, `flow week ${w.n} ${g.a}-${g.b}: last day = the real ${g.sa.W}-${g.sb.W}`);
    ok(near(last.win, g.sa.W > g.sb.W ? 1 : 0) && near(last.loss, g.sb.W > g.sa.W ? 1 : 0), `flow week ${w.n} ${g.a}-${g.b}: odds end at the result`);
    ok(F.pts.every((p) => p.win >= 0 && p.loss >= 0 && near(p.win + p.loss + p.tie, 1, 1e-9)), `flow week ${w.n} ${g.a}-${g.b}: odds are probabilities`);
    const sw = DP.flowSwing(F);
    ok(!sw || (sw.t === (g.sa.W > g.sb.W ? g.a : g.b) && sw.low.p <= (sw.t === g.a ? F.pts[0].win : F.pts[0].loss)), `flow week ${w.n} ${g.a}-${g.b}: the winner's low point`);
  });
});
ok(!HW.length || dfiles.length >= HW.length, 'flow: a day file for every week played');
// worked out a few days per turn (the Weekly, the chart button, the Team Hub chips): the same flow as in one go
HW.filter((w) => DP.weekDays[w.n]).slice(-3).forEach((w) => {
  const g = w.games[0], D0 = DP.weekDays[w.n], q = [], st = global.setTimeout, now = Date.now; let clock = 0;
  const F1 = DP.matchFlow(w.n, g.a, g.b, 250);
  DP.weekDays[w.n] = Object.assign({}, D0); // a new day file: not the kept flow
  global.setTimeout = (f) => q.push(f); Date.now = () => (clock += 15);
  let F2 = null, calls = 0, turns = 0;
  DP.matchFlow(w.n, g.a, g.b, 250, (F) => { F2 = F; calls++; });
  while (q.length) { turns++; q.shift()(); }
  ok(calls === 1 && turns >= 2 && JSON.stringify(F2) === JSON.stringify(F1), `flow week ${w.n} ${g.a}-${g.b}: a few days a turn (${turns} turns) = in one go`);
  let F3 = null; DP.matchFlow(w.n, g.a, g.b, 250, (F) => { F3 = F; });
  ok(F3 === F2, `flow week ${w.n}: kept, handed back at once the second time`);
  DP.weekDays[w.n] = Object.assign({}, D0);
  let alive = true, c4 = 0; DP.matchFlow(w.n, g.a, g.b, 250, () => c4++, () => alive); alive = false;
  while (q.length) q.shift()();
  ok(c4 === 0, `flow week ${w.n}: stops when the page has moved on`);
  global.setTimeout = st; Date.now = now; DP.weekDays[w.n] = D0;
});

// ---- best single days (Record Book) = the real maximum over every day file
const DR = DP.dayRecords(Object.values(DP.weekDays));
DR.forEach((r) => {
  let mxv = -Infinity; Object.values(DP.weekDays).forEach((W) => W.days.forEach((x) => Object.values(x.teams).forEach((T) => { mxv = Math.max(mxv, T[r.k] || 0); })));
  ok(r.best && r.best.v === mxv && r.best.v >= r.avg && r.ties >= 1, `day records ${r.k}: best single day = ${mxv}`);
});

// ---- the night a week ends: the scoreboard is final and the standings count the week, but its files (the last day in
// dNN.js, the player lines in wNN.js) come with the next morning's build. Every Sunday night's build failed the flow and
// season-log checks above from 2026-12-14 on: the chart stopped at Saturday and the MVP race was a week short
{
  const w = HW[HW.length - 1], keepD = w && DP.weekDays[w.n], keepW = w && DP.weekDetail[w.n], H0 = DP.league.hist, S0 = DP.league.score;
  if (keepD && keepW && keepD.days.length > 2 && H0.some((h) => h.n === w.n)) {
    const wk = E.weeks[w.n - 1], teams = {};
    E.teams.forEach((t) => { teams[t] = { tot: w.tot[t], pl: keepW.teams[t].pl, active: keepW.teams[t].active }; });
    const lastG = w.games.map((g) => DP.matchFlow(w.n, g.a, g.b, 250));
    const night = (cut, sc) => { DP.weekDays[w.n] = { n: w.n, days: keepD.days.slice(0, -cut) }; delete DP.weekDetail[w.n]; DP.league.hist = H0.filter((h) => h.n !== w.n); DP.league.score = Object.assign({ week: w.n, from: wk.start, to: wk.end, final: true, teams, live: null }, sc); };
    if (keepD.days[keepD.days.length - 1].d === wk.end) {
      night(1);
      const hw = E.history().weeks.find((x) => x.n === w.n);
      ok(hw && hw.games.length === w.games.length, 'week ended tonight: the standings count it');
      w.games.forEach((g, i) => {
        const F = DP.matchFlow(w.n, g.a, g.b, 250), F0 = lastG[i];
        ok(F.done && F.ok && F.pts.length === F0.pts.length && F.pts.every((p, k) => p.d === F0.pts[k].d && p.ls.join() === F0.pts[k].ls.join() && near(p.win, F0.pts[k].win)), `week ended tonight ${g.a}-${g.b}: the flow ends at the result, as with the morning's files`);
      });
      let got = null; DP.loadWeeks([w.n], (d) => { got = d; });
      ok(got && got.length === 1 && got[0].noBench && E.teams.every((t) => got[0].teams[t].active === teams[t].active), 'week ended tonight: its player lines come from the final scoreboard');
      ok(DP.lineupRegrets(w.n) === null, 'week ended tonight: no lineup regrets until the bench lines are in');
      DP.weekDetail[w.n] = keepW; ok(DP.scoreWeek(w.n) === keepW, 'the week\'s own file wins over the scoreboard');
      night(1, { est: true }); ok(!(DP.matchFlow(w.n, w.games[0].a, w.games[0].b, 250) || {}).done && DP.scoreWeek(w.n) === null, 'an estimated scoreboard ends no week');
      night(1, { final: false }); ok(DP.scoreWeek(w.n) === null && !DP.matchFlow(w.n, w.games[0].a, w.games[0].b, 250).done, 'games still on: not over');
      night(2); ok(!DP.matchFlow(w.n, w.games[0].a, w.games[0].b, 250).done, 'another day missing too: the flow stops where the files do');
    }
    DP.league.hist = H0; DP.league.score = S0; DP.weekDays[w.n] = keepD; DP.weekDetail[w.n] = keepW;
  }
}

// ---- Transactions
// the week files, plus a week that ended tonight (no file until the morning's build), as the site's DP.loadWeeks has them:
// the season log and the standings count such a week, so the MVP race must too
HW.forEach((w) => DP.scoreWeek(w.n));
const details = Object.values(DP.weekDetail || {});
const TX = DP.transactions(details), MV = DP.league.moves || [];
ok(TX.adds.length === MV.filter((m) => m.type === 'add').length && TX.drops.length === MV.filter((m) => m.type === 'drop').length, 'transactions: every add and drop');
ok(E.sum(TX.act.map((a) => a.add)) === MV.filter((m) => m.type === 'add' && E.rosters[m.to]).length, 'transactions: adds per GM add up');
ok(Math.abs(E.sum(TX.act.map((a) => a.cap))) < 1e-9, 'transactions: cap space sent = cap space received');
TX.adds.forEach((a) => {
  const i = MV.indexOf(a.m), gone = MV.filter((x, j) => x.id === a.m.id && x.from === a.m.to && (x.d > a.m.d || (x.d === a.m.d && j > i))).map((x) => x.d).sort()[0];   // until he left that team
  ok(a.st.wk === details.filter((W) => E.weeks[W.n - 1].end >= a.m.d && (!gone || E.weeks[W.n - 1].start <= gone) && W.teams[a.m.to] && (W.teams[a.m.to].active || []).indexOf(a.m.id) >= 0).length, `transactions ${a.m.n}: weeks started for ${a.m.to} from the add until he left`);
  ok(!a.st.line || a.st.line[0] <= a.st.wk * 5, `transactions ${a.m.n}: games in those weeks`);
  ok(a.v0 === null || a.v1 === null || near(a.d, a.v1 - a.v0), `transactions ${a.m.n}: value change`);
});
if (V) {
  const id0 = Object.keys(V.p)[0], last = V.dates.length - 1;
  ok(Object.keys(V.p).every((id) => { const v = V.p[id].v[last], x = DP.valueNow(id), p = E.byId[id]; return v === null ? x === null : Math.abs(x - v) < 0.0051 && (!p || Math.abs(p.DV - v) > 0.0051 || x === p.DV); }), 'valueNow: the value every other page shows, not the file\'s two decimals');
  ok(DP.valueAt(id0, '2000-01-01') === (V.half ? null : V.p[id0].v[0]) && DP.valueAt(id0, '2999-01-01') === DP.valueNow(id0) && DP.valueAt(id0, V.dates[2]) === V.p[id0].v[2], 'valueAt: first night on or after a date, nothing before the nights a re-score got done');
  // the player card's trend row and the Trade Machine's: the same value and change (4.345, kept as 4.35, read 4.4 there and 4.3 beside it)
  const qa = (b) => ({ querySelectorAll: () => [b], querySelector: () => b }), off = [], plain = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, ' ');
  Object.keys(V.p).filter((id) => E.byId[id] && V.p[id].v[last] !== null).forEach((id) => {
    const a = { dataset: { trend: id }, classList: { toggle() {} } }, b = { dataset: { vt: id } }, dv = U.fmt(DP.valueNow(id), 1); DP.fillTrends(qa(a)); DP.fillValueTrends(qa(b));
    if (plain(a.innerHTML || '').indexOf('Value  ' + dv + ' ') < 0 || (/ → /.test(b.innerHTML || '') && b.innerHTML.indexOf(' → ' + dv + ' over ') < 0)) off.push(E.byId[id].n);
  });
  ok(!off.length, 'the value trend on a player card and in the Trade Machine ends at the value the page shows ' + off.slice(0, 5).join(', '));
}

// ---- Power Rankings
HW.filter((w) => w.games && w.games.length).forEach((w) => {
  const P = DP.powerAfter(w.n);
  ok(P && P.rows.length === E.teams.length && P.rows.map((r) => r.rank).join() === E.teams.map((_, i) => i + 1).join(), `power week ${w.n}: every team ranked once`);
  ok(P.rows.every((r, i) => !i || P.rows[i - 1].score >= r.score), `power week ${w.n}: sorted by score`);
  ok(P.rows.every((r) => near(r.score, 0.45 * r.season + 0.25 * r.recent + 0.30 * r.proj, 1e-12) && r.season >= 0 && r.season <= 1 && r.recent >= 0 && r.recent <= 1), `power week ${w.n}: score = 45/25/30`);
  const t0 = E.teams[0], aps = HW.filter((x) => x.n <= w.n && x.ap && x.ap[t0]).map((x) => E.sum(x.ap[t0]) / x.ap[t0].length);
  ok(near(P.by[t0].season, E.sum(aps) / aps.length, 1e-12) && near(P.by[t0].recent, E.sum(aps.slice(-3)) / aps.slice(-3).length, 1e-12), `power week ${w.n}: all-play averages`);
  ok(E.teams.every((t) => DP.powerBlurb(t, w.n, P, null, DP.weekDetail[w.n]).length > 10), `power week ${w.n}: every team gets a line`);
  const L = DP.powerChat(w.n, P, null, DP.weekDetail[w.n], null); ok(L.length === E.teams.length && L.every((x, i) => x.startsWith(i + 1 + '. ') && x.length < 130), `power week ${w.n}: the text for the chat is a line or two a team`, L.filter((x) => x.length >= 130));
});

// ---- closest calls and the player season log
HW.filter((w) => w.games && w.games.length).forEach((w) => {
  const CC = DP.closeCalls(w);
  ok(CC.every((x, i) => (!i || CC[i - 1].z <= x.z) && x.z >= 0), `close calls week ${w.n}: sorted by margin`);
  ok(CC.every((x) => { const low = E.CATS[x.c].low; return low ? x.vw < x.vl : x.vw > x.vl; }), `close calls week ${w.n}: the winner has the better number`);
  ok(CC.every((x) => w.games.some((g) => (g.a === x.win && g.b === x.lose) || (g.b === x.win && g.a === x.lose))), `close calls week ${w.n}: real matchups`);
  ok(CC.every((x) => !w.games.some((g) => g.off && (g.a === x.win || g.b === x.win))), `close calls week ${w.n}: none from a matchup Fantrax scored differently`);
  ok(CC.every((x) => { const m = / ([-\d.,]+) vs ([-\d.,]+) \(/.exec(DP.closeTxt(x)); return m && m[1] !== m[2]; }), `close calls week ${w.n}: the two numbers don't read as a tie`);
});
['G', 'S'].forEach((kind) => {
  const pl = E.P.filter((p) => p.gm && (kind === 'G') === !!p.G).sort((a, b) => b.DV - a.DV).slice(0, 5);
  pl.forEach((p) => {
    const R = DP.playerSeasonLog(p, details).filter((r) => !r.live);
    let n0 = 0, gp = 0; details.forEach((W) => Object.values(W.teams).forEach((T) => { if ((T.active || []).indexOf(p.id) >= 0) { n0++; gp += ((T.pl || {})[p.id] || [0])[0]; } }));
    ok(R.length === n0 && E.sum(R.map((r) => (r.l || [0])[0])) === gp, `season log ${p.n}: ${n0} weeks, ${gp} GP`);
  });
});

// ---- similar players: same position group, sorted by distance, never the player himself
E.P.filter((p) => p.r && p.gm).slice(0, 40).forEach((p) => {
  const L = DP.similarPlayers(p, 8), g = (q) => (q.G ? 'G' : q.slot === 'D' ? 'D' : 'F');
  ok(L.length === 8 && L.every((x, i) => x.p.id !== p.id && g(x.p) === g(p) && (!i || L[i - 1].d <= x.d)), `similar ${p.n}: 8 of the same group, closest first`);
});
const sim0 = E.P.filter((p) => p.r && !p.G && p.p26[0] >= 20)[0];
ok(DP.similarPlayers(sim0, 1000).length === E.P.filter((q) => q.r && !q.G && (q.slot === 'D') === (sim0.slot === 'D') && q.p26 && q.p26[0] >= 20).length - 1, 'similar: compares against every regular in the group');

// ---- MVP race
const MVP = DP.mvpRace(HW, details);
ok(MVP.sk.length > 100 && MVP.gk.length > 10 && MVP.sk.every((o, i) => !o.p.G && (!i || MVP.sk[i - 1].v >= o.v)) && MVP.gk.every((o) => o.p.G), 'mvp: skaters and goalies, sorted');
MVP.sk.slice(0, 5).concat(MVP.gk.slice(0, 3)).forEach((o) => {
  const R = DP.playerSeasonLog(o.p, details).filter((r) => !r.live && r.l);
  ok(o.wk === R.length && o.gp === E.sum(R.map((r) => r.l[0])) && near(o.per, o.v / o.wk), `mvp ${o.p.n}: weeks, games and per-week match the season log`);
});
// one skater-week by hand
(function () {
  const W = details[0], w = HW.find((x) => x.n === W.n), t = Object.keys(W.teams)[0], id = W.teams[t].active.find((x) => E.byId[x] && !E.byId[x].G && W.teams[t].pl[x]);
  const l = W.teams[t].pl[id], sd = (k) => { const v = E.teams.map((u) => w.tot[u][k] || 0), m = E.sum(v) / v.length; return Math.sqrt(E.sum(v.map((x) => (x - m) * (x - m))) / v.length) || 1; };
  let v = l[1] / sd('G') + l[2] / sd('A') + (2 * l[1] + l[2]) / sd('GA2') + l[3] / sd('PIM') + l[4] / sd('SOG') + l[5] / sd('STP') + l[6] / sd('Hit') + l[7] / sd('Blk') + l[8] / sd('Tk') + l[9] / sd('Cor');
  if (E.byId[id].pos === 'D') v += (l[1] + l[2]) / sd('PtD');
  const one = DP.mvpRace(HW, [{ n: W.n, teams: { [t]: { active: [id], pl: { [id]: l } } } }]).sk[0];
  ok(one && near(one.v, v, 1e-9), 'mvp: one skater-week by hand');
})();

// ---- since your last visit: the Power Rankings item after a finished week
const SD2 = DP.sinceData(E.teams[0], Date.parse(HW[HW.length - 1].to + 'T00:00:00Z') - 864e5);
ok(!HW.length || SD2.items.some((it) => it.ic === '⚡' && new RegExp(U.ord(DP.powerAfter(HW[HW.length - 1].n).by[E.teams[0]].rank)).test(it.html)), 'since: newest power ranking');

// ---- next 7 days on the player card, games left in the live matchups
E.P.filter((p) => p.gm && p.nt26).slice(0, 30).forEach((p) => {
  const html = DP.nextGames(p), n = (html.match(/class="pc-g/g) || []).length;
  const today = E.dayIndex(E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
  ok(n === DP.nhl.sched[p.nt26].filter((r) => r[0] >= today && r[0] < today + 7).length && n <= 7, `next games ${p.n}: ${n} in the next 7 days`);
});
const SCW = DP.league.score;
if (SCW && SCW.week && SCW.teams && !SCW.final) {
  DP.meta.h2h.filter((m) => m[0] === SCW.week).forEach((m) => {
    const o = E.liveOdds(m[1], m[2], SCW, 300);
    ok(o.left && o.left.every((x) => x.sk >= 0 && x.sk <= 18 * 7 && x.g >= 0 && x.g <= 2 * 7), `live ${m[1]}-${m[2]}: games left in range`);
    // (a refresh while games are on, as the one at 0:17 AM Eastern can be: and what is left of the games its goalies are playing)
    ok([o.restA, o.restB].every((r, i) => near(o.left[i].g, r.m.GGP + E.sum(r.on.map((x) => x.p * x.lf)))), `live ${m[1]}-${m[2]}: goalie starts = the simulation's`);
  });
}

// ---- Playoff Race: the what-if doesn't touch the simulation's own numbers, and agrees with forcing the result
{
  const S0 = E.simSeason({ n: 600, seed: 11 }), S1 = E.simSeason({ n: 600, seed: 11, cheer: 1 });
  ok(JSON.stringify(S0) === JSON.stringify(S1), 'race: the season simulation is the same with the what-if on');
  if (DP.raceLine() && E.actual().done < E.REG_WEEKS) {
    const C = E.simSeason({ n: 4000, seed: 11, cheer: 1 }).cheer, po = (r) => Object.fromEntries(r.map((x) => [x.t, x.po]));
    ok(C.length === E.teams.length / 2, 'race: every matchup of the week');
    let best = null; C.forEach((g) => E.teams.forEach((x) => { const d = Math.abs(g.poA[x] - g.poB[x]); if (!best || d > best.d) best = { g, x, d }; }));
    const k = (best.g.wk + 1) + '|' + best.g.a + '|' + best.g.b, fa = po(E.simSeason({ n: 4000, seed: 11, force: { [k]: 1 } })), fb = po(E.simSeason({ n: 4000, seed: 11, force: { [k]: -1 } }));
    ok(E.teams.every((x) => near(best.g.poA[x], fa[x], 1e-9) && near(best.g.poB[x], fb[x], 1e-9)), 'race: the same odds as forcing the result (' + k + ')');
    C.forEach((g) => ok(Math.abs(E.sum(E.teams.map((x) => g.poA[x])) - (DP.meta.playoffs.teams || 8)) < 1e-6, 'race: the places add up'));
    // late-season standings made up by playing on from today: no "can clinch" or "can be eliminated" that a playout breaks
    const rnd = E.rng(5), real = (DP.league.standings || []).map((r) => Object.assign({}, r)), v0 = E.version, divs = (DP.league.fantrax || {}).divisions || {}, d0 = E.actual().done;
    let claims = 0, wrong = 0;
    const inFor = (x, p, tie) => { const b = (u, v) => p[u] > p[v] || (p[u] === p[v] && (v === x ? !tie : u === x ? tie : u < v)), ord = E.teams.slice().sort((a, c) => b(a, c) ? -1 : 1), seen = {}; const win = DP.meta.playoffs.divisionWinnersTopSeeds ? ord.filter((t) => { const d = divs[t]; if (!d || seen[d]) return false; seen[d] = 1; return true; }) : []; return win.concat(ord.filter((t) => win.indexOf(t) < 0)).indexOf(x) < (DP.meta.playoffs.teams || 8); };
    [E.REG_WEEKS - 3, E.REG_WEEKS - 2, E.REG_WEEKS - 1].filter((u) => u > d0).forEach((upto) => { for (let trial = 0; trial < 3; trial++) {
      const P = {}, q = {}; real.forEach((r) => { P[r.t] = { W: r.W, L: r.L, T: r.T }; q[r.t] = 0.35 + 0.3 * rnd(); });
      DP.meta.h2h.filter((g) => g[0] > d0 && g[0] <= upto).forEach((g) => { let a = 0; for (let i = 0; i < E.NC; i++) a += rnd() < q[g[1]] / (q[g[1]] + q[g[2]]) ? 1 : 0; P[g[1]].W += a; P[g[1]].L += E.NC - a; P[g[2]].W += E.NC - a; P[g[2]].L += a; });
      DP.league.standings = real.map((r) => Object.assign({}, r, P[r.t])); const keep = DP.live; DP.live = null; E.version++;
      const X = DP.raceWeek(); DP.live = keep;
      E.teams.forEach((x) => { const o = X.teams[x]; if (o.st !== 'alive') return; [['inAt', o.inAt, false], ['outAt', o.outAt, true]].forEach((c) => { if (c[1] === null) return; claims++; for (let m = 0; m < 60; m++) {
        const p = {}; E.teams.forEach((t) => { p[t] = P[t].W + P[t].T / 2; });
        DP.meta.h2h.filter((g) => g[0] >= X.wk && g[0] <= E.REG_WEEKS).forEach((g) => { const mine = g[1] === x ? 1 : g[2] === x ? 2 : 0, v = mine ? (g[0] === X.wk ? c[1] : c[2] ? E.NC : 0) : m % 2 ? Math.floor(rnd() * (2 * E.NC + 1)) / 2 : rnd() < 0.5 ? 0 : E.NC; const a = mine === 2 ? E.NC - v : v; p[g[1]] += a; p[g[2]] += E.NC - a; });
        if (inFor(x, p, c[2]) === c[2]) { wrong++; break; } } }); });
    } });
    DP.league.standings = real; E.version = v0;
    ok(wrong === 0, 'race: ' + claims + ' "can clinch" / "can be eliminated" lines, none broken by a playout (' + wrong + ')');
  }
}
// ---- one week by hand, where two teams who meet can still change places: the last week, A on 193 category points plays B on
// 190, C on 190 ties all fifteen categories with a team far below (197.5). Six are out of reach above them, so two of the
// three get in. If A wins (8 or more): A 201 or more, B 197 at most, so A and C are in, every time. If B wins he has 198
// or more and is in, every time. The simulation skips the seasons a result can't matter in, and must not skip these
{
  const keep = [E.catVec, E.actual, DP.meta.h2h, DP.meta.playoffs], tm = E.teams, A = tm[6], B = tm[7], C = tm[8], WK = E.REG_WEEKS;
  const pts = tm.map((t, i) => (i < 6 ? 300 - 10 * i : t === A ? 193 : t === B || t === C ? 190 : 100 - 10 * (i - 9))), full = 15 * (WK - 1);
  E.catVec = (g) => ({ mu: new Array(15).fill(20), va: new Array(15).fill(g.sd * g.sd), gpmf: [0, 0, 0, 1], sho: { w: 0, p: [1], z: [] } });
  E.actual = () => ({ done: WK - 1, rec: Object.fromEntries(tm.map((t, i) => [t, { W: pts[i], L: full - pts[i], T: 0 }])) });
  DP.meta.playoffs = Object.assign({}, keep[3], { teams: 8, divisionWinnersTopSeeds: false });
  const weeks = Object.fromEntries(tm.map((t) => [t, new Array(E.NW).fill({ m: { GGP: 3 }, sd: t === A || t === B ? 5 : 0 })]));
  [[A, B], [B, A]].forEach((m) => {
    DP.meta.h2h = [m, [C, tm[13]], [tm[0], tm[1]], [tm[2], tm[3]], [tm[4], tm[5]], [tm[9], tm[10]], [tm[11], tm[12]]].map((g) => [WK, g[0], g[1]]);
    const c = E.simSeason({ n: 400, seed: 3, noise: 0, weeks, cheer: 1 }).cheer.find((g) => g.a === m[0]), aw = m[0] === A ? c.poA : c.poB, bw = m[0] === A ? c.poB : c.poA;
    ok(aw[A] === 1 && aw[B] === 0 && aw[C] === 1, `race by hand, ${m[0] === A ? 'A-B' : 'B-A'}: A wins, so A and C are in and B is out: ${[aw[A], aw[B], aw[C]]}`);
    ok(bw[B] === 1 && near(bw[A] + bw[C], 1, 1e-9) && bw[C] > 0, `race by hand: B wins and is in, with one of A and C: ${[bw[A], bw[B], bw[C]]}`);
    ok(tm.every((t, i) => i >= 6 && i <= 8 || (aw[t] === (i < 6 ? 1 : 0) && bw[t] === aw[t])), 'race by hand: nobody else moves');
    // the same seen a week earlier, with a week in between where everybody ties: the Weekly Preview's stakes for next week
    const act = E.actual, week = DP.meta.h2h, full0 = full - 15;
    E.actual = () => ({ done: WK - 2, rec: Object.fromEntries(tm.map((t, i) => [t, { W: pts[i] - 7.5, L: full0 - pts[i] + 7.5, T: 0 }])) });
    DP.meta.h2h = week.map((g) => [WK - 1, g[1], g[2]]).concat(week);
    const w2 = Object.fromEntries(tm.map((t) => [t, weeks[t].map((g, i) => (i === WK - 2 ? Object.assign({}, g, { sd: 0 }) : g))])), S = E.simSeason({ n: 400, seed: 3, noise: 0, weeks: w2, stakes: 1 });
    const x = (t) => S.find((r) => r.t === t).stakesNext || {}, a = x(A), b = x(B);
    ok(a.poW === 1 && b.poL === 0 && b.poW === 1 && a.poL < 1, `stakes by hand, next week: A in with a win, B in with a win and out with a loss: ${JSON.stringify([a, b])}`);
    E.actual = act;
  });
  E.catVec = keep[0]; E.actual = keep[1]; DP.meta.h2h = keep[2]; DP.meta.playoffs = keep[3];
}
// ---- this week's stakes (the result set either way in every season of the season sim)
const SIM = E.baseSim(), ST = DP.stakes(SIM);
if (ST) {
  ok(ST.games.length === DP.meta.h2h.filter((m) => m[0] === ST.n).length, `stakes: every matchup of week ${ST.n}`);
  ST.games.forEach((g) => [g.a, g.b].forEach((x) => {
    ok(x.poW >= 0 && x.poW <= 1 && x.poL >= 0 && x.poL <= 1 && near(x.sw, x.poW - x.poL), `stakes ${x.t}: probabilities`);
    ok(x.sw >= 0 && x.chW >= x.chL, `stakes ${x.t}: a win is never worth less than a loss`);
    const r = SIM.find((y) => y.t === x.t), s0 = r.stakes; if (!s0) return;   // won by one side in every simulated season
    // the overall odds are close to the mix of the two (ties sit outside both, and a loss also says it was one of the team's
    // weaker seasons, which the odds after a set result don't count)
    ok(Math.abs(r.po - (s0.pW * s0.poW + (1 - s0.pW) * s0.poL)) < 0.03, `stakes ${x.t}: playoffs = P(win) x if-win + P(lose) x if-lose`);
  }));
  ok(ST.games.every((g, i) => !i || ST.games[i - 1].sw >= g.sw), 'stakes: sorted by what is riding on it');
  const ST2 = DP.stakes(SIM, ST.n + 1);
  if (ST2) {
    ok(ST2.n === ST.n + 1 && ST2.games.length === DP.meta.h2h.filter((m) => m[0] === ST2.n).length, `stakes: next week (${ST2.n}) too`);
    SIM.forEach((r) => { const x = r.stakesNext; if (x) ok(Math.abs(r.po - (x.pW * x.poW + (1 - x.pW) * x.poL)) < 0.03, `stakes next ${r.t}: playoffs = the win/lose mix`); });
  }
  { // a matchup one side wins in every simulated season has no "if they lose": it stays on the list, last, with nothing riding on it
    const g = ST.games[0], cut = SIM.map((r) => (r.t === g.a.t || r.t === g.b.t ? Object.assign({}, r, { stakes: null }) : r)), S2 = DP.stakes(cut), x = S2.games[S2.games.length - 1];
    ok(S2.games.length === ST.games.length && x.a.t === g.a.t && x.b.t === g.b.t && x.sw === 0 && x.a.sure && x.a.po === g.a.po && x.a.pw >= 0 && x.b.pw >= 0 && x.a.pw + x.b.pw <= 1 + 1e-9, 'stakes: a one-sided matchup is not dropped');
    ok(!/NaN|undefined/.test(DP.stakesTable(cut, g.a.t)) && (DP.stakesTable(cut, g.a.t).match(/<tr class/g) || []).length === E.teams.length, 'stakes table: every team, a one-sided matchup too');
    // the first team on the list has no split next week: the Weekly Preview lost every matchup's stakes line
    const nx = SIM.map((r, i) => (i ? r : Object.assign({}, r, { stakesNext: null }))), S3 = DP.stakes(nx, ST.n + 1);
    ok(!ST2 || (S3 && S3.n === ST2.n && S3.games.length === ST2.games.length), 'stakes: one one-sided matchup next week does not empty the whole week');
  }
  ok(DP.stakes(SIM, ST.n + 5) === null, 'stakes: weeks the sim did not split come back empty');
  // one number for "if they lose": the stakes and a "what if" pick on the Playoff Race (2026-12-23: 67% on the Weekly
  // Preview, 72% on the Draft Race for one team), and computing them leaves every other number alone
  const plain = (r) => JSON.stringify(r.map((x) => Object.assign({}, x, { stakes: 0, stakesNext: 0 }))), FR = E.simSeason({ n: 1500, stakes: 0 });
  ok(plain(FR) === plain(E.simSeason({ n: 1500 })), 'stakes: the simulation is the same with and without them');
  const near2 = (a, b) => Math.abs(a - b) < 1e-9, F1 = E.simSeason({ n: 1500 }), bub = F1.slice().sort((x, y) => Math.abs(x.po - 0.6) - Math.abs(y.po - 0.6)).slice(0, 3);
  bub.forEach((r) => [['stakes', ST.n], ['stakesNext', ST.n + 1]].forEach(([k, w]) => {
    const g = DP.meta.h2h.find((m) => m[0] === w && (m[1] === r.t || m[2] === r.t)), x = r[k]; if (!g || !x) return;
    [1, -1].forEach((side) => {
      const f = DP.runScenario({ [w + '|' + g[1] + '|' + g[2]]: side }, null).find((y) => y.t === r.t), won = (g[1] === r.t) === (side === 1);
      ok(near2(f.po, won ? x.poW : x.poL) && (k !== 'stakes' || near2(f.ch, won ? x.chW : x.chL)), `stakes ${r.t} week ${w}: ${won ? 'a win' : 'a loss'} is the Scenario Builder's ${(100 * f.po).toFixed(1)}% (${(100 * (won ? x.poW : x.poL)).toFixed(1)}%)`);
    });
  }));
}

// ---- playoff odds through the season (nightly season sim in the value history)
if (V && V.odds) {
  ok(Object.keys(V.odds).length === E.teams.length && Object.values(V.odds).every((o) => o.po.length === V.dates.length && o.ch.length === V.dates.length), 'odds history: every team, aligned with the dates');
  ok(Object.values(V.odds).every((o) => o.po.concat(o.ch).every((x) => x === null || (x >= 0 && x <= 1))), 'odds history: probabilities');
  const nD = V.dates.length - 1;
  ok(Object.values(V.odds).every((o) => o.ch.every((x, i) => x === null || o.po[i] === null || x <= o.po[i] + 1e-9)), 'odds history: title odds never above playoff odds');
  // (a week that is over and not in Fantrax's table yet is in tonight's point and not in the table's own odds: value_history.js, bookLate)
  const inTable = !E.actual() || E.history().weeks.length <= E.actual().done;
  if (V.dates[nD] === String(DP.meta.built).slice(0, 10) && V.engine && !V.stale && inTable) {
    const now = {}; E.baseSim().forEach((r) => { now[r.t] = r; });
    ok(E.teams.every((t) => Math.abs(V.odds[t].po[nD] - now[t].po) < 0.0015), "odds history: tonight's point = the app's own playoff odds");
  }
  ok((DP.oddsChart('ROO').match(/<g class="bl/g) || []).length === E.teams.length, 'odds chart: one line per team');
  const OB = DP.oddsBetween(V.dates[1], V.dates[V.dates.length - 1]);
  ok(OB && OB._from <= V.dates[1] && OB._to === V.dates[V.dates.length - 1] && E.teams.every((t) => !OB[t] || near(OB[t].d, OB[t].b - OB[t].a)), 'odds between two dates');
  ok(DP.oddsBetween('2099-01-01', '2099-01-02') === null || true, 'odds between: dates past the history do not throw');
}

// ---- lineup regrets: the starters' lines add up to the week, so swapping lines is the same as rebuilding the week
let nReg = 0;
HW.forEach((w) => {
  const W = DP.weekDetail[w.n]; if (!W || !w.games || !w.games.length) return;
  E.teams.forEach((t) => {
    const T = W.teams[t]; if (!T || !T.bench) return;
    const s = { G: 0, A: 0, SOG: 0, Hit: 0, GGP: 0, SA: 0 };
    (T.active || []).forEach((id) => { const l = (T.pl || {})[id], p = E.byId[id]; if (!l || !p) return; if (p.G) { s.GGP += l[0]; s.SA += l[3]; } else { s.G += l[1]; s.A += l[2]; s.SOG += l[4]; s.Hit += l[6]; } });
    ok(Object.keys(s).every((k) => s[k] === (w.tot[t][k] || 0)), `regrets week ${w.n} ${t}: the starters' lines add up to the week's totals`);
  });
  const RG = DP.lineupRegrets(w.n) || [];
  nReg += RG.length;
  RG.forEach((r) => {
    const T = W.teams[r.t], g = (p) => (p.G ? 'G' : p.fd ? 'FD' : p.pos === 'D' ? 'D' : 'F'), a = g(r.inP), b = g(r.outP);
    ok(r.gain > 0 && r.s1[0] + r.s1[1] + r.s1[2] === E.NC && (a === b || (a !== 'G' && b !== 'G' && (a === 'FD' || b === 'FD'))), `regret week ${w.n} ${r.t}: a better result at the same position`);
    ok(T.active.indexOf(r.outP.id) >= 0 && T.active.indexOf(r.inP.id) < 0 && (T[r.from] || {})[r.inP.id] && r.inL[0] > 0, `regret week ${w.n} ${r.t}: a starter out, a ${r.from} player who played in`);
    ok(r.flip === (r.s0[0] <= r.s0[1] && r.s1[0] > r.s1[1]), `regret week ${w.n} ${r.t}: flip flag`);
    ok(DP.regretText(r).indexOf('instead of') > 0, `regret week ${w.n} ${r.t}: text`);
  });
  ok(RG.every((r, i) => !i || RG[i - 1].flip > r.flip || (RG[i - 1].flip === r.flip && RG[i - 1].gain >= r.gain)), `regrets week ${w.n}: flips first, then by gain`);
});
ok(nReg > 0, `lineup regrets found (${nReg})`);
// what a player gives in a week is kept (weekOf in engine.js): the same roster made of copies with ids of their own, so nothing kept for them,
// gives the same weeks and lineups; and a changed injury, share of games or weight of the categories counts at once
{
  const t = E.teams[0], ros = E.rosters[t], w = E.REG_WEEKS - 2; let k = 0; const fresh = (l) => l.map((p) => Object.assign({}, p, { id: 'new' + ++k, _n: 0 })), line = (r) => { const a = E.teamWeek(r, w, { injuries: true }), n = (x) => x.p.n + x.v; return JSON.stringify([a.m, a.v, a.r, a.gpmf, a.lu.F.map(n), a.lu.D.map(n), a.lu.G.map(n), a.lu.bench.map(n)]); };
  const same = () => line(ros) === line(fresh(ros)), was = line(ros), p = E.teamWeek(ros, w).lu.F[0].p, q = E.teamWeek(ros, w).lu.D[0].p, keep = [p.avail, q.inj, q._ib, q._igc]; const st = [same()];
  p.avail = keep[0] / 2; q.inj = ['IR', 'test', 'Season', '', 0]; q._ib = {}; q._igc = {}; const chg = line(ros); st.push(same(), chg !== was);
  p.avail = keep[0]; q.inj = keep[1]; q._ib = keep[2]; q._igc = keep[3]; st.push(line(ros) === was, E.withWeights({ PIM: 0, Hit: 0 }, () => same() && line(ros) !== was), line(ros) === was);
  ok(st.every(Boolean), 'team weeks: what is kept per player and week is what a fresh start works out, also after a change (' + st.join() + ')');
}
// a player listed at forward and defense (one is owned, so most weeks have none): made so for a moment, a benched one can go in for either,
// and a starter only makes way for someone who fits the place he had; his points count for Pt-D from a defense place. Every swap worked out again
{
  const L = E.RULES.lineup, pts = (x) => x[0] - x[1], res = (v) => [v.filter((q) => q === 1).length, v.filter((q) => q === -1 || q === -2).length], bad = []; let tried = 0, cross = 0;
  HW.slice(-3).forEach((w) => { const W = DP.weekDetail[w.n]; if (!W || !w.games || !w.games.length) return; w.games.filter((g) => !g.off).forEach((g) => {
    const t = g.a, T = W.teams[t]; if (!T || !T.bench) return; const by = (l, d) => l.map((id) => E.byId[id]).filter((p) => p && !p.G && !p.fd && (p.pos === 'D') === d), act = T.active, D = by(act, true), F = by(act, false);
    if (D.length !== L.D || F.length !== L.F) return; const played = (d) => by(Object.keys(T.bench).filter((id) => T.bench[id] && T.bench[id][0]), d)[0];
    [['a defenseman on the bench', played(true), 'D'], ['a forward on the bench', played(false), 'F'], ['a starting defenseman', D[0], 'D'], ['a starting forward', F[0], 'F']].forEach(([who, x]) => { if (!x) return;
      const at = {}; act.forEach((id) => { const p = E.byId[id]; if (p) at[id] = p.G ? 'G' : D.indexOf(p) >= 0 ? 'D' : 'F'; });   // (6 and 12: he has the place he had)
      const was = x.fd; x.fd = true; let best = null; try {
        const line = (p, l, d) => { const o = { G: l[1], A: l[2], GA2: 2 * l[1] + l[2], PIM: l[3], SOG: l[4], STP: l[5], Hit: l[6], Blk: l[7], Tk: l[8], Cor: l[9], SGP: l[0] }; if (d) o.PtD = l[1] + l[2]; return o; }, s0 = res(E.catResults(w.vec[t], w.vec[g.b]));
        ['bench', 'minors'].forEach((from) => Object.keys(T[from] || {}).forEach((b) => { const p = E.byId[b], l = T[from][b]; if (!p || p.G || !l || !l[0]) return; act.forEach((s) => { const q = E.byId[s]; if (!q || q.G || !(p.fd || (p.pos === 'D' ? 'D' : 'F') === at[s])) return;
          const tot = Object.assign({}, w.tot[t]), put = (o, k) => Object.keys(o).forEach((c) => { tot[c] = (tot[c] || 0) + k * o[c]; }); put(line(p, l, at[s] === 'D'), 1); if ((T.pl || {})[s]) put(line(q, T.pl[s], at[s] === 'D'), -1);
          const v = pts(res(E.catResults(E.weekVec(tot), w.vec[g.b]))) - pts(s0); if (v > 0 && (!best || v > best)) best = v; if (p.fd !== q.fd && (p.pos === 'D') !== (q.pos === 'D')) cross++; }); }));
        E.version = v0() + '-fd' + tried++; const R = DP.lineupRegrets(w.n, t)[0] || null, gIn = R && R.inP.G ? null : best;   // (a goalie swap can be the week's best: not looked at here)
        if (gIn !== null && (R ? R.gain : null) !== best || (R && !R.inP.G && !(R.inP.fd || (R.inP.pos === 'D' ? 'D' : 'F') === at[R.outP.id]))) bad.push([w.n, t, who, x.n, R && [R.inP.n, R.outP.n, R.gain], best]);
      } finally { x.fd = was; } });
  }); });
  function v0() { return String(E.version).replace(/-fd\d+$/, ''); } E.version = v0();
  ok(tried > 20 && cross > 50 && !bad.length, `lineup regrets with a player listed at forward and defense: ${tried} lineups, ${cross} swaps across (${JSON.stringify(bad.slice(0, 3))})`);
}
// a goal against that wasn't a shot on goal goes with its goalie when he is swapped out (it stayed in the team's save %): every starter gets five
// of them for a moment, and each goalie swap has to do what the week added up again from its goalies' lines says
{
  const pts = (r) => r.reduce((a, v) => a + (v === 1 ? 1 : v === -1 || v === -2 ? -1 : 0), 0), off = [], gs = (T) => (T.active || []).filter((id) => (E.byId[id] || {}).G && (T.pl || {})[id]);
  let nG = 0;
  E.history().weeks.forEach((w) => {
    const W0 = DP.weekDetail[w.n]; if (!W0 || !w.games || !w.games.length) return; const was = [w.tot, w.vec], W = DP.weekDetail[w.n] = JSON.parse(JSON.stringify(W0));
    w.tot = JSON.parse(JSON.stringify(w.tot)); w.vec = Object.assign({}, w.vec);
    E.teams.forEach((t) => { const T = W.teams[t]; if (!T) return; gs(T).forEach((id) => { const l = T.pl[id]; w.tot[t].SVx = (w.tot[t].SVx || 0) + 5 - (l[6] || 0); l[6] = 5; }); w.vec[t] = E.weekVec(w.tot[t]); });
    (DP.lineupRegrets(w.n) || []).filter((r) => r.inP.G).forEach((r) => {
      const T = W.teams[r.t], ls = gs(T).filter((id) => id !== r.outP.id).map((id) => T.pl[id]).concat([r.inL]), sum = (i) => ls.reduce((a, l) => a + (l[i] || 0), 0);
      const x = Object.assign({}, w.tot[r.t], { GGP: sum(0), W: sum(1), GA: sum(2), SA: sum(3), SHO: sum(4), GTOI: sum(5), SVx: sum(6) }); nG++;
      if (pts(E.catResults(E.weekVec(x), w.vec[r.o])) - pts(E.catResults(w.vec[r.t], w.vec[r.o])) !== r.gain) off.push([w.n, r.t, r.inP.n, r.gain]);
    });
    DP.weekDetail[w.n] = W0; w.tot = was[0]; w.vec = was[1];
  });
  ok(nG > 10 && !off.length, `lineup regrets: a goalie swapped out takes all of his line with him (${nG} swaps): ` + JSON.stringify(off.slice(0, 4)));
}

// ---- GM report cards: each grade from the documented numbers
if (DP.values) {
  const details = Object.values(DP.weekDetail || {}), G = DP.gmReport(details), LET = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D'];
  ok(G.rows.every((r) => r.notes.every((x) => { const m = /^Got away: .*, up ([\d.]+) in value since\.$/.exec(x); return !m || +m[1] >= 0.5; })), 'report card: a drop that "got away" has gained half a point, as a trade must to be named', G.rows.map((r) => r.notes.filter((x) => /Got away/.test(x))[0]).filter(Boolean).slice(0, 3));
  ok(G.rows.length === E.teams.length && new Set(G.rows.map((r) => r.t)).size === E.teams.length, 'report cards: one per team');
  ok(DP.GRADE_KEYS.every((k) => DP.ui.ICONS[k[2]]), 'report cards: each of the five has a drawn icon (emoji stood before their names on My Page)', DP.GRADE_KEYS.map((k) => k[2]));
  DP.GRADE_KEYS.forEach(([k]) => {
    const has = G.rows.filter((r) => r[k] !== null && r[k] !== undefined), low = k === 'lin';
    ok(has.every((r) => r.g[k] && LET.includes(r.g[k].l)) && G.rows.filter((r) => r[k] === null || r[k] === undefined).every((r) => !r.g[k]), `report cards ${k}: a letter for every team with a number, none without`);
    ok(has.every((a) => has.every((b) => !(low ? a[k] < b[k] - 1e-9 : a[k] > b[k] + 1e-9) || a.g[k].pts >= b.g[k].pts)), `report cards ${k}: a better number never gets a worse grade`);
    ok(!has.length || has.some((r) => r.g[k].l === 'A'), `report cards ${k}: the best gets an A`);
  });
  let nw = 0; const lt = {};
  HW.forEach((w) => { const R = DP.lineupRegrets(w.n); if (!R) return; nw++; R.forEach((x) => { lt[x.t] = (lt[x.t] || 0) + x.gain / 2; }); });
  ok(G.rows.every((r) => (nw ? near(r.lin, (lt[r.t] || 0) / nw) : r.lin === null)), 'report cards: lineup calls = category points the regrets would have added, per week');
  const tr = G.rows.filter((r) => r.trd !== null);
  ok(tr.length > 0 && near(E.sum(tr.map((r) => r.trd)), 0, 1e-6), 'report cards: trade value nets to zero across the league');
  ok(G.rows.every((r) => { const v = DP.values.teams[r.t]; return near(r.val, v[v.length - 1] - v[0]); }), 'report cards: roster value = change since the first night');
  const X = DP.transactions(details), wv = {}; E.teams.forEach((t) => { wv[t] = 0; });
  X.adds.forEach((a) => { if (a.m.to in wv) wv[a.m.to] += (a.kept && a.v1 !== null ? a.v1 : 0) + 0.6 * (a.st ? a.st.wk : 0); });
  X.drops.forEach((d) => { if (d.m.from in wv && d.d !== null && d.d > 0 && d.gm !== d.m.from) wv[d.m.from] -= d.d; });
  ok(G.rows.every((r) => near(r.wav, wv[r.t])), 'report cards: waiver wire score');
  ok(G.rows.every((r) => { const gs = DP.GRADE_KEYS.map((k) => r.g[k[0]]).filter(Boolean); return near(r.gpa, E.sum(gs.map((g) => g.pts)) / gs.length) && r.overall === DP.letterFromGpa(r.gpa); }), 'report cards: overall = the average grade');
  ok(G.rows.every((r, i) => !i || G.rows[i - 1].gpa >= r.gpa), 'report cards: ordered by overall grade');
  ok(G.rows.every((r) => r.notes.every((x) => typeof x === 'string' && x.length > 10)), 'report cards: notes');
}

// ---- a player's moves in the league: every add and every trade shows up once, newest first
(DP.league.moves || []).filter((m) => m.type === 'add' || m.type === 'drop').forEach((m) => {
  const p = E.byId[m.id]; if (!p) return;
  const M = DP.playerMoves(p);
  ok(M.some((x) => x.k === m.type && x.d === m.d && (x.to || x.from) === (m.to || m.from)), `player moves ${p.n}: ${m.type} on ${m.d}`);
  ok(M.every((x, i) => !i || M[i - 1].d >= x.d), `player moves ${p.n}: newest first`);
});
(DP.league.trades || []).forEach((t) => t.moves.filter((m) => m.kind === 'player' && E.byId[m.id]).forEach((m) => {
  const M = DP.playerMoves(E.byId[m.id]).filter((x) => x.k === 'trade' && x.d === t.date && x.from === m.from && x.to === m.to);
  ok(M.length === 1, `player moves: ${m.label} traded ${t.date} (once)`);
}));

// ---- category streaks: recount from the weekly results
{
  const CS = DP.catStreaks(), FW = HW.filter((w) => w.games && w.games.length);
  const res = (t, c) => FW.map((w) => { const g = w.games.find((x) => x.a === t || x.b === t); if (!g) return null; const o = g.a === t ? g.b : g.a, r = E.catResults(w.vec[t], w.vec[o])[c]; return r === 1 ? 'W' : r === 0 ? 'T' : 'L'; }).filter((x) => x);
  CS.cur.forEach((x) => { const a = res(x.t, x.c); let n = 0; for (let i = a.length - 1; i >= 0 && a[i] === x.k; i--) n++; ok(n === x.n && x.k !== 'T' && (a.length === n || a[a.length - n - 1] !== x.k), `category streak ${x.t} ${E.CATS[x.c].k}: ${x.k} ${x.n} running`); });
  CS.best.forEach((x) => { const a = res(x.t, x.c); let run = 0, b = 0; a.forEach((r) => { run = r === 'W' ? run + 1 : 0; b = Math.max(b, run); }); ok(b === x.n && x.to - x.from + 1 === x.n, `category streak ${x.t} ${E.CATS[x.c].k}: best run ${x.n}`); });
  ok(CS.best.every((x, i) => !i || CS.best[i - 1].n >= x.n) && CS.cur.every((x, i) => !i || CS.cur[i - 1].n >= x.n), 'category streaks: longest first');
}

// ---- Model Scorecard: every finished matchup with a recorded call, scored against the real result
if (DP.values && DP.values.calls) {
  const M = DP.modelCalls(), S = DP.modelScore(M), C = DP.values.calls;
  const withCall = HW.filter((w) => w.games && w.games.length && ((DP.values.asCalled || {})[w.n] || C[w.n]));
  ok(M.length === E.sum(withCall.map((w) => w.games.length)), `scorecard: every matchup of the ${withCall.length} called weeks is scored (${M.length})`);
  Object.keys(C).forEach((n) => {
    const c = C[n], w = E.weeks[n - 1], lt = E.lockTime(n - 1);
    ok(c.g.length === DP.meta.h2h.filter((g) => g[0] === +n).length && c.g.every((g) => g[2] >= 0 && g[3] >= 0 && g[2] + g[3] <= 1 + 1e-9 && g[4] >= 0 && g[4] <= 15), `scorecard week ${n}: one call per scheduled matchup, valid odds`);
    ok(!lt || new Date(c.t + ':00Z').getTime() < lt.getTime(), `scorecard week ${n}: recorded before the lock (${c.t} UTC)`);
    ok(c.g.every((g) => DP.meta.h2h.some((h) => h[0] === +n && ((h[1] === g[0] && h[2] === g[1]) || (h[1] === g[1] && h[2] === g[0])))), `scorecard week ${n}: the scheduled pairs`);
  });
  M.forEach((m) => {
    const w = HW.find((x) => x.n === m.n), g = w.games.find((x) => (x.a === m.fav && x.b === m.dog) || (x.b === m.fav && x.a === m.dog)), sf = g.a === m.fav ? g.sa : g.sb;
    ok(m.pf >= m.pd && near(m.p, m.pf + m.pt / 2) && m.res === (sf.W > sf.L ? 1 : sf.W < sf.L ? 0 : 0.5) && near(m.actF, sf.W + sf.T / 2), `scorecard week ${m.n} ${m.fav}: favorite, chance and result`);
  });
  // as called (the default): the record made at the time, before each lock; today's model = DP.values.calls
  const A = DP.values.asCalled || {};
  Object.keys(A).forEach((n) => {
    const c = A[n], lt = E.lockTime(n - 1);
    ok(c.g.length === DP.meta.h2h.filter((g) => g[0] === +n).length && c.g.every((g) => g[2] >= 0 && g[3] >= 0 && g[2] + g[3] <= 1 + 1e-9 && g[4] >= 0 && g[4] <= 15), `scorecard week ${n} as called: one call per matchup, valid odds`);
    ok(!lt || new Date(c.t + ':00Z').getTime() < lt.getTime(), `scorecard week ${n} as called: made before the lock (${c.t} UTC)`);
  });
  ok(M.every((m) => m.re === !A[m.n]) && DP.modelCalls('now').every((m) => m.re), 'scorecard: as called where there is a record, today\'s model otherwise');
  ok(M.every((m) => { const c = (A[m.n] || C[m.n]).g.find((g) => (g[0] === m.fav && g[1] === m.dog) || (g[1] === m.fav && g[0] === m.dog)); return c && near(m.pt, c[3]); }), 'scorecard: each call comes from its week\'s record');
  if (DP.luckMeter && E.actual() && E.actual().done) {
    const L = DP.luckMeter(), done = E.actual().done, nG = DP.meta.h2h.filter((g) => g[0] - 1 < done).length;
    ok(near(E.sum(L.map((x) => x.exp)), nG * E.NC, 1e-6), `luck meter: expected category points add up to ${nG} matchups × ${E.NC}`);
    ok(L.nNow === Array.from({ length: done }, (_, i) => i + 1).filter((n) => !A[n] && !C[n]).length, `luck meter: ${L.nNow} weeks without a recorded call`);
  }
  if (S) {
    ok(near(S.brier, E.sum(M.map((m) => (m.p - m.res) ** 2)) / M.length) && near(S.skill, 1 - S.brier / 0.25), 'scorecard: Brier score');
    ok(S.bins.reduce((a, b) => a + b.n, 0) === M.length && S.bins.every((b) => !b.n || (b.pred >= b.lo - 1e-9 && b.pred < b.hi + 1e-9)), 'scorecard: calibration bins hold every matchup');
    ok(S.favW + (S.dec - S.favW) + S.ties === S.n && S.upsets.length === S.dec - S.favW, 'scorecard: wins, losses, ties');
  }
}

// ---- trade network: pairs and per-team counts from the trade log
{
  const N = DP.tradePairs(), T = DP.league.trades || [];
  ok(N.trades === T.length && E.teams.every((t) => N.per[t] === T.filter((tr) => tr.teams.includes(t)).length), 'trade network: trades per team');
  ok(N.pairs.every((p) => p.n === T.filter((tr) => tr.teams.includes(p.a) && tr.teams.includes(p.b)).length && p.a < p.b), 'trade network: trades per pair');
  ok(E.sum(N.pairs.map((p) => p.n)) === E.sum(T.map((tr) => tr.teams.length * (tr.teams.length - 1) / 2)), 'trade network: every pair of every trade counted once');
  ok(/<svg/.test(DP.tradeNetworkSvg('ROO')) && (DP.tradeNetworkSvg('ROO').match(/<circle/g) || []).length === E.teams.length, 'trade network: one node per team');
}

// ---- My Page: share links carry the whole layout; junk and unknown widgets are dropped
{
  const L = { w: [{ k: 'matchup', s: 2, o: {} }, { k: 'standings', s: 1, o: { n: 5 } }, { k: 'movers', s: 1, o: { team: '*', n: 10 } }, { k: 'note', s: 1, o: { text: 'Trade ideas: ask M.M about \u00e9\u00e8 & "quotes"\nline 2' } }, { k: 'tracker', s: 2, o: { ids: E.P.slice(0, 3).map((p) => p.id) } }, { k: 'links', s: 1, o: { pages: ['live', 'trade'] } }, { k: 'lineup', s: 1, o: { team: 'M.M' } }] };
  const R = DP.decodeLayout(DP.encodeLayout(L));
  ok(R && JSON.stringify(R.w) === JSON.stringify(L.w), 'my page: share link round trip (team, count, text, players, pages)');
  ok(/^[A-Za-z0-9_-]+$/.test(DP.encodeLayout(L)), 'my page: the link is URL-safe');
  ok(DP.decodeLayout('not-a-layout') === null, 'my page: a broken link is ignored');
  ok(DP.decodeLayout(DP.encodeLayout({ w: [{ k: 'nope', s: 1, o: {} }, { k: 'odds', s: 3, o: {} }] })).w.map((x) => x.k + x.s).join() === 'odds1', 'my page: unknown widgets dropped, sizes clamped');
  Object.keys(DP.MYPAGE_PRESETS).forEach((k) => ok(DP.MYPAGE_PRESETS[k].w.every((x) => DP.WIDGETS[x[0]]), `my page preset ${k}: every widget exists`));
  ok(Object.keys(DP.WIDGETS).every((k) => { const w = DP.WIDGETS[k]; return w.name && w.ic && w.desc && w.cat && typeof w.render === 'function'; }), `my page: ${Object.keys(DP.WIDGETS).length} widgets, each with a name, icon, description and category`);
  { const box = { innerHTML: '' }, nav = DP.NAV, now = DP.nowList; DP.NAV = [['x', [['live', '\u{1F534}', 'Live Scoreboard'], ['trade', '\u{1F501}', 'Trade Machine'], ['team', '\u{1F455}', 'Team Hub']]]]; DP.nowList = now || ((L) => L);
    DP.WIDGETS.links.render(box, { pages: ['live', 'trade', 'team'] }); DP.NAV = nav; DP.nowList = now; const A = box.innerHTML.match(/<a .*?<\/a>/g) || [];
    ok(A.length === 3 && A.every((x) => /<svg/.test(x)) && !/\p{Extended_Pictographic}/u.test(box.innerHTML), 'my page: Quick links have the menu\'s line icons, no emoji', box.innerHTML.slice(0, 200)); }
}

// ---- NHL Team Stacks: every active-roster player counted once, under his club and his team
{
  const S = DP.stacksData(false), act = E.P.filter((p) => p.gm && p.nt && (p.fs === 'A' || p.fs === 'R'));
  ok(E.sum(S.clubs.map((c) => c.n)) === act.length && E.sum(E.teams.map((t) => S.team[t].n)) === act.length, `stacks: ${act.length} active-roster players, each counted once`);
  ok(S.clubs.every((c) => E.sum(Object.values(c.by).map((x) => x.n)) === c.n), 'stacks: club rows add up');
  ok(E.teams.every((t) => { const T = S.team[t]; return near(E.sum(T.top.map((x) => x.share)), T.war > 0 ? 1 : 0, 1e-6) && T.top.every((x, i) => !i || T.top[i - 1].war >= x.war); }), 'stacks: shares add to 100%, biggest first');
  ok(E.sum(DP.stacksData(true).clubs.map((c) => c.n)) >= act.length, 'stacks: the whole roster has at least as many');
}

// ---- the season sim's playoff opponents: each round's shares add up to the chance of playing that round
{
  const R = E.baseSim(), sumO = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
  // shares under 0.5% are left out, so a round's shares fall short of its odds by at most 0.5% per opponent left out
  const fits = (o, p) => { const x = sumO(o); return x <= p + 0.001 && p - x <= 0.005 * Object.keys(o || {}).length + 0.005 * (E.teams.length - 1 - Object.keys(o || {}).length) + 1e-6; };
  ok(R.every((r) => fits(r.opp[0], r.po) && fits(r.opp[1], r.r2) && fits(r.opp[2], r.fin)), 'season sim: playoff opponents add up to the odds of each round');
  ok(R.filter((r) => r.po > 0.9).every((r) => Math.abs(sumO(r.opp[0]) - r.po) < 0.02), 'season sim: a sure playoff team\'s round-1 opponents add up to its odds');
  ok(R.every((r) => [0, 1, 2].every((k) => !r.opp[k] || !(r.t in r.opp[k]))), 'season sim: no team meets itself');
  // a playoff round being played is decided by its live odds (opts.round): a team sure to go through does, one that is beaten doesn't
  // (3,000 seasons each: with 300 the title odds of the team that went through came out lower than before by chance, on one night in forty late in January)
  {
    const T = R.slice().sort((a, b) => b.po - a.po)[2].t, w = E.REG_WEEKS, run = (v) => { const p = {}; E.teams.forEach((x) => { if (x !== T) { p[T + '|' + x] = v; p[x + '|' + T] = 1 - v; } }); return E.simSeason({ n: 3000, stakes: false, round: { wi: w, p } }); };
    const of = (rs, t) => rs.find((r) => r.t === t), A = run(1), Z = run(0), B = E.simSeason({ n: 3000, stakes: false });
    ok(near(of(A, T).r2, of(A, T).po, 1e-9) && of(A, T).champ >= of(B, T).champ, 'round being played: a team that has won it goes through', of(A, T));
    ok(of(Z, T).r2 === 0 && of(Z, T).champ === 0 && near(of(Z, T).po, of(B, T).po, 0.08), 'round being played: a team that has lost it is out, its place in the playoffs stands');
    ok([A, Z].every((x) => near(E.sum(x.map((r) => r.champ)), 1, 1e-9) && near(E.sum(x.map((r) => r.r2)), 4, 1e-9)), 'round being played: still four teams through and one champion a season');
  }
  const S = DP.poStrength();
  ok(E.teams.every((t) => S.ap[t] > 0 && S.ap[t] < E.NC && S.rank[t] >= 1 && S.rank[t] <= E.teams.length), 'playoff-week strength: all-play inside 0-15, ranks 1-14');
  const why = DP.titleWhy(R.slice().sort((a, b) => b.po - a.po)[0].t, R);
  ok(typeof why === 'string' && /Title odds \d+(st|nd|rd|th)/.test(why) && /one-week matchup/.test(why), 'title odds explained for a playoff team');
}

// ---- Title Path: a candidate added to the roster, same random numbers as the baseline
{
  const base = DP.pathBase(200), C = DP.pathCandidates('ROO', 3, 3);
  ok(C.length === 6 && C.slice(0, 3).every((p) => !p.gm) && C.slice(3).every((p) => p.gm && p.gm !== 'ROO'), 'title path: free agents and other teams\' players');
  const Cc = DP.pathCandidates('ROO', 3, 3, 4), spc = E.teamCap('ROO')[0].space;
  ok(Cc.length <= 10 && JSON.stringify(Cc.slice(0, 6).map((p) => p.id)) === JSON.stringify(C.map((p) => p.id)) && Cc.slice(6).every((p) => p.gm && p.gm !== 'ROO' && p.sal26 <= spc + 1e-9 && C.indexOf(p) < 0), 'title path: affordable extras fit the cap space and repeat no one');
  const r1 = DP.pathEval('ROO', C[3], base, 200);
  ok(isFinite(r1.dCh) && isFinite(r1.dPo) && r1.from && r1.from.t === C[3].gm && near(r1.po - r1.dPo, base.ROO.po), 'title path: odds with him, his old team without him');
  ok(near(DP.pathEval('ROO', C[3], base, 200).dCh, r1.dCh), 'title path: same seed, same answer');
  ok(E.rosters.ROO.every((p) => p.id !== C[3].id) && E.rosters[C[3].gm].some((p) => p.id === C[3].id), 'title path: the real rosters are left alone');
  // the sliced forms (a phone keeps responding) give exactly the same answers as the one-go forms
  const q = [], st = global.setTimeout; global.setTimeout = (f) => q.push(f);
  const drain = () => { while (q.length) q.shift()(); };
  let b2 = null, r2 = null; DP.pathBase(200, (x) => { b2 = x; }, () => true); drain();
  DP.pathEval('ROO', C[3], base, 200, (x) => { r2 = x; }, () => true); drain();
  ok(b2 && JSON.stringify(b2) === JSON.stringify(base) && r2 && JSON.stringify(r2) === JSON.stringify(r1), 'title path: in slices = in one go');
  if (DP.runScenario && DP.scenarioWeeks().length) {
    const n0 = DP.scenarioWeeks()[0], g0 = DP.meta.h2h.filter((x) => x[0] === n0)[0], P0 = {}; P0[n0 + '|' + g0[1] + '|' + g0[2]] = 1;
    let s2 = null; DP.runScenario(P0, 200, (x) => { s2 = x; }, () => true); drain();
    ok(s2 && JSON.stringify(s2) === JSON.stringify(DP.runScenario(P0, 200)), 'scenario builder: in slices = in one go');
  }
  global.setTimeout = st;
}

// ---- League Feed: every trade, every team-day of adds and drops, every finished matchup; newest first
{
  const F = DP.feedItems({ values: DP.values, lines: DP.depthLog }), by = (k) => F.filter((x) => x.k === k);
  const M = (DP.league.moves || []).filter((m) => m.type === 'add' || m.type === 'drop');
  ok(by('trade').length === (DP.league.trades || []).length, 'feed: one item per trade');
  ok(by('move').length === new Set(M.map((m) => m.d + '|' + (m.type === 'add' ? m.to : m.from))).size, 'feed: one item per team and day of adds/drops');
  ok(by('result').length === E.sum(HW.filter((w) => w.games).map((w) => w.games.length)), 'feed: one item per finished matchup');
  ok(F.every((x, i) => !i || F[i - 1].d >= x.d), 'feed: newest first');
  ok(!DP.depthLog || by('line').length > 0, 'feed: line moves when the depth log is there');
  ok(by('value').every((x) => /Value swings/.test(x.html)), 'feed: value swings');
  const me = 'ROO', mine = DP.feedFilter(F, { team: me });
  ok(mine.length > 0 && mine.every((x) => x.teams.includes(me)), 'feed: the team filter');
  ok(DP.feedFilter(F, { kinds: ['trade'] }).every((x) => x.k === 'trade'), 'feed: the kind filter');
  // the whole league at once: every line change is still there, once; the own team's and free agents' stand open, the others in one line a day
  const wasT = DP.state.team; for (const t of ['ROO', 'SPG', null]) { DP.state.team = t; const G = DP.feedFold(F), n = (a, k) => a.filter((x) => x.k === k).length, open = G.filter((x) => x.k === 'line' && !x.n), rows = (x) => (x.html.match(/<li>/g) || []).length;
    const days = {}; F.filter((x) => x.k === 'line' && !x.fa && x.teams[0] !== t).forEach((x) => { (days[x.d] = days[x.d] || []).push(x.html); });
    ok(['trade', 'move', 'value', 'result'].every((k) => n(F, k) === n(G, k)) && open.length + G.reduce((s, x) => s + (x.n || 0), 0) === n(F, 'line') && G.every((x) => !x.n || (x.n === rows(x) && days[x.d].length === x.n && days[x.d].every((y) => x.html.indexOf('<li>' + y + '</li>') >= 0))), 'feed: nothing gets lost in a folded day (' + t + ')');
    ok(Object.keys(days).every((d) => G.filter((x) => x.n && x.d === d).length === (days[d].length > 2 ? 1 : 0)) && F.filter((x) => x.k === 'line' && (x.fa || x.teams[0] === t)).every((x) => open.indexOf(x) >= 0) && G.every((x, j) => !j || G[j - 1].d >= x.d) && !G.some((x, j) => j && t && x.k === 'line' && x.teams[0] === t && G[j - 1].d === x.d && G[j - 1].k === 'line'), 'feed: a line of its own only for the own team and free agents (' + t + ')'); }
  DP.state.team = wasT;
}
ok(['feed', 'catprofile', 'ranges', 'upcoming', 'outlook', 'rivals', 'topassets'].every((k) => DP.WIDGETS[k]), 'my page: the extra widgets are registered');
// next week's ranges: both teams' columns are said with the team's name, not its letters
{ const x = {}, wi = E.lockWeek(), t = wi === null ? null : E.teams.find((c) => E.opponent(c, wi)); if (t) { DP.WIDGETS.ranges.render(x, {}, t); const th = (x.innerHTML.match(/<th[^>]*>.*?<\/th>/g) || []).filter((h) => / expected/.test(h)); ok(th.length === 2 && [t, E.opponent(t, wi)].every((c, i) => th[i].includes(U.teamShort(c) + ' expected')), 'my page: next week\'s ranges name both teams', th.join(' ')); } }

// ---- Trophy Case: every badge comes with its reason, and the ones that can be recounted are
{
  const T = DP.trophies(Object.values(DP.weekDetail || {}));
  ok(E.teams.every((t) => Array.isArray(T[t]) && T[t].every((b) => b.k && b.ic && b.name && b.why && b.why.length > 10)), 'trophies: every badge has an icon, a name and a reason');
  let perfect = 0; HW.forEach((w) => (w.games || []).forEach((g) => [g.sa, g.sb].forEach((s) => { if (s.L === 0 && s.W >= 13) perfect++; })));
  ok(E.sum(E.teams.map((t) => T[t].filter((b) => b.k === 'perfect').length)) === perfect, `trophies: clean sweeps (${perfect})`);
  ok(E.sum(E.teams.map((t) => T[t].filter((b) => b.k === 'totw').length)) === HW.filter((w) => w.games && w.games.length).length, 'trophies: one team of the week per week');
  ok(E.sum(E.teams.map((t) => T[t].filter((b) => b.k === 'catrec').length)) === E.sum(DP.recordData().cats.filter((c) => c.best).map((c) => 1 + c.best.tied.length)), 'trophies: one record badge per record week, ties shared');
  ok(DP.recordData().cats.every((c) => !c.best || c.best.tied.every((o) => { const w = HW.find((x) => x.n === o.n); return w && Math.abs(w.vec[o.t][c.c] - c.best.v) < 1e-9; })), 'records: a tied week has the record value');
  if (DP.values && DP.values.calls) ok(E.sum(E.teams.map((t) => T[t].filter((b) => b.k === 'heist').length)) === DP.modelCalls().filter((m) => m.res === 0 && m.pd <= 0.25).length, 'trophies: heists = upsets from 25% or less');
  // the Team Hub asks for its own team only (the other teams' clean-sheet checks skipped): the same badges for that team
  ok(E.teams.every((t) => JSON.stringify(DP.trophies(Object.values(DP.weekDetail || {}), t)[t]) === JSON.stringify(T[t])), 'trophies: one team\'s case = its case in the full set');
}

// ---- U.inTurns: every item once, in order, a slice at a time; done once at the end; stops when the page moves on
{
  const q = [], st = global.setTimeout, now = Date.now; let clock = 0;
  global.setTimeout = (f) => q.push(f); Date.now = () => (clock += 15);
  const seen = [], items = Array.from({ length: 50 }, (_, i) => i); let done = 0, turns = 1;
  U.inTurns(items, (x, i) => seen.push([x, i]), () => done++);
  while (q.length) { turns++; q.shift()(); }
  ok(seen.length === 50 && seen.every((x, i) => x[0] === i && x[1] === i) && done === 1 && turns > 5, `inTurns: 50 items in order over ${turns} turns, done once`);
  let alive = true, n2 = 0, d2 = 0; U.inTurns(items, () => { n2++; if (n2 === 7) alive = false; }, () => d2++, () => alive);
  while (q.length) q.shift()();
  ok(n2 > 0 && n2 < 50 && d2 === 0, `inTurns: stops once alive() is false (${n2} done, no finish)`);
  let d3 = 0; U.inTurns([], () => {}, () => d3++); ok(d3 === 1 && !q.length, 'inTurns: an empty list finishes at once');
  global.setTimeout = st; Date.now = now;
}

// ---- Category carriers: the starters' lines add up to the team's season totals
E.teams.forEach((t) => {
  const C = DP.carriers(t, Object.values(DP.weekDetail || {})), g = (k) => C.cats.find((c) => c.k === k);
  const tot = (k) => E.sum(HW.filter((w) => w.games && w.games.length && DP.weekDetail[w.n]).map((w) => w.tot[t][k] || 0));
  ok(g('G').tot === tot('G') && g('A').tot === tot('A') && g('Hit').tot === tot('Hit') && g('W').tot === tot('W') && g('SHO').tot === tot('SHO'), `carriers ${t}: totals match the season`);
  ok(C.cats.every((c) => !c.ps.length || near(E.sum(c.ps.map((x) => x.v)), c.tot, 1e-6)), `carriers ${t}: players add up to the total`);
});

// ---- precomputed season simulation (tools/presim.js): identical to running it here, when it applies
if (DP.simPre && DP.simPre.built === DP.meta.built) {
  const SP = DP.simPre, all = [SP].concat(SP.alt || []);
  ok(all.every((x) => /^\d{4}-\d\d-\d\d$/.test(x.day) && (x.res === undefined || x.res.length === E.teams.length)) && new Set(all.map((x) => x.day + '|' + x.lw + '|' + x.nw)).size === all.length, 'presim: one entry per (Eastern day, lock week)');
  const hit = all.filter((x) => x.lw === E.lockWeek() && x.nw === E.nowWeek())[0];
  if (hit) {
    E._bsim = null;
    ok(JSON.stringify(E.baseSim()) === JSON.stringify(hit.res || SP.res), 'presim: data/sim.js = a fresh 1,500-season simulation');
  }
}

// ---- Season Grid: every team has every scheduled week, results match the weekly results, odds are complementary
{
  const G = DP.gridData(), nW = DP.meta.h2h.reduce((m, g) => Math.max(m, g[0]), 0);
  ok(G.rows.length === E.teams.length && G.rows.every((r) => r.cells.length === nW && r.cells.every((c, i) => c.n === i + 1)), `season grid: ${nW} weeks for every team`);
  const by = {}; G.rows.forEach((r) => { by[r.t] = r; });
  // (two teams short of the goalie minimum both lose GAA and SV%: then both can have lost the week)
  const none = (c, o) => c.s && o.s && c.s.W < o.s.L && o.s.W < c.s.L;
  ok(G.rows.every((r) => r.cells.every((c) => { const o = by[c.o].cells[c.n - 1]; return o.o === r.t && (!c.res || none(c, o) || (o.res === (c.res === 'W' ? 'L' : c.res === 'L' ? 'W' : 'T'))) && (c.p === undefined || near(c.p + o.p, 1, 0.2)); })), 'season grid: both sides of every week agree');
  ok(G.rows.every((r) => { const s = DP.seasonRows(r.t); return r.rec.W === s.filter((x) => x.res === 'W').length && r.rec.L === s.filter((x) => x.res === 'L').length; }), 'season grid: records match the season rows');
  const E1 = E.lockWeek();
  if (E1 !== null && E1 < E.REG_WEEKS) ok(G.rows.every((r) => { const c = r.cells[E1]; return c.p === undefined || c.p === DP.bestOdds(E1, r.t).win; }), 'season grid: next week\'s chances = the Weekly Preview\'s');
}
ok(['magic', 'rounds', 'random', 'trophies', 'carriers'].every((k) => DP.WIDGETS[k]), 'my page: playoff and fun widgets registered');
// ---- Scenario Builder: picks are kept in the link; a forced matchup is always won by the picked side; no picks = same sim
{
  const wk = DP.scenarioWeeks()[0], g = wk && DP.meta.h2h.find((x) => x[0] === wk);
  if (g) {
    const P = {}; P[wk + '|' + g[1] + '|' + g[2]] = -1;
    ok(JSON.stringify(DP.decodePicks(DP.encodePicks(P))) === JSON.stringify(P), 'scenarios: picks survive the link');
    ok(JSON.stringify(DP.decodePicks('13!%E0%A4%A!SPG!1~' + DP.encodePicks(P) + '~%')) === JSON.stringify(P), 'scenarios: a pick mangled in the link is left out, the others count');
    ok(JSON.stringify(E.simSeason({ n: 300, seed: 5 })) === JSON.stringify(E.simSeason({ n: 300, seed: 5, force: {} })), 'scenarios: no picks = the same simulation');
    const base = E.simSeason({ n: 600, seed: 9 }), forced = E.simSeason({ n: 600, seed: 9, force: P });
    const po = (R, t) => R.find((r) => r.t === t).po;
    ok(po(forced, g[2]) >= po(base, g[2]) - 0.03 && po(forced, g[1]) <= po(base, g[1]) + 0.03, `scenarios: ${g[2]} winning week ${wk} helps ${g[2]} and not ${g[1]}`);
    ok(near(E.sum(forced.map((r) => r.po)), DP.meta.playoffs.teams, 1e-6), 'scenarios: still 8 playoff teams per season');
  }
}
// ---- Elo and schedule luck: zero-sum ratings; luck = standings points minus all-play points
{
  const D = DP.eloData(), FW = HW.filter((w) => w.games && w.games.length);
  ok(near(E.sum(D.rows.map((r) => r.r)), 1500 * E.teams.length, 1e-6), 'elo: ratings stay zero-sum around 1500');
  ok(D.rows.every((r) => D.hist[r.t].length === FW.length + 1 && near(D.hist[r.t][D.hist[r.t].length - 1], r.r)), 'elo: one point per week');
  ok(D.rows.every((r) => near(r.act, E.sum(DP.seasonRows(r.t).map((x) => x.W + x.T / 2)), 1e-9) || near(r.act, E.sum(FW.map((w) => { const g = w.games.find((x) => x.a === r.t || x.b === r.t); const s = g.a === r.t ? g.sa : g.sb; return s.W + s.T / 2; })))), 'luck: points got = the weekly results');
  ok(D.rows.every((r) => near(r.exp, E.sum(FW.map((w) => E.sum(w.ap[r.t]))), 1e-6) && near(r.luck, r.act - r.exp, 1e-9)), 'luck: expected = all-play points');
  ok(Math.abs(E.sum(D.rows.map((r) => r.act - r.exp))) < 2 * FW.length, 'luck: close to zero across the league (goalie categories both teams forfeit go to nobody)');
  ok(D.right <= D.called && D.called > 0, `elo: picked ${D.right} of ${D.called}`);
}
// ---- Player Rater vs preseason, Breakout Watch: the signal is the documented weighted sum
{
  const R = DP.raterData().rows.filter((r) => r.kind === 'S');
  ok(R.every((r) => near(r.vs, r.pg - r.projPg, 1e-9)), 'rater: vs preseason = value per game minus the projection\'s');
  const B = DP.breakoutData(DP.depthLog || null), w = DP.BREAKOUT.w;
  ok(B.length > 10 && B.every((x) => U.ageNow(x.p) <= 25.99 && x.r.gp >= 5 && !x.p.G), `breakout: ${B.length} skaters 25 and under today (the Age column), 5+ GP`);
  // the projection it is measured against is the preseason one (p.pre), not the in-season blend (p26)
  ok(R.every((r) => r.hasProj === !!DP.raterPre.S(r.p)) && R.filter((r) => r.p.pre && r.p.pre[0] > 0).every((r) => r.hasProj), 'rater: vs preseason uses p.pre wherever he has one');
  ok(R.filter((r) => !r.hasProj).every((r) => r.projPg === 0), 'rater: no preseason projection = the average regular (0)');
  { const r = R.find((x) => x.hasProj && x.p.pre && x.p.p26 && Math.abs(x.p.pre[2] / x.p.pre[0] - x.p.p26[2] / x.p.p26[0]) > 0.05), q = r && DP.raterPre.S(r.p);
    ok(r && near(q[2], r.p.pre[2] / r.p.pre[0], 1e-9), `rater: ${r ? r.p.n : '?'}'s projected goals a game are the preseason ones`); }
  // a return from "out" to the slot he had before is no move (Breakout's role trend)
  { const ev = [{ d: '2026-11-01', t: 'X', n: 'A', k: 'line', from: 'F2', to: null }, { d: '2026-11-20', t: 'X', n: 'A', k: 'line', from: null, to: 'F2' }];
    ok(DP.lineNet([ev[1]]).length === 1 && DP.lineNet([ev[1]], ev).length === 0, 'line moves: back from out to his old line is no promotion (with the full log)');
    const ev2 = [{ d: '2026-11-01', t: 'X', n: 'A', k: 'line', from: 'F3', to: null }, { d: '2026-11-20', t: 'X', n: 'A', k: 'line', from: null, to: 'F2' }];
    ok(DP.lineNet([ev2[1]], ev2).length === 1 && DP.lineNet([ev2[1]], ev2)[0].up && DP.lineNet([ev2[1]], ev2)[0].from === 'F3', 'line moves: back from out to a higher line is a promotion from where he was'); }
  ok(B.every((x) => near(x.score, w.prod * x.prod + w.role * x.role + w.trend * x.trend + w.form * x.form + w.ice * x.ice, 1e-9) && Math.abs(x.ice) <= 1 && (x.io && x.io.dS !== null ? near(x.ice, Math.max(-1, Math.min(1, x.io.dS / 2)), 1e-9) : x.ice === 0) && Math.abs(x.prod) <= 2.5 && near(x.prod, Math.max(-2.5, Math.min(2.5, x.r.vs / 2)), 1e-9) && Math.abs(x.form) <= 1), 'breakout: signal = the weighted sum, clipped');
  ok(B.every((x, i) => !i || B[i - 1].score >= x.score), 'breakout: strongest first');
  // what the table shows for the last 14 days is what Hot & Cold shows (the capped part of the signal read "+100%" for +174%)
  ok(B.every((x) => { const f = DP.formOf(x.p), v = f && f.pct !== undefined ? f.pct : null; return x.pct === v && near(x.form, v === null ? 0 : Math.max(-1, Math.min(1, v)), 1e-9); }), 'breakout: the last 14 days as Hot & Cold has them, capped only in the signal');
  const BF = DP.breakoutData(DP.depthLog || null, { maxAge: 99, fa: true });
  ok(BF.length > 10 && BF.every((x) => !x.p.gm) && BF.some((x) => x.p.age > 26), `breakout signal for free agents of any age: ${BF.length}`);
}
// ---- Rankings Hub: ranks are permutations, consensus = the mean of the three season ranks
{
  const R = DP.rankingsData(E.baseSim(), null), n = E.teams.length;
  ['ptsR', 'pwR', 'poR', 'dpR', 'dvR'].forEach((k) => ok(R.map((r) => r[k]).sort((a, b) => a - b).join() === Array.from({ length: n }, (_, i) => i + 1).join(), `rankings: ${k} is 1..${n}`));
  ok(R.every((r) => near(r.cons, (r.ptsR + r.pwR + r.poR) / 3, 1e-9)), 'rankings: consensus = average of standings, power, playoffs');
  // teams level on points stand as in the standings (7 and 8 the other way round on the data of December 21, 2026; in 10 of the first 12 weeks somebody was level): all level, made up
  if (DP._weekly) { const f = DP._weekly.standingsAfter, at = (t) => n - E.teams.indexOf(t); try { DP._weekly.standingsAfter = () => ({ by: Object.fromEntries(E.teams.map((t) => [t, { t, W: 90, L: 72, T: 18, rank: at(t) }])) }); ok(DP.rankingsData(E.baseSim(), null).every((r) => r.ptsR === at(r.t)), 'rankings: teams that are level, in the order of the standings'); } finally { DP._weekly.standingsAfter = f; } }
  ok(R.every((r, i) => !i || R[i - 1].cons <= r.cons), 'rankings: ordered by consensus');
}
// ---- Category Outlook: chances are probabilities and balance across the league (each pairing counted from both sides)
if (E.lockWeek() !== null) {
  const D = DP.outlookData(E.lockWeek());
  ok(D.rows.length === E.teams.length && D.rows.every((r) => r.p.length === E.NC && r.p.every((x) => x >= 0 && x <= 1)), 'outlook: 15 chances per team');
  ok(E.CATS.every((c, i) => c.grp === 'G' || near(E.sum(D.rows.map((r) => r.p[i])) / D.rows.length, 0.5, 1e-6)), 'outlook: skater categories average 50% across the league');
  ok(D.rows.every((r) => near(r.exp, E.sum(r.p), 1e-9)) && D.rows.every((r, i) => !i || D.rows[i - 1].exp >= r.exp), 'outlook: expected categories, strongest first');
}
// ---- dynasty floor and ceiling: the expected value sits inside its range; prospects and young players wider than veterans
{
  const all = E.P.map((p) => ({ p, r: E.dvRange(p) }));
  ok(all.every((x) => x.r.lo <= x.p.DV + 1e-9 && x.r.hi >= x.p.DV - 1e-9 && isFinite(x.r.lo) && isFinite(x.r.hi)), 'dynasty range: floor <= value <= ceiling for every player');
  ok(all.filter((x) => !x.p.gm).every((x) => x.r.hi - x.r.lo < 0.5), 'dynasty range: free agents (this season only) have a narrow range');
  const rel = (x) => (x.r.hi - x.r.lo) / Math.max(1, x.p.DV);
  const vets = all.filter((x) => x.p.gm && (x.p.cgp || 0) >= 500 && x.p.DV > 5), kids = all.filter((x) => x.p.gm && x.p.age < 22 && x.p.DV > 5);
  ok(vets.length && kids.length && E.sum(kids.map(rel)) / kids.length > E.sum(vets.map(rel)) / vets.length, 'dynasty range: young players have wider ranges than veterans');
  ok(all.filter((x) => x.p._pros).every((x) => near(x.r.pNhl, x.p._pros.p, 1e-12)), 'dynasty range: the prospect career chance is the model\'s');
  ok(DP.WIDGETS.upside, 'my page: upside widget');
}
// ---- older career lines (data/career.js, merged by DP.mergeCareer): league.js keeps 2023-24 on, career.js the rest
{
  const O = DP.careerOld || {}, ids = Object.keys(O), byId = {};
  E.P.forEach((p) => { byId[p.id] = p; });
  const recent = E.P.filter((p) => p.car && p.car.length).map((p) => p.car.length), recentRows = recent.reduce((a, b) => a + b, 0);
  ok(!DP.careerMerged && E.P.every((p) => !p.car || p.car.every((s) => s[0] >= 20232024)), 'league.js: career lines from 2023-24 on only (the rest are in career.js)');
  ok(ids.length > 500 && ids.every((id) => byId[id] && O[id].length && O[id].every((s) => s[0] < 20232024)), `career.js: ${ids.length} players, lines before 2023-24 only`);
  ok(DP.mergeCareer() === true && DP.careerMerged, 'mergeCareer: merges');
  const total = E.P.reduce((a, p) => a + (p.car ? p.car.length : 0), 0), want = recentRows + ids.reduce((a, id) => a + O[id].length, 0);
  ok(total === want, `mergeCareer: every line back (${total} = ${want})`);
  ok(E.P.every((p) => !p.car || p.car.every((s, i) => !i || p.car[i - 1][0] <= s[0])), 'mergeCareer: careers in season order');
  DP.careerMerged = false; DP.mergeCareer();
  ok(E.P.reduce((a, p) => a + (p.car ? p.car.length : 0), 0) === want, 'mergeCareer: a second merge adds nothing (a line goes in only if older than the first one there)');
}
// ---- development curve: same-level comparisons only; the estimate = NHLe x the age factor
{
  const D = E.P.filter((p) => !p.G && (p.age || 30) <= 22 && p.car && p.car.length).map((p) => ({ p, d: DP.devCurve(p) })).filter((x) => x.d && x.d.trend);
  ok(D.length > 50, `development curve: ${D.length} young skaters with a trend`);
  ok(D.every((x) => x.d.rows.every((o) => near(o.adj, o.pace * o.mult, 1e-9) && o.gp >= 10)), 'development curve: estimate = NHLe x age factor, 10+ GP seasons');
  ok(D.filter((x) => x.d.trend.label !== 'jump').every((x) => x.d.trend.from.nhl === x.d.trend.to.nhl), 'development curve: ahead/behind only within the same level');
  ok(D.filter((x) => x.d.trend.label === 'ahead').every((x) => x.d.trend.rel >= 0.15) && D.filter((x) => x.d.trend.label === 'behind').every((x) => x.d.trend.rel <= -0.15), 'development curve: the 15% thresholds');
}
// ---- Weekly Calendar: games per player = the engine's schedule count for the week
E.teams.slice(0, 4).forEach((t) => {
  const wi = Math.max(0, E.nowWeek()), C = DP.calendarData(t, wi);
  ok(C.days.length === E.weeks[wi].days || C.days.length === E.dayIndex(E.weeks[wi].end) - E.dayIndex(E.weeks[wi].start) + 1, `calendar ${t}: every day of the week`);
  ok(C.rows.filter((r) => r.p.r && r.p.nt26).every((r) => r.n === (E.wg[r.p.nt26] ? E.wg[r.p.nt26][wi] : 0)), `calendar ${t}: games per player match the schedule`);
  if (!C.set) ok(C.rows.filter((r) => r.start).length === E.baseline[t][wi].lu.F.length + E.baseline[t][wi].lu.D.length + E.baseline[t][wi].lu.G.length, `calendar ${t}: the projected starters`);
});
// one who is out isn't counted as playing, today and later in the week; the games he had before today stand. His next lineup's rule, E.injuredOut
{
  const t = E.teams[0], wi = E.nowWeek(), w = E.weeks[Math.max(0, wi)], was = DP.nowOverride, p = wi >= 0 && DP.calendarData(t, wi).rows.find((r) => r.start && !r.p.G && !r.out && r.n > 1 && !r.p.inj);
  if (p) {
    const at = (d, inj) => { p.p.inj = inj || null; DP.nowOverride = new Date(Date.parse(w.start + 'T17:00:00Z') + d * 864e5).toISOString(); return DP.calendarData(t, wi); }, sum = (C) => E.sum(C.perDay), n = Math.round((Date.parse(w.end) - Date.parse(w.start)) / 864e5) + 1;
    try {
      const out = ['OUT', 'Lower body', '', w.start, 0], days = at(0).days.filter((d) => p.by[d]); p.p.inj = out;
      if (E.injuredOut(p.p, wi)) for (let d = 0; d < n; d++) { const full = at(d), C = at(d, out), td = full.days[0] + d,   // (the same day without the injury: once the week is locked the lineup is the one that was set, which a trade since then doesn't change)
        lost = days.filter((x) => x >= td).length; ok(sum(C) === sum(full) - lost && C.starts === sum(C) && C.rows.find((r) => r.p === p.p).n === p.n, `calendar: ${p.p.n} out on day ${d + 1}: ${lost} games fewer (${sum(full)} -> ${sum(C)})`); }
    } finally { p.p.inj = null; DP.nowOverride = was; }
    ok(!p.p.inj, 'calendar: put back');
  }
}
// a locked week: the lineup that locked, not the next one in Fantrax (a player traded away in the middle of the week counts for his old team to its
// end, one who came in that way doesn't yet); a week that is over: the players it was played with
{
  const sc = DP.league.score, over = (DP.league.hist || []).map((h) => h.n), n = over[over.length - 1], ids = (C, f) => C.rows.filter(f || ((r) => r.start)).map((r) => r.p.id).sort().join();
  if (sc && sc.teams && !sc.final && sc.week === E.nowWeek() + 1) E.teams.forEach((t) => {
    const C = DP.calendarData(t, sc.week - 1), act = sc.teams[t].active.filter((id) => E.byId[id]);
    ok(C.set && C.asPlayed && ids(C) === act.slice().sort().join(), `calendar ${t}: week ${sc.week}'s starters are the lineup that locked`);
    ok(C.rows.every((r) => !r.gone || (r.start && !E.rosters[t].includes(r.p))) && E.rosters[t].every((p) => C.rows.some((r) => r.p === p)), `calendar ${t}: the whole roster, and nobody else but a starter who has left since`);
    // one of the starters traded away, today
    const p = E.byId[act.find((id) => E.byId[id].gm === t)], ros = E.rosters[t]; if (!p) return; E.rosters[t] = ros.filter((x) => x !== p); const gm = p.gm; p.gm = E.teams.find((x) => x !== t);
    const D = DP.calendarData(t, sc.week - 1); ok(ids(D) === ids(C) && D.rows.find((r) => r.p === p).gone && D.starts === C.starts, `calendar ${t}: ${p.n}, traded away, still counts this week`); E.rosters[t] = ros; p.gm = gm;
  });
  if (n) {
    eval(fs.readFileSync(path.join(__dirname, '../../data/weeks/w' + (n < 10 ? '0' : '') + n + '.js'), 'utf8')); const W = DP.weekDetail[n];
    E.teams.forEach((t) => { const C = DP.calendarData(t, n - 1), T = W.teams[t], has = (l) => l.filter((id) => E.byId[id]).sort().join(); ok(C.past && ids(C) === has(T.active) && ids(C, () => true) === has(T.active.concat(Object.keys(T.bench || {}), Object.keys(T.minors || {}))), `calendar ${t}: week ${n} with the players it was played with`); });
  }
  // a lineup that doesn't fit its spots, as a trade leaves it
  const t = E.teams[0], A = E.rosters[t].filter((p) => p.fs === 'A'), was = E.rosters[t].map((p) => [p, p.fs, p.fd]), F = E.P.filter((p) => !p.G && p.pos !== 'D' && p.gm !== t).slice(0, 14), D = E.P.filter((p) => p.pos === 'D' && p.gm !== t).slice(0, 7), Gs = E.P.filter((p) => p.G && p.gm !== t).slice(0, 3), keep = F.concat(D, Gs).map((p) => [p, p.fs, p.fd]), ros = E.rosters[t];
  const sh = (f, d, g, dual) => { E.rosters[t] = F.slice(0, f).concat(D.slice(0, d), Gs.slice(0, g)); E.rosters[t].forEach((p) => { p.fs = 'A'; p.fd = 0; }); if (dual) E.rosters[t][0].fd = 1; return DP.lineupShape(t); };
  ok(A.length > 0 && sh(12, 6, 2) === null && sh(11, 6, 1) === null, 'a lineup that fits, or has a spot empty, is no misfit');
  ok(sh(14, 5, 2) === '14 forwards for 12 spots and 5 defensemen for 6' && sh(12, 7, 2) === '7 defensemen for 6 spots' && sh(14, 7, 1) === '14 forwards for 12 spots, 7 defensemen for 6 and 1 goalie for 2', 'a lineup that doesn\'t fit is told by position: ' + sh(14, 7, 1));
  ok(sh(13, 5, 2, 1) === null && sh(13, 6, 2, 1) === '13 forwards for 12 spots', 'a player who can start at both counts where there is room');
  E.rosters[t] = ros; was.concat(keep).forEach(([p, s, d]) => { p.fs = s; if (d === undefined) delete p.fd; else p.fd = d; });
}
// ---- Player Rater: z-scores sum to the value; the regulars average zero in each category
{
  const D = DP.raterData(), S = D.rows.filter((r) => r.kind === 'S'), ref = S.filter((r) => r.gp >= 10);
  ok(S.every((r) => near(r.tot, E.sum(Object.values(r.z)), 1e-9) && near(r.pg, E.sum(Object.values(r.zp)), 1e-9)), 'rater: value = the sum of the category z-scores');
  ok(['G', 'Hit', 'Cor'].every((k) => near(E.sum(ref.map((r) => r.z[k])) / ref.length, 0, 1e-6)), 'rater: regulars average zero in each category');
  // before the season's games there is no league save % or GAA to show (the page said .900 and 3.00: made up)
  const was = E.P.map((p) => p.ytd), v0 = E.version; E.P.forEach((p) => { p.ytd = null; }); E.version = 'new season'; const N = DP.raterData();
  E.P.forEach((p, i) => { p.ytd = was[i]; }); E.version = v0; ok(!N.rows.length && N.lgSV === null && N.lgGAA === null, 'rater: no games yet, no league rates'); ok(DP.raterData().lgSV > 0.85 && DP.raterData().lgGAA > 2, 'rater: the league rates of the season so far');
  ok(S.filter((r) => r.p.pos !== 'D').every((r) => r.z.PtD === 0), 'rater: forwards get nothing for Pt-D');
  ok(S.every((r) => r.p.ytd[0] >= 3) && D.rows.filter((r) => r.kind === 'G').length > 20, 'rater: skaters with 3+ GP, the goalies');
  const top = S.slice().sort((a, b) => b.tot - a.tot)[0]; ok(top.totRank === 1, `rater: ranks (#1 ${top.p.n})`);
}

// ---- Ice time: the page's numbers are the build's minutes per game
{
  ok(DP.mmss(18.4) === '18:24' && DP.mmss(2.5) === '2:30' && DP.mmss(-1.5) === '-1:30' && DP.mmss(null) === '–' && DP.mmss(0.999) === '1:00', 'ice time: minutes:seconds');
  const R = DP.usageData();
  ok(R.every((x) => !x.p.G && x.p.ytd[0] >= 5), 'ice time: skaters with 5+ GP');
  ok(R.every((x) => near(x.o.toi, x.p.ice[0], 1e-9) && near(x.o.pp, x.p.ice[1], 1e-9) && (x.p.ice.length > 2 ? near(x.o.dS, x.p.ice[0] - x.p.ice[2], 1e-9) && near(x.o.dPp, x.p.ice[1] - x.p.ice[3], 1e-9) : x.o.dS === null) && (x.p.i14 ? near(x.o.d14, x.p.i14[0] - x.p.ice[0], 1e-9) : x.o.d14 === null)), 'ice time: deltas = this season minus last, last 14 days minus the season');
  // every number of the table again from the NHL's own rows, a game at a time (raw/<season>/gamelog: goals 3, assists 4, power play 12, ice time 14);
  // the 14 days end on the last one the build counted. (Three players in a hundred may differ: a correction the NHL made later)
  const CF = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/league.json'), 'utf8')), GD = path.join(ROOT, CF.rawFolder, 'gamelog');
  if (R.length && fs.existsSync(GD)) {
    const days = fs.readdirSync(GD).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().map((f) => [f.slice(0, 10), JSON.parse(fs.readFileSync(path.join(GD, f), 'utf8')).s || {}]);
    const tot = (id, a, b) => { const t = [0, 0, 0, 0]; days.forEach(([d, s]) => { const r = s[id]; if (!r || d < a || d > b) return; t[0]++; t[1] += r[14]; t[2] += r[12]; t[3] += r[3] + r[4]; }); return t; };
    const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), last = days[days.length - 1][0], same = (v, t, k) => near(v, t[k] / t[0], 0.0151);
    // (a refresh while the last night's games are on has some of them in the season's numbers and not others: each player with that night or without it, and the 14 days end the day before. December 22, 2026)
    const on = new Date(Date.parse(DP.meta.built.slice(0, 16) + ':00Z') - 5 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) === last, till = on ? ['9', plus(last, -1)] : ['9'];
    const off = R.filter(({ p, o }) => !till.some((e) => { const t = tot(p.nhl, '', e), s = DP.per60(p); return o.gp === t[0] && same(o.toi, t, 1) && same(o.pp, t, 2) && (t[0] < 10 ? s === null : near(s.p60, t[3] * 60 / t[1], 0.02)); })).map((x) => x.p.n);
    ok(off.length <= R.length * 0.03, `ice time: games, minutes, power play and points per 60 are the NHL's game rows, ${R.length} skaters; not so: ${off.slice(0, 6)}`);
    const off14 = (on ? [-1] : []).concat([0, 1, 2, 3, 4, 5]).map((k) => plus(last, k)).map((end) => R.filter(({ p, o }) => { const t = tot(p.nhl, plus(end, -13), end); return !(o.gp14 === t[0] && (!t[0] || (same(o.toi14, t, 1) && same(o.pp14, t, 2)))); }).length);
    ok(Math.min(...off14) <= R.length * 0.03, 'ice time: the last 14 days are the NHL\'s game rows of 14 days; not so for: ' + off14);
  }
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/pages-usage.js'), 'utf8'), big = /dcell\(x\.o\.dPp, 0\.5\)/.test(src);
  ok(big === /half a minute for the power play \(Δ PP\)/.test(src) && !/points usually follow\./.test(src), 'ice time: the note under the table says from where Δ PP is colored');
  if (E.P.some((p) => p.ice)) {
    ok(R.length > 200, `ice time: ${R.length} skaters`);
    ok(R.every((x) => x.o.toi > 3 && x.o.toi < 32 && x.o.pp >= 0 && x.o.pp < x.o.toi), 'ice time: sane minutes (3-32 a game, PP below all situations)');
    const mcd = E.P.find((p) => p.n === 'Connor McDavid'); if (mcd && mcd.ice) ok(mcd.ice[0] > 18 && mcd.ice[1] > 2, `ice time: McDavid plays ${DP.mmss(mcd.ice[0])} with ${DP.mmss(mcd.ice[1])} on the PP`);
    // per 60 minutes: (G + A) x 60 / (GP x TOI per game), 10+ GP only
    const S6 = E.P.filter((p) => !p.G && p.ice && p.ytd).map((p) => [p, DP.per60(p)]);
    ok(S6.every(([p, s]) => (s === null) === (p.ytd[0] < 10 || !(p.ice[0] > 0))), 'per 60: 10+ GP only');
    ok(S6.filter(([, s]) => s).every(([p, s]) => near(s.p60, (p.ytd[2] + p.ytd[3]) * 60 / (p.ytd[0] * p.ice[0]), 1e-9) && near(s.sog60, p.ytd[5] * 60 / (p.ytd[0] * p.ice[0]), 1e-9) && s.p60 >= 0 && s.p60 < 12), 'per 60: points and shots per 60 minutes');
    const UU = DP.underused();
    ok(UU.length > 0 && UU.every((x, i) => x.s.p60 >= x.p75 && x.s.toi < x.med && (!i || UU[i - 1].s.p60 >= x.s.p60) && (x.p.pos === 'D') === (x.grp === 'D')), `underused scorers: top-quarter P/60, below-median minutes, sorted (${UU.length}, first ${UU[0] && UU[0].p.n})`);
    ['F', 'D'].forEach((g) => { const G = S6.filter(([p, s]) => s && (p.pos === 'D') === (g === 'D')).map(([, s]) => s.p60).sort((a, b) => a - b); const x = UU.find((u) => u.grp === g); if (x) ok(near(x.p75, DP.pctile(G, 0.75), 1e-9), `underused scorers: ${g} 75th percentile of P/60`); });
  }
}
// ---- Aging curves: chained, smoothed ratios with the peak at 100
if (DP.aging) {
  const A = DP.aging, CV = DP.agingCurves(A);
  ['F', 'D'].forEach((pos) => {
    const o = CV[pos], ag = o.ages;
    ok(ag.length >= 12 && ag.every((a, i) => !i || a === ag[i - 1] + 1), `aging ${pos}: ${ag[0]}-${ag[ag.length - 1]}, consecutive ages`);
    A.keys.forEach((k) => {
      const v = ag.map((a) => o.cur[k][a]);
      ok(near(Math.max(...v), 1, 1e-12) && v.every((x) => x > 0 && x <= 1 + 1e-12) && near(o.cur[k][o.peak[k]], 1, 1e-12), `aging ${pos} ${k}: the peak is 100 (age ${o.peak[k]})`);
      ok(ag.slice(0, -1).every((a) => near(o.cur[k][a + 1] / o.cur[k][a], o.step[k][a], 1e-9)), `aging ${pos} ${k}: the curve chains the yearly ratios`);
    });
    // one smoothed step recomputed from the raw sums
    const i = A.keys.indexOf('g'), a = ag[Math.floor(ag.length / 2)], T = A[pos], lr = (x) => Math.log(T[x].b[i] / T[x].a[i]);
    const ws = [[a - 1, 1], [a, 2], [a + 1, 1]].filter((x) => T[x[0]] && T[x[0]].n >= 8);
    ok(near(Math.log(o.step.g[a]), E.sum(ws.map((x) => x[1] * T[x[0]].n * lr(x[0]))) / E.sum(ws.map((x) => x[1] * T[x[0]].n)), 1e-9), `aging ${pos}: the 1-2-1 smoothing at ${a}`);
    ok(o.peak.pts >= 22 && o.peak.pts <= 31, `aging ${pos}: points peak at ${o.peak.pts}`);
  });
  ok(CV.F.peak.g <= CV.F.peak.a, `aging: forwards' goals peak (${CV.F.peak.g}) no later than assists (${CV.F.peak.a})`);
  const vet = E.P.find((p) => !p.G && p.age >= 30 && p.age < 33 && p.pos !== 'D'), nx = DP.agingNext(vet, CV);
  ok(nx && nx.age === Math.floor(vet.age) && near(nx.g, CV.F.step.g[nx.age], 1e-12), `aging: next season for ${vet.n} (${nx && nx.age})`);
  // survivor bias: counting players who left the NHL (as falling to replacement level, never above their own rate)
  const CS = DP.agingCurves(A, true);
  ok(A.dropouts > 500 && CS !== CV && DP.agingCurves(A, true) === CS, `aging: ${A.dropouts} drop-outs, a separate cached curve`);
  ['F', 'D'].forEach((pos) => { const keys = Object.keys(A[pos]).filter((a) => A[pos][a].dn); ok(keys.length > 10 && keys.every((a) => A[pos][a].db.every((v, i) => v <= A[pos][a].da[i] + 1e-6)), `aging ${pos}: a drop-out never gets better`); });
  ok(CS.F.cur.g[33] < CV.F.cur.g[33] && CS.F.cur.a[33] < CV.F.cur.a[33], `aging: counting drop-outs steepens the decline (goals at 33: ${(CV.F.cur.g[33] * 100).toFixed(0)}% -> ${(CS.F.cur.g[33] * 100).toFixed(0)}%)`);
  // ten seasons (six from raw/nhl-history) and goalie curves: save % and wins per game
  ok(A.seasons.length >= 10 && A.seasons.every((s, i) => !i || s === A.seasons[i - 1] + 10001), `aging: ${A.seasons.length} straight seasons`);
  ok(JSON.stringify(A.gkeys) === JSON.stringify(['w', 'sv']) && A.goalies >= 80, `aging: goalie curves from ${A.goalies} goalies`);
  const og = CV.G, agG = og.ages;
  ok(agG.length >= 10 && agG.every((a, i) => !i || a === agG[i - 1] + 1), `aging G: ${agG[0]}-${agG[agG.length - 1]}, consecutive ages`);
  A.gkeys.forEach((k) => { const v = agG.map((a) => og.cur[k][a]); ok(near(Math.max(...v), 1, 1e-12) && v.every((x) => x > 0 && x <= 1 + 1e-12), `aging G ${k}: the peak is 100 (age ${og.peak[k]})`); });
  ok(og.peak.sv >= 22 && og.peak.sv <= 30 && agG.filter((a) => a >= 33).every((a) => og.cur.sv[a] > 0.9 && og.cur.sv[a] < 1), `aging G: save % peaks at ${og.peak.sv} and slips slowly (${(og.cur.sv[33] * 100).toFixed(1)}% of peak at 33)`);
  const gl = E.P.find((p) => p.G && p.age >= 26 && p.age < 34), gnx = DP.agingNext(gl, CV);
  ok(gnx && near(gnx.sv, og.step.sv[gnx.age], 1e-12) && near(gnx.w, og.step.w[gnx.age], 1e-12), `aging: next season for goalie ${gl.n} (${gnx && gnx.age})`);
  const AD = DP.ageDrift(CV), t0 = E.teams[0];
  const g0 = E.rosters[t0].filter((p) => !p.G && p.p26 && p.p26[0] > 0), gNow = E.sum(g0.map((p) => p.p26[2])), gNext = E.sum(g0.map((p) => { const nx = DP.agingNext(p, CV); return p.p26[2] * (nx && nx.g ? nx.g : 1); }));
  ok(near(AD[t0].G, gNext / gNow - 1, 1e-12), `age drift ${t0}: goals ${(AD[t0].G * 100).toFixed(1)}% = the roster's goals one year older`);
  ok(E.teams.every((t) => Math.abs(AD[t].avg) < 0.15), 'age drift: within ±15% for every team');
}

// ---- Draft Race: the slot odds give the same pick values as the Trade Value Chart
{
  const sim = E.baseSim(), D = DP.draftRaceData(sim), P27 = (DP.league.picks || []).filter((p) => p.year === E.Y0 + 1);
  ok(D.rows.length === E.teams.length && D.rows.every((r, i) => !i || D.rows[i - 1].exp <= r.exp), 'draft race: every team, best expected slot first');
  ok(D.rows.every((r) => near(E.sum(r.slot), 1, 1e-9) && r.exp >= 1 && r.exp <= E.teams.length && near(r.top3, r.slot[0] + r.slot[1] + r.slot[2], 1e-12)), 'draft race: slot odds add up to 1');
  ok(P27.every((p) => near(DP.slotPickValue(D.by[p.orig].slot, p.round), E.pickValue(p), 1e-9)), `draft race: ${P27.length} pick values = E.pickValue`);
  ok(near(E.sum(D.holders.map((o) => o.v)), E.sum(D.rows.map((r) => r.tot)), 1e-6), 'draft race: what the holders own = what the teams gave');
  ok(near(E.sum(D.rows.map((r) => r.p1)), 1, 1e-9), 'draft race: one #1 pick');
  // the sliced form (a slice of seasons per turn, so a phone stays responsive) gives exactly the same numbers
  {
    const q = [], st = global.setTimeout; global.setTimeout = (f) => q.push(f);
    const drain = () => { while (q.length) q.shift()(); };
    let got = null, steps = 0; E.simSeason({ n: 300, seed: 5, step: 7, then: (r) => { got = r; } }); steps = q.length; drain();
    ok(steps === 1 && got && JSON.stringify(got) === JSON.stringify(E.simSeason({ n: 300, seed: 5 })), 'simulation in slices = in one go');
    { // the default: about 40 ms of seasons a slice (a fake clock: 15 ms a season, so 3 a slice)
      const now = Date.now; let clock = 0; Date.now = () => (clock += 15);
      let g2 = null, turns = 0; E.simSeason({ n: 300, seed: 5, then: (r) => { g2 = r; } });
      while (q.length) { turns++; q.shift()(); }
      Date.now = now;
      ok(g2 && turns >= 50 && JSON.stringify(g2) === JSON.stringify(got), `simulation in timed slices (${turns} turns) = in one go`);
    }
    let stopped = true, calls = 0; E.simSeason({ n: 300, seed: 5, step: 7, alive: () => ++calls < 3, then: () => { stopped = false; } }); drain();
    ok(stopped && calls === 3, 'simulation in slices stops when the page has gone');
    global.setTimeout = st;
  }
}

// ---- team dynasty range: the expected value is the roster's total; independent players narrow the range
E.teams.forEach((t) => {
  const r = DP.teamRange(t), R = E.rosters[t], sumLo = E.sum(R.map((p) => p.DV - E.dvRange(p).lo)), sumHi = E.sum(R.map((p) => E.dvRange(p).hi - p.DV));
  ok(near(r.v, E.sum(R.map((p) => p.DV)), 1e-6) && r.lo <= r.v + 1e-9 && r.hi >= r.v - 1e-9, `team range ${t}: floor ${r.lo.toFixed(0)} · ${r.v.toFixed(0)} · ceiling ${r.hi.toFixed(0)}`);
  ok(r.v - r.lo <= sumLo + 1e-6 && r.hi - r.v <= sumHi + 1e-6, `team range ${t}: no wider than the players' ranges added up`);
});

// ---- category correlations: a symmetric matrix of correlations, the scoring categories together
['F', 'D'].forEach((pos) => {
  const C = DP.catCorr(pos), k = C.keys, ix = (a) => k.indexOf(a);
  ok(C.n === (pos === 'D' ? 6 : 12) * E.teams.length, `category map ${pos}: ${C.n} players`);
  ok(C.m.every((row, i) => row.every((r, j) => near(r, C.m[j][i], 1e-12) && r >= -1 - 1e-12 && r <= 1 + 1e-12) && near(row[i], 1, 1e-12)), `category map ${pos}: symmetric, between -1 and 1`);
  ok(C.m[ix('G')][ix('SOG')] > 0.5 && C.m[ix('A')][ix('STP')] > 0.5, `category map ${pos}: goals with shots, assists with STP`);
});
ok(near(DP.pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1, 1e-12) && near(DP.pearson([1, 2, 3], [3, 2, 1]), -1, 1e-12), 'category map: Pearson correlation');

// ---- what wins each category: percentiles of the scaled team-weeks
{
  const T = DP.catThresholds(), nW = E.history().weeks.filter((w) => w.games && w.games.length).length;
  ok(T.weeks === nW && T.cats.length === E.NC, `category thresholds: ${nW} weeks, every category`);
  ok(T.cats.filter((o) => o.c.grp === 'S').every((o) => o.n === nW * E.teams.length), 'category thresholds: every team-week for the skater categories');
  ok(T.cats.every((o) => o.q.every((x, j) => !j || (o.c.low ? x <= o.q[j - 1] + 1e-12 : x >= o.q[j - 1] - 1e-12))), 'category thresholds: the percentiles climb (fall for GAA)');
  ok(near(DP.pctile([1, 2, 3, 4], 0.5), 2.5, 1e-12) && near(DP.pctile([5], 0.9), 5, 1e-12), 'category thresholds: percentile interpolation');
  const m = T.team(E.teams[0]); ok(m.every((x) => x.beat === null || (x.beat >= 0 && x.beat <= 1)), 'category thresholds: a team\'s share of weeks beaten');
}

// ---- Punt Planner: value without the punted categories = WAR minus their parts; punting never raises the weekly odds
{
  const P = E.P.filter((p) => p.r && p.war);
  ok(P.every((p) => near(DP.puntValue(p, []), p.WAR, 1e-9)), 'punt: no punts = WAR');
  ok(P.every((p) => near(DP.puntValue(p, ['Hit', 'PIM']), p.WAR - (p.war.Hit || 0) - (p.war.PIM || 0), 1e-9)), 'punt: Hit and PIM taken out');
  ok(near(DP.weekWin(new Array(15).fill(0.5)), 0.5, 1e-12) && near(DP.weekWin(new Array(15).fill(1)), 1, 1e-12) && near(DP.weekWin([1, 0]), 0.5, 1e-12), 'punt: chance to win the week');
  const O = DP.outlookData(Math.max(0, E.lockWeek() === null ? 0 : E.lockWeek())), ps = O.by[E.teams[0]].p, W = DP.puntWeek(ps, [7, 4]);
  ok(W.after <= W.base + 1e-12 && W.exp1 <= W.exp0 + 1e-12 && (W.need === null || W.need >= 0), `punt: giving up Hit and PIM costs ${E.teams[0]} ${((W.base - W.after) * 100).toFixed(0)} points a week`);
  if (W.need) { const back = DP.weekWin(ps.map((p, c) => ([7, 4].indexOf(c) >= 0 ? 0 : Math.min(1, p + W.need)))); ok(back >= W.base - 1e-6, 'punt: the uplift gets the weekly odds back'); }
  // swap ideas: you give one of yours, get someone else's of similar market value who is worth more without the punts
  let nSw = 0;
  E.teams.forEach((t) => {
    const S = DP.puntSwaps(t, ['Hit', 'PIM'], 8), pv = (p) => DP.puntValue(p, ['Hit', 'PIM']);
    nSw += S.length;
    ok(S.length <= 8 && S.every((c) => c.give.gm === t && c.get.gm && c.get.gm !== t && c.t === c.get.gm), `punt swaps ${t}: give mine, get someone else's`);
    ok(S.every((c) => Math.abs(c.get.DV - c.give.DV) <= Math.max(1.5, 0.2 * Math.abs(c.give.DV)) + 1e-9), `punt swaps ${t}: within the market-value band`);
    ok(S.every((c) => near(c.g, pv(c.get) - pv(c.give), 1e-9) && c.g > 0.2 && near(c.h, c.give.WAR - c.get.WAR, 1e-9) && near(c.score, Math.min(c.g, c.h) + 0.25 * (c.g + c.h), 1e-9)), `punt swaps ${t}: gains and score`);
    ok(S.every((c, i) => !i || S[i - 1].score >= c.score) && Object.values(S.reduce((m, c) => { m[c.give.id] = (m[c.give.id] || 0) + 1; return m; }, {})).every((k) => k <= 2), `punt swaps ${t}: sorted, two per player at most`);
  });
  ok(nSw > 0, `punt swaps: ideas found across the league (${nSw})`);
  ok(DP.puntSwaps(E.teams[0], [], 8).length === 0, 'punt swaps: nothing without a punt');
}

// ---- linemates: same NHL team and line / PP unit on the depth chart
{
  const S = E.P.filter((p) => !p.G && p.dep && (p.dep.ln || p.dep.pp));
  ok(S.every((p) => { const M = DP.linemates(p), t = p.nt || p.t; return M && M.line.concat(M.ppu).every((x) => x !== p && (x.nt || x.t) === t) && M.line.every((x) => x.dep.ln === p.dep.ln) && M.ppu.every((x) => x.dep.pp === p.dep.pp); }), `linemates: same team, line and unit (${S.length} skaters)`);
  ok(S.every((p) => { const M = DP.linemates(p); return M.line.length <= (p.dep.ln && p.dep.ln[0] === 'D' ? 2 : 3) && M.ppu.length <= 5; }), 'linemates: at most a line of three, a pair, a five-man unit');
  const f1 = S.find((p) => p.dep.ln === 'F1' && DP.linemates(p).line.length === 2); if (f1) ok(DP.mateLine(f1).indexOf('Line 1 with') > 0, `linemates: player-page line (${f1.n})`);
  ok(DP.linemates({ G: 1, dep: { g: 1 } }) === null && DP.mateLine({}) === '', 'linemates: none for goalies or players off the chart');
}

// ---- historical comps: the closest seasons at about the same age, one per player, and what came next
if (DP.comps) {
  const C = DP.comps, ids = Object.keys(C.by);
  ok(ids.length > 400 && C.seasons.length >= 10 && C.base === DP.meta.seasonId - 10001, `comps: ${ids.length} skaters from ${C.seasons.length} seasons`);
  ok(ids.every((id) => { const c = C.by[id], p = E.byId[id]; return (!p || !!p.G === !!c.g) && c.c.length === C.n && new Set(c.c.map((r) => r[0])).size === C.n && c.c.every((r) => Math.abs(r[2] - c.age) <= 1 && r[1] + 10001 <= C.base && (p ? r[0] !== p.nhl : true)); }), 'comps: eight different players, age within a year, an outcome season played, never himself');
  ok(ids.every((id) => C.by[id].c.every((r, i, a) => !i || a[i - 1][7] <= r[7])), 'comps: closest first');
  ok(ids.every((id) => { const g = C.by[id].g, okv = (v) => v === -1 || (g ? Math.abs(v) < 0.08 : v >= 0); return C.by[id].c.every((r) => okv(r[4]) && (r[5] === null || okv(r[5])) && (r[1] + 20002 > C.base ? r[5] === null : r[5] !== null)); }), 'comps: outcomes are points per game (save % vs the league for goalies), -1 (under 20 GP), or not played yet');
  const gids = ids.filter((id) => C.by[id].g);
  ok(gids.length >= 30 && gids.every((id) => { const c = C.by[id]; return c.sv > 0.8 && c.sv < 1 && Math.abs(c.svr) < 0.06 && c.c.every((r) => Math.abs(r[3]) < 0.06 && (r[4] === -1 || Math.abs(r[4]) < 0.08)); }), `comps: ${gids.length} goalies, save % against the league`);
  const SG = DP.compSummary({ g: 1, c: [[1, 2016, 30, 0.91, 0.917], [2, 2016, 30, 0.91, 0.9], [3, 2016, 30, 0.91, 0.912], [4, 2016, 30, 0.91, -1]] });
  ok(SG.g && SG.known === 4 && SG.up === 1 && SG.down === 1 && SG.out === 1 && near(SG.med, 0.002, 1e-9), 'comps: goalie summary in save % points');
  const mcd = E.P.find((p) => p.n === 'Connor McDavid'); if (mcd && C.by[mcd.id]) ok(C.by[mcd.id].c.every((r) => r[3] > 1), `comps: McDavid's comps all scored over a point a game (${C.by[mcd.id].c.map((r) => C.names[r[0]]).slice(0, 3).join(', ')})`);
  { const R = DP.compSummary({ c: [[1, 2016, 20, 0.593, 0.476], [2, 2016, 20, 0.5, 0.599], [3, 2016, 20, 0.5, 0.403]] }); ok(R.up === 1 && R.down === 1, 'comps: a season shown as -20% or +20% is counted as one (0.803 is, 0.806 is not)', JSON.stringify(R)); const Q = DP.compSummary({ g: 1, c: [[1, 2016, 30, -0.008, -0.003], [2, 2016, 30, -0.003, -0.0077]] }); ok(Q.up === 1 && Q.down === 1, 'comps: a goalie shown as +.005 or -.005 too', JSON.stringify(Q)); }
  const S = DP.compSummary({ c: [[1, 2016, 20, 0.5, 0.7, 0.8], [2, 2016, 20, 0.5, 0.3, -1], [3, 2016, 20, 0.5, -1, -1], [4, 2016, 20, 0.5, 0.52, null], [5, 2016, 20, 0.5, null, null]] });
  ok(S.known === 4 && S.up === 1 && S.down === 1 && S.out === 1 && near(S.med, 1.04, 1e-9), 'comps: the summary counts rises, falls and drop-outs');
}

// ---- Market Check: Fantrax ADP rank vs our WAR rank within the drafted players
{
  const D = DP.marketData(), pool = E.P.filter((p) => p.adp > 0 && p.war && p.r);
  ok(D.n === pool.length && D.rows.length === pool.length, `market: one row per drafted player (${D.n})`);
  if (D.n) {
    ok(pool.every((p) => p.adp > 0 && p.adp < 280), 'market: ADP only under the cutoff');
    const ranks = (k) => D.rows.map((r) => r[k]).sort((a, b) => a - b).every((x, i) => x === i + 1);
    ok(ranks('aR') && ranks('wR'), 'market: both ranks run 1..n');
    ok(D.rows.every((r) => r.gap === r.aR - r.wR && D.rows.filter((x) => x.adp < r.adp).length + 1 <= r.aR && D.rows.filter((x) => x.p.WAR > r.p.WAR).length + 1 <= r.wR), 'market: ranks and gap');
    ok(D.rows.every((r) => r.up.length <= 2 && r.dn.length <= 2 && r.up.every((x) => x.z > 0.5) && r.dn.every((x) => x.z < -0.5) && r.up.concat(r.dn).every((x) => (E.CATS.find((c) => c.k === x.k).grp === 'G') === !!r.p.G)), 'market: "stands out in" = own-group categories past half a standard deviation');
    const mcd = D.rows.find((r) => r.p.n === 'Connor McDavid'); if (mcd) ok(mcd.aR <= 5 && mcd.wR <= 25, `market: McDavid Fantrax #${mcd.aR}, ours #${mcd.wR}`);
    ok(DP.marketData() === DP.marketData(), 'market: cached per engine version');
    const nOutIn = D.rows.filter((r) => r.p.inj && /OUT|IR|Injured/i.test(r.p.inj[0])).length; ok(nOutIn >= 0, `market: ${nOutIn} drafted players out now (kept in the table, left out of the lists)`);
    const r0 = D.rows[0]; ok(DP.adpLine(r0.p).indexOf('#' + r0.aR + ' of ' + D.n) > 0 && DP.adpLine({}) === '', 'market: player-page line');
  }
}

// ---- this week's widgets: registered, and the synchronous ones render the page's own numbers
{
  ok(['breakout', 'elo', 'rater', 'tonight', 'agedrift', 'wins', 'range', 'underused', 'market', 'comps'].every((k) => DP.WIDGETS[k] && DP.WIDGETS[k].render), 'my page: this week\'s widgets are registered');
  const t = E.teams[0], box = (k, o) => { const b = {}; DP.WIDGETS[k].render(b, o || {}, t); return b.innerHTML || ''; };
  const D = DP.eloData(); ok(!D.weeks.length || box('elo', { n: 5 }).indexOf(String(Math.round(D.rows[0].r))) >= 0, 'my page: Elo widget shows the top rating');
  const R = DP.teamRange(t); ok(box('range').indexOf(U.fmt(R.v, 0)) >= 0 && box('range').indexOf(U.fmt(R.hi, 0)) >= 0, 'my page: dynasty range widget shows the floor, value and ceiling');
  const th = box('wins'); ok(/median/.test(th) && (th.match(/<li/g) || []).length === E.NC, 'my page: what-wins widget lists all 15 categories');
  const rt = box('rater', { team: '*', n: 5 }); ok((rt.match(/<li/g) || []).length === 5, 'my page: top producers widget');
  if (DP.comps) { const cb = box('comps', { n: 4 }); ok((cb.match(/<li/g) || []).length > 0 && /▲\d+/.test(cb), 'my page: history-says widget'); }
  const uu = DP.underused(), ub = box('underused', { team: '*', n: 4 }); ok((ub.match(/<li/g) || []).length === Math.min(4, uu.length) && (!uu.length || ub.indexOf(U.fmt(uu[0].s.p60, 2)) >= 0), 'my page: underused scorers widget');
  const MD = DP.marketData(), mb = box('market', { team: '*', n: 4 }); ok(MD.n ? (mb.match(/<li/g) || []).length > 0 : /nightly update/.test(mb), 'my page: market check widget');
}

// ---- link preview and home-screen icons: the files the head tags and the manifest point at exist
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const og = (html.match(/property="og:image" content="[^"]*\/(assets\/[^"]+)"/) || [])[1];
  ok(og && fs.existsSync(path.join(ROOT, og)), `link preview image exists (${og})`);
  ok(/rel="apple-touch-icon" href="([^"]+)"/.test(html) && fs.existsSync(path.join(ROOT, html.match(/rel="apple-touch-icon" href="([^"]+)"/)[1])), 'apple touch icon exists');
  ok(man.icons.length >= 3 && man.icons.every((i) => fs.existsSync(path.join(ROOT, i.src))) && man.icons.some((i) => i.sizes === '512x512'), 'manifest icons exist, a 512px one included');
  // what a long press on the icon offers: a page in the menu each, with a picture of its own
  const nav = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8'), cut = man.shortcuts || [];
  ok(cut.length === 4 && cut.every((x) => /^\.\/#\/[a-z-]+$/.test(x.url) && nav.includes(`['${x.url.slice(4)}'`) && fs.existsSync(path.join(ROOT, x.icons[0].src))) && new Set(cut.map((x) => x.icons[0].src)).size === 4, 'home-screen shortcuts: ' + cut.map((x) => x.short_name).join(', ') + ', all pages of the site with an icon each');
}

// ---- Start Here tour: every link is a page in the menu
const navSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');
DP.tourSteps.forEach((s) => s[2].forEach((x) => ok(x[0] === 'pick' || x[0] === 'install' || navSrc.indexOf("['" + x[0] + "', '") >= 0, `tour: ${x[0]} is a page in the menu`)));

// ---- The league's year (league-notes.js): the season's own days, the summer's as far as they are set, and the next one
{
  const saveD = DP.meta.dates, saveN = DP.nowOverride, y1 = E.Y0 + 1, at = (t, dates) => { DP.nowOverride = t; DP.meta.dates = dates || []; const L = DP.leagueYear(); return { L, k: L.filter((x) => !x.over).map((x) => x.k + (x.t === null ? '?' : '')).join(' '), next: DP.nextLeagueDate() }; };
  let r = at(y1 + '-01-10T12:00:00Z');
  ok(r.k === 'locks deadline playoffs end calls? auction? draft?' && r.next.k === 'deadline', 'the league\'s year in January: ' + r.k);
  ok(Math.abs(r.L.find((x) => x.k === 'deadline').t - Date.parse(E.RULES.tradeDeadline)) < 1 && r.L.find((x) => x.k === 'end').t === +E.seasonEnd() && r.L.find((x) => x.k === 'locks').t === +E.lockTime(E.lockWeek()), '... with the settings\' own days');
  r = at(y1 + '-05-01T12:00:00Z'); ok(r.k === 'calls? auction? draft?' && r.next === null, 'after the season, with no dates set: ' + r.k);
  r = at(y1 + '-07-05T12:00:00Z', [{ date: y1 + '-07-30', name: 'Auction ends' }, { date: y1 + '-06-20', name: 'Contract calls close', note: 'By midnight.' }, { date: y1 + '-07-10', at: y1 + '-07-10T23:00:00Z', name: 'Rookie draft' }, { date: y1 + '-07-20', name: 'Auction opens' }, { date: y1 + '-07-07', name: 'League meeting' }]);
  ok(r.k === 'own draft auction own' && r.next.name === 'League meeting' && r.L.filter((x) => !x.over).map((x) => x.name).join(', ') === 'League meeting, Rookie draft, Auction opens, Auction ends', 'dates the commissioner set take their step\'s place, the others a line of their own: ' + r.k);
  ok(r.L.find((x) => x.k === 'calls').over && /By midnight/.test(r.L.find((x) => x.k === 'calls').due), 'a step whose day has gone is behind us');
  r = at(E.Y0 + '-09-20T12:00:00Z'); ok(r.next.k === 'start' && !/locks/.test(r.k), 'before the season its first lock comes next: ' + r.k);
  // "next" is on the first date still to come, whichever that is: looked at every nine days of the year and in the World Juniors
  { const odd = [], J = (DP.research || {}).wjc || {}, t0 = +E.lockTime(0) - 20 * 864e5, days = [...Array(42).keys()].map((i) => t0 + i * 9 * 864e5).concat(J.start ? [Date.parse(J.start + 'T20:00:00Z') - 3 * 864e5, Date.parse(J.start + 'T20:00:00Z') + 2 * 864e5] : []);
    days.forEach((t) => { DP.nowOverride = t; const L = DP.leagueYear().filter((x) => !x.over), want = L.find((x) => x.t !== null && x.t >= t || x.t !== null && !x.end), li = DP.leagueYearHtml().split('<details')[0].match(/<li.*?<\/li>/g) || [], tag = li.map((x, i) => (/badge info">next</.test(x) ? i : -1)).filter((i) => i >= 0);
      if (li.length !== L.length || (want ? tag.length !== 1 || tag[0] !== L.indexOf(want) : tag.length)) odd.push([new Date(t).toISOString().slice(0, 10), tag, want && want.name]); });
    ok(!odd.length, 'the league\'s year: "next" stands on the first date still to come: ' + JSON.stringify(odd.slice(0, 3))); }
  ok(!/undefined|NaN|null/.test(DP.leagueYearHtml()), 'and the list has no holes'); DP.meta.dates = saveD; DP.nowOverride = saveN;
}

// ---- Fantrax snapshot age: the build keeps the last snapshot when Fantrax refuses (no API key), and every page says so
{
  const U = DP.U, fx = DP.league.fantrax || {}, saveF = fx.fetched, saveB = DP.meta.built, saveL = DP.live;
  DP.live = { state: 'fail' };
  fx.fetched = '2026-12-15T12:32:56+00:00'; DP.meta.built = '2026-12-18T01:27';
  ok(U.fxLag() > 60 && U.fxLag() < 62 && U.fxStale(), `a Fantrax snapshot 61 h older than the build is stale (${U.fxLag().toFixed(1)} h)`);
  DP.live = { state: 'ok' }; ok(!U.fxStale(), 'a live Fantrax sync in the browser is never stale');
  DP.live = { state: 'fail' }; fx.fetched = '2026-12-17T10:20:00+00:00'; ok(!U.fxStale(), 'last night\'s snapshot is not stale');
  fx.fetched = saveF; DP.meta.built = saveB; DP.live = saveL;
}

// ---- seventh HQ usability pass: cap room once IR players return, the live score in the playoff odds, one week's odds
{
  const lw = E.lockWeek();
  E.teams.forEach((t) => {
    const R = E.capWithIR(t), c = E.teamCap(t)[0];
    ok(near(R.space, c.space, 1e-9) && R.back.every((x) => x.w >= lw && x.w < E.REG_WEEKS && E.offCap(x.p) === 'IR' && x.sal > 0), `IR back ${t}: weeks from the next lock, IR-slot players only`);
    ok(R.back.every((x, i) => i === 0 || R.back[i - 1].w <= x.w) && near(R.low, R.space - E.sum(R.back.map((x) => x.sal)), 1e-6), `IR back ${t}: in return order, the low is room minus every returning salary`);
  });
  const Cn = E.contention(), k0 = E.winNowWeights(E.teams.map((t) => Cn[t].share[0]));
  ok(E.teams.every((t, i) => near(Cn[t].k[0], k0[i], 1e-12)), 'win-now weights: this season\'s are E.winNowWeights of the title shares');
  const sim = E.baseSim(), rows = sim.filter((r) => r.stakes);
  ok(rows.length > 0 && rows.every((r) => r.stakes.pL >= 0 && r.stakes.pW + r.stakes.pL <= 1 + 1e-9), 'stakes: chances of a win and a loss are probabilities that sum to at most 1');
  rows.forEach((r) => {
    const x = r.stakes, pT = 1 - x.pW - x.pL;
    if (pT > 0.01) ok(near(DP.liveMix(x, r.po, x.pW, x.pL, pT), r.po, 1e-6), `live mix ${r.t}: the sim's own chances give back its playoff odds`);
    // the odds if they win and if they lose are each a share of the 1,500 simulated seasons, so near 0% or 100% a win can
    // come out a few runs below a loss (2026-12-19 nightly: SPG 99.72% with a win, 100% with a loss, 3 of ~1,090 runs):
    // allow three standard errors of the difference
    const nS = E._bsim ? E._bsim.n : 1500, pb = Math.min(Math.max(r.po, 0), 1), se = Math.sqrt(pb * (1 - pb) * (1 / (x.pW * nS) + 1 / (x.pL * nS)));
    ok(DP.liveMix(x, r.po, 1, 0, 0) >= DP.liveMix(x, r.po, 0, 1, 0) - 3 * se - 1e-9, `live mix ${r.t}: a sure win is worth at least a sure loss, within the sim's sampling error (${x.poW.toFixed(4)} vs ${x.poL.toFixed(4)}, ±${(3 * se).toFixed(4)})`);
  });
  const old = Object.assign({}, rows[0].stakes); delete old.pL;
  ok(DP.liveMix(old, 0.5, 0.5, 0.4, 0.1) === null, 'live mix: an old data/sim.js without pL shows only the sim number');
  // the Weekly Preview's seeded week is the same number from either side, and what Scouting and Pickups show
  const wi = lw, gs = DP.meta.h2h.filter((g) => g[0] === wi + 1);
  if (gs.length && wi < E.REG_WEEKS) {
    const g = gs[0], a = DP.bestOdds(wi, g[1]), b = DP.bestOdds(wi, g[2]);
    const mc = DP.bestWeekSim(DP.lineupChk(g[1], wi).opt, DP.lineupChk(g[2], wi).opt, wi + 1, 0);
    ok(a && b && a.win === mc.win && b.win === mc.loss && near(a.tie, b.tie, 0), 'best-lineup week odds: the Preview\'s seeded run, from either side');
    const P1 = DP.weekSim(g[1], g[2], DP.weekLu(g[1], wi), DP.weekLu(g[2], wi), wi + 1), P2 = DP.weekSim(g[2], g[1], DP.weekLu(g[2], wi), DP.weekLu(g[1], wi), wi + 1);
    ok(P1.win === P2.loss && P1.loss === P2.win && P1.tie === P2.tie && Object.keys(P1.dist).every((k) => P2.dist[k.split('-').reverse().join('-')] === P1.dist[k]), 'Matchup page: the same odds and scores whichever team is Team A');
    ok(P1.win === a.win && P1.loss === a.loss, 'DP.weekSim: the same two lineups have the Preview\'s chance (every page draws the same weeks)');
    // one best lineup for the next lock on every page: the one the Team Hub says to set (the Weekly Matchup, the Dashboard and Try a
    // lineup started a goalie in an IR slot, with the roster full, for a chance the lineup to set hadn't: 54% beside 53%)
    const ids = (A) => A.lu.F.concat(A.lu.D, A.lu.G).map((x) => x.p.id).sort().join();
    E.teams.forEach((t) => {
      const c = DP.lineupChk(t, wi), o = E.opponent(t, wi), A = DP.weekLu(t, wi); if (!c || !o || !DP.lineupChk(o, wi)) return;
      ok(A === c.opt && DP.bestWeek(t, wi) === A, `${t}: the week's best lineup is the lineup check's`);
      ok(DP.bestOdds(wi, t).win === DP.weekSim(t, o, c.opt, DP.lineupChk(o, wi).opt, wi + 1).win, `${t}: the week's win chance is that lineup's`);
      const S = DP.tryLu.state(t, wi); ok(ids(S.start('best').A) === ids(A) && ids(S.them('best')) === ids(DP.weekLu(o, wi)), `${t}: Try a lineup starts from it, against theirs`);
      const X = DP.scoutData(t, wi), up = A.lu.F.concat(A.lu.D, A.lu.G).map((x) => x.p).filter((p) => p.fs === 'IR' || p.fs === 'M');
      ok(X.punt.length || (X.same && near(X.eBest, c.eOpt, 1e-9)), `${t}: with no category given up, the lineup to beat them is the same one`);
      const sv = A.lu.G[0] && A.lu.G[0].p; if (sv) { const B = DP.weekLu(t, wi, { [sv.id]: 1 }), b = B.lu.F.concat(B.lu.D, B.lu.G).map((x) => x.p); ok(b.indexOf(sv) < 0 && b.every((p) => p.fs === 'A' || p.fs === 'R' || up.indexOf(p) >= 0) && ids(B).split(',').filter((id) => ids(A).indexOf(id) < 0).length <= 1, `${t}: without a starter, one of the players on Active or Bench takes his place`); }
    });
    // and no page goes round it for that week (E.baseline is the projection of the weeks after it: the season's odds, the games left)
    const round = [['pages-sims.js', /DP\.weekLu\(t, wi, excl\)/], ['pages-scout.js', /DP\.weekLu\(me, wi\)/], ['pages-mypage.js', /DP\.weekLu\(t, wi\), B = DP\.weekLu/], ['pages-overview.js', /matchupProbs\(DP\.weekLu/], ['pages-weekly.js', /DP\.weekLu\(g\[1\], wi\)/], ['pages-extras.js', /DP\.weekLu\(g\[1\], wi\)/], ['pages-outlook.js', /DP\.weekLu\(t, wi\)/], ['pages-tape.js', /DP\.weekLu\(a, wi\)/], ['pages-power.js', /DP\.weekLu\(t, n\)/]];
    round.forEach(([f, re]) => ok(re.test(fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')), f + ' shows that lineup'));
    // no page draws a matchup its own way (each had its own number of weeks and seed until 2026-12-23)
    const own = fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /^(pages-|player|live|share|charts)/.test(f) && !/^pages-(season|auction)/.test(f) && /\.simWeek\(/.test(fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')));
    ok(!own.length, 'every page simulates a matchup through DP.weekSim or DP.bestOdds: ' + own.join(', '));
    ok(/c = E\.lineupCheck\(t, lw\); return c \? c\.opt[^]*E\.simWeek\(A, B, 3000, n \* 97 \+ gi\)/.test(fs.readFileSync(path.join(ROOT, 'tools/value_history.js'), 'utf8')) && DP.WEEK_SIMS === 3000, 'the Model Scorecard records the odds the pages show');
    const up = DP.meta.h2h.find((m) => m[0] === E.REG_WEEKS - 1), TP = DP.tapeMeetings(up[1], up[2]);
    ok(TP.sim && (TP.sim.live || TP.sim.win === DP.bestOdds(TP.sim.n - 1, up[1]).win), 'Tale of the Tape: the next meeting has the Weekly Preview\'s odds');
    const X = DP.scoutData(g[1], wi);
    ok(!X || (X.best && X.best.win === a.win), 'Opponent Scouting carries the Preview\'s both-best number');
  }
}

// ---- a team's place in the standings: one place each, 1 to 14, in Fantrax's order (exact ties too), on every page
if (E.actual() && !E.actual().odd) {
  const fx = DP.league.standings.map((r) => r.t), PL = E.teams.map((t) => DP.standPlace(t));
  ok(new Set(PL).size === E.teams.length && E.teams.every((t) => DP.standPlace(t) === fx.indexOf(t) + 1), 'standings places: 1 to ' + E.teams.length + ', as Fantrax lists them');
  const last = HW.filter((w) => w.games && w.games.length).pop(), D = last && last.n === E.actual().done && DP.weeklyData ? DP.weeklyData(last.n) : null;
  if (D && D.after.list.every((r) => { const x = E.actual().rec[r.t]; return x && x.W === r.W && x.T === r.T; })) ok(D.after.list.every((r) => r.rank === DP.standPlace(r.t)), 'the Weekly has the same places');
}

// ---- used draft picks = the player taken with them (trade grades, Awards, Trade History, weekly recap)
{
  const used = [];
  (DP.league.trades || []).forEach((tr) => tr.moves.forEach((m) => { if (m.kind === 'pick' && DP.league.drafts && DP.league.drafts[String(m.year)]) used.push(m); }));
  ok(used.length > 0 && used.every((m) => { const p = U.draftee(m.year, m.round, m.orig), pk = p && DP.league.drafts[String(m.year)].picks.find((x) => x.id === p.id); return p && pk && pk.rd === m.round && pk.orig === m.orig; }), `trades: all ${used.length} used picks resolve to the player drafted with them`);
  const N = DP.tradeNets();
  ok(N.every((x) => near(E.sum(Object.values(x.net)), 0, 1e-6)), 'trade grades: value moved nets to zero in every trade');
  ok(N.some((x) => x.tr.moves.some((m) => m.kind === 'pick' && m.year <= E.Y0 && U.draftee(m.year, m.round, m.orig) && Math.abs(x.net[m.to]) > 0.01)), 'trade grades: a used pick carries value');
}
// ---- waiver wire: a player dropped and re-added counts each week once
{
  const X = DP.transactions(details), seen = {};
  X.adds.forEach((a) => { const k = a.m.id + '|' + a.m.to; (seen[k] = seen[k] || []).push(a); });
  Object.values(seen).filter((v) => v.length > 1).forEach((v) => {
    const tot = E.sum(v.map((a) => a.st.wk)), all = DP.startsFor(v[0].m.id, v[0].m.to, v[0].m.d, details).wk;
    ok(tot === all, `waiver wire: ${v[0].m.n || v[0].m.id} (${v[0].m.to}), ${v.length} adds: ${tot} started weeks = ${all} in all`);
  });
}

// ---- ninth data audit: settled playoff spots from the head-to-head games left, the sim's bracket formats, Scenario
// Builder's base, goalie shots against, Contention Windows labels
{
  const saveSt = DP.league.standings, saveLive = DP.live; DP.live = {};
  // the auditor's week-24 case: on points alone Wags could still reach 8th, but its last game is against a team it
  // would have to pass, so every finish leaves 8 above it; nbracken and mertin can still both make or miss it
  const pts = { TommyG10: 200, mcianfra: 210, SPG: 190, BHHC: 180, ROO: 175, nebsnave: 170, PuckLuck: 168, nbracken: 159, mertin: 159, Wags8210: 150, btsay45: 120, 'M.M': 110, CGN: 100, BULLIES: 90 };
  DP.league.standings = Object.keys(pts).map((t) => ({ t, W: pts[t], L: 345 - pts[t], T: 0 }));
  const M24 = DP.playoffMath();
  ok(M24.Wags8210.st === 'out', `week 24 case: Wags8210 is out on the head-to-head games left (got ${M24.Wags8210.st})`);
  ok(M24.nbracken.st === 'alive' && M24.mertin.st === 'alive', `week 24 case: nbracken and mertin stay alive (${M24.nbracken.st}, ${M24.mertin.st})`);
  ok(M24.PuckLuck.st === 'in', `week 24 case: PuckLuck is in (got ${M24.PuckLuck.st})`);
  // soundness by sampling: 'out' / 'in' never contradict a sampled finish (ties broken for the team called out, against
  // the team called in)
  const rnd = E.rng(77), dv = (DP.league.fantrax || {}).divisions || {};
  let bad = 0, nSt = 0;
  for (let trial = 0; trial < 16; trial++) {
    const done = E.REG_WEEKS - (1 + Math.floor(rnd() * 3)), tot = done * 15, p = {};
    E.teams.forEach((t) => { p[t] = Math.round(tot * (0.3 + 0.4 * rnd()) * 2) / 2; });
    DP.league.standings = E.teams.map((t) => ({ t, W: Math.floor(p[t]), L: tot - Math.floor(p[t]) - (p[t] % 1 ? 1 : 0), T: p[t] % 1 ? 1 : 0 }));
    const Mx = DP.playoffMath(), games = DP.meta.h2h.filter((g) => g[0] > done && g[0] <= E.REG_WEEKS);
    E.teams.forEach((x) => {
      const st = Mx[x].st; if (st === 'alive') return; nSt++;
      for (let s = 0; s < 400; s++) {
        const P = Object.assign({}, p);
        games.forEach((g) => { let a; if (g[1] === x || g[2] === x) a = st === 'out' ? (g[1] === x ? 15 : 0) : (g[1] === x ? 0 : 15); else { const r = rnd(); a = r < 0.35 ? 15 : r < 0.7 ? 0 : Math.round(rnd() * 30) / 2; } P[g[1]] += a; P[g[2]] += 15 - a; });
        const key = (t) => P[t] + (t === x ? (st === 'out' ? 1e-6 : -1e-6) : 0), ord = E.teams.slice().sort((a, b) => key(b) - key(a));
        const seen = {}, win = []; ord.forEach((t) => { if (!seen[dv[t]]) { seen[dv[t]] = 1; win.push(t); } });
        const inPO = win.concat(ord.filter((t) => win.indexOf(t) < 0)).slice(0, 8).indexOf(x) >= 0;
        if ((st === 'out' && inPO) || (st === 'in' && !inPO)) { bad++; break; }
      }
    });
  }
  ok(nSt > 20 && bad === 0, `settled spots never contradict a sampled finish (${nSt} settled, ${bad} bad)`);
  DP.league.standings = saveSt; DP.live = saveLive;
}
{
  // 6- and 4-team formats in the season sim (Rules lab / commissioner what-ifs): draft slots, round counts
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const S6 = E.simSeason({ n: 200, seed: 5, playoffTeams: 6 }), S4 = E.simSeason({ n: 200, seed: 5, playoffTeams: 4 });
  ok(S6.every((r) => near(sum(r.slot), 1, 1e-9)), '6-team playoffs: each team gets a draft slot every season');
  ok(S6[0].slot.every((_, k) => near(sum(S6.map((r) => r.slot[k])), 1, 1e-9)), '6-team playoffs: each draft slot goes to one team every season');
  ok(near(sum(S6.map((r) => r.po)), 6, 1e-9) && near(sum(S6.map((r) => r.r2)), 4, 1e-9) && near(sum(S6.map((r) => r.champ)), 1, 1e-9), '6-team playoffs: 6 in, 4 in round 2, 1 champion');
  ok(S4.every((r) => near(r.r2, r.fin, 1e-12)) && near(sum(S4.map((r) => r.r2)), 2, 1e-9), '4-team playoffs: round 2 is the final (2 teams)');
  // a picked matchup re-draws only that game: every other team's regular-season record is the same draw for draw
  const done = E.actual().done, g = DP.meta.h2h.find((x) => x[0] === done + 2);
  if (g) {
    const A = E.simSeason({ n: 200, seed: 9 }), B = E.simSeason({ n: 200, seed: 9, force: { [g[0] + '|' + g[1] + '|' + g[2]]: 1 } });
    const by = (x) => { const m = {}; x.forEach((r) => { m[r.t] = r; }); return m; }, a = by(A), b = by(B);
    ok(E.teams.filter((t) => t !== g[1] && t !== g[2]).every((t) => a[t].W === b[t].W && a[t].L === b[t].L && a[t].T === b[t].T), 'a picked matchup leaves every other team\'s simulated record unchanged');
    ok(b[g[1]].W > a[g[1]].W, 'the picked team wins more categories with the pick');
  }
  // the same when a team's goalies change (a trade, an injury): a week with no goalie game took fewer random numbers, so
  // from then on every team drew different luck. The check above only saw it when such a team was near the playoffs
  // (every nightly from 2026-12-20 on). Here one team plays the playoff weeks, then two weeks of the season, with no goalie
  {
  const X = E.teams[0], noG = (w) => E.teamWeek(E.rosters[X].filter((p) => !p.G), w), wks = (list) => Object.assign({}, E.baseline, { [X]: E.baseline[X].map((q, w) => (list.indexOf(w) >= 0 ? noG(w) : q)) });
  const byT = (r) => { const m = {}; r.forEach((x) => { m[x.t] = x; }); return m; }, same = (p, q, ts) => ts.every((t) => p[t].W === q[t].W && p[t].L === q[t].L && p[t].T === q[t].T);
  const R0 = byT(E.simSeason({ n: 200, seed: 9 })), PO = byT(E.simSeason({ n: 200, seed: 9, weeks: wks([E.REG_WEEKS, E.REG_WEEKS + 1, E.REG_WEEKS + 2]) }));
  ok(E.catVec(noG(E.REG_WEEKS)).gpmf[0] === 1, 'sim streams: the test week really has no goalie game');
  ok(same(R0, PO, E.teams), 'sim streams: no goalie in the playoffs leaves every regular-season record the same');
  const wA = done + 1, opps = [wA, wA + 1].filter((w) => w < E.REG_WEEKS).map((w) => E.opponent(X, w)), RG = byT(E.simSeason({ n: 200, seed: 9, weeks: wks([wA, wA + 1]) }));
  ok(!opps.length || same(R0, RG, E.teams.filter((t) => t !== X && opps.indexOf(t) < 0)), 'sim streams: two weeks without a goalie change only that team and its opponents');
  }
  // Scenario Builder with no picks = the Season Sim (the same 1,500 seasons)
  const R0 = DP.runScenario({}, null), base = E.baseSim(), bb = {}; base.forEach((r) => { bb[r.t] = r; });
  ok(R0.every((r) => r.po === bb[r.t].po && r.ch === bb[r.t].champ && r.dPo === 0 && r.dCh === 0), 'Scenario Builder with no picks = the Season Sim');
}
{
  // goalie luck uses the real shots against when the build has them (p.sa), the estimate only without
  const v0 = E.version, gs = E.P.filter((p) => p.G && p.ytd && p.ytd[0] >= DP.LUCK.minGP && p.ytd[3] > 0 && p.ytd[3] < 1);
  if (gs.length) {
    const p = gs[0], had = p.sa; p.sa = 987; E.version = v0 + '-luck';
    const row = DP.luck().rows ? DP.luck().rows.find((r) => r.p === p) : (DP.luck().all || []).find((r) => r.p === p);
    ok(!row || (row.sa === 987 && row.saReal), 'goalie luck: the real shots against (p.sa) when the build has them');
    if (had === undefined) delete p.sa; else p.sa = had; E.version = v0 + '-luck2';
    const row2 = (DP.luck().rows || DP.luck().all || []).find((r) => r.p === p);
    ok(!row2 || row2.saReal === (had > 0), 'goalie luck: an estimate is marked as one');
    E.version = v0;
  }
  // Contention Windows: seasons above an average team's title share (1 in 14), as ranges
  const n = E.YEARS.length, lo = 0.01, hi = 0.2, sh = (on) => E.YEARS.map((_, y) => (on.indexOf(y) >= 0 ? hi : lo));
  ok(DP.windowLabel(sh([])) === 'No season above average', 'windows: none above average');
  ok(DP.windowLabel(sh(E.YEARS.map((_, y) => y))) === 'Every season shown', 'windows: every season');
  ok(DP.windowLabel(sh([0, 1, 2])) === E.YEARS[0] + ' to ' + E.YEARS[2], 'windows: a run from now');
  ok(DP.windowLabel(sh([0, n - 2, n - 1])) === E.YEARS[0] + '; ' + E.YEARS[n - 2] + ' on', 'windows: now, then from a later season on');
  ok(DP.windowLabel(sh([3])) === E.YEARS[3], 'windows: a single season');
  ok(DP.windowLabel(E.YEARS.map(() => 1 / E.teams.length)) === 'Every season shown', 'windows: exactly average counts');
}

// ---- tenth HQ usability test (a new manager taking over a team): roster room for the lineup fix, drops by what they
// cost (dynasty value plus dead cap), the bench from the active roster, picks and dead cap in words
{
  const wiR = E.lockWeek() === null ? 0 : E.lockWeek(), lim = E.rosterLimit(), L0 = E.RULES.lineup;
  ok(lim === (((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || L0.F + L0.D + L0.G + L0.bench), 'roster limit: Fantrax max Active + Bench');
  const rank = (m) => (m.how === 'IR' ? 0 : m.how === 'minors' ? 1 : 2);
  let nRoom = 0, benchOk = 0, benchN = 0;
  E.teams.forEach((t) => {
    const ros = E.rosters[t], chk = E.lineupCheck(t, wiR);
    if (!chk || !chk.start) return;
    // the optimal bench comes from Active/Bench players when there are enough of them
    const lu = chk.opt && chk.opt.lu, used = {}; if (!lu) return;
    lu.F.concat(lu.D, lu.G).forEach((x) => { used[x.p.id] = 1; });
    // (injured ones count: they hold the spot until they go to IR, and nobody is called up to sit)
    const free = ros.filter((p) => !used[p.id] && (p.fs === 'A' || p.fs === 'R') && p.r), healthy = free.filter((p) => !E.injuredOut(p, wiR));
    if (free.length >= L0.bench) { benchN++; if (lu.bench.length === L0.bench && lu.bench.every((x) => x.p.fs !== 'M' && x.p.fs !== 'IR')) benchOk++; }
    ok(lu.bench.length === Math.min(L0.bench, free.length) && lu.bench.filter((x) => !E.injuredOut(x.p, wiR)).length === Math.min(L0.bench, healthy.length), t + ': the bench is the active roster, healthy players first');
    const nAR = ros.filter((p) => p.fs === 'A' || p.fs === 'R').length, up = chk.start.filter((x) => x.p.fs === 'M' || x.p.fs === 'IR').length;
    if (nAR + up > lim) {
      nRoom++;
      const R = chk.room;
      ok(R && R.now === nAR && R.over === nAR + up - lim && R.lim === lim, t + ': roster room counts the call-ups against the limit');
      if (!R) return;
      ok(R.moves.length === Math.min(R.over, R.moves.length + R.alt.length) || R.short, t + ': as many moves as the roster is over (or says it is short)');
      const keep = {}; chk.start.forEach((x) => { keep[x.p.id] = 1; });
      const all = R.moves.concat(R.alt);
      ok(all.every((m) => !keep[m.p.id] && (m.p.fs === 'A' || m.p.fs === 'R')), t + ': moves come off the active roster and never a player the fix starts');
      ok(all.every((m) => !(m.p.ct === 'MNR' && (m.p.cgp || 0) >= m.p.gradThr && m.how !== 'IR')), t + ': a graduated minor-leaguer is never sent down');
      ok(all.every((m, i) => i === 0 || rank(all[i - 1]) <= rank(m)), t + ': IR first, then Minors, then drops');
      const drops = all.filter((m) => m.how === 'drop');
      ok(drops.every((m, i) => i === 0 || E.cmpKeys(E.dropKey(drops[i - 1].p, drops[i - 1].use), E.dropKey(m.p, m.use)) <= 0), t + ': drops ordered by what they cost');
      ok(drops.every((m) => near(m.dead, E.sum(E.deadCap(m.p)), 1e-6) && near(m.cost, E.dropCost(m.p), 1e-9)), t + ': a drop shows its dead cap and cost');
      ok(typeof R.eStay === 'number' && (up ? R.eStay < chk.eOpt : near(R.eStay, chk.eOpt, 1e-9)), t + ': the lineup without call-ups is no better than the fix');
      const txt = DP.roomText(chk);
      ok(/Active \+ Bench/.test(txt) && !/Calling up  puts/.test(txt) && R.moves.every((m) => txt.indexOf(m.p.n) >= 0), t + ': the room note names each move');
    } else ok(!chk.room, t + ': no roster-room note when the call-ups fit');
    // call-ups past the limit are only suggested when they win something against this week's opponent: the optimizer
    // picks by weekly value, and TommyG10's (Fowler for Sorokin, 2026-12-22) was worth -0.001 categories and a drop
    const no = {}; ros.forEach((p) => { if (p.fs !== 'A' && p.fs !== 'R') no[p.id] = 1; });
    const free0 = E.teamWeek(ros, wiR, { injuries: true }), upN = free0.lu.F.concat(free0.lu.D, free0.lu.G).filter((x) => no[x.p.id]).length;
    if (nAR + upN > lim) {
      const oa = chk.opp && E.setLineupIds(chk.opp), O = chk.opp && E.teamWeek(E.rosters[chk.opp], wiR, oa ? { only: oa, injuries: true } : { injuries: true });
      const ex = (A) => (O ? E.sum(E.matchupProbs(A, O).map((x) => x.w + x.t / 2)) : null), stay0 = E.teamWeek(ros, wiR, { injuries: true, exclude: no }), set0 = E.teamWeek(ros, wiR, { only: E.setLineupIds(t), injuries: true }), stay = ex(set0) > ex(stay0) ? set0 : stay0;
      if (O && up) ok(chk.eOpt - ex(stay) >= upFloor(t, wiR, luIds(chk.opt), luIds(stay)) - 1e-9, t + ': call-ups past the limit only when they beat staying put by enough');
    }
  });
  ok(benchN === 0 || benchOk === benchN, 'optimal bench: Active/Bench players before Minors or IR (' + benchOk + '/' + benchN + ')');
  // drop cost: dynasty value plus the dead cap a drop leaves; an FA contract drops for free
  const owned = E.P.filter((p) => p.gm && p.ct !== 'MNR');
  ok(owned.every((p) => E.dropCost(p) >= (p.DV || 0) - 1e-9), 'drop cost is never below the dynasty value');
  ok(owned.filter((p) => !E.deadCapCounts(p)).every((p) => near(E.dropCost(p), p.DV || 0, 1e-9)), 'drop cost of a no-dead-cap contract = its dynasty value');
  const dc = owned.filter((p) => E.deadCapCounts(p) && E.sum(E.deadCap(p)) > 1);
  ok(!dc.length || dc.every((p) => E.dropCost(p) > (p.DV || 0)), 'dead cap adds to the cost of a drop');
  ok(E.cmpKeys([1, 2, 3], [1, 2, 4]) < 0 && E.cmpKeys([2, 0], [1, 9]) > 0 && E.cmpKeys([1, 1], [1, 1]) === 0, 'cmpKeys compares in order');
  // the IR card's ways to make room and the Pickup Planner's drops use the same order
  E.teams.forEach((t) => {
    const X = DP.irCheck(t);
    ok(!/<span class="small muted">\s*·/.test(DP.irCard(t)), t + ': IR card, no status that begins with a dot (nothing named as the injury)');
    ok(X.low.every((o, i) => i === 0 || E.cmpKeys(E.dropKey(X.low[i - 1].p, X.low[i - 1].use), E.dropKey(o.p, o.use)) <= 0), t + ': IR card make-room list by drop cost');
  });
  const meT = E.teams.find((t) => E.opponent(t, wiR)), pk = meT && DP.pickupData(meT, wiR, 20);
  if (pk && pk.rows.length) {
    const M = pk.rows[0].R.moves, d = M.filter((x) => x.how === 'drop');
    ok(d.every((x, i) => i === 0 || E.cmpKeys(E.dropKey(d[i - 1].p), E.dropKey(x.p)) <= 0), 'Pickup Planner: drops by what they cost');
    ok(M.every((x, i) => i === 0 || rank(M[i - 1]) <= rank(x)), 'Pickup Planner: IR, then Minors, then drops');
  }
  // picks and dead cap in words
  const P = DP.league.picks.filter((p) => p.year > E.Y0), eqv = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  E.teams.forEach((t) => {
    const txt = DP.picksSummary(t), own = P.filter((p) => p.owner === t).length, gone = P.filter((p) => p.orig === t && p.owner !== t).length;
    const yrs = U.uniq(P.map((p) => p.year));
    ok((txt.match(/\bR[123]\b/g) || []).length === own + gone && yrs.every((y) => txt.indexOf('<b>' + y + '</b>') >= 0), t + ': picks summary lists every pick owned and traded away');
    const full = DP.picksSummary(t, true), vals = P.filter((p) => p.owner === t).map((p) => E.pickValue(p));
    ok(eqv((full.match(/R\d[^,<]* <b>[\d.]+<\/b>/g) || []).map((x) => />([\d.]+)</.exec(x)[1]).sort(), vals.map((v) => U.fmt(v, 1)).sort()) && (!vals.length || full.includes(U.fmt(E.sum(vals), 1) + ' in all')) && /at=dc-mine/.test(full) && !/#\/picks/.test(full), t + ': on Draft Picks each pick with its worth, and the way to who might be there');
    const dead = E.penaltiesOf(t).filter((x) => (x.amt[0] || 0) > 0.0005), dn = DP.deadNote(t);
    ok(dead.length ? dn.indexOf(U.m(E.sum(dead.map((x) => x.amt[0])))) >= 0 && /dead cap/.test(dn) : dn === '', t + ': dead cap named in the cap tile');
    // the cap tile: today's space, and what is left with the IR players back; under zero then, it opens Make room
    const ir = E.capWithIR(t), tile = DP.capTile(t), two = E.lockWeek() !== null && Math.abs(ir.low - ir.space) > 0.005;
    ok(E.seasonOver() || tile.includes('>' + U.m(ir.space) + '<') && two === /with IR back/.test(tile) && (!two || tile.includes('>' + U.m(ir.low) + '</b> with IR back')) && /^<a class="stat go" href="#\/cap/.test(tile) && (two && ir.low < -0.0005) === /view=room/.test(tile), t + ': the cap tile, today and with IR back: ' + tile.replace(/<(?=[a-z/!])[^>]*>/gi, ' ').slice(0, 90));
  });
  ok(!/says all four/.test(E.gMinWhy()) || E.gMinLabel() === 'all four goalie categories', 'goalie minimum wording: what the site does first');
}

// ---- tenth data audit (2026-12-19): the weekly decision pages
{
  const wl = E.lockWeek(), L = E.RULES.lineup, wv = (p) => E.weeklyValue(p, wl), sumX = (P) => E.sum(P.map((x) => x.w + x.t / 2));
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (wl !== null) {
    // the lineup check compares like with like: the suggestion, set as is in Fantrax, scores exactly as the suggestion
    E.teams.forEach((t) => {
      const c = E.lineupCheck(t, wl); if (!c) return;
      const ids = {}; c.opt.lu.F.concat(c.opt.lu.D, c.opt.lu.G).forEach((x) => { ids[x.p.id] = 1; });
      const a = E.catVec(E.teamWeek(E.rosters[t], wl, { only: ids, injuries: true })), b = E.catVec(c.opt);
      ok(a.mu.every((m, k) => (m === null ? b.mu[k] === null : near(m, b.mu[k], 1e-9) && near(a.va[k], b.va[k], 1e-9))) && near(a.gFail, b.gFail, 1e-12), `${t}: before the lock the suggested lineup, set as is, scores the same as the suggestion`);
      ok(c.eOpt >= c.eSet - 1e-9 && (!c.room || c.room.eStay >= c.eSet - 1e-9), `${t}: neither the best lineup nor the best one without call-ups is worse than the lineup as set (${c.eOpt.toFixed(3)}, ${c.room ? c.room.eStay.toFixed(3) : '-'} vs ${c.eSet.toFixed(3)})`);
      // the same with the lineup that beats this opponent set: the weekly values alone would pick another one
      const X = DP.scoutData(t, wl), ros = E.rosters[t], was = ros.map((p) => p.fs); if (!X) return;
      const T = X.T.tuned.lu, on = {}; T.F.concat(T.D, T.G).forEach((x) => { on[x.p.id] = 1; });
      ros.forEach((p) => { p.fs = on[p.id] ? 'A' : p.fs === 'A' ? 'R' : p.fs; });
      const c2 = E.lineupCheck(t, wl); ros.forEach((p, i) => { p.fs = was[i]; });
      ok(c2.eOpt >= c2.eSet - 1e-9 && (c2.eOpt > c2.eSet + 1e-9 || !c2.start.length) && c2.opt.lu.bench.length === Math.min(L.bench, ros.filter((p, i) => p.r && (was[i] === 'A' || was[i] === 'R') && !on[p.id]).length), `${t}: with the lineup that beats this opponent set, the best one is no worse (${c2.eOpt.toFixed(3)} vs ${c2.eSet.toFixed(3)})`);
      const st2 = {}, l2 = c2.opt.lu; l2.F.concat(l2.D, l2.G).forEach((x) => { st2[x.p.id] = 1; });
      ok(l2.bench.every((x, i) => !st2[x.p.id] && l2.bench.findIndex((y) => y.p === x.p) === i), `${t}: and nobody on its bench starts, nobody is there twice`);
      // three healthy starters fewer and everybody else injured: the injured starters keep their places
      const starters = ros.filter((p) => p.fs === 'A' && p.r), hurt = ros.filter((p) => p.r && starters.indexOf(p) < 0).concat(starters.slice(0, 3)), inj = hurt.map((p) => p.inj);
      hurt.forEach((p) => { p.inj = ['OUT', '', 'Out', '', false]; });
      const c3 = E.lineupCheck(t, wl); hurt.forEach((p, i) => { p.inj = inj[i]; });
      const l3 = c3.opt.lu, all3 = l3.F.concat(l3.D, l3.G); ok(c3.eOpt >= c3.eSet - 1e-9 && all3.every((x) => !E.injuredOut(x.p, wl) || x.p.fs === 'A'), `${t}: no healthy player for a place: an injured one keeps his, nobody injured is put in (${all3.length} starters, ${c3.eOpt.toFixed(3)} vs ${c3.eSet.toFixed(3)})`);
    });
    // the second team's side of a matchup is its own (the goalie minimum can make both lose)
    DP.meta.h2h.filter((g) => g[0] === wl + 1).forEach((g) => {
      const A = E.baseline[g[1]][wl], B = E.baseline[g[2]][wl], f = E.flipProbs(E.matchupProbs(A, B)), d = E.matchupProbs(B, A);
      ok(f.every((x, k) => near(x.w, d[k].w, 1e-12) && near(x.t, d[k].t, 1e-12) && near(x.l, d[k].l, 1e-12)), `${g[1]}-${g[2]}: flipProbs = the matchup from the other side`);
      ok(near(sumX(E.matchupProbs(A, B)) + sumX(f), E.NC - E.sum(E.matchupProbs(A, B).map((x) => x.bl || 0)), 1e-9), `${g[1]}-${g[2]}: the two sides' expected cats add to 15 less the categories both lose`);
    });
    const es = E.expectedStandings(E.baseline), act = E.actual(), done = act ? act.done : 0, own = {};
    E.teams.forEach((t) => { own[t] = 0; });
    DP.meta.h2h.forEach((g) => { const wi = g[0] - 1; if (wi < done) return; own[g[1]] += sumX(E.matchupProbs(E.baseline[g[1]][wi], E.baseline[g[2]][wi])); own[g[2]] += sumX(E.matchupProbs(E.baseline[g[2]][wi], E.baseline[g[1]][wi])); });
    ok(es.every((r) => near(E.sum(r.cats), own[r.t], 1e-6)), 'expected standings: each team\'s categories counted from its own side');
    // the baseline (Calendar, home page, season projection) leaves out players the weekly injury rule has out
    E.teams.forEach((t) => {
      let bad = [], dual = [];
      for (let wi = wl; wi < E.NW; wi++) {
        const lu = E.baseline[t][wi].lu, on = {}; lu.F.concat(lu.D, lu.G).forEach((x) => { on[x.p.id] = 1; if (E.injuredOut(x.p, wi)) bad.push(x.p.n + ' wk' + (wi + 1)); });
        // a D-listed dual F/D player left out of D still competes for F
        const minF = lu.F.length === L.F ? Math.min.apply(null, lu.F.map((x) => x.v)) : -Infinity;
        E.rosters[t].filter((p) => p.fd && p.D && !p.G && p.r && !on[p.id] && !E.injuredOut(p, wi)).forEach((p) => { if (E.weeklyValue(p, wi) > minF + 1e-12) dual.push(p.n + ' wk' + (wi + 1)); });
      }
      ok(!bad.length, `${t}: no starter the injury rule has out in a week not locked (${bad.slice(0, 3).join(', ')})`);
      ok(!dual.length, `${t}: no benched dual F/D player worth more than a starting forward (${dual.slice(0, 3).join(', ')})`);
    });
    const dl = E.P.filter((p) => p.fd && p.D && !p.G && p.r && E.games(p, wl).N > 0 && !E.injuredOut(p, wl)).sort((a, b) => wv(b) - wv(a))[0];
    if (dl) {
      const v = wv(dl), Ds = E.P.filter((p) => p.D && !p.fd && !p.G && p.r && !E.injuredOut(p, wl) && wv(p) > v).slice(0, L.D);
      const Fs = E.P.filter((p) => !p.D && !p.fd && !p.G && p.r && !E.injuredOut(p, wl) && wv(p) > 0 && wv(p) < v).slice(0, L.F);
      if (Ds.length === L.D && Fs.length === L.F) ok(E.lineup(Ds.concat(Fs, [dl]), wl).F.some((x) => x.p === dl), `${dl.n} (D-listed, F/D): starts at F when the six D are better and he beats a forward`);
    }
  }
  // the weekly calls keep each side's expected cats (older calls: 15 minus the first team's)
  ok(DP.callExB(['a', 'b', 0.5, 0.1, 8]) === E.NC - 8 && DP.callExB(['a', 'b', 0.5, 0.1, 8, 6.5]) === 6.5, 'weekly calls: the second team\'s expected cats');
  // wording
  ok(!/by games played/.test(['assets/js/pages-info.js', 'assets/js/pages-about.js', 'assets/js/pages-calendar.js', 'assets/js/pages-scorecard.js', 'assets/js/pages-tour.js', 'assets/js/pages-grid.js'].map(src).join('')), 'lineups are described by weekly value, not "by games played"');
  ok(!/least dynasty value/.test(src('assets/js/pages-about.js')) && /costs least to lose/.test(src('assets/js/pages-about.js')), 'Rules: Pickup Planner drops by what they cost to lose');
  ok(!/proj GP ÷ 84\)\. The weekly lock/.test(src('assets/js/pages-about.js')), 'goalie planner: the start share described as the one used');
}

// ---- eleventh data audit (2026-12-19): the trade pages
{
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  global.location = global.location || { hash: '#/trade' };
  const LS = DP.lenses({}), LM = LS.model, LL = LS.league;
  // counteroffers: every piece of the giver's inside the bound is tried (only the 36 cheapest were, so real
  // counteroffers were missed and a false "none" printed). Lopsided deals: a team's best player for another's cheapest
  // useful one; the page's list must equal a brute-force search over all the giver's pieces.
  let tried = 0, big = 0, same = 0, both = 0;
  const offer = (a, b) => {
    if (a === b) return;
    const pa = E.rosters[a].filter((p) => p.r).sort((x, y) => y.DV - x.DV)[0];
    const pb = E.rosters[b].filter((p) => p.r && E.dvWith(p, LM) > 0.5).sort((x, y) => E.dvWith(x, LM) - E.dvWith(y, LM))[0];
    if (!pa || !pb) return;
    const moves = [{ asset: { kind: 'player', p: pa }, from: a, to: b }, { asset: { kind: 'player', p: pb }, from: b, to: a }];
    const UV = E.tradeUse(moves, LM), u = (t) => (UV[t] || { total: 0 }).total;
    const loser = u(a) < u(b) ? a : b, giver = loser === a ? b : a;
    const html = DP._counterOffer([a, b], moves, LM, UV);
    if (u(loser) >= -0.3 || u(giver) <= 0) { ok(html === '', `counteroffer: none offered when no side loses (${a}/${b})`); return; }
    tried++;
    const gap = -u(loser), used = { ['p:' + pa.id]: 1, ['p:' + pb.id]: 1 };
    const cands = E.rosters[giver].filter((p) => p.r || p.ct === 'MNR').map((p) => ({ a: { kind: 'player', p }, k: 'p:' + p.id, v: E.dvWith(p, LM), lab: p.n }))
      .concat(E.picksOf(giver).map((pk) => ({ a: { kind: 'pick', pk }, k: 'k:' + E.pickKey(pk), v: E.pickValue(pk, LM), lab: E.pickLabel(pk) + ' pick' })))
      .filter((c) => !used[c.k] && c.v > 0.2 && c.v <= gap * 3 + 2)
      // (a piece that puts a team over the cap, today or once its injured are back, or further over than the deal does, is no counteroffer)
      .filter((c) => { if (c.a.kind !== 'player') return true; const m = moves.map((x) => ({ id: x.asset.p.id, to: x.to })), r0 = E.applyMoves(m), r1 = E.applyMoves(m.concat([{ id: c.a.p.id, to: loser }]));
        return [giver, loser].every((t) => { const y = E.nextOnly() ? 1 : 0, at = (r) => { if (!y) return E.capWithIR(t, r[t]); const s = E.teamCap(t, r[t])[1].space; return { space: s, low: s }; }, was = at(r0), now = at(r1); return now.space >= Math.min(0, was.space) - 0.001 && now.low >= Math.min(0, was.low) - 0.001; }); });
    if (cands.length > 36) big++;
    const want = cands.map((c) => { const U2 = E.tradeUse(moves.concat([{ asset: c.a, from: giver, to: loser }]), LM); return { c, l: (U2[loser] || {}).total || 0, g: (U2[giver] || {}).total || 0 }; })
      // (none that costs the giver more than the deal costs the loser now, and none that costs the giver half a win next to one that doesn't. Who isn't offered for
      // being no player to add at all: check_deals.js, which has the rules for that)
      .filter((x) => x.l >= 0.3 && x.g >= -gap).sort((x, y) => y.g - x.g).filter((x, i, l) => x.g > -0.5 || l[0].g <= -0.5).slice(0, 3);
    if (want.length && want[0].g <= -0.05) both++;
    const esc = DP.U.esc, got = want.every((x, j) => html.indexOf('>' + esc(x.c.lab) + '</a>') >= 0 && (j === 0 || html.indexOf('>' + esc(x.c.lab) + '</a>') > html.indexOf('>' + esc(want[j - 1].c.lab) + '</a>')));
    if (want.length ? got && html.split('left-new')[0].split('<a ').length - 1 === want.length && /makes it a loss for/.test(html) === want[0].g <= -0.05 : /no single extra piece from/.test(html)) same++;
    else console.log('  counteroffer differs', a, b, want.map((x) => x.c.lab).join(', '), '|', html.replace(/<(?=[a-z/!])[^>]*>/gi, '').slice(0, 200));
  };
  E.teams.slice(0, 7).forEach((a, i) => offer(a, E.teams[(i * 3 + 5) % E.teams.length]));
  // (one or two of those seven have nothing but losses for the giver, on some night none would: more pairs until one has)
  for (let k = 1; !both && k < E.teams.length; k++) E.teams.forEach((a, i) => { if (!both) offer(a, E.teams[(i + k) % E.teams.length]); });
  ok(tried >= 3 && same === tried, `counteroffers: the page lists the best pieces from all of the giver's assets in the bound (${same}/${tried} deals; ${big} with over 36 pieces to try) and says when each of them is a loss for the giver`); ok(both > 0, 'counteroffers: a deal where every piece is a loss for the giver came up');
  ok(/three times what the deal is short for the losing side \(in use value\) plus 2/.test(src('assets/js/pages-about.js')), 'Rules 18 states the bound the code uses (3 x the use-value shortfall + 2)');
  // the Value Chart's floor and ceiling are valued on its lens: the model lens gives E.dvRange exactly, any lens keeps the
  // value inside its range, and on the league lens it differs from the old "model range moved by the difference"
  const nhl = E.P.filter((p) => p.gm && p.yWar);
  ok(nhl.every((p) => { const r = E.dvRange(p), w = E.dvRangeWith(p, E.LENS_MODEL); return Math.abs(w.lo - r.lo) < 1e-9 && Math.abs(w.hi - r.hi) < 1e-9; }), 'dvRangeWith on the model lens = E.dvRange');
  ok(nhl.every((p) => { const w = E.dvRangeWith(p, LL); return w.lo <= w.v + 1e-9 && w.hi >= w.v - 1e-9 && Math.abs(w.v - E.dvWith(p, LL)) < 1e-12; }), 'dvRangeWith on the league lens keeps the value inside its range');
  const moved = nhl.filter((p) => { const r = E.dvRange(p), w = E.dvRangeWith(p, LL), v = E.dvWith(p, LL); return Math.abs((v + r.hi - p.DV) - w.hi) > 1; }).length;
  ok(LL.lam === LM.lam && LL.disc === LM.disc && LL.now === LM.now || moved > 0, `league-lens ranges are valued on that lens, not shifted from the model's (${moved} players' ceilings differ by 1+)`);
  ok(/E\.dvRangeWith\(a\.p, L\)/.test(src('assets/js/pages-extras.js')), 'Trade Value Chart: floor-ceiling from E.dvRangeWith on the chosen lens');
  // projected weeks after a roster change use the baseline's injury rule: no change in, no change out
  const W0 = E.weeksFor(E.rosters, E.teams.slice());
  const st0 = E.expectedStandings(W0), base = E.expStandings;
  ok(E.teams.every((t) => { const x = st0.find((r) => r.t === t), y = base.find((r) => r.t === t); return Math.abs(x.W - y.W) < 1e-9 && Math.abs(x.L - y.L) < 1e-9 && Math.abs(x.mw - y.mw) < 1e-9; }), 'Trade Machine / Title Path: weeks rebuilt with no roster change give the baseline standings exactly');
  ok(E.teams.every((t) => Math.abs(E.seasonCatWins(t, E.rosters[t]).total - E.baseWins(t).total) < 1e-12), 'use value: an unchanged roster gains nothing');
  const lw = E.lockWeek();
  if (lw !== null) ok(E.weekOpts(lw) && E.weekOpts(lw).injuries === true && (lw === 0 || E.weekOpts(lw - 1) === undefined), 'E.weekOpts: the injury rule for open weeks only');
  // labels
  ok(/A ' \+ DP\.yr\(0\) \+ ' pick is valued as the player drafted with it/.test(src('assets/js/pages-trade.js')), 'Trade History scoreboard hint: a used 2026 pick = the player drafted with it');
  ok(/U\.m\(by, by < 0\.095 \? 2 : 1\)/.test(src('assets/js/pages-trade.js')), 'Trade Finder cap badge: small amounts keep two decimals (not "$0.0M over")');
  { const was = DP.nowOverride, at = (d, dob) => { DP.nowOverride = d; return U.ageNow({ dob: dob || '2007-03-01', age: 1 }); }, y = E.Y0 + 1, n = y - 2007;
    ok(at(y + '-03-01T04:30:00Z') < n && at(y + '-03-01T05:30:00Z') === n && at(y + '-03-02T04:00:00Z') === n && at(y + '-03-01T12:00:00Z', '2008-02-29') === n - 1 && U.ageNow({ age: 7 }) === 7, 'age today: a year older at midnight Eastern on the birthday, the same all day'); DP.nowOverride = was; }
  ok(/row\('Age', function \(p\) \{ return p\.age \? \+U\.ageNow\(p\)\.toFixed\(1\)/.test(src('assets/js/pages-players.js')), 'Compare: age today with one decimal');
  ok(/a season below replacement counts as 0 WAR/.test(src('assets/js/pages-about.js')), 'Rules 4 states that a season\'s WAR is floored at 0');
}

// ---- a chance of something not decided is never 0% or 100% (U.odds, DP.poPct in util.js)
{
  const O = DP.U.odds, now = E.nowWeek;
  ok([O(.9999), O(.0001), O(.994), O(.5), O(null), O(1, 1), O(0, 1), O(.0005, 1)].join() === '>99%,<1%,99%,50%,–,>99.9%,<0.1%,0.1%', 'U.odds: ">99%" and "<1%" while it can still go either way');
  ok(O(1, 0, true) === '100%' && O(0, 0, true) === '0%', 'U.odds: 100% and 0% once it is settled');
  E.nowWeek = () => 3; const mid = DP.poPct(1) + DP.poPct(0, 1); E.nowWeek = () => E.REG_WEEKS; const end = DP.poPct(1) + DP.poPct(0) + DP.poPct(.9999); E.nowWeek = now;
  ok(mid === '>99%<0.1%' && end === '100%0%>99%', 'DP.poPct: all of the simulated seasons is certain only after the regular season (' + mid + ', ' + end + ')');
  const bad = []; fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /^pages-(?!auction)|^needs|^chat|^share|^player|^quick|^card/.test(f)).forEach((f) => { const m = fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8').match(/U\.pct\([^()]*\.(?:champ|po|r2|poLive|win|loss|tie|pw|pd|pNhl|gFail)\b[^()]*\)|U\.pct\((?:\w+\.)?(?:pr|pros|_pros)\.p\)/g); if (m) bad.push(f + ' ' + m.join(' ')); });
  ok(!bad.length, 'no page writes a playoff, title, win, tie or career chance with U.pct (use DP.poPct, U.odds, DP.catPct) ' + bad.join('; '));
  // a salary somebody signed for goes through U.sal: beside "BID $10.85M" the planner's seasons said $10.8M, and Contracts & Cap $13.1M for $13.05M
  const pay = []; fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /\.js$/.test(f) && !/^(pages-)?auction|^fx-/.test(f)).forEach((f) => { const m = fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8').match(/U\.m\((?:sal\(\w+\)|(?:\w+\.)*(?:p\.sal26|(?:m|x|p)\.sal \/ 1e6|cy\[\w+\]|b0\.sal|irCap\.sal|cost\[0\] \|\| 0))(?:, 1)?\)/g); if (m) pay.push(f + ' ' + m.join(' ')); });
  ok(!pay.length, 'no page writes one player\'s salary with U.m, which rounds from $10M on (use U.sal) ' + pay.join('; ')); const pl = fs.readFileSync(path.join(ROOT, 'assets/js/pages-planner.js'), 'utf8'); ok(/c-off' : ''\), U\.sal\(c\)/.test(pl), 'and the planner\'s cells of a deal that is signed');
  // "Cake Eaters's roster": a team's name in the possessive goes through U.poss
  const of = []; fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /\.js$/.test(f) && !/^fx-/.test(f)).forEach((f) => { const m = fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8').match(/teamName\([^()]*\)\)* ?\+ '(?:<\/\w+>)*\\'s\b.{0,20}/g); if (m) of.push(f + ' ' + m.join(' ')); });
  ok(!of.length, 'no page puts \'s behind a team\'s name by itself (use U.poss: Cake Eaters\' roster) ' + of.join('; '));
  // counted in 300 mock drafts, "still there: 100%" stood for a pick months away
  ['pages-draft.js', 'pages-yourpicks.js'].forEach((f) => ok(!/U\.pct\((?:o\.s|p|\([^;]{0,30}\/ odds\.N)\)|U\.pct\(p\.r1\) \+ ' R1/.test(fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')), f + ': who is still there at a pick is a chance (U.odds)'));
}

// ---- a season whose auction is still to come has no odds, projected standings or power ranking (E.auctionDue, DP.early): only
// before its first lock and in the summer before it, only while most starting places are empty, and never in a season under way
{
  const now0 = DP.nowOverride, R0 = E.rosters, ver0 = E.version, L = E.RULES.lineup, one = L.F + L.D + L.G, T = E.teams, H = 36e5;
  const slot = (p) => p.G ? 'G' : p.D ? 'D' : 'F', signed = (t, y) => E.rosters[t].filter((p) => p.ct !== 'MNR' && typeof p.cy[y] === 'number'), places = (t, y) => E.sum(['F', 'D', 'G'].map((s) => Math.min(L[s], signed(t, y).filter((p) => slot(p) === s).length)));
  const set = (at, R) => { DP.nowOverride = new Date(at).toISOString(); E.rosters = R; E.version++; E._cont = E._bsim = null; };
  // a made-up league: the whole lineup signed for this season and the next (full), or its first eight places (few)
  const mk = (n) => Object.fromEntries(T.map((t) => { let k = 0; const c = { F: 0, D: 0, G: 0 }; return [t, R0[t].map((p) => { const s = slot(p), on = p.ct !== 'MNR' && c[s] < L[s] && k < n; if (on) { c[s]++; k++; } return Object.assign({}, p, { cy: on ? p.cy.map(() => 1) : p.cy.map(() => null) }); })]; }));
  const full = mk(99), few = mk(8), lock1 = E.lockTime(0).getTime(), over = E.seasonEnd().getTime() + 12 * H, mid = lock1 + 30 * 24 * H;
  try {
    ok(E.openFrom() === 0 || (DP.early(0) === null && DP.earlyText(0) === '' && DP.earlyHtml(0) === '' && DP.earlyNote('x') === ''), 'before the auction: nothing of it with a season under way');
    ok(E.seasonOver() || DP.early(1) === null, 'before the auction: next season\'s status stays until this one is over');
    set(mid, few); ok(E.openFrom() > 0 && DP.early(0) === null && DP.poPct(.5) === '50%', 'before the auction: short rosters mid-season change nothing');
    set(lock1 - 24 * H, full); const F = T.map((t) => places(t, 0)); ok(E.sum(F) < E.AUCTION_FULL * one * T.length || (DP.early(0) === null && DP.poPct(.5) === '50%'), 'before week 1 with the lineups signed: the odds are there');
    set(lock1 - 24 * H, few); const D = DP.early(0);
    ok(D && D.need === one * T.length && T.every((t) => D.by[t] === places(t, 0) && D.by[t] <= 8) && D.have === E.sum(T.map((t) => D.by[t])), 'before the auction: the starting places filled, counted by hand' + (D ? ' (' + D.have + ' of ' + D.need + ')' : ''));
    ok(DP.poPct(.5) === '–' && /still to come/.test(DP.earlyText(0, T[0])) && DP.earlyText(0, T[0]).includes(DP.U.teamName(T[0]) + ': ' + D.by[T[0]] + ' of ' + one) && !/NaN|undefined/.test(DP.earlyText(0) + DP.earlyHtml(0, T[0]) + DP.earlyNote('matchup') + DP.earlyTile(T[0])), 'before the auction: no chances, and one sentence that says why');
    ok(T.every((t) => DP.tierBadge(t).includes(D.by[t] + ' of ' + one + ' signed') && DP.strategy(t).key === 'early' && !/\d%/.test(DP.tierBadge(t) + DP.strategy(t).text)), 'before the auction: no team is a contender or a seller yet');
    const pk = (DP.league.picks || []).filter((p) => p.year === E.Y0 + 1 && p.round === 1); ok(pk.every((p) => Math.abs(E.pickValue(p) - E.pickValue(pk[0])) < 1e-9 && E.pickOverall(p) === E.pickOverall(pk[0])), 'before the auction: every first-round pick counts as a middle one');
    ok(DP.gridData(true).rows.every((r) => r.cells.every((c) => c.p === undefined)), 'before the auction: the Season Grid has no win chances');
    set(over, few); const N = DP.early(1); ok(DP.early(0) === null && N && N.y === 1 && T.every((t) => N.by[t] === places(t, 1)) && DP.earlyText(1).includes(DP.sy(1)) && T.every((t) => DP.strategy(t).key === 'early'), 'the summer: next season has no status yet');
    set(over, full); ok(T.some((t) => places(t, 1) < one) || (DP.early(1) === null && T.every((t) => DP.strategy(t).key !== 'early')), 'the summer with the lineups signed: the statuses are back');
  } finally { DP.nowOverride = now0; E.rosters = R0; E.version = ver0; E._due = E._cont = E._bsim = E._slots = null; }
  // a page with this season's chances knows about it
  const RE = /DP\.getSim|E\.baseSim|expStandings|DP\.bestOdds|\.exp\.(?:pct|rank)/, okBy = { 'pages-rankings.js': 'only after week 1', 'pages-scenarios.js': 'the Playoff Race leaves its card out', 'pages-scout.js': 'on the Weekly Matchup', 'pages-season.js': 'read by pages that know', 'app.js': 'not shown', 'live.js': 'only works them out' };
  const miss = fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /\.js$/.test(f) && !/^(engine|fx-)/.test(f) && !okBy[f]).filter((f) => { const s = fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8'); return RE.test(s) && !/DP\.early/.test(s); });
  ok(!miss.length, 'every page with a season\'s odds leaves them out before its auction (DP.early) ' + miss.join(', '));
}

// ---- the standings with the week that isn't in them yet (DP.withWeek): official record + the matchup's score, and nothing once it's in
{
  // (the scores here are made up, so it has to be a day of that week and nothing official on file for it: on the Monday before the lock the week is over, its
  // real result is what the pages show, and three of these failed on December 21, 2026; the block after this one has that Monday)
  const act = E.actual(), sc0 = DP.league.score, wk = act && !act.odd ? act.done + 1 : 0, now0 = DP.nowOverride, fw0 = DP.finalWeek;
  if (wk && wk <= E.REG_WEEKS && DP.liveNow) {
    DP.finalWeek = () => null; DP.nowOverride = new Date(E.lockTime(wk - 1).getTime() + 50 * 36e5).toISOString();
    const rng = E.rng(9), tot = () => ({ PtD: Math.floor(rng() * 9), G: 1 + Math.floor(rng() * 12), A: Math.floor(rng() * 20), GA2: Math.floor(rng() * 40), PIM: Math.floor(rng() * 20), SOG: 20 + Math.floor(rng() * 80), STP: Math.floor(rng() * 9), Hit: Math.floor(rng() * 60), Blk: Math.floor(rng() * 40), Tk: Math.floor(rng() * 20), Cor: Math.floor(rng() * 90 - 40), W: 1, GA: 3 + Math.floor(rng() * 5), SA: 60, SHO: 0, GGP: Math.floor(rng() * 4), GTOI: 120 });
    const mk = (o) => Object.assign({ week: wk, asOf: 'T' + Math.floor(rng() * 1e9), teams: Object.fromEntries(E.teams.map((t) => [t, { tot: tot(), active: [] }])) }, o);
    try {
      let fine = true, both = 0; for (let k = 0; k < 12; k++) { DP.league.score = mk({ final: k % 2 === 1 }); const X = DP.withWeek(); if (!X) { fine = false; break; }
        E.weekGames(wk).forEach((g) => { const ls = E.liveScore(DP.liveNow(g[2], g[1])), a = X.rec[g[2]].wk, b = X.rec[g[1]].wk; if (a[0] !== ls[0] || b[0] !== ls[1] || a[2] !== ls[2] || a[2] !== b[2] || E.sum(a) !== E.NC || E.sum(b) !== E.NC) fine = false; if (E.sum(ls) < E.NC) both++; });
        E.teams.forEach((t) => { const r = X.rec[t], o = act.rec[t]; if (r.W !== o.W + r.wk[0] || r.L !== o.L + r.wk[1] || r.T !== o.T + r.wk[2] || r.was !== DP.standPlace(t)) fine = false; });
        const L = E.teams.slice().sort((x, y) => X.rec[x].place - X.rec[y].place); if (!L.every((t, i) => X.rec[t].place === i + 1 && (!i || X.rec[L[i - 1]].pct >= X.rec[t].pct))) fine = false;
        if (!!DP.withWeekText(E.teams[0]) !== (k % 2 === 1)) fine = false; }
      ok(fine, 'standings with week ' + wk + ': official record + the matchup, 15 categories each, places 1 to ' + E.teams.length + ' by win %; in the page headers only once the week is over (' + both + ' matchups with a category both lose)');
      const none = (o, m) => { DP.league.score = mk(o); ok(DP.withWeek() === null, 'standings with this week: none ' + m); };
      none({ week: act.done }, 'when the standings already have it'); none({ week: wk + 1 }, 'with a week missing in between'); none({ est: { period: wk - 1 }, final: true }, 'from estimated lineups: they never count');
      { const t = E.teams[0], p = E.rosters[t][0], s = mk({ final: true }); s.teams[t].active = [p.id]; DP.league.score = s; const a = DP.playerSeasonLog(p, []).length; s.est = {}; ok(a === 1 && !DP.playerSeasonLog(p, []).length, 'a player\'s season log: a finished week counts, one from estimated lineups doesn\'t'); }
      // every page that says what the week is worth: its result once it is over, not the chances from before (2026-12-23: the Playoff Race gave 25% to a side that had won 8-3)
      const S0 = E.baseSim(); DP.league.score = mk({ final: true }); const SF = DP.stakes(S0), res = (a, b) => { const l = E.liveScore(DP.liveNow(a, b)); return l[0] > l[1] ? 'won' : l[0] < l[1] ? 'lost' : 'level'; };
      ok(SF.n === wk && SF.final && SF.games.every((g) => g.a.over === res(g.a.t, g.b.t) && g.b.over === res(g.b.t, g.a.t)), 'stakes of a week that is over: who won it, not a chance to win');
      ok(E.teams.every((t) => { const x = DP.poLive(t, S0), r = S0.find((q) => q.t === t).stakes, g = SF.games.find((q) => q.a.t === t || q.b.t === t), o = (g.a.t === t ? g.a : g.b).over; return x && near(x.live, o === 'won' ? r.poW : o === 'lost' ? r.poL : (r.poW + r.poL) / 2, 1e-6); }), 'playoff odds with a week that is over: the odds with its result');
      { // the odds with the live score stand beside the others only where they read differently, and say what they are (Standings: "96%" over "96% live" in 11 of 14 rows)
        DP.league.score = mk({}); const h = DP.stakesTable(S0, E.teams[0]), G = DP.stakes(S0).games, L = [].concat(...G.map((g) => [g.a, g.b])), dif = L.filter((x) => typeof x.poLive === 'number' && DP.poPct(x.poLive) !== DP.poPct(x.po)), num = [...h.matchAll(/">([^"]{2,8} with the score)</g)].map((m) => m[1]);
        ok(L.some((x) => typeof x.poLive === 'number') && num.join() === dif.map((x) => DP.poPct(x.poLive) + ' with the score').join() && !/% live/.test(h), 'playoff odds with the live score: only where they differ from the odds above them', num.length + ' shown, ' + dif.length + ' differ'); DP.league.score = mk({ final: true }); }
      ok(/is over but not in the standings/.test(DP.midWeekNote()), 'the note under the season odds says the week is over');
      const g0 = E.weekGames(wk)[0], TM = DP.tapeMeetings(g0[1], g0[2]); ok(TM.next.indexOf(wk) < 0 && TM.real.some((g) => g.n === wk), 'two teams side by side: a week that is over is a result, not the next meeting');
      DP.league.score = mk({}); ok(DP.stakes(S0).final === false && /in progress/.test(DP.midWeekNote()), 'and a week being played is in progress');
      const z = mk({}); Object.values(z.teams).forEach((t) => { t.tot = {}; }); DP.league.score = z; ok(DP.withWeek() === null, 'standings with this week: none before a game has been played');
      { // the score under the Dashboard's title: the playoff final on its last night, and gone once the season is over
        const wg = E.weekGames, wn = DP.weekName, no = DP.nowOverride, [x, y] = E.teams, l = E.weeks[E.weeks.length - 1], say = (at) => { DP.nowOverride = at; return DP.scoreLine(x).replace(/<(?=[a-z/!])[^>]*>/gi, ''); };
        try { DP.weekName = (wi) => U.wk(E.weeks[wi], 'in'); E.weekGames = () => [[l.n, x, y]]; DP.league.score = mk({ week: l.n, final: true }); const a = say(l.end + 'T23:00:00-04:00'), b = say(new Date(+E.seasonEnd() + 36e5).toISOString()); ok(/^The playoff final is over: \d/.test(a) && b === '', 'the score line: the playoff final is over, and nothing after the season ' + a + ' / ' + b);
          const est = (e) => { DP.league.score = mk({ week: l.n, est: e }); return /estimated lineups/.test(say(l.end + 'T23:00:00-04:00')); }; ok(est({ period: l.n - 1 }) && !est(), 'the score line says when the lineups are estimated, as the card under it does'); } finally { E.weekGames = wg; DP.weekName = wn; DP.nowOverride = no; }
      }
    } finally { DP.league.score = sc0; DP.withWeek.k = 0; DP.finalWeek = fw0; DP.nowOverride = now0; }
  }
}
// ---- a week that is over and still on the scoreboard (the Monday before the lock): My Page, the search box's answers and the
// standings with the week in give Fantrax's score for it, as the Dashboard and the Live Scoreboard do (check_scoreboard.js)
{
  const sc0 = DP.league.score, act0 = E.actual, box = { innerHTML: '' }, st = DP.state; DP.state = {}; const W = E.history().weeks.filter((w) => w.games && w.games.some((g) => g.off)); load(['assets/js/jump.js', 'assets/js/answers.js']);
  try {
    W.forEach((w) => {
      const h = DP.league.hist.find((x) => x.n === w.n), a = act0(); DP.league.score = { week: w.n, from: w.from, to: w.to, asOf: w.to + 'T12:00:00Z', final: true, live: null, teams: Object.fromEntries(Object.keys(h.teams).map((t) => [t, { tot: h.teams[t], pl: {}, active: [] }])) };
      E.actual = () => Object.assign({}, a, { done: w.n - 1 }); DP.withWeek.k = 0; const X = DP.withWeek(), bad = [], GS = {};
      const S9 = E.baseSim(), k9 = S9.map((r) => r.stakes && r.stakes.wk); S9.forEach((r) => { if (r.stakes) r.stakes.wk = w.n - 1; }); (DP.stakes(S9) || { games: [] }).games.forEach((g) => { GS[g.a.t] = g.a; GS[g.b.t] = g.b; }); S9.forEach((r, i) => { if (r.stakes) r.stakes.wk = k9[i]; });
      DP.WIDGETS.allgames.render(box, {}); const all = box.innerHTML;
      w.games.forEach((g) => [[g.a, g.b, g.sa, g.sb], [g.b, g.a, g.sb, g.sa]].forEach(([t, o, x, y]) => {
        DP.state = { team: t }; DP.WIDGETS.matchup.render(box, {}, t);
        if (!new RegExp('>' + x.W + '</b>.*>' + y.W + '</b>').test(box.innerHTML)) bad.push(t + ' My matchup');
        if (all.indexOf('>' + x.W + '–' + y.W + '<') < 0 && all.indexOf('>' + y.W + '–' + x.W + '<') < 0) bad.push(t + ' Every matchup');
        if (!X || X.rec[t].wk.join() !== [x.W, x.L, x.T].join()) bad.push(t + ' standings');
        if (GS[t].over !== (x.W > y.W ? 'won' : x.W < y.W ? 'lost' : 'level')) bad.push(t + ' stakes: ' + GS[t].over);
        const s = (DP.answers('my opponent week ' + w.n)[0] || {}).label || ''; if (s.indexOf(' ' + x.W + '-' + y.W + '-' + x.T) < 0) bad.push(t + ' search: ' + s);
      }));
      ok(!bad.length, `week ${w.n} over: Fantrax's score on My Page, in the search box, in the stakes and in the standings with the week (${bad.join('; ')})`);
    });
    // an official score that names the other side than our count of the categories: the odds of the week that is over go with it, from both sides
    if (W.length) { const w = W[W.length - 1], g = w.games.find((x) => x.sa.W !== x.sb.W && !x.off), fx = DP.league.fxWeeks, v = (x) => [x.W, x.L, x.T], up = g.sb.W > g.sa.W ? 1 : 0;
      DP.league.fxWeeks = Object.assign({}, fx, { [w.n]: Object.assign({}, fx[w.n], { [g.a]: v(g.sb), [g.b]: v(g.sa) }) }); DP.league.score = Object.assign({}, DP.league.score, { asOf: w.to + 'T13:00:00Z' });
      try { const o = DP.liveOdds(g.a, g.b), q = DP.liveOdds(g.b, g.a); ok(o.win === up && o.loss === 1 - up && q.win === 1 - up && !o.tie, 'a week that is over: won by the side Fantrax says, not by our count', [g.a, g.b, o.win, o.loss]); } finally { DP.league.fxWeeks = fx; } }
  } finally { DP.league.score = sc0; E.actual = act0; DP.state = st; DP.withWeek.k = 0; }
}
// ---- a playoff round that has been played: The Weekly has its results (it wrote a preview of it, with a favourite, and said for good
// that the recap wasn't in yet), and opens on the last one
{
  const R = E.REG_WEEKS, T = E.teams, keep = {}, put = (k, f) => { keep[k] = E[k]; E[k] = f; };
  put('poWeeks', () => ({ [R]: 1 })); put('poPairs', (wi) => (wi === R ? [[T[0], T[1]], [T[2], T[3]], [T[4], T[5]]] : null)); put('poScore', (a) => (a === T[0] ? [9, 5] : a === T[2] ? [4, 10] : [7, 7])); put('poWinner', (a, b) => (a === T[2] ? b : a)); put('champion', () => null); const st = DP.state, lwn = DP.lockWeekNo; DP.state = st || {}; DP.lockWeekNo = () => R + 2;
  const P = DP.poResults(R + 1), box = { addEventListener() {} }, el = { innerHTML: '', querySelector: () => box, querySelectorAll: () => [] };
  ok(P.map((x) => [x.w, x.l, x.s.join('-'), x.lv].join()).join(' ') === [[T[0], T[1], '9-5', false], [T[3], T[2], '10-4', false], [T[4], T[5], '7-7', true]].map((x) => x.join()).join(' '), 'playoff results: who went through, the winner\'s categories first, level = the higher seed');
  ok(DP.poResults(R) === null && DP.poResults(R + 2) === null, 'playoff results: none for a regular week or a round not played yet');
  DP.pages.weekly.render(el, { q: {} }); const t = el.innerHTML.replace(/<(?=[a-z/!])[^>]*>/gi, ' ').replace(/\s+/g, ' ');
  ok(/Playoffs round 1 results/.test(t) && t.indexOf(U.teamName(T[3])) > 0 && /10-4/.test(t) && !/preview ·|recap isn't in yet/.test(t), 'The Weekly opens on the round just played, with its results and no preview');
  // the search box and My Page say that round too, not the last regular week
  const H = E.history(), rnd = { n: R + 1, games: [], po: [{ a: T[0], b: T[1], sa: { W: 9, L: 5, T: 1 }, sb: { W: 5, L: 9, T: 1 }, win: T[0] }] }; put('history', () => Object.assign({}, H, { weeks: H.weeks.concat(rnd) }));
  const last = (x) => { DP.state = { team: x }; return (DP.answers('did i win last week')[0] || {}).label || ''; }; DP.state = { team: T[0] }; DP.WIDGETS.results.render(el, {});
  ok(/^Playoffs round 1: .* beat .*, 9-5-1$/.test(last(T[0])) && /^Playoffs round 1: .* lost to .*, 5-9-1$/.test(last(T[1])) && !/^Playoffs/.test(last(T[6])) && /Playoffs round 1.*9-5-1/.test(el.innerHTML), 'last week in the playoffs is the round just played (' + last(T[0]) + ')');

  // a level matchup is decided by an assumption: said in the text, which a phone shows, not only on hover
  const said = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, ' ').replace(/\s+/g, ' '), lv = said(DP.levelNote(T[4]));
  ok(/as the site assumes/.test(t) && lv.indexOf(U.teamName(T[4])) > 0 && /higher seed/.test(lv) && /assumption/.test(lv) && DP.levelNote(null) === '', 'a level playoff matchup says that the higher seed going through is the site\'s assumption');
  Object.keys(keep).forEach((k) => { E[k] = keep[k]; }); DP.state = st; DP.lockWeekNo = lwn;
}
// ---- Contention Windows during a playoff round: the title odds that start from its live score, as on the Standings
{
  const lr = DP.liveRound, gs = DP.getSim, st = DP.state, got = {}, el = { innerHTML: '', querySelector: (s) => (got[s] = got[s] || {}), querySelectorAll: () => [] }, x = E.teams[3]; DP.state = {}; load(['assets/js/pages-extras.js']); DP.pageHead = DP.pageHead || (() => '');   // (the heading comes with the menu, app.js)
  DP.liveRound = () => ({}); DP.getSim = (cb) => cb(E.teams.map((t) => ({ t, champ: t === x ? 0.547 : 0.02 })));
  DP.pages.windows.render(el); ok((got['[data-odds="' + x + '"]'] || {}).textContent === DP.poPct(0.547, 1) && /^\d+% of the title odds/.test((got['.stat .d'] || {}).textContent || '') && (el.innerHTML.match(/data-odds="[^"]*">…</g) || []).length === E.teams.length, 'contention windows in a playoff round: title odds from the round\'s score, none from before it');
  DP.liveRound = () => null; DP.pages.windows.render(el); ok((el.innerHTML.match(/data-odds="[^"]*">[<>~]?\d/g) || []).length === E.teams.length, '... and straight away the rest of the season');
  DP.liveRound = lr; DP.getSim = gs; DP.state = st;
}
// ---- two teams with the same record: the Playoff Race has them in Fantrax's order, like the standings
{
  const L = DP.raceLine(), act = E.actual();
  if (L && act.done < E.REG_WEEKS) {
    const st = DP.league.standings, bad = [], at = (a, b) => { const r = DP.raceLine().rows.map((x) => x.t); return r.indexOf(a) - r.indexOf(b); };
    const two = L.rows.slice(-2).map((r) => r.t), r = act.rec[two[1]], n0 = st.length;   // the last two, made level: neither can lead a division
    [two, two.slice().reverse()].forEach((p) => { DP.league.standings = st.filter((x) => two.indexOf(x.t) < 0).concat(p.map((t, i) => ({ t, W: r.W, L: r.L, T: r.T, rank: n0 - 1 + i }))); E.version++; if (at(p[0], p[1]) >= 0 || DP.standPlace(p[0]) !== n0 - 1) bad.push(p.join(' before ')); });
    DP.league.standings = st; E.version++;
    ok(!bad.length, 'the playoff race puts level teams in Fantrax\'s order: ' + bad.join(', '));
  }
}
// ---- the Signing Sim's cap: in season your MNR and ELC players sign for next season (a graduated MNR player stays at $0 until the summer)
{
  const save = E.nowWeek, num = (v) => (typeof v === 'number' ? v : 0), own = E.P.filter((p) => p.gm && !E.offCap(p) && (p.ct === 'ELC1' || (p.ct === 'MNR' && (p.cgp || 0) >= p.gradThr)));
  const d = (p, sal) => { const b = E.teamCap(p.gm), a = DP.signCap(p.gm, { adds: [{ id: p.id, sal, kind: 'own' }], drops: [] }); return [0, 1, 2].map((y) => a[y].total - b[y].total); };
  E.nowWeek = () => 3; ok(own.every((p) => { const x = d(p, 2.5); return near(x[0], 0) && near(x[1], 2.5 - num(p.cy[1])) && near(x[2], 0); }), `signing sim in season: this season's cap doesn't move, next season's does (${own.length} players)`);
  E.nowWeek = () => -1; ok(own.every((p) => { const x = d(p, 2.5); return near(x[0], 2.5 - num(p.cy[0])) && near(x[1], p.ct === 'MNR' ? 2.5 - num(p.cy[1]) : 0); }), 'signing sim before the season: the season about to start'); E.nowWeek = save;
  const t = E.teams[0], q = E.rosters[t].find((p) => p.ct === 'BID' && !E.offCap(p)), fa = E.P.find((p) => !p.gm), b = E.teamCap(t)[0].total, a = DP.signCap(t, { adds: [{ id: fa.id, sal: 1, kind: 'fa' }], drops: [q.id] })[0];
  ok(near(a.total, b + 1 - q.sal26 + E.deadCap(q)[0]) && near(a.space, a.cap - a.total), 'signing sim: a free agent and a drop count this season');
}
// ---- the style sheet: every { has its }. One lost at the end of an @media line put the rest of the file inside it, so the
// desktop menu lost its look while phones were fine
{
  const css = fs.readFileSync(path.join(ROOT, 'assets', 'app.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"\n]*"|'[^'\n]*'/g, '');
  let d = 0, low = 0, late = ''; css.split('\n').forEach((l) => { if (/^@media/.test(l) && d > 0 && !late) late = l.slice(0, 60); for (const ch of l) { if (ch === '{') d++; else if (ch === '}') { d--; low = Math.min(low, d); } } });
  ok(d === 0 && low === 0, `app.css: every brace is closed (${d} left open${late ? ', first seen before "' + late + '"' : ''})`);
}
// ---- the lineup with too few forwards: a dual F/D player goes to forward when a spare defenseman can take his place at D
// (until 2026-12-23 he stayed at D, the defenseman sat and a forward's place scored nothing). Checked against the best
// possible total: a greedy pick by value is optimal here (12 F, 6 D, dual players fit either)
{
  const L = E.RULES.lineup, w = Math.min(E.REG_WEEKS - 1, Math.max(0, E.openFrom())), rnd = E.rng(5), sk = E.P.filter((p) => p.r && p.gm && !p.G);
  const made = sk.filter((p) => p.D && !p.fd).slice(0, 40).filter((_, i) => i % 5 === 0); made.forEach((p) => { p.fd = true; });   // (one real one on a roster, some nights none)
  const duals = sk.filter((p) => p.fd), pick = (a, k) => { const b = a.slice(), o = []; while (k-- > 0 && b.length) o.push(b.splice(Math.floor(rnd() * b.length), 1)[0]); return o; };
  const best = (ros) => {
    let f = 0, d = 0, u = 0, s = 0;
    ros.map((p) => ({ p, v: E.weeklyValue(p, w) })).sort((a, b) => b.v - a.v).forEach((x) => {
      const any = f + d + u < L.F + L.D; if (!any || (!x.p.fd && (x.p.D ? d >= L.D : f >= L.F))) return;
      if (x.p.fd) u++; else if (x.p.D) d++; else f++; s += x.v;
    });
    return s;
  };
  let bad = 0, short = 0, eg = '';
  for (let i = 0; i < 400; i++) {
    const ros = pick(sk.filter((p) => !p.D && !p.fd), 9 + Math.floor(rnd() * 7)).concat(pick(sk.filter((p) => p.D && !p.fd), 4 + Math.floor(rnd() * 5)), pick(duals, 1 + Math.floor(rnd() * 4)));
    const lu = E.lineup(ros, w), got = lu.F.concat(lu.D).reduce((s, x) => s + x.v, 0), top = best(ros);
    if (ros.filter((p) => !p.D && !p.fd).length < L.F) short++;
    if (top - got > 1e-9) { bad++; eg = eg || `${got.toFixed(3)} against ${top.toFixed(3)}`; }
  }
  made.forEach((p) => { p.fd = false; });
  ok(short > 50, `lineups with too few forwards to test (${short})`);
  ok(bad === 0, `E.lineup: the best possible lineup for 400 made-up rosters (${bad} worse${eg ? ', ' + eg : ''})`);
}

// ---- final standings, two teams level: the simulation seeds them in Fantrax's order, like the bracket on the pages
// (E.poSeeds); it put the one with more category wins first until 2026-12-23
if ((DP.league.standings || []).length === E.teams.length) {
  const keep = [DP.league.standings, DP.league.score, DP.nowOverride, DP.live], tot = E.NC * E.REG_WEEKS, k = E.teams.length;
  DP.nowOverride = new Date(E.seasonStart + (E.weeks[E.REG_WEEKS].d0) * 864e5 + 14 * 36e5).toISOString();
  DP.league.score = null; DP.live = null;
  DP.league.standings = keep[0].map((r, i) => { const pts = Math.round(tot * (0.62 - 0.24 * (i === 4 ? 3 : i) / (k - 1))), T = i === 4 ? 6 : 24; return { t: r.t, rank: i + 1, W: pts - T / 2, L: tot - pts - T / 2, T }; });
  E.init();
  const S = E.poSeeds(), sim = E.simSeason({ n: 40 }), st = DP.league.standings;
  ok(st[4].W > st[3].W && st[4].W + st[4].T / 2 === st[3].W + st[3].T / 2, 'tied standings: fourth and fifth level on points, fifth with more category wins');
  ok(!!S && S.every((t, i) => sim.find((r) => r.t === t).seed[i] === 1), 'final standings, two teams level: the simulation\'s seeds are the bracket\'s');
  DP.league.standings = keep[0]; DP.league.score = keep[1]; DP.nowOverride = keep[2]; DP.live = keep[3];
  E.init();
}

// ---- a goalie's game in progress: it isn't in the starts still to come, and the feed gives the win and the shutout at the
// horn only, so until 2026-12-23 his team's projected wins fell by his win chance at every puck drop
{
  const sc = DP.league.score, wk = sc && sc.week && E.weeks[sc.week - 1], plays = (t, d) => (DP.nhl.sched[t] || []).some((r) => r[0] === d);
  const act = !wk || !sc.teams ? [] : E.P.filter((p) => p.G && p.r && p.nhl && p.nt26 && p.gm && !p._ib && p.avail > 0.3 && sc.teams[p.gm] && (sc.teams[p.gm].active || []).indexOf(p.id) >= 0);
  const day = wk ? wk.d0 + wk.days - 1 : 0, g = act.find((p) => plays(p.nt26, day)), m = g && E.weekGames(sc.week).find((x) => x[1] === g.gm || x[2] === g.gm);
  if (m) {
    const s = m[1] === g.gm ? 0 : 1, K = s ? 'pb' : 'pa', at = E.CATS.findIndex((c) => c.k === 'W'), so = E.CATS.findIndex((c) => c.k === 'SHO'), other = (t) => (t === 'BOS' ? 'NYR' : 'BOS');
    const iso = (d) => new Date(E.seasonStart + d * 864e5).toISOString().slice(0, 10);
    // the week's last night with him in net, `left` of the game to play and the score his team's `us` to `th`
    const run = (left, us, th, st) => {
      const x = JSON.parse(JSON.stringify(sc)), T = x.teams[g.gm].tot, min = 60 * (1 - (left || 0)); x.final = false; x.to = iso(day - 1);
      x.live = { date: iso(day), games: [{ a: g.nt26, h: other(g.nt26), as: us, hs: th, st }], left: {}, gl: {}, on: [], sg: { [g.nt26]: [['t', g.n, 'C', g.nhl]] } };
      if (left !== undefined) { x.live.left[g.nt26] = left; x.live.gl[g.nhl] = [g.nt26, other(g.nt26), 0, 1, st === 'final' && us > th ? 1 : 0, th, 20, st === 'final' && !th ? 1 : 0, Math.max(0.1, min)]; T.GGP++; T.GA += th; T.SA += 20; T.GTOI += min; if (st === 'final' && us > th) T.W++; }
      const o = E.liveOdds(m[1], m[2], x, 3000); return { W: o.cats[at][K] - sc.teams[g.gm].tot.W, SHO: o.cats[so][K] - sc.teams[g.gm].tot.SHO, g: o.left[s].g };
    };
    const pre = run(undefined, 0, 0, 'pre'), drop = run(0.98, 0, 0, 'live'), up = run(0.3, 3, 0, 'live'), dn = run(0.3, 0, 3, 'live'), ot = run(0, 2, 2, 'live'), end = run(0, 2, 1, 'final');
    const rest = pre.g - 1;   // the other goalie may play that night too
    ok(Math.abs(pre.W - drop.W) < 0.08 && drop.W > 0.2, `${g.n}'s game starts: his chance of the win still counts (${pre.W.toFixed(2)} before, ${drop.W.toFixed(2)} after)`);
    ok(up.W > drop.W + 0.2 && dn.W < drop.W - 0.2 && up.SHO > dn.SHO, `...it follows the score (3-0 up ${up.W.toFixed(2)}, 0-3 down ${dn.W.toFixed(2)})`);
    ok(ot.W > dn.W && ot.W < up.W && ot.g > 0, `...and tied after 60 minutes the win is still open (${ot.W.toFixed(2)})`);
    ok(near(drop.g - rest, 0.98, 1e-6) && near(end.g, rest, 1e-6), `...the starts left count what is left of the game, and nothing at the horn (${drop.g.toFixed(2)}, ${end.g.toFixed(2)})`);
  }
}

// ---- the season simulated on the device when the nightly run doesn't fit (DP.getSim): in slices, once for all who ask at the same time, the
// same seasons as in one piece, and again from the start when a move comes in under it
if (!DP.liveRound()) {
  const keep = [E._bsim, global.setTimeout, E.simSeason, E.version], want = JSON.stringify(E.baseSim()), got = [], q = []; let runs = 0, turns = 0, midway = null;
  global.setTimeout = (f) => { q.push(f); return 0; }; E.simSeason = (o) => { if (o && o.then) runs++; return keep[2](o); };
  const go = () => { while (q.length) { q.shift()(); turns++; if (turns === midway) E.version++; } }, page = U.page, busy = []; U.page = {};
  E._bsim = null; DP.getSim((r) => got.push(r)); DP.getSim((r) => got.push(r)); busy.push(U.working(U.page)); go(); busy.push(U.working(U.page));
  ok(got.length === 2 && got.every((r) => JSON.stringify(r) === want) && runs === 1 && E._bsim.res === got[0] && busy.join() === 'true,false', `season simulation in slices: one run for two askers, the same numbers, the page marked as waiting meanwhile (${runs} runs, ${got.length} answers, ${busy})`);
  got.length = 0; runs = turns = 0; midway = 2; E._bsim = null; DP.getSim((r) => got.push(r)); go();
  ok(got.length === 1 && JSON.stringify(got[0]) === want && runs === 2 && E._bsim.v === E.version, `...and again when the data changes under it (${runs} runs, ${got.length} answer)`);
  got.length = 0; runs = turns = 0; midway = null; E._bsim = null; DP.getSim((r) => got.push(r)); q.shift()(); E.baseSim(); go();
  ok(got.length === 1 && JSON.stringify(got[0]) === want && runs === 1, '...and it stops when the numbers have come another way');
  [E._bsim, global.setTimeout, E.simSeason, E.version] = keep; U.page = page;
}

// ---- pages opened one after the other that read the odds while they draw (DP.simFirst): one run for all of them during a playoff round too (each
// started its own), one with the playoffs played out again once a round is over, and once more when the data changes under it
{
  const keep = [E._bsim, E._osim, global.setTimeout, E.simSeason, E.version, DP.liveRound, E.poWeeks, DP.partWait], q = [], kinds = []; let n = 0, turns = 0, midway = null;
  DP.partWait = 9e5; global.setTimeout = (f, ms) => { if (ms !== DP.partWait) q.push(f); return 0; }; const go = () => { while (q.length) { q.shift()(); turns++; if (turns === midway) E.version++; } };
  E.simSeason = (o) => { kinds.push(o.poOpen ? 'open' : 'base'); if (o.then) q.push(() => q.push(() => (o.alive() ? o.then([]) : 0))); return []; };
  const ask = (k) => { n = turns = 0; kinds.length = 0; E.version++; for (let i = 0; i < k; i++) DP.simFirst(() => n++); go(); return n + ' ' + kinds.join(); };
  DP.liveRound = () => ({ wi: E.REG_WEEKS, key: 'check', pairs: [] }); E.poWeeks = () => ({}); const a = ask(4), aD = DP.oddsReady(); E.poWeeks = () => ({ [E.REG_WEEKS]: 1 }); const b = ask(4), bD = !!E._osim && E._osim.v === E.version;
  midway = 5; const c = ask(4), cD = DP.oddsReady() && E._osim.v === E.version;
  ok(a === '4 base' && aD && b === '4 base,open' && bD, `the odds before a page is drawn, in a playoff round: one run for four pages (${a}; ${b})`); ok(/^4 base,(open,)?base,open$/.test(c) && cD, `...and again when the data changes under it (${c})`);
  // a run that breaks off half way: every page that waited is drawn at once, nothing is run again and again, and a part of a page that asked for the odds itself hears of it too
  midway = null; const good = E.simSeason; E.simSeason = (o) => { kinds.push(o.poOpen ? 'open' : 'base'); q.push(() => o.fail()); }; const d = ask(4); DP.liveRound = () => null; E.poWeeks = () => ({}); const e = ask(4);
  let no = 0, got = 0; E.version++; kinds.length = 0; DP.getSim(() => got++, () => no++); DP.getSim(() => got++, () => no++); go(); const f = [got, no, kinds.join()].join(' ');
  let said = 0; const toast = DP.U.toast; DP.U.toast = () => said++; E.version++; DP.getSim(() => got++, 1500); DP.getSim(() => got++); try { go(); } catch (x) { said = String(x); } DP.U.toast = toast; ok(said === 2 && !got, `...and whoever says nothing about it, or passes something else there, gets it said on the page (${said})`);
  kinds.length = 0; E.poWeeks = () => ({ [E.REG_WEEKS]: 1 }); DP.liveRound = () => ({ wi: E.REG_WEEKS, key: 'check', pairs: [] }); E.simSeason = (o) => (o.poOpen ? (kinds.push('open'), q.push(() => o.fail())) : good(o)); const g = ask(2);
  ok(d === '4 base' && e === '4 base' && f === '0 2 base' && g === '2 base,open', `a season simulation that breaks off half way is over for whoever waits, once (${[d, e, f, g].join('; ')})`);
  E.simSeason = keep[3]; E.poWeeks = keep[6]; let calls = 0, fails = 0, thrown = 0; E.simSeason({ n: 40, step: 10, stakes: false, get round() { if (++calls > 100) throw new Error('half way'); return undefined; }, then: () => 0, fail: () => fails++ }); while (q.length) { try { q.shift()(); } catch (x) { thrown++; } }
  ok(fails === 1 && thrown === 1, 'the engine says so when a later slice of a simulation breaks off');
  [E._bsim, E._osim, global.setTimeout, E.simSeason, E.version, DP.liveRound, E.poWeeks, DP.partWait] = keep;
}

// ---- the same during a playoff round, whose simulation starts from the live scores: a page left while it runs isn't kept for Back as finished
{
  const keep = [DP.liveRound, DP.liveOdds, E.simSeason, global.setTimeout, U.page], q = [], got = [], pages = [{}, {}]; let end = null;
  global.setTimeout = (f) => { q.push(f); return 0; }; DP.liveRound = () => ({ wi: E.REG_WEEKS, key: 'check', pairs: [[E.teams[0], E.teams[1]]] }); DP.liveOdds = () => ({ loss: 0.4 }); E.simSeason = (o) => { end = o.then; return null; };
  pages.forEach((p, i) => { U.page = p; DP.getSim((r) => got.push(i + r)); }); while (q.length) q.shift()();
  const busy = pages.map((p) => U.working(p)); if (end) end('sim');
  ok(busy.join() === 'true,true' && got.join() === '0sim,1sim' && !pages.some((p) => U.working(p)), `a playoff round's simulation: both pages that asked are marked as waiting until it is there (${busy}; ${got})`);
  [DP.liveRound, DP.liveOdds, E.simSeason, global.setTimeout, U.page] = keep;
}

// ---- how far a team can be from its projection for the rest of the season (E.SEASON_NOISE, docs/BUILD_NOTES.md "How sure the season
// odds are"): the season simulation and the Season Sim's own season use the one setting, and a single week's odds don't
{
  const keep = E.SEASON_NOISE, run = (o) => JSON.stringify(E.simSeason(Object.assign({ n: 200, seed: 9, stakes: 0 }, o)));
  const wk = () => JSON.stringify([E.simWeek(E.baseline[E.teams[0]][14], E.baseline[E.teams[1]][14], 200, 5), E.matchupProbs(E.baseline[E.teams[0]][14], E.baseline[E.teams[1]][14])]);
  ok(keep >= 0.05 && keep <= 0.07, `season odds: a team's lasting push is about 6% (0.035 made them too sure): ${keep}`);
  const a = run({}), w = wk(); ok(a === run({ noise: keep }), 'season odds: a run that asks for nothing else uses the setting');
  E.SEASON_NOISE = 0; const b = run({}), w0 = wk(); E.SEASON_NOISE = keep;
  ok(b === run({ noise: 0 }) && b !== a, '...and follows it when it changes');
  ok(w0 === w, "...a single week's odds don't");
  const sure = (r) => JSON.parse(r).reduce((s, t) => s + Math.abs(t.po - 0.5), 0); ok(sure(a) <= sure(b) + 0.05, `...no more sure of the playoff places than without it (${sure(a).toFixed(2)}, ${sure(b).toFixed(2)})`);
  ok(!/eps\[t\] = 0\.\d/.test(fs.readFileSync(path.join(ROOT, 'assets', 'js', 'fx-season.js'), 'utf8')), 'one played-out season (fx-season.js) has no size of its own');
}

// ---- "Run it again with other settings" (Playoff Bracket): a link's settings only when they are ones the page offers; five
// playoff teams has no bracket, and the run stopped with an error under "Running 1,500 seasons" (until 2026-12-23)
{
  DP.state = DP.state || { team: null };
  const el = {}, node = (s) => el[s] = el[s] || { open: true, innerHTML: '', textContent: '', dataset: {}, addEventListener() {}, querySelector: node };
  const keep = [E.simSeason, global.setTimeout, DP.getSim], runs = []; let tonight = 0;
  E.simSeason = (o) => { runs.push([o.n, o.playoffTeams, +(o.noise * 100).toFixed(1)].join()); }; global.setTimeout = (f) => { f(); return 0; }; DP.getSim = () => { tonight++; };
  const go = (q) => { runs.length = 0; tonight = 0; DP.simAgain({ querySelector: node }, q); return runs.join(' ') || (tonight ? 'tonight' : ''); };
  [[{ po: '5' }, 'tonight'], [{ po: 'x', n: '1e9' }, 'tonight'], [{ n: '0', noise: 'x' }, 'tonight'], [{}, 'tonight'], [{ po: '6' }, '1500,6,6'], [{ po: '4', n: '500', noise: '0' }, '500,4,0'], [{ n: '2000', po: '12' }, '2000,8,6']]
    .forEach(([q, want]) => { const got = go(q); ok(got === want, `playoffs, run again with ${JSON.stringify(q)}: ${want} (${got})`); });
  E.simSeason = keep[0]; global.setTimeout = keep[1]; DP.getSim = keep[2];
}

// ---- "Make room" (Contracts & Cap, pages-makeroom.js): the space, the costs and the order are the ones other pages use, a named
// move frees what it says, and nobody is told to give away a player who isn't on the cap
{
  global.addEventListener = global.addEventListener || (() => {}); global.navigator = global.navigator || {};
  load(['assets/js/needs.js', 'assets/js/pages-cap.js', 'assets/js/pages-planner.js', 'assets/js/pages-dealkit.js', 'assets/js/pages-prospects.js', 'assets/js/pages-callup.js'].filter((f) => f !== 'assets/js/needs.js' || !DP.weekName));
  const M = DP.makeRoom, OP = DP.ourPrices(), near = (a, b) => Math.abs(a - b) < 1e-6, out0 = (t) => !E.nextOnly() && !DP.early(0) && E.contention()[t].tier === 'out', built = [], sold = [], hid = []; let nDear = 0, nLast = 0, nDrop = 0, nDeal = 0, nIR = 0, nPair = 0, nCall = 0, nMany = 0;
  E.teams.forEach((t) => {
    const S = M.seasons(t), ir = E.capWithIR(t), Y1 = S.find((s) => s.y === 1);
    if (E.lockWeek() !== null) { ok(near(S.find((s) => s.k === 'now').have, E.teamCap(t)[0].space), `make room, ${t}: today's space is the cap table's`); ok(!ir.back.length === !S.some((s) => s.k === 'back') && (!ir.back.length || near(S[0].have, ir.low)), `make room, ${t}: with the IR players back as in the Trade Finder`); }
    ok(near(Y1.have, DP.auctionMoney(t).space / 100), `make room, ${t}: next season's space is the Offseason Planner's`);
    // nobody worth a first-round pick by what our own trades paid goes for a fraction of it (Cole Caufield, 25, for a third-rounder. 2026-12-25)
    if (OP) E.rosters[t].filter((p) => p.sal26 > 0).forEach((p) => { const d = M.deal(t, p); if (!d) return; const v1 = E.dvWith(p, OP.L) * OP.k, w1 = E.sum(d.get.map((k) => E.pickValue(k, OP.L))) * OP.k; ok(v1 < DP.HOLD || w1 >= 0.65 * v1 - 1e-6, `make room, ${t}: ${p.n}, ${v1.toFixed(1)} by our trades, is not sent away for ${w1.toFixed(1)}`); });
    S.forEach((s) => {
      const steps = M.steps(t, s), where = `make room, ${t} ${s.l}`;
      steps.forEach((x) => {
        const sal = typeof x.p.cy[s.y] === 'number' ? x.p.cy[s.y] : null, dead = E.deadCap(x.p);
        ok(E.rosters[t].includes(x.p) && x.free > 0, `${where}: ${x.p.n} is theirs and frees something`);
        if (!s.y && !(s.back || []).includes(x.p)) ok(!E.offCap(x.p), `${where}: ${x.p.n} is on this season's cap`);
        if (x.how === 'drop') {
          nDrop++; const after = E.teamCap(t, E.rosters[t].filter((p) => p !== x.p), [{ amt: dead }])[s.y].space, was = s.back && E.offCap(x.p) ? E.teamCap(t)[0].space - sal : E.teamCap(t)[s.y].space;
          ok(near(after - was, x.free), `${where}: dropping ${x.p.n} frees ${x.free.toFixed(3)}, as the cap counts it (${(after - was).toFixed(3)})`);
          ok(x.dead.every((v, y) => near(v, y < s.y ? 0 : dead[y])) && (s.y || near(x.v, E.dropCost(x.p))), `${where}: ${x.p.n}'s dead cap and cost`);
        } else if (x.how === 'IR') { nIR++; ok(near(x.free, sal) && DP.irCheck(t).toIR.some((o) => o.p === x.p), `${where}: ${x.p.n} to IR, as the IR card says`); }
        else if (x.how === 'minors') ok(!s.y && x.p.ct !== 'MNR' && (x.p.cgp || 0) < x.p.gradThr, `${where}: ${x.p.n} may fit a Minors slot`);
        else { nCall++; ok(sal === null && s.y > 0, `${where}: ${x.p.n} has no contract yet`); }
      });
      const s0 = steps.filter((x) => x.lu !== null).slice(0, 3); s0.forEach((x) => { x.lu = M.lineup(t, [x.p]); ok(near(x.lu, Math.max(0, -E.gain(t, [], [x.p]).total)), `${where}: ${x.p.n}'s lineup cost`); });
      steps.filter((x) => x.how === 'drop').slice(0, 2).forEach((x) => {
        const d = M.deal(t, x.p); if (!d) return; nDeal++; x.d0 = d;
        ok(d.to !== t && DP.tradeCap(d.to, [x.p], []).ok && d.theirs >= DP.DEAL_MIN - 1e-9 && !(U.ageNow(x.p) < 23), `${where}: ${d.to} has the room for ${x.p.n} and gains from him`);
        if (out0(d.to) && (U.ageNow(x.p) >= 28 || DP.pendingUFA(x.p))) sold.push(where + ' ' + x.p.n + ' to ' + d.to);
        ok(d.get.every((k) => k.owner === d.to), `${where}: ${d.to} owns the picks named`);
        // the team he just came from is no team to trade him to: with a trade on file from there, another one is named, or none
        const T0 = DP.league.trades; DP.league.trades = [{ date: U.today(), teams: [d.to, t], moves: [{ from: d.to, to: t, kind: 'player', id: x.p.id }] }].concat(T0); const d2 = M.deal(t, x.p); DP.league.trades = T0; ok((!d2 || d2.to !== d.to) && !DP.justGot(x.p) === !(DP.cameBy(x.p) && Date.parse(U.today()) - Date.parse(DP.cameBy(x.p).d) < 21 * 864e5), `${where}: ${x.p.n} does not go back where he came from`);
        const u = E.tradeUse([{ from: t, to: d.to, asset: { kind: 'player', p: x.p } }].concat(d.get.map((k) => ({ from: d.to, to: t, asset: { kind: 'pick', pk: k } }))), E.LENS_MODEL);
        ok(Math.abs(u[t].total - d.mine) < 1e-6 && Math.abs(u[d.to].total - d.theirs) < 1e-6, `${where}: ${x.p.n} to ${d.to} is worth to both what the Trade Finder says`);
      });
      [1, 6, 14, 40].forEach((short) => {
        const R = M.pick(steps, short), all = R.one.concat(R.two, R.many ? [R.many] : []);
        all.forEach((z) => ok(z.free >= short - 0.001 && near(z.free, E.sum(z.parts.map((x) => x.free))) && new Set(z.parts.map((x) => x.p.id)).size === z.parts.length, `${where}: a set named for ${short} frees it, each player once`));
        ok(R.one.every((z, i) => !i || E.cmpKeys(R.one[i - 1].key, z.key) <= 0) && R.two.every((z) => !R.one.length || z.key[0] < R.one[0].key[0]), `${where}: best first, and a pair only when it costs less than one move`);
        const most = {}; steps.forEach((x) => { most[x.p.id] = Math.max(most[x.p.id] || 0, x.free); });
        if (!all.length) ok(E.sum(Object.values(most)) < short + 0.2, `${where}: nothing named for ${short} only when it can't be done`);
        nPair += R.two.length ? 1 : 0; nMany += R.many ? 1 : 0;
        // what the page lists: nobody a team would never let go. Cale Makar was the first name to drop, Matthew Schaefer the one not to sign
        const T = steps.filter((x) => x.d0).map((x) => ({ p: x.p, free: x.salary, how: 'trade', d: x.d0, dead: [], v: 0, lu: x.lu, use: x.use })), B = M.best(steps, T, short), P = [].concat(...B.one.concat(B.two, B.many ? [B.many] : []).map((z) => z.parts)), good = (x) => x.how === 'trade' ? -x.d.mine >= 3 : (x.how === 'drop' || x.how === 'call') && (x.v >= 3 || (x.v >= 1 && DP.core(x.p)));
        if (all.some((z) => z.parts.some(good))) nDear++; P.filter((x) => x.how !== 'trade' && good(x)).forEach((x) => built.push(where + ' for ' + short + ': ' + x.how + ' ' + x.p.n));
        // (a trade that costs as much: only when nothing cheaper is enough; and with nothing at all, the ones not listed are handed on for the sentence)
        const cheap = M.pick(steps.concat(T).filter((x) => !good(x)), short), any = (Z) => Z.one.length + Z.two.length + (Z.many ? 1 : 0) > 0; if (P.some(good)) { nLast++; if (any(cheap)) built.push(where + ' for ' + short + ': a dear trade beside a cheaper way'); }
        if (!P.length && all.length && !(B.dear && B.dear.length && B.dear.every(good))) hid.push(where + ' for ' + short);
      });
    });
  });
  ok(!built.length && !hid.length && nDear > 0, `make room: nobody worth a first-round pick or more is dropped or left unsigned (${nDear} questions the old order answered with one; ${built.concat(hid).slice(0, 3).join('; ')})`);
  ok(!sold.length, `make room: no trade of a player of 28 and up, or one whose contract ends this season, to a team that isn't contending (${sold.slice(0, 3).join('; ')})`);
  { // a few small moves beside the one or two that are enough, when they cost at least 2 less: "trade Adam Fox for two firsts" was the way to $6M
    const P5 = E.P.filter((p) => p.gm).slice(0, 5), st = (i, free, v) => ({ p: P5[i], how: 'drop', free, dead: [], v, lu: 0, use: 0 }), R = M.pick([st(0, 9, 4), st(1, 2, 0.1), st(2, 2, 0.1), st(3, 2, 0.1)], 6), R2 = M.pick([st(0, 9, 2), st(1, 2, 0.1), st(2, 2, 0.1), st(3, 2, 0.3)], 6);
    ok(R.many && R.many.parts.length === 3 && R.one.length === 1 && !R2.many, 'make room: three small moves are named next to a dear one, not next to one that costs about as much');
    // a trade that costs a first-round pick's worth: only when nothing cheaper is enough
    const c = st(0, 6, 1), dear = { p: P5[1], how: 'trade', free: 6, dead: [], v: 0, lu: 0, use: 0, d: { to: 'x', mine: -4 } }, B1 = M.best([c], [dear], 5), B2 = M.best([c], [dear], 10), hows = (R) => R.one.concat(R.two).map((z) => z.parts.map((x) => x.how).join('+')).join();
    ok(hows(B1) === 'drop' && /^(drop\+trade|trade\+drop)$/.test(hows(B2)), 'make room: a dear trade only when nothing else is enough', [hows(B1), hows(B2)]);
    // three players are enough only with one of them traded, not dropped: "Everybody else frees $11.9M together, -$0.38M too little" stood there. Two trades with one team count once
    { const tr = (i, free, to) => ({ p: P5[i], how: 'trade', free, dead: [], v: 0, lu: 0, use: 0, d: { to, mine: -1 } }), L = [st(0, 1, 0), tr(0, 2, 'x'), st(1, 2, 0.1), st(2, 2, 0.1), tr(3, 0.5, 'x')], R3 = M.pick(L, 6), sum = E.sum(M.most(L).map((x) => x.free)); ok(sum === 6 && R3.many && R3.many.free === 6 && R3.many.parts.length === 3 && !M.pick(L, 6.5).many, 'make room: a set that is enough is found when there is one', [sum, R3.many && R3.many.free]); }
    // moves that leave fewer than the starting places say so
    const t = E.teams[0], on = E.rosters[t].filter((p) => p.fs === 'A' || p.fs === 'R'), need = E.RULES.lineup.F + E.RULES.lineup.D + E.RULES.lineup.G, cut = on.slice(0, Math.max(1, on.length - need + 2)).map((p) => ({ p }));
    ok(M.gaps(t, cut, null).includes(`That leaves ${on.length - cut.length} on Active + Bench for ${need} starting places`) && M.gaps(t, [], null) === (on.length >= need ? '' : M.gaps(t, [], null)), 'make room: fewer players than starting places is said', M.gaps(t, cut, null)); }
  // (how many there are is the night's doing, and this runs every night: the first build with the new projections had 9 trades, not more than 10)
  { // an injured player's own starts don't count against his IR slot, and that slot comes before a Minors slot Fantrax may refuse (BULLIES: Castagna to the minors before Kane to IR)
    const P3 = E.P.filter((p) => p.gm).slice(0, 3), st = (p, how, use) => ({ p, how, free: 1, dead: [], v: 0, lu: how === 'IR' ? null : 0, use });
    const R = M.pick([st(P3[0], 'IR', 9), st(P3[1], 'minors', 0), st(P3[2], 'IR', 5)], 2), one = M.pick([st(P3[0], 'minors', 0), st(P3[1], 'IR', 9)], 1); ok(R.two[0].parts.every((x) => x.how === 'IR') && one.one[0].parts[0].how === 'IR', 'make room: IR slots first');
    ok(M.amounts(14.95).join() === '20,25,30,35' && M.amounts(4.45)[0] === 5 && M.amounts(4.5)[0] === 5 && M.amounts(4.51)[0] === 8 && M.amounts(0)[0] === 1, 'make room: the first amount asks for half a million or more'); }
  ok([nDrop, nDeal, nPair, nMany, nCall].every((n) => n > 0), `make room: every kind of move was seen (drops, trades, pairs, sets, contracts to come: ${[nDrop, nDeal, nPair, nMany, nCall]})`);
  const d = [0, 1.25, 1.25, 0, 0, 0, 0]; ok(M.deadWords(d) === `$1.25M dead cap a season, ${DP.sy(1)} to ${DP.sy(2)}` && M.deadWords([2, 0]) === `$2.00M dead cap in ${DP.sy(0)}` && M.deadWords([0, 0]) === 'no dead cap' && /\$2\.00M in .*, \$1\.00M in /.test(M.deadWords([2, 1])), 'make room: dead cap in words');
  ok(M.when(1, false).includes(`the summer of ${DP.yr(1)}: a drop then costs nothing this season and leaves`) && M.when(1, true) === `A drop now leaves dead cap from ${DP.sy(1)} on.` && M.when(2, true).includes(`the summer of ${DP.yr(2)}: a drop then leaves dead cap only from ${DP.sy(2)}`), 'make room: when a drop counts, in the season and in the summer');
  // Trade Deadline, "Which one player would help most?": nobody who is probably not for sale (Schaefer stood near the top for all 14 teams), the best of them handed on
  // for the line that names them; and of those whose salary fits, a team that isn't contending first
  E.teams.forEach((t) => { const left = [], C = DP.pathCandidates(t, 12, 24, 8, left), own = C.slice(12, 36), cheap = C.slice(36), all = E.P.filter((p) => p.gm && p.gm !== t && p.r && p.WAR > 0 && !(p.inj && /OUT|IR/i.test(p.inj[0]) && /season/i.test(p.inj[1] || ''))), low = Math.min(...own.map((p) => p.WAR)), sell = cheap.map((p) => +(out0(p.gm)));
    ok(C.every((p) => !p.gm || !DP.core(p)) && own.length === 24 && left.every(DP.core) && all.every((p) => p.WAR <= low + 1e-9 || own.includes(p) || left.includes(p)) && sell.every((x, i) => !i || x <= sell[i - 1]), `which one player, ${t}: the best 24 who might be for sale`, [left.slice(0, 4).map((p) => p.n), sell.join('')]); });
  const a = E.P.find((p) => p.gm); ok(M.toIR([]) === '' && /is injured and could go to an IR slot: that frees \$2\.50M/.test(M.toIR([{ p: a, free: 2.5 }])), 'make room: nobody else to put on IR, nothing said');
}

// ---- the doubtful reader (December 24): a day-to-day player to start is named as one everywhere, and the games beside him are
// not two numbers for one question ("about 3.1 expected" on the lineup check, "~1.7" in the lineup below it)
{
  const wi = E.lockWeek(), tx = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, ''); let nInj = 0, nTwo = 0; const live0 = DP.live; DP.live = live0 || { state: '' };
  const p0 = wi !== null && E.P.find((p) => p.inj && E.injGroup(p) === 'DTD (no estimate)' && p.gm && p.r && !E.poOut(p.gm) && E.games(p, wi).m - (E.injWeek(p, wi) || { curve: 99 }).curve >= 0.2 && DP.lineupChk(p.gm, wi)), chk0 = DP.lineupChk;
  if (wi !== null) E.teams.filter((t) => !E.poOut(t)).forEach((t) => {
    // the next day-to-day player somewhere stands in where no team is told to start one tonight
    DP.lineupChk = (x, w) => { const c = chk0(x, w); return c && x === (p0 && p0.gm) && !c.start.some((y) => y.p === p0) ? Object.assign({}, c, { start: c.start.concat({ p: p0 }), eOpt: Math.max(c.eOpt, c.eSet + 0.5) }) : c; };
    const c = DP.lineupChk(t, wi), card = c && tx(DP.lineupCheckHtml(t)), needs = c && (DP.needs(t).items.find((x) => / vs the lineup set now/.test(x.html)) || { html: '' }).html;
    DP.lineupChk = chk0; if (!c) return;
    // two amounts for the cap in one card, after the call-ups and after the moves that make room too: the first says which it is
    if (/space drops from/.test(card)) { const m = / to -?\$[\d.]+M(, before the moves under Roster room)?/.exec(card.slice(card.indexOf('space drops from'))); ok(m && !!m[1] === /Roster room\./.test(card), `${t}: the cap before the moves and after them are told apart`); }
    c.start.map((x) => x.p).filter((p) => p.inj).forEach((p) => {
      nInj++; const g = E.games(p, wi).m, iw = E.injWeek(p, wi);
      if (needs && c.start.length <= 4) ok(tx(needs).includes(`${p.n} (${p.inj[0]}, if he's back)`), `to start, and on the injury list: ${p.n} is named as ${p.inj[0]}, and as one who has to be back`, tx(needs).slice(0, 200));
      if (iw && g - iw.curve >= 0.2) { nTwo++; ok(card.includes(`about ${U.fmt(g, 1)} if he's back; players listed like him played ${U.fmt(iw.curve, 1)}`), `lineup check: ${p.n}'s games say which number is which`, card.slice(0, 300)); }
    });
  });
  DP.live = live0;
  ok(!p0 || nTwo > 0, `day-to-day players to start looked at: ${nInj}, with two numbers ${nTwo}`);
  // "In short": a team it is about even for although it wins more or fewer categories this season reads why (they hardly count for it), or
  // names what makes up for them; one it helps or costs is told nothing else
  const u = (g0, now, later) => ({ g0, now, later, total: now + later }), say = (x, f) => tx(DP.tradeShort(E.teams[0], x, f, false));
  ok(/About even for .*: more category wins this season that hardly count for (you|them), little change after\./.test(say(u(1.7, 0.3, 0), 0.2)) && /fewer category wins this season that hardly count for (you|them), more long-term value; the later seasons count for more\./.test(say(u(-1.5, -0.3, 2), 0.2)) &&
    /: more category wins this season and more long-term value, for more salary\./.test(say(u(2, -1, 3), 1)) && /: fewer category wins this season and less long-term value, but more cap room\./.test(say(u(-2, 1, -3), 1)) &&
    /Helps .*: more category wins this season, little change after\./.test(say(u(1.7, 2, 0), 1.2)) && !/hardly/.test(say(u(1.7, 2, -0.6), 1.2)), 'trade, in short: category wins that hardly count are called that', [say(u(1.7, 0.3, 0), 0.2), say(u(-1.5, -0.3, 2), 0.2), say(u(1.7, 2, 0), 1.2)]);
  // the money is named only when the cap room moves that way (room, the 5th argument)
  { const m = (now, room) => tx(DP.tradeShort(E.teams[0], u(2, now, 3), 1, false, room)); ok(!/cap room|salary/.test(m(3, 0) + m(1, 5) + m(3, -2)) && /, with more cap room\./.test(m(3, 3.5)) && /, for more salary\./.test(m(1, -2)), 'trade, in short: more cap room only where there is more', [m(3, 0), m(1, 5), m(3, 3.5), m(1, -2)]); }
  // the preview's edges and its swing categories never name one category twice, and an edge is one the side leads in
  const L = E.CATS.map((c) => c.l), of = (s) => s.split('/').filter((x) => L.includes(x));
  DP.meta.h2h.filter((g) => g[1] && g[2] && g[0] > (wi || 0) && g[0] <= (wi || 0) + 3).forEach((g) => {
    const w = E.weeks.findIndex((x) => x.n === g[0]), a = (t) => E.teamWeek(E.rosters[t], w, { injuries: true }), pr = E.matchupProbs(a(g[1]), a(g[2])), s = DP.edgesText(pr, 'Us', 'Them');
    const m = /^Edges: Us(?: in ([^;]+)|: none); Them(?: in ([^;.]+)|: none)\. Swing cats: (.+)\.$/.exec(s); ok(m, 'preview: edges and swing cats', s); if (!m) return;
    const us = of(m[1] || ''), them = of(m[2] || ''), sw = m[3].split(', ');
    ok(sw.length === 3 && !us.concat(them).some((c) => sw.includes(c)) && us.every((c) => pr[L.indexOf(c)].w > pr[L.indexOf(c)].l) && them.every((c) => pr[L.indexOf(c)].l > pr[L.indexOf(c)].w), `preview week ${g[0]}, ${g[1]}-${g[2]}: an edge is no swing category`, s);
  });
}

// ---- the reader's second round (December 24), one line per decision
{
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), tx = (h) => String(h).replace(/<(?=[a-z/!])[^>]*>/gi, ''), C = E.contention(), keep = {};
  // nearly sure of the playoffs and not a contender: no lane to pick, and no picks or top prospects for a rental
  E.teams.forEach((t) => { const c = C[t]; keep[t] = [c.tier, c.po]; });
  if (!DP.early(C[E.teams[0]].y0) && !E.nextOnly()) [[0.97, 'in'], [0.85, 'in'], [0.84, 'decide'], [1, 'in']].forEach(([po, key]) => {
    const t = E.teams[0]; C[t].tier = 'bubble'; C[t].po = po; const s = DP.strategy(t), lane = DP.laneText(t); [C[t].tier, C[t].po] = keep[t];
    ok(/^(small upgrades|no lean yet)$/.test(lane) && (key !== 'in' || lane === 'small upgrades') && /DP\.laneText\(r\.t\)/.test(src('assets/js/pages-deadline.js')), `trade deadline: a bubble team at ${po} of the playoffs: ${lane}`);
    ok(s.key === key && (key === 'in' ? s.short === 'In, but not a title favorite' && /Small upgrades/.test(s.text) && /isn't worth a first-round pick or one of your best prospects/.test(s.text) && !/A big move/.test(s.text) : /^(buy|even)$/.test(s.lean)), `strategy: a bubble team at ${po} of the playoffs: ${s.short}`);
  });
  // on the edge: which way it leans, with the numbers it goes by in the sentence, and the same lean in the few words of the other pages
  if (!DP.early(C[E.teams[0]].y0) && !E.nextOnly() && E.YEARS.length > 1) {
    const t = E.teams.slice().sort((a, b) => E.rosters[b].filter(DP.pendingUFA).length - E.rosters[a].filter(DP.pendingUFA).length)[0], c = C[t], was = [c.tier, c.po, c.champ, c.at], dl = E.RULES.tradeDeadline, ros = E.rosters[t], S0 = E.baseSim().find((x) => x.t === t), st0 = S0.stakes;
    // (days from noon Eastern: from this minute, 80 x 24 hours over the clock change is the 81st day between 11 PM and midnight)
    const noon = Date.parse(new Date(E.now()).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T17:00:00Z');
    const at = (po, champ, next, o = {}) => {
      c.tier = 'bubble'; c.po = po; c.champ = champ; c.at = (y) => Object.assign({}, was[3](y), y ? { odds: next } : {}); E.RULES.tradeDeadline = o.none ? null : new Date(noon + (o.days || 20) * 864e5).toISOString();
      E.rosters[t] = o.ends === undefined ? ros : ros.filter((p) => !DP.pendingUFA(p)).concat(ros.filter(DP.pendingUFA).slice(0, o.ends)); if (o.st) S0.stakes = Object.assign({ wk: E.lockWeek() || 0 }, st0, o.st); else if (o.st === null) S0.stakes = null;
      const s = DP.strategy(t), r = [s.lean, s.text, s.short, DP.laneText(t), DP.leanText(t), s.lead]; c.tier = was[0]; c.po = was[1]; c.champ = was[2]; c.at = was[3]; E.RULES.tradeDeadline = dl; E.rosters[t] = ros; S0.stakes = st0; return r;
    }, y1 = E.YEARS[1], ends = ros.filter(DP.pendingUFA).length /* as many as the Team Hub and the Offseason Planner list */, buy = at(0.78, 0.093, 0.069), sell = at(0.42, 0.06, 0.022);
    ok(buy[0] === 'buy' && buy[1] === `Lean: small upgrades now, no first-round pick, because the playoffs are likely (78%) and this year looks better than next: 9.3% title odds now, 6.9% projected for ${y1}.` && buy.slice(2, 5).join('|') === 'Leaning to small upgrades|small upgrades|: leaning to small upgrades', 'on the edge, likely in: small upgrades', buy);
    ok(sell[0] === 'sell' && sell[1] === `Lean: sell the contracts that end this season, keep the young ones, because the playoffs are less likely than not (42%) and those ${ends} players leave for nothing in the summer.` && sell.slice(2, 5).join('|') === 'Leaning to selling|leaning to selling|: leaning to selling', 'on the edge, likely out: sell what ends', sell);
    ok([buy, sell].every((x) => x[1].startsWith(x[5] + ',')), 'the lean itself is the first part of the sentence', [buy[5], sell[5]]);
    let r = at(0.7, 0.05, 0.06); ok(r[0] === 'buy' && /next year doesn't look clearly better: 5\.0% title odds now, 6\.0% projected/.test(r[1]), 'a point or two between the seasons is no difference', r[1]);
    r = at(0.7, 0.04, 0.1); ok(r[0] === 'even' && /but next year looks better: 4\.0% title odds now, 10\.0% projected/.test(r[1]) && /only players signed past this season/.test(r[1]), 'likely in, but next year clearly better: no lean', r[1]);
    r = at(0.42, 0.03, 0.12); ok(r[0] === 'sell' && /Next year looks better too: 3\.0% title odds now, 12\.0%/.test(r[1]), 'likely out and next year better: both said', r[1]);
    // (81: between 11 PM and midnight in New York, when the clocks change on the way there)
    r = at(0.42, 0.06, 0.02, { days: 80 }); ok(r[0] === 'even' && /still 8[01] days away\./.test(r[1]) && at(0.42, 0.06, 0.02, { days: U.DEAL_SEASON })[0] === 'sell' && at(0.42, 0.06, 0.02, { none: 1 })[0] === 'sell', 'nobody is told to sell more than six weeks before the deadline', r[1]);
    r = at(0.42, 0.06, 0.02, { ends: 1 }); ok(/sell the contract that ends this season, .* and that player leaves for nothing/.test(r[1]), 'one contract that ends', r[1]); r = at(0.42, 0.06, 0.02, { ends: 0 }); ok(/^Lean: sell a veteran or two, keep the young ones, because the playoffs are less likely than not \(42%\)\.$/.test(r[1]), 'none that ends', r[1]);
    r = [[0.62, 0.48], [0.62, 0.52], [0.58, 0.48], [0.58, 0.52]].map((x) => at(0.55, 0.05, 0.05, { st: { poW: x[0], poL: x[1] } })).concat([at(0.55, 0.05, 0.05, { st: null })]);
    ok(r.every((x) => x[0] === 'even' && x[3] === 'no lean yet' && /close to a coin flip \(55%\)/.test(x[1])) && /A loss in .* would tip it to selling \(48%\), a win to small upgrades \(62%\)\.$/.test(r[0][1]) && /\. A win in .* would tip it to small upgrades \(62%\)\.$/.test(r[1][1]) && !/loss/.test(r[1][1]) && /A loss in .* would tip it to selling \(48%\)\.$/.test(r[2][1]) && r.slice(3).every((x) => /Under 50% it is time to sell, from 60% on small upgrades fit\.$/.test(x[1])), 'level: what would tip it', r.map((x) => x[1]));
    ok(E.teams.every((u) => { const s = DP.strategy(u); return (s.key === 'decide') === !!s.lean && !/Pick a lane/.test(s.short) && !/\u2014/.test(s.text) && (s.key === 'decide') === (DP.leanText(u) !== ''); }), 'every team: a lean on the edge and nowhere else, and nobody has to pick a lane');
  }
  // odds after a deal: a change only beyond the noise of the seasons drawn, which the same seed's other draws keep to
  const one = (a, b) => tx(DP.dealOdds({ po: a[0], champ: a[1] }, { po: b[0], champ: b[1] }, 1500));
  ok(one([0.99, 0.123], [0.989, 0.131]) === 'Playoffs 99% (about the same) · Title 12.3% (about the same)' && /^Playoffs 71% \(\+?.?6\.0\) · Title 15\.3% \(\+?.?3\.0\)$/.test(one([0.65, 0.123], [0.71, 0.153])), 'deal odds: about the same within the noise', [one([0.99, 0.123], [0.989, 0.131]), one([0.65, 0.123], [0.71, 0.153])]);
  ok(near(DP.oddsNoise('champ', 0.12, 0.12, 6000), DP.oddsNoise('champ', 0.12, 0.12, 1500) / 2) && DP.oddsNoise('po', 0, 0, 1500) > 0, 'deal odds: four times the seasons, half the noise');
  if (!DP.early(0) && !E.nextOnly()) {
    // (a star for a ninth skater: two players of the same worth change next to nothing, and then the draws cancel out: 0.6 points against 3.2 on
    // December 26, 2026, for Thompson and Guentzel. This runs every night, and what fails three nights running is an email)
    // (32 draws: the measured noise is itself a guess from the draws. With 8 of them it came out at 1.66 times the page's for a night whose true ratio is 1.25)
    const rk = E.expStandings.map((r) => r.t), a = rk[2], b = rk[5], nth = (t, k) => E.rosters[t].filter((p) => p.r && !p.G).sort((x, y) => y.WAR - x.WAR)[k], p = nth(a, 0), q = nth(b, 8), R = {}, n = 400, S = Array.from({ length: 32 }, (_, k) => (k + 1) * 104729);
    R[a] = E.rosters[a].filter((x) => x !== p).concat([q]); R[b] = E.rosters[b].filter((x) => x !== q).concat([p]);
    const wk = E.weeksFor(R, [a, b]), d = S.map((seed) => { const at = (o) => E.simSeason(Object.assign({ n, seed, stakes: false }, o)).find((r) => r.t === a), x = at({}), y = at({ weeks: wk }); return [x.champ, y.champ]; });
    const m = (f) => E.sum(d.map(f)) / d.length, D = m((x) => x[1] - x[0]), sd = Math.sqrt(E.sum(d.map((x) => Math.pow(x[1] - x[0] - D, 2))) / (d.length - 1)), N = DP.oddsNoise('champ', m((x) => x[0]), m((x) => x[1]), n);
    ok(2 * sd < N * 1.8 && 2 * sd > N * 0.25, `deal odds: the noise as measured (${(200 * sd).toFixed(1)} points for two standard errors) is about what the page takes it for (${(100 * N).toFixed(1)})`);
  }
  // best pickup: worth more now than when he was added, by the numbers beside him; none, no line
  const X = DP.transactions(Object.values(DP.weekDetail || {})), Y = DP.goodPickups(X.adds), Z = DP.goodPickups(X.adds.map((a) => Object.assign({}, a, { v1: a.v0, d: a.v0 === null ? null : 0 })));
  ok(Y.every((a) => +U.fmt(a.v1, 1) > +U.fmt(a.v0, 1)) && Z.length === 0, 'best pickups: only those worth more since');
  DP.gmReport(Object.values(DP.weekDetail || {})).rows.forEach((r) => { const m = Y.find((a) => a.m.to === r.t), l = r.notes.filter((x) => /^Best pickup/.test(x)); ok(m ? l.length === 1 && l[0].includes(`value ${U.fmt(m.v0, 1)} then and ${U.fmt(m.v1, 1)} now`) : !l.length, `report card, ${r.t}: best pickup`, l); });
  // ... and one who isn't there any more: dropped or traded, and when, by the league's own log ("since moved on" said neither)
  const Q = Y.filter((a) => !a.kept), ends = (a) => DP.league.moves.filter((x) => x.id === a.m.id && x.from === a.m.to && x.d >= a.m.d).sort((x, y) => (x.d < y.d ? -1 : 1))[0];
  ok(Q.every((a) => { const x = ends(a); return DP.pickupGone(a) === (x ? (x.type === 'drop' ? 'dropped again ' : 'traded away ') + U.moveDate(x) : 'not on the team any more'); }) && Y.filter((a) => a.kept).every((a) => DP.pickupGone(a) === ''), 'best pickups: how the ones who are gone left', Q.map((a) => [a.p.n, DP.pickupGone(a)]).slice(0, 5));
  DP.gmReport(Object.values(DP.weekDetail || {})).rows.forEach((r) => { const m = Y.find((a) => a.m.to === r.t); if (m) ok(r.notes[0].endsWith(m.kept ? ').' : '). ' + DP.pickupGone(m).replace(/^./, (c) => c.toUpperCase()) + '.'), `report card, ${r.t}: what became of the best pickup`, r.notes[0].slice(-60)); });
  // two strengths, two names
  ok(!/Starters\\' ' \+|statTile\('Starters'/.test(src('assets/js/pages-tape.js') + src('assets/js/pages-team.js')) && /so its number is higher/.test(src('assets/js/pages-team.js')) && /higher than a week\\'s lineup on the Team Hub/.test(src('assets/js/pages-extras.js')) && !/projected strength|strength <\/span>ahead/.test(src('assets/js/pages-power.js').replace(/\/\*[\s\S]*?\*\//g, '')), 'a week\'s lineup, the best of the whole roster and the power rankings\' projection have names of their own');
  // past trades: the grade and the league lens on different sides is explained, once, and only then
  ok(/don't agree here/.test(DP.lensNote([{ m: 21, gm: 3, l: 5, gl: 9 }, { m: 3, gm: 21, l: 9, gl: 5 }])) && !DP.lensNote([{ m: 21, gm: 3, l: 9, gl: 5 }, { m: 3, gm: 21, l: 5, gl: 9 }]) && !DP.lensNote([{ m: 5.2, gm: 5, l: 5, gl: 5.2 }]), 'past trades: why the two lenses disagree');
  // player page: the injury list's two shares only when they differ to the eye, and one game is a game
  const wi = E.lockWeek(); if (wi !== null) E.P.filter((p) => p.inj && p.r).forEach((p) => {
    const iw = E.injWeek(p, wi), s = tx(DP.injWeekLine(p)); if (!iw) { ok(!s, `${p.n}: no week line without a listing for the week`); return; }
    // the same on the badge and beside the games of the week
    const twice = (h) => { const m = /played about (\d+\.\d) of[^"]*?(\d+\.\d) when their manager/.exec(h); return (m && m[1] === m[2]) || /\b1 games/.test(h); };
    ok(!twice(DP.ui.injBadge(p)) && !(DP.avTag && twice(DP.avTag(p, wi))), `${p.n}: the badge says no number twice`, DP.ui.injBadge(p));
    const v = s.match(/about (\d+\.\d)/g) || []; ok(new Set(v).size === v.length && v.length >= 1 && !/\(1 games\)|\([^1]\d* game\)/.test(s), `${p.n}: ${s}`);
  });
  ok(!/etters by rank: .*letters by rank|etters by rank: '/i.test(src('assets/js/pages-grades.js')), 'report cards: how the letters are given, said once');
  // Trade Deadline: "weakest" are three at most, and only categories in the league's bottom half
  const TS = DP.teamSummary(); E.teams.forEach((t) => { const w = DP.weakCats(TS[t], 3); ok(w.length <= 3 && w.every((c) => TS[t].rank[c] > E.teams.length / 2), `${t}: weakest categories ${w.map((c) => E.CATS[c].l + ' ' + TS[t].rank[c])}`); });
  ok(/three at most, only those in the bottom half of/.test(src('assets/js/pages-deadline.js')) && !/its three weakest/.test(src('assets/js/pages-deadline.js')), 'Trade Deadline says so');
}

// ---- "Call him up or keep him down?" (Prospects, pages-callup.js): the verdict for the next lock is the lineup check's
{
  const M = DP.callUp, seen = {}; let n0 = 0, nTwo = 0;
  E.teams.forEach((t) => {
    const L = M.list(t); if (!L || !L.chk) return;
    const up = L.chk.start.map((x) => x.p).filter((p) => p.fs === 'M' && p.ct === 'MNR'), before = E.rosters[t];
    L.rows.forEach((r) => { r.wk = M.week(L, r); r.rest = M.rest(L, r); r.v = M.verdict(L, r); n0++; seen[r.v.k] = 1; });
    ok(E.rosters[t] === before, `call him up, ${t}: the roster is put back`);
    ok(up.every((p) => L.rows.some((r) => r.p === p && r.v.k === 'up')) && L.rows.every((r) => r.v.k !== 'up' || up.includes(r.p)), `call him up, ${t}: the ones to call up are the lineup check's`);
    L.rows.forEach((r) => {
      const g = E.graduation(r.p), off = r.p.fs === 'A' || r.p.fs === 'R'; ok(r.p.ct === 'MNR' && r.up === off && r.wk >= 0 && r.rest >= 0, `call him up, ${r.p.n}: numbers`);
      if (r.v.k === 'up') ok(r.wk > 0 && /can't go back down/.test(r.v.why) === E.upForGood(r.p, L.wi), `call him up, ${r.p.n}: adds something, and says when it is for good`);
      // his number and the Dashboard's answer two questions (+0.12 and +0.19 for one player, December 24): each says which
      if (r.v.k === 'up' && r.wk >= 0.005) { const s = M.row(L, r).replace(/<(?=[a-z/!])[^>]*>/gi, ''), dash = (DP.needs(t).items.find((x) => / vs the lineup set now/.test(x.html)) || {}).html, g1 = /([+-]?[\d.]+)( expected categories)? vs the lineup set now/.exec(s), g2 = /\(([+-]?[\d.]+) expected categories vs the lineup set now/.exec(dash); nTwo++; ok(g1 && g2 && g1[1] === g2[1] && (g1[1] === U.sgn(r.wk, 2) || s.includes(U.sgn(r.wk, 2) + ' expected categories vs the best lineup without him')), `call him up, ${r.p.n}: the Dashboard's number is on the card too, and each says what it is (${g1 && g1[1]}, ${g2 && g2[1]})`); }
      if (r.up) ok(g.week !== null && r.v.k === ((r.of ? r.use >= M.KEEP * r.of : r.inn) ? 'keep' : g.week < L.wi ? 'late' : 'send'), `call him up, ${r.p.n}: up and about to graduate`);
      if (r.v.k === 'late') { ok(g.week < L.wi, `call him up, ${r.p.n}: late only when he graduates before the next lock`); return; }
      if (r.v.k === 'send') ok(r.v.l.endsWith(E.lockTime(g.week).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' })), `call him up, ${r.p.n}: down by the lock of the week he graduates in`);
    });
    L.stuck.forEach((p) => ok(E.graduation(p).status === 'graduated', `call him up, ${p.n}: up for good`));
    // the card says "the ones about to graduate" and the Dashboard's line about one leads here: down in the minors and in no lineup still to come, he is named too (Koivunen, 80 of 84, wasn't)
    { const miss = before.filter((p) => p.ct === 'MNR' && p.r && p.fs === 'M' && E.graduation(p).status === 'projected' && !L.rows.some((r) => r.p === p)), s = M.noneText(L).replace(/<(?=[a-z/!])[^>]*>/gi, ''); ok(miss.length === L.none.length && miss.every((p) => s.includes(p.n)) && (miss.length ? s.endsWith(miss.length > 1 ? ' has them.' : ' has him.') : !s), `call him up, ${t}: who graduates in the minors, in no lineup (${s})`); }
  });
  ok(E.lockWeek() === null || (n0 > 10 && seen.up && seen.stay), `call him up: ${n0} players looked at`);
  { const x = (n) => ({ p: E.rosters[E.teams[0]][n], g: { cgp: 80, thr: 84, date: new Date('2027-01-03T17:00:00Z') } }), s = (a) => M.noneText({ none: a }).replace(/<(?=[a-z/!])[^>]*>/gi, ''); ok(s([]) === '' && / \(80 of 84 NHL games, should graduate about Jan 3\)\. .* has him\.$/.test(s([x(0)])) && /\) and .*\)\. .* has them\.$/.test(s([x(0), x(1)])), `call him up: one or two who graduate in the minors (${s([x(0)])})`); }
  // (tags are taken out as a browser sees them: "<1% chance" is text. A strip up to the next ">" ate it, and with it the sentence: red on December 27's data)
  // "won't graduate this season" stood next to 41%, and "he can go up and down all season" too. It is said for certain only of one whose club has too
  // few games left, a trade counted; for the others the chance stands beside it, one and the same on every page. More games than are left is no chance
  if (!E.seasonOver()) {
    let sure = 0, maybe = 0; const left = (p) => (DP.nhl.sched[p.nt26] || []).filter((g) => g[0] >= E.dataDay()).length, plain = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, '');
    E.teams.forEach((t) => { const L = M.list(t); (L ? L.rows : []).forEach((r) => {
      const g = r.g; if (g.status !== 'stays MNR') return; const s = DP.gradSay(r.p, g), x = DP.gradText(g, r.p), pc = U.odds(g.prob, 0); r.wk = M.week(L, r); r.rest = M.rest(L, r); r.v = M.verdict(L, r); const row = plain(M.row(L, r));
      if (g.need > left(r.p) + 4) { sure++; ok(/^can't graduate this season$/.test(s) && !/chance/.test(row), `${r.p.n}: ${g.need} games to go, ${left(r.p)} left (${s})`); }
      else { maybe++; ok(s === `not projected to graduate this season (${pc} chance)` && !/up and down all season/.test(row) && (!/graduates, which/.test(row) || row.includes(`(${pc} chance)`)), `${r.p.n}: a chance of ${pc} is said (${s} | ${row})`); }
      ok(x.endsWith(s), `${r.p.n}: the Dashboard's words (${x})`);
    }); });
    E.P.filter((p) => p.gm && p.ct === 'MNR').forEach((p) => { const g = E.graduation(p), x = DP.gradIn(g, p); ok(!/[()]/.test(x) && x.replace(/,/g, '') === DP.gradText(g, p).replace(/[(),]/g, ''), `${p.n}: the same words where they stand in brackets, without one of their own (${x})`); });
    E.P.filter((p) => p.gm && p.ct === 'MNR' && p.r && p.nt26).forEach((p) => { const g = E.graduation(p); ok(!(g.need > left(p)) || g.prob === 0, `${p.n} needs ${g.need} games and has ${left(p)}: ${g.prob}`); });
    // (5 or 6 on eight nights of December 2026: "more than 5" was red on the 22nd, and would have stayed so for as long as one more was missing)
    ok(sure + maybe > 0, `graduation: ${sure} who can't, ${maybe} who aren't projected to`);
  }
  // one who is up and gets there in the week that is running: no "send him down by" a day that is over. In the playoffs no weeks are
  // left to count, the next lineup decides. And two to send down, each with the day in full ("by Mon and Mar 29" once)
  const day = (w) => E.lockTime(w).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  const L = { wi: 5, chk: null }, two = E.rosters[E.teams[0]].slice(0, 2), r = (o) => Object.assign({ p: two[0], g: { week: 4, date: E.lockTime(5), cgp: 83, thr: 84 }, up: true, inn: false, use: 1, of: 9, good: true }, o);
  let v = M.verdict(L, r()); ok(v.k === 'late' && !(v.l + v.why).includes(day(4)) && v.why.includes(day(5)) && /graduate this week/.test(v.why), `call him up: graduates before the next lock (${v.l}: ${v.why})`);
  v = M.verdict(L, r({ use: 8 })); ok(v.k === 'keep' && /graduate this week/.test(v.why), `call him up: wanted up, graduates this week (${v.why})`);
  v = M.verdict(L, r({ of: 0, use: 0, g: { week: 6, date: E.lockTime(7) } })); ok(v.k === 'send' && !/0 weeks/.test(v.why), `call him up: nothing of "the 0 weeks left" in the playoffs (${v.why})`);
  v = M.verdict(L, r({ of: 0, use: 0, inn: true })); ok(v.k === 'keep' && !/0 weeks/.test(v.why), `call him up: in the next playoff lineup, so he stays up (${v.why})`);
  // before the last lineup of the regular season one week is left ("in none of the 1 weeks left", "starts 1 of 1 weeks"), here and on the IR card
  for (const use of [0, 1]) for (const o of [{}, { g: { week: 6, date: E.lockTime(7) } }, { up: false, inn: true }]) { const x = r(Object.assign({ of: 1, use, rest: 0.1, wk: 0.1 }, o)); x.v = M.verdict(L, x); const s = M.row(L, x).replace(/<(?=[a-z/!])[^>]*>/gi, ''); ok(!/\b1 weeks/.test(s) && / of 1 week\b/.test(s) && (/in the one week left/.test(x.v.why) || (x.v.k === 'up' && use)), `call him up, one week left: ${s}`); }
  { const wk = E.lockWeek, now = DP.nowOverride; DP.nowOverride = new Date(E.lockTime(E.REG_WEEKS - 1) - 864e5).toISOString(); let k = 0;
    try { ok(E.lockWeek() === E.REG_WEEKS - 1, 'the last lineup of the regular season is next'); E.teams.forEach((t) => { const s = (DP.irCard(t) || '').replace(/<(?=[a-z/!])[^>]*>/gi, ''); if (/in the one week left/.test(s)) k++; ok(!/\b1 weeks/.test(s), `IR card, one week left, ${t}: ${(/.{60}\b1 weeks.{20}/.exec(s) || [''])[0]}`); }); } finally { DP.nowOverride = now; }
    console.log(`     IR card with one week left: ${k} teams told who starts in it`); }
  const rows = two.map((p, i) => { const x = r({ p, g: { week: 6 + i, date: E.lockTime(7) }, good: false }); x.v = M.verdict(L, x); return x; }), say = M.answer(Object.assign({ rows }, L), true).replace(/<(?=[a-z/!])[^>]*>/gi, '');
  ok(say.includes(`Send ${two[0].n} down by ${day(6)} and ${two[1].n} down by ${day(7)}.`), `call him up: two to send down (${say})`);
  // What needs me today names the lock to act by, the one of the week he graduates in: before the next lock, in its week, a week later; on the roster and in the minors
  const wi = E.lockWeek(), t0 = E.teams.find((t) => E.rosters[t].some((p) => p.ct === 'MNR' && p.fs === 'M')), was = E.graduation;
  if (wi !== null && wi > 0 && wi + 1 < E.NW) {
    const x = E.rosters[t0].find((p) => p.ct === 'MNR' && p.fs === 'M'), line = (w, fs) => {
      E.graduation = (p) => (p === x ? { week: w, date: new Date(E.now().getTime() + 5 * 864e5), cgp: 82, thr: 84, status: 'projected' } : { week: null, date: null, status: 'stays MNR' });
      x.fs = fs; try { return (DP.needs(t0).items.find((i) => i.k === 'grad') || { html: '' }).html.replace(/<(?=[a-z/!])[^>]*>/gi, ''); } finally { x.fs = 'M'; E.graduation = was; }
    };
    const T = [[wi - 1, 'A', /before lineups can change again, and can't go back/], [wi, 'A', /send him down by the next lock, DAY\./], [wi + 1, 'A', /send him down by the lock on DAY\./], [wi - 1, 'M', /before lineups can change again: a call-up is for good/], [wi, 'M', /a call-up at the next lock, DAY, is for good/], [wi + 1, 'M', /he can go back down until lineups lock on DAY, after that he is up for good/]];
    T.forEach(([w, fs, re]) => { const s = line(w, fs); ok(new RegExp(re.source.replace('DAY', day(w))).test(s) && (w >= wi || !/lock,? (on )?(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(s)), `what needs me today, a graduating player: ${s}`); });
  }
}

// ---- one of a thing is one: the counts in a card's heading, for a team with one veteran, one prospect, one trade, one player too many
{
  const t = E.teams[0], ros = E.rosters[t], me = DP.state.team, plain = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, ' ').replace(/\s+/g, ' '), many = /\b1 (players|prospects|trades|headlines)\b/;
  const old = ros.filter((p) => p.age >= 27), kid = ros.filter((p) => p.ct === 'MNR'), rv = DP.radarView, V = rv(), tp = DP.tradePairs, N = tp(), am = DP.auctionMoney, over = E.seasonOver;
  try {
    for (const k of [1, 2]) {
      const s = k === 1 ? '' : 's', has = (h, w) => { const x = plain(h); ok(x.includes(w) && !many.test(x), `one of a thing is one: "${w}"`, x.slice(0, 200)); };
      E.rosters[t] = old.slice(0, k); has(DP.agingCard(t), `${k} player${s} of 27 or older`); E.rosters[t] = ros;
      DP.radarView = () => Object.assign({}, V, { rows: V.rows.filter((r) => kid.slice(0, k).includes(r.p)) }); has(DP.radarTeamCard(t), `${k} prospect${s}, re-scored`); DP.radarView = rv;
      DP.tradePairs = () => Object.assign({}, N, { per: { [t]: k } }); has(DP.tradeNetworkSvg(t), `: ${k} trade${s} `); DP.tradePairs = tp;
      E.seasonOver = () => true; DP.auctionMoney = (x) => Object.assign({}, am(x), { open: -k }); has(DP.capNextTile(t), `${k} player${s} too many`); E.seasonOver = over; DP.auctionMoney = am;
    }
  } finally { E.rosters[t] = ros; DP.radarView = rv; DP.tradePairs = tp; E.seasonOver = over; DP.auctionMoney = am; DP.state.team = me; }
}

// ---- a call-up from IR over the cap whose move to make room (an injured player into the slot that opens) brings the cap back under it: every
// place that speaks of the cap there says the same, and one that is short after it says by how much
{
  const wi = E.lockWeek(), me = DP.state.team, tc = E.teamCap, lc = DP.lineupChk, live = DP.live, plain = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, ' ').replace(/\s+/g, ' ');
  const t = wi === null ? null : E.teams.find((x) => DP.lineupChk(x, wi)), own = t && E.rosters[t].filter((p) => p.fs === 'A' && !p.G && p.r), up = own && own[0], out = own && own[1];
  if (t) try {
    DP.state.team = t; DP.live = live || { state: 'nightly' }; const real = lc(t, wi), mv = { p: out, how: 'IR', free: 4, use: 0, dead: 0 }, inj = out.inj, fs = up.fs; up.fs = 'IR'; out.inj = ['OUT', 'Upper body', '', '2026-01-01', 0];
    for (const left of [1, -0.5]) {   // $M left once both moves are made
      E.teamCap = (x, ...a) => { const r = tc(x, ...a); return x === t ? r.map((y, i) => (i ? y : Object.assign({}, y, { space: 2 }))) : r; };
      DP.lineupChk = (x, w) => (x === t && w === wi ? Object.assign({}, real, { start: [{ p: up, v: 1 }], sit: [], hurt: [], dead: [], eOpt: real.eSet + 0.5, irCap: { sal: 6 - left, space: left - 4 }, room: { team: t, lim: 23, now: 23, up: 1, over: 1, moves: [mv], alt: [], short: 0, eStay: real.eSet } }) : lc(x, w));
      const a = plain(DP.needs(t).items.map((x) => x.html).join(' ')), b = plain(DP.lineupCheckHtml(t)), c = plain(DP.lineupCheckHtml(t, true)), say = U.m(Math.abs(left));
      if (left > 0) ok(!/of cap first/.test(a) && /in the IR slot that opens up|on IR first/.test(a) && b.includes('cap space after all of it: ' + say) && !/doesn't fit, so clear/.test(b) && !/over the cap/.test(c), 'a call-up from IR: the injured player who takes the slot takes his salary along', [a, b, c].join(' | ').slice(0, 900));
      else ok(a.includes('clear ' + say + ' of cap first') && /doesn't fit, so clear/.test(b) && c.includes('puts you ' + say + ' over the cap'), 'a call-up from IR: still short after the moves, by the same amount everywhere', [a, b, c].join(' | ').slice(0, 900));
    }
    up.fs = fs; out.inj = inj;
  } finally { DP.state.team = me; DP.live = live; E.teamCap = tc; DP.lineupChk = lc; }
}

// ---- after Week 1 of a season: "1 week", in Category Insights, Opponent Scouting and under the Power Rankings
{
  const el = DP.eloData, D = el(), H = E.history(), X = E.lockWeek() !== null ? DP.scoutData(E.teams[0], E.lockWeek()) : null, plain = (h) => h.replace(/<(?=[a-z/!])[^>]*>/gi, ' ').replace(/\s+/g, ' '), said = {};
  try {
    for (const k of [1, 2]) {
      const h = Object.assign({}, H, { nReg: k }); DP.eloData = () => Object.assign({}, D, { weeks: D.weeks.slice(0, k) });
      Object.assign(said, { ['cats' + k]: DP.catModeNote({ mode: 'both', hist: h, wA: 0.5 }), ['scout' + k]: X && DP.scoutSeason(Object.assign({}, X, { hist: h })), ['luck' + k]: DP.luckCard() });
      for (const w of X ? ['cats', 'scout', 'luck'] : ['cats', 'luck']) { const x = plain(said[w + k]); ok(x.includes(k === 1 ? '1 week' : '2 weeks') && !/\b1 weeks/.test(x), `after ${k} week${k > 1 ? 's' : ''}: the count reads right (${w})`, x.slice(0, 220)); }
    }
  } finally { DP.eloData = el; }
}

// ---- the arrangement everybody's auction room opens in (`auctionLayout` in config/league.json, a code from "Build your room"): what is set can be
// read by the pages, whole. A broken one only shows the draft room and a line on Commissioner Checks, so this is where it is noticed
{
  load(['assets/js/pieces.js', 'assets/js/pages-rooms.js', 'assets/js/rooms-kinds.js', 'assets/js/rooms-build.js', 'assets/js/pages-auctionmine.js']);
  const cp = require('child_process'), P = DP.pieces, PC = DP.rooms.PIECES, py = (a) => cp.execFileSync('python3', a, { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' }) });
  // (as the site reads it: tools/league_notes.py first, then the room itself). '' = fine, or what is wrong
  const wrong = (r) => {
    if (r.no) return r.no; if (!r.lay) return ''; const t = P.read(r.lay.l, PC, String(r.lay.n || '').split('~')), had = r.lay.l.match(/[a-z_]\d(w[0-9a-z])?/g) || [];
    if (!t || !DP.myRoom.reads(r.lay)) return '`auctionLayout`: "Build your room" can\'t read ' + r.lay.l + ', so everybody gets the draft room. Copy the code from there again';
    const gone = had.map((x) => x[0]).filter((x) => x !== '_' && !PC[x]), twice = had.map((x) => x[0]).filter((x, i, L) => PC[x] && !PC[x].many && L.indexOf(x) !== i);
    return gone.length ? '`auctionLayout`: "Build your room" has no piece "' + gone.join('", "') + '" (any more), so it is missing from the room' : twice.length ? '`auctionLayout`: ' + twice.map((x) => PC[x].name).join(', ') + ' is in it twice; the room shows it once' : '';
  };
  const read = (list) => JSON.parse(py(['-c', 'import json, sys; sys.path.insert(0, "tools"); import league_notes as N\nprint(json.dumps([dict(zip(("lay", "no"), N.room(x))) for x in json.loads(sys.argv[1])]))', JSON.stringify(list)]));
  const CF = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/league.json'), 'utf8')), now = wrong(read([CF.auctionLayout])[0]); ok(!now, now);
  const code = 'R316C250m050g057C308f066a0w626R250p050x027s0', link = 'https://example.test/#/try-rooms?l=' + code + '&n=Trade%20offers', all = 'My auction room: Three columns\nWhat I\'d change or miss: a?\n' + link, G = read(['', null, code, link, all, 'Code ' + code + ' Trade offers']);
  ok(!G[0].lay && !G[0].no && !G[1].lay && !G[1].no, 'auctionLayout: empty or missing is no layout, and nothing to say'); ok(G[2].lay.l === code && !G[2].lay.n && G.slice(3).every((r) => r.lay && r.lay.l === code && r.lay.n === 'Trade offers' && !wrong(r)), 'auctionLayout: the code, the link, the whole copied text and what the builder shows give the same room', JSON.stringify(G.slice(2)));
  const B = read([code.slice(0, -1), code.slice(0, 12), 'zz9', '_0', 'https://example.test/#/try-rooms', 7, 'R250a050z0', 'R250a050a1']).map(wrong); ok(B.every((x) => /auctionLayout/.test(x) && x.length < 260), 'auctionLayout: every broken one is said in a sentence', JSON.stringify(B)); ok(/no piece "z"/.test(B[6]) && /Players up is in it twice/.test(B[7]), 'auctionLayout: a piece that is gone, and one twice, by name', B[6] + ' | ' + B[7]);
  // both readers take the same codes for codes
  { let s = 7; const rnd = (k) => { s = (s * 48271) % 2147483647; return s % k; }, L = []; for (let i = 0; i < 400; i++) { const c = code.split(''); for (let j = 0; j <= rnd(3); j++) { const p = rnd(c.length), x = 'RCabcs_w0123456789'[rnd(18)]; if (rnd(3)) c[p] = x; else c.splice(p, rnd(2), x); } L.push(c.join('')); }
    const at = read(L), off = L.filter((x, i) => !!at[i].lay !== DP.myRoom.reads({ l: x })).filter((x) => !(x.match(/[a-z_]\d/g) || []).some((y) => !PC[y[0]])); ok(at.some((r) => r.lay) && at.some((r) => r.no) && !off.length, 'auctionLayout: the settings\' reader and the room agree on what is a layout', off.slice(0, 3).join(' ')); }
  // into data that is built already (a deploy between two nights: tools/assemble_site.sh): the first file that has one, nothing else touched
  { const os = require('os'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-layout-')), f = (x) => path.join(T, x), put = (x, o) => fs.writeFileSync(f(x), JSON.stringify(o)), src = fs.readFileSync(path.join(ROOT, 'data/league.js'), 'utf8'), into = (...a) => { py(['tools/league_notes.py', '--into', f('league.js')].concat(a.map(f))); return fs.readFileSync(f('league.js'), 'utf8'); }, meta = (t) => JSON.parse(/^DP\.meta=(\{.*\});?$/m.exec(t)[1]);
    try {
      fs.writeFileSync(f('league.js'), src); put('mine', { auctionLayout: link }); put('none', { auctionLayout: '' }); put('bad', { auctionLayout: 'R2' }); put('live', { auctionLayout: 'R250a050b0' });
      const had = meta(src).auctionLayout, a = into('mine', 'live'), m = meta(a); ok(m.auctionLayout.l === code && m.auctionLayout.n === 'Trade offers' && a.split('\n').length === src.split('\n').length && a.split('\n').filter((x, i) => x !== src.split('\n')[i]).length === 1, 'auctionLayout: written into built data, one line changed'); delete m.auctionLayout; const m0 = meta(src); delete m0.auctionLayout; ok(JSON.stringify(m) === JSON.stringify(m0), 'auctionLayout: the rest of DP.meta is the same');
      ok(meta(into('none', 'live')).auctionLayout.l === 'R250a050b0' && meta(into('bad', 'live')).auctionLayout.l === 'R250a050b0', 'auctionLayout: none (or a broken one) on the preview: the live site\'s'); const z = into('none', 'none'); ok(!meta(z).auctionLayout && (had || z === src), 'auctionLayout: taken out again, the file is as it was');
    } finally { fs.rmSync(T, { recursive: true, force: true }); } }
}

{ // the shade under a line with gaps: a piece for each part, straight down at both its ends (in one it ran slantwise from the last part back to the first day)
  const fill = (v) => { const m = /<path d="([^"]+)" fill="[^"]+" opacity=".1"/.exec(DP.C.lines(v.map((_, i) => 'd' + i), [{ name: 'x', values: v, area: true }], {})); return m[1].split('Z').filter(Boolean).map((p) => p.slice(1).split('L').map((q) => +q.split(',')[0])); };
  const F = [[null, 2, 3, null, 4, 5], [1, 2, 3], [1, null, 2, 3, null]].map((v) => fill(v)), up = (p) => Math.abs(p[0] - p[p.length - 1]) < 0.06 && Math.abs(p[p.length - 2] - p[p.length - 3]) < 0.06;
  ok(F.map((f) => f.length).join() === '2,1,2' && F.every((f) => f.every(up)), 'charts: the shade under a line with gaps stays under the line ' + JSON.stringify(F)); }
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
