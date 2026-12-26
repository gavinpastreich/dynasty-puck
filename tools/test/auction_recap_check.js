// node tools/test/auction_recap_check.js   (needs Playwright; PORT=8871 by default; SHOTS_DIR=<folder> keeps the pictures)
// "How it went" (Results' second button) and the check before the new contract sheet. About a minute.
// 1. A short auction on a server: max bids, an undone bid, a sale corrected, one given back, a player taken down, one entered by
//    the commissioner, a hometown discount, a pause. Every number on the page is counted again here from the server's own
//    record, with none of the page's code. A manager, the view-only link and the commissioner see the same cards.
// 2. Nothing private: a winner's max, a max on a player nobody nominated and a queue are on no card, picture or copied text.
// 3. Every picture comes out in size and says only what its card says; the texts copy with a link.
// 4. The clocks: auctions played through on a made-up clock, with nights, pauses and both kinds of extension: the bids in the
//    last ten seconds and the time on the clock against the rules engine's own clocks at that moment.
// 5. The example, signed out. 6. The new sheet's check says what is wrong (check_auction_roundtrip.js builds the site from the file).
// 7. The end: the auction in a few lines in the chat; the record for the site has every bid and nothing private, and a site built
//    with it shows the same cards with no server.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-recap-'));
const A = require(path.join(REPO, 'assets/js/auction-core.js')), { JUNK } = require('./page_kit');
const SHOTS = process.env.SHOTS_DIR || '', DIR = path.join(SP, 'data'); fs.mkdirSync(DIR); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const PORT = +process.env.PORT || 8871, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null; const T0 = Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m, more) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900))); } };
const fm = (c) => '$' + (c / 100).toFixed(c % 10 ? 2 : 1) + 'M', add = (L, f) => L.reduce((s, x) => s + f(x), 0), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), pos = (p) => (/^G/.test(p) ? 'G' : /^D/.test(p) ? 'D' : 'F');
(async () => {
  // ------------------------------------------------------------------ the auction
  proc = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--no-alerts', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [];
  const mk = async (name, o, theme) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 });
    if (theme) await ctx.addInitScript((t) => localStorage.setItem('dp_theme', JSON.stringify(t)), theme);
    const pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    await pg.route(/live-data/, (q) => q.abort());   // (today's real trades: they reached one page before the auction was set up and another after it, and the two didn't add up)
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message)); onAsk(pg, (d) => d.accept()); return pg;
  };
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 9000 }).then(() => true, () => false);
  const api = async (p, body, token) => (await fetch(URL0 + p, { method: body ? 'POST' : 'GET', headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}), body: body && JSON.stringify(body) })).json();
  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = Object.fromEntries(await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]))); await cm.click('text=Done');
  const ct = (await api('/api/login', { team: '*commish*', password: 'commish-pass-1' })).token, tok = {}, cmd = async (a) => { const r = await api('/api/act', { a }, ct); if (!r.ok) ok(false, 'commissioner ' + a.type, r.err); return r; };
  const st0 = (await api('/api/state', null, ct)).view, pool0 = (await api('/api/pool', null, ct)).pool;
  await go(cm, 'auction-recap', '#arc .callout'); ok(/hasn't opened/.test(await cm.innerText('#arc')), 'before it opens the page says there is nothing yet');
  await cmd({ type: 'cm.settings', patch: { openSecs: 10, extSecs: 3, nomPerTeam: 6, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } });
  await cmd({ type: 'cm.start', force: true });
  const v1 = (await api('/api/state', null, ct)).view, rich = v1.teams.filter((x) => x.money > 2500 && x.spotsLeft >= 5).map((x) => x.t), PV = require('./auction_bots').prices(), pool = Object.values((await api('/api/pool', null, ct)).pool).sort((a, b) => (PV[b.id] || 0) - (PV[a.id] || 0));
  const own = pool.find((p) => p.htd && rich.includes(p.htd)), E = own.htd, [B, C, D, G] = rich.filter((t) => t !== E), name = (t) => v1.teams.find((x) => x.t === t).name;
  const P = [...pool.filter((p) => pos(p.pos) === 'G' && !p.htd).slice(0, 1), ...pool.filter((p) => pos(p.pos) === 'D' && !p.htd).slice(0, 2), ...pool.filter((p) => pos(p.pos) === 'F' && !p.htd).slice(0, 9)];
  for (const t of [B, C, D, E, G]) tok[t] = (await api('/api/login', { team: t, password: pws[name(t)] })).token;
  const act = async (t, a) => { const r = await api('/api/act', { a }, tok[t]); if (!r.ok) ok(false, `${a.type} by ${t}`, r.err); return r; }, lot = async (p) => (await api('/api/state', null, ct)).view.lots.find((l) => l.pid === p.id).id;
  const nom = (t, p, max) => act(t, { type: 'nominate', pid: p.id, amt: 100, max }), max = (t, p, amt) => act(t, { type: 'max', pid: p.id, amt }), bid = async (t, p, amt) => act(t, { type: 'bid', lot: await lot(p), amt });
  await max(B, P[10], 666); await act(C, { type: 'queue', items: [{ pid: P[11].id }], on: '' });   // private, on players nobody puts up
  await nom(B, P[0]); await max(C, P[0], 311); await max(D, P[0], 523); await max(B, P[0], 777); await bid(G, P[0], 550);        // B wins under its own max
  await nom(C, P[1]); await bid(D, P[1], 150); await bid(G, P[1], 200); await cmd({ type: 'cm.undo', lot: await lot(P[1]) }); await bid(G, P[1], 170);
  await nom(D, P[2]);
  await nom(G, P[3]); for (const [t, a] of [[B, 120], [C, 140], [B, 160], [C, 180], [B, 210], [C, 230], [D, 260], [C, 280], [B, 300], [C, 320], [D, 350], [C, 380], [B, 400]]) await bid(t, P[3], a);
  await nom(E, own); await bid(C, own, 240); await bid(E, own, 300);
  await nom(B, P[4]); await cmd({ type: 'cm.void', lot: await lot(P[4]) }); await nom(D, P[5]); await cmd({ type: 'cm.assign', pid: P[6].id, team: D, amt: 250 });
  await nom(C, P[7]); await max(D, P[7], 333);
  for (let i = 0; i < 100 && (await api('/api/state', null, ct)).view.lots.length; i++) await sleep(250);
  const done = async (p) => (await api('/api/state', null, ct)).view.done.filter((d) => d.pid === p.id && !d.ret).pop().id;
  await cmd({ type: 'cm.unsell', lot: await done(P[5]) }); await cmd({ type: 'cm.fixsale', lot: await done(P[3]), amt: 410 }); await cmd({ type: 'cm.fixsale', lot: await done(P[3]), amt: 420 });
  await nom(C, P[8], 444); await cmd({ type: 'cm.pause', why: 'a break' });
  console.log(`-- played in ${((Date.now() - T0) / 1000).toFixed(0)} s`);

  // ------------------------------------------------------------------ the same numbers, counted here from the server's record
  const count = async () => {
    const v = (await api('/api/state', null, ct)).view, log = (await api('/api/log?after=0', null, ct)).log, pl = (await api('/api/pool', null, ct)).pool, BK = ['open', 'bid', 'auto', 'cm'], X = { v, log };
    X.S = v.done.filter((d) => !d.ret && !d.void).map((d) => {
      let id = d.id; for (;;) { const s = log.find((e) => e.k === 'sold' && e.l === id && e.cm && /^corrected/.test(e.x || '')); if (!s) break; id = log.filter((e) => e.k === 'unsold' && e.fix && e.p === d.pid && e.s < s.s).pop().l; }
      return Object.assign({}, d, { n: pl[d.pid].n, pos: pos(pl[d.pid].pos), v: pl[d.pid].v || 0, b: log.filter((e) => e.l === id && BK.includes(e.k) && !e.u) });
    });
    X.up = v.lots.map((l) => ({ by: null, nomBy: l.nomBy, b: log.filter((e) => e.l === l.id && BK.includes(e.k) && !e.u) }));
    X.on = X.S.concat(X.up).filter((x) => x.b.length); X.bids = add(X.on, (x) => x.b.length);
    X.T = {}; v.teams.forEach((t) => {
      const w = X.S.filter((d) => d.by === t.t), lead = v.lots.filter((l) => l.by === t.t), pay = add(w, (d) => d.pay);
      X.T[t.t] = { w, pay, years: add(w, (d) => d.term), left: t.budget - pay - add(lead, (l) => (pl[l.pid].htd === t.t ? Math.max(v.settings.minSalary, Math.round(l.bid * (100 - v.settings.htdPct) / 100)) : l.bid)), spots: t.spots - w.length - lead.length, bids: add(X.on, (x) => x.b.filter((e) => e.t === t.t).length), on: X.on.filter((x) => x.b.some((e) => e.t === t.t)).length,
        second: X.S.filter((d) => { const o = d.b.filter((e) => e.t !== d.by).sort((a, b) => b.a - a.a)[0]; return o && o.t === t.t; }).length };
    }); return X;
  };
  const card = (pg, id) => pg.evaluate((i) => { const e = document.getElementById('arc-' + i); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, id);
  const tiles = (pg, id) => pg.evaluate((i) => Object.fromEntries([...document.querySelectorAll('#arc-' + i + ' .stat')].map((s) => [s.querySelector('.l').textContent, s.querySelector('.v').textContent])), id);
  const rowsOf = (pg, id) => pg.evaluate((i) => [...document.querySelectorAll('#arc-' + i + ' li')].map((s) => s.innerText.replace(/\s+/g, ' ')), id);
  const check = async (pg, who, X) => {
    const n = X.S.length, pay = add(X.S, (d) => d.pay), t = await tiles(pg, 'sum'), txt = await card(pg, 'sum'), top = X.S.slice().sort((a, b) => b.bid - a.bid)[0], bad = [], want = (c, m) => { if (!c) bad.push(m); };
    want(+t['Players sold'] === n && t['In salary handed out'] === fm(pay) && +t['Contract years'] === add(X.S, (d) => d.term) && t['Average salary'] === fm(Math.round(pay / n)) && t['Teams that bought somebody'] === new Set(X.S.map((d) => d.by)).size + ' of ' + X.v.teams.length, 'the totals ' + JSON.stringify(t));
    want(+t[X.up.length ? `Bids, with ${X.up.length} still up` : 'Bids'] === X.bids, 'bids ' + X.bids + ' ' + JSON.stringify(t)); want(txt.includes(`${top.n}, ${fm(top.bid)}`), 'highest bid');
    const kept = X.v.calls.filter((c) => c.pick > 0); want(txt.includes(`${kept.length} players kept for ${fm(add(kept, (c) => c.a))}`), 'kept');
    const f = X.S.filter((d) => d.b.length >= 4).sort((a, b) => b.b.length - a.b.length || b.bid - a.bid)[0], ft = await card(pg, 'fight'), ld = await pg.evaluate(() => [...document.querySelectorAll('#arc-fight li:has(> b.num)')].map((x) => x.querySelector('b.num').textContent)), all = f.b.map((e) => fm(e.a));
    want(ft.includes(f.n) && ft.includes(`${f.b.length} bids from ${new Set(f.b.map((e) => e.t)).size} teams`), 'the fight ' + f.n + ' ' + ft.slice(0, 200)); want(same(ld, all.length > 11 ? [all[0], ...all.slice(-9)] : all), 'its bidding ' + ld);
    want(!f.cm || ft.includes('Corrected by the commissioner afterwards: ' + name(f.by) + ', ' + fm(f.bid)), 'its correction');
    // HQ's estimates beside the prices: not before it's over, and then right
    if (X.v.status !== 'done') want(!(await card(pg, 'est')) && !/estimate/i.test(await pg.innerText('#arc')), 'no estimate while it runs');
    else {
      const est = X.S.filter((d) => d.v && (d.b.length || !d.cm)), et = await tiles(pg, 'est'), er = await rowsOf(pg, 'est'), dif = (d) => d.bid - d.v, lo = est.filter((d) => dif(d) < 0).sort((a, b) => dif(a) - dif(b)).slice(0, 3), hi = est.filter((d) => dif(d) > 0).sort((a, b) => dif(b) - dif(a)).slice(0, 3);
      want(et['Winning bids'] === fm(add(est, (d) => d.bid)) && et['HQ\'s estimates for them'] === fm(add(est, (d) => d.v)), 'estimates ' + JSON.stringify(et));
      want(er.length === lo.length + hi.length && lo.concat(hi).every((d, i) => er[i].includes(d.n) && er[i].includes(fm(d.v)) && er[i].includes(`${fm(Math.abs(dif(d)))} ${dif(d) < 0 ? 'under' : 'over'}`)), 'under and over ' + er.join(' / '));
      want(/not a fact/.test(await card(pg, 'est')), 'it says an estimate is a guess');
    }
    const pr = await rowsOf(pg, 'pos'); ['F', 'D', 'G'].forEach((k, i) => { const L = X.S.filter((d) => d.pos === k); want(!L.length ? /Nobody sold/.test(pr[i]) : pr[i].includes(`${fm(add(L, (d) => d.pay))} for ${L.length} player`), 'position ' + k + ' ' + pr[i]); });
    const bt = await card(pg, 'bid'), mb = Math.max(...Object.values(X.T).map((x) => x.bids)), ms = Math.max(...Object.values(X.T).map((x) => x.second)), mt = Object.keys(X.T).filter((k) => X.T[k].bids === mb);
    want(mt.some((k) => bt.includes(`${name(k)}, ${mb} On ${X.T[k].on} players. Won ${X.T[k].w.length}`)), 'most bids ' + mb + ' ' + bt.slice(0, 160)); want(ms < 2 || Object.keys(X.T).some((k) => X.T[k].second === ms && bt.includes(`${name(k)}, ${ms} times`)), 'second most often ' + ms);
    const hd = X.S.filter((d) => d.pay !== d.bid), ht = Object.values(await tiles(pg, 'home')); want(same(ht, [String(hd.length), fm(add(hd, (d) => d.bid - d.pay))]), 'discounts ' + ht);
    const ar = await rowsOf(pg, 'all'); want(ar.length === X.v.teams.length && X.v.teams.every((x) => { const y = X.T[x.t], r = ar.find((q) => q.toLowerCase().includes(x.name.toLowerCase())); return r && (y.w.length ? r.includes(`${y.w.length} player${y.w.length > 1 ? 's' : ''} for ${fm(y.pay)}, ${y.years} contract year`) : /No players/.test(r)) && r.includes(`${(y.left < 0 ? '-' : '') + fm(Math.abs(y.left))} and ${y.spots} open spot`); }), 'team by team ' + ar.join(' / '));
    for (const k of [B, D, E]) {
      await pg.selectOption('#arc-t', k); const y = X.T[k], tt = await tiles(pg, 'team'), tx = await card(pg, 'team');
      want(Object.values(tt)[0] === String(y.w.length) && tt[`In salary, for ${y.years} contract year${y.years === 1 ? '' : 's'}`] === fm(y.pay) && Object.values(tt)[2] === fm(y.left) && Object.values(tt)[3] === String(y.spots), 'the card of ' + k + ' ' + JSON.stringify(tt));
      want(y.w.every((d) => tx.includes(`${d.n}, ${fm(d.pay)}`) && (d.pay === d.bid || tx.includes(`Won at ${fm(d.bid)}, hometown discount`))), 'the players of ' + k);
    }
    ok(!bad.length, `${who}: every card agrees with the server's record (${n} sold, ${X.bids} bids)`, bad.join('\n      '));
  };

  // ------------------------------------------------------------------ during the pause, on the view-only link and as a manager
  const secret = (s) => ['$7.77M', '$6.66M', '$4.44M', P[10].n, P[11].n].filter((x) => s.includes(x)), whole = (pg) => pg.evaluate(() => document.querySelector('#main').innerText);
  const wk = (await api('/api/watch-link', {}, ct)).key, tv = await mk('view-only', phone, 'light'); await tv.goto(`${URL0}/#/auction-setup?server=${encodeURIComponent(URL0)}&watch=${wk}`); await tv.waitForFunction(() => window.DP && DP.AU && DP.AU.live === 'live' && DP.AU.v);
  const mg = await mk('manager', phone); await mg.goto(URL0 + '/#/auction-setup'); await mg.waitForSelector('#aur-lt'); await mg.selectOption('#aur-lt', B); await mg.fill('#aur-lp', pws[name(B)]); await mg.click('#aur-lf2 button'); await mg.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v.my);
  for (const pg of [tv, mg, cm]) await go(pg, 'auction-recap', '#arc-all');
  const X1 = await count(); ok(X1.S.length === 7 && X1.up.length === 1 && X1.S.some((d) => d.cm && d.b.length) && X1.S.some((d) => d.cm && !d.b.length), 'the auction has what it should: a corrected sale, an entered one, one player up');
  await check(tv, 'view-only, in the pause', X1); ok(/so far, during the pause/.test(await card(tv, 'sum')), 'it says it is the auction so far, during the pause');
  await mg.selectOption('#arc-t', B); await tv.selectOption('#arc-t', B);
  const plainText = (pg) => pg.evaluate(() => document.querySelector('#arc').innerText); ok(await plainText(mg) === await plainText(tv), 'a manager sees the same cards as the view-only link');
  ok(await mg.evaluate(() => document.querySelectorAll('#arc .mine-li').length) > 0, 'with that manager\'s own team marked');
  ok(!secret(await whole(tv)).length && !secret(await whole(mg)).length, 'no private max or queue on the page, the manager\'s own included', secret(await whole(tv) + await whole(mg)));
  ok(!JUNK.test(await whole(tv)), 'no stray values in the text');
  const over = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok(await over(tv) <= 1 && await over(cm) <= 1, 'nothing off the side on a phone or a computer');
  await tv.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); const off = () => tv.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > W + 0.5 && r.right < document.documentElement.scrollWidth + 1; }).slice(0, 8).map((e) => [e.tagName + '.' + e.className, Math.round(e.getBoundingClientRect().right - W), (e.innerText || '').slice(0, 50)]); });
  ok(await over(tv) <= 1, 'nor with the text at 200%', JSON.stringify([await over(tv), await off()]));
  if (process.env.WIDER) for (const l of ['.02em', '.05em', '.1em']) { await tv.evaluate((x) => { document.body.style.letterSpacing = x; }, l); console.log(l, await over(tv), JSON.stringify(await off())); } await tv.evaluate(() => { document.documentElement.style.fontSize = ''; });
  if (SHOTS) for (const [n, p] of [['phone-light', tv], ['phone-dark', mg]]) await p.screenshot({ path: path.join(SHOTS, `recap-${n}.png`), fullPage: true });

  // ------------------------------------------------------------------ pictures and texts
  const pics = [];
  for (const id of await mg.$$eval('[data-arc]', (b) => b.map((x) => x.dataset.arc))) {
    await mg.click(`[data-arc=${id}]`); await mg.waitForFunction(() => { const i = document.querySelector('#modal-body img'); return i && i.complete && i.naturalWidth; });
    const p = await mg.evaluate((i) => { const AR = DP.AU.recap, F = AR.facts(DP.AU.state(), DP.AU.log), c = i === 'team' ? AR.team(F, document.querySelector('#arc-t').value) : AR.card[i](F), im = document.querySelector('#modal-body img'), pg = (document.getElementById('arc-' + i).innerText + ' ' + [...document.querySelector('#arc-t').selectedOptions].map((o) => o.text)).replace(/\s+/g, ' ').toLowerCase();
      const words = AR.picture(F, c).rows.flatMap((r) => (r.list ? r.list.flat().map((x) => (typeof x === 'number' ? DP.U.fmt(x) : x)) : [r.top, r.text, r.sub, r.right]).filter(Boolean)).concat(c.title); return { w: im.naturalWidth, h: im.naturalHeight, src: im.src, name: document.querySelector('#modal-body a[download]').download, off: words.filter((x) => !pg.includes(String(x).replace(/\s+/g, ' ').trim().toLowerCase())) }; }, id);
    await mg.evaluate(() => navigator.clipboard.writeText('')); await mg.click('#sh-text'); await mg.waitForFunction(() => navigator.clipboard.readText().then((t) => !!t)); const t = await mg.evaluate(() => navigator.clipboard.readText());
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, `recap-pic-${id}.png`), Buffer.from(p.src.split(',')[1], 'base64'));
    const bad = [p.w === 1080 && p.h > 400 && p.h < 4200 ? '' : `size ${p.w}x${p.h}`, p.off.length ? 'not on the card: ' + p.off.slice(0, 3) : '', /^[a-z0-9-]+\.png$/.test(p.name) ? '' : p.name, t.split('\n').length >= 4 && /auction-recap/.test(t) && !JUNK.test(t) ? '' : 'text: ' + t, secret(t).join()].filter(Boolean);
    pics.push([id, p.h]); if (bad.length) ok(false, 'the picture of ' + id, bad.join('; ')); await mg.evaluate(() => DP.ui.closeModal(true)); await mg.waitForFunction(() => !document.querySelector('#modal-bg.open'));
  }
  ok(pics.length === 7, `${pics.length} pictures, 1080 wide, saying only what the cards say, each as text too (${pics.map((x) => x.join(' ')).join(', ')})`);
  await mg.evaluate(() => navigator.clipboard.writeText('')); await mg.click('[data-arx=brief]'); await mg.waitForFunction(() => navigator.clipboard.readText().then((t) => !!t)); const br = await mg.evaluate(() => navigator.clipboard.readText());
  ok(br.split('\n').length <= 10 && br.includes(`${X1.S.length} players sold for ${fm(add(X1.S, (d) => d.pay))}, ${X1.bids} bids`) && /auction-recap$/.test(br) && !secret(br).length && !JUNK.test(br), 'the short version copies in ' + br.split('\n').length + ' lines', br);
  await tv.focus('[data-arc=fight]'); await tv.keyboard.press('Enter'); await tv.waitForSelector('#modal-body img'); await tv.keyboard.press('Escape'); ok(await until(tv, () => !document.querySelector('#modal-bg.open') && document.activeElement.dataset.arc === 'fight'), 'by keyboard: a card opens as a picture and Escape comes back to its button');

  // ------------------------------------------------------------------ it keeps up, and the commissioner's sheet
  const warns = async () => { await go(cm, 'auction-results', '[data-nsheet=check]'); await cm.click('[data-nsheet=check]'); await cm.waitForSelector('#aur-nsl'); const w = await cm.$$eval('#aur-nsl li.warn', (l) => l.map((x) => x.innerText)); await cm.evaluate(() => DP.ui.closeModal(true)); return w; };
  const w1 = await warns(); ok(w1.some((w) => /still open, with 1 player up/.test(w)) && !w1.some((w) => /the sheet leaves/.test(w)), 'the new sheet\'s check says the auction is still open, and a bid that leads isn\'t taken for a difference', w1);
  await go(tv, 'auction-results', '#aur-rs .card'); ok(!(await tv.$('[data-nsheet]')), 'the new sheet is the commissioner\'s: not on the view-only link'); await go(tv, 'auction-recap', '#arc-all');
  await cmd({ type: 'cm.resume' }); await cmd({ type: 'cm.void', lot: await lot(P[8]) }); await cmd({ type: 'cm.fixsale', lot: await done(P[1]), team: C, amt: 190 }); await cmd({ type: 'cm.end' });
  ok(await until(tv, () => /· final/.test(document.querySelector('#arc-sum').innerText)), 'the open page turns to the final numbers by itself'); ok(await until(tv, () => !!document.querySelector('[data-arc=est]')), 'and the estimates, which it is only given now, follow'); await check(tv, 'final, after another correction', await count());
  // ------------------------------------------------------------------ the end: a few lines in the chat, and the record for the site
  const XF = await count(), last = XF.log[XF.log.length - 1], big = XF.S.slice().sort((a, b) => b.bid - a.bid), rich1 = Object.keys(XF.T).sort((a, b) => XF.T[b].pay - XF.T[a].pay)[0];
  ok(last.k === 'note' && last.x.includes(`${XF.S.length} players sold for ${fm(add(XF.S, (d) => d.pay))} a year`) && big.slice(0, 3).every((d) => last.x.includes(`${d.n} ${fm(d.bid)} (${name(d.by)})`)) && last.x.includes(`Spent the most: ${name(rich1)}, ${fm(XF.T[rich1].pay)} on ${XF.T[rich1].w.length} player`) && last.x.length < 500 && !secret(last.x).length, 'the chat ends with the auction in a few lines', last.x);
  await act(B, { type: 'chat', text: 'zz a private joke' }); await until(cm, () => DP.AU.log.some((e) => e.k === 'chat'));
  await go(cm, 'auction-results', '[data-arec=get]'); const [dl] = await Promise.all([cm.waitForEvent('download'), cm.click('[data-arec=get]')]), RAWF = path.join(SP, 'raw'), OUTF = path.join(SP, 'site'); fs.mkdirSync(RAWF); const rf = path.join(RAWF, dl.suggestedFilename()); await dl.saveAs(rf);
  const rec = fs.readFileSync(rf, 'utf8'), rj = JSON.parse(rec); ok(dl.suggestedFilename() === 'auction-' + A.year(XF.v) + '.json' && rj.log.filter((e) => ['open', 'bid', 'auto', 'cm'].includes(e.k)).length === XF.log.filter((e) => ['open', 'bid', 'auto', 'cm'].includes(e.k)).length && rj.log.every((e) => e.k !== 'chat' && e.k !== 'note'), `the record has every bid (${Math.round(rec.length / 1024)} KB) and no chat`, dl.suggestedFilename());
  ok(!/zz a private joke|maxes|"my"|"nq"|"me":|"token"|"sid"|password|reports/i.test(rec) && ![P[10].id, P[11].id].some((x) => Object.keys(rj.pool).includes(x)) && !/"a":(777|666|444)\b/.test(rec), 'no max bids, queues, sign-ins or messages in it');
  ok(!(await tv.$('[data-arec]')), 'it is the commissioner\'s to download');
  fs.writeFileSync(path.join(RAWF, 'notes.json'), '{"a":1}'); fs.writeFileSync(path.join(RAWF, 'half.json'), '{"kind":');
  const py = require('child_process').spawnSync('python3', ['-c', 'import sys,json; sys.path.insert(0, sys.argv[1]); import build_data as b; print(json.dumps(b.auction_records(sys.argv[2], sys.argv[3])))', path.join(REPO, 'tools'), RAWF, OUTF], { encoding: 'utf8' }), say = py.stdout.trim().split('\n'), list = JSON.parse(say.pop() || 'null');
  ok(list && list.length === 1 && String(list[0].y) === A.year(XF.v) && list[0].n === XF.S.length && list[0].a === add(XF.S, (d) => d.pay) && say.filter((l) => /left out/.test(l)).length === 2, 'the build takes it in, and leaves out two files that are something else, saying so', py.stdout + py.stderr);
  const Y = A.year(XF.v), site = await mk('kept', phone); await site.route(/live-data|\/api\//, (q) => q.abort());
  await site.route(/data\/league\.js/, async (q) => q.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(REPO, 'data/league.js'), 'utf8') + '\n;DP.league.auctions=' + JSON.stringify(list) + ';' }));
  await site.route(new RegExp('data/auctions/' + Y), (q) => q.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(OUTF, Y + '.js'), 'utf8') }));
  await site.goto(URL0 + '/#/auction-recap?year=' + Y); await site.waitForSelector('#arc-all'); await check(site, 'the site\'s own page of it, no server', XF);
  ok(new RegExp('Results: the ' + Y + ' auction').test(await site.innerText('h1')) && !(await site.$('.aur-door, #aur-bar .aur-bar')) && await site.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'under its own title, without the room\'s sign-in');
  ok(await site.evaluate(() => [...document.querySelectorAll('#nav .hubp a[href^="#/auction-"]')].map((x) => x.getAttribute('href').slice(10)).join(' ')) === 'setup plan recap', 'and with one kept, How it went is in the menu of a device in no auction');
  await site.click('[data-arch]'); await site.waitForSelector('#modal-body table'); const hb = await site.innerText('#modal-body'); ok(XF.S.some((d) => hb.includes(d.n) && d.b.every((e) => hb.includes(fm(e.a)) && hb.includes(name(e.t)))), 'a player\'s bid history opens from it', hb.slice(0, 300)); await site.evaluate(() => DP.ui.closeModal(true));
  const [d2] = await Promise.all([site.waitForEvent('download'), site.click('[data-arx=csv]')]); await d2.saveAs(path.join(SP, 'r.csv')); ok(fs.readFileSync(path.join(SP, 'r.csv'), 'utf8').trim().split('\n').length === XF.S.length + 1, 'every sale as a CSV');
  await site.evaluate(() => navigator.clipboard.writeText('')); await site.click('[data-arx=brief]'); ok(await until(site, (y) => navigator.clipboard.readText().then((t) => t.endsWith('auction-recap?year=' + y)), Y), 'and its short version, with a link to this year\'s page');
  if (SHOTS) await site.screenshot({ path: path.join(SHOTS, 'recap-kept.png'), fullPage: true });
  await go(site, 'auction-recap', '#arc-all'); ok(await site.inputValue('#arc-y') === Y && !(await site.$('.aur-door')), 'How it went opens the latest one kept, no door to sign in at');
  await site.selectOption('#arc-y', ''); ok(await until(site, () => document.querySelector('.aur-door')) && await site.locator('#arc-y option').count() === 2, 'the one in the room now is in the list'); await site.selectOption('#arc-y', Y); ok(await until(site, (y) => document.querySelector('#arc-all') && location.hash === '#/auction-recap?year=' + y, Y), 'and opens the one picked'); await go(site, 'auction-recap?year=1999', '#arc .callout'); ok(/no auction kept for 1999/.test(await site.innerText('#arc')), 'a year the site doesn\'t have: it says so'); await site.close();
  const pick = async (f) => { await go(cm, 'auction-results', '[data-arec=look]'); await cm.setInputFiles('#arec-f', f); };
  await pick(rf); await cm.waitForSelector('#arc-all'); ok(/From the file you opened/.test(await cm.innerText('#aur-bar')) && (await card(cm, 'sum')).includes(fm(add(XF.S, (d) => d.pay))), 'the commissioner can look at the file before it goes on the site');
  await pick(path.join(RAWF, 'notes.json')); ok(await until(cm, () => /isn't an auction record/.test(document.body.innerText)), 'another file: it says it isn\'t one');
  await go(cm, 'auction-recap', '#arc-all'); if (SHOTS) await cm.screenshot({ path: path.join(SHOTS, 'recap-desk.png'), fullPage: true });
  await cm.selectOption('#arc-t', D); await cm.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await cm.emulateMedia({ media: 'print' }); const pr = await cm.evaluate(() => { const v = (e) => e && e.getClientRects().length > 0, lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; }; return { team: v(document.querySelector('#arc-team .prt-v')) && document.querySelector('#arc-team .prt-v').textContent, btn: v(document.querySelector('[data-arc]')) || v(document.querySelector('[data-arx]')), bg: lum(getComputedStyle(document.body).backgroundColor), ink: lum(getComputedStyle(document.querySelector('#arc-sum h2')).color) }; }); if (SHOTS) await cm.screenshot({ path: path.join(SHOTS, 'recap-print.png'), fullPage: true }); await cm.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await cm.emulateMedia({ media: null });
  ok(!pr.btn && pr.bg > 240 && pr.ink < 90 && pr.team === name(D), 'it prints dark on white, without the buttons, and says whose card the team card is', pr);
  ok(!(await warns()).some((w) => /still open/.test(w)), 'with the auction over the new sheet\'s check drops that line');
  await cmd({ type: 'cm.reopenAuction' }); await cmd({ type: 'cm.pool', add: { id: 'x-nobody', n: 'Testy McNobody', pos: 'F', nhl: 'BOS' } }); await cmd({ type: 'cm.assign', pid: 'x-nobody', team: B, amt: 100, force: true }); await cmd({ type: 'cm.assign', pid: P[9].id, team: G, amt: 9900, force: true }); await cmd({ type: 'cm.team', team: D, spots: X1.T[D].spots + X1.T[D].w.length + 1 }); await cmd({ type: 'cm.end' }); await until(cm, () => DP.AU.v.status === 'done' && DP.AU.pool['x-nobody']);
  const w2 = await warns(), has = (re) => w2.some((w) => re.test(w)); ok(has(new RegExp('find Testy McNobody \\(' + name(B))) && w2.some((w) => w.startsWith(name(G) + ' is over the cap')) && w2.some((w) => w.startsWith(name(D) + ': the sheet leaves')), 'it names a player HQ doesn\'t know, a team over its cap and a team whose spots were changed by hand', w2);
  ok(/moved on to/.test(await cm.evaluate(() => { const y = DP.E.Y0; DP.E.Y0 = y + 1; const r = DP.AU.nextSheet(DP.AU.state()); DP.E.Y0 = y; return r.stop || ''; })), 'once HQ is on the new season it refuses, and says why');
  await cm.close(); await mg.close();

  // ------------------------------------------------------------------ the clocks, on a made-up clock
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, res = [];
  for (const [mode, open, ext] of [['least', 120, 30], ['add', 90, 15], ['least', 3600, 20]]) {
    const teams = ['a', 'b', 'c', 'd'].map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#555555', budget: 90000, spots: 40 })), set = { firstSeason: '2027-28', openSecs: open, extSecs: ext, extMode: mode, extMax: mode === 'add' ? 100 : 0, nomPerTeam: 9, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, sleepBids: true };
    let now = Date.parse('2027-07-20T03:30:00Z'), S = A.create({ id: 'clock', settings: set, teams, pool: Array.from({ length: 24 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'F', v: 200 })) }, now); const act1 = (t, a, c) => A.apply(S, { at: now, by: { t, c: c ? 1 : 0 }, a }), late = {}, upAt = {}, up = {}; let next = 0, held = 0, hand = null;
    act1(null, { type: 'cm.start', force: 1 }, 1);
    for (let i = 0; i < 40000 && S.done.length < 24; i++) {
      // time on the clock, added up step by step while it runs
      const step = 700 + Math.floor(rnd() * 2600), was = S.lots.map((l) => l.id); let t = now + step; const dt = S.paused || A.asleep(S.settings, now) ? 0 : 1; now = t; A.tick(S, now); if (dt) was.forEach((id) => { const d = S.done.find((x) => x.id === id); up[id] = (up[id] || 0) + (d ? Math.max(0, Math.min(step, d.soldAt - (now - step))) : step); });
      if (S.paused) { if (now > held) act1(null, { type: 'cm.resume' }, 1); continue; }
      if (rnd() < 0.001) { act1(null, { type: 'cm.pause' }, 1); held = now + 60000 + rnd() * 6e5; continue; }
      if (S.lots.length < 4 && next < 24 && rnd() < 0.3) { act1('abcd'[next % 4], { type: 'nominate', pid: 'p' + next, amt: 100 }); next++; }
      for (const L of S.lots.slice()) {
        const left = A.awakeBetween(S.settings, now, L.ends); if (rnd() > (left < 11000 ? 0.4 : 20 / open)) continue;
        const who = 'abcd'[Math.floor(rnd() * 4)]; if (who === L.by || L.bid > 1500) continue; if (act1(who, rnd() < 0.7 ? { type: 'bid', lot: L.id, amt: L.bid + 10 } : { type: 'max', pid: L.pid, amt: L.bid + 30 }).ok && left <= 10000) late[L.id] = (late[L.id] || 0) + 1;
      }
      if (!hand && S.done.length > 10 && S.lots[0]) { hand = S.lots[0].id; act1(null, { type: 'cm.clock', lot: hand, secs: 47 }, 1); }
    }
    const V = JSON.parse(JSON.stringify(A.view(S, null))); V.pool = S.pool; V.maxes = {}; const f = await tv.evaluate(({ V, log }) => { const F = DP.AU.recap.facts(V, log); return { late: F.late.n, lots: F.late.lots, of: F.late.of, by: F.sales.map((r) => [r.lot, r.clk ? r.late : null, r.up]) }; }, { V, log: S.log.map(A.noG) });
    const wrong = f.by.filter(([id, n]) => n !== null && n !== (late[id] || 0)), upBad = f.by.filter(([id, , u]) => Math.abs(u - up[id]) > 2 * 3300);
    res.push(`${mode} ${open}/${ext} s: ${f.late} late on ${f.lots} of ${f.of}`); ok(f.of === 24 && !wrong.length && f.lots >= 22 && f.by.find((x) => x[0] === hand)[1] === null && !upBad.length, `clocks (${res[res.length - 1]}; the one set by hand is left out), time on the clock right for all`, { wrong, late, upBad, up, lots: f.lots });
  }

  // ------------------------------------------------------------------ signed out: the example
  const ex = await mk('signed out', phone); await ex.goto(URL0 + '/#/auction-recap'); await ex.waitForSelector('[data-arx=go]'); await ex.click('[data-arx=go]'); await ex.waitForSelector('#arc-all', { timeout: 30000 });
  const et = await whole(ex); ok(/An example, not a forecast/.test(et) && /Example auction · the computer's teams/.test(et) && !JUNK.test(et) && await over(ex) <= 1 && await ex.evaluate(() => !DP.AU.v && !localStorage.getItem('dp_aur_practice')), 'signed out, an example auction can be looked at; it says what it is and keeps nothing');
  if (SHOTS) await ex.screenshot({ path: path.join(SHOTS, 'recap-example.png'), fullPage: true });
  // a card opened while the computer's teams still bid: the example is there when it's closed, and in the address
  await ex.reload(); await ex.waitForSelector('#arc-all', { timeout: 30000 }); await ex.click('[data-arx=stop]'); await ex.waitForSelector('[data-arx=go]'); await ex.evaluate(() => { document.querySelector('[data-arx=go]').click(); DP.ui.modal('<h2>A card</h2>'); });
  await ex.waitForSelector('#arc-all', { state: 'attached', timeout: 30000 }); await ex.waitForTimeout(400); await ex.keyboard.press('Escape');
  ok(await until(ex, () => /example=1/.test(location.hash)) && await ex.evaluate(() => !!document.querySelector('#arc-all') && !(history.state || {}).dpModal), 'a card opened while the example is being made takes nothing away when it closes');
  await ex.click('[data-arx=stop]'); ok(await until(ex, () => document.querySelector('.aur-door') && !document.querySelector('#arc-sum')), 'and closed again');
  ok(!errs.length, 'no page errors', errs.slice(0, 5).join(' | '));
  await browser.close(); await new Promise((r) => { proc.once('exit', r); proc.kill(); }); fs.rmSync(SP, { recursive: true, force: true, maxRetries: 5 });
  console.log(`${pass} passed, ${fail} failed (${((Date.now() - T0) / 1000).toFixed(0)} s)`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
