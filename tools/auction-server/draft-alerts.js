'use strict';
/* What the draft room tells a team with the room closed. How it gets there (notifications, email with a code, quiet hours, a stop
   between a pick and its message) is alerts.js, the auction's; this file only says what and when, and alerts.js asks it (o.kit).

     turn   the team is on the clock; and when that ends without it: skipped, its queue or the commissioner picked for it, the
            commissioner changed its pick or took it back
     still  once more when it is still its turn a while later (settings.still, an hour; the commissioner changes it or switches it
            off). Once for each turn; the time counts from the turn's start, or from the end of a pause
     gone   another team took somebody in its queue. Off until the team switches it on
     offer  another team offers it a trade of picks, and what came of an offer: a yes or a no, taken back, over by itself (why), entered or
            refused by the commissioner. To the two teams alone, and not to the one that did it itself
     deal   the commissioner's only: two teams agreed on a trade, and it waits for them
     idle   the commissioner's only (their own devices and address, CM): a team has been up for a day (settings.tell; pauses and
            outages don't count) and hasn't picked. Once for each turn

   Everything about one pick has one key, so on a phone the newer message takes the older one's place: "Your turn" doesn't stay there
   after the queue has picked. A turn its queue is about to take (a few seconds later) isn't announced: the pick is. */
const T0 = require(require('path').join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));   // (quiet hours are the auction's: asleep, hhmm)

