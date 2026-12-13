// F: the message board keeps its newest 300 posts; guard.js line 226 lets the oldest go whenever the board is at 300
// after the change, and nothing limits how many posts one change adds. A manager posts 300 one-character messages in one
// change: every earlier post is gone, the commissioner's pinned announcements and league votes included.
const L = require('./lib.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8957));
  const SPG = lg.manager('SPG'), ROO = lg.manager('ROO'), CGN = lg.manager('CGN');
  let r = await ROO.act((FX) => { FX.post('ROO', 'The auction is Saturday at 8 pm.'); Object.assign(FX.st().board[FX.st().board.length - 1], { cm: 1, ann: 1, by: 'ROO' }); });
  r = await CGN.act((FX) => { FX.post('CGN', 'Looking for a goalie'); });
  const before = (await ROO.pull()).doc.board.slice();
  console.log('board before:', before.length, 'posts, pinned:', before.filter((p) => p.ann).length);
  r = await SPG.act((FX) => { for (let i = 0; i < 300; i++) FX.post('SPG', '.'); });
  console.log('SPG posts 300 times in one change ->', L.show(r));
  const after = (await ROO.pull()).doc.board;
  const left = before.filter((p) => after.some((x) => x.id === p.id)).length;
  console.log('board after:', after.length, 'posts;', left, 'of the', before.length, 'earlier posts left; pinned:', after.filter((p) => p.ann).length);
  L.verdict(r.s === 200 && left === 0 && !after.some((p) => p.ann), 'every post erased, the commissioner\'s pinned announcement included');
});
