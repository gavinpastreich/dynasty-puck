/* A second set of books for the draft room, kept by the tests beside the real rules (assets/js/draft-core.js) and written from the rules in
   docs/wip/DRAFT_ROOM.md, "The rules, exactly", not from that code: a list of places, a pile of copies for the way back, and for
   every move all the reasons there are to refuse it. Used by check_draft_random.js (thousands of random drafts), check_draft_days.js (a
   draft over days on the real server).

   const B = Books(setup, at); B.tick(at); B.move(at, {t, c}, a) -> { ok } or { why: [kinds of reasons] };
   B.differs(A, S) -> '' or what the engine's draft says otherwise; Books.WHY: what a refusal of each kind has to say */
'use strict';
const cp = (x) => JSON.parse(JSON.stringify(x));
const int = (x) => Number.isInteger(x);
const letters = (n) => String(n || '').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').normalize('NFKD').replace(/[^a-zA-Z]/g, '').toLowerCase();
const person = (p, y) => letters(p.n) === letters(y.n) && (!p.dob || !y.dob || p.dob === y.dob);   // one person, whatever the number
const QUEUE_WAIT = 3000, AFTER_PAUSE = 1000, AFTER_LAST = 10 * 60000, DAY = 86400;

// what each kind of refusal has to tell the person (the engine may give any reason that is true)
const WHY = {
  who: /Sign in as a team|Only the commissioner/, waiting: /hasn't started/, over: /is over/, noplace: /no such pick|can't be read/, made: /is in already|made already/, givenup: /given up/, notyours: /belongs to/, notyet: /isn't your turn yet: .* is on the clock/, paused: /is paused/,
  skipped: /is skipped already/, unknown: /isn't on the list any more/, gone: /went at \d+\.\d\d to /, halfname: /full name and choose the position/, onlist: /is on the list: pick from there/, held: / is on .* already$/, none: /nothing to take back/, since: /has (changed|happened) since|changed since/,
  notmine: /Only the commissioner/, toolate: /over for 10 minutes/, notrunning: /isn't running/, started: /started already/, twice: /paused already/, notpaused: /isn't paused/, noclock: /No clock is running/, notover: /isn't over/, full: /Every pick is made/, nobody: /Nobody was picked there/, notskipped: /isn't skipped/,
  twoteams: /two teams/, tick: /Tick at least one/, picksin: /Picks are in already/, once: /Every team has to be in the order once/, same: /is the order already|Nothing was changed/, badset: /time per pick is none|second message comes|after an hour to 14 days|run|Give the draft|year/, inq: /is in your queue already/, notinq: /isn't in your queue/,
  forbidden: /makes its own picks/, notempty: /isn't empty/, few: /fewer players/, nomove: /doesn't know that move/, empty: /Write something/, server: /says that itself|Nobody waited/, qplace: /no such place/, nolist: /No list|None of them/, badpool: /on the list twice|can't be read|No players/
};

