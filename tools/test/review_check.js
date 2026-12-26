// The season in review (records?view=review): its numbers against the raw files, its share pictures, and the page on three
// days of the season, in a browser:
//   PW_PATH=... node tools/test/review_check.js            (about 20 seconds)
//   DAY_PORT=9510 or PORT=9500                             the first port of the small web server it starts
//   SHOTS=<folder>                                         also saves a picture of each day and of every share picture
// 1. Today: every number is counted again here from raw/<season>/fantrax (weekly records, moves), the commissioner's
//    schedule file and the locked starters' lines in data/weeks, without the page's own code.
// 2. The day after the last regular week and the day after the final: the weeks not played yet are copies of real ones and
//    the playoffs are made up from them (day_kit.js), so those results are fake: only what appears, and that the parts
//    agree with each other, is checked. Then a new season before week 1, and a visit without the value history.
if (process.env.PORT) process.env.DAY_PORT = process.env.PORT;
const D = require('./day_kit'), P = require('./page_kit'), fs = require('fs'), path = require('path'), vm = require('vm');
const SHOTS = process.env.SHOTS, raw = (f) => fs.readFileSync(path.join(D.ROOT, f), 'utf8');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900)); } };
const fmt = (x) => String(x).replace(/\B(?=(\d{3})+$)/g, ','), wlt = (r) => r.join('-');
const text = (page, id) => page.evaluate((id) => { const e = document.getElementById('yr-' + id); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, id);
const tiles = (page, id) => page.evaluate((id) => Object.fromEntries([...document.querySelectorAll('#yr-' + id + ' .stat')].map((s) => [s.querySelector('.l').textContent, s.querySelector('.v').textContent])), id);
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('.yr-card')].map((c) => c.id.slice(3)).join(' '));
const ended = (page) => page.waitForFunction(() => document.querySelector('#yr-end'), null, { timeout: 25000 }).then(() => true, () => false);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'review-' + name + '.png'), fullPage: true }); };

// ------------------------------------------------------------ the season counted from the files
function fromFiles() {
  const DP = D.loadData().DP, cfg = JSON.parse(raw('config/league.json')), dir = cfg.rawFolder, W = JSON.parse(raw(dir + '/fantrax/standings_weeks.json')), code = {}, name = {};
  DP.meta.gms.forEach((g) => { name[g.code] = g.name; });
  Object.keys(name).forEach((c) => { code[name[c]] = c; });
  const sch = {}; let k = 0;
  raw(dir + '/h2h_schedule_fantrax.txt').split('\n').forEach((l) => { const p = /^Scoring Period (\d+)/.exec(l), g = /^(.+) vs (.+)$/.exec(l.trim()); if (p) sch[k = +p[1]] = []; else if (g && sch[k] && code[g[1]] && code[g[2]]) sch[k].push([code[g[1]], code[g[2]]]); });
  const done = (DP.league.hist || []).length, S = { DP, name, done, rec: {}, games: [], place: [], led: {}, tot: {}, pl: {}, wk: {}, by: {} };
  Object.keys(name).forEach((t) => { S.rec[t] = [0, 0, 0]; });
  // the site counts a week that is over itself until Fantrax's table has it (Fantrax out of reach from December 16 to 22, 2026): nothing here to compare it with then
  if (!W[done]) { console.log('Year in Review: Fantrax\'s table after week ' + done + ' isn\'t in the files yet: nothing to count from'); process.exit(77); }
  for (let w = 1; w <= done; w++) {
    const of = (t) => W[w].st[t].map((v, i) => v - (W[w - 1] ? W[w - 1].st[t][i] : 0));   // the file has the table after each week
    sch[w].forEach(([a, b]) => { const x = of(a), y = of(b); S.games.push({ w, a, b, x, y, win: x[0] > y[0] ? a : x[0] < y[0] ? b : null, m: Math.abs(x[0] - y[0]) }); });
    Object.keys(name).forEach((t) => of(t).forEach((v, i) => { S.rec[t][i] += v; }));
    const top = Object.keys(name).sort((a, b) => S.rec[b][0] + S.rec[b][2] / 2 - S.rec[a][0] - S.rec[a][2] / 2)[0]; S.led[top] = (S.led[top] || 0) + 1;
    const box = { DP: {} }; box.window = box; vm.runInNewContext(raw('data/weeks/w' + String(w).padStart(2, '0') + '.js'), box);
    const T = box.DP.weekDetail[w].teams;
    Object.keys(T).forEach((t) => (T[t].active || []).forEach((id) => { S.wk[id] = (S.wk[id] || 0) + 1; const l = (T[t].pl || {})[id]; if (l) { S.pl[id] = (S.pl[id] || l.map(() => 0)).map((v, i) => v + (l[i] || 0)); const o = S.by[t] = S.by[t] || {}; o[id] = (o[id] || l.map(() => 0)).map((v, i) => v + (l[i] || 0)); } }));
  }
  S.p = {}; DP.players.forEach((p) => { S.p[p.id] = p; });
  const goalie = (id) => (S.p[id] ? !!S.p[id].G || S.p[id].pos === 'G' : false), sum = (g, i) => Object.keys(S.pl).filter((id) => goalie(id) === g).reduce((a, id) => a + (S.pl[id][i] || 0), 0);
  S.goalie = goalie; S.tot = { Goals: sum(false, 1), Assists: sum(false, 2), 'Penalty minutes': sum(false, 3), Shots: sum(false, 4), Hits: sum(false, 6), 'Blocked shots': sum(false, 7), Takeaways: sum(false, 8), Shutouts: sum(true, 4), games: sum(false, 0) + sum(true, 0) };
  S.moves = JSON.parse(raw(dir + '/fantrax/moves.json'));
  return S;
}

