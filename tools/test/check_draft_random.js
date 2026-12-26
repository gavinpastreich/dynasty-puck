#!/usr/bin/env node
/* Random drafts against the draft room's rules (assets/js/draft-core.js), beside a second set of books written from the rules in
   docs/wip/DRAFT_ROOM.md, not from the code (draft_books.js): 2 to 14 teams, 1 to 4 rounds, a clock or none, skipping or not, own
   undo and queues allowed or not, traded picks from the start; and then teams and the commissioner do whatever comes to their
   minds, legal and not: picks (from boards that are minutes old too), two teams at once for the same player, a move sent twice,
   typed-in names, skips, late picks, trades, a new order, undo of new and old things, pauses, outages, a backup put back, the
   list of players brought up to date, the draft ended and opened again, moves that make no sense; and offers of picks between two
   teams: made, answered, taken back, entered or refused by the commissioner, two for the same pick, an answer to one that is over,
   answers of teams it has nothing to do with. After every move:
     - the books and the room agree whether it counted, who is up and on what time, who owns which pick, who went where, who is left,
       every team's queue, how many picks until each team is up, and what "take back" would take back;
     - a refused move changed nothing, and its reason is one of those the books see, in words a person can read;
     - nobody else's queue is in what a team, the commissioner or a spectator gets: their view is letter for letter the one of a
       draft where nobody has a queue, and the history says nothing of a queue that changed;
     - an offer is in what its two teams get, and from the yes on in what the commissioner gets, and nowhere else: each has a line of its own, looked
       for in everything everybody gets; a move that is only about an offer changes no letter of what the others get, and the room names
       exactly those it changed something for;
     - a page that only gets the new lines of the history has the same history as the room, with the same lines taken back.
   At the end the records, played again (a save and a reload in the middle), give the same draft, and the draft can be finished.
   A disagreement is printed with its seed. Usage: node tools/test/check_draft_random.js [--secs 25] [--seed N (that draft only)] [--from N] [--steps 260] [-v] */
'use strict';
const path = require('path'), A = require(process.env.DPD_CORE || path.join(__dirname, '..', '..', 'assets', 'js', 'draft-core.js')), Books = require('./draft_books.js');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; }, V = process.argv.includes('-v');
const SECS = arg('--secs', +process.env.RANDOM_SECS || 25), ONE = arg('--seed', 0), FROM = arg('--from', +process.env.RANDOM_FROM || 1), STEPS = arg('--steps', 260), T0 = Date.UTC(2027, 6, 10, 16);
const J = JSON.stringify, cp = (x) => JSON.parse(J(x));
function rng(seed) { let s = (seed * 2654435761) >>> 0; const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { n: (k) => Math.floor(r() * k), p: (x) => r() < x, pick: (a) => a[Math.floor(r() * a.length)] }; }
const FIRST = 'Aaro Björn Cale Dmitri Émile Finn Gus Henrik Ivan Jonas Kasper Liam Milan Noel Oskar Petr'.split(' '), LAST = 'Kjær Weiß Carlsson Dvořák Eklund Forsberg Gagné Hedman Ivanov Jääskä Kovář Lindqvist Müller Nørgaard'.split(' '), nm = (i) => FIRST[i % 16] + ' ' + LAST[Math.floor(i / 16) % 14] + (i >= 224 ? ' ' + 'JrSrIIIV'.slice(2 * (Math.floor(i / 224) % 4), 2 * (Math.floor(i / 224) % 4) + 2) : '');
const born = (i) => (i % 9 ? 2007 + i % 3 + '-0' + (1 + i % 9) + '-1' + i % 10 : undefined);

