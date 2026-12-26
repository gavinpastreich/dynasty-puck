// An auction written down for the referee (tools/test/auction_referee.py): the start, every move sent (the refused ones too), and
// after each what our room answers in public: prices, leaders, clocks, money, spots, the most each team can bid, whose turn it is
// (m: a tick that changed something, so the server keeps it).
//   write(file, base, recs): base = the auction as it started (the server's base.json), recs = the moves in order ({at, by, a} or
//     {at, tick: 1}); played again here on the engine. One JSON line a move; the last line has the end and the results export.
//   node tools/test/auction_trace.js <data folder> <file>    the same from a server's folder (base.json and records.jsonl)
'use strict';
const fs = require('fs'), path = require('path');
const A = require(process.env.DPA_CORE || path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
const J = JSON.stringify, cp = (x) => JSON.parse(J(x));

// what anybody could read off the room at this moment
function answers(S) {
  const v = A.view(S, null), up = S.lots.map((l) => l.pid);
  return { status: v.status, paused: v.paused ? 1 : 0, turn: v.turn ? { t: v.order[v.turn.i], ends: v.turn.ends || 0 } : null, order: v.order, tok: v.tok, last: v.last ? v.last.end : null, lastAt: v.lastAt ? [v.lastAt.at, v.lastAt.end] : null,
    lots: v.lots.map((l) => ({ id: l.id, pid: l.pid, bid: l.bid, by: l.by, nomBy: l.nomBy, ends: l.ends, next: A.nextBid(S, l) })),
    teams: v.teams.map((x) => { const o = { t: x.t, budget: x.budget, spots: x.spots, won: x.won, paid: x.paid, leads: x.leads, lead: x.lead, money: x.money, left: x.spotsLeft, most: x.maxNow, on: up.map((p) => A.capFor(S, x.t, p)) };
      if (x.cap && S.settings.caps.length) o.rooms = S.settings.caps.map((c, k) => A.seasonRoom(S, x.t, k)); return o; }),
    done: v.done.map((d) => ({ id: d.id, pid: d.pid, by: d.by, bid: d.bid, pay: d.pay, term: d.term, at: d.soldAt, off: d.ret || d.void ? 1 : 0, now: A.holder(d) })) };
}
function write(file, base, recs) {
  const S = cp(base), out = [J({ base })]; let last = '';
  recs.forEach((r) => {
    if (r.reload) return;
    const x = cp(r), res = x.tick ? { ok: true, moved: !!A.tick(S, x.at) } : A.apply(S, x), a = J(answers(S));
    out.push('{"r":' + J(r) + ',"ok":' + (res.ok ? 1 : 0) + (res.err ? ',"err":' + J(res.err) : '') + (res.moved ? ',"m":1' : '') + (a === last ? '' : ',"s":' + a) + '}'); last = a;
  });
  out.push(J({ end: S, results: A.resultsCsv(S) }));
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, out.join('\n') + '\n');
}
module.exports = { write, answers };
if (require.main === module) {
  const [dir, out] = process.argv.slice(2);
  if (!dir || !out) { console.log('node tools/test/auction_trace.js <data folder> <file>'); process.exit(2); }
  write(out, JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8')), fs.readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
}
