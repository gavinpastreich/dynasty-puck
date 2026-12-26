#!/usr/bin/env node
/* The time a bid adds, in a full room (42 players up): for every setting the commissioner has, the new end is what the rule says, to the
   millisecond. The rule is written out again here, in rule(), from the words on the Commissioner page; nothing of auction-core.js works it out.
   1. The engine by itself, on a clock of its own, so nights and long pauses take no time: at least a time left, a time added on (with and without
      a most), starting again, nothing added; with the overnight pause; with the whole room paused, also over a night; the settings changed while 42
      players are up; two bids in the same second; a bid that sets off other teams' max bids. Every end is also worked out again from the history alone.
   2. A server and three screens (a phone, a laptop, the board for a second screen) in real time: every setting, two teams at once, a bid in the last
      second, one after it, a pause. The same end on the server, in the history and on all three, the clock on the screen included, and after a reload.
   Usage: node tools/test/auction_clock_check.js   (about a minute; PORT, 8901 by default; ONLY=1 for the first part alone) */
'use strict';
const path = require('path'), A = require(path.join(__dirname, '../../assets/js/auction-core.js')), X = require('./auction_bots.js');
const S1 = 1000, M = 60e3, H = 3600e3, D = 24 * H, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0, ends = 0; const T0 = Date.now(), ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 40) console.log('  ✗ ' + m); } return !!c; };

// ---- the rule, said again. A night: { from, to } in minutes of the day, off: that place's distance from UTC in minutes (summer time all along here)
const night = (n, t) => { if (!n) return false; const m = (((Math.floor(t / M) + n.off) % 1440) + 1440) % 1440; return n.from < n.to ? m >= n.from && m < n.to : m >= n.from || m < n.to; };
const flip = (n, t) => { let x = (Math.floor(t / M) + 1) * M; while (night(n, x) === night(n, t)) x += M; return x; };   // the next minute it changes
const run = (n, t, ms) => { while (n && ms > 0) { const f = flip(n, t); if (night(n, t)) { t = f; continue; } if (t + ms <= f) break; ms -= f - t; t = f; } return t + ms; };
const ran = (n, a, b) => { let o = 0; while (a < b) { const f = n ? Math.min(b, flip(n, a)) : b; if (!night(n, a)) o += f - a; a = f; } return o; };
// was: the end before the bid, at: when the bid counted
const rule = (s, at, was) => {
  const n = s.night, x = s.ext * S1; if (!x) return was;
  if (s.mode === 'least') return Math.max(was, run(n, at, x));
  const e = run(n, Math.max(was, at), x); return s.most ? Math.max(was, Math.min(e, run(n, at, s.most * S1))) : e;
};
const patchOf = (s) => ({ extMode: s.mode, extSecs: s.ext, extMax: s.most || 0, sleep: s.night ? { on: true, from: s.night.from, to: s.night.to, tz: s.night.tz } : { on: false, from: 0, to: 480, tz: 'America/New_York' }, sleepBids: !!s.open });
const HRS = (ms) => (ms / H).toFixed(3) + ' h';

