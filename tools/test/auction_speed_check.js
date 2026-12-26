#!/usr/bin/env node
/* How fast a bid is on everybody else's screen: a server, a full room (42 players up, 200 lines of activity and more) and fifteen
   real pages at once: six phones (one of them four times as slow), eight laptops and the board on a second screen. A team presses its
   "Bid" button on its own page, and every page says when the new price and the new clock stood on it.

     node tools/test/auction_speed_check.js            about a minute; PORT=8901, and the next one for the line between them
     --long            the slow lines too (80 and 250 ms each way), about two minutes

   Measured from the press: until the server's answer is back on the page that pressed, until the news of it has reached the others (fifteen
   more connections, with no page behind them), and until each other page shows it (the picture after the change). Single bids first, then ten within a second on ten players by ten teams. The pages reach the server over a
   line that holds everything back by so many milliseconds each way (0 = as at home on the same network).
   On a line without delay it fails when half the screens need over 300 ms or one needs over a second (the slow phone: two). All
   fifteen pages and the server share one machine here, so a busy one is slower than fifteen people's own: a series over the limit
   is measured again, up to three times, before it counts, and on a machine that other programs keep busy it is shown without counting. It also holds the size of the message a bid sends: a page that has the room gets
   only what changed (A.leave in auction-core.js). */
'use strict';
const net = require('net'), { chromium } = require('playwright');
const PORT = +(process.env.PORT || 8901), LONG = process.argv.includes('--long'), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), T0 = Date.now();
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } return !!c; };
const at = (L, q) => { const s = L.slice().sort((a, b) => a - b); return s.length ? Math.round(s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]) : NaN; }, stat = (L) => 'median ' + at(L, 0.5) + ', 95% within ' + at(L, 0.95) + ', slowest ' + at(L, 1) + ' ms';

// a line between the pages and the server: every piece arrives wait() ms later, in order, and opening one takes a trip there and back first
function line(from, to, wait) {
  const srv = net.createServer((a) => {
    a.setNoDelay(true); const b = net.connect({ port: to, host: 'localhost' }); b.setNoDelay(true); const t0 = Date.now() + 2 * wait();
    const pipe = (x, y, first) => { let last = 0; x.on('data', (d) => { last = Math.max(last, first ? t0 : 0, Date.now() + wait()); const w = last - Date.now(); if (w > 0) setTimeout(() => { if (y.writable) y.write(d); }, w); else y.write(d); }); x.on('end', () => setTimeout(() => y.end(), Math.max(0, last - Date.now()) + 5)); x.on('error', () => y.destroy()); };
    pipe(a, b, true); pipe(b, a);
  });
  return new Promise((r) => srv.listen(from, 'localhost', () => r(srv)));
}
// in every page: when a player's card (the room's, a phone's, the board's) shows another price, and another clock, than before the press
function eye() {
  const T = window.__spy = { want: {}, saw: {}, press: {}, back: {} }, real = window.fetch, U = DP.U, toast = U.toast; U.toast = function (m) { T.said = m; return toast.apply(U, arguments); };
  window.fetch = function (u, o) { const a = /\/api\/act$/.test(String(u)) && o && o.body ? JSON.parse(o.body).a : null, p = real.apply(this, arguments); if (a && a.lot) p.then((r) => { T.back[a.lot] = [Date.now(), r.status]; }); return p; };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-quick]'); if (b) T.press[b.dataset.quick] = Date.now(); }, true);
  const look = () => { Object.keys(T.want).forEach((id) => {
    if (T.saw[id]) return; const w = T.want[id], c = document.querySelector('.aur-lot[data-l="' + id + '"], .bd-lot[data-l="' + id + '"]'), k = c && c.querySelector('.aur-clk'), b = c && c.querySelector('.aur-bid, .bd-a');
    if (k && b && b.textContent.indexOf(w[0]) < 0 && k.dataset.ends && k.dataset.ends !== w[1]) { T.saw[id] = [0, k.dataset.ends]; requestAnimationFrame(() => { T.saw[id][0] = Date.now(); }); } }); };
  const on = () => new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-ends', 'data-l'] }); if (document.documentElement) on(); else document.addEventListener('DOMContentLoaded', on);
}

