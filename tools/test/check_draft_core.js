// The draft room's rules engine (assets/js/draft-core.js), without a browser or a server: whose turn it is, picks, skips,
// trades, the way back, queues, the clock; that nobody sees another team's queue; and 200 drafts of random moves, right and
// wrong ones, after each of which the board has to add up and the record, played again, has to give the same draft.
//   node tools/test/check_draft_core.js          DRAFTS=1000 for a longer run; SEED=n to repeat one
const path = require('path');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'draft-core.js'));
let bad = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { bad++; console.log('  ✗ ' + m + (more === undefined ? '' : '  ' + JSON.stringify(more).slice(0, 300))); } };
const J = JSON.stringify, T0 = 1800000000000;
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const letters = (i) => { let s = ''; i += 26 * 27; while (i) { s = String.fromCharCode(97 + i % 26) + s; i = Math.floor(i / 26); } return s; };
const POOL = (k) => Array.from({ length: k }, (_, i) => ({ id: 'c:p' + i, n: 'Player ' + letters(i), g: 'FFFDDG'[i % 6], rk: i < k / 2 ? i + 1 : undefined, dr: i < k / 2 ? undefined : [2026, 1 + i % 7, i + 1], s: { y: 'now', lg: 'OHL', l: [i, 1, 2, 3] }, v: 99 }));
const setup = (o) => { o = o || {}; const T = o.teams || ['A', 'B', 'C', 'D'], order = []; for (let r = 1; r <= (o.rounds || 3); r++) T.forEach((t) => order.push({ r, f: t, t: (o.owner || {})[r + t] || t }));
  return { id: 'test', settings: Object.assign({ year: 2027 }, o.set), teams: T.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#112233' })), order, pool: o.pool || POOL(o.players || 40), held: { heldplayer: T[1] } }; };
const make = (o) => A.create(setup(o), T0);
const live = (o) => { const S = make(o); S.t = undefined; delete S.t; go(S, 'cm', { type: 'cm.start' }, T0 + 1000); return S; };
const go = (S, t, a, at) => A.apply(S, { at: at || T0 + 2000 + S.seq * 1000, by: t === 'cm' ? { t: null, c: 1 } : { t, c: 0 }, a });
const yes = (S, t, a, m, at) => { const r = go(S, t, a, at); ok(r.ok, m || a.type + ' should count', r.err); ok(!A.audit(S).length, 'after ' + (m || a.type) + ' it adds up', A.audit(S)); return r; };
const no = (S, t, a, re, m, at) => { const b = J(S), r = go(S, t, a, at); ok(!r.ok && re.test(r.err), m, r); ok(J(S) === b, m + ': and nothing changed'); };

// ---- setting it up
{ const S = make();
  ok(S.status === 'setup' && !S.turn && S.order.length === 12, 'a new draft waits for its start');
  ok(!('v' in S.pool['c:p0']), 'nothing but facts is kept of a player');
  no(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }, /hasn't started/, 'no pick before the start'); no(S, 'A', { type: 'cm.start' }, /commissioner/, 'a team can\'t start it');
  ok(A.left(S).slice(0, 3).map((p) => p.id).join() === 'c:p0,c:p1,c:p2' && A.left(S).map((p) => A.slot(p, 2026)).every((x, i, L) => !i || L[i - 1] <= x), 'the list goes by the slot in the NHL draft');
  const er = (o, re, m) => { let e = ''; try { A.create(o, T0); } catch (x) { e = x.message; } ok(re.test(e), m, e); };
  let s = setup(); s.order[3].t = 'Z'; er(s, /can't be read/, 'a pick of a team that isn\'t there'); s = setup(); s.order.push({ r: 3, f: 'A', t: 'B' }); er(s, /two picks/, 'the same pick twice');
  s = setup({ players: 5 }); er(s, /fewer players/, 'too few players'); s = setup(); delete s.settings.year; er(s, /year/, 'no year'); s = setup(); s.pool[1].id = 'c:p0'; er(s, /twice/, 'a player twice'); s = setup(); s.pool[0].id = 'constructor'; er(s, /can't be read/, 'a player called constructor'); }
// ---- picks
{ const S = live({ owner: { '1B': 'A' } });
  ok(S.turn.i === 0 && S.turn.t === 'A' && !S.turn.ends, 'the first team is on the clock, without a time limit'); ok(A.lab(S, 0) === '1.01' && A.lab(S, 5) === '2.02', 'picks are called 1.01, 2.02');
  no(S, 'B', { type: 'pick', i: 0, pid: 'c:p0' }, /belongs to Team A/, 'another team\'s pick'); no(S, 'C', { type: 'pick', i: 2, pid: 'c:p0' }, /isn't your turn yet: Team A/, 'too early'); no(S, 'A', { type: 'pick', i: 0, pid: 'c:nobody' }, /isn't on the list/, 'nobody'); no(S, 'A', { type: 'pick', i: 0, pid: 'toString' }, /isn't on the list/, 'a word of the language'); no(S, null, { type: 'pick', i: 0, pid: 'c:p0' }, /Sign in/, 'not signed in');
  yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }); ok(S.turn.i === 1 && S.turn.t === 'A', 'a traded pick is its new owner\'s');
  no(S, 'A', { type: 'pick', i: 0, pid: 'c:p1' }, /1\.01 is in already: Player .* went to Team A/, 'the second of two at once is told who went'); no(S, 'A', { type: 'pick', i: 1, pid: 'c:p0' }, /went at 1\.01 to Team A/, 'a player goes once');
  no(S, 'cm', { type: 'cm.pick', i: 0, pid: 'c:p1' }, /is in already/, 'the commissioner\'s pick for a team that has just picked itself doesn\'t write over it');
  yes(S, 'cm', { type: 'cm.pick', i: 1, pid: 'c:p5' }); ok(S.order[1].how === 'cm' && /entered by the commissioner/.test(A.sayLog(S, S.log[S.log.length - 1])), 'it says who entered it');
  no(S, 'A', { type: 'undo', s: S.u[1].s }, /Only the commissioner/, 'a team can\'t take back what the commissioner entered');
  yes(S, 'cm', { type: 'cm.pick', i: 1, pid: 'c:p7', was: 'c:p5' }, 'another player at a pick that was made'); ok(A.gone(S)['c:p5'] === undefined && A.gone(S)['c:p7'] === 1, 'the first one is back on the list');
  // typed in
  no(S, 'C', { type: 'pick', i: 2, name: 'Player ' + letters(0), g: 'F' }, /went at/, 'typing in somebody who has gone'); no(S, 'C', { type: 'pick', i: 2, name: 'Player ' + letters(9), g: 'F' }, /is on the list/, 'typing in somebody on the list'); no(S, 'C', { type: 'pick', i: 2, name: 'Held Player', g: 'F' }, /is on Team B already/, 'a player of another roster'); no(S, 'C', { type: 'pick', i: 2, name: 'Xy', g: 'F' }, /full name/, 'half a name'); no(S, 'C', { type: 'pick', i: 2, name: 'New Player', g: 'Q' }, /position/, 'no position');
  yes(S, 'C', { type: 'pick', i: 2, name: 'Jörg Müller', g: 'D' }); const id = S.order[2].p; ok(id === 'x:jorgmuller' && S.pool[id].x === 1, 'a player typed in');
  const u = S.u[S.u.length - 1].s; no(S, 'A', { type: 'undo', s: u }, /Only the commissioner/, 'another team can\'t take it back'); yes(S, 'C', { type: 'undo', s: u }); ok(!S.pool[id] && S.turn.i === 2, 'taken back: he is off the list again, and it is Team C\'s turn'); ok(S.log.filter((e) => e.u).length === 1 && /^Taken back by Team C: 1\.03/.test(A.sayLog(S, S.log[S.log.length - 1])), 'the history says what was taken back');
  yes(S, 'C', { type: 'pick', i: 2, pid: 'c:p2' }); const u2 = S.u[S.u.length - 1].s; yes(S, 'D', { type: 'pick', i: 3, pid: 'c:p3' }); no(S, 'C', { type: 'undo', s: u2 }, /Something else has happened/, 'not once the next one has picked'); }
// ---- skipped: nobody waits, and the pick can still be made
{ const S = live({ rounds: 1 });
  no(S, 'B', { type: 'skip', i: 0 }, /belongs to/, 'a team can\'t skip another one'); yes(S, 'cm', { type: 'cm.skip', i: 0 }); ok(S.turn.t === 'B' && A.mine(S, 'A').late[0] === 0, 'Team B is up, Team A still has its pick');
  yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p3' }); ok(S.order[0].late === 1 && S.turn.t === 'B', 'Team A picks late, Team B stays up'); yes(S, 'B', { type: 'skip', i: 1 }); yes(S, 'C', { type: 'skip', i: 2 }); yes(S, 'D', { type: 'pick', i: 3, pid: 'c:p4' });
  ok(S.turn.i === 1 && S.turn.t === 'B', 'only skipped picks left: they come up in turn'); yes(S, 'cm', { type: 'cm.gone', i: 1 }); ok(S.turn.i === 2, 'a pick given up'); no(S, 'B', { type: 'pick', i: 1, pid: 'c:p6' }, /given up/, 'given up is given up'); yes(S, 'C', { type: 'pick', i: 2, pid: 'c:p6' });
  ok(S.status === 'done' && !S.turn, 'after the last one the draft is over'); no(S, 'C', { type: 'pick', i: 2, pid: 'c:p8' }, /is over/, 'nothing after the end'); yes(S, 'cm', { type: 'cm.undo', s: S.u[S.u.length - 1].s }); ok(S.status === 'live' && S.turn.i === 2, 'the last pick taken back: it goes on'); yes(S, 'C', { type: 'pick', i: 2, pid: 'c:p8' });
  yes(S, 'cm', { type: 'cm.clear', i: 0, was: 'c:p3' }); ok(S.status === 'live' && S.turn.i === 0 && A.left(S).some((p) => p.id === 'c:p3'), 'one cleared after the end: still to make'); yes(S, 'cm', { type: 'cm.end' }); ok(S.status === 'done' && !S.turn, 'ended by hand'); yes(S, 'cm', { type: 'cm.reopen' }); ok(S.turn.i === 0, 'and opened again'); }
// ---- trades and the order
{ const S = live({ rounds: 2 });
  yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }); no(S, 'B', { type: 'cm.trade', picks: [[1, 'B', 'C']] }, /commissioner/, 'a team can\'t enter a trade'); no(S, 'cm', { type: 'cm.trade', picks: [[0, 'A', 'C']] }, /made already/, 'a pick that is made'); no(S, 'cm', { type: 'cm.trade', picks: [[1, 'C', 'D']] }, /belongs to Team B now/, 'not its owner'); no(S, 'cm', { type: 'cm.trade', picks: [[1, 'B', 'Z']] }, /two teams/, 'no such team');
  yes(S, 'cm', { type: 'cm.trade', picks: [[1, 'B', 'C'], [6, 'C', 'B'], [2, 'C', 'B']] }); ok(S.turn.i === 1 && S.turn.t === 'C' && S.order[6].t === 'B' && S.order[2].t === 'B', 'three picks change hands, the clock is the new owner\'s'); no(S, 'B', { type: 'pick', i: 1, pid: 'c:p1' }, /belongs to Team C/, 'the old owner picks too late'); yes(S, 'cm', { type: 'cm.undo', s: S.u[S.u.length - 1].s }); ok(S.turn.t === 'B' && S.order[6].t === 'C', 'the trade taken back');
  no(S, 'cm', { type: 'cm.order', was: ['A', 'B', 'C', 'D'], teams: ['D', 'C', 'B', 'A'] }, /order stays/, 'no new order with picks in');
  const R = make({ rounds: 2, owner: { '2A': 'D' } }); yes(R, 'cm', { type: 'cm.order', was: ['A', 'B', 'C', 'D'], teams: ['C', 'A', 'D', 'B'] }); ok(R.order.map((x) => x.r + x.f + x.t).join() === '1CC,1AA,1DD,1BB,2CC,2AD,2DD,2BB', 'a new order: a traded pick stays traded', R.order); no(R, 'cm', { type: 'cm.order', was: ['A', 'B', 'C', 'D'], teams: ['D', 'C', 'B', 'A'] }, /changed since/, 'two at once'); no(R, 'cm', { type: 'cm.order', was: ['C', 'A', 'D', 'B'], teams: ['D', 'C', 'B', 'B'] }, /once/, 'a team twice'); yes(R, 'cm', { type: 'cm.undo', s: R.u[0].s }); ok(R.order.map((x) => x.f).join('') === 'ABCDABCD', 'the order taken back'); }
