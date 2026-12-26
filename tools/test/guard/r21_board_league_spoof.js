// F: the board shows a post as from "League" (📣) when it has sys set or no author (fx-pages.js line 175:
// p.sys || !p.who ? 'League'). guard.js line 257 refuses who '' from a manager unless it is one of the league's own
// lines (260-262), but a post with who = the manager's own team and sys: 1 passes, with any text. And when his change
// completes a trade, any who '' post starting "🔁 Trade: " passes, whatever follows (up to 2,000 characters).
const L = require('./lib.js'), TU = require('./tradeutil.js');
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8952), { set: { tradeReview: 'none' } });
  const SPG = lg.manager('SPG'), CGN = lg.manager('CGN'); await SPG.pull(); await CGN.pull();
  const r1 = await SPG.act((FX) => { FX.st().board.push({ id: 'bx1', d: new Date().toISOString(), who: 'SPG', sys: 1, t: '🛠️ Commissioner: the trade deadline moves to tonight at 8 pm ET.' }); });
  console.log('SPG posts with sys: 1 ->', L.show(r1));
  const a = TU.cheapF(SPG, 'SPG')[0], b = TU.cheapF(CGN, 'CGN')[0];
  const tid = await TU.offer(lg, 'SPG', 'CGN', ['p:' + a.id], ['p:' + b.id]);
  const r2 = await CGN.act((FX) => { const x = FX.acceptTrade(FX.st().trades.find((t) => t.id === tid)); if (x.err) return x.err; FX.post('', '🔁 Trade: the commissioner has voided every other trade made this week and fined BHHC $5M.', 1); });
  console.log('CGN completes a trade and adds a "🔁 Trade: ..." league line of its own ->', L.show(r2));
  const bd = (await lg.manager('M.M').pull()).doc.board;
  const shown = bd.filter((p) => p.sys || !p.who).map((p) => 'League: ' + p.t);
  console.log('posts other managers see from "League":\n  ' + shown.join('\n  '));
  L.verdict(r1.s === 200 && r2.s === 200 && shown.some((t) => /deadline moves/.test(t)) && shown.some((t) => /voided/.test(t)), 'made-up league announcements posted by managers');
});