module.exports = (h) => {
  const A = h.A, S = h.S;
  const KINDS = { turn: 'Your turn to pick, and a pick made, skipped or changed for you', still: 'Once more if it\'s still your turn', gone: 'Another team takes somebody in your queue', offer: 'A trade offer, and what came of yours', idle: 'A team is still up', deal: 'Two teams agreed on a trade, and it waits for you' };
  const DEF = { turn: true, still: true, gone: false, offer: true, idle: true, deal: true };
  const runId = (X) => X.id + '.' + X.created + '.' + (X.rid || 0), turnKey = (X) => runId(X) + ':' + X.turn.i + ':' + X.turn.t, idleKey = (X) => turnKey(X) + ':' + A.since(X);
  const on = (X, i, t) => X.status === 'live' && !X.paused && !!X.turn && X.turn.i === i && X.turn.t === t;
  const nth = (n) => (n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : n + 'th') + ' in your queue';

  function snap(X) { return { id: X.id, v: X.v, seq: X.seq, status: X.status, paused: !!X.paused, turn: X.turn ? X.turn.i + ':' + X.turn.t : '', ov: X.ov || 0, of: Object.fromEntries((X.of || []).map((y) => [y.id, stage(y)])) }; }
  // ---- offers of picks between two teams: how far one is, and what that means to each of them
  const stage = (y) => y.st + (y.un ? '-' : '');
  // what t gives and gets, in one breath ("your 1.05 for 2.03 and 3.03")
  const swap = (y, t) => { const [g, w] = t === y.a ? [y.g, y.w] : [y.w, y.g]; return g.length && w.length ? 'your ' + A.picksTxt(g) + ' for ' + A.picksTxt(w) : g.length ? 'your ' + A.picksTxt(g) + ', for no pick' : A.picksTxt(w) + ', for no pick of yours'; };
  function offerText(X, y, t) {
    const o = A.offers(X, t).find((z) => z.id === y.id) || y, other = A.name(X, t === y.a ? y.z : y.a), what = swap(y, t);
    if (y.un) return 'The commissioner took your trade with ' + other + ' back: ' + what;
    if (y.st === 'open') return other + ' offers you a trade: ' + what + '. Say yes or no in the draft room';
    if (y.st === 'yes') return other + ' said yes: ' + what + '. It waits for the commissioner now';
    if (y.st === 'no') return other + ' said no to your offer: ' + what;
    if (y.st === 'back') return other + ' took the offer back: ' + what;
    if (y.st === 'cmno') return 'The commissioner said no to your trade with ' + other + ': ' + what;
    if (y.st === 'done') return 'Your trade with ' + other + ' is made: ' + what;
    return 'The offer between you and ' + other + ' is over (' + what + '): ' + A.offerWhy(o);
  }
  const dealText = (X, y) => A.name(X, y.a) + ' and ' + A.name(X, y.z) + ' agreed on a trade: ' + [[y.g, y.z], [y.w, y.a]].filter((z) => z[0].length).map((z) => A.picksTxt(z[0]) + ' to ' + A.name(X, z[1])).join(', ') + '. Enter it in the draft room, or say no';
  // a turn as it stands when the message goes out
  function turnText(X, i, still, back) {
    const o = X.order[i], T = X.turn, q = X.nq[o.t], first = q && q.l.length ? X.pool[q.l[0]] : null;
    return (still ? 'Still your turn since ' + h.when(T.at) + ': pick ' : back ? 'Your turn again, the commissioner took back ' + back + ': pick ' : 'Your turn: pick ') + A.lab(X, i) + (T.ends ? ', by ' + h.when(T.ends) : T.up ? ', and the time is up' : '') + (o.x === 1 ? ' (skipped before, still yours)' : '') + (first ? '. First in your queue: ' + first.n : q && q.on ? '. Your queue is empty, so it can\'t pick for you' : '');
  }
  const goneText = (X, pid, n) => { const i = A.gone(X)[pid]; return X.order[i].n + ', ' + nth(n) + ', went to ' + A.name(X, X.order[i].t) + ' at ' + A.lab(X, i); };
  const turnItem = (X, i, still, back) => ({ k: 'pick:' + i, form: still ? 'still' : 'turn', i, back, ic: '🎯', t: turnText(X, i, still, back) });

  // to the commissioner, in the league's time. A pick that was skipped before can't be skipped again
  function idleText(X, i) {
    const o = X.order[i]; return A.name(X, o.t) + ' has been up for pick ' + A.lab(X, i) + ' since ' + h.when(A.since(X)) + (X.paused ? ' (the draft is paused now)' : '') + ': pick for them, or ' + (o.x === 1 ? 'give the pick up' : 'skip');
  }
  // what the change from P (the last look) to now means for whom: [[team, kind, alert], ...]
  function events(P, cur, X) {
    const ev = [], put = (t, kind, it) => ev.push([t, kind, it]), back = {};
    for (const e of A.logAfter(X, P.seq, 5000)) {
      if (e.u) continue;
      const o = X.order[e.i], own = (form, ic, t) => put(e.t, 'turn', { k: 'pick:' + e.i, form, i: e.i, p: e.p, ic, t });
      if (e.k === 'pick' && e.q) own('made', '📋', 'Your queue picked for you at ' + e.l + ': ' + e.n);
      else if (e.k === 'pick' && e.cm) own('made', '✍️', 'The commissioner entered your pick ' + e.l + ': ' + e.n);
      else if (e.k === 'swap') own('made', '✍️', 'The commissioner changed your pick ' + e.l + ': ' + e.n + ' instead of ' + e.o);
      else if (e.k === 'skip' && (e.auto || e.cm) && o && o.x === 1) own('skip', '⏭️', (e.auto ? 'Your time ran out at ' : 'The commissioner skipped you at ') + e.l + '. The pick is still yours: make it whenever you like');
      else if (e.k === 'clear' && o && !o.p) own('open', '↩️', 'The commissioner took your pick ' + e.l + ' (' + e.n + ') off the board. It is yours to make again, whenever you like');
      else if (e.k === 'undo' && e.cm) {   // a pick the commissioner took back: on the clock again (said below), or a place that was skipped
        const w = X.log.find((y) => y.s === (e.us || [])[0]), y = w && X.order[w.i];
        if (w && y && w.k === 'pick' && !y.p) { if (X.turn && X.turn.i === w.i) back[w.i] = w.n; else put(y.t, 'turn', { k: 'pick:' + w.i, form: 'open', i: w.i, ic: '↩️', t: 'The commissioner took your pick ' + w.l + ' (' + w.n + ') back. It is yours to make again' }); }
        else if (w && y && (w.k === 'swap' || w.k === 'clear') && y.p) put(y.t, 'turn', { k: 'pick:' + w.i, form: 'made', i: w.i, p: y.p, ic: '✍️', t: 'The commissioner changed your pick ' + w.l + ' back: it is ' + y.n + ' again' });
      }
      // in whose queue the player was: the change's way back has the place each queue had them at
      if (e.k === 'pick' || e.k === 'swap') {
        const u = X.u.find((y) => y.s === e.s), q = (u && u.q0) || {};
        Object.keys(q).forEach((t) => { if (t !== e.t) put(t, 'gone', { k: 'gone:' + e.p, form: 'gone', p: e.p, n: q[t] + 1, ic: '📋', t: goneText(X, e.p, q[t] + 1) }); });
      }
    }
    // (one that came and went between two looks: only what is left to say. The room shows what somebody did, so it isn't told them)
    (X.of || []).forEach((y) => {
      const st = stage(y), was = (P.of || {})[y.id]; if (st === was) return;
      [y.a, y.z].forEach((t) => { if (st === 'open' || st === 'yes' ? t === (st === 'open' ? y.z : y.a) : y.un || y.by !== t) put(t, 'offer', { k: 'offer:' + y.id, form: 'offer', of: y.id, st, ic: '🤝', t: offerText(X, y, t) }); });
      if (st === 'yes') put(h.CM, 'deal', { k: 'offer:' + y.id, form: 'offer', of: y.id, st, ic: '🤝', t: dealText(X, y) });
    });
    // on the clock: a new place, or the draft goes on after a pause. Not when the team did it itself (it took its own pick back), nor
    // when its queue picks in a moment
    if (cur.turn !== P.turn && h.D.still) { delete h.D.still; h.save(); }
    if (cur.turn && !cur.paused && (cur.turn !== P.turn || P.paused)) {
      const T = X.turn, q = X.nq[T.t], last = X.log[X.log.length - 1];
      if (!(X.settings.ahead && q && q.on && q.l.length) && !(last.k === 'undo' && last.t === T.t)) put(T.t, 'turn', turnItem(X, T.i, 0, back[T.i]));
    }
    return ev;
  }
  // an alert as it is when it goes out (an email waits for its batch, quiet hours for their end): null, there is nothing to say any more
  function fresh(t, it, X) {
    if (it.form === 'offer') { const y = (X.of || []).find((z) => z.id === it.of); return y && stage(y) === it.st ? it : null; }   // (answered, or over, before it went out: that has a message of its own)
    const o = X.order[it.i];
    if (it.form === 'idle') return X.status === 'live' && X.turn && it.of === idleKey(X) && A.tellSecs(X) ? Object.assign({}, it, { t: idleText(X, it.i) }) : null;
    if (it.form === 'turn' || it.form === 'still') return on(X, it.i, t) ? Object.assign({}, it, { t: turnText(X, it.i, it.form === 'still', it.back) }) : null;
    if (it.form === 'made') return o && o.p === it.p ? it : null;
    if (it.form === 'skip' || it.form === 'open') return o && !o.p && o.x === 1 && o.t === t ? it : null;
    if (it.form === 'gone') { const g = X.order[A.gone(X)[it.p]]; return !g || g.t === t ? null : Object.assign({}, it, { t: goneText(X, it.p, it.n) }); }   // (free again, or the team has them itself by now)
    return it;
  }
  // the second message. h.D.still: the turn it went out for, kept, so a restart doesn't say it twice. (h.D.idle: the same for the commissioner)
  function minute() {
    const X = S(); if (!X || X.status !== 'live' || X.paused || !X.turn) return;
    if (A.silent(X, Date.now()) && h.D.idle !== idleKey(X) && h.gets(h.CM, 'idle')) { const i = X.turn.i; h.D.idle = idleKey(X); h.save(); h.deliver(h.CM, 'idle', { k: 'idle', form: 'idle', i, of: idleKey(X), ic: '⏳', t: idleText(X, i) }); }
    if (!X.settings.still) return;
    const T = X.turn, k = turnKey(X); if (Date.now() - T.at < X.settings.still * 1000 || h.D.still === k) return;
    h.D.still = k; h.save(); h.deliver(T.t, 'still', turnItem(X, T.i, 1));
  }
  // the choices a team has in this draft, in its words; the commissioner has their own
  function offered(r, t) {
    const s = (S() || {}).settings || {}, y = S() ? A.tellSecs(S()) : 0;
    if (t === h.CM) return Object.assign(y ? { idle: typeof r.idle === 'string' ? r.idle + ' after ' + A.secsTxt(y) : r.idle } : {}, S() && A.offerOk(S()) ? { deal: r.deal } : {});
    delete r.idle; delete r.deal;
    if (!s.still) delete r.still; else if (typeof r.still === 'string') r.still += ' after ' + A.secsTxt(s.still);
    return r;
  }
  return { KINDS, DEF, ORDER: ['turn', 'still', 'offer', 'deal', 'gone', 'idle'], url: '#/draft-room', snap, events, fresh, minute, offered, asleep: T0.asleep, hhmm: T0.hhmm };
};
