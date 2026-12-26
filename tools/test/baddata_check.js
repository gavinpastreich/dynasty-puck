// Data files that go wrong: missing, cut off half way, empty, a day old, or with a part gone. Every page must still open,
// say in words what is missing or old, and never show NaN, "undefined" or a page error. The files are only changed in the
// memory of a small local web server (tools/test/day_kit.js); nothing on disk is touched.
//   node tools/test/baddata_check.js               every part, about 2 minutes
//   node tools/test/baddata_check.js files         one part (about 40 s each): files, own, shape, feeds
//   node tools/test/baddata_check.js shape --all   the same on every page of the menu instead of the pages that matter (slow)
// Needs Playwright (NODE_PATH=$(npm root -g)); DAY_PORT=9510 sets the first port to try.
const vm = require('vm'), fs = require('fs'), path = require('path');
const K = require('./day_kit.js'), { go, JUNK } = require('./page_kit.js');
const args = process.argv.slice(2), ALL = args.includes('--all'), want = args.filter((a) => !/^--/.test(a));
const js = (f) => 'data/' + f + '.js', cut = (s) => s.slice(0, s.length >> 1);
// data/league.js with something changed: fn(DP) edits it
const league = (fn) => ({ [js('league')]: (s) => { const b = { DP: {} }; b.window = b; vm.runInNewContext(s, b); fn(b.DP); return 'window.DP=Object.assign(window.DP||{},' + JSON.stringify(b.DP) + ');'; } });
const D = K.loadData().DP, ME = 'ROO', SK = 'player/*04dwk*', GO = 'player/*02nom*', name = D.meta.gms.find((g) => g.code === ME).name;
const NONE = /The league's data didn't load/, BAR = (w) => new RegExp('Part of the data didn\'t load: [^]*' + w), PART = (w) => new RegExp('Part of this page\'s data didn\'t load: [^]*' + w);
const built = Date.parse(D.meta.built + ':00Z'), after = (h) => new Date(built + h * 36e5).toISOString();

