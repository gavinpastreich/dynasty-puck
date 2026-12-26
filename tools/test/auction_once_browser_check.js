#!/usr/bin/env node
/* What a commissioner does once a summer, on the real page and the real server (Playwright, about a minute): a player taken out of the pool, put back
   and added by hand · a deadline for the contract calls · the view-only link made, used and turned off · the commissioner's password
   changed · a manager signed out everywhere · "I bid in time" · every report copied · the files (the setup, the history, everything) ·
   a nomination reminder nobody can get · and all of it on a phone's width too.
   Usage: node tools/test/auction_once_browser_check.js   (PORT=, 8897 by default) */
'use strict';
const onAsk = require('./ask_kit');
const { chromium } = require('playwright'), cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-once-')), PORT = +process.env.PORT || 8897, URL0 = 'http://localhost:' + PORT, A = require(path.join(REPO, 'assets/js/auction-core.js'));
let pass = 0, fail = 0; const ok = (c, m, more) => { console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ' → ' + JSON.stringify(more).slice(0, 500))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEAMS = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8')).teams.slice(0, 4).map((x) => x.code), [T1, T2, T3] = TEAMS;
const doc = { id: 'once', settings: { name: 'The summer', openSecs: 600, extSecs: 60, nomPerTeam: 2, remind: true, caps: [6000, 6000, 6000], sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t, i) => ({ t, name: 'Club ' + (i + 1), budget: 0, spots: 6, cap: { com: [1000, 1000, 1000], adj: [], dead: [0, 0, 0], sheet: [{ n: 'Signed ' + i, c: [1000, 1000, 1000] }] } })),
  pool: Array.from({ length: 16 }, (_, i) => ({ id: 'p' + i, n: 'Ab' + 'cdefghijklmnopqr'[i] + 'el Oncemann', pos: 'C', nhl: 'TOR', age: 27, v: 900 - i * 10 })),
  calls: [{ id: 'c1', t: T1, n: 'Callum Later', pos: 'D', nhl: 'DET', age: 23, v: 600, htd: T1, kind: 'elc', sal: 150, opts: [[1, 175], [2, 250], [3, 400]], proj: 2, base: { c: [0, 0, 0], sp: 0 } }] };

