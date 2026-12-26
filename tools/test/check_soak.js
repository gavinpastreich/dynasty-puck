// Soak test for the league server's rule check (tools/app-server/guard.js): every team's manager makes ordinary moves
// the way the app makes them (lineup moves, adds with or without a drop, drops, waiver claims, trade offers with
// players, picks and cap space, accepts with drops to make room, declines, back-outs, league votes, posts, replies,
// reactions), chosen at random for a long run, against a real league server whose clock runs waivers, reviews and
// offer expiry on short periods. Every move is one the app itself would allow (its own check says '' first), so the
// server should take all of them: a refusal is a false refusal. It also times each save, so a slow rule check on a
// league whose log and board are full shows up.
//   node tools/test/check_soak.js [--offseason] [--n 1500] [--seed 7] [--port 8890] [--pace 25 (ms between moves)] [--verbose]
//   --alerts: every team's phone alerts (a stand-in ntfy server) and email alerts (a stand-in mail server) are on, so
//   the server works out every team's bell after each change; the run reports what went out and fails on an alert error.
// Exit 1 on any refusal of an app-made move, a server error, or a save slower than --slow ms (default 4000).
'use strict';
const L = require('./guard/lib.js');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const N = +opt('n', 1500), SEED = +opt('seed', 7), PORT = +opt('port', 8890), SLOW = +opt('slow', 4000), PACE = +opt('pace', 25), VERBOSE = argv.includes('--verbose');

