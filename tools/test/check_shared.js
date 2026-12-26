// The shared league (staging app prototype), end to end: the league server (tools/app-server/server.js) on a spare
// port with a throwaway data folder, and three managers in their own browsers (ROO the commissioner, SPG, and a third
// team for the trade vote). Checks that every move reaches the others live, that two managers going for the same
// player can't both get him, trades answered by a person, a league vote, an auction bid against a standing max bid, a
// draft pick and auto-draft, private messages, the commissioner-only parts, and the sign-in safety (PIN, passkeys, new
// code, sign-out).
//   node tools/test/check_shared.js        (needs Playwright; PW_PATH=... to point at another install)
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const PORT = +(process.env.PORT_SHARED || 8817), B = 'http://localhost:' + PORT;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-league-'));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let srv = null;
process.on('exit', () => { try { if (srv) srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
// a stand-in for an ntfy server (phone alerts)
const pushed = [], NTFY = require('http').createServer((rq, rs) => { let b = ''; rq.on('data', (d) => { b += d; }); rq.on('end', () => { try { pushed.push(JSON.parse(b)); } catch (e) { /* not JSON */ } rs.end('{}'); }); });
(async () => {
  await new Promise((r) => NTFY.listen(PORT + 3, r)); NTFY.unref();
  srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(PORT), '--dir', DIR, '--root', ROOT, '--ntfy', 'http://localhost:' + (PORT + 3)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 60 && !/setup key: (\S+)/.test(out); i++) await sleep(100);
  const key = (out.match(/setup key: (\S+)/) || [])[1];
  if (!key) { console.log('FAIL the league server did not start'); srv.kill(); process.exit(1); }
  const browser = await chromium.launch();
  const errs = [];
  async function manager(team) {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.addInitScript((t) => { try { localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dps_team', JSON.stringify(t)); } catch (e) {} }, team);
    await ctx.route('https://www.fantrax.com/**', (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(team + ': ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|EventSource/.test(m.text())) errs.push(team + ': ' + m.text()); });
    page.on('dialog', (d) => d.accept());
    await page.goto(B + '/index.html#/app-net'); await page.waitForFunction(() => window.DP && DP.FX && DP.pages && DP.pages['app-net'], null, { timeout: 30000 });
    await sleep(800);
    return page;
  }
  const live = async (page) => {   // the page may still be reloading after a join: ask again until it answers
    for (let i = 0; i < 40; i++) { try { if (await page.evaluate(() => !!(window.DP && DP.FX && DP.FX.shared() && DP.FX.net.status === 'live'))) return true; } catch (e) { /* navigating */ } await sleep(500); }
    return false;
  };
  const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 8000 }).then(() => true, () => false);
  const go = async (page, hash) => { await page.evaluate((h) => { if (location.hash === h) DP.render(); else location.hash = h; }, hash); await sleep(700); };

  // ---- the commissioner starts the league from the real one and joins
  const cm = await manager('ROO');
  const teams = await cm.evaluate(() => DP.E.teams.slice());
  const T3 = teams.filter((t) => t !== 'ROO' && t !== 'SPG')[0];
  await cm.fill('#net-key', key);
  await cm.selectOption('#net-cm', 'ROO');
  await cm.click('#net-setup button[type=submit]');
  ok(await until(cm, () => !!document.querySelector('#net-codes code')), 'setup: join codes shown');
  const codes = await cm.evaluate(() => { const o = {}; document.querySelectorAll('#net-codes tbody tr').forEach((tr) => { o[tr.cells[0].textContent.trim()] = tr.cells[1].textContent.trim(); }); return o; });
  const names = await cm.evaluate((ts) => { const o = {}; ts.forEach((t) => { o[t] = DP.U.teamName(t); }); return o; }, teams);
  ok(Object.keys(codes).length === 15, '14 team codes + the commissioner code (' + Object.keys(codes).length + ')');
  await cm.click('#net-me');
  await cm.waitForLoadState('load'); await cm.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 });
  ok(await live(cm), 'commissioner connected');
  ok(await cm.evaluate(() => DP.FX.isCommish() && DP.FX.me() === 'ROO'), 'commissioner is ROO with the rights');

  // ---- two managers join with their codes
  async function join(team) {
    const p = await manager(team);
    await p.fill('#net-code', codes[names[team]]);
    await p.click('#net-join button[type=submit]');
    await p.waitForLoadState('load'); await sleep(1500); await p.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 });
    return p;
  }
  const sp = await join('SPG'), t3 = await join(T3);
  ok(await live(sp) && await live(t3), 'two managers connected');
  // a device that hasn't joined, on a link the league server served (an alert, the commissioner's message): offered to join
  const stray = await manager('SPG');
  await go(stray, '#/app-auction');
  ok(await until(stray, () => /Join the shared league/.test((document.querySelector('.fxnet-chip') || {}).textContent || ''), null, 8000), 'a device that hasn\'t joined is offered to join, not left in a practice room');
  await stray.context().close();
  ok(await sp.evaluate(() => DP.FX.me() === 'SPG' && !DP.FX.isCommish()), 'SPG acts as SPG, no commissioner rights');
  ok(await sp.evaluate(() => DP.FX.ai('ROO') === false && DP.FX.ai('SPG') === false), 'no AI managers in a shared league');

  // ---- an add/drop reaches everyone live
  const add = await sp.evaluate(() => {
    const FX = DP.FX, E = DP.E, me = 'SPG';
    const fa = E.P.filter((p) => !FX.owner(p) && !FX.onWaivers(p) && !p.G && p.ct !== 'MNR').sort((a, b) => (b.v || 0) - (a.v || 0));
    const drop = FX.roster(me).filter((p) => FX.slot(p) === 'BN' && !p.G).sort((a, b) => FX.sal(a) - FX.sal(b))[0];
    for (const p of fa) { const why = FX.canAdd(me, p, drop); if (!why) { const r = FX.add(me, p, drop); return { id: p.id, n: p.n, r, drop: drop && drop.id }; } }
    return { err: 'no free agent could be added' };
  });
  ok(add.id && !add.r, 'SPG adds a free agent (' + (add.n || add.err) + ')');
  ok(await until(cm, (id) => DP.FX.owner(DP.E.byId[id]) === 'SPG', add.id), 'the commissioner sees the add within seconds');
  ok(await until(t3, (a) => DP.FX.owner(DP.E.byId[a.id]) === 'SPG' && (!a.drop || !DP.FX.owner(DP.E.byId[a.drop])), add), 'the third manager sees the add and the drop');

  // ---- a flag changed in the browser doesn't make a manager the commissioner (who is who comes from the server)
  await sp.evaluate(() => { Object.keys(localStorage).filter((k) => /fxnet$/.test(k)).forEach((k) => { const c = JSON.parse(localStorage.getItem(k)); c.commish = true; localStorage.setItem(k, JSON.stringify(c)); }); });
  await sp.reload(); await sp.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 });
  ok(await live(sp) && await sp.evaluate(() => !DP.FX.isCommish()), 'SPG sets "commissioner" in its own browser: still not the commissioner');

  // ---- offline: a move made with no connection is kept, sent when the server is back, and live updates resume
  await sp.context().route(B + '/api/**', (r) => r.abort());
  await sp.reload(); await sp.waitForFunction(() => window.DP && DP.FX && DP.FX.net, null, { timeout: 30000 }); await sleep(1500);
  ok(await sp.evaluate(() => DP.FX.net.status === 'offline'), 'SPG opens the app with no connection: it says offline');
  const sw = await sp.evaluate(() => {
    const FX = DP.FX, r = FX.roster('SPG'), bn = r.find((p) => FX.slot(p) === 'BN' && !p.G && !p.D), f = r.find((p) => FX.slot(p) === 'F' && !p.G && !p.D);
    if (!bn || !f) return { err: 'no bench forward' };
    const why = FX.move(bn, 'F', f); return { a: bn.id, b: f.id, why: why || '' };
  });
  ok(sw.a && !sw.why, 'SPG swaps a bench forward in while offline (' + (sw.err || sw.why || 'ok') + ')');
  await sleep(500);
  await sp.context().unroute(B + '/api/**');
  ok(await until(cm, (x) => DP.FX.slot(DP.E.byId[x.a]) === 'F' && DP.FX.slot(DP.E.byId[x.b]) === 'BN', sw, 15000), 'the offline move reaches the league once SPG is back online');
  ok(await until(sp, (x) => DP.FX.net.status === 'live' && DP.FX.slot(DP.E.byId[x.a]) === 'F', sw, 8000), 'and stays on SPG\'s screen');
  await go(sp, '#/app'); await sleep(500);
  await sp.fill('#fxpost-t', 'Half-written message'); await sp.evaluate(() => document.activeElement && document.activeElement.blur());
  await t3.evaluate(() => { DP.FX.post(DP.FX.me(), 'Live again?'); DP.FX.save(); });
  ok(await until(sp, () => DP.FX.st().board.some((b) => b.t === 'Live again?'), null, 8000), 'SPG gets live moves again after reconnecting');
  await sleep(600);
  ok(await sp.evaluate(() => (document.querySelector('#fxpost-t') || {}).value === 'Half-written message'), 'a half-written post survives someone else\'s post arriving');

  // ---- the same free agent at the same moment: one gets him, the other is told
  const race = await cm.evaluate(() => {
    const FX = DP.FX, E = DP.E;
    return E.P.filter((p) => !FX.owner(p) && !FX.onWaivers(p) && !p.G && p.ct !== 'MNR').sort((a, b) => (b.v || 0) - (a.v || 0)).slice(1, 40).map((p) => p.id);
  });
  const hold = (page, team) => page.evaluate(([ids, t]) => {
    const FX = DP.FX, E = DP.E, drop = FX.roster(t).filter((p) => FX.slot(p) === 'BN' && !p.G).sort((a, b) => FX.sal(a) - FX.sal(b))[0];
    FX.net.inflight = true;   // hold the send so both managers move on the same version
    for (const id of ids) {
      const p = E.byId[id];
      if (!FX.canAdd(t, p, drop) && !FX.owner(p)) {
        FX.add(t, p, drop); FX.toast('RACE added ' + p.n, 'Undo', function () {});
        // the move's message waits for the server's answer (tenth usability test: "added", then "wasn't saved")
        const tb = document.querySelector('#fxtoast'); window.__raceHeld = !(tb && tb.style.display !== 'none' && /RACE added/.test(tb.textContent));
        return id;
      }
    }
    return null;
  }, [race, team]);
  const ra = await hold(cm, 'ROO'), rb = await hold(sp, 'SPG');
  ok(await cm.evaluate(() => window.__raceHeld) && await sp.evaluate(() => window.__raceHeld), 'm12: a move\'s message waits for the league server\'s answer');
  ok(ra && ra === rb, 'both managers go for the same player (' + ra + ' / ' + rb + ')');
  await Promise.all([cm.evaluate(() => { DP.FX.net.inflight = false; DP.FX.onSave(); }), sp.evaluate(() => { DP.FX.net.inflight = false; DP.FX.onSave(); })]);
  await sleep(3000);
  const own = await Promise.all([cm, sp, t3].map((p) => p.evaluate((id) => DP.FX.owner(DP.E.byId[id]) || '', ra)));
  ok(own[0] && own[0] === own[1] && own[1] === own[2], 'all three see one owner for him (' + own.join(', ') + ')');
  const toasts = await Promise.all([cm, sp].map((p) => p.evaluate(() => Array.from(document.querySelectorAll('.toast, [role=status], [role=alert]')).map((x) => x.textContent).join(' | '))));
  ok(toasts.some((t) => /just changed/.test(t)), 'the manager who lost the race is told');
  const fin = await Promise.all([cm, sp].map((p) => p.evaluate(() => (document.querySelector('#fxtoast') || {}).textContent || '')));
  ok(fin.filter((t) => /RACE added/.test(t)).length === 1 && fin.filter((t) => /just changed that, so your last move wasn't saved/.test(t) && !/\([^()]*\(/.test(t)).length === 1, 'm12: the winner sees its message, the other only the refusal, with no nested brackets (' + fin.map((t) => t.slice(0, 70)).join(' / ') + ')');

  // ---- settings are the commissioner's
  const lots0 = await sp.evaluate(() => DP.FX.st().set.lots);
  await sp.evaluate(() => { DP.FX.st().set.lots = 9; DP.FX.save(); });
  ok(await until(sp, (v) => DP.FX.st().set.lots === v, lots0), 'a manager\'s settings change is refused and undone');
  await cm.evaluate(() => { DP.FX.st().set.tradeReview = 'vote'; DP.FX.st().set.reviewHours = 24; DP.FX.save(); });
  ok(await until(sp, () => DP.FX.st().set.tradeReview === 'vote'), 'the commissioner\'s settings change reaches the league');
  await go(sp, '#/app-commish');
  ok(await sp.evaluate(() => /commissioner/i.test(document.querySelector('#main').textContent) && !document.querySelector('#main [data-proc], #main #fx-proc')), 'commissioner pages are closed to a manager');

  // ---- a trade offer, answered by the other manager, then the league vote
  const tid = await sp.evaluate(() => {
    const FX = DP.FX, give = FX.roster('SPG').filter((p) => FX.slot(p) === 'MIN')[0] || FX.roster('SPG').filter((p) => FX.slot(p) === 'BN')[0];
    const get = FX.roster('ROO').filter((p) => FX.slot(p) === 'MIN')[0] || FX.roster('ROO').filter((p) => FX.slot(p) === 'BN')[0];
    const tr = FX.send({ from: 'SPG', to: 'ROO', give: ['p:' + give.id], get: ['p:' + get.id], note: 'test' });
    return tr.id;
  });
  ok(await until(cm, (id) => DP.FX.st().trades.some((x) => x.id === id && x.status === 'pending'), tid), 'the offer reaches ROO as pending (no AI answer)');
  await go(cm, '#/app-trades?tab=inbox');
  const accBtn = await cm.$('[data-acc="' + tid + '"]');
  ok(!!accBtn, 'ROO has Review & accept on the offer');
  if (accBtn) { await accBtn.click(); await sleep(400); await cm.click('#fxacc-go'); }
  ok(await until(sp, (id) => DP.FX.st().trades.some((x) => x.id === id && x.status === 'review'), tid), 'SPG sees the trade accepted, waiting on the league vote');
  await go(t3, '#/app-trades?tab=inbox');
  const vb = await t3.$('[data-vote="ok"][data-tid="' + tid + '"]');
  ok(!!vb, 'a third team gets vote buttons');
  if (vb) await vb.click();
  ok(await until(cm, ([id, t]) => { const x = DP.FX.st().trades.find((y) => y.id === id); return x && x.votes && x.votes[t] === 'ok'; }, [tid, T3]), 'the vote reaches the commissioner');

  // ---- a three-team trade: every other team's manager must say yes; it goes to review after the last yes
  const tid3 = await cm.evaluate((t3) => {
    const FX = DP.FX, mn = (t) => FX.roster(t).filter((p) => FX.slot(p) === 'MIN')[1];
    const a = mn('ROO'), b = mn('SPG'), c = mn(t3);
    return FX.send({ from: 'ROO', to: 'SPG', teams: ['ROO', 'SPG', t3], legs: [{ f: 'ROO', t: 'SPG', k: 'p:' + a.id }, { f: 'SPG', t: t3, k: 'p:' + b.id }, { f: t3, t: 'ROO', k: 'p:' + c.id }], give: [], get: [] }).id;
  }, T3);
  ok(await until(sp, (id) => DP.FX.st().trades.some((x) => x.id === id && x.status === 'pending'), tid3), 'the three-team offer reaches SPG');
  await go(sp, '#/app-trades?tab=inbox');
  const acc3 = await sp.$('[data-acc="' + tid3 + '"]');
  ok(!!acc3 && /gets/.test(await sp.evaluate(() => document.querySelector('#fxtr').textContent)), 'SPG has Review & accept and sees what each team gets');
  if (acc3) { await acc3.click(); await sleep(400); await sp.click('#fxacc-go'); }
  ok(await until(cm, ([id]) => { const x = DP.FX.st().trades.find((y) => y.id === id); return x && x.status === 'pending' && x.acc && x.acc.SPG; }, [tid3]), 'after SPG\'s yes the deal still waits for the third team');
  await go(t3, '#/app-trades?tab=inbox');
  const acc3b = await t3.$('[data-acc="' + tid3 + '"]');
  ok(!!acc3b, 'the third team has Review & accept');
  if (acc3b) { await acc3b.click(); await sleep(400); await t3.click('#fxacc-go'); }
  ok(await until(cm, (id) => DP.FX.st().trades.some((x) => x.id === id && x.status === 'review'), tid3), 'after the last yes the three-team deal goes to the league vote');

  // ---- a counter between two managers: ROO answers SPG's offer with a changed copy; SPG sees it as a counter
  const ct = await sp.evaluate(() => {
    const FX = DP.FX, mn = (t) => FX.roster(t).filter((p) => FX.slot(p) === 'MIN');
    const tr = FX.send({ from: 'SPG', to: 'ROO', give: ['p:' + mn('SPG')[2].id], get: ['p:' + mn('ROO')[2].id] });
    return { id: tr.id, add: mn('SPG')[3].id };
  });
  ok(await until(cm, (id) => DP.FX.st().trades.some((x) => x.id === id && x.status === 'pending'), ct.id), 'an offer to counter reaches ROO');
  await go(cm, '#/app-trades?tab=inbox');
  const cb = await cm.$('[data-ctr="' + ct.id + '"]');
  ok(!!cb, 'ROO has Make a counter on it');
  if (cb) {
    await cb.click(); await sleep(1200);
    await cm.click('input[data-k="p:' + ct.add + '"]', { force: true }); await sleep(600);
    await cm.click('#fxtr-send'); await sleep(600);
  }
  ok(await until(sp, ([id]) => { const S = DP.FX.st(), o = S.trades.find((x) => x.id === id), c = S.trades.find((x) => x.counterOf === id); return o && o.status === 'countered' && c && c.status === 'pending' && c.from === 'ROO' && c.get.length === 2; }, [ct.id]), 'SPG sees its offer countered and ROO\'s counter (one more of its players) waiting on it');
  await go(sp, '#/app-trades?tab=inbox');
  ok(await sp.evaluate(() => /a counter to your offer/.test(document.querySelector('#fxtr').textContent)), 'SPG\'s Offers page marks it as a counter to its offer');
  ok(await sp.evaluate((id) => { const c = DP.FX.st().trades.find((x) => x.counterOf === id), card = c && document.querySelector('[data-trc="' + c.id + '"]'), l = card && card.querySelector('a[href*="app-msgs"]'); return !!l && /with=ROO/.test(l.getAttribute('href')) && /Message/.test(l.getAttribute('aria-label')); }, ct.id), 'the offer has a 💬 link to message the other team about it');

  // ---- the auction: the commissioner opens it; a nomination, a standing max bid, a bid answered by it
  await go(sp, '#/app-auction');
  ok(await sp.evaluate(() => !document.querySelector('#au-openroom') && /Waiting for the commissioner/.test(document.querySelector('#main').textContent)), 'a manager waits for the commissioner to open the room');
  await go(cm, '#/app-auction');
  await cm.click('#au-openroom');
  await cm.click('#fxq-go');   // the app's own are-you-sure dialog
  ok(await until(sp, () => !!(DP.FX.st().au && DP.FX.st().au.run)), 'the room opens for everyone');
  // put SPG first (a test shortcut). The server's clock sets the nomination timer as the room opens; a change to the
  // same field at the same moment is refused as a conflict ("the league clock just changed that"), so this leaves the
  // timer alone and tries again if the clock's change won anyway
  let ordered = false;
  for (let i = 0; i < 3 && !ordered; i++) {
    await cm.evaluate(() => { const a = DP.FX.st().au; a.order = ['SPG', 'ROO'].concat(a.order.filter((t) => t !== 'SPG' && t !== 'ROO')); a.nom = 0; DP.FX.save(); });
    ordered = await until(sp, () => DP.FX.st().au.order[0] === 'SPG', null, 4000);
  }
  ok(ordered, 'nomination order set');
  ok(await until(sp, () => !!document.querySelector('#au-pool [data-nom]')), 'SPG\'s Nominate buttons appear without reloading the page');
  if (process.env.VERBOSE) console.log(await sp.evaluate(() => { const a = DP.FX.st().au; return JSON.stringify({ hash: location.hash, run: a.run, nom: a.nom, o0: a.order.slice(0, 3), me: DP.FX.me(), lots: a.lots.length, pool: !!document.querySelector('#au-pool table'), rows: document.querySelectorAll('#au-pool tbody tr').length, txt: (document.querySelector('#au-lots') || {}).textContent }); }));
  ok(await sp.evaluate(() => !document.querySelector('#au-pause') && !document.querySelector('#au-reset') && !document.querySelector('#au-sim')), 'no pause, reset or sim for a manager');
  const nomBtn = await sp.$('#au-pool [data-nom]');
  ok(!!nomBtn, 'SPG can nominate');
  // (as with the order above: a nomination saved at the moment the server's clock writes the room is refused as a
  // conflict, and the manager is told to try again; the test tries again, up to three times)
  let nominated = false;
  for (let i = 0; i < 3 && !nominated; i++) {
    const b = i ? await sp.$('#au-pool [data-nom]') : nomBtn;
    if (i && await sp.evaluate(() => DP.FX.st().au.lots.length)) { nominated = await until(cm, () => DP.FX.st().au.lots.length === 1 && DP.FX.st().au.lots[0].by === 'SPG'); break; }
    if (b) await b.click();
    nominated = await until(cm, () => DP.FX.st().au.lots.length === 1 && DP.FX.st().au.lots[0].by === 'SPG');
    if (!nominated && process.env.VERBOSE) console.log('  nomination try ' + (i + 1) + ' didn\'t show:', await sp.evaluate(() => (document.querySelector('.toast, [role=alert]') || {}).textContent || ''));
  }
  ok(nominated, 'the nomination shows up for the commissioner');
  if (!nominated) { console.log(fails + ' of ' + n + ' checks FAILED (stopped: no nomination)'); process.exit(1); }
  const lotId = await cm.evaluate(() => DP.FX.st().au.lots[0].id);
  await go(cm, '#/app-auction'); await sleep(400);
  await cm.fill('[data-amt="' + lotId + '"]', '6');
  await cm.click('[data-lot="' + lotId + '"][data-max]');
  ok(await until(sp, (id) => { const a = DP.FX.st().au, l = a.lots.find((x) => x.id === id); return l && l.by === 'ROO'; }, lotId), 'ROO\'s max bid leads, for everyone');
  ok(await cm.evaluate((id) => ((DP.FX.st().au.mxT || {}).ROO || {})[id] === 6, lotId), 'ROO keeps its own max bid');
  ok(await sp.evaluate(() => !(DP.FX.st().au.mxT || {}).ROO), 'SPG can\'t see ROO\'s max bid (only the league server knows it)');
  const b0 = await sp.evaluate((id) => DP.FX.st().au.lots.find((x) => x.id === id).bid, lotId);
  await sp.click('[data-lot="' + lotId + '"][data-inc="1"]');
  ok(await until(cm, ([id, b]) => { const l = DP.FX.st().au.lots.find((x) => x.id === id); return l && l.by === 'ROO' && Math.abs(l.bid - (b + 1.1)) < 0.01; }, [lotId, b0]), 'SPG\'s +1 bid is answered at once by ROO\'s max (proxy bid)');
  await cm.evaluate(() => { const a = DP.FX.st().au; a.lots.forEach((l) => { l.ends = Date.now() - 1000; }); DP.FX.save(); });
  ok(await until(sp, (id) => DP.FX.st().au.sold.some((x) => x.id === id && x.t === 'ROO'), lotId, 10000), 'the clock runs out: ROO wins him, everyone sees it');
  ok(await until(cm, (id) => DP.FX.st().au.sold.filter((x) => x.id === id).length === 1, lotId), 'sold once, not once per open app');
  // the commissioner's time to nominate, its countdown, and nominating for (or skipping) a team that's away (eleventh test)
  const away = await cm.evaluate(() => { const S = DP.FX.st(), a = S.au; S.set.nomSeconds = 300; const t = a.order.find((x) => x !== 'SPG' && x !== 'ROO'); a.nom = a.order.indexOf(t); a.nomAt = Date.now(); DP.FX.save(); return t; });
  await go(cm, '#/app-auction'); await sleep(500);
  ok(await until(sp, (t) => DP.FX.st().au.order[DP.FX.st().au.nom] === t && !!document.querySelector('#au-lots [data-nomclock]'), away), 'a manager sees whose turn it is with its countdown');
  ok(await cm.evaluate(() => { const c = document.querySelector('#au-lots [data-nomclock]'); return !!c && /^4:5\d$|^5:00$/.test(c.textContent); }), 'the countdown runs from the commissioner\'s time to nominate (5 minutes)');
  ok(await sp.evaluate(() => !document.querySelector('[data-cmnom]') && !document.querySelector('[data-skipnom]')), 'no skip or nominate-for buttons for a manager');
  await cm.click('[data-cmnom]'); await sleep(300);
  const cmNom = await cm.$('#au-pool [data-nom]');
  ok(!!cmNom, 'the commissioner can pick the away team\'s player');
  if (cmNom) await cmNom.click();
  ok(await until(sp, (t) => DP.FX.st().au.lots.some((l) => l.by === t && l.nomBy === t), away), 'the commissioner\'s nomination for the away team reaches everyone');
  const nxt = await cm.evaluate(() => { const a = DP.FX.st().au; return a.order[a.nom % a.order.length]; });
  await go(cm, '#/app-auction'); await sleep(400);
  await cm.click('[data-skipnom]'); await cm.click('#fxq-go');
  ok(await until(sp, (t) => { const a = DP.FX.st().au; return a.order[a.nom % a.order.length] !== t && a.log.some((x) => /passed/.test(x)); }, nxt), 'the commissioner skips a turn: it passes on for everyone, in the room\'s log');

  // ---- the prospect draft: a pick, then auto-draft
  await go(cm, '#/app-draft');
  await cm.selectOption('#dr-pc', '120');
  await cm.click('#dr-openroom');
  await cm.click('#fxq-go');
  ok(await until(sp, () => !!(DP.FX.st().dr && DP.FX.st().dr.run && DP.FX.st().dr.pc === 120)), 'the draft opens for everyone with a 2-minute clock');
  await cm.evaluate(() => { const d = DP.FX.st().dr; d.order[0].owner = 'SPG'; d.order[1].owner = 'ROO'; d.otcAt = Date.now(); DP.FX.save(); });
  await go(sp, '#/app-draft'); await sleep(500);
  ok(await sp.evaluate(() => !document.querySelector('#dr-pause') && !document.querySelector('#dr-sim') && !document.querySelector('#dr-trade')), 'no pause, sim or AI pick trades for a manager');
  const pk = await sp.$('#dr-pool [data-dpick]');
  ok(!!pk, 'SPG is on the clock with Draft buttons');
  if (pk) await pk.click();
  ok(await until(cm, () => DP.FX.st().dr.picks.length === 1 && DP.FX.st().dr.picks[0].owner === 'SPG' && DP.FX.st().dr.i === 1), 'SPG\'s pick reaches the commissioner');
  await go(cm, '#/app-draft'); await sleep(400);
  await cm.check('#dr-auto');
  ok(await until(sp, () => DP.FX.st().dr.picks.length === 2 && DP.FX.st().dr.picks[1].owner === 'ROO', null, 12000), 'ROO on auto-draft: the pick is made for it');
  ok(await until(t3, () => DP.FX.st().dr.picks.length === 2), 'everyone sees both picks');
  ok(await t3.evaluate(() => { const x = DP.FX.st().dr.picks[1]; return x.by === 'auto' && (x.fq === 0 || x.fq === 1) && !DP.FX.st().board.some((b) => /Auto-draft:|Time ran out/.test(b.t || '')); }), 'the room\'s pick is marked (auto-draft, queue or not) and not posted on the board one by one');
  // the commissioner makes the pick for a team that's away (eleventh usability test)
  await cm.evaluate((t) => { const d = DP.FX.st().dr; d.order[2].owner = t; d.autoT = {}; d.otcAt = Date.now(); d.ends = Date.now() + 120000; DP.FX.save(); }, T3);
  await go(cm, '#/app-draft'); await sleep(500);
  ok(await t3.evaluate(() => !document.querySelector('[data-cmpick]')), 'no Pick for them for a manager');
  await cm.click('[data-cmpick]'); await sleep(300);
  const cmPk = await cm.$('#dr-pool [data-dpick]');
  ok(!!cmPk, 'the commissioner can pick for the team on the clock');
  if (cmPk) { await cmPk.click(); await cm.click('#fxq-go'); }
  ok(await until(t3, (t) => { const x = DP.FX.st().dr.picks[2]; return x && x.owner === t && x.by === 'cm'; }, T3), 'the commissioner\'s pick for an away team reaches everyone, marked as the commissioner\'s');

  // ---- private messages: SPG writes the third team from its team page; that team's 💬 pill counts it and a toast pops;
  // opening the conversation clears it and SPG's side says "Seen"; a reply lands in SPG's open conversation; the
  // commissioner's app has none of it; on a phone the open conversation fills the screen
  await go(sp, '#/app-team?t=' + T3);
  ok(await until(sp, () => !!document.querySelector('#main a.btn[href*="app-msgs"]')), 'another team\'s page has a 💬 Message button');
  await go(sp, '#/app-team');
  ok(await sp.evaluate(() => !document.querySelector('#main a.btn[href*="app-msgs"]')), 'not on your own team\'s page');
  await go(sp, '#/app-team?t=' + T3);
  await sp.click('#main a.btn[href*="app-msgs"]');
  ok(await until(sp, () => !!document.querySelector('#dm-t') && /No messages yet/.test(document.querySelector('#dm-msgs').textContent)), 'it opens the conversation with that team (empty so far)');
  await go(t3, '#/app-team');
  await sp.fill('#dm-t', 'Interested in your third-liners? <b>not bold</b>');
  await sp.press('#dm-t', 'Enter');
  ok(await until(sp, () => document.querySelectorAll('#dm-msgs .fxdm-m.me').length === 1 && !document.querySelector('#dm-t').value), 'Enter sends it: on SPG\'s side, the box emptied');
  ok(await until(t3, () => /^💬1$/.test(((document.querySelector('a.fxdm') || {}).textContent || '').trim())), 'the third team\'s 💬 pill counts one unread (' + await t3.evaluate(() => ((document.querySelector('.fxdm') || {}).outerHTML || '').slice(0, 120)) + ')');
  ok(await until(t3, () => /Interested in your third-liners/.test((document.querySelector('#fxtoast') || {}).textContent || '')), 'and a toast shows the message');
  ok(await sp.evaluate(() => !document.querySelector('.fxdm-seen')), 'SPG: not seen yet');
  await t3.click('a.fxdm');
  ok(await until(t3, () => !!document.querySelector('#dm-list a[href*="with=SPG"] .fxdm-n')), 'the list shows SPG\'s conversation with an unread count');
  await t3.click('#dm-list a[href*="with=SPG"]');
  ok(await until(t3, () => { const m = document.querySelectorAll('#dm-msgs .fxdm-m:not(.me)'); return m.length === 1 && !m[0].firstElementChild.children.length && /<b>not bold<\/b>/.test(m[0].textContent); }), 'the third team reads it as typed (markup shown as text)');
  ok(await until(t3, () => !/\d/.test((document.querySelector('a.fxdm') || {}).textContent || '')), 'its pill clears');
  ok(await until(sp, () => !!document.querySelector('#dm-msgs .fxdm-seen')), 'SPG sees "Seen" under its message');
  await t3.fill('#dm-t', 'Maybe. Who?'); await t3.click('#dm-f button[type=submit]');
  ok(await until(sp, () => document.querySelectorAll('#dm-msgs .fxdm-m:not(.me)').length === 1), 'the reply lands in SPG\'s open conversation');
  await sleep(800);
  ok(await sp.evaluate(() => !/Maybe\. Who/.test((document.querySelector('#fxtoast') || {}).textContent || '') && !/\d/.test((document.querySelector('a.fxdm') || {}).textContent || '')), 'no toast and nothing unread for the conversation that\'s open');
  ok(await until(t3, () => !!document.querySelector('#dm-msgs .fxdm-seen')), 'and the third team sees "Seen"');
  await go(cm, '#/app-msgs');
  ok(await until(cm, () => document.querySelectorAll('#dm-list li').length === 13) && await cm.evaluate(() => !/third-liners|Maybe/.test(document.querySelector('#main').textContent)), 'the commissioner\'s messages page lists the 13 other teams but has none of it');
  await sp.setViewportSize({ width: 390, height: 844 }); await sleep(400);
  ok(await sp.evaluate(() => { const l = document.querySelector('#dm-list'), t = document.querySelector('#dm-thread'); return getComputedStyle(l).display === 'none' && t.getBoundingClientRect().width > 300 && document.documentElement.scrollWidth <= 391 && getComputedStyle(document.querySelector('.fxdm-back')).display !== 'none'; }), 'on a phone the open conversation fills the screen, with a way back to the list');
  await sp.click('.fxdm-back');
  ok(await until(sp, () => { const l = document.querySelector('#dm-list'); return l && getComputedStyle(l).display !== 'none' && getComputedStyle(document.querySelector('#dm-thread')).display === 'none'; }), 'back: the list, on its own');
  await sp.setViewportSize({ width: 1300, height: 900 });
  {
    const solo = await manager('SPG');
    await go(solo, '#/app-msgs');
    ok(await until(solo, () => /Messages are for the shared league/.test(document.querySelector('#main').textContent)), 'on a practice league (no server) the page explains messages are for the shared league');
    await solo.context().close();
  }

  // ---- sign-in safety: a PIN, the commissioner's view, a new code that signs a team out
  await go(sp, '#/app-net');
  ok(await until(sp, () => !!document.querySelector('#net-pinf')), 'a manager sees their sign-in and the PIN form');
  // phone alerts: on, a test, the subscribe link
  ok(await until(sp, () => !!document.querySelector('#net-pon')), 'phone alerts: a button to turn them on');
  await sp.click('#net-pon');
  // on a computer: the topic to copy and the web page (the ntfy:// Subscribe link is for Android, App Store steps for iPhone)
  ok(await until(sp, () => !!document.querySelector('#net-ptest') && !!document.querySelector('#net-pcopy') && Array.from(document.querySelectorAll('#net-push a.btn')).some((a) => /^http:\/\/localhost:\d+\/dp-/.test(a.getAttribute('href') || '') && /Open on the web/.test(a.textContent)) && !document.querySelector('#net-push a[href^="ntfy:"]')), 'on (a computer): the topic to copy and the web page, no Android-only subscribe link');
  {   // the same card on Android and on an iPhone (the page reads the browser's name when it draws the card)
    for (const [ua, name] of [['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36', 'Android'], ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', 'iPhone']]) {
      await sp.evaluate((u) => { Object.defineProperty(navigator, 'userAgent', { get: () => u, configurable: true }); DP.render(); }, ua);
      await until(sp, () => !!document.querySelector('#net-ptest'));
      const got = await sp.evaluate(() => ({ sub: (document.querySelector('#net-push a[href^="ntfy:"]') || {}).textContent || '', store: Array.from(document.querySelectorAll('#net-push a')).map((a) => a.getAttribute('href')).filter((h) => /apps\.apple|play\.google/.test(h || '')), copyPrimary: !!document.querySelector('#net-pcopy.primary'), web: Array.from(document.querySelectorAll('#net-push a')).some((a) => /Open on the web/.test(a.textContent)) }));
      ok(name === 'Android' ? /Subscribe/.test(got.sub) && got.store.length === 1 && /play\.google/.test(got.store[0]) && !got.web : !got.sub && got.store.length === 1 && /apps\.apple/.test(got.store[0]) && got.copyPrimary && !got.web, 'phone alerts on ' + name + ': only that phone\'s steps (' + JSON.stringify(got) + ')');
    }
    await sp.evaluate(() => { delete navigator.userAgent; DP.render(); });
    await until(sp, () => !!document.querySelector('#net-ptest'));
  }
  await sp.click('#net-ptest');
  ok(await until(sp, () => /Sent/.test((document.querySelector('#net-pmsg2') || {}).textContent || '')) && pushed.some((m) => /^dp-/.test(m.topic) && /Test alert/.test(m.message) && /#\/app$/.test(m.click || '')), 'a test alert reaches the topic and opens the app (' + pushed.map((m) => m.click).join(' ') + ')');
  ok(await sp.evaluate(() => { const c = document.querySelector('#net-alerts'); return c && c.scrollWidth <= c.clientWidth + 1; }), 'the phone alerts card fits');
  await sp.fill('#net-pnew', '2468'); await sp.click('#net-pinf button[type=submit]');
  ok(await until(sp, () => /on/.test((document.querySelector('#net-mine') || {}).textContent || '') && !!document.querySelector('#net-pold')), 'PIN set');
  // ---- passkeys: SPG adds one with Chromium's virtual authenticator (the team's PIN is asked first), then a new device
  // that has the same passkey (a synced one: copied across here) signs in with it, no code or PIN
  {
    const cdp = await sp.context().newCDPSession(sp);
    await cdp.send('WebAuthn.enable');
    const va = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await go(sp, '#/app-net');
    ok(await until(sp, () => !!document.querySelector('#net-pkadd') && !document.querySelector('#net-pkpin').hidden && /None yet/.test(document.querySelector('#net-pks').textContent)), 'SPG sees the passkeys section (none yet; the team PIN asked for, as SPG has one)');
    await sp.click('#net-pkadd');
    ok(await until(sp, () => /PIN first/.test(document.querySelector('#net-pkmsg').textContent)), 'adding without the PIN: asked for it');
    await sp.fill('#net-pkp', '2468'); await sp.click('#net-pkadd');
    ok(await until(sp, () => document.querySelectorAll('#net-pks [data-pkdel]').length === 1, null, 10000), 'SPG adds a passkey on this device (' + await sp.evaluate(() => document.querySelector('#net-pks').textContent.slice(0, 160)) + ')');
    const creds = (await cdp.send('WebAuthn.getCredentials', { authenticatorId: va.authenticatorId })).credentials;
    ok(creds.length === 1 && creds[0].isResidentCredential && creds[0].rpId === 'localhost', 'the authenticator holds one passkey for localhost that can sign in by itself');
    // a second device of SPG's with the synced passkey
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx2.route('https://www.fantrax.com/**', (r) => r.abort());
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => errs.push('SPG phone: ' + e.message));
    p2.on('dialog', (d) => d.accept());
    await p2.goto(B + '/index.html#/app-net'); await p2.waitForFunction(() => window.DP && DP.FX && DP.pages && DP.pages['app-net'], null, { timeout: 30000 }); await sleep(800);
    const cdp2 = await ctx2.newCDPSession(p2);
    await cdp2.send('WebAuthn.enable');
    const va2 = await cdp2.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    ok(await until(p2, () => !!document.querySelector('#net-pk')), 'the join form offers "Sign in with a passkey"');
    await p2.click('#net-pk');
    ok(await until(p2, () => /⚠️ No passkey was used/.test(document.querySelector('#net-pkmsg2').textContent), null, 10000), 'a device without the passkey: says so beside the passkey button (not "Cancelled"), no sign-in (' + await p2.evaluate(() => document.querySelector('#net-pkmsg2').textContent) + ')');
    await cdp2.send('WebAuthn.addCredential', { authenticatorId: va2.authenticatorId, credential: Object.assign({}, creds[0], { signCount: creds[0].signCount }) });
    await p2.click('#net-pk');
    await p2.waitForLoadState('load'); await sleep(1500);
    ok(await live(p2), 'the device with the passkey signs in: live');
    ok(await p2.evaluate(() => DP.FX.me() === 'SPG' && !DP.FX.isCommish()), 'as SPG, without the code or the PIN');
    const sec = await cm.evaluate(async () => (await (await fetch('/api/security', { headers: { Authorization: 'Bearer ' + DP.FX.netCfg().token } })).json()).teams.SPG);
    ok(sec && sec.passkeys === 1, 'the commissioner\'s list counts SPG\'s passkey');
    await go(p2, '#/app-net');
    ok(await until(p2, () => /used/.test((document.querySelector('#net-pks') || {}).textContent || '')), 'SPG\'s list shows the passkey was just used');
    await p2.click('#net-pks [data-pkdel]');
    ok(await until(p2, () => /None yet/.test((document.querySelector('#net-pks') || {}).textContent || '')), 'SPG removes it');
    // the team's devices: the first one signs the phone out (a phone left somewhere)
    await go(sp, '#/app-net');
    ok(await until(sp, () => document.querySelectorAll('#net-devs li').length === 2 && document.querySelectorAll('#net-devs [data-devout]').length === 1 && /this one/.test(document.querySelector('#net-devs').textContent)), 'SPG\'s list of its devices: this one and the phone (' + await sp.evaluate(() => (document.querySelector('#net-devs') || {}).textContent.slice(0, 160)) + ')');
    await sp.click('#net-devs [data-devout]');
    ok(await until(sp, () => !!document.querySelector('#do-go') && /Lost or stolen/.test(document.querySelector('#modal-body').textContent) && !!document.querySelector('#do-top')), 'signing a device out asks first, with the lost-phone options (its passkeys, a new alerts topic)');
    await sp.click('#do-go');
    ok(await until(p2, () => DP.FX.net.status === 'signed out', null, 10000), 'signed out from the other device, the phone is signed out at once');
    await ctx2.close();
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: va.authenticatorId });
  }
  await go(cm, '#/app-net');
  ok(await until(cm, () => document.querySelectorAll('#net-sec [data-reissue]').length === 15 && document.querySelectorAll('#net-signins tbody tr').length > 3), 'the commissioner sees every team\'s access and the sign-in record');
  ok(await sp.evaluate(() => !document.querySelector('#net-sec') && !document.querySelector('#net-signins')), 'a manager does not');
  await cm.click('#net-sec [data-reissue="' + T3 + '"]'); await sleep(300); await cm.click('#ri-go');
  ok(await until(cm, () => /New code for/.test((document.querySelector('#net-newcode') || {}).textContent || '')), 'a new code for the third team');
  ok(await until(sp, () => (DP.FX.st().board || []).some((m) => /issued a new join code for/.test(m.t || m.txt || JSON.stringify(m)))), 'the board tells the league a team got a new join code (the code itself isn\'t posted)');
  await t3.reload(); await sleep(2500);
  ok(await until(t3, () => DP.FX.net.status === 'signed out', null, 10000), 'that team\'s device is signed out');
  const t3old = await t3.evaluate(async (c) => (await fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: c }) })).status, codes[names[T3]]);
  ok(t3old === 403, 'its old code no longer joins');
  // a move on the signed-out device: taken back at once, one "Not saved" message, no stale online count
  const so = await t3.evaluate(async () => {
    const FX = DP.FX, me = FX.me(), p = FX.roster(me).find((q) => FX.slot(q) === 'BN') || FX.roster(me)[0], b4 = FX.st().block[p.id];
    FX.st().block[p.id] = { d: new Date().toISOString() }; FX.save();
    await new Promise((r) => setTimeout(r, 400));
    return { back: JSON.stringify(FX.st().block[p.id]) === JSON.stringify(b4), toast: (document.querySelector('#fxtoast') || {}).textContent || '', chip: (document.querySelector('.fxnet-chip') || {}).textContent || '' };
  });
  ok(so.back && /Not saved: this device is signed out/.test(so.toast) && !/online/.test(so.chip), 'a move on a signed-out device is taken back with one message, and its chip shows no online count (' + so.toast.slice(0, 60) + ' / ' + so.chip + ')');

  // ---- eighth usability test: a manager's app shows no commissioner pages; the commissioner's own trade is flagged
  await go(sp, '#/app-league');
  const mm = await sp.evaluate(() => { DP.FX.openMenu(); const t = (document.querySelector('#modal-bg') || {}).textContent || ''; DP.ui.closeModal(); return { menu: t, tabs: (document.querySelector('#famtabs') || {}).textContent || '' }; });
  ok(!/Commissioner tools|Settings, review, waivers/.test(mm.menu) && /Rules lab/.test(mm.menu) && /Standings/.test(mm.tabs) && !/Commissioner/.test(mm.tabs), 'a manager\'s app menu and tabs leave out the commissioner pages (the Rules lab stays)');
  await go(cm, '#/app-league');
  const cmm = await cm.evaluate(() => { DP.FX.openMenu(); const t = (document.querySelector('#modal-bg') || {}).textContent || ''; DP.ui.closeModal(); return { menu: t, tabs: (document.querySelector('#famtabs') || {}).textContent || '' }; });
  ok(/Commissioner tools/.test(cmm.menu) && /Commissioner/.test(cmm.tabs), 'the commissioner\'s menu and tabs have them');
  if (await cm.evaluate((id) => (DP.FX.st().trades.find((x) => x.id === id) || {}).status === 'review', tid)) {
    await go(cm, '#/app-commish');
    ok(/Your own team is in this trade/.test(await cm.evaluate(() => document.querySelector('#main').textContent)), 'the review list tells the commissioner when their own team is in a trade');
  }

  // backups: the commissioner downloads a copy of the league and starts the league over from it
  await go(cm, '#/app-net');
  ok(await until(cm, () => /Last backup on the server/.test((document.querySelector('#net-bk') || {}).textContent || '')), 'the commissioner sees the server\'s last backup');
  // going back to an earlier copy (restore drill, 2026-12-13): the commissioner picks one of the server's backups and
  // types the setup key; every open app takes the restored league by itself and nobody is signed out
  {
    const vSp = await sp.evaluate(() => DP.FX.net.v);
    ok(await sp.evaluate(() => !document.querySelector('#net-rb')), 'a manager has no "go back" list');
    await cm.evaluate(() => { document.querySelector('#net-rb').open = true; });
    ok(await until(cm, () => document.querySelectorAll('#net-rbf input[name=net-rbp]').length > 0), 'the commissioner sees the server\'s backups to go back to');
    await cm.evaluate(() => { const r = document.querySelectorAll('#net-rbf input[name=net-rbp]'); r[r.length - 1].checked = true; });   // the oldest: the setup
    await cm.click('#net-rbf button[type=submit]');
    ok(await until(cm, () => /Type the setup key/.test(document.querySelector('#net-rbm').textContent)), 'without the setup key: asked for it');
    await cm.fill('#net-rbk', 'not-the-key'); await cm.click('#net-rbf button[type=submit]');
    ok(await until(cm, () => /Go back to the copy from/.test((document.querySelector('.modal') || {}).textContent || '') && /undone for everyone/.test(document.querySelector('.modal').textContent)), 'a confirmation says what going back undoes');
    await cm.click('#fxq-go');
    ok(await until(cm, () => /wrong setup key/.test(document.querySelector('#net-rbm').textContent)), 'a wrong setup key is refused');
    await cm.fill('#net-rbk', key); await cm.click('#net-rbf button[type=submit]');
    ok(await until(cm, () => !!document.querySelector('#fxq-go')), 'confirm again');
    await cm.click('#fxq-go');
    ok(await until(sp, (v) => DP.FX.net.v > v && DP.FX.net.status === 'live' && /took the league back to an earlier copy \(version 1/.test(((DP.FX.st().board || []).slice(-1)[0] || {}).t || ''), vSp, 15000), 'SPG\'s open app takes the restored league by itself (no reload, still signed in)');
    ok(await until(cm, () => DP.FX.net.status === 'live' && /took the league back/.test(((DP.FX.st().board || []).slice(-1)[0] || {}).t || '')), 'so does the commissioner\'s');
    await go(cm, '#/app-net');
    await cm.evaluate(() => { document.querySelector('#net-rb').open = true; });
    ok(await until(cm, () => /Last restore: .*back to version 1/.test((document.querySelector('#net-rbl') || {}).textContent || '') && /just before a restore/.test(document.querySelector('#net-rbl').textContent)), 'the list says when the last restore was and keeps the league from before it');
    ok(await until(cm, () => /league restored.*back to version 1/.test((document.querySelector('#net-signins') || {}).textContent || '')), 'the sign-in record has the restore');
  }
  // the nightly data build's feed key: made on this page, shown once, and it reads the feed
  ok(await until(cm, () => /Make a feed key/.test((document.querySelector('#net-feed') || {}).textContent || '')), 'the commissioner sees the nightly data build card (no feed key yet)');
  await cm.click('#net-fnew');
  ok(await until(cm, () => !!document.querySelector('#net-feed .callout code')), 'making a feed key shows it once, with where it goes');
  const fkey = await cm.evaluate(() => document.querySelector('#net-feed .callout code').textContent);
  const fread = await cm.evaluate(async (k) => { const r = await fetch('/api/feed', { headers: { Authorization: 'Bearer ' + k } }); const j = await r.json(); return [r.status, j.source, Object.keys(j.rosters || {}).length]; }, fkey);
  ok(fread[0] === 200 && fread[1] === 'league-server' && fread[2] > 300, 'the key reads the feed (' + fread.join(', ') + ')');
  ok(await sp.evaluate(() => !document.querySelector('#net-feed')), 'a manager has no feed card');
  await go(cm, '#/app-net');
  ok(await until(cm, () => /made .*not read yet|last read/.test((document.querySelector('#net-feed') || {}).textContent || '') && !document.querySelector('#net-feed .callout code')), 'back on the page the key is on but not shown again');
  const [dlf] = await Promise.all([cm.waitForEvent('download', { timeout: 15000 }), cm.click('#net-dl')]);
  const saved = path.join(DIR, 'saved-copy.json'); await dlf.saveAs(saved);
  const copy = JSON.parse(fs.readFileSync(saved, 'utf8'));
  ok(copy.kind === 'dynasty-puck-league' && copy.v > 5 && copy.doc && copy.doc.slot && /^dynasty-puck-league-v\d+-\d{4}-\d\d-\d\d\.json$/.test(dlf.suggestedFilename()), 'the download is the league (' + dlf.suggestedFilename() + ')');
  const nTrades = (copy.doc.trades || []).length, nPosts = (copy.doc.board || []).length;
  await cm.evaluate(() => { document.querySelector('#net-over').closest('details').open = true; });
  const junk = path.join(DIR, 'not-a-league.json'); fs.writeFileSync(junk, '{"hello": 1}');
  await cm.fill('#net-okey', key); await cm.check('input[name=net-ofrom][value=file]'); await cm.setInputFiles('#net-ofile', junk);
  await cm.click('#net-over button[type=submit]');
  ok(await until(cm, () => /isn't a saved copy of the league/.test(document.querySelector('#net-omsg').textContent)), 'a file that isn\'t a league is refused');
  await cm.setInputFiles('#net-ofile', saved);
  await cm.click('#net-over button[type=submit]');
  // the server signs every device out; this one signs itself back in with the new commissioner code and keeps the
  // new codes on the page until the commissioner hides them (eleventh usability test: they used to vanish)
  ok(await until(cm, () => !!document.querySelector('#net-newcodes code') && DP.FX.net.status !== 'signed out', null, 20000), 'started over from the downloaded copy: signed back in, the new codes on the page');
  ok(await cm.evaluate(() => !/signed out/i.test((document.querySelector('.netbar, #net-status') || {}).textContent || '') && DP.FX.net.commish), 'the commissioner\'s device is the commissioner again, not signed out');
  const after = await cm.evaluate(async (k) => { const s = await (await fetch('/api/status')).json(); return s; }, key);
  const jn = await cm.evaluate(async (c) => (await (await fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: c }) })).json()).token, await cm.evaluate(() => document.querySelector('#net-newcodes code').textContent));
  const rest = await cm.evaluate(async (t) => (await (await fetch('/api/doc', { headers: { Authorization: 'Bearer ' + t } })).json()).doc, jn);
  ok(after.v === 1 && rest && rest.trades.length === nTrades && rest.board.length === nPosts + 1 && /restored/.test(rest.board[rest.board.length - 1].t), 'the restored league has the copy\'s trades and posts, plus a note that it was restored (' + (rest && rest.trades.length) + '/' + nTrades + ')');

  // the server re-checks every manager's change against the rules (tools/app-server/guard.js): nothing the app did
  // here may have been refused (the settings change above is refused before the rule check)
  let refusedL = []; try { refusedL = fs.readFileSync(path.join(DIR, 'signins.jsonl'), 'utf8').split('\n').filter((l) => /change refused/.test(l)); } catch (e) { /* none */ }
  ok(!refusedL.length, 'no ordinary move refused by the server\'s rule check' + (refusedL.length ? ': ' + refusedL.slice(0, 3).join(' / ') : ''));
  // a new machine (restore drill): a fresh server, set up on its page from the old server's newest backup file (what
  // --backup-cmd copies off the machine). It used to be refused as "not a downloaded copy of the league".
  {
    const bkDir = path.join(DIR, 'backups'), newest = fs.readdirSync(bkDir).filter((f) => /^league-v\d+-.*\.json$/.test(f) && !/before-restore/.test(f)).map((f) => ({ f, t: fs.statSync(path.join(bkDir, f)).mtimeMs })).sort((a, b) => b.t - a.t)[0].f;
    const bkCopy = JSON.parse(fs.readFileSync(path.join(bkDir, newest), 'utf8'));
    const DIR2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-league-new-')), P2 = PORT + 5;
    const srv2 = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(P2), '--dir', DIR2, '--root', ROOT], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out2 = ''; srv2.stdout.on('data', (d) => { out2 += d; });
    for (let i = 0; i < 60 && !/setup key: (\S+)/.test(out2); i++) await sleep(100);
    const key2 = (out2.match(/setup key: (\S+)/) || [])[1];
    const ctx2 = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx2.route('https://www.fantrax.com/**', (r) => r.abort());
    const np = await ctx2.newPage(); np.on('pageerror', (e) => errs.push('new machine: ' + e.message)); np.on('dialog', (d) => d.accept());
    await np.goto('http://localhost:' + P2 + '/index.html#/app-net'); await np.waitForFunction(() => window.DP && DP.FX && DP.pages && DP.pages['app-net'], null, { timeout: 30000 }); await sleep(800);
    await np.fill('#net-key', key2); await np.selectOption('#net-cm', 'ROO');
    await np.check('input[name=net-from][value=file]'); await np.click('#net-setup button[type=submit]');
    ok(await until(np, () => /Choose the saved copy first/.test(document.querySelector('#net-smsg').textContent)), 'a new server: "a saved copy" asks for the file');
    await np.setInputFiles('#net-sfile', path.join(bkDir, newest)); await np.click('#net-setup button[type=submit]');
    ok(await until(np, () => !!document.querySelector('#net-codes code'), null, 15000), 'a new server set up from the old server\'s backup file (' + newest + '): codes for every team');
    const nd = await np.evaluate(async (c) => { const j = await (await fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: c }) })).json(); return (await (await fetch('/api/doc', { headers: { Authorization: 'Bearer ' + j.token } })).json()).doc; }, await np.evaluate(() => document.querySelector('#net-codes tbody tr td:nth-child(2)').textContent.trim()));
    ok(nd && (nd.trades || []).length === (bkCopy.doc.trades || []).length && nd.board.length === (bkCopy.doc.board || []).length + 1 && /restored from the commissioner's saved copy/.test(nd.board[nd.board.length - 1].t), 'it holds the backup\'s league, with a note that it was restored');
    await ctx2.close(); srv2.kill('SIGTERM');
    try { fs.rmSync(DIR2, { recursive: true, force: true }); } catch (e) { /* temp */ }
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' / ') : ''));
  console.log(n - fails + '/' + n + ' checks passed');
  await browser.close(); srv.kill('SIGTERM');
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* temp */ }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