// ================================================================ 1. the engine
(function () {
  const NY = { from: 0, to: 480, off: -240, tz: 'America/New_York' }, LATE = { from: 23 * 60, to: 7 * 60, off: -240, tz: 'America/New_York' };
  const RULES = [
    { t: 'at least 12 hours left', mode: 'least', ext: 43200 }, { t: 'at least 15 minutes left', mode: 'least', ext: 900 }, { t: 'starts again (24 hours)', mode: 'least', ext: 86400 },
    { t: '2 hours added', mode: 'add', ext: 7200 }, { t: '6 hours added, up to 24', mode: 'add', ext: 21600, most: 86400 }, { t: 'nothing added', mode: 'least', ext: 0 }, { t: 'nothing added (add 0)', mode: 'add', ext: 0 },
    { t: 'at least 12 hours left, closed overnight', mode: 'least', ext: 43200, night: NY }, { t: 'at least 45 minutes left, closed overnight', mode: 'least', ext: 2700, night: NY }, { t: '2 hours added, open for bids overnight', mode: 'add', ext: 7200, night: NY, open: 1 },
    { t: '3 hours added, up to 20, closed 11 PM to 7 AM', mode: 'add', ext: 10800, most: 72000, night: LATE }
  ];
  const start = Date.UTC(2027, 6, 13, 14, 0), r = X.rng(X.hash('clocks')), doc = { id: 'clocks', settings: { openSecs: 86400, nomPerTeam: 3, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
    teams: Array.from({ length: 14 }, (_, i) => ({ t: 'T' + i, name: 'Team ' + i, budget: 900000, spots: 90 })), pool: Array.from({ length: 2000 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'CDG'[i % 3], nhl: 'TOR' })) };
  const S = A.create(doc, start); let at = start, cur = { mode: 'least', ext: S.settings.extSecs, most: 0 };
  const act = (t, a, when) => A.apply(S, { at: when || at, by: { t, c: !t }, a }), must = (t, a, when) => { const x = act(t, a, when); if (!x.ok) throw new Error(JSON.stringify(a) + ': ' + x.err); return x; };
  must(null, { type: 'cm.start' });
  const T = S.teams.map((x) => x.t), free = Object.keys(S.pool).filter((p) => A.available(S, p)); let k = 0;
  // the clocks as the history alone gives them: what every line that touches one says
  const book = {}; let read = 0; const n0 = () => S.log.length;
  const learn = () => {   // every new line of the history, by the rule
    for (; read < S.log.length; read++) { const e = S.log[read];
      if (e.k === 'open') book[e.l] = run(cur.night, e.at, S.settings.openSecs * S1);
      else if (/^(bid|auto)$/.test(e.k) && book[e.l + '.g'] !== e.at + '.' + (e.g || '')) { book[e.l + '.g'] = e.at + '.' + (e.g || ''); book[e.l] = rule(cur, e.at, book[e.l]); }
      else if (e.k === 'clock') book[e.l] = run(cur.night, S.paused ? S.paused.at : e.at, parseInt(e.x, 10) * S1);
      else if (e.k === 'sold') delete book[e.l];
      else if (e.k === 'pause') book._p = e.at;
      else if (e.k === 'resume') { S.lots.forEach((l) => { book[l.id] = run(cur.night, e.at, ran(cur.night, book._p, book[l.id])); }); delete book._p; }
    }
  };
  const all = (what) => { learn(); const bad = S.lots.filter((l) => l.ends !== book[l.id]); ends += S.lots.length; return ok(!bad.length, what + ': ' + bad.length + ' of ' + S.lots.length + ' clocks are not what the rule says, e.g. ' + bad.slice(0, 2).map((l) => l.id + ' off by ' + (l.ends - book[l.id]) / S1 + ' s')); };
  const setRule = (s, when) => { const was = cur; learn(); const x = act(null, { type: 'cm.settings', patch: patchOf(s) }, when); if (!x.ok && x.err !== 'Nothing changed') throw new Error(x.err); const t0 = S.paused ? S.paused.at : when || at; cur = s;
    // (time left stays time left when the night changes; nothing else about an open clock does)
    if (JSON.stringify(was.night) !== JSON.stringify(s.night)) Object.keys(book).filter((l) => /^L\d+$/.test(l)).forEach((l) => { if (book[l] > t0) book[l] = run(s.night, t0, ran(was.night, t0, book[l])); }); read = Math.max(read, 0); };
  const fill = () => { for (let i = 0; S.lots.length < 42 && i < 200; i++) { const t = T[i % 14]; if (!A.canNominate(S, t, at)) { while (k < free.length && !A.available(S, free[k])) k++; act(t, { type: 'nominate', pid: free[k++], amt: 100 }); } else { act(null, { type: 'cm.team', team: t, tok: 1 }); } } };
  const other = (L, not) => { let t; do t = T[Math.floor(r() * 14)]; while (t === L.by || t === not); return t; };
  fill(); all('42 put up');
  for (const s of RULES) {
    const n = 'engine, ' + s.t; fill(); setRule(s); all(n + ', set with 42 up'); ok(S.lots.length === 42, n + ': 42 players up (' + S.lots.length + ')');
    // clocks of every length, from half a second to two days and a half, then a bid on each
    const LEFT = [1, 5, 20, 60, 899, 900, 901, 2700, 3600, 7200, 10800, 21600, 43199, 43200, 43201, 72000, 86399, 86400, 90000, 216000];
    S.lots.forEach((l, i) => must(null, { type: 'cm.clock', lot: l.id, secs: LEFT[i % LEFT.length] })); all(n + ', clocks set by hand');
    const same = S.lots.map((l) => l.id); let quiet = 0;
    for (const id of same) {
      const L = A.lotById ? A.lotById(S, id) : S.lots.find((l) => l.id === id); if (!L) continue; const t = other(L), was = L.ends, sleeping = night(s.night, at); if (sleeping && !s.open) { const x = act(t, { type: 'bid', lot: id, pid: L.pid, amt: A.nextBid(S, L) }); ok(!x.ok && L.ends === was, n + ': closed overnight, a bid is refused and the clock stays'); quiet++; if (quiet > 3) break; continue; }
      const x = act(t, { type: 'bid', lot: id, pid: L.pid, amt: A.nextBid(S, L) }, at + Math.floor(r() * 400)); if (!x.ok) { ok(false, n + ': bid refused: ' + x.err); break; }
      const e = S.log[S.log.length - 1]; ok(L.ends === rule(s, e.at, was), n + ': ' + HRS(was - e.at) + ' left, then ' + HRS(L.ends - e.at) + ', the rule says ' + HRS(rule(s, e.at, was) - e.at));
      if (s.ext && s.mode === 'least' && !s.night) ok(L.ends - e.at >= s.ext * S1 && (L.ends === was || L.ends - e.at === s.ext * S1), n + ': never less than the time, and only then more');
      if (L.ends < was) ok(false, n + ': a bid took time away');
    }
    all(n + ', a bid on each');
    // two teams in the same second, and in the same millisecond: each bid counts once, the second one from what the first left
    at += 2 * S1; for (const dt of [0, 400]) { const L = S.lots[7], w0 = L.ends, a1 = other(L); if (night(s.night, at) && !s.open) break; must(a1, { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) }, at); const w1 = L.ends; must(other(L), { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) }, at + dt);
      ok(w1 === rule(s, at, w0) && L.ends === rule(s, at + dt, w1), n + ': two bids ' + dt + ' ms apart, each by the rule'); at += S1; }
    // a bid answered by two private max bids: one move, time once
    { const L = S.lots[9]; if (!(night(s.night, at) && !s.open)) { const b1 = other(L), b2 = other(L, b1); let b3; do b3 = other(L, b1); while (b3 === b2);
      must(b1, { type: 'max', pid: L.pid, amt: L.bid + 200 }); at += S1; must(b2, { type: 'max', pid: L.pid, amt: L.bid + 400 }); at += S1; const w = L.ends, was = L.n, amt = A.nextBid(S, L); must(b3, { type: 'bid', lot: L.id, pid: L.pid, amt }); ok(L.n > was + 1 && L.ends === rule(s, at, w), n + ': a bid that sets off ' + (L.n - was - 1) + ' more: the time is added once'); } }
    // the whole room paused for 20 minutes, and for 11 hours (over a night, if there is one): what was left is left
    for (const len of [20 * M, 11 * H]) { learn(); const left = S.lots.map((l) => ran(s.night, at, l.ends)); must(null, { type: 'cm.pause' }); at += len; ok(!act(other(S.lots[0]), { type: 'bid', lot: S.lots[0].id, pid: S.lots[0].pid, amt: A.nextBid(S, S.lots[0]) }).ok, n + ': no bid in a pause'); must(null, { type: 'cm.resume' });
      ok(S.lots.every((l, i) => ran(s.night, at, l.ends) === left[i]), n + ': a pause of ' + HRS(len) + ' leaves every clock what it had left'); all(n + ', after a pause of ' + HRS(len)); at += M; A.tick(S, at); learn(); fill(); }
    // on to the evening, half an hour before the night: bids there run over it
    if (s.night) { at = flip(s.night, night(s.night, at) ? flip(s.night, at) : at) - 30 * M; A.tick(S, at); learn(); fill(); all(n + ', the evening');
      for (const L of S.lots.slice(0, 20)) { must(other(L), { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) }); } all(n + ', bids half an hour before the night');
      const L = S.lots[3]; must(null, { type: 'cm.clock', lot: L.id, secs: 60 }); must(other(L), { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) }); const over = s.ext * S1 - 30 * M; if (s.mode === 'least') ok(L.ends === at + 30 * M + 8 * H + over, n + ': half an hour before the night, the rest of it in the morning');
      at += 2 * H; if (s.open) { must(other(L), { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) }); ok(!night(s.night, L.ends), n + ': a bid in the night adds time that runs by day'); } A.tick(S, at); all(n + ', at night'); at = flip(s.night, at) + 5 * M; A.tick(S, at); learn(); fill(); all(n + ', the next morning'); }
    at += H; A.tick(S, at); learn();
  }
  // the last moment: a bid 1 ms before the end counts, one 1 ms after it doesn't
  setRule(RULES[1]); fill(); { const L = S.lots.slice().sort((a, b) => a.ends - b.ends)[0]; const e0 = L.ends; must(other(L), { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) }, e0 - 1); ok(L.ends === e0 - 1 + 900 * S1, 'engine: a bid in the last millisecond counts and leaves the full 15 minutes');
    const Z = S.lots.slice().sort((a, b) => a.ends - b.ends)[0], x = act(other(Z), { type: 'bid', lot: Z.id, pid: Z.pid, amt: A.nextBid(S, Z) }, Z.ends + 1); A.tick(S, Z.ends + 1); ok(!x.ok && !S.lots.some((l) => l.id === Z.id) && S.done.some((d) => d.id === Z.id && d.by === Z.by && d.bid === Z.bid), 'engine: one a millisecond after the end doesn\'t, and he is sold to the team that led: ' + x.err); }
  console.log((fail ? '  ✗' : '  ✓') + ' the engine: ' + RULES.length + ' settings with 42 players up, ' + ends + ' clocks held against the rule' + (fail ? ' (' + fail + ' wrong)' : ''));
})();