const STATE = (is) => ({ fn: () => DP.scoreFeed.state, is, what: '(the state of the live feed)' });   // the changed file was really read
// one case: the changed files, the pages to open, and what each of them has to say (see: every page, or by page)
const PARTS = {
  // the files every page loads first
  files: [
    ...[['missing', null], ['cut off', cut], ['empty', '']].map((x) => ({ n: 'league.js ' + x[0], files: { [js('league')]: x[1] }, dead: NONE })),
    { n: 'prospects.js missing', files: { [js('prospects')]: null }, pages: ['home', 'prospects', 'team', 'trade', 'radar', 'picks', SK], see: BAR('prospect data') },
    { n: 'research.js cut off', files: { [js('research')]: cut }, pages: ['home', 'injuries', 'commish', 'team', 'weekly?w=next', 'lines', SK], see: BAR('injury list'), not: { commish: /IR, not on injury list\s*\d/, team: /not on the injury report/ } },
    { n: 'radar.js empty', files: { [js('radar')]: '' }, pages: ['home', 'radar', 'prospects', 'draft', 'mock', SK], see: BAR('Prospect Radar'), not: { radar: /In the NHL right now\s*0/ } },
    { n: 'draft.js cut off', files: { [js('draft')]: cut }, pages: ['home', 'draft', 'mock', 'picks'], see: BAR('draft class') },
    { n: 'nhlmoves.js missing', files: { [js('nhlmoves')]: null }, pages: ['home', 'feed', 'injuries', 'prospects', SK], see: BAR('NHL roster moves') },
    { n: 'sim.js missing (the season is simulated on the device)', files: { [js('sim')]: null }, pages: ['home', 'standings', 'playoffs', 'race', 'windows'], not: /Part of the data/ },
  ],
  // the files a page asks for itself
  own: [null, cut].map((how) => ({
    n: 'the files pages load themselves, ' + (how ? 'cut off' : 'missing'), files: ['aging', 'comps', 'pcomps', 'gcomps', 'career', 'depthlog', 'values', 'mp', 'edge', 'nhlteams', 'qc', 'streaks'].reduce((o, f) => { o[js(f)] = how; return o; }, {}),
    pages: ['aging', 'lines', 'movers', 'feed', 'grades', 'scorecard', 'form', 'breakout', 'data', 'luck', 'race', 'playoffs', 'team', 'mypage', SK, GO],
    see: { aging: PART('aging curves'), lines: PART('line changes'), movers: PART('value'), feed: PART('line changes'), grades: PART('value'), scorecard: PART('value'), form: PART('streaks'), data: PART('source check'), luck: PART('shot quality'), [SK]: PART('similar players'), [GO]: PART('similar players') },
    not: { scorecard: /No finished week/, lines: /No depth-chart changes/ },
  })).concat([{ n: 'weekly box scores and game logs missing', files: ['weeks', 'gl'].reduce((o, d) => { fs.readdirSync(path.join(K.ROOT, 'data', d)).forEach((f) => { o['data/' + d + '/' + f] = null; }); return o; }, {}), pages: ['weekly', 'live', 'records', 'feed', 'home', SK], see: { [SK]: PART('game logs'), weekly: PART('weekly box scores') } }]),
  // data/league.js with a part gone or odd
  shape: [
    { n: 'players without an NHL team', files: league((DP) => DP.players.forEach((p, i) => { if ('*04dwk* *02nom*'.includes(p.id) || i % 9 === 0) { delete p.t; delete p.nt; delete p.nt26; } })), pages: ['home', 'players', 'fa', 'calendar', 'injuries', 'team', SK, GO] },
    { n: 'a team with an empty roster', files: league((DP) => DP.players.forEach((p) => { if (p.gm === ME) { p.gm = null; p.fs = null; } })), pages: ['home', 'team', 'weekly?w=next', 'matchup', 'pickup', 'offseason', 'trade', 'cats', 'cap'], see: BAR('roster of ' + name) },
    { n: 'no matchups in the week being played', files: league((DP) => { const n = (DP.league.score || { week: 13 }).week; DP.meta.h2h = DP.meta.h2h.filter((g) => g[0] !== n); }), pages: ['home', 'live', 'fixtures', 'race', 'weekly?w=next'], see: { live: /No matchups are on the schedule|No matchup/ } },
    { n: 'no live score', files: league((DP) => { delete DP.league.score; }), pages: ['home', 'live', 'race', 'playoffs', 'fixtures'], see: { live: /its scores aren't in yet/ } },
    { n: 'no finished weeks', files: league((DP) => { delete DP.league.hist; }), pages: ['home', 'live', 'records', 'power', 'luck', 'grades', 'rivals', 'weekly', 'fixtures', 'cats'], see: BAR('results of the finished weeks') },
    { n: 'no standings', files: league((DP) => { delete DP.league.standings; }), pages: ['home', 'standings', 'playoffs', 'race', 'team', 'power'], see: BAR('standings'), not: { standings: /0-0-0|No matchups completed yet/ } },
    { n: 'no draft picks, trades, moves or penalties', files: league((DP) => { ['picks', 'trades', 'moves', 'penalties', 'drafts', 'capAdj', 'fxWeeks', 'form', 'ros'].forEach((k) => { delete DP.league[k]; }); }), pages: ['home', 'picks', 'history', 'feed', 'cap', 'offseason', 'trade', 'form', 'team', SK], see: { picks: /isn't in the data/ } },
  ],
  // the two live files, and a site nobody refreshed
  feeds: [
    { n: 'the last refresh was two days ago', at: after(47), pages: ['home', 'live', 'team', 'standings', SK], see: /These numbers are from/ },
    { n: 'score.json from yesterday', feeds: { 'score.json': () => JSON.stringify(Object.assign({}, D.league.score, { asOf: after(-24).slice(0, 16) + '+00:00', teams: Object.keys(D.league.score.teams).reduce((o, t) => { o[t] = Object.assign({}, D.league.score.teams[t], { tot: { G: 999 } }); return o; }, {}) })) }, at: after(3), pages: ['live', 'home'], not: /999/, eval: STATE('ok') },
    { n: 'score.json without one team', feeds: { 'score.json': () => { const s = JSON.parse(JSON.stringify(D.league.score)); s.asOf = after(2).slice(0, 16) + '+00:00'; delete s.teams[ME]; return JSON.stringify(s); } }, at: after(3), pages: ['live', 'home', 'race'], eval: { fn: () => DP.scoreFeed.state + ', ' + Object.keys(DP.league.score.teams).length, is: 'ok, ' + D.meta.gms.length, what: 'teams in the score' } },
    { n: 'score.json cut off', feeds: { 'score.json': () => cut(JSON.stringify(D.league.score)) }, at: after(3), pages: ['live', 'home'], see: { live: /not reachable/ }, eval: STATE('err') },
    { n: 'score.json and fx.json not there', feeds: { 'score.json': () => null, 'fx.json': () => null }, at: after(3), pages: ['live', 'home', 'data'], see: { live: /not reachable/ }, eval: STATE('err') },
    ...[['with 13 teams', (o) => { delete o.rosters[Object.keys(o.rosters)[0]]; return JSON.stringify(o); }, 'fail'], ['cut off', (o) => cut(JSON.stringify(o)), 'fail'], ['empty', () => '{}', 'nightly']].map((x) => ({ n: 'fx.json ' + x[0], files: league((DP) => { DP.league.fantrax.keyed = true; }), feeds: { 'fx.json': () => x[1](fx()) }, at: after(3), pages: ['home', 'team', 'standings', 'data'], eval: { fn: () => DP.live.state + ', ' + DP.players.filter((p) => p.gm).length + ' rostered players', is: x[2] + ', ' + D.players.filter((p) => p.gm).length + ' rostered players', what: '' } })),
  ],
};
// today's rosters in the shape of Fantrax's answer
function fx() {
  const slot = { A: 'ACTIVE', R: 'RESERVE', M: 'MINORS', IR: 'INJURED_RESERVE' }, T = (D.league.fantrax || {}).teams || {}, id = (c) => Object.keys(T).find((k) => (T[k].code || T[k]) === c) || c, o = { at: after(2), rosters: {}, standings: [] };
  D.meta.gms.forEach((g) => { o.rosters[id(g.code)] = { teamName: g.name, rosterItems: D.players.filter((p) => p.gm === g.code).map((p) => ({ id: p.id.replace(/\*/g, ''), status: slot[p.fs] || p.fs, salary: p.sal, contract: { name: p.ct } })) }; });
  return o;
}

let bad = 0, done = 0;
const say = (c, m) => { bad++; console.log('  ✗ ' + c + ': ' + m); };
async function run(c, browser) {
  const files = {}; Object.keys(c.files || {}).forEach((f) => { files[f] = c.files[f]; });
  const feeds = {}; Object.keys(c.feeds || {}).forEach((f) => { feeds[f] = c.feeds[f](); });
  const S = await K.serve(files), P = await K.open({ url: S.url, at: c.at || after(1), team: ME, feeds, browser, first: c.feeds ? 'live' : 'rules', wait: c.dead ? 1500 : 20000 }), n0 = bad;
  // a file cut off half way is itself a syntax error; anything after that is ours
  const errs = () => { const e = P.errs.filter((x) => !/Unexpected (end of input|token)|Invalid or unexpected token|missing \)|Unterminated|Unexpected (EOF|end of script|identifier)|Expected |string literal contains|expected [a-z ]+, got|expected expression|unterminated|not terminated|missing : after|missing [\]}]/.test(x)); P.errs.length = 0; return e; };
  const text = () => P.page.evaluate(() => document.getElementById('main').innerText);
  if (c.dead) { const t = await text(); if (!c.dead.test(t)) say(c.n, 'says "' + t.slice(0, 90) + '"'); errs().forEach((e) => say(c.n, e.slice(0, 200))); done++; }
  else if (!P.ready) say(c.n, 'the site did not start: ' + errs().join(' | ').slice(0, 200));
  else {
    const list = ALL ? (await P.page.evaluate(() => [].concat(...DP.NAV.map((g) => g[1].map((x) => x[0]))).filter((r, i, a) => !/^auction-/.test(r) && a.indexOf(r) === i))).concat([SK, GO]) : c.pages;
    if (c.feeds) await P.page.waitForTimeout(1500);   // the first look at the live files
    for (const r of list) {
      const stuck = await go(P.page, r, 12000), t = await text(), at = c.n + ' · ' + r; done++;
      if (stuck) say(at, 'still says "' + stuck + '"');
      if (/Something went wrong/.test(t)) say(at, 'the page broke: ' + t.slice(t.indexOf('Something went wrong') + 40, t.indexOf('Something went wrong') + 160));
      errs().forEach((e) => say(at, e.slice(0, 200)));
      const j = t.match(new RegExp('.{0,40}(?:' + JUNK.source + ').{0,40}')); if (j) say(at, 'shows "' + j[0] + '"');
      const see = c.see instanceof RegExp ? c.see : (c.see || {})[r], not = c.not instanceof RegExp ? c.not : (c.not || {})[r];
      if (see && !see.test(t)) say(at, 'does not say ' + see);
      if (not && not.test(t)) say(at, 'says "' + t.match(not)[0].slice(0, 100) + '"');
    }
    if (c.eval) { const v = await P.page.evaluate(c.eval.fn); if (v !== c.eval.is) say(c.n, v + ' ' + c.eval.what + ', expected ' + c.eval.is); }
  }
  await P.ctx.close(); await S.close();
  console.log((bad === n0 ? '✓ ' : '✗ ') + c.n);
}
(async () => {
  const t0 = Date.now(), parts = want.length ? want : Object.keys(PARTS), browser = await K.chromium.launch();
  for (const p of parts) { if (!PARTS[p]) { console.error('no part called ' + p + ' (' + Object.keys(PARTS).join(', ') + ')'); process.exit(2); } for (const c of PARTS[p]) await run(c, browser); }
  await browser.close();
  console.log((bad ? bad + ' problem' + (bad > 1 ? 's' : '') : 'all good') + ': ' + done + ' pages in ' + Math.round((Date.now() - t0) / 1000) + ' s (' + parts.join(', ') + ')');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