// a small seeded random-number generator, so a failing run can be repeated
let st = SEED >>> 0;
const rnd = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a.length ? a[Math.floor(rnd() * a.length)] : null;
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// each move: (FX, T, E) -> a label when it changed something (the app's own check passed), else null
const MOVES = {
  lineup(FX, T) {
    const ps = shuffle(FX.roster(T)).slice(0, 6);
    for (const p of ps) {
      for (const sl of shuffle(['F', 'D', 'G', 'BN', 'IR', 'MIN'])) {
        if (sl === FX.slot(p)) continue;
        if (FX.tryMove(p, sl) === '') { FX.move(p, sl); return 'move ' + p.n + ' to ' + sl; }
        const q = pick(FX.inSlot(T, sl).filter((x) => x !== p));
        if (q && FX.tryMove(p, sl, q) === '') { FX.move(p, sl, q); return 'swap ' + p.n + ' into ' + sl + ' for ' + q.n; }
      }
    }
    return null;
  },
  add(FX, T, E) {
    const fa = shuffle(E.P.filter((x) => !FX.owner(x) && !FX.onWaivers(x) && (x.r || x.rk))).slice(0, 8);
    const drops = shuffle(FX.roster(T).filter((x) => FX.slot(x) !== 'MIN' && !FX.promised(x.id))).slice(0, 6);
    for (const p of fa) {
      if (FX.canAdd(T, p) === '') { const r = FX.add(T, p); if (!r) return 'add ' + p.n; }
      for (const d of drops) if (FX.canAdd(T, p, d) === '') { const r = FX.add(T, p, d); if (!r) return 'add ' + p.n + ' dropping ' + d.n; }
    }
    return null;
  },
  drop(FX, T) {
    const p = pick(FX.roster(T).filter((x) => (FX.st().k[x.id] || {}).ct === 'FA' && !FX.promised(x.id)));
    if (!p) return null;
    FX.drop(p); return 'drop ' + p.n;
  },
  claim(FX, T, E) {
    const w = shuffle(E.P.filter((x) => FX.onWaivers(x) && FX.claimWhy(T, x) === ''));
    const p = w[0]; if (!p) return null;
    const full = FX.nonMinors(T) >= FX.st().set.rosterMax;
    const d = full ? pick(FX.roster(T).filter((x) => FX.slot(x) !== 'MIN' && FX.slot(x) !== 'IR' && !FX.promised(x.id))) : null;
    return FX.claim(T, p, d) ? null : 'claim ' + p.n + (d ? ' dropping ' + d.n : '');
  },
  unclaim(FX, T) {
    const c = pick(FX.st().claims.filter((x) => x.team === T)); if (!c) return null;
    return FX.unclaim(T, c.add) ? null : 'withdraw a claim';
  },
  offer(FX, T, E) {
    const O = pick(E.teams.filter((t) => t !== T));
    const mine = (t) => shuffle(FX.roster(t).filter((x) => !FX.promised(x.id) && FX.slot(x) !== 'IR'));
    const give = mine(T).slice(0, 1 + Math.floor(rnd() * 2)).map((x) => 'p:' + x.id), get = mine(O).slice(0, 1 + Math.floor(rnd() * 2)).map((x) => 'p:' + x.id);
    if (rnd() < 0.3) { const pk = pick(FX.picksOf(T)); if (pk) give.push('k:' + E.pickKey(pk)); }
    if (rnd() < 0.2) { const pk = pick(FX.picksOf(O)); if (pk) get.push('k:' + E.pickKey(pk)); }
    if (rnd() < 0.2 && FX.cap(T).space > 0.5) give.push(FX.capKey(Math.round(rnd() * Math.min(3, FX.cap(T).space) * 10) / 10 || 0.1));
    if (!give.length || !get.length) return null;
    const tr = { from: T, to: O, give, get };
    if (FX.tradeBlock(tr)) return null;
    // the sender makes room in the offer when the deal would put it over the roster limit (the offer page does)
    const need = FX.dropNeed(tr, T);
    if (need > 0) { const c = FX.dropCands(tr, T).slice(0, need); if (c.length < need) return null; tr.drop = {}; tr.drop[T] = c.map((x) => x.p.id); }
    if (FX.tradeBlock(tr)) return null;
    FX.send(tr); return 'offer ' + O + ' ' + give.join(',') + ' for ' + get.join(',');
  },
  accept(FX, T) {
    const tr = pick(FX.st().trades.filter((x) => FX.tradeAwaits(x, T)));
    if (!tr || FX.tradeBlock(tr)) return null;
    // the accept dialog: drops to make room (only if it goes through)
    const tNo = Object.assign({}, tr), dOth = Object.assign({}, tr.drop || {}); delete dOth[T]; tNo.drop = dOth;
    const need = FX.dropNeed(tNo, T);
    if (need > 0) { const c = FX.dropCands(tNo, T).slice(0, need); if (c.length < need) return null; tr.drop = Object.assign({}, tr.drop || {}); tr.drop[T] = c.map((x) => x.p.id); }
    if (tr.legs) { tr.acc = tr.acc || {}; tr.acc[T] = 1; if (FX.parties(tr).some((t) => FX.tradeAwaits(tr, t))) return 'say yes to a 3-team deal'; }
    const r = FX.acceptTrade(tr);
    return r.err ? null : 'accept ' + FX.tradeSummary(tr) + (r.review ? ' (review)' : ' (done)');
  },
  decline(FX, T) {
    const tr = pick(FX.st().trades.filter((x) => FX.tradeAwaits(x, T)));
    if (!tr) return null;
    tr.status = 'declined'; if (rnd() < 0.5) tr.reply = 'not for me'; FX.save(); return 'decline an offer';
  },
  withdraw(FX, T) {
    const tr = pick(FX.st().trades.filter((x) => (x.status === 'pending' && x.from === T) || (x.status === 'review' && FX.tradeIn(x, T))));
    if (!tr) return null;
    return FX.withdraw(tr, T) ? null : (tr.wdBy && tr.reply ? 'back out of a deal in review' : 'withdraw an offer');
  },
  vote(FX, T) {
    if (FX.st().set.tradeReview !== 'vote') return null;
    const tv = pick(FX.st().trades.filter((x) => x.status === 'review' && !FX.tradeIn(x, T)));
    if (!tv) return null;
    tv.votes = tv.votes || {}; tv.votes[T] = rnd() < 0.3 ? 'veto' : 'ok';
    FX.log('vote', T, 'voted', { priv: 1, tid: tv.id }); FX.save(); return 'vote ' + tv.votes[T];
  },
  post(FX, T) { FX.post(T, 'Soak test post ' + Math.floor(rnd() * 1e6)); return 'post'; },
  reply(FX, T) {
    const p = pick(FX.st().board.slice(-40)); if (!p) return null;
    (p.re = p.re || []).push({ d: new Date().toISOString(), who: T, t: 'reply ' + Math.floor(rnd() * 1000) }); FX.save(); return 'reply';
  },
  react(FX, T) {
    const p = pick(FX.st().board.slice(-40)); if (!p) return null;
    const em = pick(['👍', '🔥', '😂']); p.rx = p.rx || {}; const a = p.rx[em] = p.rx[em] || [];
    const i = a.indexOf(T); if (i >= 0) a.splice(i, 1); else a.push(T);
    if (!a.length) delete p.rx[em];
    FX.save(); return 'react';
  }
};
// the offseason rooms (--offseason): the auction (nominate in turn, bid a step or more, set a max bid or a target before a
// player comes up) and the prospect draft (pick when on the clock, line up a queue, auto-draft on or off)
const nowMs = () => Date.now();
const OFF = {
  nominate(FX, T) {
    const a = FX.st().au; if (!a || !a.run || a.order[a.nom % a.order.length] !== T) return null;
    const up = {}; a.lots.forEach((l) => { up[l.id] = 1; }); a.sold.forEach((x) => { up[x.id] = 1; });
    const E = FX._E, id = pick(a.pool.filter((x) => !up[x]).slice(0, 60)); if (!id) return null;
    const mb = FX._room.maxBid(T); if (mb < 1) return null;
    const open = rnd() < 0.6 ? 1 : Math.max(1, Math.min(mb, Math.round((1 + rnd() * 4) * 10) / 10));
    return FX._room.nominate(T, E.byId[id], open) ? null : 'nominate ' + E.byId[id].n + ' at ' + open;
  },
  bid(FX, T) {
    const a = FX.st().au; if (!a || !a.run) return null;
    const lot = pick(a.lots.filter((l) => l.by !== T && l.ends > nowMs() + 1500 && (l.n || 0) < 5)); if (!lot) return null;
    const stp = FX.st().set.bidStep || 0.1, amt = Math.round((lot.bid + stp * (rnd() < 0.7 ? 1 : 1 + Math.floor(rnd() * 10))) * 10) / 10;
    if (amt > FX._room.maxBid(T, lot)) return null;
    return FX._room.bid(lot, T, amt) ? null : 'bid ' + amt + ' on ' + lot.id;
  },
  max(FX, T) {
    const a = FX.st().au; if (!a || !a.run) return null;
    const lot = pick(a.lots.filter((l) => l.ends > nowMs() + 1500 && (l.n || 0) < 5)); if (!lot) return null;
    const stp = FX.st().set.bidStep || 0.1, mb = FX._room.maxBid(T, lot), v = Math.round(Math.min(mb, lot.bid + stp + rnd() * 5) * 10) / 10;
    if (!(v > 0) || v < lot.bid + stp) return null;
    a.mxT = a.mxT || {}; a.mxT[T] = a.mxT[T] || {}; a.mxAtT = a.mxAtT || {}; a.mxAtT[T] = a.mxAtT[T] || {};
    if (a.mxT[T][lot.id] !== v) a.mxAtT[T][lot.id] = nowMs(); a.mxT[T][lot.id] = v;
    if (lot.by !== T) FX._room.bid(lot, T, lot.bid + stp, true);
    FX.save(); return 'max ' + v + ' on ' + lot.id;
  },
  target(FX, T) {
    const a = FX.st().au; if (!a || !a.run) return null;
    const up = {}; a.lots.forEach((l) => { up[l.id] = 1; }); a.sold.forEach((x) => { up[x.id] = 1; });
    const id = pick(a.pool.filter((x) => !up[x]).slice(0, 80)); if (!id) return null;
    a.tgT = a.tgT || {}; a.tgT[T] = a.tgT[T] || {};
    if (a.tgT[T][id] && rnd() < 0.5) delete a.tgT[T][id]; else a.tgT[T][id] = Math.round((1 + rnd() * 6) * 10) / 10;
    FX.save(); return 'target ' + id;
  },
  pick(FX, T) {
    const d = FX.st().dr; if (!d || !d.run || d.done) return null;
    const o = d.order[d.i]; if (!o || o.owner !== T || d.ends < nowMs() + 1500) return null;
    const av = FX._room.avail(); const x = rnd() < 0.5 ? av.slice().sort((u, v) => (v.v || 0) - (u.v || 0))[0] : pick(av.slice(0, 40)); if (!x) return null;
    return FX._room.makePick(x) ? null : 'pick ' + x.name;
  },
  queue(FX, T) {
    const d = FX.st().dr; if (!d || !d.run || d.done) return null;
    d.qT = d.qT || {}; const q = d.qT[T] = d.qT[T] || [];
    if (q.length && rnd() < 0.3) { q.splice(Math.floor(rnd() * q.length), 1); FX.save(); return 'unqueue'; }
    const x = pick(FX._room.avail().slice(0, 60).filter((y) => q.indexOf(y.key) < 0)); if (!x) return null;
    q.push(x.key); FX.save(); return 'queue ' + x.name;
  },
  auto(FX, T) {
    const d = FX.st().dr; if (!d || !d.run || d.done || rnd() < 0.7) return null;
    d.autoT = d.autoT || {}; if (d.autoT[T]) delete d.autoT[T]; else d.autoT[T] = 1;
    FX.save(); return 'auto ' + !!d.autoT[T];
  }
};
const WA = { nominate: 30, bid: 30, max: 15, target: 8, post: 3, reply: 2, react: 2 }, WD = { pick: 40, queue: 20, auto: 4, post: 3, react: 2 };
const W = { lineup: 22, add: 12, drop: 5, claim: 6, unclaim: 1, offer: 12, accept: 10, decline: 4, withdraw: 3, vote: 6, post: 9, reply: 5, react: 5 };
const mkBag = (w) => { const b = []; Object.keys(w).forEach((k) => { for (let i = 0; i < w[k]; i++) b.push(k); }); return b; };
const bag = mkBag(W), bagA = mkBag(WA), bagD = mkBag(WD);
const OFFSEASON = argv.includes('--offseason');
Object.keys(OFF).forEach((k) => { MOVES[k] = OFF[k]; });

