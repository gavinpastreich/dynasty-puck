// node tools/test/auction_words_check.js   (needs Playwright; about 40 seconds)
// What the auction's pages say in words and numbers, on auctions the computer played (check_auction_mocks.js, on next summer's
// pool): one with a commissioner who corrects things, in the middle and finished, and a live night in the middle. "How it went",
// the Market, My plan and Contract calls are read off the screen; every number is worked out here again from the public bid
// history and the sales, with none of the pages' code, and who is named first has to be first: those level with it are named too.
const fs = require('fs'), path = require('path'), os = require('os');
const K = require('./page_kit.js'), M = require('./check_auction_mocks.js'), A = require('../../assets/js/auction-core.js');
const T0 = Date.now(), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-words-')); let n = 0, bad = 0;
const ok = (c, m, x) => { n++; if (c) return; bad++; console.log('✗ ' + m + (x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 500))); };
const cp = (x) => JSON.parse(JSON.stringify(x)), sum = (L, f) => L.reduce((s, x) => s + f(x), 0), fm = (c) => '$' + (c / 100).toFixed(c % 10 ? 2 : 1) + 'M', pc = (r) => { const p = Math.round((r - 1) * 100); return (p > 0 ? '+' : p < 0 ? '-' : '') + Math.abs(p) + '%'; };
const POS = (p) => (/^G/.test(p) ? 'G' : /^(LD|RD|D)/.test(p) ? 'D' : 'F'), WORD = { F: 'Forwards', D: 'Defense', G: 'Goalies' };

