// F: some parts of the league document have no size limit. The "personal" keys (watch, seen, n, msgN) are skipped by the
// guard entirely (guard.js lines 23, 39), yet the server stores and serves them like the rest; a reaction is a list
// of team names and guard.js line 241 only checks that the teams added are the manager's own (the same name many times
// passes, and the board shows the list's length as the count). One change can add megabytes; the server keeps the last
// 2,000 changes in memory (server.js KEEP) and sends the whole league to every app.
const L = require('./lib.js'), fs = require('fs');
const rss = (pid) => +((fs.readFileSync('/proc/' + pid + '/status', 'utf8').match(/VmRSS:\s+(\d+)/) || [])[1] || 0) / 1024;
L.main(async () => {
  const lg = await L.league(+(process.argv[2] || 8954));
  const SPG = lg.manager('SPG'), MM = lg.manager('M.M');
  const size0 = JSON.stringify((await MM.pull()).doc).length, m0 = rss(lg.S.p.pid);
  const big = 'x'.repeat(6e6);
  let ok = 0;
  for (let i = 0; i < 4; i++) { const r = await SPG.raw([{ o: 'set', p: ['watch'], v: { ['w' + i]: big } }]); if (r.s === 200) ok++; }
  const size1 = JSON.stringify((await MM.pull()).doc).length, m1 = rss(lg.S.p.pid);
  console.log('SPG writes 6 MB into "watch" 4 times: ' + ok + ' saved; the league M.M downloads: ' + (size0 / 1e6).toFixed(2) + ' MB -> ' + (size1 / 1e6).toFixed(2) + ' MB; server memory ' + m0.toFixed(0) + ' -> ' + m1.toFixed(0) + ' MB');
  await MM.act((FX) => { FX.post('M.M', 'Trade deadline thoughts?'); });
  const r2 = await SPG.act((FX) => { const p = FX.st().board[FX.st().board.length - 1]; p.rx = { '👍': Array(5000).fill('SPG') }; });
  const post = (await MM.pull()).doc.board.slice(-1)[0];
  console.log('SPG reacts 👍 5,000 times to M.M\'s post ->', L.show(r2), '; count shown:', ((post.rx || {})['👍'] || []).length);
  L.verdict(ok === 4 && size1 > size0 + 5e6 && r2.s === 200 && post.rx['👍'].length === 5000, 'megabytes stored and served to every app from one manager; one team\'s reaction counted 5,000 times');
});