const ALERTS = argv.includes('--alerts'), pushed = [], mails = [];
function standIns() {   // a stand-in ntfy server and mail server for --alerts
  const nt = require('http').createServer((q, s2) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { try { pushed.push(JSON.parse(b)); } catch (e) { pushed.push({ bad: b }); } s2.writeHead(200); s2.end('{}'); }); });
  const sm = require('net').createServer((so) => {
    so.write('220 x\r\n'); let buf = '', data = false, msg = '', env = {};
    so.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); let m;
      if (data) { if (l === '.') { data = false; mails.push(Object.assign({ data: msg }, env)); msg = ''; env = {}; so.write('250 q\r\n'); } else msg += l + '\n'; continue; }
      if (/^EHLO/i.test(l)) so.write('250-x\r\n250 AUTH PLAIN\r\n'); else if ((m = /^MAIL FROM:<(.*)>/i.exec(l))) { env.from = m[1]; so.write('250 ok\r\n'); } else if ((m = /^RCPT TO:<(.*)>/i.exec(l))) { env.to = m[1]; so.write('250 ok\r\n'); }
      else if (/^DATA/i.test(l)) { data = true; so.write('354 go\r\n'); } else if (/^QUIT/i.test(l)) { so.write('221 bye\r\n'); so.end(); } else so.write('502 no\r\n'); } });
    so.on('error', () => {});
  });
  return Promise.all([new Promise((r) => nt.listen(PORT + 3, r)), new Promise((r) => sm.listen(PORT + 4, r))]).then(() => { nt.unref(); sm.unref(); });
}