// ---- the clock
{ const S = live({ set: { clock: 60 } }), t0 = S.turn.at; ok(S.turn.ends === t0 + 60000, 'a minute per pick'); ok(!A.tick(S, t0 + 59000), 'nothing before'); ok(A.tick(S, t0 + 60000) && S.turn.i === 0 && S.turn.up && !S.turn.ends && S.log[S.log.length - 1].k === 'time', 'time is up: the room says so, and waits'); ok(!A.tick(S, t0 + 99000), 'once');
  yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }, 'a pick after the time', t0 + 100000); ok(S.turn.ends === t0 + 160000, 'the next one has the full time'); yes(S, 'cm', { type: 'cm.pause', why: 'dinner' }, 'pause', t0 + 110000); ok(!A.tick(S, t0 + 900000), 'the clock stands'); no(S, 'B', { type: 'pick', i: 1, pid: 'c:p1' }, /paused: dinner/, 'no picks in a pause'); yes(S, 'cm', { type: 'cm.resume' }, 'resume', t0 + 910000); ok(S.turn.ends === t0 + 960000, 'the rest of its time is there', S.turn);
  yes(S, 'cm', { type: 'cm.settings', patch: { onTime: 'skip' } }); ok(A.tick(S, t0 + 960000) && S.turn.i === 2 && S.order[1].x === 1, 'now the time skips a team'); yes(S, 'B', { type: 'pick', i: 1, pid: 'c:p1' }, 'which can still pick', t0 + 961000); yes(S, 'cm', { type: 'cm.settings', patch: { clock: 0 } }); ok(!S.turn.ends, 'no clock any more'); no(S, 'cm', { type: 'cm.settings', patch: { clock: 3 } }, /10 seconds/, 'three seconds'); no(S, 'cm', { type: 'cm.settings', patch: { clock: 0 } }, /Nothing/, 'nothing changed');
  no(S, 'cm', { type: 'cm.pause', auto: 1, back: 5, why: 'x' }, /No clock/, 'the server was away: without a clock nobody lost anything'); }