(async () => {
  const F = fromFiles(), nm = (t) => F.name[t], byName = {};
  F.DP.players.forEach((p) => { byName[p.n] = p; });
  // ---------------------------------------------------------- today
  const S = await P.open({ team: 'ROO', phone: true, first: 'records' }), { page, errs, browser } = S;
  ok(await page.evaluate(() => { const c = [...document.querySelectorAll('#famtabs .subtabs a')]; return /This season/.test(c[0].innerText) && /Records/.test((document.querySelector('#famtabs .subtabs a.on') || {}).innerText) && !document.querySelector('.yr-card') && !document.querySelector('#main .tviews'); }), 'records opens on its records, the story is the first tab');
  await P.go(page, 'records?view=review', 30000);
  ok(await ended(page), 'every card is drawn'); await shot(page, 'today');
  ok(await cards(page) === 'year team months moments moves players luck totals', 'today: the story so far, no final table or champion', await cards(page));
  const rk = Object.keys(F.name).sort((a, b) => F.rec[b][0] + F.rec[b][2] / 2 - F.rec[a][0] - F.rec[a][2] / 2);
  let t = await text(page, 'year'), x = await tiles(page, 'year');
  ok(t.indexOf(nm(rk[0]) + ' ' + wlt(F.rec[rk[0]])) > 0 && t.indexOf(nm(rk[1]) + ' (' + wlt(F.rec[rk[1]]) + ')') > 0 && t.indexOf(F.done + ' of 24 weeks played') > 0, 'the leader, the next one and the weeks played, from Fantrax\'s weekly records', t);
  ok(x['Matchups played'] === String(F.games.length) && x['Teams have led the table'] === String(Object.keys(F.led).length) && Object.keys(F.led).every((c) => t.indexOf(nm(c) + ' ' + F.led[c]) > 0), 'matchups played, and who led the table for how many weeks', [x, F.led]);
  const adds = F.moves.filter((m) => m.type === 'add'); ok(x.Pickups === String(adds.length), 'pickups as in the Fantrax log', [x.Pickups, adds.length]);
  const y0 = F.DP.meta.season.slice(0, 4) + '-07-01', tr = F.DP.league.trades.filter((z) => z.date >= y0); ok(x['Trades since July'] === String(tr.length), 'trades since July', x);
  x = await tiles(page, 'totals'); const off = Object.keys(F.tot).filter((k) => k !== 'games' && x[k] !== fmt(F.tot[k]));
  ok(!off.length && (await text(page, 'totals')).indexOf('in ' + fmt(F.tot.games) + ' games') > 0, 'the league\'s totals: every locked starter\'s line added up', off.map((k) => [k, x[k], F.tot[k]]));
  t = await text(page, 'moments');
  const big = Math.max(...F.games.map((g) => g.m)), bigs = F.games.filter((g) => g.m === big), s15 = (g) => { const s = g.win === g.a ? g.x : g.y; return s[0] + '-' + s[1] + (s[2] ? '-' + s[2] : ''); };
  ok(bigs.some((g) => t.indexOf(`${nm(g.win)} ${s15(g)} over ${nm(g.win === g.a ? g.b : g.a)} Week ${g.w}, the widest margin`) > 0), 'the biggest win', [t, big]);
  const close = Math.min(...F.games.filter((g) => g.m).map((g) => g.m)), cl = /The closest (.+?) (\d+)-(\d+)(?:-\d+)? over (.+?) Week (\d+)/i.exec(t);
  ok(cl && +cl[2] - cl[3] === close && F.games.some((g) => g.w === +cl[5] && g.m === close && nm(g.win) === cl[1]), 'the closest matchup was won by the fewest categories', [cl && cl[0], close]);
  const runOf = (c) => { let r = 0, b = 0; F.games.filter((g) => g.a === c || g.b === c).sort((a, b2) => a.w - b2.w).forEach((g) => { r = g.win === c ? r + 1 : 0; b = Math.max(b, r); }); return b; }, best = Math.max(...Object.keys(F.name).map(runOf));
  ok(t.indexOf(', ' + best + ' in a row') > 0 && Object.keys(F.name).filter((c) => runOf(c) === best).every((c) => t.indexOf(nm(c)) > 0), 'the longest winning run', best);
  const vbox = { DP: {} }; vbox.window = vbox; vm.runInNewContext(raw('data/values.js'), vbox); const V = vbox.DP.values, low = [];
  Object.values(V.asCalled || {}).forEach((c) => c.g.forEach((q) => { const g = F.games.find((z) => z.w === c.n && ((z.a === q[0] && z.b === q[1]) || (z.a === q[1] && z.b === q[0]))); if (g && g.win) low.push([g.win === q[0] ? q[2] : 1 - q[2] - q[3], g]); })); low.sort((a, b) => a[0] - b[0]);
  const up = /Against the odds (.+?) \d+-.+? over (.+?) Week (\d+)\. .* chance of (\d+)%/i.exec(t); ok(!/against the odds/i.test(t) || (up && low[0][0] < 0.5 && +up[4] === Math.round(low[0][0] * 100) && low[0][1].w === +up[3] && nm(low[0][1].win) === up[1]), 'the upset: the smallest chance of any winner in the odds recorded before the locks', [up && up[0], low[0]]);
  t = await text(page, 'players');
  const gpMax = Math.max(...Object.keys(F.pl).filter((id) => !F.goalie(id)).map((id) => F.pl[id][0])); ok(t.indexOf(gpMax + ' games') > 0, 'the iron men: the most games in locked lineups', gpMax);
  const sk = /skater of the year so far (.+?) \S.*?, (\d+) weeks in the lineup: (\d+) goals? and (\d+) assists? in (\d+) games/i.exec(t), sp = sk && Object.values(byName).filter((p) => t.indexOf(p.n) > 0 && F.pl[p.id] && F.pl[p.id][1] === +sk[3] && F.pl[p.id][2] === +sk[4] && F.pl[p.id][0] === +sk[5] && F.wk[p.id] === +sk[2])[0]; ok(!!sp, 'the skater of the year: his line is his starts added up', sk && sk[0]);
  t = await text(page, 'moves'); const cnt = {}; adds.forEach((m) => { cnt[m.to] = (cnt[m.to] || 0) + 1; }); const mx = Math.max(...Object.values(cnt)); ok(Object.keys(cnt).filter((c) => cnt[c] === mx).every((c) => t.indexOf(nm(c)) > 0) && t.indexOf(', ' + mx + ' ') > 0, 'the most pickups', mx);
  // values, from the history file: each side of the trade is its players' change since the date named, the riser the league's biggest
  // (a trade from before the first night on file: "since Sep 26"; a later one: "since the trade", from the first night on file on or after its day)
  const since = /dynasty value since (?:(\w{3}) (\d+)|the trade): (.*?)\. /i.exec(t + ' '), of = /moved most (.+?), (\w{3} \d+)[^,]*? What each side/i.exec(t), its = of && F.DP.league.trades.find((x) => x.teams.every((c) => of[1].includes(nm(c))) && Math.abs(new Date(x.date + 'T12:00:00Z') - new Date(of[2] + ', ' + x.date.slice(0, 4) + ' 12:00 UTC')) < 1.1 * 864e5);
  const i0 = since && !since[1] ? (its ? V.dates.findIndex((q) => q >= its.date) : -1) : since ? V.dates.findIndex((q) => new Date(q + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) === since[1] + ' ' + since[2]) : -1, ch = (id, i) => { const o = V.p[id]; return o && typeof o.v[i] === 'number' && typeof o.v[V.dates.length - 1] === 'number' ? o.v[V.dates.length - 1] - o.v[i] : null; };
  const sides = since ? since[3].split('; ').map((q) => /^(.*) ([+-]?\d+\.\d) \((.*)\)$/.exec(q)) : []; ok(i0 >= 0 && sides.length > 1 && sides.every((q) => q && (/ more$/.test(q[3]) || Math.abs(q[3].split(', ').reduce((a, x) => a + ch(byName[x].id, i0), 0) - q[2]) < 0.06)), 'the trade that moved most: each side\'s change, from the value history', since && since[3]);
  const rise = F.DP.players.filter((p) => p.gm && ch(p.id, 0) !== null).sort((a, b) => ch(b.id, 0) - ch(a.id, 0))[0]; t = await text(page, 'players'); ok(t.indexOf(`${rise.n} ${nm(rise.gm)}. Dynasty value ${V.p[rise.id].v[0].toFixed(1)} on`) > 0, 'the riser of the year, from the value history', [rise.n, t.slice(-200)]);

  // every team's card
  const bad = []; let nBp = 0, nGone = 0;
  for (const c of Object.keys(F.name)) {
    await page.selectOption('#yr-sel', c); x = await tiles(page, 'team'); t = await text(page, 'team');
    const mu = [0, 0, 0]; F.games.filter((g) => g.a === c || g.b === c).forEach((g) => { mu[g.win === c ? 0 : g.win ? 1 : 2]++; });
    const top = /skater of the year so far (.+?) (\d+) goals? and (\d+) assists? in (\d+) games?/i.exec(t), mine = top && Object.keys(F.by[c]).some((id) => F.p[id] && F.p[id].n === top[1] && F.by[c][id][0] === +top[4] && F.by[c][id][1] === +top[2] && F.by[c][id][2] === +top[3]);
    if (x['Category record'] !== wlt(F.rec[c]) || x.Matchups !== wlt(mu) || (x.Pickups || x.Pickup) !== String(cnt[c] || 0) || !mine || (await page.$eval('#yr-sel', (e) => e.selectedOptions[0].text)).indexOf(nm(c)) < 0 || P.JUNK.test(t)) bad.push([c, x, mu, wlt(F.rec[c]), cnt[c], top && top[0]]);
    // the best pickup may be gone since (Landeskog, dropped after a week): then it says so, and never of one who is still there
    const bp = /best pickup (.+?) added \w{3} \d/i.exec(t); if (bp) { nBp++; const q = F.DP.players.find((p) => p.n === bp[1] && p.gm === c); if (!q === !/(Dropped again|Traded away) \w{3} \d|Not on the team any more/.test(t)) bad.push([c, 'the best pickup', bp[1], q ? 'still there' : 'gone', t.slice(-260)]); if (!q) nGone++; }
    if (await page.evaluate((c) => location.hash !== '#/records?view=review&team=' + encodeURIComponent(c) || document.querySelectorAll('#yr-team .yr-path svg circle:not(.hit)').length, c) !== F.done) bad.push([c, 'the address or the chart']);
  }
  ok(!bad.length, 'every team\'s year: record, matchups, pickups and top skater from the files', bad);
  ok(nBp > 3, `the best pickup of ${nBp} teams, ${nGone} of them gone since`);
  ok(await page.evaluate(() => document.querySelector('#yr-team h2').innerText.indexOf('One team') === 0), 'another team\'s card doesn\'t say "Your year"');
  await page.selectOption('#yr-sel', 'ROO'); ok(await page.evaluate(() => document.querySelector('#yr-team h2').innerText.indexOf('Your year') === 0), 'my own team\'s card does');

  // ---------------------------------------------------------- the pictures
  const ids = (await cards(page)).split(' '), pics = [];
  for (const id of ids) {
    const lab = await page.evaluate((id) => document.querySelector(`#yr-${id} [data-yr]`).getAttribute('aria-label'), id);
    await page.focus(`#yr-${id} [data-yr]`); await page.keyboard.press('Enter');
    const im = await page.waitForSelector('#modal-body img', { timeout: 8000 }).catch(() => null);
    const r = im && await page.evaluate(async () => { const i = document.querySelector('#modal-body img'); await i.decode(); let s; // (Safari's engine sometimes draws nothing the first time, the picture itself is fine)
      for (let n = 0; n < 5; n++) { const c = document.createElement('canvas'); c.width = 40; c.height = 40; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; s = new Set(); for (let k = 0; k < d.length; k += 4) s.add(d[k] >> 4); if (s.size > 1) break; await new Promise((f) => setTimeout(f, 300)); } return { w: i.naturalWidth, h: i.naturalHeight, shades: s.size, src: i.src, file: (document.querySelector('#modal-body a[download]') || {}).download, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    pics.push([id, r && [r.w, r.h]]); ok(r && r.w === 1080 && r.h > 500 && r.h < 4200 && r.shades > 3 && r.over <= 0 && /^dynasty-puck-\d{4}-\d\d-[a-z0-9-]+\.png$/.test(r.file || '') && /^Share as a picture: ./.test(lab), 'a picture of the card "' + id + '"', r && Object.assign({}, r, { src: '', lab }));
    if (SHOTS && r) { const b = await page.evaluate(async (s) => { const u = new Uint8Array(await (await fetch(s)).arrayBuffer()); let o = ''; for (let i = 0; i < u.length; i += 8192) o += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(o); }, r.src).catch(() => null); if (b) fs.writeFileSync(path.join(SHOTS, 'review-pic-' + id + '.png'), Buffer.from(b, 'base64')); }
    await page.evaluate(() => DP.ui.closeModal(true)); await page.waitForTimeout(120);
  }
  // "Good and bad: Blue and red" in the Settings holds for the season's line in the picture too: its dots and the words under it
  const hues = await page.evaluate(() => {
    const X = window.CanvasRenderingContext2D.prototype, f0 = X.fill, t0 = X.fillText, root = document.documentElement, was = root.dataset.gb, out = [];
    ['', 'b'].forEach((gb) => {
      root.dataset.gb = gb; const dots = new Set(), words = [];
      X.fill = function () { dots.add(this.fillStyle); return f0.apply(this, arguments); }; X.fillText = function (s) { words.push(String(s)); return t0.apply(this, arguments); };
      try { DP.drawCard({ title: 'T', rows: [{ kind: 'path', title: 'P', of: 14, line: 8, list: [{ n: 1, p: 3, r: 'W' }, { n: 2, p: 5, r: 'L' }] }] }); } finally { X.fill = f0; X.fillText = t0; }
      out.push([dots.has('#3fb950'), dots.has('#35bdf2'), words.filter((w) => / won, red lost/.test(w)).join('|').split(' ')[0]]);
    });
    if (was === undefined) delete root.dataset.gb; else root.dataset.gb = was; return out;
  });
  ok(JSON.stringify(hues) === '[[true,false,"green"],[false,true,"blue"]]', 'the picture has the colors picked for good and bad', hues);
  // picture, chat text and page say the same: every line of the picture is on the page
  const same = await page.evaluate(() => {
    const y = DP.review.base(); DP.review.more(y, y.W.map((w) => DP.weekDetail[w.n])); const flat = (s) => s.replace(/\s+/g, ' ').toLowerCase(), miss = [], chat = [];
    Object.keys(DP.review.card).map((k) => DP.review.card[k](y)).filter(Boolean).concat([DP.review.team(y, 'ROO')]).forEach((c) => {
      const p = DP.review.picture(c), on = flat(document.getElementById('yr-' + c.id).textContent); p.rows.forEach((r) => [r.top, r.text, r.sub].concat((r.list || []).map((z) => (Array.isArray(z) ? String(z[1]) : ''))).forEach((s) => { if (s && !/^Dynasty values are/.test(s) && on.indexOf(flat(s)) < 0) miss.push(c.id + ': ' + s); }));
      const tx = DP.chat.card(p); if (!/#\/records\?view=review/.test(tx) || /undefined|NaN|\[object/.test(tx) || tx.split('\n').length < 4) chat.push([c.id, tx]);
    }); return { miss, chat };
  });
  ok(!same.miss.length, 'the picture says what the page says', same.miss); ok(!same.chat.length, 'each card as text for the chat, with a link back', same.chat);
  // ---------------------------------------------------------- how it sits on the screen
  ok(await wide(page) <= 0, 'no sideways scroll on a phone', await wide(page));
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await page.waitForTimeout(200); ok(await wide(page) <= 0, 'nor with text at 200%', await wide(page)); await shot(page, 'text200'); await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  ok(!P.JUNK.test(await page.evaluate(() => document.querySelector('#rb-review').innerText)), 'no broken words'); ok(!errs.length, 'no errors today', errs);
  await S.ctx.close();

  // ---------------------------------------------------------- two days in the spring, and the edges (made-up results)
  const M = F.DP.meta.weeks, reg = M.filter((w) => !w.po), po = M.filter((w) => w.po), day = async (label, X, at, team, fn) => {
    const srv = await D.serve(X.files), o = await D.open({ url: srv.url, at, team, browser });
    ok(o.ready, label + ': the site opens', o.errs);
    if (o.ready) { await P.settle(o.page, 8000); await fn(o.page); ok(await wide(o.page) <= 0, label + ': no sideways scroll'); ok(!o.errs.length, label + ': no errors', o.errs); await shot(o.page, label.replace(/ /g, '-')); }
    await o.ctx.close(); await srv.close();
  };
  let at = D.addDays(reg[reg.length - 1].end, 1) + 'T16:00:00Z';
  await day('after the last week', D.movedFiles(at), at, 'ROO', async (p) => {
    await p.evaluate(() => { location.hash = '#/power'; }); await P.settle(p, 20000); await p.click('#famtabs .tabs1 a:text-is("History")'); await P.settle(p, 30000); ok(await ended(p), 'after the last week: League History opens on the review');
    const c = await cards(p), y = await text(p, 'year'), tb = await text(p, 'table'); ok(c === 'year team table months moments moves players luck totals', 'after the last week: the final table joins, no champion yet', c);
    ok(/The regular season in review/.test(y) && /First in the regular season/i.test(y) && /all 24 weeks played/.test(y) && !/champion/i.test(y + tb), 'after the last week: the words fit', y);
    ok((tb.match(/in the playoffs/g) || []).length === 8 && await p.evaluate(() => document.querySelectorAll('#yr-table li').length) === 14, 'after the last week: 14 teams, 8 of them in the playoffs', tb);
    await P.go(p, 'rules'); await P.go(p, 'records', 20000); ok(await p.evaluate(() => document.querySelector('#rb-kind').value === 'teams' && document.querySelectorAll('.recgrid .rec').length === 15), 'after the last week: the records are one button on');
    await p.selectOption('#rb-kind', 'runs'); await P.settle(p, 20000); ok(await p.evaluate(() => /view=runs/.test(location.hash) && !!document.querySelector('#rb-cstreak')), 'after the last week: another list of records, in the address');
  });
  at = D.addDays(po[po.length - 1].end, 1) + 'T16:00:00Z';
  await day('after the final', D.movedFiles(at), at, null, async (p) => {
    await P.go(p, 'awards', 30000); ok(await ended(p), 'after the final: the old address opens it');
    const c = await cards(p), y = await text(p, 'year'), r = await p.evaluate(() => { const E = DP.E, ch = E.champion(), last = E.NW - 1, f = E.poPairs(last)[0], s = E.poScore(f[0], f[1], last); return { ch: DP.U.teamName(ch), code: ch, other: DP.U.teamName(f[0] === ch ? f[1] : f[0]), s: f[0] === ch ? s : [s[1], s[0]], sel: document.querySelector('#yr-sel').value, games: document.querySelectorAll('#yr-playoffs li').length, home: DP.poStatus(ch).champ }; });
    ok(c === 'year team table playoffs months moments moves players luck totals', 'after the final: every card', c);
    ok(y.indexOf('CHAMPIONS ' + r.ch) > 0 && y.indexOf(`${r.s[0]}-${r.s[1]} over ${r.other}`) > 0 && /The season in review/.test(y) && !/so far/.test(await p.evaluate(() => document.querySelector('#rb-review').innerText)), 'after the final: the champion and the score of the final, nothing "so far"', [y, r]);
    ok(r.games === 7 && r.sel === r.code && /Champions/.test(await text(p, 'team')) && (await text(p, 'table')).indexOf(r.ch + ' · champions') > 0, 'after the final: seven playoff matchups; with no team picked the champion\'s year comes first', r);
    await p.click('#yr-playoffs [data-yr]'); ok(await p.waitForSelector('#modal-body img', { timeout: 8000 }).then(() => true, () => false), 'after the final: a picture of the playoffs'); await p.evaluate(() => DP.ui.closeModal(true));
    await p.evaluate(() => { DP.state.team = 'ROO'; }); await P.go(p, 'home', 20000); ok(await p.evaluate(() => !!document.querySelector('.yw-links a[href="#/records?view=review"]')), 'after the final: Home links to it');
  });
  at = D.addDays(reg[0].start, 364 - 20) + 'T16:00:00Z';
  await day('a new season', D.newSeason(at), at, 'ROO', async (p) => { await P.go(p, 'records?view=review', 20000); const m = await p.evaluate(() => document.querySelector('#main').innerText); ok(!P.JUNK.test(m) && !/Something went wrong/.test(m) && !/On top/i.test(m), 'a new season: nothing to tell yet, and it says so', m.slice(0, 400)); });
  await day('no value history', { files: { 'data/values.js': null } }, F.DP.meta.built + ':00Z', 'ROO', async (p) => { await P.go(p, 'records?view=review', 20000); ok(await ended(p) && !P.JUNK.test(await p.evaluate(() => document.querySelector('#rb-review').innerText)) && /year team months/.test(await cards(p)), 'no value history: the rest of the story is still there', await cards(p)); });
  await browser.close();
  console.log(fails ? fails + ' of ' + n + ' checks failed' : 'ok: ' + n + ' checks, ' + pics.length + ' pictures (' + pics.map((q) => q[0] + ' ' + (q[1] || []).join('x')).join(', ') + ')');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