// (other programs at work on this machine before the first page is open: too slow then says nothing about the room, so the times are shown and not judged)
const CPUS = require('os').cpus().length, LOAD = require('os').loadavg()[0], BUSY = LOAD > CPUS * 0.8;

(async () => {
  // (a day left after every bid: each one moves the clock, and the card from its place to the end of the list, the most there is to redraw)
  const B = await require('./auction_busy')({ port: PORT, lots: 42, bids: 215, chat: 20, sold: 4, settings: { openSecs: 86400, extSecs: 86400, extMode: 'least', futureCap: 'off' }, doc: (d) => { d.teams.forEach((t) => { t.budget += 60000; t.spots = 40; if (t.cap) t.cap.adj = t.cap.adj.map((a) => (a || 0) + 60000); }); } });   // (nobody runs out of money)
  let ms = 0, br = null, lineSrv = null; const url0 = B.url, far = 'http://localhost:' + (PORT + 1);
  const end = async () => { if (br) await br.close().catch(() => {}); if (lineSrv) lineSrv.close(); B.stop(); };
  try {
    lineSrv = await line(PORT + 1, PORT, () => ms); br = await chromium.launch(); B.url = far;
    const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, scr = [], T = B.teams.slice(0, 14), kind = (i) => (i < 6 ? PHONE : { viewport: [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }][i % 3] });
    for (let i = 0; i < 15; i += 5) scr.push(...await Promise.all([0, 1, 2, 3, 4].map(async (j) => { const n = i + j, board = n === 14, pg = await B.page(br, board ? '*commish*' : T[n], board ? { viewport: { width: 1920, height: 1080 } } : kind(n), board ? '#/auction-board' : '#/auction-room'); await pg.evaluate(eye); return { pg, t: board ? null : T[n], name: board ? 'the board' : n === 5 ? 'the slow phone' : n < 6 ? 'a phone' : 'a laptop', slow: n === 5 }; })));
    const slow = scr.find((s) => s.slow); await (await slow.pg.context().newCDPSession(slow.pg)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const v0 = await B.view('cm'); ok(v0.lots.length === 42 && v0.seq >= 200, 'a full room: ' + v0.lots.length + ' up, ' + v0.seq + ' lines');
    const fm = await scr[0].pg.evaluate(() => { window.__fm = DPA.fmtM; return DPA.fmtM(250); }); ok(fm === '$2.5M', 'amounts are written ' + fm);
    // the teams with these screens press, gap ms apart, and every page says when it saw it (wire: fifteen connections without a page behind them, in this program)
    const empty = () => ({ answer: [], seen: [], slow: [], own: [], wire: [], bad: [] }), heard = {}, K = require('./view_kit'), W = B.T.concat('cm').map((t, i) => K.follow({ url: far, tok: B.tok[t], parts: 1, on: (tag, x) => { const now = Date.now(); JSON.parse(x).lots.forEach((l) => { const k = i + ' ' + l.id + ' ' + l.ends; if (!heard[k]) heard[k] = now; }); } }));
    const series = async (jobs, gap) => {
      // (one bid: on the first he can. Ten: from the end of the list up, or each one moved the next one's card under his finger, where no tap counts for a second and a half)
      const v = await B.view('cm'), used = {}, list = v.lots.slice().sort((a, b) => a.ends - b.ends || (a.id < b.id ? -1 : 1)); if (jobs.length > 1) list.reverse();
      const J = jobs.map((s, i) => { const L = list.filter((l) => l.by !== s.t && !used[l.id])[0]; used[L.id] = 1; return { s, L }; }), want = {};
      const money = (a) => { const m = (a / 100).toFixed(2); return '$' + (m.slice(-1) === '0' ? m.slice(0, -1) : m) + 'M'; }; J.forEach((j) => { want[j.L.id] = [money(j.L.bid), String(j.L.ends)]; });
      await Promise.all(scr.map((s) => s.pg.evaluate((w) => { Object.assign(window.__spy, { want: w, saw: {}, press: {}, back: {} }); }, want)));
      await Promise.all(J.map(async (j, i) => { await sleep(i * gap); j.no = await j.s.pg.evaluate(async (id) => {   // (as a person does: not in the second and a half in which a card that just moved takes no tap)
        let b; /* (a card that has just moved asks for a second tap: waited out, up to 8 seconds on a busy machine) */ for (let k = 0; k < 160; k++) { b = document.querySelector('.aur-lot[data-l="' + id + '"] [data-quick]'); if (b && Math.abs(Date.now() - (DP.AU.lotMoved[id] || 0)) > (DP.AU.lotHold[id] || 1500)) break; await new Promise((r) => setTimeout(r, 50)); } if (!b || b.disabled) return 'no button: ' + (b && b.title); b.click(); return ''; }, j.L.id); }));
      const t9 = Date.now() + 15000; let got; do { await sleep(60); got = await Promise.all(scr.map((s) => s.pg.evaluate(() => window.__spy))); } while (Date.now() < t9 && !J.every((j) => (j.no || got[scr.indexOf(j.s)].back[j.L.id]) && got.every((g) => (g.saw[j.L.id] || [0])[0])));   // (the news can be on every screen before the bidder's own answer is)
      const after = (await B.view('cm')).lots, out = empty();
      J.forEach((j) => { const me = scr.indexOf(j.s), t = got[me].press[j.L.id], l = after.find((x) => x.id === j.L.id); if (j.no || !t || !got[me].back[j.L.id]) { out.bad.push(j.s.t + ' on ' + j.L.id + ': ' + (j.no || 'no answer' + (t ? '' : ', no press') + ', the page said: ' + (got[me].said || 'nothing'))); return; }
        out.answer.push(got[me].back[j.L.id][0] - t); got.forEach((g, i) => { const x = g.saw[j.L.id]; if (!x || !x[0]) { out.bad.push(scr[i].name + ' never showed a new price after ' + want[j.L.id][0]); return; } if (l && x[1] !== String(l.ends)) out.bad.push(scr[i].name + ' has another clock: ' + (x[1] - l.ends) + ' ms off'); (i === me ? out.own : scr[i].slow ? out.slow : out.seen).push(x[0] - t); }); W.forEach((w, i) => { const h = l && heard[i + ' ' + j.L.id + ' ' + l.ends]; if (h) out.wire.push(h - t); }); });
      return out;
    };
    const add = (a, b) => { Object.keys(a).forEach((k) => a[k].push(...b[k])); return a; }, bidders = scr.filter((s) => s.t);
    const round = async (delay) => { ms = delay; await sleep(delay * 4 + 200); const one = empty(); for (let i = 0; i < (delay ? 7 : 10); i++) { add(one, await series([bidders[(i * 5 + (delay ? 2 : 0)) % 14]], 0)); await sleep(120); }
      await sleep(1700); const many = await series(bidders.slice(0, 10), 90); ms = 0; return { one, many }; };
    const tell = (n, r) => { console.log('  ' + n + '\n    one bid:   the server\'s answer ' + stat(r.one.answer) + '\n               the news of it has reached the others ' + stat(r.one.wire) + '\n               on the other screens ' + stat(r.one.seen) + '; on the slow phone ' + stat(r.one.slow) + '\n    ten in a second: the server\'s answer ' + stat(r.many.answer) + '\n               the news of it has reached the others ' + stat(r.many.wire) + '\n               on the other screens ' + stat(r.many.seen) + '; on the slow phone ' + stat(r.many.slow)); r.one.bad.concat(r.many.bad).slice(0, 3).forEach((x) => console.log('    ' + x)); };
    // over a line that holds back: what the line takes there and back, and the same limits on top
    // (GitHub's borrowed machines are half as fast on one evening as on the next: twice the time there, with the server and all the screens on one of them)
    const HERE = process.env.GITHUB_ACTIONS ? 2 : 1, mid = (d) => 300 * HERE + 2.5 * d, most = (d) => 1000 * HERE + 4 * d, good = (r, d) => [r.one, r.many].every((x) => !x.bad.length && at(x.seen, 0.5) < mid(d) && at(x.seen, 1) < most(d) && at(x.slow, 1) < 2 * most(d) && at(x.answer, 0.5) < mid(d));
    await round(0);   // (the first ones warm everything up, as the first minute of an auction does)
    for (const d of LONG ? [0, 80, 250] : [0]) {
      const line1 = d ? d + ' ms each way' : 'on the same network'; let r = await round(d); for (let i = 1; i < 3 && !good(r, d); i++) { tell(line1 + ', time ' + i + ', over the limit', r); await sleep(3000); r = await round(d); } tell(line1, r);
      [['one bid', r.one], ['ten in a second', r.many]].forEach(([k, x]) => { const n = line1 + ', ' + k; ok(!x.bad.length, n + ': ' + x.bad.slice(0, 4).join(' | ')); if (BUSY && !good(r, d)) { console.log('    not judged: this machine was busy before the check began (load ' + LOAD.toFixed(1) + ' on ' + CPUS + ' processors)'); return; } ok(at(x.seen, 0.5) < mid(d), n + ': half the screens within ' + mid(d) + ' ms (' + at(x.seen, 0.5) + ')'); ok(at(x.seen, 1) < most(d), n + ': every other screen within ' + most(d) + ' ms (' + at(x.seen, 1) + ')'); ok(at(x.slow, 1) < 2 * most(d), n + ': the slow phone within ' + 2 * most(d) + ' ms (' + at(x.slow, 1) + ')'); ok(at(x.answer, 0.5) < mid(d), n + ': the server answers within ' + mid(d) + ' ms (' + at(x.answer, 0.5) + ')'); });
    }

    // ---- how much a bid sends to each page: to one that has the room as it was, and to one from before that gets all of it
    await Promise.all(W.map((w) => w.stop())); B.url = url0; const mk = (parts) => K.follow({ url: url0, tok: B.tok[T[0]], parts, on: () => {} }), F = [mk(1), mk(0)]; await sleep(700); const b0 = F.map((f) => [f.n.msgs, f.n.bytes]); let n = 0;
    for (const L of (await B.view('cm')).lots.slice(0, 6)) { const x = await B.act(T.find((t) => t !== L.by && t !== T[0]), { type: 'bid', lot: L.id, pid: L.pid, amt: L.bid + 10 }); if (x.ok) n++; await sleep(150); }
    const kb = F.map((f, i) => (f.n.bytes - b0[i][1]) / Math.max(1, f.n.msgs - b0[i][0]) / 1024), same = F[0].last === F[1].last; await Promise.all(F.map((f) => f.stop()));
    console.log('  a bid sends ' + kb[0].toFixed(1) + ' KB to a page in the room, ' + kb[1].toFixed(1) + ' KB to one that says nothing about what it has');
    ok(n === 6 && same && kb[0] < 6 && kb[1] > 3 * kb[0], 'only what changed is sent (' + n + ' bids, ' + kb.map((x) => x.toFixed(1)).join(' and ') + ' KB, the same view: ' + same + ')');
    ok(!B.errs.length, 'no errors on the pages: ' + B.errs.slice(0, 3).join(' | '));
  } catch (e) { fail++; console.log('  ✗ stopped: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' ')); }
  await end();
})().then(() => { console.log((fail ? '❌' : '✅') + ' How fast a bid gets around: ' + pass + ' checks passed, ' + fail + ' failed (' + Math.round((Date.now() - T0) / 1000) + ' s)'); process.exit(fail ? 1 : 0); });
