// The fantasy app prototype's league rules, checked end to end in a real page (the app's code runs in the browser):
// rosters and cap match HQ, lineup slot rules, adds/drops/dead cap, waivers and rolling priority, trades (stale
// assets, cap), the auction's contract bands and hometown discount, the prospect draft, the season playout.
//   node tools/test/check_app.js        (needs Playwright; PW_PATH=... to point at another install)
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { appOn } = require('../app-server/apppage.js');   // the app is hidden on the site for now: these checks open it with the app on
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const URL = 'file://' + path.join(ROOT, 'index.html') + '#/app';
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); localStorage.setItem('dps_team', JSON.stringify('ROO')); } catch (e) {} });
  await ctx.route('https://www.fantrax.com/**', (r) => r.abort());
  await appOn(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForTimeout(2500);
  const run = (fn, arg) => page.evaluate(fn, arg);
  const has = await run(() => !!(window.DP && DP.FX && DP.FX.st));
  if (!has) { console.log('FAIL the app is not on this build (no DP.FX)'); process.exit(1); }

  // ---- a fresh sandbox mirrors the real league
  const fresh = await run(() => {
    const FX = DP.FX, E = DP.E; FX.reset();
    const out = { teams: E.teams.length, roster: [], cap: [] };
    E.teams.forEach((t) => {
      out.roster.push([t, FX.roster(t).length, E.rosters[t].length]);
      out.cap.push([t, Math.round(FX.cap(t).space * 1000) / 1000, Math.round(E.teamCap(t)[0].space * 1000) / 1000, Math.round(FX.cap(t, 1).space * 1000) / 1000, Math.round(E.teamCap(t)[1].space * 1000) / 1000]);
    });
    return out;
  });
  ok(fresh.teams === 14, '14 teams');
  fresh.roster.forEach(([t, a, b]) => ok(a === b, `${t}: sandbox roster ${a} = real roster ${b}`));
  fresh.cap.forEach(([t, a, b, a1, b1]) => ok(Math.abs(a - b) < 0.011 && Math.abs(a1 - b1) < 0.011, `${t}: cap space ${a} / next season ${a1} = HQ ${b} / ${b1}`));

  // ---- lineup slot rules
  const slots = await run(() => {
    const FX = DP.FX, E = DP.E, me = 'ROO', R = FX.roster(me), o = {};
    const g = R.find((p) => p.G), f = R.find((p) => !p.G && !p.D && !p.fd), d = R.find((p) => p.D && !p.fd);
    const healthy = R.find((p) => !p.inj && !p.G);
    o.gInF = FX.canSlot(g, 'F'); o.fInG = FX.canSlot(f, 'G'); o.fInD = FX.canSlot(f, 'D'); o.dInD = FX.canSlot(d, 'D');
    o.irHealthy = healthy ? FX.canSlot(healthy, 'IR') : 'x';
    const grad = E.P.find((p) => p.ct === 'MNR' && FX.graduated(p) && FX.owner(p) && ['F', 'D', 'G', 'BN'].indexOf(FX.slot(p)) >= 0);
    o.gradDown = grad ? FX.canSlot(grad, 'MIN') : 'none';
    // swap a starter with a bench player keeps the slot counts
    const before = ['F', 'D', 'G', 'BN'].map((s) => FX.inSlot(me, s).length).join(',');
    const bn = FX.inSlot(me, 'BN').find((p) => !p.G && !p.D), st = FX.inSlot(me, 'F')[0];
    o.swap = bn && st ? FX.move(bn, 'F', st) : 'no bench forward';
    o.counts = [before, ['F', 'D', 'G', 'BN'].map((s) => FX.inSlot(me, s).length).join(',')];
    o.full = st ? FX.move(st, 'F') : '';   // the F slots are full: needs a swap partner
    o.opt = FX.optimize(me, Math.max(0, E.nowWeek()));
    o.issues = FX.issues(me).filter((x) => x.lvl === 'bad' && /slots/.test(x.t)).map((x) => x.t);
    return o;
  });
  ok(/forward/i.test(slots.gInF), 'a goalie cannot play F');
  ok(/goalie/i.test(slots.fInG), 'a forward cannot play G');
  ok(/defense/i.test(slots.fInD), 'a forward cannot play D');
  ok(slots.dInD === '', 'a defenseman can play D');
  ok(/IR/.test(slots.irHealthy), 'a healthy player cannot go on IR');
  ok(slots.gradDown === 'none' || /can't be sent back down/.test(slots.gradDown), 'a graduated MNR on the active roster cannot go down (' + String(slots.gradDown).slice(0, 40) + ')');
  ok(slots.swap === '' && slots.counts[0] === slots.counts[1], 'a swap keeps slot counts (' + slots.counts.join(' -> ') + ')');
  ok(/full/.test(slots.full), 'moving into a full slot needs a swap');
  ok(slots.issues.length === 0, 'after the optimizer no slot is over its limit (' + slots.issues.join('; ') + ')');

  // ---- adds, drops, dead cap
  const ad = await run(() => {
    const FX = DP.FX, E = DP.E, me = 'ROO', o = {};
    FX.reset();
    const fa = E.P.filter((p) => !FX.owner(p) && p.r && !p.G && p.ct !== 'MNR' && !(p.rk && !p.cgp)).sort((a, b) => b.WAR - a.WAR)[0];
    o.fa = fa.n;
    const full = FX.nonMinors(me) >= FX.st().set.rosterMax;
    o.noRoom = full ? FX.canAdd(me, fa) : 'room';
    const victim = FX.roster(me).filter((p) => FX.slot(p) === 'BN' && E.deadCapCounts({ ct: FX.k(p).ct }) && FX.sal(p) > 0)[0]
      || FX.roster(me).filter((p) => FX.slot(p) === 'BN')[0];
    o.victim = victim.n; o.victimCt = FX.k(victim).ct; o.vsal = FX.sal(victim); o.vsal1 = FX.sal(victim, 1);
    const c0 = FX.cap(me), n0 = FX.roster(me).length, slot0 = FX.slot(victim);
    o.err = FX.add(me, fa, victim);
    const c1 = FX.cap(me);
    o.owner = FX.owner(fa); o.k = FX.k(fa); o.vOwner = FX.owner(victim); o.n = [n0, FX.roster(me).length];
    o.slotNew = FX.slot(fa); o.slotOld = slot0;
    o.dead = E.deadCapCounts({ ct: o.victimCt }) ? o.vsal * E.RULES.deadCapPct : 0;
    o.dead1 = E.deadCapCounts({ ct: o.victimCt }) ? o.vsal1 * E.RULES.deadCapPct : 0;
    o.spaceDelta = c1.space - c0.space; o.expDelta = o.vsal - o.dead - FX.st().set.faSalary;
    o.space1Delta = FX.cap(me, 1).space - c0.space === 0 ? 0 : FX.cap(me, 1).space - FX.cap(me, 1).space;
    o.log = FX.st().log[0] && FX.st().log[0].kind;
    // adding someone who is already owned is refused
    const owned = FX.roster('SPG')[0]; o.owned = FX.canAdd(me, owned);
    // the dropped player is a free agent now: another team can add him (with its own drop if full)
    return o;
  });
  ok(ad.noRoom === 'room' || /No room/.test(ad.noRoom), 'a full roster must drop someone to add (' + ad.noRoom + ')');
  ok(ad.err === '', 'add ' + ad.fa + ' dropping ' + ad.victim + ': ' + (ad.err || 'ok'));
  ok(ad.owner === 'ROO' && ad.k.ct === 'FA' && ad.k.cy[0] === 1, 'the add signs an FA contract at the minimum ($1M) for this season');
  ok(ad.vOwner === null, 'the dropped player becomes a free agent');
  ok(ad.n[0] === ad.n[1], 'add + drop keeps the roster size');
  ok(Math.abs(ad.spaceDelta - ad.expDelta) < 1e-6, `cap space moves by drop salary - dead cap - $1M (${ad.spaceDelta.toFixed(3)} vs ${ad.expDelta.toFixed(3)}, ${ad.victimCt})`);
  ok(ad.slotNew === ad.slotOld || ad.slotNew === 'BN', 'the new player takes the dropped player\'s slot or the bench (' + ad.slotNew + ')');
  ok(ad.log === 'add', 'the add is logged');
  ok(/is on/.test(ad.owned), 'an owned player cannot be added');

  // ---- dead cap: dropping an auction (BID) contract leaves 50% of every remaining year; a pickup takes the starter's spot
  const dc = await run(() => {
    const FX = DP.FX, E = DP.E; FX.reset();
    let t = null, v = null;
    E.teams.some((tm) => { v = FX.roster(tm).find((p) => FX.k(p).ct === 'BID' && FX.sal(p, 0) > 1 && FX.sal(p, 1) > 0 && ['F', 'D'].indexOf(FX.slot(p)) >= 0); if (v) { t = tm; return true; } return false; });
    if (!v) return null;
    const c0 = FX.cap(t, 0).space, c1 = FX.cap(t, 1).space, s0 = FX.sal(v, 0), s1 = FX.sal(v, 1), sl = FX.slot(v);
    const fa = E.P.filter((p) => !FX.owner(p) && p.r && !p.G && (sl === 'D' ? p.D : !p.D) && p.ct !== 'MNR' && !FX.onWaivers(p)).sort((a, b) => b.WAR - a.WAR)[0];   // a free agent, not one on waivers (Fantrax put Doughty there Dec 18)
    const err = FX.add(t, fa, v);
    const pct = E.RULES.deadCapPct;
    return { t, n: v.n, sl, err, d0: FX.cap(t, 0).space - c0, d1: FX.cap(t, 1).space - c1, e0: s0 - s0 * pct - FX.st().set.faSalary, e1: s1 - s1 * pct,
      dead: (FX.st().dead[t] || []).length, newSlot: FX.slot(fa), bn: FX.inSlot(t, 'BN').length, bnMax: FX.st().set.lineup.BN };
  });
  if (dc) {
    ok(dc.err === '', 'add over a dropped BID contract (' + dc.n + ', ' + dc.t + '): ' + (dc.err || 'ok'));
    ok(Math.abs(dc.d0 - dc.e0) < 1e-6 && Math.abs(dc.d1 - dc.e1) < 1e-6, `dead cap 50% of each remaining year: space this season ${dc.d0.toFixed(3)} (expected ${dc.e0.toFixed(3)}), next ${dc.d1.toFixed(3)} (expected ${dc.e1.toFixed(3)})`);
    ok(dc.dead === 1, 'the dead cap is recorded once');
    ok(dc.newSlot === dc.sl && dc.bn <= dc.bnMax, 'the pickup takes the dropped starter\'s ' + dc.sl + ' slot (got ' + dc.newSlot + ', bench ' + dc.bn + '/' + dc.bnMax + ')');
  }

  // ---- an unowned prospect: no cap or roster room needed, and he signs at $0 to the minors (MNR)
  const pr = await run(() => {
    const FX = DP.FX, E = DP.E, me = 'ROO'; FX.reset();
    const p = E.P.find((x) => !FX.owner(x) && x.rk && !x.cgp && !x.G);
    if (!p) return null;
    const why = FX.canAdd(me, p);
    const err = FX.add(me, p);
    return { n: p.n, ct0: p.ct, why, err, k: FX.k(p), slot: FX.slot(p) };
  });
  if (pr) {
    ok(pr.why === '' && pr.err === '', 'an unowned prospect can be added without a drop (' + pr.n + ')');
    ok(pr.k.ct === 'MNR' && pr.k.cy[0] === 0, 'he signs an MNR contract at $0 (got ' + pr.k.ct + ' ' + pr.k.cy[0] + ')');
    ok(pr.slot === 'MIN' || pr.slot === 'BN', 'he lands in the minors or on the bench (' + pr.slot + ')');
  }

  // ---- waivers: worst team first, rolling priority that lasts
  const wv = await run(() => {
    const FX = DP.FX, E = DP.E; FX.reset();
    const pri = FX.priority(), a = pri[0], b = pri[1];
    const fas = E.P.filter((p) => !FX.owner(p) && p.r && !p.G && p.ct !== 'MNR' && !(p.rk && !p.cgp)).sort((x, y) => y.WAR - x.WAR);
    const dropOf = (t, k) => FX.roster(t).filter((p) => FX.slot(p) === 'BN' && !E.deadCapCounts({ ct: FX.k(p).ct }))[k] || FX.roster(t).filter((p) => FX.slot(p) === 'BN')[k];
    FX.claim(b, fas[0], dropOf(b, 0)); FX.claim(a, fas[0], dropOf(a, 0));
    const r1 = FX.processClaims();
    const won1 = FX.owner(fas[0]);
    // next run: both claim another player; the first winner is now behind the other team
    FX.claim(a, fas[1], dropOf(a, 1)); FX.claim(b, fas[1], dropOf(b, 1));
    FX.processClaims();
    return { a, b, won1, won2: FX.owner(fas[1]), r1, pri2: FX.priority().slice(0, 3), claims: FX.st().claims.length };
  });
  ok(wv.won1 === wv.a, `the worst team (${wv.a}) wins the first claim over ${wv.b} (winner ${wv.won1})`);
  ok(wv.won2 === wv.b, `rolling priority: after winning, ${wv.a} drops behind ${wv.b} on the next run (winner ${wv.won2})`);
  ok(wv.claims === 0, 'processed claims are cleared');

  // ---- trades
  const tr = await run(() => {
    const FX = DP.FX, E = DP.E, o = {}; FX.reset();
    const mine = FX.roster('ROO').filter((p) => FX.slot(p) === 'BN')[0], theirs = FX.roster('SPG').filter((p) => FX.slot(p) === 'BN')[0];
    const pk = FX.picksOf('ROO')[0];
    const t1 = FX.send({ from: 'ROO', to: 'SPG', give: ['p:' + mine.id].concat(pk ? ['k:' + E.pickKey(pk)] : []), get: ['p:' + theirs.id] });
    FX.execTrade(t1);
    o.swap = [FX.owner(mine), FX.owner(theirs)];
    o.pick = pk ? FX.pickOwner(pk) : 'SPG';
    o.status = t1.status;
    // a trade whose player has since moved on must not go through
    FX.reset();
    const a = FX.roster('ROO').filter((p) => FX.slot(p) === 'BN')[0], b = FX.roster('SPG').filter((p) => FX.slot(p) === 'BN')[0];
    const t2 = FX.send({ from: 'ROO', to: 'SPG', give: ['p:' + a.id], get: ['p:' + b.id] });
    t2.status = 'review';
    // dropping a player promised in a deal under review is refused (tenth usability test); the commissioner's editor
    // (or a change made before this rule) can still move him, so the trade checks again when it runs
    o.promised = FX.drop(b, 'test');
    const st0 = FX.st(); st0.own[b.id] = null; delete st0.slot[b.id]; FX._idx = null;
    const r = FX.execTrade(t2);
    o.stale = { ret: r, status: t2.status, ownerA: FX.owner(a), ownerB: FX.owner(b) };
    return o;
  });
  ok(tr.swap[0] === 'SPG' && tr.swap[1] === 'ROO', 'a completed trade swaps the players');
  ok(tr.pick === 'SPG', 'a traded pick changes hands');
  ok(tr.status === 'done', 'the trade is marked done');
  ok(/under review: he can't be dropped/.test(tr.promised || ''), 'a player in a trade under review can\'t be dropped (' + tr.promised + ')');
  ok(tr.stale.status !== 'done' && tr.stale.ownerA === 'ROO' && tr.stale.ownerB === null, 'a trade in review whose player was dropped since does not go through (' + tr.stale.status + ')');

  // ---- auction: winning bid sets the term from the league's bands, hometown discount 10%
  const au = await run(() => {
    const E = DP.E, R = E.RULES, out = {};
    const bands = (R.bands && (R.bands[2027] || R.bands['2027'])) || R.auctionBands || null;
    out.bands = !!bands;
    out.term = [1.5, 3, 5, 8, 12, 15].map((b) => E.bandTerm(b, 1));   // the 2027 auction (season index 1)
    out.htd = R.htdPct;
    out.hd = R.hometownPct !== undefined ? R.hometownPct : R.hometown;
    return out;
  });
  ok(au.term.join(',') === '1,2,3,4,5,6', 'auction terms by winning bid: $1.5M 1y, $3M 2y, $5M 3y, $8M 4y, $12M 5y, $15M 6y (got ' + au.term.join(',') + ')');
  ok(au.htd === 0.1, 'hometown discount 10% (' + au.htd + ')');

  // ---- the season playout: every week scored, a champion, a full draft order
  const ss = await run(() => {
    const FX = DP.FX, E = DP.E; FX.reset();
    if (!FX.playSeason) return null;
    const a = FX.playSeason(7), b = FX.playSeason(7);
    const tot = {}; E.teams.forEach((t) => { tot[t] = 0; });
    return { champ: a.champ, same: a.champ === b.champ && JSON.stringify(a.draft) === JSON.stringify(b.draft), draft: a.draft.length, uniq: new Set(a.draft).size, rounds: (a.rounds || []).length };
  });
  if (ss) {
    ok(!!ss.champ, 'the playout crowns a champion (' + ss.champ + ')');
    ok(ss.same, 'the same seed gives the same season');
    ok(ss.draft === 14 && ss.uniq === 14, 'the draft order lists all 14 teams once');
  }

  // ---- the team page's contracts view: every rostered player once, salaries as on the sheet, totals = the cap math
  await page.evaluate(() => { DP.FX.reset(); location.hash = '#/app-team?v=k'; }); await page.waitForTimeout(1500);
  const kg = await run(() => {
    const FX = DP.FX, E = DP.E, t = FX.me(), tb = document.querySelector('table.fxk-grid'); if (!tb) return null;
    const rows = [...tb.querySelectorAll('tbody tr:not(.fxgrp)')], ids = rows.map((r) => r.querySelector('a.plink').dataset.pid);
    const ros = FX.roster(t).map((p) => p.id).sort();
    const m = (v) => '$' + v.toFixed(2) + 'M';
    let salOk = 0, salBad = [];
    rows.forEach((r, i) => { const p = E.byId[ids[i]], v = FX.k(p).cy[0], txt = r.children[2].textContent.trim(); if (txt === (v ? m(v) : '$0')) salOk++; else salBad.push(p.n + ' ' + txt + ' vs ' + v); });
    const pay = [...tb.querySelectorAll('tfoot tr')].find((r) => /Payroll/.test(r.textContent)), sp = tb.querySelector('tfoot tr.fxk-space');
    const pays = [...pay.querySelectorAll('td')].map((c) => c.textContent.trim()), sps = [...sp.querySelectorAll('td')].map((c) => c.textContent.trim());
    // as exact as it is (one to three decimals), so the column adds up on screen
    const mc = (v) => { let d = 1; while (d < 3 && Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) > 1e-6) d++; return (v < 0 && +Math.abs(v).toFixed(d) > 0 ? '-' : '') + '$' + Math.abs(v).toFixed(d) + 'M'; };
    const want = pays.map((_, y) => mc(FX.cap(t, y).pay)), wantS = sps.map((_, y) => mc(FX.cap(t, y).space));
    // payroll + dead cap + space = the cap, as shown
    const rowOf = (re) => [...tb.querySelectorAll('tfoot tr')].find((r) => re.test(r.textContent)), num = (c) => (c ? +c.textContent.replace(/[^0-9.-]/g, '') || 0 : 0);
    const dr = rowOf(/Dead cap/), cr = rowOf(/^\s*Cap/), sums = pays.map((_, y) => { const td = (r) => (r ? r.querySelectorAll('td')[y] : null); return Math.abs(num(td(pay)) + num(td(dr)) + num(td(sp)) - num(td(cr))) < 1e-6; });
    return { n: rows.length, uniq: new Set(ids).size, same: JSON.stringify(ids.slice().sort()) === JSON.stringify(ros), salOk, salBad: salBad.slice(0, 3), pays, want, sps, wantS, sums };
  });
  if (kg) {
    ok(kg.same && kg.uniq === kg.n, 'contracts view lists every rostered player once (' + kg.n + ')');
    ok(kg.salBad.length === 0, 'contracts view: this season\'s salaries match the contracts (' + kg.salOk + ' ok; ' + kg.salBad.join(' | ') + ')');
    ok(JSON.stringify(kg.pays) === JSON.stringify(kg.want), 'contracts view: payroll by season = the cap math (' + kg.pays.join(' ') + ')');
    ok(JSON.stringify(kg.sps) === JSON.stringify(kg.wantS), 'contracts view: cap space by season = the cap math (' + kg.sps.join(' ') + ')');
    ok(kg.sums.every(Boolean), 'contracts view: payroll + dead cap + space add up to the cap as shown (' + kg.sums.join(' ') + ')');
  } else ok(false, 'contracts view renders');

  // ---- exports: the auction results and the draft picks as CSV files, every sale / pick once, with the room's numbers
  page.on('dialog', (d) => d.accept());
  const cells = (line) => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).slice(0, -1).map((x) => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  const grab = async (sel) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click(sel)]); const t = require('fs').readFileSync(await dl.path(), 'utf8').split('\n'); return { name: dl.suggestedFilename(), head: cells(t[0]), rows: t.slice(1).map(cells) }; };
  try {
    const TN = await run(() => DP.E.teamName), U_teamName = (c) => TN[c] || c;
    await page.evaluate(() => { DP.FX.reset(); location.hash = '#/app-auction'; }); await page.waitForTimeout(1500);
    await page.click('#au-start'); await page.waitForTimeout(1500);
    await page.click('#au-sim'); await page.waitForTimeout(300);
    await page.click('#aus-mine'); await page.waitForTimeout(1500);
    const f = await grab('[data-export="au"]');
    const sold = await run(() => DP.FX.st().au.sold.slice().reverse().map((x) => [DP.E.byId[x.id].n, x.t, x.price, x.pay, x.term, x.htd]));
    const ix = (l) => f.head.indexOf(l);
    ok(f.name === 'dynasty-puck-auction-2027-28.csv' && f.rows.length === sold.length && sold.length > 50, 'auction CSV: one row per sale (' + f.rows.length + ' of ' + sold.length + ')');
    const bad = f.rows.filter((r, i) => { const x = sold[i]; return r[ix('Player')] !== x[0] || r[ix('Fantasy team')] !== U_teamName(x[1]) || +r[ix('Winning bid ($M)')] !== x[2] || +r[ix('Pays ($M)')] !== x[3] || +r[ix('Years')] !== x[4] || (r[ix('Hometown discount')] === 'yes') !== !!x[5]; });
    ok(bad.length === 0, 'auction CSV: player, team, bid, pay, years and hometown flag match each sale (' + bad.slice(0, 2).map((r) => r.join(' ')).join(' | ') + ')');
    await page.evaluate(() => { location.hash = '#/app-draft'; }); await page.waitForTimeout(1500);
    await page.click('#dr-start'); await page.waitForTimeout(1500);
    await run(() => { const s = DP.FX.st(); s.dr.auto = 1; DP.FX.save(); });
    for (let k = 0; k < 6; k++) { try { await page.click('#dr-sim', { timeout: 1500 }); } catch (e) { /* the room re-rendered */ } await page.waitForTimeout(400); }
    const g = await grab('[data-export="dr"]');
    const picks = await run(() => { const d = DP.FX.st().dr; return d.picks.map((x) => [DP.pickLabel(x.i + 1), x.i + 1, x.owner, x.name, (d.order[x.i] || {}).orig]); });
    ok(g.name === 'dynasty-puck-prospect-draft-2027.csv' && g.rows.length === picks.length && picks.length > 0, 'draft CSV: one row per pick (' + g.rows.length + ' of ' + picks.length + ')');
    const badP = g.rows.filter((r, i) => { const x = picks[i]; return r[0] !== x[0] || +r[1] !== x[1] || r[2] !== U_teamName(x[2]) || r[4] !== x[3] || (r[3] !== '') !== !!(x[4] && x[4] !== x[2]); });
    ok(badP.length === 0, 'draft CSV: pick number, team, traded-from and player match the room (' + badP.slice(0, 2).map((r) => r.join(' ')).join(' | ') + ')');
  } catch (e) { ok(false, 'exports: ' + e.message.split('\n')[0]); }

  // ---- the season handover (fx-roll.js): the commissioner freezes next season's opening rosters from the offseason's
  // results, everyone downloads them, and the new season starts from them once the data moves to that season
  try {
    await run(() => { const s = DP.FX.st(); s.off.locked = 1; DP.FX.save(); location.hash = '#/app-off'; }); await page.waitForTimeout(1500);
    const c0 = await run(() => (document.querySelector('#fx-roll') || {}).innerText || '');
    ok(/Opening night: the 2027-28 rosters/.test(c0) && /Freeze the 2027-28 rosters/.test(c0), 'handover: the Offseason Center offers to freeze the 2027-28 rosters');
    await page.click('#fxr-freeze'); await page.waitForTimeout(300); await page.click('#fxq-go'); await page.waitForTimeout(1200);
    const R = await run(() => { const R = DP.FX.st().roll, E = DP.E; return { season: R.season, teams: E.teams.map((t) => { const T = R.teams[t], N = DP.FX.next27(t); return [t, T.rows.length, N.rows.length, T.pay, Math.round(N.pay * 1000) / 1000, Math.round(T.rows.filter((r) => r.ct !== 'MNR').reduce((a, r) => a + (r.cy[0] || 0), 0) * 1000) / 1000, T.n, N.n]; }), board: DP.FX.st().board.slice(-1)[0].t, cts: [...new Set(E.teams.flatMap((t) => R.teams[t].rows.map((r) => r.ct)))] }; });
    ok(R.season === '2027-28' && /froze the 2027-28 opening rosters/.test(R.board), 'handover: frozen, and posted on the board');
    const badT = R.teams.filter(([t, a, b, p1, p2, p3, n1, n2]) => a !== b || Math.abs(p1 - p2) > 0.001 || Math.abs(p1 - p3) > 0.011 || n1 !== n2);
    ok(badT.length === 0, 'handover: each team\'s frozen roster = its roster after the offseason (players, payroll, count; ' + badT.slice(0, 2).join(' | ') + ')');
    ok(R.cts.every((c) => ['BID', 'RFA1', 'ELC1', 'MNR', 'FA', 'ELC'].indexOf(c) >= 0), 'handover: contract codes are the league\'s (' + R.cts.join(' ') + ')');
    const f = await grab('#fxr-csv'), ix = (l) => f.head.indexOf(l);
    const nRows = await run(() => { const R = DP.FX.st().roll; return DP.E.teams.reduce((a, t) => a + R.teams[t].rows.length + R.teams[t].dead.length, 0); });
    ok(f.name === 'dynasty-puck-opening-rosters-2027-28.csv' && f.rows.length === nRows && ix('2027-28 ($M)') === 5 && ix('2033-34 ($M)') === 11, 'handover CSV: one row per player and piece of dead cap (' + f.rows.length + ' of ' + nRows + '), a column for each season');
    const TN = await run(() => DP.E.teamName), payCsv = {};
    f.rows.forEach((r) => { if (r[ix('Contract')] !== 'MNR' && r[ix('Contract')] !== 'Dead cap') payCsv[r[0]] = (payCsv[r[0]] || 0) + (+r[ix('2027-28 ($M)')] || 0); });
    const badC = R.teams.filter((x) => Math.abs((payCsv[TN[x[0]] || x[0]] || 0) - x[3]) > 0.011);
    ok(badC.length === 0, 'handover CSV: each team\'s 2027-28 salaries add up to its frozen payroll (' + badC.map((x) => x[0]).join(' ') + ')');
    // a change after the freeze shows up as a changed team
    const chg = await run(() => { const FX = DP.FX, me = FX.me(), x = FX.decisionsOf(me).find((y) => (y.kind === 'rfa' || y.kind === 'elc' || y.kind === 'grad') && FX.st().roll.teams[me].rows.some((r) => r.id === y.p.id)); if (!x) return null; const s = FX.st(); s.off.dec[x.p.id] = x.kind === 'grad' ? { release: 1 } : { walk: 1 }; FX.save(); return FX.rollChanged(); });
    if (chg !== null) {
      await run(() => DP.render()); await page.waitForTimeout(600);
      const cw = await run(() => (document.querySelector('#fx-roll .callout') || {}).innerText || '');
      ok(chg.length === 1 && chg[0] === 'ROO' && /changed since: KK/.test(cw), 'handover: a decision changed after the freeze flags that team (' + chg.join(' ') + ' / ' + cw.slice(0, 60) + ')');
    }
    // not before the data moves on: starting the season is refused
    const early = await run(() => DP.FX.rollStart());
    ok(early.err && /still 2026-27/.test(early.err), 'handover: the season can\'t start while the data is still 2026-27');
    // the new season: the data's season moved on (faked here by shifting DP.E.YEARS)
    await run(() => { DP.FX.rollFreeze(); });
    const st = await run(() => {
      const E = DP.E, Y = E.YEARS.slice(), FX = DP.FX, R = FX.st().roll, h0 = JSON.stringify(DP.meta.h2h), NS = FX.schedReal().slice().reverse();
      FX.st().nextSched = { season: '2027-28', label: 'the test schedule', at: new Date().toISOString(), weeks: NS };   // saved with the schedule maker
      E.YEARS = Y.slice(1).concat(['2033-34']);
      let res = null;
      try {
        const r = FX.rollStart(), bad = [];
        const w1 = NS[0].find((m) => m[0] === 'ROO' || m[1] === 'ROO'), oppOk = !!w1 && E.opponent('ROO', 0) === (w1[0] === 'ROO' ? w1[1] : w1[0]) && DP.meta.h2h.length === NS.reduce((a, w) => a + w.length, 0);
        E.teams.forEach((t) => {
          const T = R.teams[t], want = {}; T.rows.forEach((x) => { if (x.id) want[x.id] = x; });
          FX.roster(t).forEach((p) => { const w = want[p.id]; if (!w) { if (!T.rows.some((x) => !x.id && x.n === p.n)) bad.push(t + ' has ' + p.n); } else if (Math.abs(FX.sal(p, 0) - (w.cy[0] || 0)) > 1e-9 || FX.k(p).ct !== w.ct) bad.push(t + ' contract ' + p.n); });
          Object.keys(want).forEach((id) => { if (FX.owner(E.byId[id]) !== t) bad.push(t + ' lost ' + E.byId[id].n); });
          if (Math.abs(FX.cap(t, 0).pay - T.pay) > 0.011) bad.push(t + ' payroll ' + FX.cap(t, 0).pay + ' vs ' + T.pay);
          FX.roster(t).forEach((p) => { if (FX.k(p).ct === 'MNR' && FX.slot(p) !== 'MIN') bad.push(t + ' MNR not in the minors ' + p.n); });
        });
        const s = FX.st(), missOk = r.missing.every((m) => m.ct === 'MNR' && R.teams[m.t].rows.some((x) => !x.id && x.n === m.n));
        res = { bad, missOk, nMiss: r.missing.length, hist: (s.hist || []).length, hs: ((s.hist || [])[0] || {}).season, gone: !s.roll && !s.au && !s.dr && !s.trades.length && !s.claims.length, board: s.board.slice(-1)[0].t, oppOk, sched: !!s.sched && !s.nextSched };
      } finally { E.YEARS = Y; FX.useSched(FX.st()); }
      res.back = JSON.stringify(DP.meta.h2h) === h0 && !DP.meta.h2hData;
      return res;
    });
    ok(st.bad.length === 0, 'handover: the new season starts with every frozen player on his team, his contract and the payroll (' + st.bad.slice(0, 3).join(' | ') + ')');
    ok(st.missOk, 'handover: only drafted prospects without a page in the data are left for the commissioner (' + st.nMiss + ')');
    ok(st.hist === 1 && st.hs === '2026-27' && st.gone && /2027-28 season starts/.test(st.board), 'handover: last season goes into the history, the offseason rooms and this season\'s deals are cleared, the board says so');
    ok(st.sched && st.oppOk && /schedule the commissioner saved/.test(st.board), 'handover: the schedule saved for the new season becomes its matchups (week 1 opponent from it)');
    ok(st.back, 'handover: with no schedule of the league\'s for the data\'s season, the data\'s own matchups come back');
    await run(() => { location.hash = '#/app-off'; DP.render(); }); await page.waitForTimeout(1200);
    const ph = await run(() => (document.querySelector('#fx-roll details summary') || {}).textContent || '');
    ok(/Past seasons \(1\)/.test(ph), 'handover: the Offseason Center lists the past season (' + ph + ')');
    await run(() => DP.FX.reset());
  } catch (e) { ok(false, 'handover: ' + e.message.split('\n')[0]); }

  // ---- the playoffs with the app keeping score (FX.ownPlayoffs): seeds from the regular season, each round from the
  // week the app locked, ties to the higher seed. The week's scoring is stubbed here (the season isn't that far yet).
  try {
    const po = await run(() => {
      const E = DP.E, FX = DP.FX, R0 = E.REG_WEEKS, nw = E.nowWeek, sw = FX.scoreWeek; FX.reset();
      const order = FX.ownStandings(R0 - 1).rows.map((x) => x.t), str = {}; order.forEach((t, i) => { str[t] = i; });
      let mode = 'upset', liveW = 99, lockW = 99;
      E.nowWeek = () => R0 + 2;
      FX.scoreWeek = function (w) {
        if (w < R0) return sw(w);
        if (w > lockW) return null;
        const vec = {}; E.teams.forEach((t) => { const k = mode === 'tie' ? 1 : str[t]; const v = E.CATS.map((c) => (c.low ? 10 - k : k)); v.ggp = 3; vec[t] = v; });
        return { w, vec, games: [], final: w < liveW, thru: 0, left: {}, pl: {}, tot: {} };
      };
      try {
        const A = FX.ownPlayoffs();
        mode = 'tie'; const T = FX.ownPlayoffs();
        mode = 'upset'; liveW = R0 + 1; const L = FX.ownPlayoffs();
        liveW = 99; lockW = R0; const Pn = FX.ownPlayoffs();
        E.nowWeek = () => R0 - 1; const pre = FX.ownPlayoffs();
        const div = (DP.league.fantrax || {}).divisions || {};
        return { R0, seeds: A.seeds, divTop: !!div[A.seeds[0]] && div[A.seeds[0]] !== div[A.seeds[1]], champ: A.champ, last: A.seeds[A.seeds.length - 1], qf: A.rounds[0].games.map((g) => [A.seeds.indexOf(g.a) + 1, A.seeds.indexOf(g.b) + 1]), nR: A.rounds.length,
          tChamp: T.champ, tTop: T.seeds[0], lLive: L.rounds.length === 2 && L.rounds[1].games.every((g) => g.live && !g.win) && !L.champ, pPend: Pn.rounds.length === 2 && Pn.rounds[1].games.every((g) => g.pending) && !Pn.champ, pre: pre === null };
      } finally { E.nowWeek = nw; FX.scoreWeek = sw; }
    });
    ok(po.seeds.length === 8 && po.divTop && JSON.stringify(po.qf) === '[[1,8],[4,5],[3,6],[2,7]]', 'playoffs: 8 seeds, division winners first, quarterfinals 1v8 4v5 3v6 2v7 (' + JSON.stringify(po.qf) + ')');
    ok(po.nR === 3 && po.champ === po.last, 'playoffs: three rounds, the winners go through (the 8 seed, strongest here, wins it all)');
    ok(po.tChamp === po.tTop, 'playoffs: tied matchups go to the higher seed (the 1 seed wins every tie)');
    ok(po.lLive, 'playoffs: a round still being played has no winner and nothing after it');
    ok(po.pPend, 'playoffs: a week the app didn\'t lock is pending, not decided');
    ok(po.pre, 'playoffs: none during the regular season');
    // the pages: the bracket on Standings and a playoff matchup
    await run(() => { const E = DP.E, FX = DP.FX, R0 = E.REG_WEEKS, sw = FX.scoreWeek; window.__poRestore = [E.nowWeek, sw]; const order = FX.ownStandings(R0 - 1).rows.map((x) => x.t), str = {}; order.forEach((t, i) => { str[t] = i; }); E.nowWeek = () => R0 + 2; FX.scoreWeek = function (w) { if (w < R0) return sw(w); const vec = {}; E.teams.forEach((t) => { const v = E.CATS.map((c) => (c.low ? 10 - str[t] : str[t])); v.ggp = 3; vec[t] = v; }); return { w, vec, games: [], final: true, thru: 0, left: {}, pl: {}, tot: {} }; }; location.hash = '#/app-league'; });
    await page.waitForTimeout(2500);
    const lg = await run(() => (document.querySelector('#fxl-po') || {}).innerText || '');
    const champName = await run((t) => DP.U.teamName(t), po.last);
    ok(lg.indexOf(champName + ' win the title') >= 0 && /Quarterfinals · week 25/.test(lg) && /Final · week 27/.test(lg), 'playoffs: Standings shows the bracket and the champion (' + lg.slice(0, 60).replace(/\n/g, ' ') + ')');
    await run((t) => { location.hash = '#/app-match?w=25&t=' + t; }, po.last); await page.waitForTimeout(2500);
    const mt = await run(() => document.querySelector('#main').innerText);
    ok(/Playoffs, week 25/.test(mt) && /go through/.test(mt) && /The league's own scoring/.test(mt), 'playoffs: the matchup page shows the playoff matchup with the app\'s own scoring');
    await run(() => { DP.E.nowWeek = window.__poRestore[0]; DP.FX.scoreWeek = window.__poRestore[1]; DP.FX.reset(); });
  } catch (e) { ok(false, 'playoffs: ' + e.message.split('\n')[0]); }

  // ---- league night: one screen runs the real auction and draft for every team (no AI, undo, write-ins, budgets, pick moves)
  try {
    await page.evaluate(() => { DP.FX.reset(); location.hash = '#/app-auction'; }); await page.waitForTimeout(1500);
    await page.selectOption('#au-lc', '0'); await page.click('#au-live'); await page.waitForTimeout(1000);
    await page.click('#au-pool [data-nom]'); await page.waitForTimeout(400);
    const L0 = await run(() => { const a = DP.FX.st().au; return { n: a.lots.length, id: a.lots[0].id, by: a.lots[0].by, noclk: a.lots[0].noclk, others: DP.E.teams.filter((t) => t !== a.lots[0].by) }; });
    ok(L0.n === 1 && L0.noclk === 1, 'league night: the team in turn nominates, one player up, no clock');
    await page.waitForTimeout(2500);
    ok(await run(() => { const a = DP.FX.st().au; return a.lots.length === 1 && a.lots[0].bid === 1 && a.lots[0].hist.length === 1; }), 'league night: no AI bids or nominations');
    await page.selectOption('[data-lsel="' + L0.id + '"]', L0.others[0]); await page.click('[data-lot="' + L0.id + '"][data-linc="1"]'); await page.waitForTimeout(300);
    await page.selectOption('[data-lsel="' + L0.id + '"]', L0.others[1]); await page.fill('[data-amt="' + L0.id + '"]', '3.4'); await page.click('[data-lot="' + L0.id + '"][data-lbid="1"]'); await page.waitForTimeout(300);
    await page.selectOption('[data-lsel="' + L0.id + '"]', L0.others[2]); await page.fill('[data-amt="' + L0.id + '"]', '3.4'); await page.click('[data-lot="' + L0.id + '"][data-lbid="1"]'); await page.waitForTimeout(300);
    const L1 = await run(() => { const l = DP.FX.st().au.lots[0]; return { bid: l.bid, by: l.by, u: DP.FX.st().au.undo.length }; });
    ok(L1.bid === 3.4 && L1.by === L0.others[1] && L1.u === 3, 'league night: bids for any team (+1, typed), a bid that doesn\'t beat the high bid refused (' + JSON.stringify(L1) + ')');
    await page.click('[data-sold="1"]'); await page.waitForTimeout(300);
    const S1 = await run(() => { const a = DP.FX.st().au, x = a.sold[0], E = DP.E; return { n: a.sold.length, t: x.t, price: x.price, term: x.term, want: E.bandTerm(x.price, 1) }; });
    ok(S1.n === 1 && S1.t === L0.others[1] && S1.price === 3.4 && S1.term === S1.want, 'league night: Sold closes him to the high bid, term from the band (' + JSON.stringify(S1) + ')');
    await page.click('#au-undo'); await page.waitForTimeout(400);
    ok(await run(() => { const a = DP.FX.st().au; return a.sold.length === 0 && a.lots.length === 1 && a.lots[0].bid === 3.4; }), 'league night: undo puts the sale back up');
    await page.click('#au-undo'); await page.waitForTimeout(400);
    ok(await run(() => { const a = DP.FX.st().au; return a.lots[0].bid === 2; }), 'league night: undo again takes back the 3.4 bid');
    const t3 = L0.others[3]; await page.click('[data-bud="' + t3 + '"]'); await page.waitForTimeout(300); await page.fill('#bd-b', '2.5'); await page.fill('#bd-o', '2'); await page.click('#bd-save'); await page.waitForTimeout(300);
    const B = await run((t) => { const sel = document.querySelector('[data-lsel] option[value="' + t + '"]'); return { b: DP.FX.st().au.bud[t], o: DP.FX.st().au.open[t], dis: sel ? sel.disabled : null }; }, t3);
    ok(B.b === 2.5 && B.o === 2 && B.dis === true, 'league night: a corrected budget sets the max bid (team can\'t bid past $1.5M: ' + JSON.stringify(B) + ')');
    await page.evaluate(() => { location.hash = '#/app-draft'; }); await page.waitForTimeout(1500);
    await page.click('#dr-live'); await page.waitForTimeout(800);
    const o0 = await run(() => DP.FX.st().dr.order[0].owner);
    await page.click('#dr-pool [data-dpick]'); await page.waitForTimeout(2500);
    ok(await run((o) => { const d = DP.FX.st().dr; return d.i === 1 && d.picks[0].owner === o; }, o0), 'league night draft: the pick goes to the team on the clock, no AI picks after it');
    await page.click('#dr-write'); await page.waitForTimeout(300); await page.fill('#wi-q', 'Qqq Writein'); await page.selectOption('#wi-pos', 'G'); await page.click('#wi-add'); await page.waitForTimeout(400);
    ok(await run(() => { const d = DP.FX.st().dr, x = d.picks[1]; return d.i === 2 && x.name === 'Qqq Writein' && x.pos === 'G' && /Qqq Writein/.test(document.querySelector('#dr-board').innerText); }), 'league night draft: a written-in pick lands on the board');
    await page.click('#dr-move'); await page.waitForTimeout(300); const mt = await page.$eval('#mp-t', (x) => x.options[0].value); await page.click('#mp-go'); await page.waitForTimeout(300);
    ok(await run((t) => { const d = DP.FX.st().dr; return d.order[d.i].owner === t && DP.FX.pickOwner({ year: 2027, round: d.order[d.i].r, orig: d.order[d.i].orig }) === t; }, mt), 'league night draft: a traded pick moves to its new owner (room and the sandbox\'s picks)');
    await page.click('#dr-undo'); await page.waitForTimeout(200); await page.click('#fxq-go'); await page.waitForTimeout(400);
    ok(await run(() => { const d = DP.FX.st().dr; return d.i === 1 && d.picks.length === 1; }), 'league night draft: undo takes back the last pick');
    await page.evaluate(() => { DP.FX.reset(); });
  } catch (e) { ok(false, 'league night: ' + e.message.split('\n')[0]); }

  // ---- rules audit (2026-12-12): budgets from the sandbox's 2027-28 cap space, the hometown discount as paid and only
  // for the team that still holds him, the $1M minimum bid, graduated MNR players
  try {
    const R1 = await run(() => {
      const FX = DP.FX, E = DP.E, o = {}; FX.reset();
      // a BID contract that runs into 2027-28: dropping it frees his salary less the 50% dead cap
      const p = FX.roster('ROO').find((x) => FX.k(x).ct === 'BID' && typeof FX.k(x).cy[1] === 'number' && FX.k(x).cy[1] > 2);
      const b0 = FX.budget27('ROO'); FX.drop(p); const b1 = FX.budget27('ROO');
      o.drop = [p.n, +(b1 - b0).toFixed(3), +(FX.k(p).cy[1] || p.cy[1]).toFixed(3)];
      o.sal1 = (p.cy || [])[1];
      // a commissioner penalty in 2027-28 comes off the budget (it is in the team's 2027-28 cap space)
      o.pen = E.teams.filter((t) => E.penaltiesOf(t).some((x) => (x.amt || [])[1] > 0)).map((t) => [t, FX.cap(t, 1).dead > 0, FX.budget27(t) <= FX.cap(t, 1).space + 1e-9]);
      // the hometown team must still hold him in the sandbox
      FX.reset();
      const h = E.P.find((x) => E.htdTeam(x) && FX.owner(x) === E.htdTeam(x));
      o.htd0 = FX.htdOf(h) === E.htdTeam(h); FX.drop(h); o.htd1 = FX.htdOf(h);
      // graduated MNR players: no free pass on roster room, and IR is no way back to the minors
      FX.reset();
      const ir = E.P.find((x) => FX.owner(x) && FX.slot(x) === 'IR' && FX.graduated(x));
      o.ir = ir ? [ir.n, FX.canSlot(ir, 'MIN')] : null;
      const fa = E.P.find((x) => !FX.owner(x) && x.ct === 'MNR' && FX.overLine(x));
      const full = E.teams.find((t) => FX.nonMinors(t) >= FX.st().set.rosterMax);
      o.fa = fa && full ? [fa.n, full, FX.canAdd(full, fa)] : null;
      return o;
    });
    ok(R1.drop[1] > 0 && Math.abs(R1.drop[1] - R1.drop[2] * 0.5) < 0.01, 'audit: dropping a BID contract raises the 2027-28 budget by his salary less 50% dead cap (' + JSON.stringify(R1.drop) + ')');
    ok(R1.pen.length > 0 && R1.pen.every((x) => x[1] && x[2]), 'audit: 2027-28 penalties count against the auction budget (' + JSON.stringify(R1.pen) + ')');
    ok(R1.htd0 === true && R1.htd1 === null, 'audit: a hometown player dropped in the sandbox loses the discount');
    ok(!R1.ir || /can't be sent back down/.test(R1.ir[1]), 'audit: a graduated MNR player on IR can\'t go to the minors (' + JSON.stringify(R1.ir) + ')');
    ok(!R1.fa || /No room/.test(R1.fa[2]), 'audit: a graduated MNR free agent needs roster room like anyone (' + JSON.stringify(R1.fa) + ')');
    // league night: the hometown win is charged what he pays, and an opening bid under $1M is refused
    await page.evaluate(() => { DP.FX.reset(); location.hash = '#/app-auction'; }); await page.waitForTimeout(1500);
    await page.selectOption('#au-ln', '1'); await page.selectOption('#au-lc', '0'); await page.click('#au-live'); await page.waitForTimeout(1000);
    const H = await run(() => { const FX = DP.FX, a = FX.st().au; const id = a.pool.find((i) => FX.htdOf(DP.E.byId[i])); return id ? { id: id, t: FX.htdOf(DP.E.byId[id]), bud: a.bud[FX.htdOf(DP.E.byId[id])] } : null; });
    if (H) {
      if (!(await page.$('[data-nom="' + H.id + '"]'))) { await page.fill('#au-pool input[type="search"]', await run((id) => DP.E.byId[id].n, H.id)); await page.waitForTimeout(500); }
      await page.click('[data-nom="' + H.id + '"]'); await page.waitForTimeout(400);
      await page.selectOption('[data-lsel="' + H.id + '"]', H.t); await page.fill('[data-amt="' + H.id + '"]', '5'); await page.click('[data-lot="' + H.id + '"][data-lbid]'); await page.waitForTimeout(300);
      await page.click('[data-lot="' + H.id + '"][data-sold]'); await page.waitForTimeout(400);
      const left = await run((t) => { const tr = [...document.querySelectorAll('#au-teams tr')].find((r) => r.textContent.indexOf(DP.U.teamAbbr(t)) >= 0); return { sold: DP.FX.st().au.sold[0], row: tr ? tr.textContent.replace(/\s+/g, ' ') : '' }; }, H.t);
      const want = Math.round((H.bud - 4.5) * 10) / 10;
      ok(left.sold.htd === 1 && left.sold.pay === 4.5 && left.row.indexOf('$' + want.toFixed(1) + 'M') >= 0, 'audit: a hometown win at $5M is charged the $4.5M he pays (left ' + want + ': ' + left.row.slice(0, 60) + ')');
    } else ok(true, 'audit: no hometown player in the pool to test');
    if (await page.$('#au-pool input[type="search"]')) { await page.fill('#au-pool input[type="search"]', ''); await page.waitForTimeout(300); }
    await page.fill('#au-open', '0.5');
    const nid = await page.getAttribute('#au-pool [data-nom]', 'data-nom'); await page.click('#au-pool [data-nom]'); await page.waitForTimeout(400);
    ok(await run((id) => !DP.FX.st().au.lots.some((l) => l.id === id), nid), 'audit: an opening bid under the $1M minimum is refused');
    // the prospect draft: a player past the MNR games line can't be written in
    await page.evaluate(() => { location.hash = '#/app-draft'; }); await page.waitForTimeout(1500);
    await page.click('#dr-live'); await page.waitForTimeout(800); await page.click('#dr-write'); await page.waitForTimeout(300);
    const g = await run(() => { const p = DP.E.P.find((x) => !DP.FX.owner(x) && DP.FX.overLine(x) && x.n.length > 6); return p ? p.n : null; });
    await page.fill('#wi-q', g); await page.waitForTimeout(400);
    const W = await run(() => ({ t: document.querySelector('#wi-res').textContent, b: document.querySelectorAll('#wi-res [data-wp]').length }));
    ok(/past the MNR line/.test(W.t) && W.b === 0, 'audit: ' + g + ' (past the MNR line) can\'t be written in as a prospect');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { DP.FX.reset(); });
  } catch (e) { ok(false, 'rules audit: ' + e.message.split('\n')[0]); }

  // ---- rulebook: every section renders, the numbers come from the league file, and the search narrows the list
  try {
    await page.evaluate(() => { location.hash = '#/app-rules'; }); await page.waitForTimeout(1200);
    const rb = await run(() => {
      const t = document.querySelector('#rb-scoring') ? [...document.querySelectorAll('.rb-sec')].map((x) => x.innerText).join('\n') : '', R = DP.E.RULES;
      const caps = (DP.meta.capByYear || []).slice(0, 3).map((v) => '$' + v.toFixed(1) + 'M');
      return { secs: [...document.querySelectorAll('.rb-sec')].map((x) => x.id.replace('rb-', '')), cats: DP.E.CATS.filter((c) => !t.includes(c.l) || !t.includes(c.name)).map((c) => c.l), caps: caps.filter((c) => !t.includes(c)), nCaps: caps.length, grad: t.includes(R.gradSkater + ' career NHL games (skaters) or ' + R.gradGoalie) };
    });
    ok(rb.secs.length >= 9, 'rulebook: all sections render (' + rb.secs.join(',') + ')');
    ok(rb.cats.length === 0, 'rulebook: every scoring category is listed (missing ' + rb.cats.join(',') + ')');
    ok(rb.nCaps >= 2 && rb.caps.length === 0 && rb.grad, 'rulebook: cap by season and graduation lines come from the league file (missing ' + rb.caps.join(',') + (rb.grad ? '' : ' grad') + ')');
    await page.fill('#rb-q', 'elc'); await page.waitForTimeout(300);
    const q = await run(() => { const li = [...document.querySelectorAll('.rb-sec li')]; const vis = li.filter((x) => x.offsetParent); return { all: li.length, vis: vis.length, bad: vis.filter((x) => !/elc/i.test(x.textContent) && !/elc/i.test(x.closest('.rb-sec').querySelector('h2').textContent)).length }; });
    ok(q.vis > 0 && q.vis < q.all && q.bad === 0, 'rulebook search: "elc" narrows ' + q.all + ' rules to ' + q.vis + ', all mentioning it (' + q.bad + ' off)');
    await page.fill('#rb-q', 'zzzqqq'); await page.waitForTimeout(300);
    ok(await run(() => { const n = document.querySelector('#rb-none'); return !!n && !!n.offsetParent; }), 'rulebook search: no match shows the empty note');
  } catch (e) { ok(false, 'rulebook: ' + e.message.split('\n')[0]); }

  // ---- phone: the live rooms fit the screen (Dec 2026: the auction pool's screen-reader labels widened the page to 510px)
  // ---- rules lab: our format reproduces the season's category records; the other formats add up
  const lab = await run(() => {
    const E = DP.E, H = E.history(), FX = DP.FX, all = E.CATS.map(() => true);
    const nW = H.weeks.filter((w) => w.games && w.games.length).length, sum = (a, k) => a.reduce((s, r) => s + r[k], 0);
    const cat = FX.labScore('cat', all), match = FX.labScore('match', all), ap = FX.labScore('ap', all), roto = FX.labScore('roto', all);
    const noHit = FX.labScore('cat', E.CATS.map((c) => c.k !== 'Hit'));
    return {
      nW, catSame: cat.every((r) => { const w = (H.wlRb || H.wl)[r.t]; return w.W === r.W && w.L === r.L && w.T === r.T; }),
      matchGames: match.every((r) => r.W + r.L + r.T === nW), matchBal: sum(match, 'W') === sum(match, 'L'),
      apGames: ap.every((r) => r.W + r.L + r.T === nW * (E.teams.length - 1) * E.NC),
      rotoPts: sum(roto, 'pts'), rotoWant: E.NC * E.teams.length * (E.teams.length + 1) / 2,
      noHit: noHit.every((r) => r.W + r.L + r.T === nW * (E.NC - 1)),
      ranks: [cat, match, ap, roto].every((st) => st.map((r) => r.rank).join() === st.map((_, i) => i + 1).join())
    };
  });
  ok(lab.nW >= 1, `rules lab: ${lab.nW} finished weeks`);
  ok(lab.catSame, 'rules lab: our format with every category = the season\'s rebuilt category records (E.history wlRb)');
  ok(lab.matchGames && lab.matchBal, 'rules lab: one result per matchup per week, wins = losses');
  ok(lab.apGames, 'rules lab: all-play = 13 opponents x every category x every week');
  ok(Math.abs(lab.rotoPts - lab.rotoWant) < 1e-6, `rules lab: rotisserie hands out every category's points (${lab.rotoPts} of ${lab.rotoWant})`);
  ok(lab.noHit, 'rules lab: leaving a category out takes one result a week off every team');
  ok(lab.ranks, 'rules lab: ranks run 1..14 in every format');
  await page.evaluate(() => { location.hash = '#/app-lab?f=match&off=Hit,PIM&po=6'; }); await page.waitForTimeout(1200);
  const labTxt = await page.evaluate(() => document.querySelector('#main, main, .main') ? (document.querySelector('#main, main, .main').innerText || '') : document.body.innerText);
  ok(/What changes/.test(labTxt) && /Playoffs \(6\)/.test(labTxt), 'rules lab: the page shows the changes for the rules picked');

  // ---- schedule maker: every week a full set of matchups, pair counts as the format says, repeats spaced out
  const sch = await run(() => {
    const FX = DP.FX, E = DP.E, out = [];
    const opts = [];
    [20, 24, 28].forEach((W) => { opts.push({ f: 'rr', W, seed: 3 }); opts.push({ f: 'rr', W, seed: 5, fair: true }); [1, 2, 3].forEach((d) => [false, true].forEach((late) => opts.push({ f: 'div', W, d, late, seed: W + d, fair: d === 2 }))); });
    opts.forEach((o) => {
      const r = FX.schedMake(o);
      if (r.err) { out.push({ o, err: r.err }); return; }
      const w = r.weeks, C = FX.schedCheck(w, 7);
      const full = w.length === o.W && w.every((wk) => { const seen = {}; wk.forEach((g) => { seen[g[0]] = (seen[g[0]] || 0) + 1; seen[g[1]] = (seen[g[1]] || 0) + 1; }); return E.teams.every((t) => seen[t] === 1); });
      const games = E.teams.every((t) => C.by[t].games === o.W);
      let pairs = true;
      if (o.f === 'rr') { const n = E.teams.length - 1, full2 = Math.floor(o.W / n); pairs = Object.keys(C.pairs).every((k) => C.pairs[k] === full2 || C.pairs[k] === full2 + 1) && (o.W < n || Object.keys(C.pairs).length === E.teams.length * n / 2); }
      else pairs = E.teams.every((t) => C.by[t].div === 6 * o.d);
      const late = !(o.f === 'div' && o.late) || E.teams.every((t) => C.by[t].lateDiv === 6);
      out.push({ o, full, games, pairs, late, gap: C.minGap, b2b: C.b2b });
    });
    const R = FX.schedCheck(FX.schedReal(), 7);
    return { out, realGap: R.minGap, realN: FX.schedReal().length };
  });
  sch.out.forEach((x) => {
    const tag = 'schedule ' + x.o.f + ' ' + x.o.W + 'wk' + (x.o.d ? ' d' + x.o.d : '') + (x.o.late ? ' late' : '') + (x.o.fair ? ' fair' : '');
    if (x.err) { ok(x.o.f === 'div' && x.o.d * 7 > x.o.W, tag + ': refused only when the division cycles take more weeks than the season (' + x.err + ')'); return; }
    ok(x.full && x.games, tag + ': every team plays once a week, every week');
    ok(x.pairs, tag + ': meetings per pair as the format says');
    ok(x.late, tag + ': rivalry finish = division games only in the last 7 weeks (6 of 7 for each team)');
    ok(x.gap >= 6 && x.b2b === 0, tag + ': repeats at least 6 weeks apart (' + x.gap + '), no back-to-backs');
  });
  ok(sch.realN >= 20 && sch.realGap === 13, 'schedule maker reads this season\'s Fantrax schedule (' + sch.realN + ' weeks, repeats ' + sch.realGap + ' apart)');
  await page.evaluate(() => { location.hash = '#/app-sched?f=div&d=2&late=1&fair=1'; }); await page.waitForTimeout(1500);
  const schTxt = await page.evaluate(() => (document.querySelector('#main, main, .main') || document.body).innerText || '');
  ok(/division rivals 2×/.test(schTxt) && /Who plays whom/.test(schTxt) && /Week by week/.test(schTxt), 'schedule maker: the page shows the draw and its checks');
  const saved = await page.evaluate(() => { const b = document.querySelector('#sch-save'); if (!b) return null; b.click(); const s = DP.FX.st().nextSched; return s ? s.weeks.length : 0; });
  ok(saved === 24, 'schedule maker: saving keeps the ' + saved + '-week draw in the sandbox');

  // ---- Players page stat views: season totals are the NHL's, projected week = rate x expected games x opponent factor
  await page.evaluate(() => { location.hash = '#/app-players?v=s-ytd'; }); await page.waitForTimeout(1500);
  {
    // a toggle keeps its name; aria-pressed carries on/off (tenth usability test)
    const ws = await page.evaluate(() => { const b = document.querySelector('[data-fxwatch]'); if (!b) return null; const l0 = b.getAttribute('aria-label'), p0 = b.getAttribute('aria-pressed'); b.click(); const l1 = b.getAttribute('aria-label'), p1 = b.getAttribute('aria-pressed'); b.click(); return { l0, l1, p0, p1 }; });
    ok(ws && ws.l0 === ws.l1 && /^Watch /.test(ws.l0) && ws.p0 !== ws.p1, 'm18: the watch star keeps its name and toggles aria-pressed (' + JSON.stringify(ws) + ')');
    // one list: the app's star leaves the HQ Prospect Radar watchlist alone (both answered the same tap, so when the two
    // lists disagreed the button and the message showed the opposite of what happened: 13th usability test)
    const one = await page.evaluate(() => {
      const b = document.querySelector('[data-fxwatch]'), id = b.dataset.fxwatch, hq = () => !!(DP.watch && DP.watch.has(id));
      const hq0 = hq(), app0 = !!DP.FX.st().watch[id]; b.click();
      const r = { hq0, hq1: hq(), app0, app1: !!DP.FX.st().watch[id], btn: b.textContent, pr: b.getAttribute('aria-pressed'), toast: (document.querySelector('#toast') || {}).innerText || '' };
      b.click(); return r;
    });
    ok(one.hq0 === one.hq1 && one.app1 === !one.app0 && one.btn === (one.app1 ? '★' : '☆') && one.pr === String(one.app1) && !/Prospect Radar/.test(one.toast), 'm13: the star changes only the app\'s watch list, and shows what it did (' + JSON.stringify(one) + ')');
    // News, watch list: league moves too (a watched player dropped by another team, or on another team's trading block),
    // as the bell shows them (13th usability test)
    const lm = await page.evaluate(() => {
      const E = DP.E, FX = DP.FX, s = FX.st(), me = FX.me();
      const others = Object.keys(E.rosters).filter((t) => t !== me), a = FX.roster(others[0]).find((p) => !p.G && FX.slot(p) === 'BN') || FX.roster(others[0])[0];
      const b = FX.roster(others[1]).find((p) => p.id !== a.id && !p.G) ;
      s.watch[a.id] = s.watch[b.id] = 1; s.block[b.id] = { d: new Date().toISOString() };
      const r = FX.drop(a, 'test');
      return { a: a.id, an: a.n, b: b.id, bn: b.n, bt: others[1], dropped: r === true || r === undefined || r === '' || !FX.owner(a) };
    });
    await page.evaluate(() => { location.hash = '#/app-news?s=watch'; }); await page.waitForTimeout(1800);
    const lmT = await page.evaluate((x) => {
      const L = document.querySelector('#nw-list'), li = [...L.querySelectorAll('li')];
      const da = li.find((e) => e.textContent.indexOf(x.an) >= 0 && /dropped by/.test(e.textContent)), bl = li.find((e) => e.textContent.indexOf(x.bn) >= 0 && /trading block/.test(e.textContent));
      const off = bl && bl.querySelector('a[href*="app-trades"]');
      const btn = document.querySelector('.seg [data-s]'), foot = [...document.querySelectorAll('p.faint')].map((e) => e.textContent).join(' ');
      return { drop: da ? da.textContent : '', block: bl ? bl.textContent : '', offer: off ? off.getAttribute('href') : '', foot: /real app would/i.test(foot) ? 'old' : 'ok', h: btn ? btn.getBoundingClientRect().height : 0 };
    }, lm);
    ok(lm.dropped && /dropped by .+: (on waivers|a free agent)/.test(lmT.drop) && /trading block/.test(lmT.block) && lmT.offer.indexOf('get=' + lm.b) >= 0 && lmT.offer.indexOf('with=' + lm.bt) >= 0 && lmT.foot === 'ok', 'm13: News (watch list) shows a watched player dropped by another team and one on a trading block, with a link to offer (' + JSON.stringify(lmT) + ')');
    // 14th usability test: News's "put in a claim"/"add him" opens that player's dialog, and the dialog stays open
    const nl = await page.evaluate((x) => { const li = [...document.querySelectorAll('#nw-list li')].find((e) => e.textContent.indexOf(x.an) >= 0 && /dropped by/.test(e.textContent)); const a = li && li.querySelector('a[href*="add="]'); if (a) a.click(); return a ? a.getAttribute('href') : ''; }, lm);
    await page.waitForTimeout(1800);
    const nlD = await page.evaluate(() => ({ open: document.querySelector('#modal-bg').classList.contains('open'), t: (document.querySelector('#modal-body') || {}).innerText || '', h: location.hash }));
    ok(nl.indexOf('add=' + lm.a) >= 0 && nlD.open && new RegExp(lm.an.split(' ').pop()).test(nlD.t) && !/add=/.test(nlD.h), 'm14: News "put in a claim" opens that player\'s dialog and it stays open (' + JSON.stringify({ nl, open: nlD.open, h: nlD.h, t: nlD.t.slice(0, 60) }) + ')');
    await page.evaluate(() => DP.ui.closeModal()); await page.waitForTimeout(400);
    await page.evaluate((x) => { const s = DP.FX.st(); delete s.watch[x.a]; delete s.watch[x.b]; delete s.block[x.b]; }, lm);
    await page.evaluate(() => { location.hash = '#/app-players?v=s-ytd'; }); await page.waitForTimeout(1500);
    // 14th usability test: a card's "+ Add" / "Put in a claim" / "Drop" opened nothing (closing the card first let its
    // history step close the new dialog); and a star changed on the card stayed stale on the row underneath
    {
      const fa = await page.evaluate(() => { const b = document.querySelector('[data-fxwatch]'); return b ? b.dataset.fxwatch : null; });
      await page.evaluate((id) => DP.FX.card(id), fa); await page.waitForTimeout(500);
      const st = await page.evaluate((id) => { const w = document.querySelector('#fxc-watch'), w0 = !!DP.FX.st().watch[id]; w.click(); const row = document.querySelector('[data-fxwatch="' + id + '"]'); return { w0, w1: !!DP.FX.st().watch[id], row: row ? row.textContent : '', pr: row ? row.getAttribute('aria-pressed') : '', toast: (document.querySelector('#fxtoast') || {}).innerText || '' }; }, fa);
      ok(st.w1 === !st.w0 && st.row === (st.w1 ? '★' : '☆') && st.pr === String(st.w1) && /watch list/.test(st.toast), 'm14: the card\'s star updates the row\'s star and says what it did (' + JSON.stringify(st) + ')');
      await page.evaluate((id) => { if (DP.FX.st().watch[id]) DP.FX.watchSet(id, false); }, fa);
      const ad = await page.evaluate(() => { const b = document.querySelector('#fxc-add'); if (b) b.click(); return !!b; });
      await page.waitForTimeout(900);
      const adD = await page.evaluate(() => ({ open: document.querySelector('#modal-bg').classList.contains('open'), card: !!document.querySelector('#fxc-add'), t: ((document.querySelector('#modal-body') || {}).innerText || '').slice(0, 80), st: history.state }));
      ok(ad && adD.open && !adD.card && adD.st && adD.st.dpModal, 'm14: the card\'s "+ Add" opens the add dialog in its place and it stays open (' + JSON.stringify(adD) + ')');
      await page.goBack(); await page.waitForTimeout(700);
      const bk = await page.evaluate(() => ({ open: document.querySelector('#modal-bg').classList.contains('open'), h: location.hash }));
      ok(!bk.open && /app-players/.test(bk.h), 'm14: Back closes that dialog and stays on Players (' + JSON.stringify(bk) + ')');
      const mine = await page.evaluate(() => { const FX = DP.FX, p = FX.roster(FX.me()).find((q) => FX.slot(q) === 'BN') || FX.roster(FX.me())[0]; FX.card(p.id); return p.n; });
      await page.waitForTimeout(500);
      await page.evaluate(() => { const b = document.querySelector('#fxc-drop'); if (b) b.click(); });
      await page.waitForTimeout(900);
      const drD = await page.evaluate(() => ({ open: document.querySelector('#modal-bg').classList.contains('open'), t: ((document.querySelector('#modal-body') || {}).innerText || '').slice(0, 80) }));
      ok(drD.open && /drop/i.test(drD.t), 'm14: the card\'s "Drop" opens the drop dialog and it stays open (' + mine + ': ' + JSON.stringify(drD) + ')');
      await page.evaluate(() => DP.ui.closeModal()); await page.waitForTimeout(400);
    }
    // Alt+O jumps to the message's button
    await page.evaluate(() => { document.querySelector('#main').focus(); DP.FX.toast('Test message', 'Open', function () {}); });
    await page.keyboard.press('Alt+KeyO');
    const ao = await page.evaluate(() => { const a = document.activeElement; return { inToast: !!(a && a.closest('#fxtoast')), ks: a && a.getAttribute('aria-keyshortcuts') }; });
    ok(ao.inToast && ao.ks === 'Alt+O', 'm18: Alt+O moves the keyboard to the message\'s button (' + JSON.stringify(ao) + ')');
    await page.evaluate(() => { const t = document.querySelector('#fxtoast'); if (t) t.style.display = 'none'; document.activeElement.blur(); });
  }
  const pv = await page.evaluate(() => {
    const E = DP.E, t = document.querySelector('#fxp-t'), hd = [...t.querySelectorAll('thead th')].map((x) => x.textContent.replace(/[▾▴]/g, '').trim());
    const r = t.querySelector('tbody tr'), name = r.querySelector('a.plink, a').textContent.trim(), p = E.P.find((x) => x.n === name);
    const cell = (h) => r.children[hd.indexOf(h)].textContent.trim();
    const o = { hd: hd.join('|'), n: name, ytdOk: p && p.ytd && +cell('Hit') === p.ytd[7] && +cell('SOG') === p.ytd[5] && +cell('2G+A') === 2 * p.ytd[2] + p.ytd[3] };
    const wk = DP.FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, q = E.P.find((x) => !x.G && x.r && E.games(x, wi).m > 2), g = E.games(q, wi);
    o.exp = g.m * q.r.Hit * (g.k ? g.k.Hit : 1); o.qid = q.id; o.qn = q.n;
    return o;
  });
  ok(/GP\|Pt-D\|G\|A\|2G\+A\|PIM\|SOG\|STP\|Hit\|Blk\|Tk\|Cor/.test(pv.hd), 'Players: the skater view shows all 11 categories (' + pv.hd + ')');
  ok(pv.ytdOk, 'Players: season view = the NHL totals for ' + pv.n);
  await page.evaluate((n) => { location.hash = '#/app-players?v=s-wk'; }, pv.qn); await page.waitForTimeout(1500);
  const pw = await page.evaluate((id) => { const p = DP.E.byId[id]; return p._fxpj ? p._fxpj.Hit : null; }, pv.qid);
  ok(pw === null || Math.abs(pw - pv.exp) < 1e-9, 'Players: projected-week hits = rate x expected games x opponent factor (' + pw + ' vs ' + pv.exp + ')');
  await page.evaluate(() => { location.hash = '#/app-players?v=g-wk'; }); await page.waitForTimeout(1500);
  const gv = await page.evaluate(() => [...document.querySelectorAll('#fxp-t thead th')].map((x) => x.textContent.replace(/[▾▴]/g, '').trim()).join('|') + ' rows ' + document.querySelectorAll('#fxp-t tbody tr').length + (/NaN|undefined/.test(document.querySelector('#fxp-t').innerText) ? ' BAD' : ''));
  ok(/GP\*\|W\|GAA\|SV%\|SHO rows [1-9]/.test(gv), 'Players: goalie projected view (' + gv + ')');

  // ---- commissioner tools: overrides (team, contract, release, penalty, pick), each logged, undone in reverse order
  await page.evaluate(() => { DP.FX.reset(); });
  const cm = await page.evaluate(() => {
    const E = DP.E, FX = DP.FX, s = FX.st(), o = {};
    const p = E.rosters.ROO.find((x) => x.ct === 'BID' && typeof x.cy[1] === 'number' && FX.countsToCap(FX.slot(x)));
    o.n = p.n; o.id = p.id;
    const r0 = FX.cap('ROO').space, g0 = FX.cap('SPG').space, sal = FX.sal(p), d1 = FX.cap('SPG', 1).dead;
    o.move = FX.cmEdit(p, { team: 'SPG', slot: 'BN', k: FX.k(p), why: 'test move' });
    o.owner = FX.owner(p); o.dR = FX.cap('ROO').space - r0; o.dS = g0 - FX.cap('SPG').space; o.sal = sal;
    o.logged = s.log[0].kind === 'commish' && /test move/.test(s.log[0].t) && Array.isArray(s.log[0].team);
    o.board = /Commissioner/.test(s.board[s.board.length - 1].t);
    o.k = FX.cmEdit(p, { team: 'SPG', slot: 'BN', k: { ct: 'BID', cy: [5, 5, 'UFA', null, null, null, null] }, why: 'test contract' });
    o.sal2 = [FX.sal(p, 0), FX.sal(p, 1), FX.k(p).cy[2]];
    o.firstLocked = FX.cmUndo(s.log[1].cm.cid);
    o.rel = FX.cmEdit(p, { team: '', dead: true, why: 'test release' });
    o.relOwner = FX.owner(p); o.dead1 = FX.cap('SPG', 1).dead - d1;
    o.none = FX.cmEdit(p, { team: '', why: 'nothing' });
    o.badSlot = FX.cmEdit(p, { team: 'SPG', slot: 'G', k: FX.k(p), why: 'wrong slot' });
    const ids = s.log.filter((e) => e.kind === 'commish' && e.cm && !e.cm.undone).slice(0, 3).map((e) => e.cm.cid);
    o.undo = ids.map((id) => FX.cmUndo(id));
    o.back = FX.owner(p) === 'ROO' && Math.abs(FX.cap('ROO').space - r0) < 1e-9 && Math.abs(FX.cap('SPG').space - g0) < 1e-9 && !s.k[p.id] && FX.cap('SPG', 1).dead === d1;
    const c0 = FX.cap('CGN').space, c1 = FX.cap('CGN', 1).space;
    o.pen = FX.cmPenalty('CGN', [1.5, 0.5, 0, 0, 0, 0, 0], 'test penalty');
    o.penD = [c0 - FX.cap('CGN').space, c1 - FX.cap('CGN', 1).space];
    o.waive = FX.cmWaive('CGN', s.dead.CGN.length - 1, 'test waive');
    o.waiveBack = Math.abs(FX.cap('CGN').space - c0) < 1e-9;
    o.unwaive = FX.cmUndo(s.log[0].cm.cid); o.unwaiveD = c0 - FX.cap('CGN').space;
    const pk = DP.league.picks.find((x) => x.year === 2027 && FX.pickOwner(x) === 'ROO');
    o.pick = FX.cmPick(pk, 'SPG', 'test pick'); o.pickOwner = FX.pickOwner(pk);
    o.pickUndo = FX.cmUndo(s.log[0].cm.cid); o.pickBack = FX.pickOwner(pk);
    o.notes = FX.notes('CGN').filter((x) => x.ic === '🛠️').length;
    return o;
  });
  ok(cm.move === '' && cm.owner === 'SPG', 'commissioner: move ' + cm.n + ' from ROO to SPG (' + (cm.move || 'ok') + ')');
  ok(Math.abs(cm.dR - cm.sal) < 1e-9 && Math.abs(cm.dS - cm.sal) < 1e-9, `commissioner: his ${cm.sal}M moves from one cap to the other (${cm.dR.toFixed(3)} / ${cm.dS.toFixed(3)})`);
  ok(cm.logged && cm.board, 'commissioner: the change is logged for both teams and posted on the board');
  ok(cm.k === '' && cm.sal2[0] === 5 && cm.sal2[1] === 5 && cm.sal2[2] === 'UFA', 'commissioner: contract edit to BID $5M x 2 then UFA (' + cm.sal2.join(',') + ')');
  ok(/changed since/.test(cm.firstLocked), 'commissioner: an older change can\'t be undone once the player changed after it');
  ok(cm.rel === '' && cm.relOwner === null && Math.abs(cm.dead1 - 2.5) < 1e-9, 'commissioner: release with dead cap = 50% of next season\'s $5M (' + cm.dead1 + ')');
  ok(cm.none === 'Nothing changed' && /goalie/.test(cm.badSlot), 'commissioner: no-op and a skater in a goalie slot are refused (' + cm.none + ' / ' + cm.badSlot + ')');
  ok(cm.undo.every((x) => x === '') && cm.back, 'commissioner: undoing the three changes newest first restores roster, contract, cap and dead cap (' + cm.undo.join('|') + ')');
  ok(cm.pen === '' && Math.abs(cm.penD[0] - 1.5) < 1e-9 && Math.abs(cm.penD[1] - 0.5) < 1e-9, 'commissioner: a penalty comes off cap space in each season (' + cm.penD.join(', ') + ')');
  ok(cm.waive === '' && cm.waiveBack && cm.unwaive === '' && Math.abs(cm.unwaiveD - 1.5) < 1e-9, 'commissioner: waiving a penalty gives the space back; undo puts it back');
  ok(cm.pick === '' && cm.pickOwner === 'SPG' && cm.pickUndo === '' && cm.pickBack === 'ROO', 'commissioner: a pick moves, and undo moves it back');
  ok(cm.notes >= 2, 'commissioner: the team\'s notifications show the changes (' + cm.notes + ')');
  await page.evaluate((id) => { location.hash = '#/app-cmtools?p=' + encodeURIComponent(id); }, cm.id); await page.waitForTimeout(1500);
  const cmUi = await page.evaluate(() => {
    const t = (document.querySelector('#main, main, .main') || document.body).innerText || '';
    const o = { txt: /Salary by season/.test(t) && /Commissioner log/.test(t) && /Cap penalties/.test(t) && /Draft picks/.test(t) };
    document.querySelector('#cmt-team').value = 'BHHC'; document.querySelector('#cmt-team').dispatchEvent(new Event('change'));
    document.querySelector('#cmt-save').click(); o.noReason = DP.FX.owner(DP.E.byId[location.hash.match(/p=([^&]+)/) ? decodeURIComponent(location.hash.match(/p=([^&]+)/)[1]) : '']);
    document.querySelector('#cmt-why').value = 'UI test';
    document.querySelector('#cmt-bid').value = '8'; document.querySelector('[data-pre="bid"]').click();
    o.term = [0, 1, 2, 3, 4].map((i) => document.querySelector('#cmt-y' + i).value).join(',');
    document.querySelector('#cmt-save').click();
    return o;
  });
  await page.waitForTimeout(600);
  const cmAfter = await page.evaluate((id) => { const p = DP.E.byId[id]; return { owner: DP.FX.owner(p), k: DP.FX.k(p), slot: DP.FX.slot(p), msg: /Saved and posted/.test(document.body.innerText) }; }, cm.id);
  ok(cmUi.txt, 'commissioner tools page shows the player editor, penalties, picks and the log');
  ok(cmUi.noReason === 'ROO', 'commissioner tools: no reason, no change');
  ok(cmUi.term === '8,8,8,8,', 'commissioner tools: an $8M auction win fills 4 years from the bands (' + cmUi.term + ')');
  ok(cmAfter.owner === 'BHHC' && cmAfter.k.ct === 'BID' && cmAfter.k.cy[3] === 8 && cmAfter.slot === 'BN' && cmAfter.msg, 'commissioner tools: saving from the page moves him and sets the contract (' + cmAfter.owner + ' ' + cmAfter.k.ct + ' ' + cmAfter.slot + ')');
  await page.evaluate(() => { DP.FX.reset(); });

  // ---- second rules audit (2026-12-12): each of these failed on the code before the fix
  const au2 = await run(() => {
    const FX = DP.FX, E = DP.E, o = {}, me = 'ROO';
    FX.reset();
    let s = FX.st();
    // trade ids are unique even when several offers go out in the same millisecond ("Ask for offers")
    const ids = []; for (let i = 0; i < 6; i++) ids.push(FX.send({ from: 'SPG', to: me, give: [], get: [] }).id);
    o.ids = new Set(ids).size; s.trades = []; FX.save();
    // the deadline closes trades: no offers, nothing executes
    const tc = E.tradesClosed; E.tradesClosed = () => true;
    const anyP = FX.roster(me).find((p) => FX.slot(p) === 'F'), other = FX.roster('SPG').find((p) => FX.slot(p) === 'F');
    const trD = { from: me, to: 'SPG', give: ['p:' + anyP.id], get: ['p:' + other.id] };
    o.dlBlock = FX.tradeBlock(trD); o.dlOffers = FX.offersFor(me, anyP).length; o.dlExec = FX.execTrade(Object.assign({}, trD)); o.dlOwner = FX.owner(anyP);
    E.tradesClosed = tc;
    // a trade can't leave a team over the cap or over the roster limit (or further over than it is)
    FX.reset(); s = FX.st();
    const rich = E.teams.filter((t) => t !== me).map((t) => FX.roster(t).filter((p) => FX.slot(p) === 'F' || FX.slot(p) === 'D').sort((a, b) => FX.sal(b) - FX.sal(a))[0]).sort((a, b) => FX.sal(b) - FX.sal(a))[0];
    (s.dead[me] = s.dead[me] || []).push({ n: 'test', amt: [FX.cap(me).space - 0.5], d: new Date().toISOString() });
    const cheap = FX.roster(me).filter((p) => FX.slot(p) === 'BN' || FX.slot(p) === 'F').sort((a, b) => FX.sal(a) - FX.sal(b))[0];
    o.capBlock = FX.tradeBlock({ from: me, to: FX.owner(rich), give: ['p:' + cheap.id], get: ['p:' + rich.id] });
    FX.reset(); s = FX.st();
    const full = E.teams.find((t) => t !== me && FX.nonMinors(t) >= s.set.rosterMax - 1);
    const two = FX.roster(me).filter((p) => ['F', 'D', 'BN'].includes(FX.slot(p))).sort((a, b) => FX.sal(a) - FX.sal(b)).slice(0, 2);
    o.rosterTeam = full || 'none';
    const tr3 = full ? { from: me, to: full, give: two.map((p) => 'p:' + p.id).concat(FX.roster(me).filter((p) => FX.slot(p) === 'BN').slice(0, 1).filter((p) => !two.includes(p)).map((p) => 'p:' + p.id)), get: [] } : null;
    // the offer can go out (the other team picks who to drop when it says yes); the deal can't go through without it
    o.rosterBlock = tr3 ? FX.tradeBlock(tr3, true) : 'skip'; o.rosterOffer = tr3 ? FX.tradeBlock(tr3) : '';
    // minors slots are for players under the MNR games line
    const vet = FX.roster(me).find((p) => !p.G && FX.overLine(p) && FX.slot(p) !== 'MIN');
    o.vetMin = vet ? FX.canSlot(vet, 'MIN') : 'none';
    // a swap that brings a salaried player up from the minors is checked against the cap (a prospect given a $3M
    // contract in the sandbox, swapped with the cheapest starter at his position while the team has $0.1M of space)
    FX.reset(); s = FX.st();
    const up = FX.roster(me).find((p) => FX.slot(p) === 'MIN' && !p.G && !FX.overLine(p));
    const down = up && FX.inSlot(me, up.D && !up.fd ? 'D' : 'F').sort((a, b) => FX.sal(a) - FX.sal(b))[0];
    if (up && down && FX.sal(down) < 2.5) {
      s.k[up.id] = { ct: 'ELC1', cy: [3, 3] }; FX.save();
      (s.dead[me] = s.dead[me] || []).push({ n: 'test', amt: [FX.cap(me).space - 0.1], d: new Date().toISOString() });
      const sl0 = FX.slot(down), r = FX.move(up, sl0, down);
      o.swap = [up.n, down.n, r, FX.slot(up), FX.slot(down), sl0];
    } else o.swap = 'none';
    // add + drop: the dropped player's dead cap counts against the room for the new contract
    FX.reset(); s = FX.st();
    const bid = FX.roster(me).filter((p) => FX.k(p).ct === 'BID' && FX.countsToCap(FX.slot(p)) && FX.deadOf(p)[0] > 0.4).sort((a, b) => FX.sal(a) - FX.sal(b))[0];
    const fa = E.P.find((p) => !FX.owner(p) && !FX.onWaivers(p) && p.ct !== 'MNR' && !(p.rk && !p.cgp) && !p.G && p.r);
    if (bid && fa) {
      const S = FX.sal(bid), dead = FX.deadOf(bid)[0], fs = s.set.faSalary, target = fs - S + dead / 2;
      (s.dead[me] = s.dead[me] || []).push({ n: 'test', amt: [FX.cap(me).space - target], d: new Date().toISOString() });
      o.deadAdd = FX.canAdd(me, fa, bid);
    } else o.deadAdd = 'none';
    // waivers: a dropped player can't be signed outright, his old team can't claim him, the waiver run awards him
    FX.reset(); s = FX.st();
    const wp = FX.roster(me).filter((p) => FX.k(p).ct === 'BID' && FX.slot(p) === 'BN')[0] || FX.roster(me).filter((p) => FX.k(p).ct === 'BID')[0];
    FX.drop(wp); s.claims = s.claims.filter((c) => c.add !== wp.id);   // (the AI teams' own claims on him: tested in the sixth-test block)
    const cl = E.teams.find((t) => t !== me && FX.nonMinors(t) < s.set.rosterMax && FX.cap(t).space > 2);
    o.wv = { on: FX.onWaivers(wp), outright: FX.canAdd(cl, wp, null), self: FX.claim(me, wp, null), other: FX.claim(cl, wp, null) };
    o.wv.run = FX.processClaims(); o.wv.owner = FX.owner(wp); o.wv.cl = cl; o.wv.k = FX.k(wp).ct; o.wv.after = FX.onWaivers(wp);
    // the AI resets its lineup after a trade; an AI team won't take a roster it can't fit into a lineup
    FX.reset(); s = FX.st();
    const badSlots = (t) => FX.issues(t).filter((x) => x.lvl === 'bad' && /slots/.test(x.t)).map((x) => x.t);
    let done = null;
    for (const t of E.teams.filter((x) => x !== me)) {
      const q = FX.inSlot(t, 'F').sort((a, b) => FX.sal(a) - FX.sal(b))[0];
      const mine = FX.roster(me).filter((p) => ['F', 'BN'].includes(FX.slot(p)) && !p.G && !p.D && !p.fd && !p.inj).sort((a, b) => FX.sal(a) - FX.sal(b)).slice(0, 2);
      const tr = { from: me, to: t, give: mine.map((p) => 'p:' + p.id), get: ['p:' + q.id] };
      if (FX.tradeBlock(tr)) continue;
      const before = FX.lineupOver(t), er = FX.execTrade(FX.send(tr));
      done = { t, er, over0: before, over1: FX.lineupOver(t), bad: badSlots(t), bn: FX.inSlot(t, 'BN').length };
      break;
    }
    o.aiOpt = done || 'none';
    FX.reset(); s = FX.st();
    // a synthetic roster with too many goalies for its slots and bench
    const gT = E.teams.find((t) => t !== me);
    const gs = E.teams.filter((t) => t !== gT).map((t) => FX.inSlot(t, 'G')[0]).filter(Boolean).slice(0, 4);
    const sk = FX.roster(gT).filter((p) => ['F', 'D'].includes(FX.slot(p))).slice(0, 4);
    o.over0 = FX.lineupOver(gT);
    gs.forEach((g) => { s.own[g.id] = gT; s.slot[g.id] = 'BN'; }); sk.forEach((p) => { s.own[p.id] = 'SPG'; s.slot[p.id] = 'MIN'; }); FX.save();
    o.over1 = FX.lineupOver(gT);
    FX.reset(); s = FX.st();
    // a trade sending the AI goalies for skaters it needs at the same count
    let dec = null;
    const myG = FX.roster(me).filter((p) => p.G && FX.slot(p) !== 'MIN' && FX.slot(p) !== 'IR');
    for (const t of E.teams.filter((x) => x !== me)) {
      const theirs = FX.inSlot(t, 'F').sort((a, b) => FX.sal(a) - FX.sal(b)).slice(0, myG.length);
      const tr = { from: me, to: t, give: myG.map((p) => 'p:' + p.id), get: theirs.map((p) => 'p:' + p.id) };
      if (FX.tradeBlock(tr)) continue;
      const sv = {}; tr.give.forEach((k) => { sv[k] = [s.own[k.slice(2)], s.slot[k.slice(2)]]; s.own[k.slice(2)] = t; s.slot[k.slice(2)] = 'BN'; });
      tr.get.forEach((k) => { sv[k] = [s.own[k.slice(2)], s.slot[k.slice(2)]]; s.own[k.slice(2)] = me; s.slot[k.slice(2)] = 'BN'; });
      FX._idx = null; const ov = FX.lineupOver(t);
      Object.keys(sv).forEach((k) => { if (sv[k][0] === undefined) delete s.own[k.slice(2)]; else s.own[k.slice(2)] = sv[k][0]; s.slot[k.slice(2)] = sv[k][1]; }); FX._idx = null;
      if (ov <= FX.lineupOver(t)) continue;
      const n0 = s.trades.length, a = FX.answer(Object.assign({ id: 'test' }, tr)); s.trades.splice(0, s.trades.length - n0);
      dec = { t, a: a.a, why: a.why || '' };
      break;
    }
    o.fitDecline = dec || 'none';
    // commissioner undo puts a player's trading-block entry back exactly
    FX.reset(); s = FX.st();
    const bp = FX.roster(me).find((p) => FX.k(p).ct === 'BID' && FX.slot(p) === 'F');
    s.block[bp.id] = { d: '2026-12-01T00:00:00.000Z' }; FX.save();
    FX.cmEdit(bp, { team: '', dead: true, why: 'test release' });
    o.undoBlk = FX.cmUndo(s.log.find((e) => e.cm).cm.cid);
    o.blk = JSON.stringify(s.block[bp.id]);
    FX.reset();
    return o;
  });
  ok(au2.ids === 6, 'audit: six offers sent at once get six different ids (' + au2.ids + ')');
  ok(/deadline/.test(au2.dlBlock) && au2.dlOffers === 0 && /deadline/.test(au2.dlExec) && au2.dlOwner === 'ROO', 'audit: after the deadline no offers come in and nothing executes (' + au2.dlBlock.slice(0, 60) + ')');
  ok(/over the cap/.test(au2.capBlock), 'audit: a trade that puts a team over the cap is blocked (' + (au2.capBlock || 'allowed').slice(0, 80) + ')');
  ok(au2.rosterTeam === 'none' || (/active roster/.test(au2.rosterBlock) && !/active roster/.test(au2.rosterOffer || '')), 'audit: a 3-for-0 to a full roster can be offered, but can\'t go through until that team makes room (' + au2.rosterTeam + ': ' + (au2.rosterBlock || 'allowed').slice(0, 80) + ')');
  ok(au2.vetMin === 'none' || /career NHL games/.test(au2.vetMin), 'audit: a veteran past the MNR line can\'t be parked in the minors (' + au2.vetMin.slice(0, 80) + ')');
  ok(au2.swap !== 'none' && (/over the cap/.test(au2.swap[2]) && au2.swap[3] === 'MIN' && au2.swap[4] === au2.swap[5]), 'audit: swapping a salaried player up from the minors is checked against the cap (' + JSON.stringify(au2.swap).slice(0, 140) + ')');
  ok(au2.deadAdd === 'none' || /cap space/.test(au2.deadAdd), 'audit: add + drop counts the dropped player\'s dead cap (' + au2.deadAdd.slice(0, 80) + ')');
  ok(au2.wv.on && /waivers/.test(au2.wv.outright) && /can't claim him back/.test(au2.wv.self) && au2.wv.other === '', 'audit: a dropped player is on waivers; no outright add; his old team can\'t claim him (' + [au2.wv.outright, au2.wv.self].join(' | ').slice(0, 120) + ')');
  ok(au2.wv.owner === au2.wv.cl && au2.wv.k === 'FA' && !au2.wv.after, 'audit: the waiver run awards him to the claiming team on an FA deal (' + au2.wv.owner + ' ' + au2.wv.k + ')');
  ok(au2.aiOpt === 'none' || (au2.aiOpt.er === '' && (au2.aiOpt.over1 > 0 || (au2.aiOpt.bad.length === 0 && au2.aiOpt.bn <= 3))), 'audit: an AI team resets its lineup after a 2-for-1 (' + JSON.stringify(au2.aiOpt) + ')');
  ok(au2.over0 === 0 && au2.over1 > 0, 'audit: lineupOver finds a roster with more goalies than slots and bench (' + au2.over0 + ' -> ' + au2.over1 + ')');
  ok(au2.fitDecline === 'none' || (au2.fitDecline.a === 'decline' && /fit everyone/.test(au2.fitDecline.why)), 'audit: an AI team declines a trade it can\'t fit into a lineup (' + JSON.stringify(au2.fitDecline).slice(0, 140) + ')');
  ok(au2.undoBlk === '' && au2.blk === '{"d":"2026-12-01T00:00:00.000Z"}', 'audit: undoing a release puts the trading-block entry back exactly (' + au2.blk + ')');
  // ---- third rules audit (2026-12-12): commissioner tools, the season playout, the rules lab
  const au3 = await run(() => {
    const FX = DP.FX, E = DP.E, o = {};
    FX.reset(); let s = FX.st();
    // a commissioner pick move while the draft room is open reaches the room; a pick already used can't move
    const p27 = (DP.league.picks || []).filter((x) => x.year === 2027 && x.round === 1).sort((a, b) => (a.orig < b.orig ? -1 : 1));
    s.dr = { at: Date.now(), order: p27.map((pk, i) => ({ i: i, r: 1, orig: pk.orig, owner: FX.pickOwner(pk) })), i: 1, picks: [{ key: 'x' }], run: 1, q: [] }; FX.save(); s = FX.st();
    const used = p27[0], next = p27[1], from = FX.pickOwner(next), to = E.teams.find((t) => t !== from && t !== FX.pickOwner(used));
    o.usedMove = FX.cmPick(used, to, 'test');
    o.usedOwned = FX.picksOf(FX.pickOwner(used)).some((pk) => pk === used);
    o.usedTrade = FX.tradeBlock({ from: FX.pickOwner(used), to: to, give: ['k:' + E.pickKey(used)], get: [] });
    o.move = FX.cmPick(next, to, 'test'); s = FX.st();
    o.room = [s.dr.order[1].owner, FX.pickOwner(next), to];
    const e = s.log.filter((x) => x.cm && x.cm.type === 'pick')[0];
    o.undo = FX.cmUndo(e.cm.cid); s = FX.st();
    o.roomBack = [s.dr.order[1].owner, from];
    delete s.dr; FX.save();
    // a commissioner release goes through waivers (his team can't take him straight back) unless unticked
    FX.reset(); s = FX.st();
    const st = FX.roster('ROO').filter((p) => FX.slot(p) === 'F').sort((a, b) => FX.sal(b) - FX.sal(a)), rel = st[0], rel2 = st[1];
    o.rel = FX.cmEdit(rel, { team: null, dead: false, why: 'test' });
    o.relWv = FX.onWaivers(rel); o.relBack = FX.canAdd('ROO', rel) || 'allowed';
    o.rel2 = FX.cmEdit(rel2, { team: null, dead: false, waivers: false, why: 'test' });
    o.rel2Wv = FX.onWaivers(rel2);
    o.put = FX.cmEdit(rel, { team: 'SPG', slot: 'BN', k: { ct: 'FA', cy: [1] }, why: 'test' }); s = FX.st();
    o.putWv = !!(s.wv || {})[rel.id];
    // a commissioner move takes the player off his old team's trading block
    const bp = FX.roster('CGN').filter((p) => FX.slot(p) === 'BN')[0] || FX.roster('CGN')[0];
    s.block[bp.id] = { d: new Date().toISOString() }; FX.save();
    o.mv = FX.cmEdit(bp, { team: 'BULLIES', slot: 'BN', k: FX.k(bp), why: 'test' });
    o.mvBlock = !!FX.st().block[bp.id];
    // the season playout breaks ties in category win % by more category wins (as the standings page and the lab)
    let tiesOk = 0, ties = 0;
    for (let k = 1; k <= 60; k++) {
      const S = FX.playSeason(k * 7 + 3);
      for (let i = 1; i < S.order.length; i++) { const x = S.tot[S.order[i - 1]], y = S.tot[S.order[i]]; if (Math.abs(x.pct - y.pct) < 1e-12) { ties++; if (x.W >= y.W) tiesOk++; } }
    }
    o.ties = [ties, tiesOk];
    FX.reset();
    return o;
  });
  ok(/already used/.test(au3.usedMove) && !au3.usedOwned && /already used/.test(au3.usedTrade || ''), 'audit 3: a pick used in the draft room can\'t be moved or traded (' + au3.usedMove + ' | ' + (au3.usedTrade || 'allowed').slice(0, 60) + ')');
  ok(au3.move === '' && au3.room[0] === au3.room[2] && au3.room[1] === au3.room[2], 'audit 3: a commissioner pick move reaches the open draft room (' + au3.room.join(' ') + ')');
  ok(au3.undo === '' && au3.roomBack[0] === au3.roomBack[1], 'audit 3: undoing it puts the room back (' + au3.roomBack.join(' ') + ')');
  ok(au3.rel === '' && au3.relWv && /claim him back|waivers/.test(au3.relBack), 'audit 3: a commissioner release puts the player on waivers; his team can\'t re-sign him outright (' + au3.relBack.slice(0, 80) + ')');
  ok(au3.rel2 === '' && !au3.rel2Wv, 'audit 3: with waivers unticked he goes straight to free agency');
  ok(au3.put === '' && !au3.putWv, 'audit 3: putting him on a team takes him off waivers');
  ok(au3.mv === '' && !au3.mvBlock, 'audit 3: a commissioner move takes the player off the trading block');
  ok(au3.ties[0] > 0 && au3.ties[0] === au3.ties[1], 'audit 3: playout ties in win % go to more category wins (' + au3.ties[1] + ' of ' + au3.ties[0] + ' ties)');
  // ---- phone usability audit (2026-12-12): waiver claims on a full roster, one player in two trades, the reverse
  const ux = await run(() => {
    const FX = DP.FX, E = DP.E, o = {};
    FX.reset(); let s = FX.st(); s.set.waiverHours = 48;
    const me = 'ROO', other = E.teams.find((t) => t !== me);
    // another team drops a salaried forward: he is on waivers
    const wp = FX.roster(other).filter((p) => !p.G && FX.k(p).ct !== 'MNR' && FX.slot(p) !== 'MIN').sort((a, b) => (a.WAR || 0) - (b.WAR || 0))[0];
    FX.drop(wp, 'test');
    o.onWv = FX.onWaivers(wp);
    // fill my active roster to the limit with free agents so a claim needs a drop
    const fas = E.P.filter((p) => !FX.owner(p) && !p.G && p.r && !FX.onWaivers(p) && p.ct !== 'MNR' && !(p.rk && !p.cgp));
    let k = 0; while (FX.nonMinors(me) < s.set.rosterMax && k < fas.length) { FX.add(me, fas[k++], null); }
    s.set.rosterMax = FX.nonMinors(me); FX.save();
    o.full = FX.canAdd(me, wp, null, true);
    const q = FX.roster(me).filter((p) => FX.slot(p) === 'BN' && FX.k(p).ct === 'FA')[0] || FX.roster(me).filter((p) => FX.slot(p) === 'BN')[0];
    o.withDrop = FX.canAdd(me, wp, q, true);            // a claim with a drop is allowed (was refused: "on waivers")
    o.outright = FX.canAdd(me, wp, q);                  // signing him outright is still refused
    o.selfWhy = FX.claimWhy(other, wp);                  // the team that dropped him can't claim him
    o.myWhy = FX.claimWhy(me, wp);
    o.claim = FX.claim(me, wp, q);
    o.claimTwice = FX.claimWhy(me, wp);
    o.run = FX.processClaims(); s = FX.st();
    o.owner = FX.owner(wp); o.qOwner = FX.owner(q) || null; o.qWv = !!(s.wv || {})[q.id];   // the player dropped for the claim starts his own waiver period
    // reverse the claim: he goes back to free agency, my dropped player comes back
    const ce = s.log.find((e) => e.kind === 'claim' && e.rev && e.id === wp.id), de = s.log.find((e) => e.kind === 'drop' && e.id === q.id);
    o.revClaimOk = FX.revOk(ce);
    o.revDrop = de && !de.rev ? '' : 'the drop is listed on its own';   // one move, one reverse
    o.revClaim = FX.reverse(ce, 'test');
    o.afterRev = [FX.owner(wp) || null, FX.owner(q)];
    o.twice = FX.reverse(ce, 'test');
    // one player can't be accepted in two trades
    FX.reset(); s = FX.st(); s.set.tradeReview = 'commish';
    const mine = FX.roster(me).filter((p) => FX.slot(p) !== 'MIN' && FX.slot(p) !== 'IR').sort((a, b) => (b.DV || 0) - (a.DV || 0))[3];
    const ts = E.teams.filter((t) => t !== me);
    const mk = (t) => { const g = FX.roster(t).filter((p) => FX.slot(p) === 'BN' || FX.slot(p) === 'F').sort((a, b) => FX.sal(a) - FX.sal(b))[0]; return FX.send({ from: t, to: me, give: ['p:' + g.id], get: ['p:' + mine.id] }); };
    let a = null, b = null;
    for (let i = 0; i + 1 < ts.length && !a; i++) { const x = mk(ts[i]), y = mk(ts[i + 1]); if (!FX.tradeBlock(x) && !FX.tradeBlock(y)) { a = x; b = y; } else { x.status = 'withdrawn'; y.status = 'withdrawn'; } }
    if (!a) { o.trade = 'none'; FX.reset(); return o; }
    const ac = FX.acceptTrade(a);
    o.acc = [!!ac.review, ac.expired, a.status, b.status];
    o.held = FX.tradeBlock({ from: ts[ts.length - 1], to: me, give: [], get: ['p:' + mine.id] });
    o.accB = FX.acceptTrade(b).err || '';
    // the commissioner approves: the trade is done and can be reversed
    o.exec = FX.execTrade(a); s = FX.st();
    o.moved = FX.owner(mine);
    const te = s.log.find((e) => e.kind === 'trade' && e.rev);
    o.revT = FX.reverse(te, 'test'); o.back = FX.owner(mine); o.tStatus = a.status;
    FX.reset();
    return o;
  });
  ok(ux.onWv, 'ux: a dropped player is on waivers');
  ok(/No room/.test(ux.full) && ux.withDrop === '' && /on waivers/.test(ux.outright), 'ux: a full roster can claim a waiver player with a drop (' + ux.full.slice(0, 40) + ' / ' + (ux.withDrop || 'ok') + ' / ' + ux.outright.slice(0, 40) + ')');
  ok(/You dropped/.test(ux.selfWhy) && ux.myWhy === '', 'ux: the team that dropped him gets its own message (' + ux.selfWhy.slice(0, 60) + ')');
  ok(ux.claim === '' && /already have a claim/.test(ux.claimTwice), 'ux: the claim goes in once');
  ok(ux.owner === 'ROO' && ux.qOwner === null && ux.qWv, 'ux: the waiver run awards him; the player dropped for him goes on waivers (' + ux.owner + ', ' + ux.qOwner + ', ' + ux.qWv + ')');
  ok(ux.revClaimOk && ux.revClaim === '' && ux.revDrop === '' && ux.afterRev[0] === null && ux.afterRev[1] === 'ROO' && /Already/.test(ux.twice), 'ux: the commissioner reverses the claim and the drop made for it in one go (' + ux.afterRev.join(',') + ' ' + ux.revDrop + ')');
  ok(ux.trade === 'none' || (ux.acc[0] && ux.acc[1] >= 1 && ux.acc[2] === 'review' && ux.acc[3] === 'expired'), 'ux: accepting one offer closes the other offer for the same player (' + (ux.acc || []).join(',') + ')');
  ok(ux.trade === 'none' || /already in an accepted deal/.test(ux.held), 'ux: a player in a deal under review can\'t go in another trade (' + (ux.held || '').slice(0, 70) + ')');
  ok(ux.trade === 'none' || ux.accB !== '', 'ux: the expired offer can\'t be accepted after all');
  ok(ux.trade === 'none' || (ux.exec === '' && ux.moved !== 'ROO' && ux.revT === '' && ux.back === 'ROO' && ux.tStatus === 'reversed'), 'ux: the commissioner reverses a completed trade (' + [ux.moved, ux.back, ux.tStatus].join(',') + ')');
  { // the add dialog: a claim with a full roster offers drops that work, and the toast says what happened
    await run(() => { const FX = DP.FX, E = DP.E; FX.reset(); const s = FX.st(); const o = E.teams.find((t) => t !== 'ROO'); const wp = FX.roster(o).filter((p) => !p.G && FX.k(p).ct !== 'MNR' && FX.slot(p) !== 'MIN')[0]; FX.drop(wp, 'test'); s.set.rosterMax = FX.nonMinors('ROO'); FX.save(); window._wp = wp.id; });
    await page.goto(URL.replace(/#\/app$/, '#/app-players')); await page.waitForTimeout(900);
    await page.evaluate(() => { const sel = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'wv')); sel.value = 'wv'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(400);
    const id = await run(() => window._wp);
    await page.click('[data-claim="' + id + '"]'); await page.waitForTimeout(300);
    const dlg = await page.evaluate(() => ({ n: document.querySelectorAll('#modal-body [data-go]:not([disabled])').length, txt: document.querySelector('#modal-body').innerText }));
    ok(dlg.n > 0 && /waiver (run|period)/.test(dlg.txt) && /No room/.test(dlg.txt), 'ux: the claim dialog offers working drops and explains the waiver run (' + dlg.n + ' buttons)');
    await page.click('#modal-body [data-go]:not([disabled])'); await page.waitForTimeout(400);
    // a drop that leaves dead cap asks for a second click
    if (await page.evaluate(() => !!document.querySelector('#modal-body [data-go].danger, #modal-body [data-go][data-sure]'))) { await page.click('#modal-body [data-go].danger, #modal-body [data-go][data-sure]'); await page.waitForTimeout(400); }
    const tst = await page.evaluate(() => (document.querySelector('#fxtoast') || {}).innerText || '');
    const cl = await run(() => DP.FX.st().claims.filter((c) => c.team === 'ROO').length);   // AI teams may claim him too
    ok(cl === 1 && /Claim on/.test(tst), 'ux: the claim goes in and the message says when it is awarded (' + tst.slice(0, 80) + ')');
    await run(() => DP.FX.reset());
  }
  { // undoing a release after the spot was filled: the page says the team is now over its limits
    await run(() => DP.FX.reset());
    const id = await run(() => DP.FX.inSlot('ROO', 'F').filter((p) => DP.FX.sal(p) > 5)[0].id);
    await page.goto(URL.replace(/#\/app$/, '#/app-cmtools?p=' + id)); await page.waitForTimeout(900);
    await page.selectOption('#cmt-team', ''); await page.fill('#cmt-why', 'test: release'); await page.click('#cmt-save'); await page.waitForTimeout(600);
    await run((xid) => { const E = DP.E, FX = DP.FX; const fa = E.P.filter((p) => !FX.owner(p) && !p.G && !p.D && p.r && !FX.onWaivers(p) && p.ct !== 'MNR' && p.id !== xid)[0]; return FX.add('ROO', fa); }, id);
    await page.goto(URL); await page.waitForTimeout(200);
    await page.goto(URL.replace(/#\/app$/, '#/app-cmtools')); await page.waitForTimeout(900);
    await page.click('[data-undo]'); await page.waitForTimeout(600);
    const st = await page.$eval('.callout[role=status]', (e) => e.innerText).catch(() => 'no status');
    const over = await run(() => DP.FX.issues('ROO').filter((x) => x.lvl === 'bad').length);
    ok(over === 0 || /out of line/.test(st), 'audit 3: an undo that leaves a team over its limits says so (' + st.slice(0, 120) + ')');
    await run(() => DP.FX.reset());
  }
  { // the live week: both teams short of the goalie minimum with nothing left to play lose the categories it decides (E.GMIN)
    const lw = await run(() => {
      const E = DP.E, FX = DP.FX, sc = DP.league.score; if (!sc || !sc.teams || !sc.week || !DP.liveOdds) return { skip: 1 };
      const g = DP.meta.h2h.filter((m) => m[0] === sc.week && sc.teams[m[1]] && sc.teams[m[2]])[0]; if (!g) return { skip: 1 };
      const save = JSON.stringify({ live: sc.live, final: sc.final, ga: sc.teams[g[1]].tot.GGP, gb: sc.teams[g[2]].tot.GGP });
      const left = {}; Object.keys(DP.nhl.sched).forEach((k) => { left[k] = 0; });
      sc.final = false; sc.live = Object.assign({}, sc.live, { date: E.weeks[sc.week - 1].end, left: left });
      sc.teams[g[1]].tot.GGP = 1; sc.teams[g[2]].tot.GGP = 1; DP.liveOddsCache = {};
      const gi = E.CATS.map((c, i) => (E.GMIN[i] ? i : -1)).filter((i) => i >= 0), out = [];
      for (let k = 1; k <= 5; k++) { const m = FX.playSeason(k * 13).weeks[sc.week - 1].filter((x) => x.a === g[1])[0]; out.push(gi.map((i) => m.res.r[i]).join(',')); }
      const sv = JSON.parse(save); sc.live = sv.live; sc.final = sv.final; sc.teams[g[1]].tot.GGP = sv.ga; sc.teams[g[2]].tot.GGP = sv.gb; DP.liveOddsCache = {};
      return { out: out };
    });
    ok(lw.skip || lw.out.every((x) => x.split(',').length > 0 && x.split(',').every((y) => y === '-2')), 'audit 3: a live week where both teams miss the goalie minimum is a loss for both in the playout (' + (lw.out || []).join(' | ') + ')');
  }

  // the season playout uses a finished week's real result, not a fresh draw
  const fin = await run(() => {
    const E = DP.E, FX = DP.FX, sc = DP.league.score;
    if (!sc || !sc.teams || !sc.week) return { skip: 1 };
    const was = sc.final; sc.final = true; DP.liveOddsCache = {};
    const wi = sc.week - 1, diffs = [];
    const finals = {};
    DP.meta.h2h.filter((g) => g[0] === sc.week).forEach((g) => { if (!sc.teams[g[1]] || !sc.teams[g[2]]) return; const cr = E.catResults(E.weekVec(sc.teams[g[1]].tot), E.weekVec(sc.teams[g[2]].tot)); finals[g[1] + '|' + g[2]] = [cr.filter((x) => x === 1).length, cr.filter((x) => x === -1).length]; });
    let n = 0;
    for (let k = 1; k <= 3; k++) (FX.playSeason(k * 101).weeks[wi] || []).forEach((m) => { const f = finals[m.a + '|' + m.b]; if (!f) return; n++; if (f[0] !== m.res.wa || f[1] !== m.res.wb || !m.fin) diffs.push(m.a + ' v ' + m.b); });
    sc.final = was; DP.liveOddsCache = {};
    return { n, diffs };
  });
  ok(fin.skip || (fin.n > 0 && fin.diffs.length === 0), 'audit: a final week plays out as its real result in every season draw (' + (fin.n || 0) + ' matchups, ' + (fin.diffs ? fin.diffs.length : 0) + ' different)');

  // ---- second usability test (2026-12-12): each of these was a finding
  {
    const go = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(900); };
    const toast = () => page.evaluate(() => (document.querySelector('#fxtoast') || {}).innerText || '');
    // a paused auction takes no bids and its clocks stand still
    await run(() => DP.FX.reset()); await go('#/app-auction'); await page.click('#au-start'); await page.waitForTimeout(1200);
    await page.click('#au-pause'); await page.waitForTimeout(700);
    const c1 = await page.$$eval('[data-clock]', (x) => x.map((e) => e.textContent).join('|'));
    const b0 = await run(() => DP.FX.st().au.lots.map((l) => l.bid + l.by).join('|'));
    const inc = await page.$('[data-inc]'); if (inc) { await inc.click(); await page.waitForTimeout(300); }
    const t1 = await toast();
    await page.waitForTimeout(1600);
    const c2 = await page.$$eval('[data-clock]', (x) => x.map((e) => e.textContent).join('|'));
    const b1 = await run(() => DP.FX.st().au.lots.map((l) => l.bid + l.by).join('|'));
    ok(inc && /paused/i.test(t1) && b0 === b1, 'ux2: a paused auction refuses bids (' + t1.slice(0, 60) + ')');
    ok(c1 === c2 && c1.length > 0, 'ux2: a paused auction\'s clocks stand still (' + c1.slice(0, 30) + ' / ' + c2.slice(0, 30) + ')');
    // a max equal to the leading bid says why it isn't leading (tenth usability test)
    const mn = await run(() => { const a = DP.FX.st().au, l = a.lots.find((x) => x.by && x.by !== DP.FX.me()); if (!l) return null; a.mx = a.mx || {}; a.mx[l.id] = l.bid; DP.FX.save(); DP.render(); return l.id; });
    await page.waitForTimeout(300);
    const mt = mn ? await run((id) => { const c = document.querySelector('[data-lot="' + id + '"]'), n = c && c.closest('.fxlot').querySelector('.fxmaxnote'); return n ? n.textContent : ''; }, mn) : '';
    ok(mn && /equals the lead/.test(mt) && /set first/.test(mt), 'm17: a max equal to the lead says why it isn\'t leading (' + mt.slice(0, 60) + ')');
    if (mn) await run((id) => { delete DP.FX.st().au.mx[id]; DP.FX.save(); DP.render(); }, mn);
    await page.waitForTimeout(300);
    // sim to the end can fill my open spots too, and the finished room shows no max bid
    await page.click('#au-pause'); await page.waitForTimeout(300);
    await page.click('#au-sim'); await page.waitForTimeout(300);
    const hasAuto = !!(await page.$('#aus-auto'));
    if (hasAuto) await page.click('#aus-auto'); else await page.click('#aus-mine');
    await page.waitForTimeout(1500);
    const fin = await page.evaluate(() => ({ me: (document.querySelector('#au-me') || {}).innerText || '', t: (document.querySelector('#fxtoast') || {}).innerText || '' }));
    ok(hasAuto && /Auction over/.test(fin.t) && !/Max bid/.test(fin.me) && /Open spots/.test(fin.me), 'ux2: sim to the end offers to fill my spots and the finished room drops the max bid (' + fin.t.slice(0, 70) + ')');
    ok(/roster is full|0\s*\n?\s*Open spots|Open spots\s*\n?\s*0/.test(fin.t + ' ' + fin.me), 'ux2: letting the sim fill my spots fills my roster (' + fin.me.replace(/\s+/g, ' ').slice(0, 90) + ')');
    // the draft room drops its live controls once the last pick is in
    await run(() => DP.FX.reset()); await go('#/app-draft'); await page.click('#dr-live'); await page.waitForTimeout(900);
    await page.focus('#dr-pool [data-dpick]'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    const dpf = await page.evaluate(() => { const a = document.activeElement; return { pool: !!(a && a.closest('#dr-pool')), tag: a && a.tagName, n: DP.FX.st().dr.picks.length }; });
    ok(dpf.n === 1 && dpf.pool && dpf.tag === 'BUTTON', 'm18: after a pick the keyboard stays in the pool, not the top of the page (' + JSON.stringify(dpf) + ')');
    await run(() => { const d = DP.FX.st().dr; d.i = d.order.length - 1; DP.FX.save(); DP.render(); }); await page.waitForTimeout(600);
    await page.click('#dr-pool [data-dpick]'); await page.waitForTimeout(900);
    const dn = await page.evaluate(() => ({ pause: !!document.querySelector('#dr-pause'), sim: !!document.querySelector('#dr-sim'), trade: !!document.querySelector('#dr-trade'), txt: document.querySelector('#main').innerText }));
    ok(!dn.pause && !dn.sim && !dn.trade && /Finished/.test(dn.txt) && /The draft is complete/.test(dn.txt), 'ux2: a finished draft shows no Pause, Sim or Trade picks');
    // the lineup offers no swap with a player in the same slot
    await run(() => DP.FX.reset()); await go('#/app-team');
    const fid = await run(() => DP.FX.inSlot('ROO', 'F')[0].id);
    await page.click('[data-sel="' + fid + '"]'); await page.waitForTimeout(500);
    const sw = await run(() => [...document.querySelectorAll('[data-swap]')].map((b) => DP.FX.slot(DP.E.byId[b.dataset.swap])));
    ok(sw.length > 0 && sw.every((x) => x !== 'F'), 'ux2: moving a forward starter offers swaps only outside the F slots (' + [...new Set(sw)].join(',') + ')');
    // keyboard focus comes back to the control after the page redraws
    const fid2 = await run(() => DP.FX.inSlot('ROO', 'F')[1].id);
    await page.click('[data-cancel], [data-sel="' + fid + '"]'); await page.waitForTimeout(400);
    await page.focus('button[data-sel="' + fid2 + '"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    // (since the sixth usability test, picking a player up sends focus to the first place he can go)
    const foc = await page.evaluate(() => { const a = document.activeElement; return !a || !a.dataset ? '' : a.dataset.swap ? 'swap' : a.dataset.to ? 'to' : a.classList.contains('fxselbar') ? 'bar' : a.dataset.sel ? 'sel:' + a.dataset.sel : a.tagName; });
    ok(['swap', 'to', 'bar'].indexOf(foc) >= 0, 'ux2: after Move, focus is on the first place he can go after the lineup redraws (' + foc + ')');
    await page.keyboard.press('Escape');
    // a page that doesn't exist says so
    await go('#/app-playoffs');
    const miss = await page.evaluate(() => document.querySelector('#main').innerText);
    ok(/no page called/.test(miss) && /app-playoffs/.test(miss), 'ux2: an unknown app page says so');
    // rulebook search: word starts, synonyms, every word
    await go('#/app-rules');
    const rb = async (q) => { await page.fill('#rb-q', q); await page.waitForTimeout(150); return page.$$eval('.fxrules li:not([hidden])', (x) => x.filter((e) => e.offsetParent !== null).map((e) => e.innerText)); };
    const ir = await rb('IR'), term = await rb('term'), mb = await rb('max bid');
    ok(ir.length > 0 && ir.every((t) => /(^|[^a-z0-9])(IR|injured reserve)/i.test(t)), 'ux2: rulebook "IR" finds IR rules, not "first" (' + ir.length + ')');
    ok(term.length > 0 && mb.length > 0, 'ux2: rulebook finds "term" and "max bid" (' + term.length + ', ' + mb.length + ')');
    // waiver claim: cancel it
    const cc = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); const s = FX.st(); s.set.waiverHours = 48;
      const other = E.teams.find((t) => t !== 'ROO');
      const wp = FX.roster(other).filter((p) => !p.G && FX.k(p).ct !== 'MNR' && FX.slot(p) !== 'MIN').sort((a, b) => (a.WAR || 0) - (b.WAR || 0))[0];
      FX.drop(wp, 'test');
      const err = FX.claim('ROO', wp, null); const n1 = s.claims.length;
      FX.unclaim('ROO', wp.id); return { err: err || '', n1: n1, n2: s.claims.length };
    });
    ok(cc.n1 === 1 && cc.n2 === 0, 'ux2: a waiver claim can be cancelled (' + JSON.stringify(cc) + ')');
    // adding a forward for a starting defenseman moves a bench defenseman up
    const up = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); const s = FX.st(); const me = 'ROO';
      const bd = FX.inSlot(me, 'BN').filter((p) => p.D && !p.fd)[0]; if (!bd) return { skip: 1 };
      const sd = FX.inSlot(me, 'D')[0], nD = FX.inSlot(me, 'D').length;
      const fa = E.P.filter((p) => !FX.owner(p) && !p.G && !p.D && p.r && !FX.onWaivers(p) && p.ct !== 'MNR' && !(p.rk && !p.cgp))[0];
      const err = FX.add(me, fa, sd);
      return { err: err || '', nD: nD, nD2: FX.inSlot(me, 'D').length, up: FX.slot(bd) };
    });
    ok(up.skip || (!up.err && up.nD2 === up.nD && up.up === 'D'), 'ux2: dropping a starting D for a forward moves a bench D into the lineup (' + JSON.stringify(up) + ')');
    // a trade made in the app before the deadline moves the hometown discount to the new team
    const htd = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset();
      const p = E.P.filter((x) => FX.owner(x) && E.htdTeam(x) === FX.owner(x) && FX.slot(x) !== 'MIN')[0]; if (!p) return { skip: 1 };
      const a = FX.owner(p); let er = 'no legal trade found', b = null;
      // a swap both teams can afford (cap and roster): try bench players of each other team until one goes through
      for (const t of E.teams.filter((x) => x !== a)) {
        for (const q of FX.roster(t).filter((x) => FX.slot(x) === 'BN' || FX.slot(x) === 'F' || FX.slot(x) === 'D')) {
          const tr = { id: 'tx' + q.id, from: a, to: t, give: ['p:' + p.id], get: ['p:' + q.id], status: 'review', d: new Date().toISOString() };
          if (FX.tradeBlock(tr)) continue;
          FX.st().trades.push(tr); er = FX.execTrade(tr); if (!er) { b = t; break; }
        }
        if (b) break;
      }
      return { er: er || '', a: a, b: b, h: FX.htdOf(p), own: FX.owner(p), before: new Date() < new Date(E.RULES.tradeDeadline) };
    });
    ok(htd.skip || (!htd.er && htd.own === htd.b && (htd.before ? htd.h === htd.b : htd.h === null)), 'ux2: the hometown discount follows a trade made before the deadline (' + JSON.stringify(htd) + ')');
    // the trading block: a player already in an accepted deal can't be shopped, and says why
    const pid = await run(() => {
      const FX = DP.FX; FX.reset(); const me = 'ROO', p = FX.roster(me).filter((x) => FX.slot(x) === 'F')[0], o = DP.E.teams.find((t) => t !== me), q = FX.roster(o).filter((x) => FX.slot(x) === 'BN')[0];
      FX.st().trades.push({ id: 'tb1', from: me, to: o, give: ['p:' + p.id], get: ['p:' + q.id], status: 'review', d: new Date().toISOString() }); FX.save(); return p.id;
    });
    await go('#/app-trades?tab=block'); await page.click('[data-shop="' + pid + '"]'); await page.waitForTimeout(400);
    const blk = await page.$eval('#fxtr-offers', (e) => e.innerText);
    ok(/accepted deal/.test(blk), 'ux2: the trading block says a player in a deal under review can\'t be shopped (' + blk.slice(0, 70) + ')');
    // the trade builder unticks a player who is now in an accepted deal
    const o2 = await run(() => DP.E.teams.find((t) => t !== 'ROO'));
    await go('#/app-trades?with=' + o2); await page.waitForTimeout(400);
    const gk = await run(() => { const FX = DP.FX; const p = FX.roster('ROO').filter((x) => FX.slot(x) === 'D')[0]; return 'p:' + p.id; });
    await page.check('input[data-k="' + gk + '"][data-side="give"]'); await page.waitForTimeout(300);
    await run((k) => { const FX = DP.FX, o = DP.E.teams.find((t) => t !== 'ROO' && t !== DP.E.teams.find((u) => u !== 'ROO')); const q = FX.roster(o).filter((x) => FX.slot(x) === 'BN')[0]; FX.st().trades.push({ id: 'tb2', from: 'ROO', to: o, give: [k], get: ['p:' + q.id], status: 'review', d: new Date().toISOString() }); FX.save(); }, gk);
    await go('#/app-trades?tab=hist'); await go('#/app-trades?with=' + o2); await page.waitForTimeout(400);
    const still = await page.$eval('input[data-k="' + gk + '"][data-side="give"]', (e) => e.checked);
    const note = await page.$eval('#fxtr', (e) => e.innerText);
    ok(!still && /unticked/.test(note), 'ux2: the trade builder unticks a player now in an accepted deal');
    // the commissioner vetoes with a reason; a settings change asks for one and can be undone
    await run(() => { const FX = DP.FX; FX.reset(); const s = FX.st(); s.set.tradeReview = 'commish'; const a = 'ROO', b = DP.E.teams.find((t) => t !== a); s.trades.push({ id: 'tv1', from: a, to: b, give: ['p:' + FX.inSlot(a, 'BN')[0].id], get: ['p:' + FX.inSlot(b, 'BN')[0].id], status: 'review', d: new Date().toISOString(), reviewUntil: new Date(Date.now() + 864e5).toISOString() }); FX.save(); });
    await go('#/app-commish');
    const rvTxt = await page.$eval('.fxrv', (e) => e.innerText).catch(() => '');
    await page.click('[data-veto="tv1"]'); await page.waitForTimeout(300);
    await page.fill('#cmq-why', 'test veto reason'); await page.click('#cmq-go'); await page.waitForTimeout(500);
    const vt = await run(() => { const s = DP.FX.st(); return { st: s.trades.find((t) => t.id === 'tv1').status, log: (s.log[0] || {}).t || '' }; });
    ok(vt.st === 'vetoed' && /test veto reason/.test(vt.log), 'ux2: a veto asks for a reason and logs it (' + vt.log.slice(0, 80) + ')');
    ok(/Dynasty value \(HQ\)/.test(rvTxt) && /review ends in/.test(rvTxt), 'ux2: the review list shows each side\'s value and the time left (' + rvTxt.replace(/\s+/g, ' ').slice(0, 90) + ')');
    const r0 = await run(() => DP.FX.st().set.rosterMax);
    await go('#/app-commish'); await page.fill('#cm-ros', String(r0 + 2)); await page.click('#cm-save'); await page.waitForTimeout(300);
    await page.fill('#cmq-why', 'test: bigger rosters'); await page.click('#cmq-go'); await page.waitForTimeout(500);
    const r1 = await run(() => DP.FX.st().set.rosterMax);
    await go('#/app-cmtools'); await page.click('[data-undo]'); await page.waitForTimeout(500);
    const r2 = await run(() => DP.FX.st().set.rosterMax);
    ok(r1 === r0 + 2 && r2 === r0, 'ux2: a settings change needs a reason and can be undone from the log (' + [r0, r1, r2].join(' → ') + ')');
    await run(() => DP.FX.reset());
  }

  // ---- third usability test (2026-12-12): the offseason flow, commissioner tools, the board
  {
    const go = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(900); };
    // next season's roster: an auction win by the player's own team stays (hometown discount price), one by another team leaves
    const nx = await run(() => {
      const FX = DP.FX; FX.reset(); const s = FX.st();
      const us = FX.decisionsOf('ROO').filter((x) => x.kind === 'ufa'); if (us.length < 2) return { skip: 1 };
      const other = DP.E.teams.find((t) => t !== 'ROO');
      s.au = { sold: [{ id: us[0].p.id, t: 'ROO', price: 3.2, pay: 2.88, term: 2, htd: 1 }, { id: us[1].p.id, t: other, price: 2, pay: 2, term: 1 }], lots: [], mx: {}, bud: {}, open: {}, pool: [], order: [], log: [] };
      const N = FX.next27('ROO'), r0 = N.rows.find((r) => r.p.id === us[0].p.id), g1 = N.gone.find((g) => g.p.id === us[1].p.id);
      const res = { kept: !!(r0 && r0.au && r0.sal === 2.88 && r0.thru === 2), notGone: !N.gone.some((g) => g.p.id === us[0].p.id), left: g1 ? g1.why : '', notRow: !N.rows.some((r) => r.p.id === us[1].p.id) };
      s.au = null; return res;
    });
    ok(nx.skip || (nx.kept && nx.notGone), 'ux3: a player won back at the auction by his own team is on next season\'s roster at the discounted price (' + JSON.stringify(nx) + ')');
    ok(nx.skip || (/signed with/.test(nx.left) && nx.notRow), 'ux3: a player another team won at the auction leaves next season\'s roster (' + (nx.left || '') + ')');
    // drafted prospects with no player page land on next season's roster by name; commissioner contract edits count
    const dk = await run(() => {
      const FX = DP.FX; FX.reset(); const s = FX.st();
      s.dr = { picks: [{ i: 3, owner: 'ROO', key: 'tk:test', name: 'Test Prospect', pos: 'D', team: 'OHL', pid: null }], order: [], i: 4, q: [] };
      const p = FX.roster('ROO').filter((x) => x.yCost && typeof x.yCost[1] === 'number' && x.yStatus && x.yStatus[1] !== 'UFA' && FX.k(x).ct !== 'MNR' && !FX.decisionsOf('ROO').some((d) => d.p === x))[0];
      s.k[p.id] = { ct: FX.k(p).ct, cy: [FX.sal(p, 0), 7.25, 7.25, 'UFA'] };
      const N = FX.next27('ROO'), st = N.rows.find((r) => r.p.stub), r = N.rows.find((x) => x.p.id === p.id);
      const res = { stub: st ? st.p.n + '|' + (st.mnr ? 'mnr' : '') : '', sal: r ? r.sal : null, thru: r ? r.thru : null };
      s.dr = null; delete s.k[p.id]; return res;
    });
    ok(dk.stub === 'Test Prospect|mnr', 'ux3: a drafted prospect with no player page is on next season\'s roster as MNR (' + dk.stub + ')');
    ok(dk.sal === 7.25 && dk.thru === 2, 'ux3: a commissioner\'s contract edit sets next season\'s salary and term (' + dk.sal + ', through ' + dk.thru + ')');
    // eleventh test: a team's call stays with that team (a traded player's new team starts from the model call), and a
    // contract changed in the app governs instead of the data's RFA / ELC call
    const fol = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset();
      const A = E.teams.find((t) => FX.decisionsOf(t).some((x) => x.kind === 'rfa' || x.kind === 'elc')); if (!A) return { skip: 1 };
      const x = FX.decisionsOf(A).find((y) => y.kind === 'rfa' || y.kind === 'elc'), Bt = E.teams.find((t) => t !== A), id = x.p.id, s = FX.st();
      s.off.dec[id] = { walk: 1, t: A }; FX.save();
      const mine = !!FX.decOf(x.p);
      s.own[id] = Bt; FX.save();
      const theirs = FX.decOf(x.p), atB = FX.decisionsOf(Bt).find((y) => y.p.id === id);
      s.k[id] = { ct: 'BID', cy: [2.5] }; FX.save();
      const after = FX.decisionsOf(Bt).find((y) => y.p.id === id);
      FX.reset();
      return { mine: mine, theirs: theirs, atB: atB ? atB.kind : null, after: after ? after.kind : null };
    });
    ok(fol.skip || (fol.mine && fol.theirs === null && (fol.atB === 'rfa' || fol.atB === 'elc')), 'eleventh: a decision stays with the team that made it; the new team starts from the model call (' + JSON.stringify(fol) + ')');
    ok(fol.skip || fol.after === 'ufa', 'eleventh: a contract changed in the app (a one-year deal) makes him a free agent-to-be, not the data\'s RFA call (' + JSON.stringify(fol) + ')');
    // a released MNR graduate goes into the auction pool
    const gr = await run(() => { const FX = DP.FX; FX.reset(); const g = DP.E.teams.map((t) => FX.decisionsOf(t).find((x) => x.kind === 'grad')).find(Boolean); if (!g) return { skip: 1 }; FX.st().off.dec[g.p.id] = { release: 1 }; FX.save(); return { id: g.p.id, team: FX.owner(g.p), proj: !!g.proj, line: DP.FX.overLine(g.p) }; });
    if (!gr.skip) { await run((t) => { DP.FX.st().me = DP.FX.st().me; }, gr.team); await go('#/app-auction'); await page.click('#au-start'); await page.waitForTimeout(900); }
    const inPool = gr.skip ? true : await run((id) => DP.FX.st().au.pool.indexOf(id) >= 0, gr.id);
    ok(gr.skip || inPool, 'ux3: a released MNR graduate goes to the auction (' + JSON.stringify(gr) + ')');
    ok(gr.skip || gr.proj === !gr.line, 'ux3: a graduate still under the games line is marked as projected (' + JSON.stringify(gr) + ')');
    // the report card counts what teams pay (bid less the hometown discount)
    if (!gr.skip) {
      await page.click('#au-sim'); await page.waitForTimeout(300); if (await page.$('#aus-auto')) await page.click('#aus-auto'); else await page.click('#aus-mine'); await page.waitForTimeout(1500);
      const rc = await page.evaluate(() => { const row = [...document.querySelectorAll('#au-lots table tr.mine td')].map((td) => td.innerText); const a = DP.FX.st().au, me = DP.FX.me(); const pay = a.sold.filter((x) => x.t === me).reduce((s, x) => s + x.pay, 0); return { cell: row[2] || '', pay: Math.round(pay * 10) / 10, left: row[6] || '' }; });
      ok(rc.cell.replace(/[^0-9.]/g, '') === String(rc.pay.toFixed(1)) && !/−|-\$/.test(rc.left), 'ux3: the auction report card\'s Paid is what the team pays (' + JSON.stringify(rc) + ')');
      await go('#/app-players'); await page.fill('.tbl-search input, input[type=search]', ''); await page.waitForTimeout(200);
      const tag = await run(() => { const a = DP.FX.st().au, w = a.sold.find((x) => !DP.FX.owner(DP.E.byId[x.id])); return w ? DP.FX.auTag(DP.E.byId[w.id]) : 'none'; });
      ok(tag === 'none' || /🔨/.test(tag), 'ux3: a free agent won at the practice auction is tagged on the Players page');
    }
    // a commissioner move before the deadline moves the hometown discount with the player
    const cm = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset();
      const p = E.P.filter((x) => FX.owner(x) && E.htdTeam(x) === FX.owner(x) && FX.slot(x) !== 'MIN')[0]; if (!p) return { skip: 1 };
      const a = FX.owner(p), b = E.teams.find((t) => t !== a), before = FX.pState(p.id);
      FX.st().own[p.id] = b; FX.log('commish', [a, b], 'Commissioner: moved ' + p.n, { cm: { type: 'p', id: p.id, before: before, after: FX.pState(p.id) } });
      return { h: FX.htdOf(p), b: b, pre: FX.deadlineDate() && new Date() < FX.deadlineDate() };
    });
    ok(cm.skip || (cm.pre ? cm.h === cm.b : cm.h === null), 'ux3: a commissioner move counts for the hometown discount (' + JSON.stringify(cm) + ')');
    // the draft room uses the season playout's order
    const dro = await run(() => { const FX = DP.FX; FX.reset(); FX.st().season = FX.playSeason(7); FX.save(); return FX.st().season.draft; });
    await go('#/app-draft'); await page.click('#dr-start'); await page.waitForTimeout(700);
    const d1 = await run(() => { const d = DP.FX.st().dr; return { orig: d.order.filter((o) => o.r === 1).map((o) => o.orig), src: d.src }; });
    const want = dro.filter((t) => d1.orig.indexOf(t) >= 0);
    ok(d1.src === 'season' && JSON.stringify(d1.orig) === JSON.stringify(want), 'ux3: the draft follows the season playout\'s order (' + d1.orig.slice(0, 4).join(',') + ' vs ' + want.slice(0, 4).join(',') + ')');
    // a queue lined up while the room is closed (tenth usability test): star and order it there; the room starts with it
    await run(() => { DP.FX.reset(); }); await go('#/app-draft');
    const pq = await page.$$eval('#dr-pre #dr-pool [data-dq]', (bs) => bs.slice(-3).map((b) => b.dataset.dq));
    ok(pq.length === 3, 'm14: the closed room lists the pool to star (' + pq.length + ')');
    for (const k of pq) { await page.click('#dr-pre #dr-pool [data-dq="' + k + '"]'); await page.waitForTimeout(120); }
    await page.click('#dr-pre #dr-q [data-up="' + pq[2] + '"]'); await page.waitForTimeout(120);
    const pq2 = await run(() => ({ q: DP.FX.st().dq.qT[DP.FX.me()], f: document.activeElement && document.activeElement.dataset.up, n: document.querySelectorAll('#dr-pre #dr-q li').length }));
    ok(JSON.stringify(pq2.q) === JSON.stringify([pq[0], pq[2], pq[1]]) && pq2.n === 3, 'm14: starred and reordered before the room opens (' + JSON.stringify(pq2) + ')');
    ok(pq2.f === pq[2], 'm14: focus stays on the moved prospect\'s button (' + pq2.f + ')');
    ok(await page.$eval('#dr-pre #dr-pool [data-dq="' + pq[0] + '"]', (b) => b.getAttribute('aria-pressed')) === 'true', 'm14: a starred prospect shows as starred');
    await page.click('#dr-start');
    const pq3 = await run(() => DP.FX.st().dr.q.slice());
    ok(JSON.stringify(pq3) === JSON.stringify([pq[0], pq[2], pq[1]]), 'm14: the practice room starts with that queue (' + pq3.length + ')');
    // a lost waiver claim notifies the team; league-wide commissioner changes reach every team
    const wl = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); const s = FX.st(); s.set.waiverHours = 48;
      const [t1, t2, t3] = E.teams.filter((t) => t !== 'ROO').slice(0, 3);
      const wp = FX.roster(t3).filter((p) => !p.G && FX.k(p).ct !== 'MNR' && FX.slot(p) !== 'MIN').sort((a, b) => (a.WAR || 0) - (b.WAR || 0))[0];
      FX.drop(wp, 'test');
      const d1 = FX.roster(t1).filter((p) => FX.slot(p) === 'BN')[0], d2 = FX.roster(t2).filter((p) => FX.slot(p) === 'BN')[0];
      FX.claim(t1, wp, d1); FX.claim(t2, wp, d2); FX.processClaims();
      const winner = FX.owner(wp), loser = winner === t1 ? t2 : t1;
      FX.log('commish', '', 'Commissioner: changed the settings (test)', {});
      return { winner: winner, lost: FX.notes(loser).some((n) => n.ic === '⏳' && /lost/.test(n.t)), cmRoo: FX.notes('ROO').some((n) => n.ic === '🛠️' && /changed the settings/.test(n.t)) };
    });
    ok(wl.lost, 'ux3: a team whose waiver claim lost gets a notification (' + JSON.stringify(wl) + ')');
    ok(wl.cmRoo, 'ux3: a league-wide commissioner change shows in every team\'s notifications');
    // settings: the deadline switch reads Enforced/Off, and the commissioner can set a deadline date
    await run(() => DP.FX.reset()); await go('#/app-commish');
    await page.selectOption('#cm-dl', 'off'); await page.fill('#cm-dld', '2027-02-05'); await page.click('#cm-save'); await page.waitForTimeout(300);
    const dlist = await page.evaluate(() => (document.querySelector('.modal') || document.body).innerText);
    await page.fill('#cmq-why', 'test: practice deadline'); await page.click('#cmq-go'); await page.waitForTimeout(400);
    const dset = await run(() => ({ at: DP.FX.st().set.deadlineAt || '', d: DP.FX.deadlineDate() ? DP.FX.deadlineDate().toISOString().slice(0, 10) : '' }));
    ok(/Enforced → Off/.test(dlist) && /deadline date/.test(dlist), 'ux3: the settings change says "trade deadline Enforced → Off" and names the new date (' + (dlist.match(/trade deadline[^;\n]*/) || [''])[0] + ')');
    ok(/^2027-02-05T/.test(dset.at) && dset.d === '2027-02-06', 'ux3: the commissioner can set a sandbox trade deadline date (' + JSON.stringify(dset) + ')');
    // the board: a poll (vote, change, close), a reaction and a reply
    await run(() => DP.FX.reset()); await go('#/app');
    await page.click('#fxpoll-new'); await page.waitForTimeout(300);
    await page.fill('#pl-q', 'Move the deadline?'); const po = await page.$$('.pl-o'); await po[0].fill('Yes'); await po[1].fill('No'); await po[2].fill('Later');
    await page.click('#pl-go'); await page.waitForTimeout(600);
    const pk = await run(() => { const b = DP.FX.st().board; return b[b.length - 1].id; });
    await page.click('[data-vote="' + pk + '"][data-i="2"]'); await page.waitForTimeout(500);
    await page.click('[data-vote="' + pk + '"][data-i="0"]'); await page.waitForTimeout(500);
    await page.click('[data-rx="' + pk + '"][data-e="👍"]'); await page.waitForTimeout(500);
    await page.click('[data-reply="' + pk + '"]'); await page.waitForTimeout(200);
    await page.fill('form[data-rform="' + pk + '"] input', 'Yes, a week later'); await page.click('form[data-rform="' + pk + '"] button'); await page.waitForTimeout(500);
    await page.click('[data-pclose="' + pk + '"]'); await page.waitForTimeout(500);
    const bd = await run((k) => { const b = DP.FX.st().board, p = b.find((x) => x.id === k), last = b[b.length - 1]; return { opts: p.poll.opts.join('/'), v: p.poll.votes.ROO, closed: !!p.poll.closed, rx: (p.rx['👍'] || []).join(','), re: (p.re || []).map((r) => r.t).join('|'), res: last.t }; }, pk);
    const btxt = await page.$eval('#fxboard', (e) => e.innerText);
    ok(bd.opts === 'Yes/No/Later' && bd.v === 0 && bd.closed && /Poll closed/.test(bd.res) && /Yes 1/.test(bd.res), 'ux3: a poll takes one vote per team, changeable, and posts its result when closed (' + JSON.stringify(bd).slice(0, 120) + ')');
    ok(bd.rx === 'ROO' && bd.re === 'Yes, a week later' && /Yes, a week later/.test(btxt) && /1 of 14 teams voted/.test(btxt), 'ux3: board reactions and replies show (' + bd.rx + ' / ' + bd.re + ')');
    // a commissioner's announcement: pinned at the top of League home, on the board, and a note for every other team
    await page.click('#fxann-new'); await page.waitForTimeout(300);
    await page.fill('#an-t', 'The auction is Saturday.\nLock your decisions by Friday.'); await page.click('#an-go'); await page.waitForTimeout(600);
    const an = await run(() => { const FX = DP.FX, b = FX.st().board, p = b[b.length - 1], other = DP.E.teams.find((t) => t !== FX.me()); return { cm: p.cm, ann: p.ann, box: (document.querySelector('#fxann') || {}).innerText || '', pin: /pinned/.test(document.querySelector('#fxboard').innerText), noteO: FX.notes(other).some((n) => /^ann:/.test(n.k) && n.now && /Commissioner:/.test(n.t)), noteMe: FX.notes(FX.me()).some((n) => /^ann:/.test(n.k)), id: p.id }; });
    ok(an.cm && an.ann && /From the commissioner/.test(an.box) && /Saturday\.\nLock your decisions/.test(an.box) && an.pin && an.noteO && !an.noteMe, 'an announcement is pinned on League home (line breaks kept), marked on the board, and notifies every other team (' + JSON.stringify(an).slice(0, 180) + ')');
    await page.click('#fxann [data-unpin]'); await page.waitForTimeout(500);
    const an2 = await run((k) => ({ box: !!document.querySelector('#fxann'), still: DP.FX.st().board.some((p) => p.id === k), note: DP.FX.notes(DP.E.teams.find((t) => t !== DP.FX.me())).some((n) => /^ann:/.test(n.k)) }), an.id);
    ok(!an2.box && an2.still && !an2.note, 'unpinned: off the top of League home and out of the notifications, still on the board (' + JSON.stringify(an2) + ')');
    await run(() => DP.FX.reset());
  }
  // ---- cap space in trades (this season only, like the real league's traded cap)
  {
    const ct = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); FX.st().set.tradeReview = 'none'; FX.st().set.deadline = false;
      const o = {}, me = 'ROO', oth = E.teams.find((t) => t !== me);
      const p = FX.roster(oth).find((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR');
      o.c0 = [FX.cap(me).space, FX.cap(oth).space, FX.cap(me, 1).space];
      const tr = { from: me, to: oth, give: [FX.capKey(1.5)], get: ['p:' + p.id] };
      o.lbl = FX.assetLabel(tr.give[0]);
      o.val = E.tradeValue([{ from: me, to: oth, asset: { kind: 'cap', amt: 1.5, cur: true } }])[oth].net;
      o.err = FX.execTrade(FX.send(tr));
      o.c1 = [FX.cap(me).space, FX.cap(oth).space, FX.cap(me, 1).space];
      o.cap1 = FX.cap(oth).cap - E.capOf(oth, 0);
      const e = FX.st().log.find((x) => x.kind === 'trade'); o.logt = e.t;
      o.rerr = FX.reverse(e, 'test');
      o.c2 = [FX.cap(me).space, FX.cap(oth).space]; o.x2 = Object.keys(FX.st().capX || {}).length;
      o.big = FX.tradeBlock({ from: me, to: oth, give: [FX.capKey(FX.cap(me).space + 5)], get: ['p:' + p.id] });
      o.two = FX.tradeBlock({ from: me, to: oth, give: [FX.capKey(1), FX.capKey(2)], get: ['p:' + p.id] });
      o.bad = FX.tradeBlock({ from: me, to: oth, give: ['c:abc'], get: ['p:' + p.id] });
      // two deals in review can both carry cap: cap is never "spoken for" like a player
      o.held = FX.tradeHeld({ id: 'x', from: me, to: oth, give: [FX.capKey(1)], get: [] });
      o.oth = oth; o.pid = p.id;
      return o;
    });
    const r3 = (x) => Math.round(x * 1000) / 1000;
    ok(ct.err === '' && r3(ct.c0[0] - ct.c1[0]) === 1.5 && r3(ct.c1[1] - ct.c0[1]) === 1.5 && r3(ct.c1[2]) === r3(ct.c0[2]), 'cap trade: $1.5M moves from sender to receiver this season only (' + JSON.stringify([ct.c0, ct.c1]) + ')');
    ok(r3(ct.cap1) === 1.5 && /\$1\.50M of 2026-27 cap space/.test(ct.logt) && ct.val > 0, 'cap trade: the receiver\'s cap shows it, the log names it, the HQ model values it (' + ct.logt + ')');
    ok(ct.rerr === '' && r3(ct.c2[0]) === r3(ct.c0[0]) && r3(ct.c2[1]) === r3(ct.c0[1]) && ct.x2 === 0, 'cap trade: a commissioner reverse puts both caps back');
    ok(/over the cap/.test(ct.big) && /one amount/.test(ct.two) && /valid number/.test(ct.bad) && ct.held === '', 'cap trade: blocked over the cap, two amounts or a bad number; never held (' + [ct.big, ct.two, ct.bad].join(' | ') + ')');
    // the builder: type cap space, the deal box shows the new cap space and the card names it
    await page.evaluate((o) => { location.hash = '#/app-trades?with=' + o; }, ct.oth); await page.waitForTimeout(1200);
    await page.click('input[data-k="p:' + ct.pid + '"]', { force: true });
    await page.fill('input[data-cap="give"]', '2'); await page.waitForTimeout(900);
    const evt = await page.$eval('#fxtr-ev', (e) => e.innerText);
    const sp = await run(() => DP.U.m(DP.FX.cap('ROO').space - 2, 2));
    ok(evt.indexOf(sp) >= 0, 'cap trade builder: typing $2M of cap shows your space after the deal (' + sp + ')');
    await run(() => DP.FX.reset());
  }
  // ---- three-team trades: legs from team to team, every other team says yes, checks and reverse cover all three
  {
    const m3 = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); const S = FX.st(); S.set.tradeReview = 'commish'; S.set.deadline = false;
      const me = 'ROO', [b, c] = E.teams.filter((t) => t !== me), o = { b, c };
      const mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0));
      const pm = mn(me)[0], pb = mn(b)[0], pc = mn(c)[0];
      const ring = { from: me, to: b, teams: [me, b, c], legs: [{ f: me, t: b, k: 'p:' + pm.id }, { f: b, t: c, k: 'p:' + pb.id }, { f: c, t: me, k: 'p:' + pc.id }, { f: c, t: b, k: FX.capKey(0.5) }], give: [], get: [] };
      o.blk = FX.tradeBlock(ring);
      const t = FX.send(JSON.parse(JSON.stringify(ring)));
      o.awaits = [FX.tradeAwaits(t, b), FX.tradeAwaits(t, c), FX.tradeAwaits(t, me)].join();
      t.acc = { [b]: 1, [c]: 1 }; FX.st().set.tradeReview = 'none'; o.acc = JSON.stringify(FX.acceptTrade(t)); FX.st().set.tradeReview = 'commish';
      o.own = [FX.owner(pm), FX.owner(pb), FX.owner(pc)].join(); o.cap = [FX.cap(b).cap - E.capOf(b, 0), FX.cap(c).cap - E.capOf(c, 0)].join();
      const e = S.log.find((x) => x.kind === 'trade'); o.logTeams = e.team.join(); o.logT = e.t;
      o.rev = FX.reverse(e, 'test'); o.own2 = [FX.owner(pm), FX.owner(pb), FX.owner(pc)].join(); o.capX2 = Object.keys(S.capX || {}).length;
      o.dup = FX.tradeBlock({ from: me, to: b, teams: [me, b, c], legs: [{ f: me, t: b, k: 'p:' + pm.id }, { f: me, t: c, k: 'p:' + pm.id }], give: [], get: [] });
      o.idle = FX.tradeBlock({ from: me, to: b, teams: [me, b, c], legs: [{ f: me, t: b, k: 'p:' + pm.id }, { f: b, t: me, k: 'p:' + pb.id }], give: [], get: [] });
      // the AI managers answer: two top picks for two fringe prospects, each AI says yes; the deal goes to review
      const pk = FX.picksOf(me).sort((x, y) => E.pickValue(y) - E.pickValue(x));
      const good = { from: me, to: b, teams: [me, b, c], legs: [{ f: me, t: b, k: 'k:' + E.pickKey(pk[0]) }, { f: me, t: c, k: 'k:' + E.pickKey(pk[1]) }, { f: b, t: me, k: 'p:' + pb.id }, { f: c, t: me, k: 'p:' + pc.id }], give: [], get: [] };
      const t2 = FX.send(JSON.parse(JSON.stringify(good))); o.ans = FX.answer(t2).a; o.st2 = t2.status; o.id2 = t2.id;
      // and one no ends it
      const bad = { from: me, to: b, teams: [me, b, c], legs: [{ f: b, t: me, k: 'k:' + E.pickKey(FX.picksOf(b).sort((x, y) => E.pickValue(y) - E.pickValue(x))[0]) }, { f: c, t: b, k: 'p:' + mn(c)[1].id }, { f: me, t: c, k: 'p:' + mn(me)[1].id }], give: [], get: [] };
      const t3 = FX.send(JSON.parse(JSON.stringify(bad))); const a3 = FX.answer(t3); o.ans3 = a3.a + ' ' + t3.status + ' ' + (a3.who || '');
      return o;
    });
    ok(m3.blk === '' && m3.awaits === 'true,true,false', 'three-team: a ring trade is legal and waits on both other teams (' + m3.blk + ' ' + m3.awaits + ')');
    ok(/"done":true/.test(m3.acc) && m3.own === [m3.b, m3.c, 'ROO'].join() && m3.cap === '0.5,-0.5', 'three-team: each player lands with the team the leg names and the cap moves (' + m3.own + ' / ' + m3.cap + ')');
    ok(m3.logTeams === ['ROO', m3.b, m3.c].join() && /^3-team trade: .* gets /.test(m3.logT), 'three-team: the log names all three teams (' + m3.logT.slice(0, 80) + ')');
    ok(m3.rev === '' && m3.own2 === ['ROO', m3.b, m3.c].join() && m3.capX2 === 0, 'three-team: a commissioner reverse puts every player and the cap back');
    ok(/twice/.test(m3.dup) && /neither give nor get/.test(m3.idle), 'three-team: a piece sent twice or a team left out is blocked');
    ok(m3.ans === 'accept' && m3.st2 === 'review', 'three-team: both AI managers say yes and the deal goes to commissioner review (' + m3.ans + ' ' + m3.st2 + ')');
    ok(/^decline declined /.test(m3.ans3), 'three-team: one AI no ends the offer (' + m3.ans3 + ')');
    await page.evaluate(() => { location.hash = '#/app-commish'; }); await page.waitForTimeout(900);
    const rvt = await page.$eval('.fxrv', (e) => e.textContent).catch(() => '');
    ok(/gets/.test(rvt) && !!(await page.$('[data-ok="' + m3.id2 + '"]')), 'three-team: the review list shows what each team gets, with Approve');
    // the builder: a third team, where each piece goes
    await page.evaluate((b) => { location.hash = '#/app-trades?with=' + b; }, m3.b); await page.waitForTimeout(1200);
    await page.selectOption('#fxtr-with2', m3.c); await page.waitForTimeout(500);
    const ids = await run(([b, c]) => { const FX = DP.FX, mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0)); return [mn('ROO')[2].id, mn(b)[2].id, mn(c)[2].id]; }, [m3.b, m3.c]);
    ok(await run(() => document.activeElement && document.activeElement.id === 'fxtr-with2') && (await page.$$('.fxtrg .card')).length === 3, 'three-team builder: picking a third team shows three rosters and keeps focus on the picker');
    for (const id of ids) await page.click('input[data-k="p:' + id + '"]', { force: true });
    await page.waitForTimeout(400);
    await page.selectOption('select[data-dest="p:' + ids[1] + '"]', m3.c); await page.waitForTimeout(600);
    const dst = await run((k) => { const s = document.querySelector('select[data-dest="' + k + '"]'); return { v: s && s.value, f: document.activeElement === s }; }, 'p:' + ids[1]);
    ok(dst.v === m3.c && dst.f && /All of them must say yes/.test(await page.$eval('#fxtr-ev', (e) => e.textContent)), 'three-team builder: a piece can be sent to the third team, focus stays on its picker, and all three reads show');
    await run(() => DP.FX.reset());
  }
  // ---- the league clock: waiver periods, review windows and unanswered offers settle on their own when time is up
  {
    const ck = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); const S = FX.st(); S.set.tradeReview = 'commish'; S.set.deadline = false;
      const o = {}, me = 'ROO', [b, c, d] = E.teams.filter((t) => t !== me);
      const pb = FX.roster(b).filter((q) => FX.slot(q) === 'BN')[0];
      FX.drop(pb);
      FX.claim(c, pb, FX.roster(c).filter((q) => FX.slot(q) === 'BN')[0]); FX.claim(d, pb, FX.roster(d).filter((q) => FX.slot(q) === 'BN')[0]);
      const pr0 = FX.priority(); o.want = pr0.indexOf(c) < pr0.indexOf(d) ? c : d;
      o.early = FX.runDue().length;
      S.wv[pb.id].until = new Date(Date.now() - 1000).toISOString();
      o.did = FX.runDue().join('|'); o.owner = FX.owner(pb); o.claims = S.claims.length; o.back = FX.priority().indexOf(o.want) === FX.priority().length - 1;
      const mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0));
      const pk = FX.picksOf(me).sort((x, y) => E.pickValue(y) - E.pickValue(x));
      const t1 = FX.send({ from: me, to: b, give: ['k:' + E.pickKey(pk[0])], get: ['p:' + mn(b)[0].id] }); FX.answer(t1); o.s1 = t1.status;
      t1.reviewUntil = new Date(Date.now() - 1000).toISOString(); FX.runDue(); o.s1b = t1.status;
      S.set.tradeReview = 'vote';
      const t2 = FX.send({ from: me, to: c, give: ['p:' + mn(me)[0].id], get: ['k:' + E.pickKey(FX.picksOf(c).sort((x, y) => E.pickValue(y) - E.pickValue(x))[0])] });
      t2.status = 'review'; t2.reviewUntil = new Date(Date.now() - 1000).toISOString(); FX.runDue(); o.s2 = t2.status;
      S.set.tradeReview = 'commish';
      const t3 = FX.send({ from: d, to: me, give: ['p:' + mn(d)[0].id], get: ['p:' + mn(me)[1].id] }); t3.d = new Date(Date.now() - 73 * 3600e3).toISOString(); FX.runDue(); o.s3 = t3.status;
      S.set.autoRun = false; const t4 = FX.send({ from: d, to: me, give: ['p:' + mn(d)[1].id], get: ['p:' + mn(me)[2].id] }); t4.d = new Date(Date.now() - 99 * 3600e3).toISOString(); o.off = FX.runDue().length + ' ' + t4.status;
      S.set.autoRun = true; t4.status = 'review'; t4.reviewUntil = new Date(Date.now() - 5).toISOString(); FX.save(); o.id4 = t4.id;
      return o;
    });
    ok(ck.early === 0 && /won the claim/.test(ck.did) && ck.owner === ck.want && ck.claims === 0 && ck.back, 'clock: claims settle when the waiver period ends, the first team in the waiver order wins and goes to the back (' + ck.did + ')');
    ok(ck.s1 === 'review' && ck.s1b === 'done', 'clock: a trade whose review window ends without a veto goes through');
    ok(ck.s2 === 'vetoed' && ck.s3 === 'expired' && ck.off === '0 pending', 'clock: a vote that vetoes ends the trade, an offer unanswered for 72 h expires, nothing runs with the clock off (' + [ck.s2, ck.s3, ck.off].join(' / ') + ')');
    await page.evaluate(() => { location.hash = '#/app-moves'; }); await page.waitForTimeout(900);
    ok(await run((i) => DP.FX.st().trades.find((x) => x.id === i).status === 'done', ck.id4), 'clock: opening an app page runs it (a review window that had ended goes through)');
    // a message with an offer, and a "looking for" note on the trading block
    await page.evaluate(() => { location.hash = '#/app-trades?tab=block'; }); await page.waitForTimeout(900);
    await page.fill('#fxblk-note', 'a right-shot D who hits'); await page.press('#fxblk-note', 'Tab'); await page.waitForTimeout(300);
    ok(await run(() => DP.FX.st().bnote.ROO === 'a right-shot D who hits'), 'trading block: the "looking for" note saves');
    const ids = await run(() => { const FX = DP.FX, b = DP.E.teams.find((t) => t !== 'ROO'); FX.st().bnote[b] = 'goalie depth'; FX.save(); const mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0)); return { b, me: mn('ROO')[3].id, them: mn(b)[3].id }; });
    await page.evaluate((b) => { location.hash = '#/app-trades?with=' + b; }, ids.b); await page.waitForTimeout(1200);
    ok(/Looking for: “goalie depth”/.test(await page.$eval('.fxtrg', (e) => e.textContent)), 'trade builder: the partner\'s "looking for" note shows on its roster');
    await page.click('input[data-k="p:' + ids.me + '"]', { force: true }); await page.click('input[data-k="p:' + ids.them + '"]', { force: true }); await page.waitForTimeout(700);
    const hasMsg = !!(await page.$('#fxtr-msg'));
    if (hasMsg) { await page.fill('#fxtr-msg', 'Happy to talk'); await page.click('#fxtr-send'); await page.waitForTimeout(1500); }
    const sent = await run(() => { const t = DP.FX.st().trades[0]; return t && t.msg; });
    ok(hasMsg && sent === 'Happy to talk', 'trade builder: a message goes with the offer (' + sent + ')');
    await page.evaluate(() => { location.hash = '#/app-trades?tab=hist'; }); await page.waitForTimeout(800);
    const histMsg = /💬 KK: “Happy to talk”/.test(await page.$eval('#fxtr', (e) => e.textContent)) || /💬 [A-Z]+: “Happy to talk”/.test(await page.$eval('#main', (e) => e.textContent));
    ok(histMsg, 'trade cards show the message');
    await run(() => DP.FX.reset());
  }
  // ---- "What would it take?": the cheapest package of yours the other team's AI says yes to
  {
    const T = await run(() => { const FX = DP.FX; FX.reset(); FX.st().set.deadline = false; FX.save(); const b = DP.E.teams.find((t) => t !== 'ROO'); const p = FX.roster(b).filter((q) => ['F', 'D'].includes(FX.slot(q))).sort((x, y) => (y.DV || 0) - (x.DV || 0))[5]; return { b, id: p.id }; });
    await page.evaluate((b) => { location.hash = '#/app-trades?with=' + b; }, T.b); await page.waitForTimeout(1200);
    // an earlier check left a three-team offer with this partner in the builder: Clear all starts over
    const clr0 = await page.$('#fxtr-clr:not([hidden])');
    if (clr0) { await clr0.click(); await page.waitForTimeout(700); }
    ok(!clr0 || await run(() => !document.querySelector('input[data-k]:checked') && document.querySelector('#fxtr-with2').value === '' && document.activeElement.id === 'fxtr-with' && document.querySelector('#fxtr-clr').hidden), 'trade builder: Clear all unticks everything, drops the third team and hides itself');
    await page.click('input[data-k="p:' + T.id + '"]', { force: true }); await page.waitForTimeout(500);
    ok(await run(() => !document.querySelector('#fxtr-clr').hidden), 'trade builder: Clear all shows once something is ticked');
    await page.click('#fxtr-what'); await page.waitForTimeout(2500);
    const wt = await run(() => ({ n: document.querySelectorAll('input[data-side=give]:checked').length, ev: document.querySelector('#fxtr-ev').textContent, f: document.activeElement && document.activeElement.id }));
    ok(wt.n >= 1 && /Added /.test(wt.ev) && /Likely yes/.test(wt.ev) && !!(await page.$('#fxtr-send')) && wt.f === 'fxtr-what', 'What would it take: fills your side with a package their AI says yes to, ready to send (' + wt.n + ' pieces)');
    // pressed again on a deal they already take: nothing more goes in (usability test 5: it added a needless piece)
    await page.click('#fxtr-what'); await page.waitForTimeout(2000);
    const wt2 = await run(() => ({ n: document.querySelectorAll('input[data-side=give]:checked').length, ev: document.querySelector('#fxtr-ev').textContent }));
    ok(wt2.n === wt.n && /Nothing to add/.test(wt2.ev), 'What would it take: a second press on a deal they already take adds nothing (' + wt2.n + ' pieces)');
    await run(() => DP.FX.reset());
  }
  // ---- counter-offers start from the offer, flipped; sending one closes the offer as countered
  {
    const T = await run(() => {
      const FX = DP.FX; FX.reset(); FX.st().set.deadline = false; FX.save();
      const b = DP.E.teams.find((t) => t !== 'ROO'), mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0));
      const cap = DP.E.lockWeek() !== null;
      const tr = FX.send({ from: b, to: 'ROO', give: ['p:' + mn(b)[1].id], get: ['p:' + mn('ROO')[1].id].concat(cap ? ['c:0.5'] : []) });
      const t2 = FX.send({ from: b, to: 'ROO', give: ['p:' + mn(b)[5].id], get: ['p:' + mn('ROO')[5].id] });
      return { b, id: tr.id, id2: t2.id, cap, mine: mn('ROO')[1].id, theirs: mn(b)[1].id, extra: mn(b)[2].id, free: mn(b)[4].id };
    });
    await page.evaluate(() => { location.hash = '#/app-trades?tab=inbox'; }); await page.waitForTimeout(900);
    await page.click('[data-ctr="' + T.id + '"]'); await page.waitForTimeout(1300);
    const c1 = await run((T) => ({ h: location.hash, give: !!document.querySelector('input[data-k="p:' + T.mine + '"]:checked'), get: !!document.querySelector('input[data-k="p:' + T.theirs + '"]:checked'), cap: (document.querySelector('input[data-cap=give]') || {}).value, ban: !!document.querySelector('.fxctrb'), send: (document.querySelector('#fxtr-send') || {}).textContent }), T);
    ok(c1.h.indexOf('with=' + T.b) > 0 && c1.give && c1.get && (!T.cap || c1.cap === '0.5') && c1.ban && c1.send === 'Send counter', 'counter: Make a counter opens the builder with the offer filled in, flipped (players and cap), marked as a counter');
    await page.click('input[data-k="p:' + T.extra + '"]', { force: true }); await page.waitForTimeout(700);
    await page.click('#fxtr-send'); await page.waitForTimeout(2500);
    const c2 = await run((T) => { const S = DP.FX.st(), o = S.trades.find((x) => x.id === T.id), c = S.trades.find((x) => x.counterOf === T.id); return { o: o.status, c: c && c.from === 'ROO' && c.to === T.b && c.give.indexOf('p:' + T.mine) >= 0 && (!T.cap || c.give.indexOf('c:0.5') >= 0) && c.get.indexOf('p:' + T.theirs) >= 0 && c.get.indexOf('p:' + T.extra) >= 0, st: c && c.status }; }, T);
    ok(c2.o === 'countered' && c2.c && c2.st !== 'pending', 'counter: sending it closes their offer as countered and their AI answers the counter (' + c2.o + ', counter ' + c2.st + ')');
    await page.evaluate(() => { location.hash = '#/app-trades?tab=inbox'; }); await page.waitForTimeout(900);
    await page.click('[data-ctr="' + T.id2 + '"]'); await page.waitForTimeout(1200);
    await page.click('#fxtr-ctrx'); await page.waitForTimeout(800);
    const c3 = await run((T) => ({ n: document.querySelectorAll('input[data-k]:checked').length, ban: !!document.querySelector('.fxctrb'), o: DP.FX.st().trades.find((x) => x.id === T.id2).status }), T);
    ok(c3.n === 0 && !c3.ban && c3.o === 'pending', 'counter: Start from scratch empties the builder and leaves their offer open');
    ok(await run(() => document.activeElement && document.activeElement.id === 'fxtr-with'), 'counter: after Start from scratch the keyboard is on the team picker');
    // "Make an offer" (?get=) ticks the player on an offer already being built with that team, and an untick sticks
    await page.evaluate((T) => { location.hash = '#/app-trades?with=' + T.b + '&get=' + T.free; }, T); await page.waitForTimeout(1000);
    const g1 = await run((T) => ({ h: location.hash, on: !!document.querySelector('input[data-k="p:' + T.free + '"]:checked') }), T);
    await page.click('input[data-k="p:' + T.free + '"]', { force: true }); await page.waitForTimeout(400);
    await run(() => DP.render()); await page.waitForTimeout(600);
    ok(g1.on && g1.h.indexOf('get=') < 0 && await run((T) => !document.querySelector('input[data-k="p:' + T.free + '"]:checked'), T), 'trade builder: Make an offer ticks the player even when an offer with that team is open, and unticking him sticks');
    await run(() => DP.FX.reset());
  }
  // ---- making room in a trade (eighth usability test): a deal that puts a team over the roster limit carries the
  // players it drops, each team's own pick, dropped only if the deal goes through
  {
    const T = await run(() => {
      const FX = DP.FX; FX.reset(); const S = FX.st(); S.set.deadline = false; S.set.tradeReview = 'none'; S.set.rosterMax = FX.nonMinors('ROO'); FX.save();
      const b = DP.E.teams.find((t) => t !== 'ROO' && FX.nonMinors(t) >= 3);
      // healthy forwards: an injured one who comes in can land in an open IR slot and not count against the limit
      const fw = (t) => FX.roster(t).filter((q) => !q.inj && (FX.slot(q) === 'F' || (FX.slot(q) === 'BN' && !q.G && !q.D))).sort((x, y) => (x.DV || 0) - (y.DV || 0));
      return { b, mine: fw('ROO')[0].id, t1: fw(b)[0].id, t2: fw(b)[1].id, max: S.set.rosterMax };
    });
    await page.evaluate((T) => { location.hash = '#/app-trades?with=' + T.b; }, T); await page.waitForTimeout(1000);
    for (const k of [T.mine, T.t1, T.t2]) { await page.click('input[data-k="p:' + k + '"]', { force: true }); await page.waitForTimeout(500); }
    await page.waitForTimeout(800);
    const d1 = await run(() => ({ box: (document.querySelector('.fxdrop') || {}).textContent || '', blk: (document.querySelector('#fxtr-blk') || {}).textContent || '', send: !!document.querySelector('#fxtr-send'), n: document.querySelectorAll('.fxdrop input[data-drop]').length }));
    ok(/Pick 1 player to drop/.test(d1.box) && /pick a player to drop/.test(d1.blk) && !d1.send && d1.n >= 3, 'trade builder: taking two for one at the roster limit asks who to drop, and Send waits for it (' + d1.box.slice(0, 80) + ' / ' + d1.blk.slice(0, 80) + ')');
    const dId = await run(() => document.querySelector('.fxdrop input[data-drop]').dataset.drop);
    await page.click('.fxdrop input[data-drop="' + dId + '"]', { force: true }); await page.waitForTimeout(900);
    const d2 = await run((id) => ({ send: !!document.querySelector('#fxtr-send'), f: document.activeElement && document.activeElement.dataset.drop === id, box: (document.querySelector('.fxdrop') || {}).textContent || '', own: DP.FX.owner(DP.E.byId[id]) }), dId);
    ok(d2.send && d2.f && /✅/.test(d2.box) && d2.own === 'ROO', 'trade builder: with a drop picked the offer can be sent, the keyboard stays on the box, and nobody is dropped yet');
    // an offer to me that puts me over: the card says so, the accept window asks who to drop and counts him gone
    const T2 = await run((T) => { const FX = DP.FX, tr = FX.send({ from: T.b, to: 'ROO', give: ['p:' + T.t1, 'p:' + T.t2], get: ['p:' + T.mine] }); return { id: tr.id }; }, T);
    await page.evaluate(() => { location.hash = '#/app-trades?tab=inbox'; }); await page.waitForTimeout(1000);
    ok(await run(() => /you pick a player to drop when you accept/.test(document.body.textContent)), 'trade card: an offer that puts you over the roster limit says you pick a drop when you accept');
    await page.click('[data-acc="' + T2.id + '"]'); await page.waitForTimeout(900);
    const a1 = await run(() => ({ dis: (document.querySelector('#fxacc-go') || { getAttribute() {} }).getAttribute('aria-disabled') === 'true', n: document.querySelectorAll('#fxacc-drop input[data-drop]').length, ros: (Array.from(document.querySelectorAll('#fxacc-st li')).pop() || {}).textContent || '' }));
    ok(a1.dis === true && a1.n >= 3, 'accept window: Accept waits until a drop is picked (' + a1.n + ' to choose from; ' + a1.ros + ')');
    const aId = await run(() => document.querySelector('#fxacc-drop input[data-drop]').dataset.drop);
    await page.click('#fxacc-drop input[data-drop="' + aId + '"]', { force: true }); await page.waitForTimeout(700);
    const a2 = await run((T) => ({ dis: document.querySelector('#fxacc-go').getAttribute('aria-disabled') === 'true', ros: (Array.from(document.querySelectorAll('#fxacc-st li')).pop() || {}).textContent || '' }), T);
    ok(a2.dis === false && new RegExp('→ ' + T.max + ' / ' + T.max).test(a2.ros), 'accept window: with the drop picked, the roster after the deal is back at the limit (' + a2.ros + ')');
    await page.focus('#fxacc-go'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const af = await page.evaluate(() => { const a = document.activeElement; return { wd: !!(a && a.dataset && a.dataset.wd), tag: a && a.tagName, trc: a && a.dataset && a.dataset.trc }; });
    ok(!af.wd && af.tag !== 'BODY', 'm18: after Accept the keyboard isn\'t left on Back out or the top of the page (' + JSON.stringify(af) + ')');
    const a3 = await run((a) => { const FX = DP.FX, S = FX.st(), tr = S.trades.find((x) => x.id === a.id), l = S.log.find((e) => e.tid === a.id); return { st: tr.status, own: FX.owner(DP.E.byId[a.aId]), wv: !!(S.wv || {})[a.aId], n: FX.nonMinors('ROO'), log: l ? l.t : '' }; }, { id: T2.id, aId });
    ok(a3.st === 'done' && a3.own === null && a3.wv && a3.n === T.max && /To make room: .*dropped/.test(a3.log), 'accept: the deal went through, the picked player was dropped onto waivers, the roster is at the limit, and the log line says so (' + a3.st + ', ' + a3.n + ')');
    // a computer-run team at the limit drops its own least valuable player when it says yes
    const T3 = await run(() => {
      const FX = DP.FX; FX.reset(); const S = FX.st(); S.set.deadline = false; S.set.tradeReview = 'none';
      const fw = (t) => FX.roster(t).filter((q) => !q.inj && (FX.slot(q) === 'F' || (FX.slot(q) === 'BN' && !q.G && !q.D))); // healthy (an injured one can land on IR)
      // a two-for-one the AI would take (cheap forwards of mine for a pricier one of theirs, so the cap isn't the issue)
      let found = null;
      const mineAll = fw('ROO').filter((q) => FX.k(q).ct !== 'MNR').sort((x, y) => FX.sal(x) - FX.sal(y)).slice(0, 8);
      for (const b of DP.E.teams.filter((t) => t !== 'ROO' && FX.ai(t))) {
        S.set.rosterMax = FX.nonMinors(b);
        for (const th of fw(b).sort((x, y) => FX.sal(y) - FX.sal(x)).slice(0, 4)) {
          for (let i = 0; i < mineAll.length && !found; i++) for (let j = i + 1; j < mineAll.length && !found; j++) {
            const t0 = { from: 'ROO', to: b, give: ['p:' + mineAll[i].id, 'p:' + mineAll[j].id], get: ['p:' + th.id] };
            if (FX.aiRead(t0, b).a === 'accept') found = { b, t0 };
          }
          if (found) break;
        }
        if (found) break;
      }
      if (!found) return { a: 'none found' };
      const b = found.b; S.set.rosterMax = FX.nonMinors(b); FX.save();
      const tr = FX.send(found.t0);
      const r = FX.answer(tr), d = ((tr.drop || {})[b] || [])[0];
      return { b, a: r.a, why: r.why, st: tr.status, d, own: d ? FX.owner(DP.E.byId[d]) : 'none', n: FX.nonMinors(b), max: S.set.rosterMax };
    });
    ok(T3.a === 'accept' && T3.st === 'done' && T3.d && T3.own === null && T3.n === T3.max, 'AI manager at the roster limit says yes and drops its own least valuable player (' + T3.a + ': ' + T3.why + '; drop ' + T3.d + ', ' + T3.n + '/' + T3.max + ')');
    await run(() => DP.FX.reset());
  }
  // ---- browser alerts (this device): a background tab pops up what needs you, once, and nothing while in front
  {
    await run(() => {
      const FX = DP.FX; FX.reset(); FX.st().set.deadline = false; FX.save(); DP.U.store.del('fxalerts');
      window.__nt = []; window.__origN = window.Notification;
      const N = function (t, o) { window.__nt.push({ t, o }); this.close = function () {}; };
      N.permission = 'granted'; N.requestPermission = () => Promise.resolve('granted');
      window.Notification = N;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__hid });
    });
    await page.evaluate(() => { location.hash = '#/app'; }); await page.waitForTimeout(900);
    await page.click('.fxbell'); await page.waitForTimeout(400);
    await page.click('#fxal-tog'); await page.waitForTimeout(400);
    const al0 = await run(() => ({ on: DP.FX.alertsOn(), txt: document.querySelector('#fxal-tog').textContent, f: document.activeElement.id }));
    ok(al0.on && /on$/.test(al0.txt) && al0.f === 'fxal-tog', 'alerts: the switch in Notifications turns them on for this device (' + al0.txt + ')');
    const al1 = await run(() => {
      const FX = DP.FX, b = DP.E.teams.find((t) => t !== 'ROO'), mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR');
      FX.send({ from: b, to: 'ROO', give: ['p:' + mn(b)[1].id], get: ['p:' + mn('ROO')[1].id] });
      window.__hid = true; const n1 = FX.checkAlerts(), n2 = FX.checkAlerts();
      window.__hid = false; const tb = document.querySelector('#fxtoast'); if (tb) tb.style.display = 'none';
      FX.send({ from: b, to: 'ROO', give: ['p:' + mn(b)[2].id], get: ['p:' + mn('ROO')[2].id] }); const n3 = FX.checkAlerts();
      const ts = document.querySelector('#fxtoast'), toast = ts && ts.style.display !== 'none' ? ts.textContent : '';
      return { n1, n2, n3, toast, c: window.__nt.length, body: window.__nt[0] && window.__nt[0].o.body, title: window.__nt[0] && window.__nt[0].t };
    });
    ok(al1.n1 === 1 && al1.n2 === 0 && al1.c === 1 && /^Trade offer from /.test(al1.body) && !/[<&]/.test(al1.body) && /KK/.test(al1.title), 'alerts: a new offer pops up once while the page is in the background, as plain text (' + al1.body + ')');
    ok(al1.n3 === 1 && al1.c === 1 && /Trade offer from /.test(al1.toast), 'alerts: no browser popup while the page is in front; the app shows a toast instead (' + al1.toast + ')');
    // a waiver result is news too (tenth usability test: no pop-up for waiver results)
    const al2 = await run(() => {
      const FX = DP.FX, E = DP.E, s = FX.st(); s.set.waiverHours = 48;
      const t3 = E.teams.filter((t) => t !== 'ROO')[2];
      const wp = FX.roster(t3).filter((p) => !p.G && FX.k(p).ct !== 'MNR' && FX.slot(p) !== 'MIN').sort((a, b) => (a.WAR || 0) - (b.WAR || 0))[0];
      FX.drop(wp, 'test'); FX.checkAlerts();
      const tb = document.querySelector('#fxtoast'); if (tb) tb.style.display = 'none';
      const mine = FX.roster('ROO').filter((p) => FX.slot(p) === 'BN')[0];
      FX.claim('ROO', wp, mine); FX.processClaims();
      const n = FX.checkAlerts(), ts = document.querySelector('#fxtoast');
      return { n, own: FX.owner(wp), name: wp.n, toast: ts && ts.style.display !== 'none' ? ts.textContent : '' };
    });
    ok(al2.own === 'ROO' && al2.n >= 1 && al2.toast.indexOf(al2.name) >= 0, 'alerts: a waiver claim\'s result pops up in the app (' + al2.toast.slice(0, 90) + ')');
    await page.click('#fxal-tog'); await page.waitForTimeout(400);
    ok(await run(() => !DP.FX.alertsOn() && /off$/.test(document.querySelector('#fxal-tog').textContent)), 'alerts: the same switch turns them off');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await run(() => { window.Notification = window.__origN; delete document.hidden; DP.U.store.del('fxalerts'); DP.FX.reset(); });
  }
  // ---- AI trade offers (sandbox): now and then an AI team knocks with an offer for one of your players
  {
    const kn = await run(() => {
      const FX = DP.FX, U = DP.U, o = {};
      o.timer = (U.store.get('fxaiknock', 0) - Date.now()) / 36e5;   // the first app page started the timer
      FX.reset(); FX.st().set.deadline = false; FX.save();
      const k = FX.aiKnock(true);
      o.k = !!k && k.to === 'ROO' && k.from !== 'ROO' && k.knock === 1 && k.get.length === 1 && k.give.length >= 1 && !FX.tradeBlock(k) && /came to you about/.test(k.note);
      o.again = FX.aiKnock(); o.next = (U.store.get('fxaiknock', 0) - Date.now()) / 36e5;
      FX.aiKnock(true); o.third = FX.aiKnock(true);
      FX.st().set.aiTrades = false; FX.st().trades = []; o.off = FX.aiKnock(true); FX.st().set.aiTrades = true;
      FX.reset(); return o;
    });
    ok(kn.timer > 5.9 && kn.timer < 30.1, 'AI offers: a first visit only starts the timer (next knock in ' + kn.timer.toFixed(1) + ' h)');
    ok(kn.k && kn.again === null && kn.next > 19.9 && kn.next < 48.1, 'AI offers: an AI team sends a valid offer for one of your players, then waits 20-48 h (' + kn.next.toFixed(1) + ' h)');
    ok(kn.third === null && kn.off === null, 'AI offers: none while two are unanswered, none with the setting off');
    await page.evaluate(() => { location.hash = '#/app-commish'; }); await page.waitForTimeout(900);
    ok(!!(await page.$('#cm-aitr')), 'AI offers: the commissioner settings have the switch (sandbox)');
  }
  // ---- sixth usability test (2026-12-12, an ordinary in-season week): each of these was a finding
  {
    const u6 = await run(() => {
      const FX = DP.FX, o = {}; FX.reset();
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
      FX._saveWarn = 0; FX.save(); o.failed = FX.saveFailed === true;
      o.toast = (document.querySelector('#fxtoast') || {}).textContent || '';
      Storage.prototype.setItem = orig; FX.save(); o.recovered = FX.saveFailed === false;
      return o;
    });
    ok(u6.failed && /Not saved/.test(u6.toast), 'sixth test: a save the browser refuses says so (' + u6.toast.slice(0, 80) + ')');
    ok(u6.recovered, 'sixth test: the next save that works clears the warning state');
    // bringing a player up from the minors or IR with a full roster: the app says why and offers swaps that work
    const rm = await run(() => {
      const FX = DP.FX, E = DP.E, o = { teams: 0, full: 0, swapsOk: 0, swapsBad: 0, unchanged: true, card: '' }; FX.reset();
      E.teams.forEach((t) => {
        const S = FX.st(), down = FX.roster(t).filter((p) => FX.slot(p) === 'MIN' || FX.slot(p) === 'IR'); if (!down.length) return; o.teams++;
        const p = down[0];
        // fill the roster to the limit from the free agents onto the bench is not needed: count how full it is
        if (FX.nonMinors(t) < S.set.rosterMax) return;
        o.full++;
        const before = JSON.stringify(S.slot), r = FX.roomFor(p);
        if (!r) { o.swapsBad++; return; }
        r.swaps.forEach((q) => { if (FX.tryMove(p, FX.slot(q), q)) o.swapsBad++; else o.swapsOk++; });
        if (JSON.stringify(S.slot) !== before) o.unchanged = false;
        if (!o.pick && r.swaps.length) o.pick = { t: t, id: p.id, from: FX.slot(p) };
      });
      if (o.pick) {
        const was = DP.state.team; DP.state.team = o.pick.t;
        FX.card(o.pick.id);
        const m = document.getElementById('modal-bg'); o.card = m ? m.innerText : '';
        const btn = m && m.querySelector('[data-cswap]'); o.btn = !!btn;
        if (btn) { const q = E.byId[btn.dataset.cswap], qs = FX.slot(q); btn.click(); o.moved = FX.slot(E.byId[o.pick.id]) === qs && FX.slot(q) === o.pick.from; }
        DP.state.team = was; FX.reset();
      }
      return o;
    });
    ok(!rm.pick || (/roster is full/.test(rm.card) && rm.btn && rm.moved), 'sixth test: the player card of a minors/IR player on a full roster explains it and its swap button works (' + (rm.card || '').match(/Your roster is full[^.]*\./) + ')');
    ok(rm.full > 0 && rm.swapsBad === 0 && rm.unchanged, `sixth test: full rosters with a player down list only swaps that work, and checking changes nothing (${rm.full} full teams, ${rm.swapsOk} swaps)`);
    // the card's contract years say what the team's Contracts tab says (the sheet's RFA / UFA), with the model's view
    // as a note; the dead cap line covers every season the contract still runs
    const kc = await run(() => {
      const FX = DP.FX, E = DP.E, o = { n: 0, bad: [], letGo: 0, dead: null }; FX.reset();
      const was = DP.state.team;
      E.P.filter((p) => p.gm && (p.cy || []).slice(0, 5).some((v) => v === 'RFA' || v === 'UFA')).slice(0, 400).forEach((p) => {
        DP.state.team = p.gm; FX.card(p.id);
        const m = document.getElementById('modal-bg'), rows = m ? [...m.querySelectorAll('table.t tr')].map((r) => r.innerText) : [];
        E.YEARS.slice(0, 5).forEach((yr, i) => {
          const v = FX.k(p).cy[i]; if (v !== 'RFA' && v !== 'UFA') return; o.n++;
          const row = rows.find((r) => r.indexOf(yr) === 0) || '';
          if (row.replace(yr, '').trim().indexOf(v) !== 0) o.bad.push(p.n + ' ' + yr + ': ' + row);
          if (/let him go/.test(row)) o.letGo++;
        });
      });
      const multi = E.P.find((p) => p.gm && E.deadCapCounts({ ct: FX.k(p).ct }) && FX.deadOf(p).filter((v) => v > 0).length >= 2);
      if (multi) {
        DP.state.team = multi.gm; FX.card(multi.id);
        const m = document.getElementById('modal-bg'), t = m ? m.innerText : '';
        o.dead = { line: (t.match(/Dropping him leaves[^\n]*/) || [''])[0], want: FX.deadOf(multi).filter((v) => v > 0).length };
      }
      DP.state.team = was; FX.reset(); DP.ui.closeModal(true);
      return o;
    });
    ok(kc.n > 20 && !kc.bad.length, `sixth test: the card's contract years show the sheet's RFA / UFA, as the Contracts tab does (${kc.n} years; ${kc.bad.slice(0, 3).join(' | ')})`);
    ok(kc.letGo > 0, `sixth test: where the model expects a team to let an RFA go, the card says so (${kc.letGo})`);
    ok(kc.dead && (kc.dead.line.match(/ in 20\d\d-\d\d/g) || []).length === kc.dead.want, 'sixth test: the dead cap line lists each season it hits (' + (kc.dead && kc.dead.line) + ')');
    // waivers: the AI teams claim a player worth having (and not one who isn't), the waiver order decides, the team that
    // dropped him hears who took him; every page tells the same waiver story
    const wv = await run(() => {
      const FX = DP.FX, E = DP.E, o = {}; FX.reset();
      const me = 'ROO', mine = FX.roster(me).filter((p) => FX.slot(p) !== 'IR' && FX.slot(p) !== 'MIN' && !p.G);
      const best = mine.slice().sort((a, b) => (b.WAR || 0) - (a.WAR || 0))[0], low = mine.filter((p) => FX.k(p).ct === 'FA').sort((a, b) => (a.WAR || 0) - (b.WAR || 0))[0];
      const was = DP.state.team; DP.state.team = me;
      FX.drop(best); o.best = best.n; o.claims = FX.st().claims.filter((c) => c.add === best.id);
      o.badDrop = o.claims.filter((c) => c.drop && (FX.k(E.byId[c.drop]).ct !== 'FA' || !E.byId[c.drop].G !== !best.G)).length;
      o.notMine = o.claims.every((c) => c.team !== me);
      if (low) { FX.drop(low); o.low = FX.st().claims.filter((c) => c.add === low.id).length; }
      const pr = FX.priority(); o.run = FX.processClaims(); o.owner = FX.owner(best);
      o.first = pr.filter((t) => o.claims.some((c) => c.team === t))[0];
      o.note = FX.notes(me).some((n) => n.t.indexOf(best.n) >= 0 && /claimed/.test(n.t));
      // the claim dialog, the Players intro and the Rulebook say the same order
      FX.reset(); const q = E.P.find((x) => x.gm && x.gm !== me && !x.G && FX.slot(x) === 'BN') || E.P.find((x) => x.gm && x.gm !== me && !x.G);
      FX.drop(q); FX.st().claims = FX.st().claims.filter((c) => c.add !== q.id);
      FX.addDialog(me, q, true); o.dlg = (document.querySelector('.fxwvnote') || {}).innerText || ''; DP.ui.closeModal(true);
      o.order = FX.wvOrder(); DP.state.team = was; FX.reset();
      return o;
    });
    ok(wv.claims.length > 0 && wv.notMine && !wv.badDrop, `sixth test: AI teams claim ${wv.best} when he is dropped (${wv.claims.length} claims), dropping only FA contracts of his kind`);
    ok(wv.low === 0, 'sixth test: nobody claims a low-value player');
    ok(wv.owner === wv.first && wv.note, `sixth test: the first team in the waiver order with a claim gets him (${wv.owner}), and the team that dropped him is told`);
    ok(wv.dlg.indexOf(wv.order) >= 0 && !/commissioner starts the run/.test(wv.dlg), 'sixth test: the claim dialog says the waiver order the league uses (' + wv.dlg.slice(0, 120) + ')');
    // a plain drop of a starter: the best bench player who can play his spot moves up
    const fs = await run(() => {
      const FX = DP.FX, E = DP.E; FX.reset(); const me = 'ROO';
      const bn = FX.inSlot(me, 'BN').filter((p) => !p.G)[0]; if (!bn) return { skip: 1 };
      const sl = FX.canSlot(bn, 'F') ? 'D' : 'F', st = FX.inSlot(me, sl)[0];
      FX.drop(st); const up = FX.fillSpot(me, sl), n = FX.inSlot(me, sl).length; FX.reset();
      return { up: up && up.n, full: n === FX.st().set.lineup[sl] };
    });
    ok(fs.skip || (fs.up && fs.full), 'sixth test: dropping a starter moves a bench player up to his spot (' + fs.up + ')');
  }
  // ---- sixth usability test, keyboard: picking a player up moves focus to his first target, Escape puts him down,
  // one Move stop per row, Ctrl+Z undoes a swap, and Tab stays inside a dialog
  {
    await page.evaluate(() => { DP.FX.reset(); DP.state.team = 'ROO'; location.hash = '#/app-team'; });
    await page.waitForTimeout(500);
    const ae = () => page.evaluate(() => { const a = document.activeElement; return (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 80); });
    const nm = await page.evaluate(() => { const FX = DP.FX; const p = FX.inSlot('ROO', 'BN').filter((q) => !q.G)[0]; return p && p.n; });
    const stops = await page.evaluate((n) => { const tr = [...document.querySelectorAll('#main table.fxros tbody tr')].find((r) => r.innerText.indexOf(n) >= 0); return [...tr.querySelectorAll('button')].filter((x) => x.tabIndex >= 0 && x.getClientRects().length && /^Move /.test(x.getAttribute('aria-label') || '')).length; }, nm);
    ok(stops === 1, `keyboard: one Move stop per roster row (${stops})`);
    await page.locator('#main button.fx-wide[aria-label="Move ' + nm + '"]').focus();
    await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    const f1 = await ae();
    ok(/^Swap .* with /.test(f1) || /Moving/.test(f1), 'keyboard: after Move, focus is on a place he can go (' + f1 + ')');
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    const f2 = await ae(), selbar = await page.locator('.fxselbar').count();
    ok(f2 === 'Move ' + nm && selbar === 0, 'keyboard: Escape cancels the move and focus goes back to his Move button (' + f2 + ')');
    await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    const s0 = await page.evaluate(() => JSON.stringify(DP.FX.st().slot));
    await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    const s1 = await page.evaluate(() => JSON.stringify(DP.FX.st().slot)), tst = await page.evaluate(() => (document.querySelector('#fxtoast') || {}).innerText || '');
    await page.keyboard.press('Control+z'); await page.waitForTimeout(250);
    const s2 = await page.evaluate(() => JSON.stringify(DP.FX.st().slot));
    ok(s0 !== s1 && /Undo/.test(tst) && s2 === s0, 'keyboard: a swap\'s message has Undo and Ctrl+Z works it (' + tst.replace(/\n/g, ' ').slice(0, 80) + ')');
    // Tab stays in a dialog
    await page.evaluate(() => { const E = DP.E, FX = DP.FX; const q = E.P.find((x) => !FX.owner(x) && x.r && !FX.onWaivers(x)); FX.addDialog('ROO', q, false); });
    await page.waitForTimeout(150);
    let out = 0; for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => !document.getElementById('modal-bg').contains(document.activeElement))) out++; }
    ok(out === 0, `keyboard: Tab stays inside an open dialog (${out} of 40 left it)`);
    await page.evaluate(() => { DP.ui.closeModal(true); DP.FX.reset(); });
  }
  // ---- sixth usability test, smaller findings: pending claims on My team, minors call-up hint, the two-week matchup,
  // the team picker's figures, AI lineups, and the commissioner's week
  {
    const u6 = await run(() => {
      const FX = DP.FX, E = DP.E, o = {}; FX.reset(); const was = DP.state.team; DP.state.team = 'ROO';
      // a claim shows on My team with Cancel
      const q = E.P.find((x) => x.gm && x.gm !== 'ROO' && !x.G && x.r);
      FX.drop(q); FX.st().claims = FX.st().claims.filter((c) => c.add !== q.id);
      FX.claim('ROO', q, null);
      location.hash = '#/app-team'; DP.render();
      const box = document.querySelector('.fxtclaims'); o.claimBox = box ? box.innerText : '';
      const cb = box && box.querySelector('[data-unclaim]'); if (cb) cb.click();
      o.claimLeft = FX.st().claims.filter((c) => c.team === 'ROO' && c.add === q.id).length;
      FX.reset();
      // a minors player who beats a starter is named, with the starter he beats
      o.mb = E.teams.map((t) => FX.minorsBetter(t, FX.week().lock !== null ? FX.week().lock : FX.week().cur)).reduce((a, x) => a.concat(x), []);
      o.mbOk = o.mb.every((x) => FX.slot(x.p) === 'MIN' && x.gain >= 0.05 && (!x.over || FX.slot(x.over) === x.slot));
      // the long week says why
      o.long = E.weeks.map((w, i) => w.days > 7 ? FX.weekNote(i) : null).filter((x) => x !== null);
      o.short = FX.weekNote(0);
      // the team picker inside the app follows the app's league
      const p0 = FX.roster('ROO').find((x) => FX.k(x).ct === 'FA' || FX.sal(x, 0) > 0);
      FX.drop(p0); DP.openPicker();
      const btn = document.querySelector('#picker-teams [data-team="ROO"]'); o.pick = btn ? btn.innerText : '';
      o.pickWant = DP.U.m(FX.cap('ROO').used); o.pickN = FX.roster('ROO').length;
      document.getElementById('picker-bg').classList.remove('open'); FX.reset();
      // AI managers bench an injured starter when a healthy bench player projects more
      const wi = FX.week().lock !== null ? FX.week().lock : FX.week().cur, val = (x) => E.weeklyValue(x, wi) || 0, out = (x) => x.inj && /IR|O/.test(x.inj[0] || '');
      const mine0 = JSON.stringify(FX.roster('ROO').map((x) => FX.slot(x)));
      FX.st().aiLu = null; FX.aiLineups(wi);
      o.aiLeft = E.teams.filter((t) => FX.ai(t)).map((t) => FX.roster(t).filter((x) => /^[FDG]$/.test(FX.slot(x)) && out(x) && FX.inSlot(t, 'BN').some((b) => !FX.canSlot(b, FX.slot(x)) && !out(b) && val(b) > val(x)))).reduce((a, x) => a.concat(x), []).map((x) => x.n);
      o.mineTouched = JSON.stringify(FX.roster('ROO').map((x) => FX.slot(x))) !== mine0;
      FX.reset();
      // the commissioner's week: a card with the lock, and Notify puts a note in that team's bell
      location.hash = '#/app-commish'; DP.render();
      const wk = document.querySelector('.fxweekly'); o.week = wk ? wk.innerText : '';
      const nb = document.querySelector('[data-nudge]'); o.nt = nb && nb.dataset.nudge; if (nb) nb.click();
      o.nudge = o.nt ? FX.notes(o.nt).filter((n) => /^ng:/.test(n.k)).map((n) => n.t) : [];
      o.public = FX.logPublic().some((e) => e.kind === 'nudge');
      FX.reset(); DP.state.team = was; return o;
    });
    ok(/Waiver claim pending/.test(u6.claimBox) && /Cancel claim/.test(u6.claimBox) && u6.claimLeft === 0, 'sixth test: a pending claim shows on My team and Cancel there takes it back (' + u6.claimBox.slice(0, 80).replace(/\n/g, ' ') + ')');
    ok(u6.mbOk, `sixth test: minors players who would start name the starter they beat (${u6.mb.length} league-wide)`);
    ok(u6.long.length > 0 && u6.long.every((x) => /weeks long/.test(x)) && u6.short === '', 'sixth test: a matchup longer than a week says so (' + u6.long[0] + ')');
    ok(u6.pick.indexOf('cap hit ' + u6.pickWant) >= 0 && u6.pick.indexOf(u6.pickN + ' players') >= 0, 'sixth test: the team picker in the app shows its own roster and a labelled cap hit (' + u6.pick.replace(/\n/g, ' ') + ')');
    ok(u6.aiLeft.length === 0 && !u6.mineTouched, 'sixth test: AI managers bench injured starters for better healthy bench players, and leave your team alone (' + u6.aiLeft.join(', ') + ')');
    ok(/This week/.test(u6.week) && /lineups lock|No lineup lock/.test(u6.week) && (!u6.nt || (u6.nudge.length === 1 && /^Commissioner: please fix your lineup/.test(u6.nudge[0]))) && !u6.public, 'sixth test: the commissioner\'s week card, and Notify reaches that team\'s notifications only (' + (u6.nudge[0] || 'no team to chase').slice(0, 80) + ')');
  }
  // ---- fifth usability test (2026-12-12, trades): each of these was a finding
  {
    const u5 = await run(() => {
      const FX = DP.FX, E = DP.E, o = {}, me = 'ROO'; FX.reset(); const S = FX.st(); S.set.deadline = false; S.set.tradeReview = 'none';
      const [b, c] = E.teams.filter((t) => t !== me), mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0));
      // an AI counter asks for a piece that makes its own rule say yes
      const mine = FX.roster(me).filter((p) => FX.slot(p) !== 'IR').sort((x, y) => (x.DV || 0) - (y.DV || 0));
      o.ctr = 0; o.ctrBad = [];
      E.teams.filter((t) => t !== me).forEach((t) => {
        const th = FX.roster(t).filter((p) => FX.slot(p) !== 'IR').sort((x, y) => (y.DV || 0) - (x.DV || 0));
        for (let i = 0; i < 6; i++) {
          const q = th[3 + i * 3], g = mine[Math.floor(mine.length * (0.3 + 0.1 * i))]; if (!q || !g) continue;
          const tr = { from: me, to: t, give: ['p:' + g.id], get: ['p:' + q.id] }; if (FX.tradeBlock(tr)) continue;
          const a = FX.aiRead(tr, t); if (a.a !== 'counter') continue;
          o.ctr++; const a2 = FX.aiRead({ from: me, to: t, give: tr.give.concat([a.add]), get: tr.get }, t);
          if (a2.a !== 'accept') o.ctrBad.push(FX.assetLabel(a.add) + ': ' + a2.a);
        }
      });
      // sending more cap space than you have: the reason says how much you can send
      const sp = FX.cap(me).space, p0 = mn(b)[0];
      const big = { from: me, to: b, give: [FX.capKey(Math.round(sp + 6))], get: ['p:' + p0.id] };
      o.blk = FX.tradeBlock(big); o.fix = FX.capFix(big)[0]; o.sp = sp;
      // "What would it take?" counts cap space you already put in
      const r1 = FX.whatItTakes(me, b, ['p:' + mn(b)[3].id], [FX.capKey(0.5)]);
      o.wcap = !!r1 && r1.give.indexOf('c:0.5') >= 0;
      o.wok = !!r1 && (FX.whatItTakes(me, b, ['p:' + mn(b)[3].id], r1.give) || {}).ok === 1;
      // offers that run out of time: labelled as expired, both sides told
      const t1 = FX.send({ from: c, to: me, give: ['p:' + mn(c)[1].id], get: ['p:' + mn(me)[1].id] });
      const t2 = FX.send({ from: me, to: c, give: ['p:' + mn(me)[2].id], get: ['p:' + mn(c)[2].id] });
      t1.d = t2.d = new Date(Date.now() - 73 * 3600e3).toISOString();
      const t3 = FX.send({ from: c, to: me, give: ['p:' + mn(c)[3].id], get: ['p:' + mn(me)[3].id] });
      o.run = FX.runDue(true).join('|');
      o.s = [t1.status, t2.status, t3.status, t1.reply];
      const ns = FX.notes(me); o.nTo = ns.some((n) => n.k === 'tx:' + t1.id && /expired before you answered/.test(n.t)); o.nFrom = ns.some((n) => n.k.indexOf('tr:' + t2.id) === 0 && /didn't answer your offer in time/.test(n.t));
      o.b = b; o.c = c; o.p0 = p0.id; o.t3 = t3.id;
      FX.save(); return o;
    });
    ok(u5.ctr >= 1 && u5.ctrBad.length === 0, 'AI counters: adding the piece the AI asks for makes its own answer a yes (' + u5.ctr + ' counters' + (u5.ctrBad.length ? '; ' + u5.ctrBad.join(', ') : '') + ')');
    ok(/can send at most/.test(u5.blk) && !/could send/.test(u5.blk) && u5.fix && Math.abs(u5.fix.max - Math.floor(u5.sp * 100 + 1e-6) / 100) < 0.011, 'cap trade: sending more cap than you have says how much you can send, not that the partner should cover (' + u5.blk + ')');
    ok(u5.wcap && u5.wok, 'What would it take: counts the cap space already in the deal, and says nothing needs adding once they would say yes');
    ok(u5.s[0] === 'expired' && u5.s[1] === 'expired' && u5.s[2] === 'pending' && /^No answer/.test(u5.s[3]) && /expired \(no answer in 72 h\)/.test(u5.run), 'clock: offers unanswered for 72 h expire, newer ones stay open (' + u5.run + ')');
    ok(u5.nTo && u5.nFrom, 'notifications: an expired offer is told to both sides');
    await page.evaluate(() => { location.hash = '#/app-trades?tab=hist'; }); await page.waitForTimeout(900);
    const hx = await page.$eval('#fxtr', (e) => e.textContent);
    ok(/Expired: no answer in time/.test(hx) && !/“No answer/.test(hx), 'trade history: an expired offer says so (not "in another deal")');
    await page.evaluate(() => { location.hash = '#/app-trades?tab=inbox'; }); await page.waitForTimeout(900);
    const ix = await page.$eval('#fxtr', (e) => e.textContent);
    ok(/expires in \d/.test(ix) && /Offers stay open 72 hours/.test(ix), 'Offers: an open offer shows when it expires (' + (ix.match(/expires in [^·]+/) || [''])[0].trim() + ')');
    // the builder: cap over your space gets a one-tap fix; a negative amount clears
    await page.evaluate((b) => { location.hash = '#/app-trades?with=' + b; }, u5.b); await page.waitForTimeout(1200);
    const clr = await page.$('#fxtr-clr:not([hidden])'); if (clr) { await clr.click(); await page.waitForTimeout(600); }
    await page.click('input[data-k="p:' + u5.p0 + '"]', { force: true });
    await page.fill('input[data-cap="give"]', '-5'); await page.waitForTimeout(700);
    ok(await run(() => document.querySelector('input[data-cap="give"]').value === '' && !/sends \$/.test(document.querySelector('#fxtr-ev').textContent)), 'trade builder: a negative cap amount is cleared, not read as 0');
    ok(/ROO|KK/.test(await page.$eval('input[data-cap="give"]', (e) => e.closest('label').textContent)) && /sends cap space/.test(await page.$eval('input[data-cap="give"]', (e) => e.closest('label').textContent)), 'trade builder: the cap box says which team sends it');
    await page.fill('input[data-cap="give"]', String(Math.round(u5.sp + 6))); await page.waitForTimeout(900);
    const fixB = await page.$('[data-capfix]');
    ok(!!fixB && /^Send \$[\d.]+M instead$/.test(await fixB.textContent()), 'trade builder: over the cap with your own cap space, a button sends what you can (' + (fixB ? await fixB.textContent() : 'none') + ')');
    if (fixB) { await fixB.click(); await page.waitForTimeout(1000); }
    const af = await run(() => ({ v: document.querySelector('input[data-cap="give"]').value, f: document.activeElement && document.activeElement.id, blk: !!document.querySelector('#fxtr-blk') }));
    ok(fixB && Math.abs(+af.v - Math.floor(u5.sp * 100 + 1e-6) / 100) < 0.011 && (af.f === 'fxtr-send' || af.f === 'fxtr-blk'), 'trade builder: the fix fills in the amount and moves the keyboard to Send (' + JSON.stringify(af) + ')');
    // focus after sending: on the answer at the top
    const clr2 = await page.$('#fxtr-clr:not([hidden])'); if (clr2) { await clr2.click(); await page.waitForTimeout(600); }
    const ids = await run((b) => { const FX = DP.FX, mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0)); return { me: mn('ROO')[6].id, them: mn(b)[6].id }; }, u5.b);
    await page.click('input[data-k="p:' + ids.me + '"]', { force: true }); await page.click('input[data-k="p:' + ids.them + '"]', { force: true }); await page.waitForTimeout(700);
    const sb = await page.$('#fxtr-send');
    if (sb) { await sb.click(); await page.waitForTimeout(2500); }
    ok(sb && await run(() => document.activeElement && document.activeElement.id === 'fxtr-flash'), 'trade builder: after Send offer the keyboard lands on the answer');
    // Make a counter puts the keyboard on the counter banner
    const cid = await run(() => { const FX = DP.FX, b = DP.E.teams.filter((t) => t !== 'ROO')[2], mn = (t) => FX.roster(t).filter((q) => FX.slot(q) === 'MIN' && FX.k(q).ct === 'MNR').sort((x, y) => (x.DV || 0) - (y.DV || 0)); return FX.send({ from: b, to: 'ROO', give: ['p:' + mn(b)[7].id], get: ['p:' + mn('ROO')[7].id] }).id; });
    await page.evaluate(() => { location.hash = '#/app-trades?tab=inbox'; }); await page.waitForTimeout(900);
    await page.click('[data-ctr="' + cid + '"]'); await page.waitForTimeout(1300);
    ok(await run(() => document.activeElement && document.activeElement.classList.contains('fxctrb')), 'counter: Make a counter puts the keyboard on the counter banner');
    // rulebook wording (with the default settings: commissioner review, the league clock on)
    await run(() => DP.FX.reset());
    await page.evaluate(() => { location.hash = '#/app-rules'; }); await page.waitForTimeout(900);
    const rb = await page.$eval('#main', (e) => e.textContent);
    ok(/Any team in the deal can back out/.test(rb) && /Waivers last \d+ hours and claims go by rolling waiver priority/.test(rb) && !/hours: claims/.test(rb), 'rulebook: trade and waiver lines read cleanly');
    await run(() => DP.FX.reset());
  }
  // ---- fourth usability test (2026-12-12): a new manager, season end to new season, keyboard only
  {
    const go = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(900); };
    const lg = () => run(() => { const S = DP.FX.st(), o = {}; Object.keys(S).forEach((k) => { if (!{ n: 1, watch: 1, seen: 1, msgN: 1 }[k]) o[k] = S[k]; }); return JSON.stringify(o); });
    await run(() => { DP.FX.reset(); try { localStorage.removeItem('fxnewhere'); } catch (e) {} });
    await go('#/app');
    ok(!!(await page.$('#fxnew')), 'ux4: the app home has a "New here?" card');
    // a dialog: named by its heading, the page behind is inert, Escape gives focus back to the button that opened it
    await go('#/app-team');
    // an earlier check can leave a player picked up for a move: put him down first
    let did = null;
    for (let i = 0; i < 4 && !did; i++) {
      did = await run(() => { const b = document.querySelector('#main [data-drop]'); if (b) return b.dataset.drop; const c = document.querySelector('#main [data-sel][aria-pressed="true"]'); if (c) c.click(); return null; });
      if (!did) await page.waitForTimeout(500);
    }
    if (!did) console.log('ux4 debug: no Drop button on', await run(() => location.hash + ' ' + document.querySelector('#main').textContent.slice(0, 200)));
    await page.focus('#main [data-drop="' + did + '"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    const dlg = await run(() => { const bg = document.querySelector('#modal-bg'), id = bg.getAttribute('aria-labelledby'), t = id && document.getElementById(id); return { name: t ? t.textContent : '', inert: ['header.top', '#main'].every((s) => !!document.querySelector(s).closest('[inert]')) }; });
    ok(/^Drop /.test(dlg.name) && dlg.inert, 'ux4: the drop dialog is named by its heading and the page behind it is inert (' + JSON.stringify(dlg) + ')');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    const back = await run(() => document.activeElement.dataset.drop || document.activeElement.tagName);
    ok(back === did && !(await run(() => !!document.querySelector('[inert]'))), 'ux4: closing the dialog gives focus back to its button and the page is usable again (' + back + ')');
    // undo your own drop, and your own add with a drop: the league goes back exactly as it was
    const b0 = await lg();
    await page.click('#main [data-drop="' + did + '"]'); await page.waitForTimeout(300); await page.click('#fxdrop-ok'); await page.waitForTimeout(400);
    const dropped = (await lg()) !== b0;
    await page.click('#fxtoast button'); await page.waitForTimeout(500);
    ok(dropped && (await lg()) === b0, 'ux4: Undo on the drop toast puts the player and the league back exactly');
    await go('#/app-players');
    const a0 = await lg();
    await page.click('#main [data-add]'); await page.waitForTimeout(400);
    const first = await run(() => { const li = document.querySelector('#modal-body .list-plain li, #modal-body li'); return li ? li.textContent : ''; });
    ok(first && !/dead cap/.test(first), 'ux4: the add dialog suggests a drop that leaves no dead cap first (' + first.slice(0, 80) + ')');
    const lbl = await run(() => { const b = document.querySelector('#modal-body [data-go]:not([data-go=""]):not([disabled])'); return b ? b.getAttribute('aria-label') : ''; });
    ok(/^Drop .+ and add .+/.test(lbl), 'ux4: "Drop & add" buttons name both players for screen readers (' + lbl + ')');
    await page.click('#modal-body [data-go]:not([data-go=""]):not([disabled])'); await page.waitForTimeout(400);
    if (await run(() => !!document.querySelector('#modal-bg.open'))) { await page.click('#modal-body [data-armed]'); await page.waitForTimeout(400); }
    const added = (await lg()) !== a0;
    await page.click('#fxtoast button'); await page.waitForTimeout(500);
    ok(added && (await lg()) === a0, 'ux4: Undo on the add toast takes the add and the drop back');
    // Undo refuses once something else changed in the league
    const late = await run(() => { const FX = DP.FX, me = 'ROO', p = FX.roster(me).filter((q) => FX.slot(q) === 'BN')[0]; const u = FX.undoable(); FX.drop(p); const undo = u.arm(); FX.post('', 'another move', true); FX.save(); const r = undo(); FX.reset(); return r; });
    ok(late === false, 'ux4: Undo is refused when the league changed since (another move)');
    // Players: an empty "On waivers" says why; the legend is there
    await go('#/app-players');
    await run(() => { const s = [...document.querySelectorAll('#main select[data-r]')].find((x) => [...x.options].some((o) => o.value === 'wv')); s.value = 'wv'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(400);
    const wv = await run(() => ({ n: DP.E.P.filter((p) => DP.FX.onWaivers(p)).length, txt: document.querySelector('#fxp-t tbody').textContent }));
    ok(wv.n > 0 || /Nobody is on waivers right now/.test(wv.txt), 'ux4: an empty waivers list says nobody is on waivers (' + wv.txt.slice(0, 60) + ')');
    await run(() => { const s = [...document.querySelectorAll('#main select[data-r]')].find((x) => [...x.options].some((o) => o.value === 'wv')); s.value = 'fa'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    ok(!!(await page.$('details.fxlegend')), 'ux4: the Players page has a legend for its columns and badges');
    // keyboard: the skip button, focus on a page change, the tab row's arrow keys, the Rulebook search count
    await page.focus('#skip'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    ok((await run(() => document.activeElement.tagName)) === 'H1', 'ux4: the skip button takes focus to the page heading');
    await go('#/app');
    await page.focus('a[href="#/app-team"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const nf = await run(() => location.hash + ' ' + document.activeElement.tagName);
    ok(nf === '#/app-team H1', 'ux4: moving to another page by keyboard puts focus on its heading (' + nf + ')');
    await go('#/app-trades'); await page.focus('[role=tab]'); await page.keyboard.press('ArrowRight');
    ok((await run(() => document.activeElement.getAttribute('role') === 'tab' && document.activeElement !== document.querySelector('[role=tab]'))), 'ux4: the arrow keys move along a tab row');
    await go('#/app-rules'); await page.fill('#rb-q', 'UFA'); await page.waitForTimeout(200);
    const rb1 = await run(() => document.querySelector('#rb-count').textContent);
    await page.fill('#rb-q', 'zzzzq'); await page.waitForTimeout(200);
    const rb2 = await run(() => document.querySelector('#rb-count').textContent);
    ok(/match/.test(rb1) && /^Nothing matches/.test(rb2) && (await run(() => document.querySelector('#rb-count').getAttribute('role'))) === 'status', 'ux4: the Rulebook search announces its count (' + rb1 + ' / ' + rb2 + ')');
    // after a playout: the Standings page says so and links to it
    await run(() => { const R = DP.FX.playSeason(7); DP.FX.st().season = R; DP.FX.save(); }); await go('#/app-league');
    ok(/played out the rest of the season/.test(await run(() => (document.querySelector('#main .callout') || {}).textContent || '')), 'ux4: Standings links to the played-out season');
    // Team page: dead cap in the tile as exact as in the cap table (one to three decimals)
    const tile = await run(() => { const FX = DP.FX; FX.reset(); const p = FX.roster('ROO').filter((q) => FX.k(q).ct === 'BID' && FX.slot(q) === 'BN')[0] || FX.roster('ROO').filter((q) => FX.k(q).ct === 'BID')[0]; FX.drop(p); FX.save(); return p.n; });
    await go('#/app-team');
    const tl = await run(() => document.querySelector('#main .fxtstats').textContent);
    const dt = await run(() => { const c = DP.FX.cap('ROO', 0), d = c.dead; let k = 1; while (k < 3 && Math.abs(d * 10 ** k - Math.round(d * 10 ** k)) > 1e-6) k++; return '$' + d.toFixed(k) + 'M'; });
    ok(tl.indexOf('dead ' + dt) >= 0, 'ux4: the cap tile shows dead cap as exact as the table (' + (tl.match(/dead [^ ]+/) || [''])[0] + ' vs ' + dt + ')');
    // the draft room: on the clock, your top choice has a Draft button in the clock card
    await run(() => DP.FX.reset()); await go('#/app-draft'); await page.click('#dr-start');
    let qp = null; for (let i = 0; i < 60 && !qp; i++) { await page.waitForTimeout(700); qp = await run(() => { const b = document.querySelector('.fxqpick [data-dpick]'); return b ? b.dataset.dpick : null; }); }
    if (qp) { await page.click('.fxqpick [data-dpick]'); await page.waitForTimeout(500); }
    ok(qp && (await run((k) => DP.FX.st().dr.picks.some((x) => x.key === k && x.owner === 'ROO'), qp)), 'ux4: on the clock, the clock card\'s Draft button makes the pick (' + qp + ')');
    await run(() => { DP.FX.reset(); try { localStorage.setItem('fxnewhere', '1'); } catch (e) {} });
  }
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ph.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) {} });
  await ph.route('https://www.fantrax.com/**', (r) => r.abort());
  await appOn(ph);
  const pp = await ph.newPage();
  pp.on('pageerror', (e) => errs.push('phone: ' + e.message));
  // clientWidth, not document.documentElement.clientWidth: on an emulated phone document.documentElement.clientWidth grows with the page, hiding the overflow
  const wide = () => pp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const [route, btn] of [['app-auction', '#au-start'], ['app-draft', '#dr-start'], ['app-team', null], ['app-league', null], ['app-plan', null], ['app-rules', null], ['app-lab?f=roto', null], ['app-sched?f=div&d=2', null], ['app-cmtools', null], ['app-cmtools?p=' + encodeURIComponent(cm.id), null], ['app-players?v=s-wk', null], ['app-net', null], ['app-commish', null]]) {
    await pp.goto(URL.replace(/#\/app$/, '#/' + route)); await pp.waitForTimeout(1800);
    if (btn) { const b = await pp.$(btn); if (b) { await b.tap(); await pp.waitForTimeout(2500); } }
    const w = await wide();
    ok(w <= 2, 'phone: ' + route + (btn ? ' (room open)' : '') + ' has no sideways page scroll (' + w + 'px over)');
  }
  // league night on a phone: both rooms with a player up / a pick made, big screen on
  await pp.evaluate(() => { DP.FX.reset(); location.hash = '#/app-auction'; }); await pp.waitForTimeout(1800);
  await pp.tap('#au-live'); await pp.waitForTimeout(1500); await pp.tap('#au-pool [data-nom]'); await pp.waitForTimeout(600); await pp.tap('#au-big'); await pp.waitForTimeout(1200);
  ok((await wide()) <= 2, 'phone: league-night auction (player up, big screen) has no sideways page scroll (' + (await wide()) + 'px over)');
  await pp.evaluate(() => { location.hash = '#/app-draft'; }); await pp.waitForTimeout(1800);
  await pp.tap('#dr-live'); await pp.waitForTimeout(1500); await pp.tap('#dr-pool [data-dpick]'); await pp.waitForTimeout(600); await pp.tap('#dr-big'); await pp.waitForTimeout(1200);
  ok((await wide()) <= 2, 'phone: league-night draft (pick made, big screen) has no sideways page scroll (' + (await wide()) + 'px over)');
  // phone (fourth usability test): a message while a dialog is open doesn't cover its close button; the playout's
  // Playoffs column fits; the draft clock card's Draft button is on screen without scrolling
  await pp.evaluate(() => { DP.FX.reset(); location.hash = '#/app-team'; }); await pp.waitForTimeout(1500);
  await pp.evaluate(() => { const b = document.querySelector('#main [data-drop]'); b.click(); }); await pp.waitForTimeout(400);
  await pp.evaluate(() => DP.FX.toast('A message while the dialog is open')); await pp.waitForTimeout(200);
  const cov = await pp.evaluate(() => { const c = document.querySelector('#modal-close'), r = c.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === c || c.contains(e); });
  ok(cov, 'phone: a toast doesn\'t cover the dialog\'s close button');
  await pp.evaluate(() => DP.ui.closeModal()); await pp.waitForTimeout(600);   // closing steps history back: let it land first
  await pp.evaluate(() => { const R = DP.FX.playSeason(7); DP.FX.st().season = R; DP.FX.save(); location.hash = '#/app-season'; }); await pp.waitForTimeout(1800);
  const pc = await pp.evaluate(() => { const th = [...document.querySelectorAll('#main th')].find((x) => x.textContent === 'Playoffs'); if (!th) return null; const w = th.closest('.tbl-wrap'); return Math.round(th.getBoundingClientRect().right - w.getBoundingClientRect().right); });
  ok(pc !== null && pc <= 1, 'phone: the played-out season\'s Playoffs column fits without swiping (' + pc + 'px past the edge)');
  await pp.evaluate(() => { DP.FX.reset(); location.hash = '#/app-draft'; }); await pp.waitForTimeout(1500);
  await pp.tap('#dr-start');
  let qy = null; for (let i = 0; i < 60 && qy === null; i++) { await pp.waitForTimeout(700); qy = await pp.evaluate(() => { const b = document.querySelector('.fxqpick [data-dpick]'); return b ? Math.round(b.getBoundingClientRect().bottom) : null; }); }
  const barTop = await pp.evaluate(() => { const b = document.querySelector('.tabbar, .bottombar, nav.tabbar'); return b && getComputedStyle(b).position === 'fixed' ? Math.round(b.getBoundingClientRect().top) : innerHeight; });
  ok(qy !== null && qy <= barTop, 'phone: on the clock, the Draft button is on screen (bottom ' + qy + ', bar at ' + barTop + ')');
  await pp.evaluate(() => DP.FX.reset());
  await ph.close();

  // the site as everyone gets it: the app put away (apppage.js) unless index.html has its scripts again
  if (!/fx-core\.js/.test(require('fs').readFileSync(path.join(ROOT, 'index.html'), 'utf8'))) {
    const hc = await browser.newContext({ viewport: { width: 1360, height: 900 } }); await hc.route(/^https?:\/\//, (r) => r.abort());
    const hp = await hc.newPage(); hp.on('pageerror', (e) => errs.push('app hidden: ' + e.message));
    await hp.goto('file://' + path.join(ROOT, 'index.html') + '#/app-team'); await hp.waitForTimeout(1500);
    const hd = await hp.evaluate(() => ({ fx: !!DP.FX, links: document.querySelectorAll('a[href^="#/app"]').length, nav: document.querySelector('#nav').textContent, main: document.querySelector('#main').innerText.slice(0, 200), news: DP.NEWS.filter((x) => /^app(-|$)/.test(x[3] || '')).length }));
    ok(!hd.fx && !hd.links && !hd.news && !/fantasy app/i.test(hd.nav) && /put away for now/.test(hd.main), 'hidden: no app scripts, menu section, links or what\'s-new lines; an old link says the app is put away (' + [hd.fx, hd.links, hd.news].join(', ') + ')');
    ok(/Auction room/.test(hd.nav), 'hidden: the auction room is still in the menu');
    await hc.close();
  }
  ok(errs.length === 0, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await browser.close();
  console.log((n - fails) + '/' + n + ' checks passed');
  process.exit(fails ? 1 : 0);
})();