L.main(async () => {
  const t0 = Date.now();
  if (ALERTS) { await standIns(); process.env.DP_SMTP = 'smtp://localhost:' + (PORT + 4); }
  const lg = await L.league(PORT, { due: 1000, set: { waiverHours: 0.002, reviewHours: 0.002, offerHours: 0.01, tradeReview: 'none' },
    extra: ALERTS ? ['--ntfy', 'http://localhost:' + (PORT + 3), '--site-url', 'http://site.test/dp/', '--public-url', 'http://localhost:' + PORT, '--mail-from', 'league@example.com', '--mail-gap-ms', '2000'] : [] });
  if (ALERTS) {   // every team: phone alerts on, a confirmed address with email alerts on
    for (let i = 0; i < lg.teams.length; i++) {
      const t = lg.teams[i], em = 'gm' + i + '@example.com', k = mails.length;
      await lg.req('POST', 'alerts', { on: true }, lg.tok[t]);
      await lg.req('POST', 'email/add', { email: em }, lg.tok[t]);
      await L.until(async () => mails.length > k, 5000);
      const tk = (/&ml=([A-Za-z0-9_-]+)/.exec((mails[mails.length - 1] || {}).data || '') || [])[1];
      const c = await lg.req('POST', 'email/use', { token: tk, kind: 'confirm' });
      const a = await lg.req('POST', 'email/alerts', { email: em, on: true }, lg.tok[t]);
      if (c.s !== 200 || a.s !== 200) throw new Error('alerts setup failed for ' + t + ': ' + c.s + ' / ' + a.s);
    }
    pushed.length = 0; mails.length = 0;
  }
  const Ms = lg.teams.map((t) => lg.manager(t));
  const res = { ok: 0, none: 0, conflict: 0, refused: [], err: [], ms: [], byKind: {} };
  const ROO = lg.manager('ROO');
  if (OFFSEASON) { const r = await ROO.act((FX) => { FX.st().set.clock = 8; FX.st().set.pickClock = 6; FX._room.startAuction(); }); if (r.s !== 200) res.err.push('start the auction ' + L.show(r)); }
  for (let i = 0; i < N; i++) {
    // halfway: in season, the commissioner switches trade review to a league vote (reviews end on the clock); in the
    // offseason, the auction closes and the draft opens
    if (i === Math.floor(N / 2)) {
      // the auction's last lots sell on the clock first (no nominations in the last tenth of the auction half)
      if (OFFSEASON) await L.until(async () => !((await ROO.pull()).doc.au.lots || []).length, 30000);
      const r = await ROO.act((FX) => { if (OFFSEASON) FX._room.startDraft(); else FX.st().set.tradeReview = 'vote'; FX.save(); });
      if (r.s !== 200) res.err.push('commissioner halfway step ' + L.show(r));
    }
    if (PACE) await L.sleep(PACE);
    let M = pick(Ms), kind = pick(OFFSEASON ? (i < N / 2 ? bagA : bagD) : bag);
    // whose turn it is (to nominate, or on the clock in the draft): that team, most of the time
    if (OFFSEASON && (kind === 'nominate' || kind === 'pick') && rnd() < 0.8) {
      const d = (await ROO.pull()).doc, a = d.au, dr = d.dr;
      const who = kind === 'nominate' ? (a && a.run && i < N * 0.45 ? a.order[a.nom % a.order.length] : null) : (dr && dr.run && dr.order[dr.i] ? dr.order[dr.i].owner : null);
      if (who) M = lg.manager(who); else kind = 'post';
    } else if (OFFSEASON && kind === 'nominate' && i >= N * 0.45) kind = 'post';
    let label = null, threw = null;
    const a = Date.now();
    const r = await M.act((FX, DP) => { FX._E = DP.E; try { label = MOVES[kind](FX, M.team, DP.E); } catch (e) { threw = e; } finally { delete FX._E; } });
    const ms = Date.now() - a;
    const k = res.byKind[kind] = res.byKind[kind] || { tried: 0, sent: 0, refused: 0 }; k.tried++;
    if (threw) { res.err.push(kind + ' (' + M.team + ') threw in the app: ' + (threw.stack || threw).toString().split('\n').slice(0, 3).join(' | ')); continue; }
    if (r.s === 0) { res.none++; continue; }
    k.sent++; res.ms.push(ms);
    if (r.s === 200) { res.ok++; if (VERBOSE) console.log('ok  ', ms + ' ms', M.team, label); continue; }
    if (r.s === 409) { res.conflict++; continue; }   // the league changed between the pull and the save (the app retries)
    // a race: the league clock (waivers, a review ending) changed the league between this manager's read and save, so
    // the move is judged on a league the app hadn't seen (the server is right to refuse; the app shows why and reloads).
    // Only a refusal on the league the app saw is a false refusal.
    const base = M.v(), vNow = (await M.pull()).v;
    if (vNow !== base) { res.raced = (res.raced || 0) + 1; console.log('raced  ', i, M.team, kind, '|', label, '|', r.s, (r.b && r.b.error) || '', '(the league changed from v' + base + ' to v' + vNow + ')'); continue; }
    k.refused++;
    res.refused.push({ i, team: M.team, kind, label, s: r.s, why: (r.b && r.b.error) || '', ops: JSON.stringify(r.ops).slice(0, 600) });
    if (opt('dump')) { const full = (await ROO.pull()).doc.log; require('fs').writeFileSync(opt('dump') + '.' + i + '.json', JSON.stringify({ i, team: M.team, kind, label, why: r.b && r.b.error, ops: r.ops, base: M.v(), mine: M.FX.st().log, full })); }
    console.log('REFUSED', i, M.team, kind, '|', label, '|', r.s, (r.b && r.b.error) || '');
  }
  const doc = (await ROO.pull()).doc;
  const ms = res.ms.slice().sort((x, y) => x - y), q = (p) => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] || 0;
  console.log('\nmoves sent ' + ms.length + ' of ' + N + ' (' + res.none + ' had nothing to do), saved ' + res.ok + ', conflicts ' + res.conflict + ', raced ' + (res.raced || 0) + ', refused ' + res.refused.length);
  console.log('by kind: ' + Object.keys(res.byKind).map((k) => k + ' ' + res.byKind[k].sent + '/' + res.byKind[k].tried + (res.byKind[k].refused ? ' (' + res.byKind[k].refused + ' refused)' : '')).join(', '));
  console.log('save time (pull + app + commit) ms: median ' + q(0.5) + ', 90% ' + q(0.9) + ', 99% ' + q(0.99) + ', max ' + (ms[ms.length - 1] || 0));
  console.log('league at the end: log ' + (doc.log || []).length + ' lines, board ' + (doc.board || []).length + ' posts, trades ' + (doc.trades || []).length + ' (' +
    ['done', 'review', 'pending', 'declined', 'withdrawn', 'vetoed', 'expired', 'failed'].map((s) => s + ' ' + (doc.trades || []).filter((t) => t.status === s).length).join(', ') + '), claims ' + (doc.claims || []).length +
    ', ' + Math.round(JSON.stringify(doc).length / 1024) + ' KB; ' + Math.round((Date.now() - t0) / 1000) + ' s');
  if (OFFSEASON) console.log('auction: ' + ((doc.au || {}).sold || []).length + ' players sold, ' + ((doc.au || {}).lots || []).length + ' still up; draft: ' + ((doc.dr || {}).picks || []).length + ' of ' + ((doc.dr || {}).order || []).length + ' picks (' + ((doc.dr || {}).picks || []).filter((x) => x.by === 'time' || x.by === 'auto').length + ' by the clock or auto-draft)');
  if (ALERTS) {
    await L.sleep(4500);   // the last batch of emails
    const batches = mails.filter((m) => !/email alerts are on/.test(m.data)), perTeam = {}; batches.forEach((m) => { perTeam[m.to] = (perTeam[m.to] || 0) + 1; });
    const nums = Object.values(perTeam).sort((x, y) => x - y);
    console.log('alerts: ' + pushed.length + ' phone pushes, ' + batches.length + ' emails (per address: ' + (nums[0] || 0) + ' to ' + (nums[nums.length - 1] || 0) + ', at most 24 a day)');
    if (nums[nums.length - 1] > 24) res.err.push('more than 24 alert emails to one address in a day');
    const st = (await lg.req('GET', 'status')).b || {};
    if (st.pushFailed) res.err.push('phone alerts failed: ' + st.pushFailed + ' (' + st.pushErr + ')');
    const errs = (lg.S.err() || '').split('\n').filter((l) => /alerts:|email:|notes:/.test(l));
    errs.slice(0, 5).forEach((l) => res.err.push('server: ' + l.slice(0, 200)));
    if (!pushed.length || !mails.length) res.err.push('no alerts went out at all');
  }
  res.err.forEach((e) => console.log('ERROR', e));
  const slow = ms.filter((x) => x > SLOW).length;
  const bad = res.refused.length + res.err.length + (slow ? 1 : 0);
  if (res.refused.length) { console.log('\nfirst refusals:'); res.refused.slice(0, 8).forEach((x) => console.log(JSON.stringify(x))); }
  console.log(bad ? 'FAILED: ' + res.refused.length + ' false refusals, ' + res.err.length + ' errors, ' + slow + ' saves over ' + SLOW + ' ms' : 'passed: every app-made move was saved');
  L.killAll(); setTimeout(() => process.exit(bad ? 1 : 0), 300);
});