function Books(setup, at) {
  const B = { phase: 'waiting', places: setup.order.map((x) => ({ round: x.r, from: x.f, owner: x.t, state: 'open', who: '' })), list: {}, names: {}, queues: {}, past: [], rule: Object.assign({ clock: 0, onTime: 'say', still: 3600, tell: (setup.settings || {}).clock ? 0 : DAY, ahead: true, takeBack: true }, setup.settings), held: Object.assign({}, setup.held), up: null, paused: false, away: false, byHand: false };
  setup.pool.forEach((p) => { B.list[p.id] = { n: p.n, dob: p.dob }; });
  const T = {}; setup.teams.forEach((x) => { T[x.t] = x.name; B.queues[x.t] = { list: [], auto: false, at: 0 }; });
  const lab = (i) => { const r = B.places[i].round; return r + '.' + String(B.places.slice(0, i + 1).filter((x) => x.round === r).length).padStart(2, '0'); };
  const takenAt = (id) => B.places.findIndex((x) => x.state === 'made' && x.who === id);
  const left = () => Object.keys(B.list).filter((id) => takenAt(id) < 0);
  const byName = (n) => Object.keys(B.list).filter((id) => letters(B.list[id].n) === letters(n));

  // who is up: the first place still open; when there is none, the first one that was skipped; when there is none either, nobody
  function whoIsUp() { if (B.phase !== 'running') return -1; let i = B.places.findIndex((x) => x.state === 'open'); if (i < 0) i = B.places.findIndex((x) => x.state === 'skipped'); return i; }
  // after a change: the same team at the same place keeps its time, anybody else starts anew; nobody left: the draft is over
  function turn(now) {
    if (B.phase !== 'running') { B.up = null; return; }
    const i = whoIsUp(); if (i < 0) { B.phase = 'over'; B.ends = (B.ends || 0) + 1; B.up = null; B.paused = false; B.away = false; B.byHand = false; return; }
    if (B.up && B.up.i === i && B.up.t === B.places[i].owner) return;
    B.up = { i, t: B.places[i].owner, since: now, came: now, lost: 0 }; B.away = false; time(now);
  }
  function time(now) { const u = B.up; if (!u) return; delete u.ends; delete u.rest; u.said = false; if (B.rule.clock) { if (B.paused) u.rest = B.rule.clock * 1000; else u.ends = now + B.rule.clock * 1000; } }
  // how long that team has been up: the pauses and the times the room was away don't count
  B.waited = (now) => (B.phase === 'running' && B.up ? Math.max(0, (B.paused ? B.stopped : now) - B.up.came - B.up.lost) : 0);
  const lose = (from, now) => { if (B.up) B.up.lost += Math.max(0, now - Math.max(from, B.up.came)); };
  let clock = at; const keep = (kind, who, more) => { B.past.push(Object.assign({ kind, who, at: clock, ends: B.ends || 0, places: cp(B.places), typed: '' }, more)); };
  const wasOver = () => ({ over: B.phase !== 'over' ? '' : B.byHand ? 'hand' : 'itself' });
  function take(i, id, p) {   // a player goes to a place: off every queue, a name that was typed in comes on the list
    if (p) { B.list[id] = p; B.past[B.past.length - 1].typed = id; }
    const x = B.places[i], q0 = {}; x.state = 'made'; x.who = id;
    Object.keys(B.queues).forEach((t) => { const L = B.queues[t].list, k = L.indexOf(id); if (k >= 0) { q0[t] = k; L.splice(k, 1); } }); Object.assign(B.past[B.past.length - 1], { from: q0, player: id });
  }

  // the clock's own moves: what happened by itself up to now (asked before every move, as the server does). At most one
  B.tick = (now) => { clock = now;
    if (B.phase !== 'running' || B.paused || !B.up) return false; const u = B.up, q = B.queues[u.t], x = B.places[u.i];
    if (B.rule.ahead && q.auto && q.list.length && now >= Math.max(u.since + QUEUE_WAIT, q.at + QUEUE_WAIT, (B.resumed || 0) + AFTER_PAUSE)) { keep('pick', u.t); take(u.i, q.list[0]); turn(now); return true; }
    if (!u.ends || now < u.ends) return false;
    if (B.rule.onTime === 'skip' && x.state === 'open') { keep('skip', ''); x.state = 'skipped'; turn(now); } else { delete u.ends; u.said = true; }
    return true;
  };

  // why a team (or the commissioner for it: t = null) can't pick at a place now
  function placeWhy(i, t, cm) {
    const w = []; if (B.phase === 'waiting') w.push('waiting'); if (B.phase === 'over') w.push('over'); const x = int(i) ? B.places[i] : null; if (!x) return w.concat('noplace');
    if (x.state === 'made') w.push('made'); if (x.state === 'given up') w.push('givenup'); if (cm) return w;
    if (x.owner !== t) w.push('notyours'); if (B.paused) w.push('paused'); if (B.phase === 'running' && whoIsUp() !== i && x.state !== 'skipped') w.push('notyet'); return w;
  }
  function player(a) {
    if (a.pid !== undefined && a.pid !== null) return typeof a.pid !== 'string' || !Object.prototype.hasOwnProperty.call(B.list, a.pid) ? { why: 'unknown' } : takenAt(a.pid) >= 0 ? { why: 'gone' } : { id: a.pid };
    const k = letters(a.name); if (typeof a.name !== 'string' || k.length < 3 || !/^[FDG]$/.test(a.g) || /[^\p{L}\p{M} .,'’-]/u.test(a.name)) return { why: 'halfname' };
    const same = byName(a.name); if (same.length) return { why: same.some((id) => takenAt(id) < 0) ? 'onlist' : 'gone', also: 'gone' };
    if (B.held[k]) return { why: 'held' }; return { id: 'x:' + k, p: { n: a.name.trim(), typed: true } };
  }

  B.move = (now, by, a) => { clock = now;
    const t = T[by.t] ? by.t : null, cm = !!by.c, w = [], no = () => ({ why: w }), yes = () => ({ ok: true });
    if (typeof a.type !== 'string') return { why: ['nomove'] };
    const team = /^(pick|skip|undo|queue|chat)$/.test(a.type); if (team ? !t && !(cm && a.type === 'chat') : !cm) return { why: ['who'] };
    const i = a.i, x = int(i) ? B.places[i] : null, L = B.past[B.past.length - 1];
    let p, q, ch;
    switch (a.type) {
      case 'pick': case 'cm.pick':
        if (a.type === 'cm.pick' && x && x.state === 'made' && B.phase !== 'waiting' && a.was === x.who) {   // another player at a pick that was made
          p = player(a); if (p.why) return { why: [p.why, p.also] }; keep('swap', ''); take(i, p.id, p.p); return yes();
        }
        w.push(...placeWhy(i, t, a.type === 'cm.pick')); p = player(a); if (p.why) w.push(p.why, p.also); if (w.length) return no();
        keep(a.type === 'pick' ? 'pick' : 'cm', t); take(i, p.id, p.p); turn(now); return yes();
      case 'skip': case 'cm.skip': w.push(...placeWhy(i, t, a.type === 'cm.skip')); if (x && x.state === 'skipped') w.push('skipped'); if (w.length) return no(); keep('skip', t); x.state = 'skipped'; turn(now); return yes();
      case 'undo': case 'cm.undo': {
        if (!L) return { why: ['none'] }; if (a.s !== L.s) w.push('since');
        if (a.type === 'undo') { if (L.kind !== 'pick' || L.who !== t || !B.rule.takeBack || B.phase === 'over' && B.byHand) w.push('notmine'); if (B.paused) w.push('paused'); if (B.phase === 'over' && !B.byHand && now - L.at >= AFTER_LAST) w.push('toolate'); }   // (nobody comes after the last pick: ten minutes)
        if (w.length) return no(); B.past.pop(); B.places = L.places; if (L.typed) { delete B.list[L.typed]; const y = (B.twin || {})[L.typed]; if (y && !B.list[y[0]]) B.list[y[0]] = y[1]; Object.values(B.queues).forEach((y) => { y.list = y.list.filter((k) => k !== L.typed); }); }
        // (somebody the list has dropped since, or has under a new number, back at a place)
        if (B.gone) B.places.forEach((y) => { if (y.state !== 'made' || B.list[y.who]) return; B.list[y.who] = B.gone[y.who]; Object.keys(B.list).forEach((k) => { if (k !== y.who && person(B.list[k], B.list[y.who])) delete B.list[k]; }); });
        const back = B.places.map((y) => (y.state === 'made' ? y.who : '')).filter(Boolean);
        if (/^(pick|cm|swap)$/.test(L.kind) && B.list[L.player]) Object.keys(L.from || {}).forEach((k) => { const y = B.queues[k].list; if (y.indexOf(L.player) < 0) y.splice(Math.min(L.from[k], y.length), 0, L.player); });
        Object.values(B.queues).forEach((y) => { y.list = y.list.filter((k) => back.indexOf(k) < 0 && B.list[k]); });
        if (B.phase === 'over' && B.ends > L.ends) { B.phase = 'running'; B.byHand = false; } if (L.over) { B.phase = 'over'; B.byHand = L.over === 'hand'; B.up = null; B.paused = false; B.away = false; } turn(now);   // (a change made after the end leaves it over, also one that had opened it again)
        // (the queue would take the same one again by itself: it is switched off)
        if (/^(pick|cm)$/.test(L.kind) && B.up) B.queues[B.up.t].auto = false;
        return yes();
      }
      case 'queue': {
        q = B.queues[t]; ch = false; const free = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(B.list, id) && takenAt(id) < 0, k = q.list.indexOf(a.pid);
        if (a.op === 'add') { if (!free(a.pid)) w.push('unknown'); if (k >= 0) w.push('inq'); if (w.length) return no(); q.list.push(a.pid); ch = true; }
        else if (a.op === 'del') { if (k < 0) return { why: ['notinq'] }; q.list.splice(k, 1); ch = true; }
        else if (a.op === 'move') { if (k < 0) w.push('notinq'); if (!int(a.to) || a.to < 0 || a.to >= q.list.length) w.push('qplace'); if (w.length) return no(); q.list.splice(k, 1); q.list.splice(a.to, 0, a.pid); ch = true; }
        else if (a.op === 'on') { if (a.on && !B.rule.ahead) return { why: ['forbidden'] }; q.auto = !!a.on; ch = true; }
        else if (a.op === 'set') { if (q.list.length) w.push('notempty'); const l = Array.isArray(a.list) ? a.list.filter((y, n) => free(y) && a.list.indexOf(y) === n).slice(0, 200) : []; if (!l.length) w.push('nolist'); if (w.length) return no(); q.list = l; ch = true; }
        else return { why: ['nomove'] };
        if (ch) q.at = now; return yes();   // (a queue that is being changed waits its three seconds again)
      }
      case 'chat': return typeof a.text === 'string' && a.text.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').trim() ? yes() : { why: ['empty'] };
      case 'cm.start': if (B.phase !== 'waiting') return { why: ['started'] }; B.phase = 'running'; turn(now); return yes();
      case 'cm.clear': if (!x || x.state !== 'made') return { why: ['nobody'] }; if (a.was !== x.who) return { why: ['since'] }; keep('clear', '', wasOver()); x.state = 'skipped'; x.who = ''; if (B.phase === 'over') { B.phase = 'running'; B.byHand = false; } turn(now); return yes();
      case 'cm.open': if (!x || !/skipped|given up/.test(x.state)) return { why: ['notskipped'] }; keep('open', '', wasOver()); if (B.phase === 'over') { B.phase = 'running'; B.byHand = false; } x.state = 'open'; turn(now); return yes();
      case 'cm.gone': if (B.phase === 'over') w.push('over'); if (!x) w.push('noplace', 'made'); else if (x.state === 'made' || x.state === 'given up') w.push('made', 'givenup'); if (w.length) return no(); keep('gone', ''); x.state = 'given up'; turn(now); return yes();
      case 'cm.trade': {
        const P = a.picks; if (B.phase === 'over') w.push('over'); if (!Array.isArray(P) || !P.length || P.length > 60) return { why: w.concat('tick') };
        const seen = new Set(); P.forEach((y) => { const z = Array.isArray(y) && int(y[0]) ? B.places[y[0]] : null; if (!z || seen.has(y[0])) { w.push('noplace'); return; } seen.add(y[0]); if (z.state === 'made' || z.state === 'given up') w.push('made'); if (z.owner !== y[1]) w.push('notyours'); if (!T[y[2]] || y[2] === y[1]) w.push('twoteams'); });
        if (w.length) return no(); keep('trade', ''); P.forEach((y) => { B.places[y[0]].owner = y[2]; }); turn(now); return yes();
      }
      case 'cm.order': {
        const F = B.places.filter((y) => y.round === B.places[0].round).map((y) => y.from), N = a.teams; if (B.places.some((y) => y.state === 'made')) w.push('picksin'); if (B.phase === 'over') w.push('over'); if (!Array.isArray(a.was) || a.was.join() !== F.join()) w.push('since');
        if (!Array.isArray(N) || N.slice().sort().join() !== F.slice().sort().join()) w.push('once'); else if (N.join() === F.join()) w.push('same'); if (w.length) return no();
        B.past = []; keep('order', ''); const R = [...new Set(B.places.map((y) => y.round))]; B.places = [].concat(...R.map((r) => N.map((f) => B.places.find((y) => y.round === r && y.from === f)).filter(Boolean))); B.up = null; turn(now); return yes();
      }
      case 'cm.settings': {
        const P = a.patch || {}, N = {}; for (const k of ['clock', 'onTime', 'still', 'tell', 'ahead', 'takeBack']) if (k in P) N[k] = k === 'ahead' || k === 'takeBack' ? !!P[k] : P[k];
        if ('clock' in N && N.clock !== 0 && !(int(N.clock) && N.clock >= 10 && N.clock <= 14 * 86400) || 'still' in N && N.still !== 0 && !(int(N.still) && N.still >= 60 && N.still <= 14 * 86400) || 'tell' in N && N.tell !== 0 && !(int(N.tell) && N.tell >= 3600 && N.tell <= 14 * DAY) || 'onTime' in N && !/^(say|skip)$/.test(N.onTime)) return { why: ['badset'] };
        if ('clock' in N && !('tell' in N) && !N.clock !== !B.rule.clock) N.tell = N.clock ? 0 : DAY;   // (a time per pick switched on or off)
        const D = Object.keys(N).filter((k) => N[k] !== B.rule[k]); if (!D.length) return { why: ['same'] }; Object.assign(B.rule, N); if (D.indexOf('clock') >= 0) time(now); return yes();   // (another time per pick: the team that is up starts it anew)
      }
      case 'cm.pause': if (B.phase !== 'running') w.push('notrunning'); if (B.paused) w.push('twice'); if (a.auto && a.back !== undefined && !(B.up && B.up.ends)) w.push('noclock'); if (w.length) return no(); B.paused = true; B.stopped = now; if (B.up && B.up.ends) { B.up.rest = Math.max(0, B.up.ends - now); delete B.up.ends; } return yes();
      case 'cm.resume': if (!B.paused) return { why: ['notpaused'] }; lose(B.stopped, now); B.paused = false; B.resumed = now; if (B.up && B.up.rest !== undefined) { B.up.ends = now + Math.max(B.up.rest, int(a.minSecs) ? a.minSecs * 1000 : 0); delete B.up.rest; } return yes();
      case 'cm.away': if (!a.auto || !int(a.from) || a.from >= now || B.phase !== 'running' || B.paused) return { why: ['server'] }; lose(a.from, now); B.away = true; return yes();
      case 'cm.end': if (B.phase !== 'running') return { why: ['notrunning'] }; B.phase = 'over'; B.ends = (B.ends || 0) + 1; B.byHand = true; B.up = null; B.paused = false; B.away = false; return yes();
      case 'cm.reopen': if (B.phase !== 'over') return { why: ['notover'] }; if (B.places.every((y) => y.state === 'made' || y.state === 'given up')) return { why: ['full'] }; B.phase = 'running'; B.byHand = false; turn(now); return yes();
      case 'cm.pool': {   // a newer list: whoever was picked or typed in stays, and one person is never on it twice, whatever the ids are
        const N = {}, was = B.list, moved = {}; if (!Array.isArray(a.pool) || new Set(a.pool.map((y) => y.id)).size !== a.pool.length) return { why: ['badpool'] };
        a.pool.forEach((y) => { N[y.id] = { n: y.n, dob: y.dob }; });
        const stay = Object.keys(was).filter((id) => takenAt(id) >= 0 || was[id].typed && !Object.keys(N).some((k) => person(was[id], N[k])));
        const twin = {}; stay.forEach((id) => { Object.keys(N).forEach((k) => { if (k !== id && person(was[id], N[k])) { twin[id] = [k, N[k]]; delete N[k]; } }); if (!N[id]) N[id] = was[id]; });
        if (Object.keys(N).length < B.places.length) return { why: ['few'] }; B.twin = twin;
        Object.keys(was).forEach((id) => { if (!N[id]) { const k = Object.keys(N).find((y) => !was[y] && person(was[id], N[y])); if (k) moved[id] = k; } });
        B.gone = Object.assign(B.gone || {}, was); B.list = N; B.held = Object.assign({}, a.held);
        Object.values(B.queues).forEach((y) => { y.list = y.list.map((id) => moved[id] || id).filter((id, k, l) => N[id] && l.indexOf(id) === k); }); return yes();
      }
      default: return { why: ['nomove'] };
    }
  };
  // the line in the history a change got: the way back names it
  B.named = (s) => { const L = B.past[B.past.length - 1]; if (L && L.s === undefined) L.s = s; };
  // how many picks come before place i, as a person counts them on the board: those still to be made in turn
  B.before = (i) => { const u = whoIsUp(); return B.places.filter((x, k) => k >= Math.max(0, u) && k < i && x.state === 'open' || k === u && x.state === 'skipped' && k < i).length; };
  Object.assign(B, { whoIsUp, left, lab, name: (t) => T[t], letters, copy: () => { const C = Books(setup, at); ['phase', 'places', 'list', 'queues', 'past', 'rule', 'held', 'up', 'paused', 'away', 'byHand', 'ends', 'gone', 'twin', 'resumed', 'stopped'].forEach((k) => { C[k] = B[k] === undefined ? undefined : cp(B[k]); }); return C; } });

  // the engine's draft (or a view of it, with its pool and one team's queue) against these books
  B.differs = (A, S, V, now) => {
    const st = { setup: 'waiting', live: 'running', done: 'over' }[S.status], u = B.up; if (st !== B.phase) return 'it is ' + S.status + ', the books say ' + B.phase; if (!!S.paused !== B.paused) return 'paused: ' + !!S.paused;
    if (!S.turn !== !u || u && (S.turn.i !== u.i || S.turn.t !== u.t)) return 'up is ' + JSON.stringify(S.turn) + ', the books say ' + JSON.stringify(u);
    if (u && ((S.turn.ends || 0) !== (u.ends || 0) || (S.turn.left === undefined ? -1 : S.turn.left) !== (u.rest === undefined ? -1 : u.rest) || !!S.turn.up !== !!u.said)) return 'the clock says ' + JSON.stringify(S.turn) + ', the books ' + JSON.stringify(u);
    if (now && A.waited(S, now) !== B.waited(now)) return 'the team that is up has waited ' + A.waited(S, now) + ', the books say ' + B.waited(now); if (now && A.tellSecs(S) !== B.rule.tell) return 'the commissioner hears of it after ' + A.tellSecs(S) + ', the books say ' + B.rule.tell;
    if (S.order.length !== B.places.length) return 'another number of picks'; if (!!S.away !== B.away) return 'away: ' + !!S.away;
    for (let i = 0; i < B.places.length; i++) { const x = S.order[i], y = B.places[i], z = x.p ? 'made' : x.x === 1 ? 'skipped' : x.x === 2 ? 'given up' : 'open'; if (x.r !== y.round || x.f !== y.from || x.t !== y.owner || z !== y.state || (x.p || '') !== y.who || A.lab(S, i) !== lab(i) || x.p && x.n !== S.pool[x.p].n) return 'pick ' + lab(i) + ' is ' + JSON.stringify(x) + ', the books say ' + JSON.stringify(y); }
    const l = A.left(S).map((p) => p.id).sort().join(), m = left().sort().join(); if (l !== m) return 'left: ' + l.split(',').filter((k) => m.split(',').indexOf(k) < 0) + ' too many, ' + m.split(',').filter((k) => l.split(',').indexOf(k) < 0) + ' missing';
    for (const t of V || Object.keys(T)) {
      const v = A.view(S, t), q = B.queues[t]; if (v.my.l.join() !== q.list.join() || !!v.my.on !== q.auto) return 'the queue of ' + t + ' is ' + v.my.l + ' (' + v.my.on + '), the books say ' + q.list + ' (' + q.auto + ')';
      const M = A.mine(S, t), of = (f) => B.places.map((x, i) => (x.owner === t && f(x, i) ? i : -1)).filter((i) => i >= 0), on = whoIsUp();
      if (M.on !== (on >= 0 && B.places[on].owner === t ? on : -1) || M.late.join() !== of((x, i) => x.state === 'skipped' && i !== on).join() || M.next.join() !== of((x, i) => x.state === 'open' && i !== on).join() || M.made.join() !== of((x) => x.state === 'made').join()) return 'the picks of ' + t + ': ' + JSON.stringify(M);
      if (B.phase === 'running' && M.next.length && A.until(S, M.next[0]) !== B.before(M.next[0])) return A.until(S, M.next[0]) + ' picks until ' + t + ' is up at ' + lab(M.next[0]) + ', the books count ' + B.before(M.next[0]);
    }
    const u2 = S.u ? S.u[S.u.length - 1] : S.last, L = B.past[B.past.length - 1]; if ((u2 ? u2.s : 0) !== (L ? L.s : 0)) return 'the change to take back is ' + (u2 && u2.s) + ', the books say ' + (L && L.s);
    return '';
  };
  return B;
}
Books.WHY = WHY; Books.letters = letters;
module.exports = Books;