// ---- the server was away: said, until the next pick; with a clock the draft is paused and the time stands still
{ const S = live(), t0 = S.turn.at, say = () => A.sayLog(S, S.log[S.log.length - 1]); no(S, 'cm', { type: 'cm.away', from: t0 + 1000 }, /says that itself/, 'only the server says it was away', t0 + 5000); no(S, 'A', { type: 'cm.away', auto: 1, from: t0 + 1000 }, /commissioner/, 'a team can\'t', t0 + 5000);
  const was = J(S.turn); yes(S, 'cm', { type: 'cm.away', auto: 1, from: t0 + 1000 }, 'away without a clock', t0 + 7200e3); ok(J(S.turn) === was && !S.paused && A.view(S, 'B').away.from === t0 + 1000 && /away for about 2 hours\. Nobody lost a turn/.test(say()), 'the same team is up, and everybody is told since when', say());
  yes(S, 'B', { type: 'chat', text: 'back' }, 'a message', t0 + 7210e3); ok(!!S.away, 'it stays until the turn changes'); yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }, 'the pick', t0 + 7300e3); ok(!S.away && !A.view(S, 'B').away, 'and is gone with the next pick');
  const C = live({ set: { clock: 60 } }), c0 = C.turn.at; yes(C, 'cm', { type: 'cm.pause', auto: 1, back: c0 + 3e6, why: 'x' }, 'away with a clock', c0 + 20000); ok(C.turn.left === 40000 && C.paused.back === c0 + 3e6 && /away for 50 minutes\. Nobody lost a turn/.test(A.sayLog(C, C.log[C.log.length - 1])), 'the time stood still, and it says for how long', [C.turn, C.paused]); yes(C, 'cm', { type: 'cm.resume' }, 'on again', c0 + 4e6); ok(C.turn.ends === c0 + 4e6 + 40000 && C.turn.t === 'A', 'the same team, with the time it had left', C.turn); }