(async () => {
  const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200', '--no-alerts'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { srv.kill('SIGTERM'); } catch (e) { /* gone */ } try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* still writing */ } });
  for (let i = 0; i < 150 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  const call = async (m, p, tok, b) => { const r = await fetch(URL0 + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: b ? JSON.stringify(b) : undefined }); return Object.assign(await r.json(), { http: r.status }); };
  const su = await call('POST', '/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup: doc, commishPassword: 'commish-pass-1' }); ok(su.ok, 'a real auction is set up' + (su.ok ? '' : ': ' + su.err));
  let tok = su.token; const act = (a, t) => call('POST', '/api/act', t || tok, { a }), view = async () => (await call('GET', '/api/state', tok)).view, state = () => JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8'));
  const browser = await chromium.launch(), errs = [], asked = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 4\d\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    onAsk(pg, (d) => { asked.push(d.message()); d.accept(d.defaultValue()); });
    await pg.addInitScript(() => { window.__t = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const e = n.nodeType === 1 ? n : n.parentElement; if (e && e.closest && e.closest('#toast, .toast, .toasts')) window.__t.push(e.textContent); }))).observe(document, { childList: true, subtree: true }); });
    return pg;
  };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 9000 }).then(() => true, () => false), heard = async (pg, re, ms) => { const y = await until(pg, (x) => window.__t.some((y) => new RegExp(x).test(y)), re.source, ms); if (!y) console.log('    (said: ' + JSON.stringify(await pg.evaluate(() => window.__t.slice(-4))) + ')'); await pg.evaluate(() => { window.__t.length = 0; }); return y; };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); await pg.waitForTimeout(150); };
  const sign = async (pg, t, pw) => { await pg.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0)); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pw); await pg.click('#aur-lf2 button.primary'); await pg.waitForFunction(() => DP.AU && DP.AU.live === 'live' && DP.AU.v); };
  const file = async (pg, sel) => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.click(sel)]); return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') }; };
  const phone = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };

  for (const [dev, o] of [['laptop', {}], ['phone', phone]]) {
    const cm = await mk(dev, o), P = dev === 'laptop' ? 'p4' : 'p5', nm = doc.pool.find((x) => x.id === P).n; await sign(cm, '*commish*', dev === 'laptop' ? 'commish-pass-1' : 'commish-pass-2'); await go(cm, 'auction-admin', '#aur-pq');
    const fits = () => cm.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

    // ---- the pool: out, back, a hometown team, somebody by hand (the button, and the Enter key)
    await cm.fill('#aur-pq', nm.split(' ')[0]); await cm.click('[data-pool=remove][data-ap=' + P + ']'); ok(await until(cm, (p) => DP.AU.pool[p].out && !!document.querySelector('[data-pool=restore][data-ap=' + p + ']'), P) && !A.available(state(), P), dev + ': a player is taken out of the pool');
    ok(await fits(), dev + ': the list of the pool fits'); await cm.click('[data-pool=restore][data-ap=' + P + ']'); ok(await until(cm, (p) => !DP.AU.pool[p].out && !!document.querySelector('[data-pool=remove][data-ap=' + p + ']'), P) && A.available(state(), P), dev + ': ... and put back');
    await cm.selectOption('[data-htd=' + P + ']', T2); ok(await heard(cm, /Hometown discount set/) && state().pool[P].htd === T2, dev + ': another hometown team');
    const who = dev + ' Handmade'; await cm.fill('#aur-pq', who); await cm.waitForSelector('#aur-addn'); await cm.fill('#aur-addp', 'D'); await cm.fill('#aur-addt', 'BOS'); await cm.evaluate(() => { window.__same = 1; }); await cm.press('#aur-addt', 'Enter'); await cm.waitForTimeout(200);
    ok(await cm.evaluate(() => window.__same === 1 && document.querySelector('#aur-addt').value === 'BOS'), dev + ': the Enter key in "Add by hand" doesn\'t load the page again'); await cm.click('[data-pool=addnew]');
    const y = await until(cm, (w) => Object.values(DP.AU.pool).some((p) => p.n === w) && [...document.querySelectorAll('#aur-pr [data-pool=remove]')].length === 1, who), x = Object.values(state().pool).filter((p) => p.n === who); ok(y && x.length === 1 && x[0].pos === 'D' && x[0].nhl === 'BOS', dev + ': somebody who is missing is added by hand, and stands in the list', x);

    // ---- the bid rules: each kind of auction filled in and saved, a bigger step and a contract band added and taken away
    const unfold = () => cm.evaluate(() => { const f = document.querySelector('#aur-set'); for (let d = f.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; f.querySelectorAll('details').forEach((d) => { d.open = true; }); });
    const save = async () => { await cm.click('#aur-set .controls button.primary'); await cm.waitForTimeout(500); return state().settings; };
    await go(cm, 'auction-admin', '#aur-pq'); await unfold(); await cm.waitForSelector('#aur-set [data-rows=slow]');
    for (const [k, want] of [['live', { openSecs: 60, extSecs: 15, nomMode: 'turns', maxLots: 1, nomSecs: 120 }], ['test', { openSecs: 180, extSecs: 45, nomMode: 'tokens', maxLots: 8, nomPerTeam: 1, nomSecs: 0 }], ['slow', { openSecs: 86400, extSecs: 43200, nomMode: 'tokens', maxLots: 0, nomPerTeam: 3, nomSecs: 0 }]]) {
      await cm.click('#aur-set [data-rows=' + k + ']'); const said = await cm.innerText('#aur-set .aur-filled'), g = await save(), off = Object.keys(want).filter((x) => g[x] !== want[x]);
      ok(!off.length && g.sleep.on === (k === 'slow') && /Save settings/.test(said), dev + ': "' + k + '" fills in its clocks and saves', off.map((x) => [x, g[x], want[x]]));
    }
    const nb = state().settings.bands.length, last = (t) => '#aur-set [data-rowsof=' + t + '] tbody tr:last-child ';
    await cm.click('#aur-set [data-rows=tiers]'); await cm.fill(last('tiers') + 'td:nth-child(1) input', '5'); await cm.fill(last('tiers') + 'td:nth-child(2) input', '0.25'); ok(JSON.stringify((await save()).stepTiers) === '[[500,25]]', dev + ': a bigger step from $5M', state().settings.stepTiers);
    await cm.click('#aur-set [data-rows=tiers]'); ok(JSON.stringify((await save()).stepTiers) === '[[500,25]]', dev + ': an empty row counts for nothing'); await unfold();
    while (await cm.$(last('tiers') + '[data-rows=del]')) await cm.click(last('tiers') + '[data-rows=del]'); ok(!(await save()).stepTiers.length, dev + ': ... and none again', state().settings.stepTiers);
    const b0 = JSON.stringify(state().settings.bands); await cm.fill(last('bands') + 'td:nth-child(2) input', '19.9'); await cm.click('#aur-set [data-rows=bands]'); await cm.fill(last('bands') + 'td:nth-child(1) input', '20'); await cm.fill(last('bands') + 'td:nth-child(3) input', '7'); const b1 = (await save()).bands;
    ok(b1.length === nb + 1 && JSON.stringify(b1.slice(-2)) === '[[1400,1990,6],[2000,null,7]]', dev + ': a contract band added', b1.slice(-2)); await cm.click(last('bands') + '[data-rows=del]'); await cm.fill(last('bands') + 'td:nth-child(2) input', ''); ok(JSON.stringify((await save()).bands) === b0, dev + ': ... and taken away', state().settings.bands.slice(-2));
    ok(await fits(), dev + ': the rules fit');

    // ---- when the contract calls close: set, shown to a manager, taken off again
    await go(cm, 'auction-calls', '[data-cx=deadline]'); await cm.click('[data-cx=deadline]'); await cm.waitForSelector('#aur-cdt'); const t = new Date(Date.now() + 3 * 864e5); t.setSeconds(0, 0); const lo = new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    await cm.fill('#aur-cdt', '2020-01-01T10:00'); await cm.click('#aur-cdk'); ok(await heard(cm, /Pick a time that hasn't passed/) && !state().settings.callsBy, dev + ': a deadline that has passed is refused');
    await cm.fill('#aur-cdt', lo); await cm.click('#aur-cdk'); ok(await until(cm, (x) => DP.AU.v.settings.callsBy === x && !document.querySelector('#modal-bg.open'), t.getTime()), dev + ': a deadline for the contract calls');
    await cm.click('[data-cx=deadline]'); await cm.waitForSelector('#aur-cdx'); await cm.click('#aur-cdx'); ok(await until(cm, () => !DP.AU.v.settings.callsBy && !document.querySelector('#modal-bg.open')), dev + ': ... and none again');
    const cs = await file(cm, '[data-cx=csv]'); ok(cs.name === 'contract-calls.csv' && cs.text.trim().split('\n').length === 2 && /Callum Later/.test(cs.text), dev + ': the calls as a file', [cs.name, cs.text]);

    // ---- the view-only link: made, opened by a TV, turned off
    await go(cm, 'auction-admin', '[data-srv=watch]'); await cm.click('[data-srv=watch]'); await cm.waitForSelector('[data-srv=watchnew]'); await cm.click('[data-srv=watchnew]'); await cm.waitForSelector('#aur-wl input'); const link = await cm.inputValue('#aur-wl input'), tv = await mk('tv ' + dev);
    await tv.goto(link); ok(await until(tv, () => DP.AU && DP.AU.live === 'live' && DP.AU.v && DP.AU.watching()), dev + ': the view-only link opens the room for a TV'); await cm.click('[data-srv=watchoff]');
    ok(await until(cm, () => /It's off \(1 signed out\)/.test(document.querySelector('#aur-wl').textContent) && /No link is on now/.test(document.querySelector('#aur-wls').textContent)) && await until(tv, () => DP.AU.live !== 'live'), dev + ': turned off, and the TV is out');
    const tv2 = await mk('tv2 ' + dev); await tv2.goto(link); ok(await heard(tv2, /That view-only link has been turned off/) && await tv2.evaluate(() => !DP.AU.v), dev + ': the old link opens nothing any more, and says so'); await tv.context().close(); await tv2.context().close();

    // ---- the commissioner's password: a wrong one is told, the new one counts, the other devices are out
    const old = dev === 'laptop' ? 'commish-pass-1' : 'commish-pass-2', now = dev === 'laptop' ? 'commish-pass-2' : 'commish-pass-3', other = (await call('POST', '/api/login', null, { team: '*commish*', password: old })).token;
    await cm.click('[data-srv=cmpw]'); await cm.fill('#aur-c0', 'not-this-one'); await cm.fill('#aur-c1', now); await cm.click('#aur-cpf button.primary'); ok(await heard(cm, /password/i) && !!await cm.$('#aur-cpf'), dev + ': the wrong current password is told, and the window stays');
    await cm.fill('#aur-c0', old); await cm.fill('#aur-c1', 'short'); await cm.click('#aur-cpf button.primary'); ok(await heard(cm, /8 to 100 characters/) && await cm.inputValue('#aur-c0') === old, dev + ': one that is too short, too');
    await cm.fill('#aur-c1', now); await cm.click('#aur-cpf button.primary'); ok(await heard(cm, /^Changed\. Other commissioner devices were signed out/) && !await cm.$('#modal-bg.open #aur-cpf'), dev + ': the commissioner\'s password changed');
    const l0 = await call('POST', '/api/login', null, { team: '*commish*', password: old }), l1 = await call('POST', '/api/login', null, { team: '*commish*', password: now }); tok = l1.token; ok(!l0.ok && l1.ok && (await call('GET', '/api/me', other)).http === 401 && await cm.evaluate(() => DP.AU.act({ type: 'chat', text: 'still here' }).then((r) => r.ok)), dev + ': the new one counts, the other devices are out, this one stays', [l0.err, l1.ok]);

    // ---- everything as a file (what check_auction_server.js puts on a new server)
    const ex = await file(cm, '[data-srv=export]'), X = JSON.parse(ex.text); ok(/^auction-export-[\dT-]+\.json$/.test(ex.name) && X.id === 'once' && X.teams.length === 4 && Object.keys(X.pool).length === Object.keys(state().pool).length && X.log.length === state().log.length, dev + ': "Download everything" is the whole auction', [ex.name, X.id, X.teams.length, Object.keys(X.pool).length, X.log.length, state().log.length]);
    await cm.context().close();
  }

  // ================================================================ while it runs
  ok((await act({ type: 'cm.start' })).http === 409 && (await act({ type: 'cm.call', pid: 'c1', y: 2 })).ok && (await act({ type: 'cm.start' })).ok, 'it starts once every contract call is made'); const login = async (t) => (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token, t1 = await login(T1), t2 = await login(T2);
  await act({ type: 'nominate', pid: 'p1', amt: 100 }, t1); const L = (await view()).lots[0].id; await act({ type: 'bid', lot: L, amt: 300 }, t2); await act({ type: 'bid', lot: L, amt: 200 }, t1); await act({ type: 'bid', lot: L, amt: 99900 }, t1);
  await call('POST', '/api/report', t1, { text: 'The button is too small', page: 'auction-room', live: 'live', size: '360x740', ua: 'x' }); await call('POST', '/api/report', t2, { text: 'Where is my max?', page: 'auction-room', live: 'live', size: '1280x900', ua: 'y' });
  const cm = await mk('evening', phone); await sign(cm, '*commish*', 'commish-pass-3'); await go(cm, 'auction-admin', '[data-refused]');

  // ---- "I bid in time": both bids the server turned down, with why
  await cm.click('[data-refused]'); await cm.waitForSelector('#aur-ref'); const rows = await cm.$$eval('#aur-ref tbody tr', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' '))); ok(rows.length === 2 && rows.every((x) => /Abdel Oncemann/.test(x)) && rows.some((x) => /\$2\.0M/.test(x)) && rows.some((x) => /\$999\.0M/.test(x)), 'the bids it turned down, by name and amount', rows);
  // ---- the reports, all of them on the clipboard
  await cm.waitForSelector('[data-reps=copy]'); await cm.click('[data-reps=copy]'); ok(await heard(cm, /Copied 2 reports/), 'every report copied'); const clip = await cm.evaluate(() => navigator.clipboard.readText()); ok(/The button is too small/.test(clip) && /Where is my max\?/.test(clip) && /Club 1/.test(clip), '... with who wrote it', clip.slice(0, 200));
  // ---- a reminder to use a nomination, on a server that sends nothing
  { const b = await cm.$('[data-remind]'); if (b) { await b.click(); ok(await heard(cm, /reminder|alerts|write to them/i), 'a reminder nobody can get says so'); } else ok((await call('POST', '/api/remind', tok, {})).http === 409, 'no button for a reminder where none can go out, and the server says no'); }
  // ---- the whole history as a file
  await act({ type: 'cm.assign', team: T3, pid: 'p2', amt: 250, why: 'by phone, "agreed"' }); await go(cm, 'auction-log', '[data-dl=history]'); await until(cm, () => DP.AU.log.some((e) => e.k === 'sold')); const hi = await file(cm, '[data-dl=history]'); ok(/\.csv$/.test(hi.name) && /Abdel Oncemann/.test(hi.text) && /by phone, ""agreed""/.test(hi.text) && hi.text.trim().split('\n').length >= state().log.filter((e) => e.k !== 'chat').length, 'the full history as a file', [hi.name, hi.text.slice(0, 200)]);

  // ---- a manager signed out everywhere: the other phone is out at once, the alerts' and the sign-in page say so
  const a = await mk('manager', phone), b = await mk('second phone', phone); await sign(a, T1, su.passwords[T1]); await sign(b, T1, su.passwords[T1]); await go(a, 'auction-setup', '[data-si=outall]'); await a.click('[data-si=outall]');
  ok(await until(a, () => !DP.AU.v && !!document.querySelector('#aur-lp')) && await until(b, () => DP.AU.live !== 'live') && (await call('GET', '/api/me', t1)).http === 401 && (await call('GET', '/api/me', t2)).http === 200, '"Sign out everywhere": this phone, the other one and every one before are out, no other team is');

  // ---- the setup form saved to a file, which sets up the same auction
  const s = await mk('setup'); await s.goto(URL0 + '/#/auction-setup?setup=1'); await s.waitForSelector('[data-si=setupfile]'); await s.waitForFunction(() => document.querySelector('#aur-surl').value); const sf = await file(s, '[data-si=setupfile]'); let N = null; try { N = A.create(JSON.parse(sf.text), Date.now()); } catch (e) { N = e.message; }
  ok(sf.name === 'auction-setup.json' && N && N.teams && N.teams.length === 14 && Object.keys(N.pool).length > 50 && !A.audit(N).length, 'the setup as a file is one the rules take', [sf.name, typeof N === 'string' ? N : N && N.teams.length]);
  ok(asked.some((x) => /Turn the view-only link off/.test(x)) && asked.some((x) => /Sign this team out on every device/.test(x)), 'what can\'t be taken back asks first', asked);
  ok(!errs.length, 'no errors on any page', errs.slice(0, 4));
  await browser.close(); console.log((fail ? '❌' : '✅') + ' once a summer: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
