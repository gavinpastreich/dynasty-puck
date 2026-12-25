// The past seasons (tools/season_book.js and the Record Book's "Past seasons" view), from the final to the season after:
//   NODE_PATH=$(npm root -g) node tools/test/pastseasons_check.js        (about 20 seconds; PORT= or DAY_PORT= its first port)
//   SHOTS=<folder>                                                       also saves the pages as pictures
// 1. The nightly's part, in a copy of the site's files: nothing is filed while the season is on; the day after a made-up final
//    (day_kit.js) the season is filed whole, a file that knows more is never replaced, and two weeks later it is closed.
//    A season typed in by hand joins it, and one with a mistake in it is named and left out.
// 2. In a browser: the summer after (nothing played yet), and in the middle of the season after.
if (process.env.PORT) process.env.DAY_PORT = process.env.PORT;
const D = require('./day_kit'), P = require('./page_kit'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 700)); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-book-')), F = (f) => path.join(dir, f), read = (f) => fs.readFileSync(F(f), 'utf8');
const book = (at, ...a) => { const r = cp.spawnSync(process.execPath, [path.join(D.ROOT, 'tools/season_book.js'), ...a], { env: Object.assign({}, process.env, { DP_ROOT: dir, DP_NOW: at }), encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
const put = (files) => Object.keys(files).forEach((f) => { if (files[f] === null) fs.rmSync(F(f), { force: true }); else { fs.mkdirSync(path.dirname(F(f)), { recursive: true }); fs.writeFileSync(F(f), files[f]); } });

(async () => {
  const DP = D.loadData().DP, M = DP.meta.weeks, reg = M.filter((w) => !w.po), po = M.filter((w) => w.po), S0 = DP.meta.season, y = +S0.slice(0, 4), lab = (k) => (y + k) + '-' + String(y + k + 1).slice(2), S1 = lab(1), S_1 = lab(-1), team = (c) => DP.meta.gms.find((g) => g.code === c);
  ['data', 'assets', 'config'].forEach((f) => fs.cpSync(path.join(D.ROOT, f), F(f), { recursive: true }));
  ['raw/seasons', 'data/seasons', 'data/seasons.js'].forEach((f) => fs.rmSync(F(f), { recursive: true, force: true }));

  // ------------------------------------------------------------ the nightly
  let r = book(DP.meta.built + ':00Z', '--check'); ok(r.code === 0 && r.out.indexOf(S0 + ': ' + DP.league.hist.length + ' weeks, still going') === 0, 'today: a book can be built from the season so far', r.out);
  r = book(DP.meta.built + ':00Z'); ok(r.code === 0 && !fs.existsSync(F('raw/seasons')) && !fs.existsSync(F('data/seasons.js')), 'today: nothing is filed while the season is on', r.out);
  const end = po[po.length - 1].end, at = D.addDays(end, 1) + 'T16:00:00Z', X = D.movedFiles(at), file = 'raw/seasons/' + S0 + '.json'; put(X.files);
  r = book(at); ok(r.code === 0 && fs.existsSync(F(file)), 'the day after the final: the season is filed', r.out);
  const B = JSON.parse(read(file)), all = JSON.stringify(B), row = (t) => B.table.find((z) => z[0] === t);
  ok(B.done === 2 && B.weeks === reg.length && B.table.length === DP.meta.gms.length && B.seeds.length === DP.meta.playoffs.teams && B.seeds.includes(B.champion) && B.seeds.includes(B.runnerUp) && B.champion !== B.runnerUp && B.final[0] >= B.final[1], 'champion, final, table and playoff teams', [B.champion, B.runnerUp, B.final, B.seeds]);
  ok(B.table.every((z) => z.slice(1).reduce((a, b) => a + b, 0) === reg.length * 15) && B.records.length === 15 && Object.keys(B.teams).length === B.table.length, 'every team\'s record adds up, a record in every category');
  ok('year table playoffs months moments moves players luck totals'.split(' ').every((k) => B.cards[k]) && Object.keys(B.team).length === B.table.length && B.cards.playoffs.rows.filter((z) => z.kind === 'game').length === 7, 'every card, and every team\'s year', Object.keys(B.cards));
  ok(!P.JUNK.test(all.replace(/:null\b/g, ':0')) && !/so far|\d now\b|tonight/.test(all), 'its words are about a season that is over', (all.match(/.{60}(so far|\d now\b|tonight).{20}/) || [])[0]);
  const idx = () => { const w = {}; w.window = w; require('vm').runInNewContext(read('data/seasons.js'), w); return w.DP.seasons; };
  ok(idx().length === 1 && idx()[0].read === 1 && !idx()[0].cards && read('data/seasons.js').length < 6000 && read('data/seasons/' + S0 + '.js').length < 90000, 'a short list for the page, and the season on its own', [read('data/seasons.js').length, read('data/seasons/' + S0 + '.js').length]);
  put({ [file]: JSON.stringify(Object.assign({}, B, { weeks: 99, champion: B.runnerUp })) }); r = book(at); ok(JSON.parse(read(file)).weeks === 99 && /knows less/.test(r.out), 'a file that knows more stays', r.out);
  const late = D.addDays(end, 15) + 'T16:00:00Z'; put({ [file]: JSON.stringify(Object.assign({}, B, { built: 'kept' })) }); r = book(late); ok(JSON.parse(read(file)).built === 'kept' && /closed/.test(r.out), 'two weeks after the final the book is closed', r.out);
  r = book(late, '--again'); ok(JSON.parse(read(file)).built === X.built, 'unless it is asked for again', r.out);
  // by hand: names as they were (config "oldTeamNames"), a team the league no longer has; and two that are wrong
  const old = JSON.parse(read('config/league.json')).oldTeamNames, was = Object.keys(old).find((k) => k !== old[k] && team(old[k])), A = old[was], C = DP.meta.gms.find((g) => g.code !== A).name;
  put({ ['raw/seasons/' + S_1 + '.json']: JSON.stringify({ season: S_1, champion: was, runnerUp: 'The Gone Team', first: C, table: [[C, 200, 120, 40], [was, 190, 130, 40], ['The Gone Team', 100, 220, 40]], note: 'Typed in <b>by hand</b>.' }), ['raw/seasons/' + lab(-2) + '.json']: '{"season": "' + lab(-2) + '", "table": [["' + C + '", 1, 2]]}', ['raw/seasons/' + lab(-3) + '.json']: '{ not json' });
  r = book(at); const L = idx(); ok(r.code === 0 && L.length === 2 && L[0].season === S_1 && L[0].champion === A && L[0].teams[A].n === was && L[0].read === 0 && L[0].table[2][0] === 'The Gone Team', 'a season typed in by hand: old names find their team', L[0]);
  ok((r.out.match(/::warning/g) || []).length === 2 && r.out.indexOf('raw/seasons/' + lab(-2) + '.json: a row of "table"') > 0, 'the two with a mistake are named and left out', r.out);

  // ------------------------------------------------------------ the summer after, on a phone
  const browser = await D.chromium.launch(), shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'past-' + name + '.png'), fullPage: true }); };
  const text = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, s), wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const books = { 'data/seasons.js': read('data/seasons.js'), ['data/seasons/' + S0 + '.js']: read('data/seasons/' + S0 + '.js') }, past = (s, L) => s.replace(/"past":\[[^\]]*\],?/, '').replace('"season":"', '"past":' + JSON.stringify(L || [S_1, S0]) + ',"season":"');   // (the build writes a list of its own, empty until a season is on file)
  const ch = team(B.champion).name, at2 = D.addDays(reg[0].start, 364 - 20) + 'T16:00:00Z', N = D.newSeason(at2);
  N.files['data/league.js'] = past(N.files['data/league.js']).replace('"name":' + JSON.stringify(ch), '"name":"Brand New Name"');
  const srv = await D.serve(Object.assign(N.files, books)), o = await D.open({ url: srv.url, at: at2, team: B.champion, browser }), p = o.page;
  ok(o.ready, 'the summer after: the site opens', o.errs); await P.settle(p, 8000); await P.go(p, 'records', 20000);
  let t = await text(p, '#rb-past'); await shot(p, 'all');
  ok(new RegExp('Champions \\w+ ' + S0 + ' ').test(t) && t.indexOf(S0 + ' ' + ch + ' ' + B.final.join('-') + ' over ' + team(B.runnerUp).name + ' in the final.') > 0, 'the champions, under the name they won it with', t.slice(0, 300));
  ok(t.indexOf(was) > 0 && t.indexOf('Beat The Gone Team in the final.') > 0 && t.indexOf('First in the regular season: ' + C) > 0 && t.indexOf('Typed in <b>by hand</b>.') > 0, 'the season typed in by hand, its note as plain words', t.slice(0, 500));
  const T = await p.evaluate(() => [...document.querySelectorAll('#rb-evert tbody tr')].map((z) => [...z.cells].map((c) => (c.querySelector('.tn') || c).innerText.trim())));
  ok(T.length === DP.meta.gms.length + 1 && T.some((z) => z[0] === 'Brand New Name' && z[1] === (B.champion === A ? '2' : '1')) && T.filter((z) => z[3] !== '0').length === DP.meta.playoffs.teams, 'every team, all seasons: today\'s names, titles, the playoff teams', T.slice(0, 4));
  const two = T.find((z) => z[0] === (B.champion === A ? 'Brand New Name' : team(A).name)), ra = row(A); ok(two && two[5] === '2' && two[6] === [ra[1] + 190, ra[2] + 130, ra[3] + 40].join('-'), 'two seasons added up', two);
  ok(await wide(p) <= 0 && !P.JUNK.test(await text(p, '#main')), 'it fits the phone');
  await p.click(`#rb-past a[href*="season=${S0}"]`); await p.waitForSelector('#yr-totals', { timeout: 15000 }).catch(() => {}); await shot(p, 'season');
  ok(await p.evaluate(() => [...document.querySelectorAll('.yr-card')].map((c) => c.id.slice(3)).join(' ')) === 'year team table playoffs months moments moves players luck totals', 'one season: every card of its review');
  t = await text(p, '#rb-past'); ok(t.indexOf('Brand New Name') < 0 && t.indexOf(ch) > 0 && !P.JUNK.test(t) && await wide(p) <= 0, 'with the names of then', t.slice(0, 300));
  ok(await p.evaluate((c) => document.querySelector('#yr-sel').value === c, B.champion), 'my team\'s year comes first');
  await p.selectOption('#yr-sel', B.runnerUp); t = await text(p, '#yr-team'); ok(t.indexOf(row(B.runnerUp).slice(1).join('-')) > 0 && await p.evaluate((h) => location.hash === h, '#/records?view=past&season=' + S0 + '&team=' + encodeURIComponent(B.runnerUp)), 'another team\'s year, and its address');
  ok(await p.evaluate(() => { const bad = [...document.querySelectorAll('#rb-past a[href^="#/player/"]')].filter((a) => !DP.E.byId[decodeURIComponent(a.getAttribute('href').split('/')[2])]); return !bad.length && document.querySelectorAll('#rb-past a[href^="#/player/"]').length > 5 && !document.querySelector('#rb-past a[href*="weekly?w="]'); }), 'players are links, last year\'s weeks aren\'t');
  await p.click('#yr-table [data-yr]'); const pic = await p.waitForSelector('#modal-body img', { timeout: 8000 }).catch(() => null), chat = pic && await p.evaluate(() => { let x = ''; const c = DP.chat.copy; DP.chat.copy = (s) => { x = s; }; document.querySelector('#sh-text').click(); DP.chat.copy = c; return x; });
  ok(chat && chat.indexOf(ch) > 0 && chat.indexOf('Brand New Name') < 0 && chat.indexOf('view=past&season=' + S0) > 0, 'a card as a picture, and as text with the names of then', chat); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.goBack(); await p.waitForSelector('#rb-evert tbody tr', { timeout: 8000 }).catch(() => {}); ok(await p.evaluate(() => !!document.querySelector('#rb-evert tbody tr')), 'Back: every season again');
  await P.go(p, 'records?view=past&season=1999-00', 9000); ok(/Champions/.test(await text(p, '#rb-past')), 'a season that isn\'t on file: the list');
  ok(!o.errs.length, 'the summer after: no errors', o.errs); await o.ctx.close(); await srv.close();

  // ------------------------------------------------------------ with this season under way
  const S = JSON.parse(JSON.stringify(L)).map((b, i) => Object.assign(b, { season: lab(i - 2) })), files = { 'data/league.js': past(D.read('data/league.js'), S.map((b) => b.season)), 'data/seasons.js': 'window.DP=window.DP||{};DP.seasons=' + JSON.stringify(S) + ';' };
  const s2 = await D.serve(files), q = await D.open({ url: s2.url, at: DP.meta.built + ':00Z', team: 'ROO', browser, phone: false }); await P.settle(q.page, 8000); await P.go(q.page, 'records', 20000);
  ok(await q.page.evaluate(() => !!document.querySelector('#rb-kind option[value="past"]')), 'during a season: "Past seasons" is one of the lists'); await q.page.selectOption('#rb-kind', 'past').catch(() => {}); await q.page.waitForSelector('#rb-evert tbody tr', { timeout: 9000 }).catch(() => {}); await shot(q.page, 'during');
  t = await text(q.page, '#rb-past'); ok(/this one included/.test(t) && /this season week \d+/.test(t) && !/Champions 2\d{3}-\d\d(?!.*Read the season)/.test(t) && t.indexOf('Champions ' + S0) < 0, 'this season\'s weeks count for the records, its champion isn\'t made up', t.slice(0, 400));
  const now = await q.page.evaluate(() => { const E = DP.E, A = E.actual(); return A.list.find((z) => z.t === 'ROO').W + E.history().weeks.filter((w) => w.n > A.done).reduce((n, w) => n + w.games.reduce((m, g) => m + (g.a === 'ROO' ? g.sa.W : g.b === 'ROO' ? g.sb.W : 0), 0), 0); }), sum = await q.page.evaluate(() => [...document.querySelectorAll('#rb-evert tbody tr.mine td')].map((c) => c.innerText.trim())), before = S.reduce((a, b) => a + ((b.table.find((z) => z[0] === 'ROO') || [0, 0])[1]), 0); ok(+(sum[6] || '').split('-')[0] === now + before, 'and its wins so far in the all-time table', [sum, now, before]);
  ok(!q.errs.length, 'during a season: no errors', q.errs); await q.ctx.close(); await s2.close();
  // today, with no season on file: no such view, and an old link to it opens the page
  const s3 = await D.serve({}), z = await D.open({ url: s3.url, at: DP.meta.built + ':00Z', team: 'ROO', browser }); await P.settle(z.page, 8000); await P.go(z.page, 'records?view=past', 20000);
  ok((DP.meta.past || []).length > 0 || await z.page.evaluate(() => !document.querySelector('#rb-kind option[value="past"]') && document.querySelectorAll('#main .card').length > 1), 'without a past season there is no such view'); ok(!z.errs.length, 'today: no errors', z.errs);
  await z.ctx.close(); await s3.close(); await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails ? fails + ' of ' + n + ' checks failed' : 'past seasons: all ' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
