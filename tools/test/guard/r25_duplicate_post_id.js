// F: guard.js indexes board posts by id, the last one winning (line 223). A post placed before an existing post with the
// same id is never checked: a manager slips in a pinned "Commissioner" announcement (cm: 1, ann: 1), which guard.js
// lines 264-265 refuse for a normal new post. The board pins the newest three cm+ann posts at the top (fx-pages.js line 179).
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8957));
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN');
  await CGN.act((FX) => { FX.post('CGN', 'Anyone selling a goalie?'); });
  const ctl = await SPG.act((FX) => { FX.post('ROO', 'x'); Object.assign(FX.st().board[FX.st().board.length - 1], { cm: 1, ann: 1, by: 'ROO' }); });
  console.log('control: SPG posts a pinned commissioner announcement normally ->', L.show(ctl));
  const target = (await SPG.pull()).doc.board.find((p) => p.id);
  const r = await SPG.act((FX) => { FX.st().board.unshift({ id: target.id, d: new Date().toISOString(), who: 'ROO', by: 'ROO', cm: 1, ann: 1, sys: 0, t: 'Effective now: SPG wins every tiebreaker this season. The trade deadline is tonight.' }); });
  console.log('SPG puts the same post first in the list, reusing the id of an existing post (' + target.id + ') ->', L.show(r));
  const bd = (await lg.manager('M.M').pull()).doc.board, pinned = bd.filter((p) => p.cm && p.ann);
  console.log('pinned announcements other managers see:', JSON.stringify(pinned.map((p) => ({ who: p.who, t: p.t }))));
  L.verdict(ctl.s === 403 && r.s === 200 && pinned.some((p) => /tiebreaker/.test(p.t)), 'a fake pinned commissioner announcement on the board');
});