// ---- an auction, played again from its moves: whole, and to the middle (half of the sales made, somebody up, then a pause)
function states(i, seed) {
  M.run(M.SETUPS[i - 1], seed, { dump: DIR });
  const L = fs.readFileSync(path.join(DIR, 'mock-' + i + '-' + seed + '.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), recs = L.filter((l) => l.r).map((l) => l.r), kept = (S) => S.done.filter((d) => !d.ret && !d.void).length;
  const play = (stop) => { const S = cp(L[0].base); let at = 0; for (const r of recs) { const x = cp(r); at = x.at; if (x.tick) A.tick(S, x.at); else A.apply(S, x); if (stop && stop(S)) break; } return { S, at }; };
  const end = play(), half = kept(end.S) / 2, mid = play((S) => S.status === 'live' && S.lots.length && kept(S) >= half);
  A.apply(mid.S, { at: mid.at, by: { t: null, c: 1 }, a: { type: 'cm.pause' } }); return { mid, end };
}
// ---- the same auction by our own sums: the bids that count, by player; the sales; each team's money, spots and the most it can bid
function count(S) {
  const by = {}, P = S.pool, set = S.settings, nm = (t) => S.teams.find((x) => x.t === t).name; S.log.forEach((e) => { if (e.l && ['open', 'bid', 'auto', 'cm'].includes(e.k) && !e.u) (by[e.l] = by[e.l] || []).push(e); });
  const bidsOf = (d) => { if (by[d.id] || !d.cm || !d.n) return by[d.id] || []; const was = S.done.slice(0, S.done.indexOf(d)).reverse().find((z) => z.pid === d.pid && z.ret && by[z.id]); return was ? by[was.id] : []; };
  const sales = S.done.filter((d) => !d.ret && !d.void).map((d) => ({ d, p: P[d.pid], b: bidsOf(d), by: d.by, bid: d.bid, pay: d.pay, nom: d.nomBy, sold: 1 })), all = sales.concat(S.lots.map((l) => ({ p: P[l.pid], b: by[l.id] || [], nom: l.nomBy }))).filter((x) => x.b.length);
  sales.forEach((x) => { const o = x.b.filter((e) => e.t !== x.by), top = Math.max(0, ...o.map((e) => e.a)); x.second = top ? o.filter((e) => e.a === top).pop().t : null; });   // (the last line at that price is the team that led there)
  const pay = (t, pid, bid) => (P[pid].htd === t && set.htdPct ? Math.max(Math.min(bid, set.minSalary), Math.round(bid * (100 - set.htdPct) / 100)) : bid);
  const teams = S.teams.map((t) => {
    const won = sales.filter((x) => x.by === t.t), up = S.lots.filter((l) => l.by === t.t), spots = t.spots - won.length - up.length, money = t.budget - sum(won, (x) => x.pay) - sum(up, (l) => pay(t.t, l.pid, l.bid));
    const most = spots > 0 ? Math.max(0, money - (set.reserve ? (spots - 1) * set.minBid + sum(up, (l) => Math.max(0, set.minBid - pay(t.t, l.pid, l.bid))) : 0)) : 0;
    return { t: t.t, n: t.name, won, up, spots, money, most, bids: sum(all, (x) => x.b.filter((e) => e.t === t.t).length), on: all.filter((x) => x.b.some((e) => e.t === t.t)).length, second: sales.filter((x) => x.second === t.t).length, nom: all.filter((x) => x.nom === t.t).length };
  });
  return { S, P, set, nm, sales, all, teams, pay, rated: sales.filter((x) => x.p.v && (x.b.length || !x.d.cm)) };
}
// the first by f, and "Level with" the others: { x, level }
const first = (L, f, name) => { const m = Math.max(...L.map(f)), W = L.filter((x) => Math.abs(f(x) - m) < 1e-9); return { W, m, says: (text, at) => W.some((x) => at(x, text) && W.filter((y) => y !== x).length === (/Level with/.test(text) ? 1 : 0) * (W.length - 1) && (W.length > 4 || W.every((y) => y === x || text.split('Level with')[1].includes(name(y))))) }; };

function recap(C, T, text, w) {
  const has = (id, ...x) => x.forEach((y) => ok(text[id] && text[id].includes(y), w + '"' + y + '" in How it went, ' + id, text[id] && text[id].slice(0, 400))), R = C.sales, tot = sum(R, (x) => x.pay), bids = sum(C.all, (x) => x.b.length), item = (id, top) => (T[id].find((x) => x.toLowerCase().startsWith(top.toLowerCase())) || '').slice(top.length + 1);
  has('sum', 'Players sold ' + R.length, 'In salary handed out ' + fm(tot), 'Contract years ' + sum(R, (x) => x.d.term), 'Average salary ' + fm(Math.round(tot / R.length)), 'Teams that bought somebody ' + new Set(R.map((x) => x.by)).size + ' of ' + C.teams.length); ok(new RegExp('Bids(, with \\d+ still up)? ' + bids + ' ').test(text.sum), w + bids + ' bids', text.sum.slice(0, 200));
  const F = (L, f, name, id, top, at) => { const x = first(L, f, name), t = item(id, top); ok(x.says(t, at), w + top + ': ' + x.W.map(name).slice(0, 5).join(' = ') + ' (' + x.m + ')', t); }, pl = (x) => x.p.n + ' (' + C.nm(x.by) + ')';
  F(R, (x) => x.bid, pl, 'sum', 'Highest bid', (x, t) => t.startsWith(x.p.n + ', ' + fm(x.bid) + ' ' + C.nm(x.by)));
  F(C.teams, (x) => x.bids, (x) => x.n, 'bid', 'Most bids', (x, t) => t.startsWith(x.n + ', ' + x.bids + ' On ' + x.on + ' players. Won ' + x.won.length));
  F(C.teams, (x) => x.second, (x) => x.n, 'bid', 'Second place most often', (x, t) => t.startsWith(x.n + ', ' + x.second + ' times'));
  F(C.teams, (x) => x.nom, (x) => x.n, 'bid', 'Put up the most players', (x, t) => t.startsWith(x.n + ', ' + x.nom));
  F(C.teams.filter((x) => x.won.length > 1 && x.won.every((y) => y.b.length)), (x) => -x.bids / x.won.length, (x) => x.n, 'bid', 'Least fuss', (x, t) => t.startsWith(x.n + ', ' + x.won.length + ' players with ' + x.bids + ' bids'));
  // (the three shares add up to 100: each rounded by itself, they said 44, 52 and 5)
  const paid = ['F', 'D', 'G'].map((k) => sum(R.filter((x) => POS(x.p.pos) === k), (y) => y.pay) * 100), pct = paid.map((p) => Math.floor(p / tot)), by = [0, 1, 2].sort((i, j) => paid[j] % tot - paid[i] % tot || i - j); for (let i = 0; pct[0] + pct[1] + pct[2] < 100; i++) pct[by[i]]++;
  { const said = (text.pos.match(/(\d+)% of the money/g) || []).map((x) => +x.match(/\d+/)[0]); ok(paid.filter((p) => p).length !== said.length || sum(said, (x) => x) === 100, w + 'the shares of the money add up to 100: ' + said.join(' + '), said); }
  ['F', 'D', 'G'].forEach((k, i) => { const L = R.filter((x) => POS(x.p.pos) === k); if (L.length) F(L, (x) => x.pay, pl, 'pos', WORD[k], (x, t) => t.startsWith(fm(sum(L, (y) => y.pay)) + ' for ' + L.length + ' player' + (L.length > 1 ? 's ' : ' ') + pct[i] + '% of the money. Most: ' + x.p.n + ', ' + fm(x.pay) + ' to ' + C.nm(x.by))); });
  const f = R.filter((x) => x.second).sort((a, b) => b.b.length - a.b.length || b.bid - a.bid)[0]; has('fight', f.p.n, f.b.length + ' bids from ' + new Set(f.b.map((e) => e.t)).size + ' teams, and ' + C.nm(f.by) + ' had the last word at ');
  if (C.S.status !== 'done') ok(!text.est && !/estimate/i.test(Object.values(text).join(' ')), w + 'no estimate before it is over', text.est);
  else {
    const D = (x) => x.bid - x.p.v, E = C.rated.slice().sort((a, b) => D(a) - D(b)), r = sum(E, (x) => x.bid) / sum(E, (x) => x.p.v); has('est', 'Winning bids ' + fm(sum(E, (x) => x.bid)), 'HQ\'s estimates for them ' + fm(sum(E, (x) => x.p.v)), pc(r));
    if (D(E[0]) < 0) has('est', fm(-D(E[0])) + ' under'); if (D(E[E.length - 1]) > 0) has('est', fm(D(E[E.length - 1])) + ' over');
  }
  C.teams.filter((x) => x.won.length).forEach((x) => has('all', x.won.length + ' player' + (x.won.length > 1 ? 's' : '') + ' for ' + fm(sum(x.won, (y) => y.pay)) + ', ' + sum(x.won, (y) => y.d.term) + ' contract year'));
}
function market(C, m, w) {
  const open = C.teams.filter((x) => x.spots > 0), spots = sum(open, (x) => x.spots), money = sum(open, (x) => Math.max(0, x.money)), full = C.teams.some((x) => x.spots < 1 && x.money > 0), tile = (a) => m.tiles.find((x) => x.startsWith(a)) || '', N = C.sales.length, tot = sum(C.sales, (x) => x.bid);
  const gone = new Set(C.sales.map((x) => x.d.pid).concat(C.S.lots.map((l) => l.pid))), left = Object.values(C.P).filter((q) => !gone.has(q.id) && !q.out);
  ok(tile('Sold') === 'Sold ' + N + ' for ' + fm(tot) + ' in winning bids', w + 'Market: sold', tile('Sold')); ok(tile('Average price') === 'Average price ' + fm(Math.round(tot / N)) + ' of the ' + N + ' winning bids', w + 'Market: the average', tile('Average price'));
  ok(tile('Cap space left') === 'Cap space left ' + fm(money) + ' for ' + spots + ' open spots, league-wide' + (full ? '; teams that are full don\'t count' : ''), w + 'Market: money', tile('Cap space left')); ok(tile('Still in the pool') === 'Still in the pool ' + left.length + ' and ' + C.S.lots.length + ' player' + (C.S.lots.length === 1 ? '' : 's') + ' up now', w + 'Market: ' + left.length + ' in the pool', tile('Still in the pool'));
  ['F', 'D', 'G'].forEach((k) => { const L = C.sales.filter((x) => POS(x.p.pos) === k), r = m.pos.find((y) => y.startsWith(WORD[k])) || ''; ok(r === [WORD[k], L.length, L.length ? fm(Math.round(sum(L, (x) => x.bid) / L.length)) : '–', L.length ? fm(Math.max(...L.map((x) => x.bid))) : '–', C.S.lots.filter((l) => POS(C.P[l.pid].pos) === k).length, left.filter((q) => POS(q.pos) === k).length].join(' '), w + 'Market: ' + WORD[k], r); });
  const top = C.sales.slice().sort((a, b) => b.bid - a.bid); ok(m.top.length === Math.min(10, N) && m.top.every((t, i) => t.includes(' for ' + fm(top[i].bid) + ', ')), w + 'Market: the highest winning bids, highest first', m.top);
  C.teams.forEach((x) => { const r = m.need.find((y) => y.includes(x.n)) || ''; ok(r.includes(x.n + ' ' + [fm(x.money), x.spots, fm(x.most), x.spots > 0 ? fm(Math.max(0, Math.round(x.money / x.spots))) : '–'].join(' ') + ' '), w + 'Market: ' + x.n + ' has ' + fm(x.money) + ', ' + x.spots + ' spots, bids up to ' + fm(x.most), r); });
}
// ---- the Rules page and the folded line over the settings, with one setting after another changed: [change, what has to be said, what may not be]
const NY = { on: true, from: 0, to: 480, tz: 'America/New_York' };
const SAYS = [
  [{}, /The clock starts at 24 h; any new high bid leaves at least 12 h on it\. The commissioner can change the clocks while it runs/, /when it's your turn/, /24 h for a new player.*3 players up per team · clocks stop from 12:00 AM to 8:00 AM New York time$/],
  [{ lockRules: true }, /The rules are locked/, /The commissioner can change the clocks|change any setting/, /locked at the start/],
  [{ extSecs: 0 }, /The clock starts at 24 h; a new high bid adds nothing\./, /can change both/, /a new high bid adds nothing/],
  [{ sleepBids: false }, /Nobody can bid or put a player up then, and nothing closes until morning/, /Bids still count overnight/, /New York time, no bids then/],
  [{ sleep: Object.assign({}, NY, { on: false }) }, /Max bids, a nomination queue/, /[Oo]vernight/, /no overnight pause/],
  [{ stepTiers: [[500, 25], [1000, 50]] }, /at least \$0\.1M over the current one, from \$5\.0M at least \$0\.25M, from \$10\.0M at least \$0\.5M\./, /bigger from/, /in steps of \$0\.1M \(\$0\.25M from \$5\.0M, \$0\.5M from \$10\.0M\)/],
  [{ minBid: 50 }, /never under \$0\.9M; a smaller bid is paid as it is.*Under \$1\.0M 1 2/, null, /bids from \$0\.5M/],
  [{ htdPct: 0 }, /Budgets, open spots and contract years are/, /[Hh]ometown/, /./],
  [{ caps: [] }, /Each team has a budget for 20\d\d-\d\d, set by the commissioner/, /cap space for|Later seasons/, /./],
  [{ caps: [11350], futureCap: 'block' }, /This auction has no cap for them, so no bid is checked against one/, /is refused\. Can bid/, /./],
  [{ futureCap: 'off' }, /The room doesn't check a bid against them/, /warns you when a bid would put you over/, /./],
  [{ reserve: false }, /Nothing is kept for your other open spots/, /It keeps \$/, /./],
  [{ startAt: 1815400800000, callsBy: 1815300000000 }, /can change them until [A-Z][a-z]{2}, [A-Z][a-z]{2} \d/, /until the auction opens/, /./],
  [{ startAt: 1815400800000, callsBy: 1815500000000 }, /can change them until the auction opens/, null, /./],   // (the opening closes the calls: a later time says nothing)
  [{ callsWho: 'cm', callsDef: 'pool' }, /The commissioner enters every team's calls.*A call nobody made by the start: he is let go/, /default call stands|Each team makes its own/, /./],
  [{ nomPerTeam: 0 }, /The commissioner puts the players up: teams have no nominations/, /Nomination queue|starts with 0/, /only you put players up/],
  [{ nomMode: 'turns' }, /Teams nominate in turn.*when your turn comes, with the room closed too.*outbid, when it's your turn and/, /about to run out|starts with 3/, /teams put players up in turns ·/],
  [{ nomMode: 'turns', nomSecs: 7200 }, /A team has 2 h to nominate before its turn passes.*or only if it's about to run out/, null, /in turns, 2 h each/]
];
async function rulesSay(browser, st, errs) {
  const me = st.S.teams[0].t, P = Object.assign(cp(st.S), { you: me, seen: st.at + 60000 }); Object.assign(P.settings, { sleep: NY, openSecs: 86400, extSecs: 43200, nomPerTeam: 3, htdPct: 10, minSalary: 90 });
  const O = await K.open({ browser, team: me, size: { width: 1400, height: 1000 } }), pg = O.page, was = cp(P.settings); errs.push(O.errs); pg.setDefaultTimeout(15000); await pg.clock.install({ time: st.at + 60000 });
  await pg.evaluate(([P, t]) => { localStorage.setItem('dp_aur_practice', JSON.stringify(P)); localStorage.setItem('dp_aur_conn', JSON.stringify({ mode: 'practice', me: { t, c: true } })); }, [P, me]); await pg.reload(); await pg.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'));
  await K.go(pg, 'auction-rules', 15000); await pg.waitForSelector('.aur-rules');
  for (const [patch, yes, no, line] of SAYS) {
    const [text, l] = await pg.evaluate(async ([patch, back]) => {   // (changed the way the commissioner does, and back after it)
      const put = async (x) => { const r = await DP.AU.act({ type: 'cm.settings', patch: x, force: true }); return !r || r.ok || /Nothing changed/.test(r.err) ? '' : r.err; }, e = await put(patch);
      DP.pages['auction-rules'].render(document.querySelector('#main')); const o = [(e || '') + document.querySelector('#aur-rl').innerText.replace(/\s+/g, ' ').replace(/ ([;,.])/g, '$1'), DP.AU.h.rulesLine(DP.AU.v.settings)]; await put(back); return o;
    }, [patch, Object.fromEntries(Object.keys(patch).map((k) => [k, was[k]]))]), w = 'the rules with ' + JSON.stringify(patch) + ': ';
    ok(yes.test(text), w + 'say ' + yes, text.slice(0, 1500)); ok(!no || !no.test(text), w + 'don\'t say ' + no, (no && no.exec(text) || [])[0]); ok(line.test(l), w + 'the line', l);
  }
  await O.ctx.close();
}
(async () => {
  const X = states(27, 5), Y = states(15, 5), browser = await K.chromium.launch(), errs = []; let wonAny = 0;
  const flat = () => { const s = (e) => e.innerText.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim(), o = { text: {}, items: {} }; document.querySelectorAll('.yr-card').forEach((c) => { const k = c.id.slice(4); o.text[k] = [...c.querySelectorAll('.stat, li, .yr-lead')].map(s).join(' | ') + ' '; o.items[k] = [...c.querySelectorAll('li')].map((l) => s(l.lastElementChild)); }); return o; };
  for (const [w, st] of [['corrected, in the middle: ', X.mid], ['corrected, finished: ', X.end], ['a live night, in the middle: ', Y.mid]]) {
    // (whose plan: a team that leads on somebody and has won somebody, if there is one; of those the one with the most spots left)
    const C = count(st.S), hasWon = (t) => st.S.done.some((d) => !d.ret && !d.void && (d.to || d.by) === t), me = C.teams.slice().sort((a, b) => (st.S.status === 'done' ? 0 : !!b.up.length - !!a.up.length || hasWon(b.t) - hasWon(a.t)) || b.spots - a.spots)[0].t, P = Object.assign(cp(st.S), { you: me, seen: st.at + 60000 });
    const O = await K.open({ browser, team: me, size: { width: 1400, height: 1000 } }), pg = O.page; errs.push(O.errs); pg.setDefaultTimeout(15000); await pg.clock.install({ time: st.at + 60000 });
    await pg.evaluate(([P, t]) => { localStorage.setItem('dp_aur_practice', JSON.stringify(P)); localStorage.setItem('dp_aur_conn', JSON.stringify({ mode: 'practice', me: { t, c: true } })); }, [P, me]); await pg.reload(); await pg.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'));
    await K.go(pg, 'auction-recap', 15000); await pg.waitForSelector('#arc-all'); const r = await pg.evaluate(flat); recap(C, r.items, r.text, w);
    await K.go(pg, 'auction-market', 15000); market(C, await pg.evaluate(() => { const s = (e) => e.innerText.replace(/\s+/g, ' ').trim(), card = (h) => [...document.querySelectorAll('#aur-mk .card')].find((c) => c.querySelector('h2') && c.querySelector('h2').textContent === h), rows = (h) => [...card(h).querySelectorAll('tbody tr')].map(s); return { tiles: [...document.querySelectorAll('#aur-mk .stat')].map(s), pos: rows('Sold by position'), need: rows('What each team still needs'), top: [...card('Highest winning bids').querySelectorAll('li')].map(s) }; }), w);
    // the history's own line on what was sold; the calls nobody made aren't "made"
    await K.go(pg, 'auction-log', 15000); const lg = await pg.innerText('#aur-res'); ok(lg.startsWith(C.sales.length + ' sold for ' + fm(sum(C.sales, (x) => x.pay)) + ' in salary') && / so far/.test(lg) === (st.S.status !== 'done'), w + 'the history: sold for how much', lg.slice(0, 90));
    const zn = await pg.evaluate(() => new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName').value), lz = await pg.innerText('#aur-lt p'); ok(lz.includes('newest first, the times in ' + zn + '.'), w + 'the history says whose times they are (' + zn + '), as How it went says the league\'s', lz);
    if (st.S.calls.some((c) => c.by === 'd')) { await K.go(pg, 'auction-calls', 15000); const c = await pg.evaluate(() => [...document.querySelectorAll('[data-cteam]')].map((b) => [b.dataset.cteam, b.closest('tr').children[1].textContent])); ok(c.length === C.teams.length && c.every(([t, x]) => { const L = st.S.calls.filter((y) => y.t === t); return x === (L.length ? L.filter((y) => y.pick != null && y.by !== 'd').length + '/' + L.length : '–'); }), w + 'Contract calls: those nobody made aren\'t counted as made', c); }
    // My plan, with one the team leads, two that are up, two still in the pool: what it costs, and who counts at more than the target
    if (st.S.status !== 'done') {
      const id = [...st.S.lots.filter((l) => l.by === me).slice(0, 1), ...st.S.lots.filter((l) => l.by !== me).slice(0, 2)].map((l) => l.pid), pool = Object.values(C.P).filter((q) => q.v && !st.S.lots.some((l) => l.pid === q.id) && !st.S.done.some((d) => d.pid === q.id && !d.ret && !d.void)).sort((a, b) => b.v - a.v).slice(0, 2).map((q) => q.id), L = id.concat(pool);
      // (no price typed: each counts at the minimum bid, or at what leading costs now)
      let cost = 0; const over = []; L.forEach((pid) => { const l = st.S.lots.find((x) => x.pid === pid), now = !l ? 0 : l.by === me ? l.bid : A.nextBid(st.S, l); if (now > C.set.minBid) over.push(C.P[pid].n); cost += C.pay(me, pid, Math.max(C.set.minBid, now)); });
      await pg.evaluate(([t, L]) => DP.myPlan.add(t, L.map((id) => ({ id, n: DP.AU.pool[id].n }))), [me, L]); await K.go(pg, 'auction-plan', 15000); const s = (await pg.innerText('#aur-gps')).replace(/\s+/g, ' ');
      ok(s.includes('What your plan costs ' + fm(cost) + ' of '), w + 'My plan costs ' + fm(cost), s.slice(0, 420)); ok(over.length ? new RegExp(over.join('.*') + ' counts? at what leading costs now\\.').test(s) : !/leading costs now/.test(s), w + 'My plan: past the minimum bid already: ' + (over.join(', ') || 'nobody'), s.slice(-300));
      // (who is signed now: the contracts, the calls and the players won. Those won were left out, next to a Market that counts them)
      const has = { F: 0, D: 0, G: 0 }, won = st.S.done.filter((d) => !d.ret && !d.void && (d.to || d.by) === me); won.forEach((d) => has[POS(C.P[d.pid].pos)]++);
      A.team(st.S, me).cap.sheet.forEach((r) => { if (r.c[0] > 0 && !st.S.calls.some((c) => c.id === r.id)) has[POS(r.pos)]++; }); st.S.calls.forEach((c) => { if ((c.to || c.t) === me && (c.pick == null ? c.proj : c.pick) > 0) has[POS(c.pos)]++; });
      const line = 'now: ' + ['F', 'D', 'G'].map((k) => has[k] + ' ' + k).join(', '), body = (await pg.innerText('#main')).replace(/\s+/g, ' '); wonAny += won.length; ok(body.includes(line), w + 'My plan: signed ' + line + ', ' + won.length + ' of them won here', (body.match(/Signed for [^.]*/) || [''])[0]);
    } else ok(await K.go(pg, 'auction-plan', 15000).then(() => pg.isHidden('#aur-gpq')), w + 'My plan: nobody to add any more');
    await O.ctx.close();
  }
  await rulesSay(browser, X.mid, errs);
  ok(wonAny, 'My plan was read for a team that had won somebody'); await browser.close(); ok(!errs.flat().length, 'no errors', errs.flat().slice(0, 3)); fs.rmSync(DIR, { recursive: true, force: true });
  console.log((bad ? bad + ' of ' + n + ' checks failed' : 'The auction in words: all ' + n + ' checks passed') + ', ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