// ---- the second message to a team still on the clock: an hour, another time, or none
{ const S = live(); ok(S.settings.still === 3600, 'an hour unless it is changed'); yes(S, 'cm', { type: 'cm.settings', patch: { still: 1800 } }, 'half an hour'); ok(/second message .* 30 minutes/.test(A.sayLog(S, S.log[S.log.length - 1])), 'said in the history', A.sayLog(S, S.log[S.log.length - 1])); yes(S, 'cm', { type: 'cm.settings', patch: { still: 0 } }, 'none'); no(S, 'cm', { type: 'cm.settings', patch: { still: 5 } }, /minute to 14 days/, 'five seconds is not a while'); }
// ---- the results as somebody types them in on Fantrax: the place in the round is the pick's, also with an open one before it
{ const S = live({ owner: { '1B': 'C' } }); yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }, 'pick'); yes(S, 'cm', { type: 'cm.skip', i: 1 }, 'the next one is skipped'); yes(S, 'C', { type: 'pick', i: 2, pid: 'c:p1' }, 'pick'); ok(J(A.typeRows(S)) === J([['Round', 'Pick', 'Team', 'Player'], [1, 1, 'Team A', S.pool['c:p0'].n], [1, 3, 'Team C', S.pool['c:p1'].n]]), 'round, pick, team, player, made picks only', A.typeRows(S));
  yes(S, 'C', { type: 'pick', i: 1, pid: 'c:p2' }, 'the skipped one, later'); ok(J(A.typeRows(S)[2]) === J([1, 2, 'Team C', S.pool['c:p2'].n]), 'in its place, with the team that made it', A.typeRows(S)[2]); }