function makeSetup(R) {
  const T = 'ABCDEFGHIJKLMN'.slice(0, 2 + R.n(R.p(0.5) ? 4 : 13)).split(''), rounds = 1 + R.n(4), need = T.length * rounds, pool = [], order = []; for (let i = 0; i < need + R.n(12); i++) pool.push({ id: 'c:p' + i, n: nm(i), g: R.pick(['F', 'F', 'D', 'G']), rk: i + 1, dob: born(i), s: { y: '', lg: 'OHL', l: [10, 1, 2, 3] } });
  const mix = T.slice().sort(() => R.n(3) - 1); for (let r = 1; r <= rounds; r++) mix.forEach((t) => order.push({ r, f: t, t: R.p(0.2) ? R.pick(T) : t }));
  return { id: 'rnd', settings: { name: 'Random draft', year: 2027, clock: R.pick([0, 0, 0, 10, 60, 3600]), ...(R.p(0.3) ? { tell: R.pick([0, 3600, 172800]) } : {}), onTime: R.pick(['say', 'skip']), ahead: R.p(0.75), takeBack: R.p(0.75), ...(R.p(0.35) ? { offerOk: false } : {}), still: R.pick([0, 3600]), test: R.p(0.3) }, teams: T.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#123456' })), order, pool, held: { heldplayer: T[0], anotherone: T[1] }, asof: '2027-07-01' };
}
const SAY = 'pick undo skip queue chat'.split(' ');
let back = 0, hush = 0, agreed = 0, lineNo = 0, moves = 0, refused = 0, drafts = 0, bad = 0, races = 0, twice = 0, kinds = Object.create(null), reasons = Object.create(null);

function run(seed) {
  const R = rng(seed), setup = makeSetup(R), T = setup.teams.map((x) => x.t); let at = T0, S = A.create(cp(setup), at), B = Books(cp(setup), at), base = cp(S), rec = [], wrong = '', page = { log: cp(S.log), seq: S.seq }, saved = [], old = [], last = null, fresh = 1000;
  const fail = (m, x) => { if (!wrong) wrong = 'move ' + rec.length + ': ' + m + (x ? '\n      after ' + J(x).slice(0, V ? 1e5 : 400) : ''); return false; };
  const news = () => { const L = A.logAfter(S, page.seq); L.forEach((e) => { page.log.push(cp(e)); A.markUndone(page.log, e); page.seq = e.s; const x = A.sayLog(S, e); if (!x || /undefined|null|NaN|\[object/.test(x)) fail('a line of the history nobody can read: ' + x, e); }); };
  const agree = (x) => { B.named((S.u[S.u.length - 1] || {}).s, S.of); const d = B.differs(A, S, R.p(0.2) ? null : [R.pick(T), S.turn ? S.turn.t : T[0]], at); if (d) return fail(d, x); const w = A.audit(S); if (w.length) return fail('it doesn\'t add up: ' + w[0], x); const c = B.offers(A, A.view(S, null, 1).of, null, 1) || (T.length > 2 && R.p(0.3) ? ((t) => B.offers(A, A.view(S, t, 1).of, t, 1))(R.pick(T)) : ''); return c ? fail(c, x) : true; };
  // an offer's own words, wherever they turn up: with its two teams, with the commissioner once both have agreed, nowhere else
  const lines = (y) => (J(y).match(/~\d+~/g) || []).sort().join(), mayRead = (t, c) => (lines(B.sees(t, c).map((d) => d.line)));
  const quiet_ = (x) => { if (lines(S.log)) return fail('the history has an offer\'s words', x); const V = A.view(S, null); if ('of' in V || lines(V)) return fail('a spectator gets something of an offer', x); for (const [t, c] of [[R.pick(T), 0], [R.pick(T), 1], [null, 1]]) if (lines(A.view(S, t, c)) !== mayRead(t, c)) return fail((t || 'the commissioner') + ' reads ' + lines(A.view(S, t, c)) + ', the books say ' + mayRead(t, c), x); };
  // what anybody else gets with nobody's queue in it at all: the same
  const private_ = (x) => { const N = cp(S); N.nq = {}; N.mn = {}; N.u.forEach((u) => { delete u.q0; }); const c = J(A.view(N, null)); if (J(A.view(S, null)) !== c) return fail('a spectator sees something of a queue', x); const t = R.pick(T); N.nq = S.nq[t] ? { [t]: S.nq[t] } : {}; N.mn = S.mn[t] ? { [t]: S.mn[t] } : {}; if (J(A.view(S, t)) !== J(A.view(N, t))) return fail(t + ' sees something of another team\'s queue', x); };
  const tick = () => { const b = J(S), r = A.tick(S, at), w = B.tick(at); if (!!r !== !!w) return fail('by itself at ' + (at - T0) + ': the room ' + (r ? 'did something' : 'did nothing') + ', the books say otherwise'); if (r) { rec.push({ tick: 1, at }); news(); return agree('the clock'); } if (J(S) !== b) return fail('the clock changed something and said no'); };
  function send(by, a) {
    if (wrong) return null; tick(); if (wrong) return null; at += 1 + R.n(3); const x = { at, by, a: cp(a) }, b = J(S), seq = S.seq, deal = /offer/.test(a.type), all = () => T.map((t) => [t, J(A.view(S, t))]).concat([['*', J(A.view(S, null, 1))], ['', J(A.view(S, null))]]), eyes = deal ? all() : null; let r; try { r = A.apply(S, cp(x)); } catch (e) { fail('it broke: ' + e.message, x); return null; }
    const w = B.move(at, by, cp(a)); moves++; kinds[a.type] = (kinds[a.type] || 0) + 1; last = { by, a, ok: r.ok };
    if (r.ok !== !!w.ok) { fail('the room ' + (r.ok ? 'took it' : 'refused it: ' + r.err) + ', the books ' + (w.ok ? 'take it' : 'refuse it: ' + w.why), x); return r; }
    if (r.ok) { rec.push(x); if (a.type === 'queue' && (S.seq !== seq || r.own !== 1)) fail('the history says something of a queue', x); news(); agree(x); if (R.p(0.3)) private_(x); if (deal || R.p(0.1)) quiet_(x);
      if (deal && r.own) {   // only between them: exactly those the room names have something else before them
        const now = all(), ch = now.filter((y, k) => y[1] !== eyes[k][1]).map((y) => y[0]).sort().join(), told = r.who.concat(r.c ? ['*'] : []).sort().join(); hush++; if (S.seq !== seq || ch !== told) fail('an offer changed something for ' + ch + ', and the room tells ' + told, x);
      } else if (deal) { agreed++; if (S.log[S.log.length - 1].k !== 'trade' && !S.log.slice(-3).some((e) => e.k === 'trade' && e.of)) fail('an offer changed the history, and no trade came of it', x); } }
    else {
      refused++; if (J(S) !== b) fail('a refused move changed something', x); if (typeof r.err !== 'string' || r.err.length < 8 || r.err.length > 220 || !/^[A-ZÀ-Þ0-9]/.test(r.err) || /undefined|null|NaN|\[object|[{}<>]|c:p\d/.test(r.err)) fail('a reason nobody can read: ' + r.err, x);
      const why = w.why.filter(Boolean); if (!why.some((k) => Books.WHY[k].test(r.err))) fail('refused with "' + r.err + '", the books say ' + why, x); why.forEach((k) => { reasons[k] = (reasons[k] || 0) + 1; });
    }
    return r;
  }
  const CM = { t: null, c: 1 }, me = (t) => ({ t, c: R.p(0.03) ? 1 : 0 }), seen = () => (old.length && R.p(0.12) ? R.pick(old) : S), lot = (X) => A.left(X), somebody = (X) => { const L = lot(X); return R.p(0.06) ? R.pick(Object.keys(S.pool)) : R.p(0.02) ? R.pick(['nobody', '', 'constructor', 7, null]) : (R.pick(L.slice(0, 10)) || { id: 'c:p0' }).id; };
  const typed = () => ({ name: R.pick([() => 'New ' + String.fromCharCode(97 + R.n(20)) + 'aa Guy', () => 'Held Player', () => nm(R.n(setup.pool.length)), () => nm(R.n(setup.pool.length)).toUpperCase().normalize('NFKD'), () => nm(R.n(32)).replace('æ', 'ae').replace('ß', 'ss'), () => 'Xy', () => '', () => '山田 太郎', () => 'O\'Brien-Smith, Jr.', () => 'Jan Novák ' + R.pick(['<b>', '(D)', '🏒', '#12', '2'])])(), g: R.p(0.92) ? R.pick(['F', 'D', 'G']) : R.pick(['X', 'constructor', '__proto__', ['F'], 'f']) });
  const latest = () => { const Q = []; for (let i = 0; i < setup.pool.length; i++) { if (R.p(0.12)) continue; const p = cp(setup.pool[i]); if (R.p(0.2)) p.id = 'n' + (8480000 + i); Q.push(p); } for (let i = R.n(8); i > 0; i--) Q.push({ id: 'n' + fresh++, n: 'New ' + String.fromCharCode(97 + R.n(20)) + 'aa Guy', g: 'F', dr: [2026, 2, 40] }); return Q.filter((p, i) => Q.findIndex((y) => y.n === p.n) === i); };
  const owned = (X, w) => X.order.map((x, i) => [i, x]).filter((y) => y[1].t === w && (!y[1].p && y[1].x !== 2 || R.p(0.02))).map((y) => [y[0], R.p(0.99) ? y[1].f : 'Z']), some1 = (L) => { const r = []; for (let k = R.pick([0, 1, 1, 1, 2, 3]); k > 0 && L.length; k--) r.push(R.p(0.98) ? L.splice(R.n(Math.min(4, L.length)), 1)[0] : L[0]); return r; }, two = (L) => L.map((p) => [p.i, p.f]);
  // an offer sent back changed: another side, a pick more or less, now and then nothing changed at all, or by somebody it isn't for. Refused, the old one is still open; taken, it is over
  const counter = (X, o) => {
    let give = two(o.w || []), want = two(o.g || []); const k = R.n(10), more = (L, w) => { const M = owned(X, w).filter((y) => !L.some((q) => q[0] === y[0])); return M.length ? L.concat([R.pick(M)]) : L; };
    if (k < 3) give = more(give, o.z); else if (k < 5) want = more(want, o.a); else if (k < 6) give = give.slice(1); else if (k < 7) want = want.slice(1); else if (k < 9) { give = some1(owned(X, o.z)); want = some1(owned(X, o.a)); }
    const by = R.p(0.94) ? o.z : R.pick(T), were = new Set(S.of.map((y) => y.id)), was = (S.of.find((y) => y.id === o.id) || {}).ctr, r = send(me(by), { type: 'offer.counter', id: o.id, to: R.p(0.05) ? R.pick(T) : undefined, give, want, text: '~' + ++lineNo + '~' }), q = S.of.find((y) => y.id === o.id), n = S.of[S.of.length - 1];
    if (r && !wrong) { if (!r.ok ? S.of.some((y) => !were.has(y.id)) || q && q.ctr !== was : !(q && q.st === 'no' && n.st === 'open' && n.a === o.z && n.z === o.a)) fail('an offer sent back: both open, or neither'); else if (r.ok) back++; } return r;
  };
  const deals = () => {   // an offer, or an answer to one: from a board that can be minutes old, now and then by somebody it has nothing to do with
    const X = seen(), O = X.of.filter((o) => o.st === 'open' || o.st === 'yes'), o = O.length && R.p(0.93) ? R.pick(O) : R.pick(X.of.length ? X.of : [{ id: 'A:B:1', a: T[0], z: T[1], st: 'open' }]), n = R.n(100);
    if (n < 45 || !X.of.length) {
      const t = X.turn && R.p(0.4) ? X.turn.t : R.pick(T), to = R.p(0.98) ? R.pick(T.filter((y) => y !== t)) : R.pick([t, 'Z', null]);
      const give = some1(owned(X, t)), want = some1(owned(X, to)); if (R.p(0.01)) give.push([R.n(X.order.length), R.pick(T)]); if (X === S && O.length && R.p(0.04)) { const y = R.pick(O); return send(me(y.a), { type: 'offer', to: y.z, give: y.g.map((p) => [p.i, p.f]), want: y.w.map((p) => [p.i, p.f]) }); }
      return send(me(t), { type: 'offer', to, give, want, text: '~' + ++lineNo + '~' });
    }
    if (n < 50) return send(R.pick([me(R.pick(T)), me(o.a), me(o.z), CM]), { type: R.pick(['offer.yes', 'offer.no', 'offer.back', 'cm.offer']), id: R.pick([o.id, o.id, 'nobody', 7, undefined]), ok: 1 });
    if (o.st === 'open' ? R.p(0.35) : R.p(0.05)) return counter(X, o);
    if (o.st === 'yes' && R.p(0.75)) return send(CM, { type: 'cm.offer', id: o.id, ok: R.p(0.75) ? 1 : 0 });
    const r = send(me(o.z), { type: n < 80 ? 'offer.yes' : n < 88 ? 'offer.no' : 'offer.yes', id: o.id }); if (n >= 93) return send(me(o.a), { type: 'offer.back', id: o.id });
    if (r && r.ok && R.p(0.2)) { const y = S.of.find((q) => q.st === 'open'); if (y) return send(me(y.z), { type: 'offer.yes', id: y.id }); } return r;
  };
  const some = () => {   // one thing somebody does
    if (S.status !== 'done' ? R.p(0.22) : R.p(0.05)) return deals();
    const X = seen(), i = X.turn ? X.turn.i : 0, o = X.order, j = R.n(o.length), t = R.p(0.7) && X.turn ? X.turn.t : R.pick(T), u = X.u[X.u.length - 1], q = (X.nq[t] || { l: [] }).l, M = A.mine(X, t), z = S.status === 'done' && R.p(0.5) ? R.pick([68, 91, 91, 93]) : S.paused && R.p(0.3) ? 84 : R.n(100);
    if (S.status === 'done' && u && u.k === 'pick' && !u.cm && R.p(0.35)) {   // the last pick's team thinks again: at once, or around the ten minutes it has
      const till = (S.order[u.i].at || at) + 6e5; if (R.p(0.6)) at = Math.max(at, till + R.pick([-1500, -10, -4, -1, 0, 1, 5000])); return send(me(u.t), { type: 'undo', s: u.s });
    }
    if (S.status === 'setup' && R.p(0.4)) return R.p(0.5) ? send(CM, { type: 'cm.start' }) : send(CM, { type: 'cm.order', was: A.firsts(X), teams: R.p(0.1) ? T : R.p(0.15) ? A.firsts(X).map((x, k, L) => L[k >> 1]) : A.firsts(X).sort(() => R.n(3) - 1) });
    if (z < 30) return send(me(t), { type: 'pick', i: R.p(0.92) ? i : j, pid: somebody(X) });
    if (z < 36) {   // a team with a skipped pick and the one on the clock, the same player at the same moment; or the commissioner and the team
      const late = o.findIndex((x, k) => x.x === 1 && k !== i && !x.p), p = somebody(X), two = late >= 0 && R.p(0.7) ? [[me(o[i].t), { type: 'pick', i, pid: p }], [me(o[late].t), { type: 'pick', i: late, pid: p }]] : [[me(o[i].t), { type: 'pick', i, pid: p }], [CM, { type: 'cm.pick', i, pid: R.p(0.5) ? p : somebody(X) }]]; if (R.p(0.5)) two.reverse(); const a = send(...two[0]), b = send(...two[1]); if (a && b && a.ok) { races++; if (b.ok) fail('two at once, and both counted', two); } return;
    }
    if (z < 40) return send(me(t), Object.assign({ type: 'pick', i: R.p(0.85) ? i : j }, typed())); if (z < 43) return M.late.length ? send(me(t), { type: 'pick', i: M.late[0], pid: somebody(X) }) : send(CM, { type: 'cm.skip', i });
    if (z < 47) return send(CM, Object.assign({ type: 'cm.pick', i: R.p(0.6) ? i : j, was: R.p(0.6) ? o[j].p : undefined }, R.p(0.8) ? { pid: somebody(X) } : typed())); if (z < 50) return o[j].p ? send(CM, { type: 'cm.pick', i: j, was: R.p(0.9) ? o[j].p : 'c:p1', pid: somebody(X) }) : null;
    if (z < 53) return send(me(t), { type: 'skip', i: R.p(0.8) ? i : j }); if (z < 56) return send(CM, { type: 'cm.skip', i: R.p(0.7) ? i : j });
    if (z < 62) { const L = [j].concat(R.p(0.5) ? [R.n(o.length)] : []).concat(R.p(0.3) ? [i] : []); return send(CM, { type: 'cm.trade', picks: L.map((k) => [k, R.p(0.95) ? o[k].t : R.pick(T), R.p(0.97) ? R.pick(T) : 'Z']) }); }
    if (z < 65) return u ? send(me(R.p(0.7) && u.t ? u.t : t), { type: 'undo', s: u.s }) : send(me(t), { type: 'undo', s: 1 }); if (z < 69) return send(CM, { type: 'cm.undo', s: u ? R.p(0.9) ? u.s : R.pick(X.u).s : 3 });
    if (z < 83) return send(me(t), R.pick([() => ({ type: 'queue', op: 'add', pid: somebody(X) }), () => ({ type: 'queue', op: 'add', pid: somebody(X) }), () => ({ type: 'queue', op: 'add', pid: somebody(X) }), () => ({ type: 'queue', op: 'on', on: R.p(0.7) ? 1 : 0 }), () => ({ type: 'queue', op: 'move', pid: R.pick(q.length ? q : ['x']), to: R.n(q.length + 1) }), () => ({ type: 'queue', op: 'del', pid: R.pick(q.length ? q : ['x']) }), () => ({ type: 'queue', op: 'set', list: [somebody(X), somebody(X), somebody(X)] })])());
    if (z < 86) return send(CM, S.paused || R.p(0.1) ? { type: 'cm.resume' } : { type: 'cm.pause', why: R.p(0.5) ? 'dinner' : undefined });
    if (z < 89) { const P = {}; [() => { P.clock = R.pick([0, 10, 45, 7200, 3, -1, 1.5]); }, () => { P.onTime = R.pick(['say', 'skip', 'skip', 'x']); }, () => { P.ahead = R.p(0.7); }, () => { P.takeBack = R.p(0.7); }, () => { P.still = R.pick([0, 600, 5]); }, () => { P.tell = R.pick([0, 3600, 86400, 60]); }, () => { P.offerOk = R.p(0.5); }].forEach((f) => { if (R.p(0.3)) f(); }); return send(CM, { type: 'cm.settings', patch: P }); }
    if (z < 92) return send(CM, R.pick([{ type: 'cm.open', i: j }, { type: 'cm.clear', i: j, was: o[j].p }, { type: 'cm.clear', i: j, was: o[j].p }, { type: 'cm.gone', i: j }])); if (z < 93) return send(CM, { type: 'cm.pool', pool: latest(), held: { heldplayer: T[1] }, asof: '2027-07-09' });
    if (z < 94) return send(CM, { type: R.p(0.3) ? 'cm.end' : 'cm.reopen' }); if (z < 95) return send(R.p(0.8) ? me(t) : CM, { type: 'chat', text: R.pick(['hi', '  ', '\u202e', 'who is up?']) }); if (z < 96) return send(CM, { type: 'cm.order', was: A.firsts(X), teams: A.firsts(X).reverse() });
    if (z < 97) return send(R.pick([me(t), CM, { t: 'Z', c: 0 }, { t: null, c: 0 }]), R.pick([{ type: 'pick' }, { type: 'pick', i: '1', pid: [] }, { type: 'cm.trade', picks: [null] }, { type: 'cm.trade' }, { type: 'cm.order' }, { type: 'queue' }, { type: 'undo' }, { type: 'cm.pick', i: -1 }, { type: 'cm.pool' }, { type: '__proto__' }, { type: 'constructor' }, {}, { type: 7 }, { type: 'cm.settings' }, { type: 'cm.clear' }, { type: 'cm.start' }]));
    if (z < 98) {   // the server was away: with a clock the draft is paused at the last sure moment, without one only the history says so
      const from = at; at += 6e4 + R.n(1e7); const r = send(CM, { type: 'cm.pause', auto: 1, back: at, why: 'away' }); return r && !r.ok ? send(CM, { type: 'cm.away', auto: 1, from }) : r;
    }
    if (z < 99) { if (S.v % 3 === 0) saved.push({ S: cp(S), B: B.copy() }); return; }
    const K = saved.length ? R.pick(saved) : null; if (!K) return;   // a backup put back, as the server does it: paused, under a newer version
    const N = cp(K.S); at += 1000; if (N.status === 'live' && !N.paused) A.apply(N, { at, by: { c: 1 }, a: { type: 'cm.pause', why: 'Restored from a backup', auto: 1 } }); A.restored(N, at); B = K.B.copy(); if (N.status === 'live' && !B.paused) B.move(at, { c: 1 }, { type: 'cm.pause', auto: 1 }); B.now(at); B.restored(); N.v = Math.max(S.v, N.v) + 1; S = N; base = cp(S); rec = []; page = { log: cp(S.log), seq: S.seq }; old = []; agree('a backup put back');
  };
  for (let k = 0; k < STEPS && !wrong; k++) {
    at += R.p(0.6) ? R.n(4000) : R.p(0.8) ? R.n(6e4) : R.n(4 * 3600e3); last = null; some(); if (wrong) break;
    if (last && R.p(0.05)) { const b = S.v, w = J(S.order), x = last; send(x.by, x.a); twice++; if (x.ok && /pick|skip|undo|clear|open|gone|order/.test(x.a.type) && last.ok && J(S.order) !== w && S.v !== b) fail('the same move sent twice changed the board twice', x); }
    if (R.p(0.2)) { old.push(cp(S)); if (old.length > 6) old.shift(); } if (R.p(0.02)) { S = cp(S); }   // (a save and a reload)
  }
  if (!wrong && (J(page.log.map((e) => [e.s, e.u || 0])) !== J(S.log.map((e) => [e.s, e.u || 0])))) fail('a page that got the news line by line has another history');
  // it can always be finished
  if (!wrong) { if (S.status === 'setup') send(CM, { type: 'cm.start' }); if (S.paused) send(CM, { type: 'cm.resume' }); for (let k = 0; k < 400 && S.status === 'live' && !wrong; k++) { at += 1000; tick(); if (S.status !== 'live') break; const L = A.left(S); const r = L.length ? send({ t: S.turn.t, c: 0 }, { type: 'pick', i: S.turn.i, pid: L[0].id }) : send(CM, { type: 'cm.pick', i: S.turn.i, name: 'Last ' + 'abcdefghijklmnopqrstuvwxyz'[k % 26] + 'aa Man', g: 'F' });   // (as many on the list as picks, and one of them not available: whoever runs it types one in)
    if (r && !r.ok) fail('the draft can\'t be finished: ' + r.err); } if (!wrong && S.status !== 'done') fail('it isn\'t over'); }
  if (!wrong) {   // the records again, as the server plays them after a crash
    const X = cp(base); let Y = X; rec.forEach((x, i) => { if (i === rec.length >> 1) Y = cp(Y); if (x.tick) A.tick(Y, x.at); else A.apply(Y, cp(x)); }); if (J(Y) !== J(S)) fail('the records, played again, give another draft');
    const rows = A.typeRows(S).slice(1), made = S.order.filter((x) => x.p); if (rows.length !== made.length || new Set(rows.map((x) => x[3])).size !== made.length) fail('the list for Fantrax has ' + rows.length + ' of ' + made.length + ' picks, or somebody twice');
  }
  drafts++; if (wrong) { bad++; console.log('  ✗ seed ' + seed + ' (' + T.length + ' teams, ' + setup.order.length + ' picks): ' + wrong); if (V) console.log(rec.slice(-6).map((x) => '      ' + J(x)).join('\n')); }
}

const end = Date.now() + SECS * 1000; if (ONE) run(ONE); else for (let s = FROM; Date.now() < end && bad < 12; s++) run(s);
if (!ONE && !bad) {   // that all of it came up at all
  const quiet = 'pick skip undo queue chat cm.start cm.pick cm.clear cm.skip cm.open cm.gone cm.trade cm.order cm.undo cm.settings cm.pause cm.resume cm.away cm.end cm.reopen cm.pool offer offer.yes offer.no offer.back offer.counter cm.offer'.split(' ').filter((k) => !kinds[k]), never = Object.keys(Books.WHY).filter((k) => !reasons[k] && !/^(qplace|badpool|nolist|held|full|few|notempty|offers20|offer60)$/.test(k)); if (drafts > 100 && (quiet.length || never.length || races < drafts || twice < drafts || agreed < drafts || 4 * back < drafts || hush < 5 * drafts)) { bad++; console.log('  ✗ not everything was tried: ' + quiet.concat(never) + ', ' + races + ' races, ' + twice + ' moves sent twice'); }
}
if (V) console.log(kinds, reasons);
console.log((bad ? '✗ ' + bad + ' disagreements' : '✓ the room and the second set of books agree') + ': ' + drafts + ' random drafts, ' + moves + ' moves, ' + refused + ' refused, ' + races + ' times two at once, ' + twice + ' moves sent twice, ' + hush + ' moves about offers and ' + agreed + ' trades that came of one, ' + back + ' offers sent back changed'); process.exit(bad ? 1 : 0);