// ================================================================ 2. a server and three screens
(async () => {
  if (process.env.ONLY === '1') return;
  const { chromium } = require('playwright'), PORT = +(process.env.PORT || 8901);
  const B = await require('./auction_busy')({ port: PORT, lots: 42, bids: 40, chat: 4, sold: 0, settings: { extSecs: 43200, extMode: 'least', futureCap: 'off' }, doc: (d) => { d.calls = []; d.teams.forEach((t) => { t.budget = 60000; t.spots = 40; delete t.cap; }); } });
  let br = null; const done = async () => { if (br) await br.close().catch(() => {}); B.stop(); };
  try {
    br = await chromium.launch(); const [P1, P2, P3, T1, T2, T3] = B.teams;
    const scr = await Promise.all([B.page(br, P1, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), B.page(br, P2), B.page(br, P3, { viewport: { width: 1920, height: 1080 } }, '#/auction-board')]), NAME = ['phone', 'laptop', 'board'];
    const card = '.aur-lot[data-l="ID"], .bd-lot[data-l="ID"]', view = () => B.view('cm'), lotOf = async (id) => (await view()).lots.find((l) => l.id === id), log = async (id) => (await B.call('GET', '/api/log?after=0', B.tok.cm)).log.filter((e) => e.l === id && /^(open|bid|auto)$/.test(e.k));
    const bid = async (t, id, how) => { const L = await lotOf(id); return B.act(t, { type: 'bid', lot: id, pid: L.pid, amt: L.bid + (how || 10) }); };
    // the same end on every screen, in what the page has and on the card, and a clock that says it (to the second under an hour, to the minute above)
    const on = async (id, e, what) => { const got = await Promise.all(scr.map((pg) => pg.waitForFunction(([s, i, x]) => { const L = DP.AU.v.lots.find((l) => l.id === i), c = [...document.querySelectorAll(s)].map((q) => q.querySelector('.aur-clk')).find(Boolean); return !!L && L.ends === x && !!c && c.dataset.ends === String(x); }, [card.split('ID').join(id), id, e], { timeout: 5000 }).then(() => 1, () => 0)));
      const say = await Promise.all(scr.map((pg) => pg.evaluate((s) => { const c = [...document.querySelectorAll(s)].map((q) => q.querySelector('.aur-clk')).find(Boolean); return c ? [c.textContent, +c.dataset.ends - DP.AU.now()] : ['', 0]; }, card.split('ID').join(id))));
      const off = say.map(([t, ms]) => { const u = { d: D, h: H, m: M, s: S1 }; let n = 0, small = D; t.replace(/(\d+)\s*([dhms])/g, (_, a, b) => { n += a * u[b]; small = u[b]; return ''; }); return t && Math.abs(n - ms) <= small + 1500; });
      ok(got.every(Boolean) && off.every(Boolean), what + ': the same end on every screen (' + NAME.map((n, i) => n + (got[i] ? '' : ': another') + ' "' + say[i][0] + '"').join(', ') + ')'); };
    const v0 = await view(); ok(v0.lots.length === 42, 'a server with 42 players up (' + v0.lots.length + ')');
    const now = new Date(), min = now.getUTCHours() * 60 + now.getUTCMinutes(), NIGHT = { from: (min + 120) % 1440, to: (min + 600) % 1440, off: 0, tz: 'UTC' }, SOON = [];
    const RULES = [
      { t: 'at least 12 hours left', mode: 'least', ext: 43200, left: [3600, 72000] }, { t: 'at least 45 seconds left', mode: 'least', ext: 45, left: [20, 600] }, { t: 'starts again (24 hours)', mode: 'least', ext: 86400, left: [7200, 80000] }, { t: '10 minutes added', mode: 'add', ext: 600, left: [30, 5400] },
      { t: '6 hours added, up to 24', mode: 'add', ext: 21600, most: 86400, left: [3600, 79200] }, { t: 'nothing added', mode: 'least', ext: 0, left: [900, 7200] }, { t: 'at least 12 hours left, closed from two hours on', mode: 'least', ext: 43200, night: NIGHT, left: [3600, 60000] }, { t: '3 hours added, closed from two hours on', mode: 'add', ext: 10800, night: NIGHT, left: [600, 7000] }
    ];
    let night0 = null;
    for (const s of RULES) {
      const n = 'live, ' + s.t, b4 = await view(); await B.must('cm', { type: 'cm.settings', patch: patchOf(s) }); const v = await view();
      ok(v.lots.every((l) => { const o = b4.lots.find((x) => x.id === l.id); return JSON.stringify(night0) === JSON.stringify(s.night) || (!night0 && !s.night) ? l.ends === o.ends : true; }), n + ': the 42 open clocks are as they were when the setting changes'); night0 = s.night || null;
      const ids = v.lots.slice(0, 2).map((l) => l.id);
      for (const [i, id] of ids.entries()) { await B.must('cm', { type: 'cm.clock', lot: id, secs: s.left[i] }); const w = await lotOf(id), t = [T1, T2, T3].find((x) => x !== w.by), r = await bid(t, id); if (!r.ok) { ok(false, n + ': ' + r.err); continue; }
        const L = await lotOf(id), e = (await log(id)).pop(); ok(L.ends === rule(s, e.at, w.ends) && Math.abs(e.at - Date.now()) < 3000, n + ': ' + s.left[i] + ' s left, a bid, then ' + ((L.ends - e.at) / S1).toFixed(3) + ' s; the rule says ' + ((rule(s, e.at, w.ends) - e.at) / S1).toFixed(3)); await on(id, L.ends, n); }
      const o = await view(); ok(o.lots.filter((l) => ids.indexOf(l.id) < 0).every((l) => (v.lots.find((x) => x.id === l.id) || {}).ends === l.ends), n + ': the other 40 clocks didn\'t move'); SOON.push(ids[0]);
    }
    // two teams at the same moment; a private max that answers; the last second
    const add = { mode: 'add', ext: 600 }, least = { mode: 'least', ext: 45 }; await B.must('cm', { type: 'cm.settings', patch: patchOf(add) }); let v = await view(); const X1 = v.lots[4];
    await B.must('cm', { type: 'cm.clock', lot: X1.id, secs: 300 }); let w = await lotOf(X1.id), two = [T1, T2, T3].filter((x) => x !== w.by).slice(0, 2), n1 = (await log(X1.id)).length; const rr = await Promise.all([B.act(two[0], { type: 'bid', lot: X1.id, pid: X1.pid, amt: w.bid + 10 }), B.act(two[1], { type: 'bid', lot: X1.id, pid: X1.pid, amt: w.bid + 20 })]);
    let es = (await log(X1.id)).slice(n1), L = await lotOf(X1.id); const byHand = es.filter((e) => e.k === 'bid'), want = byHand.reduce((x, e) => rule(add, e.at, x), w.ends); ok(byHand.length >= 1 && rr.some((x) => x.ok) && L.ends === want && (byHand.length < 2 || byHand[1].at - byHand[0].at < 1000), 'live, two teams at once: ' + byHand.length + ' bids within ' + (byHand.length > 1 ? byHand[1].at - byHand[0].at : 0) + ' ms, each adds its 10 minutes'); await on(X1.id, L.ends, 'live, two teams at once');
    await B.must('cm', { type: 'cm.settings', patch: patchOf(least) }); const X2 = v.lots[5]; await B.must('cm', { type: 'cm.clock', lot: X2.id, secs: 3 }); w = await lotOf(X2.id); await sleep(w.ends - Date.now() - 500); const r1 = await bid([T1, T2, T3].find((x) => x !== w.by), X2.id); L = await lotOf(X2.id); const e2 = (await log(X2.id)).pop();
    ok(r1.ok && w.ends - e2.at > 0 && w.ends - e2.at < 1000 && L.ends === e2.at + 45 * S1, 'live, a bid with ' + (w.ends - e2.at) + ' ms left counts, and leaves 45 seconds'); await on(X2.id, L.ends, 'live, a bid in the last second');
    const X3 = v.lots[6]; await B.must('cm', { type: 'cm.clock', lot: X3.id, secs: 2 }); w = await lotOf(X3.id); await sleep(w.ends - Date.now() + 30); const r2 = await B.act([T1, T2, T3].find((x) => x !== w.by), { type: 'bid', lot: X3.id, pid: X3.pid, amt: w.bid + 10 }); const sold = (await view()).done.find((d) => d.id === X3.id); ok(!r2.ok && sold && sold.by === w.by && sold.bid === w.bid, 'live, a bid just after the end doesn\'t count (' + r2.err + '), and he is the leader\'s');
    // the room paused for three seconds: everything moves by exactly that long
    const p0 = await view(); await B.must('cm', { type: 'cm.pause', why: 'a test' }); await sleep(3000); await B.must('cm', { type: 'cm.resume' }); const p1 = await view(), pl = (await B.call('GET', '/api/log?after=' + p0.seq, B.tok.cm)).log, len = pl.find((e) => e.k === 'resume').at - pl.find((e) => e.k === 'pause').at;
    ok(len >= 3000 && p1.lots.length > 30 && p1.lots.every((l) => l.ends - p0.lots.find((x) => x.id === l.id).ends === len), 'live, a pause of ' + len + ' ms: all ' + p1.lots.length + ' clocks end exactly that much later');
    // after a reload: every clock on every screen, and in the pages' own history
    await Promise.all(scr.map((pg) => pg.reload())); await Promise.all(scr.map((pg) => pg.waitForFunction(() => window.DP && DP.AU && DP.AU.live === 'live' && document.querySelectorAll('.aur-clk[data-ends]').length > 10, null, { timeout: 20000 })));
    const vs = await view(), end = {}; vs.lots.forEach((l) => { end[l.id] = l.ends; }); const back = await Promise.all(scr.map((pg) => pg.evaluate((x) => { const c = [...document.querySelectorAll('.aur-lot[data-l], .bd-lot[data-l]')].filter((q) => q.querySelector('.aur-clk')); return [DP.AU.v.lots.filter((l) => x[l.id] === l.ends).length, c.filter((q) => +q.querySelector('.aur-clk').dataset.ends === x[q.dataset.l]).length, c.length]; }, end)));
    ok(back.every((x) => x[0] === vs.lots.length && x[1] === x[2]) && back[0][2] === vs.lots.length && back[1][2] === vs.lots.length, 'live, after a reload every clock is the server\'s: ' + NAME.map((n, i) => n + ' ' + back[i][1] + ' of ' + back[i][2]).join(', '));
    ok(!B.errs.length, 'no errors on the pages: ' + B.errs.slice(0, 3).join(' | '));
    console.log((fail ? '  ✗' : '  ✓') + ' a server and three screens: ' + RULES.length + ' settings, two teams at once, the last second, a pause, a reload');
  } catch (e) { fail++; console.log('  ✗ stopped: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' ')); }
  await done();
})().then(() => { console.log((fail ? '❌' : '✅') + ' The time a bid adds: ' + pass + ' checks passed, ' + fail + ' failed (' + Math.round((Date.now() - T0) / 1000) + ' s)'); process.exit(fail ? 1 : 0); });