// ---- queues: private, a step at a time, and by themselves only when the team says so
{ const S = live({ rounds: 2 }), v0 = S.v; let r = yes(S, 'B', { type: 'queue', op: 'add', pid: 'c:p4' }); ok(r.own === 1 && S.v === v0, 'a queue is the team\'s own business'); yes(S, 'B', { type: 'queue', op: 'add', pid: 'c:p9' }); yes(S, 'B', { type: 'queue', op: 'move', pid: 'c:p9', to: 0 }); yes(S, 'C', { type: 'queue', op: 'add', pid: 'c:p9' });
  ok(J(A.view(S, 'B').my.l) === '["c:p9","c:p4"]', 'its own order'); for (const v of [A.view(S, 'A'), A.view(S, null)]) ok(!/"c:p9"/.test(J(v)) && v.nq === undefined && v.mn === undefined, 'nobody else sees it'); ok(!S.log.some((e) => e.k === 'queue'), 'the history says nothing of it'); no(S, 'cm', { type: 'queue', op: 'add', pid: 'c:p4' }, /Sign in as a team/, 'the commissioner has none');
  yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p9' }); ok(J(A.view(S, 'B').my.l) === '["c:p4"]' && !A.view(S, 'C').my.l.length, 'who has gone leaves every queue'); ok(!A.tick(S, S.turn.at + 1e9), 'it doesn\'t pick by itself');
  yes(S, 'cm', { type: 'cm.undo', s: S.u[0].s }); ok(J(A.view(S, 'B').my.l) === '["c:p9","c:p4"]', 'taken back: he stands where he stood'); yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p9' });
  yes(S, 'B', { type: 'queue', op: 'on', on: 1 }); const at = S.nq.B.at; ok(!A.tick(S, at + 1000), 'a moment first'); ok(A.tick(S, at + A.AUTO_MS) && S.order[1].p === 'c:p4' && S.order[1].how === 'q', 'switched on: it takes the first one'); ok(S.turn.t === 'C' && !A.tick(S, at + 1e8), 'the next team has it off');
  yes(S, 'cm', { type: 'cm.undo', s: S.u[S.u.length - 1].s }); ok(!A.view(S, 'B').my.on && !A.tick(S, S.turn.at + 1e8), 'its pick taken back: it doesn\'t take him again by itself');
  yes(S, 'cm', { type: 'cm.settings', patch: { ahead: false } }); no(S, 'B', { type: 'queue', op: 'on', on: 1 }, /makes its own picks/, 'a league that doesn\'t want it'); no(S, 'B', { type: 'queue', op: 'add', pid: 'c:p4' }, /already/, 'twice'); no(S, 'B', { type: 'queue', op: 'add', pid: 'c:p9' }, /isn't on the list/, 'gone');
  yes(S, 'D', { type: 'queue', op: 'set', list: ['c:p9', 'c:p20', 'c:p20', 'zz', 'c:p21'] }); ok(J(A.view(S, 'D').my.l) === '["c:p20","c:p21"]', 'a whole list into an empty queue'); }
// ---- a newer list of players, files, words
{ const S = live({ players: 20 }); yes(S, 'A', { type: 'pick', i: 0, pid: 'c:p0' }); yes(S, 'B', { type: 'queue', op: 'add', pid: 'c:p19' }); const pv = S.pv; yes(S, 'cm', { type: 'cm.pool', pool: POOL(18).slice(1), held: {}, asof: 'today' }); ok(S.pv > pv && S.pool['c:p0'] && !S.pool['c:p19'] && !A.view(S, 'B').my.l.length, 'a newer list: who was picked stays, who is gone leaves the queues');
  yes(S, 'B', { type: 'pick', i: 1, name: '=SUM(A1) Danger', g: 'F' }); ok(/,'=SUM\(A1\) Danger,/.test(A.resultsCsv(S)) && A.resultsCsv(S).split('\n').length === 14, 'the file: a name can\'t become a formula'); ok(A.historyCsv(S).split('\n').length === S.log.length + 2, 'the history as a file');
  ok(A.say('Only the commissioner can pause an auction') === 'Only the commissioner can pause a draft', 'the server\'s sentences say draft'); const f = A.fromServer(J({ order: [{ p: '"><img>', n: 'A <b>' }], __proto__x: 1 })); ok(f.order[0].p === 'img' || !/[<>"]/.test(f.order[0].p), 'an id from a server can\'t become page code'); }

// ---- 200 drafts of random moves. SEED repeats one
const DRAFTS = +process.env.DRAFTS || 200, SEED = +process.env.SEED || 20261225; let moves = 0, refused = 0, finished = 0, clash = 0;
for (let d = 0; d < DRAFTS && bad < 10; d++) {
  const R = rng(SEED + d), pickOf = (L) => L[Math.floor(R() * L.length)], T = 'ABCDEFGHIJKLMN'.slice(0, 2 + Math.floor(R() * 13)).split(''), rounds = 1 + Math.floor(R() * 4), owner = {};
  for (let k = 0; k < 6; k++) if (R() < 0.6) owner[(1 + Math.floor(R() * rounds)) + pickOf(T)] = pickOf(T);
  const su = setup({ teams: T, rounds, owner, players: T.length * rounds + Math.floor(R() * 30), set: { clock: pickOf([0, 0, 30, 3600]), onTime: pickOf(['say', 'skip']), test: true, bots: R() < 0.3 } }), S = A.create(su, T0), rec = []; let at = T0, mem = {}; const say = (m, x) => ok(false, 'draft ' + (SEED + d) + ', move ' + rec.length + ': ' + m, x);
  const send = (by, a) => { const b = J(S), x = { at, by, a: JSON.parse(J(a)) }, r = A.apply(S, x); moves++; if (r.ok) rec.push(x); else { refused++; if (J(S) !== b) say('a refused move changed something', a); } return r; };
  for (let k = 0; k < 400 && S.status !== 'done'; k++) {
    at += Math.floor(R() * 20000); const b = J(S); if (A.tick(S, at)) rec.push({ tick: 1, at }); else if (J(S) !== b) say('the clock changed something and said no');
    const L = A.left(S), i = S.turn ? S.turn.i : 0, o = S.order[i], t = R() < 0.7 && S.turn ? S.turn.t : pickOf(T), z = R(), cm = { t: null, c: 1 }, me = { t, c: 0 }, u = S.u[S.u.length - 1], j = Math.floor(R() * S.order.length), P = () => R() < 0.05 ? 'c:p0' : pickOf(L.slice(0, 12)).id;
    if (S.status === 'setup') { if (R() < 0.3) { const w = A.firsts(S); send(cm, { type: 'cm.order', was: w, teams: w.slice().sort(() => 0) .reverse() }); } send(cm, { type: 'cm.start' }); }
    else if (z < 0.42) { const a = { type: 'pick', i, pid: P() }, r = send(me, a), p2 = P(), at0 = S.order[i].t;   // two at the same moment: the same place again, by the team or the commissioner. One of them counts
      if (r.ok && S.status === 'live') { const r2 = R() < 0.5 ? send({ t: at0, c: 0 }, { type: 'pick', i, pid: p2 }) : send(cm, { type: 'cm.pick', i, pid: p2 }); clash++; if (r2.ok) say('two picks at one place', a); if (S.order[i].p !== a.pid) say('the second pick wrote over the first', a); } }
    else if (z < 0.46) send(cm, { type: 'cm.pick', i: R() < 0.7 ? i : j, pid: P(), was: R() < 0.5 ? S.order[j].p : undefined });
    else if (z < 0.50) send(me, { type: 'pick', i: R() < 0.8 ? i : j, name: 'Typed ' + letters(Math.floor(R() * 40)), g: pickOf(['F', 'D', 'G']) });
    else if (z < 0.55) send(me, { type: 'skip', i }); else if (z < 0.57) send(cm, { type: 'cm.skip', i: R() < 0.5 ? i : j });
    else if (z < 0.61) { const l = A.mine(S, t).late[0]; if (l !== undefined) send(me, { type: 'pick', i: l, pid: P() }); }
    else if (z < 0.65) send(cm, { type: 'cm.trade', picks: [[j, S.order[j].t, pickOf(T)]].concat(R() < 0.5 ? [[i, o.t, pickOf(T)]] : []) });
    else if (z < 0.70) { if (u) send(R() < 0.5 ? cm : me, { type: R() < 0.5 ? 'cm.undo' : 'undo', s: R() < 0.9 ? u.s : u.s - 1 }); }
    else if (z < 0.86) send(me, pickOf([{ type: 'queue', op: 'add', pid: P() }, { type: 'queue', op: 'add', pid: P() }, { type: 'queue', op: 'on', on: R() < 0.7 ? 1 : 0 }, { type: 'queue', op: 'move', pid: (S.nq[t] || { l: [] }).l[1], to: 0 }, { type: 'queue', op: 'del', pid: (S.nq[t] || { l: [] }).l[0] }]));
    else if (z < 0.89) send(cm, pickOf([{ type: 'cm.pause', why: 'x' }, { type: 'cm.resume' }, { type: 'cm.resume' }, { type: 'cm.away', auto: 1, from: at - 90000 }, { type: 'cm.pause', auto: 1, back: at + 5000, why: 'x' }])); else if (z < 0.92) send(cm, { type: 'cm.settings', patch: pickOf([{ clock: 0 }, { clock: 45 }, { onTime: 'skip' }, { onTime: 'say' }, { ahead: R() < 0.8 }]) });
    else if (z < 0.94) send(cm, pickOf([{ type: 'cm.open', i: j }, { type: 'cm.clear', i: j, was: S.order[j].p }, { type: 'cm.gone', i: j }])); else if (z < 0.96) send(me, { type: 'chat', text: 'hi' });
    else if (z < 0.98) send(pickOf([me, cm]), pickOf([{ type: 'pick' }, { type: 'pick', i: 'x', pid: 7 }, { type: 'cm.trade', picks: [null] }, { type: 'cm.order' }, { type: 'queue' }, { type: 'undo' }, { type: 'cm.pick', i: -1 }, { type: '__proto__' }, { type: 'constructor' }, {}]));
    else A.botStep(S, at, T, mem, (tt, a) => send({ t: tt, c: 0 }, a).ok);
    if (S.paused && R() < 0.5) send(cm, { type: 'cm.resume' });
    const w = A.audit(S); if (w.length) { say(w[0], rec[rec.length - 1]); break; }
    // what a team sees: never another team's queue (by its own words: view.my, and no nq or mn anywhere)
    const V = A.view(S, t); if (V.nq || V.mn || V.u || (V.my && J(V.my.l) !== J((S.nq[t] || { l: [] }).l))) say('a view shows more than it should');
  }
  if (S.status === 'live') { if (S.paused) send({ t: null, c: 1 }, { type: 'cm.resume' }); for (let k = 0; k < 200 && S.status === 'live'; k++) { at += 1000; const L = A.left(S); if (!send({ t: S.turn.t, c: 0 }, { type: 'pick', i: S.turn.i, pid: L[0].id }).ok) { say('the draft can\'t be finished', S.turn); break; } } }
  if (S.status === 'done') finished++; else say('it isn\'t over', S.turn);
  // played again from the record, as the server does after a crash
  const S2 = A.create(JSON.parse(J(su)), T0); rec.forEach((x) => { if (x.tick) A.tick(S2, x.at); else A.apply(S2, JSON.parse(J(x))); }); ok(J(S2) === J(S), 'draft ' + (SEED + d) + ': the record gives the same draft again');
  const w = A.audit(S); ok(!w.length, 'draft ' + (SEED + d) + ' adds up at the end', w);
}
ok(finished === DRAFTS, 'every random draft came to its end', finished); ok(clash > DRAFTS, 'two picks at once happened often enough', clash); ok(refused > DRAFTS && refused < moves * 0.6, 'wrong moves were among them, right ones too', [refused, moves]);
console.log((bad ? '✗ ' + bad + ' of ' + n + ' failed' : '✓ all ' + n + ' checks passed') + ' (draft-core: ' + DRAFTS + ' random drafts, ' + moves + ' moves, ' + refused + ' refused, ' + clash + ' pairs at once)');
process.exit(bad ? 1 : 0);
