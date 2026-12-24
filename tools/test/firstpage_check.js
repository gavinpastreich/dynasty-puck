// The published Dashboard opens before the code of the other pages has come (assets/rest.min.js, tools/bundle_site.py).
// Does it miss anything of it, at any time of the year?
//   node tools/test/firstpage_check.js            (about 50 s)      now lock ...  only these days
// 1. on every kind of day of the season, with and without a team, on a phone and a wide screen: the Dashboard with the later
//    code held back reads word for word like the whole site's; when it needs that code (the season over) it waits for it, and
//    opens without when it can't be had, or keeps it waiting for six seconds, and is drawn again when it does come
// 2. what a tap asks for before it has come: a player's name waits and opens with everything, but not over another page; the
//    menu opens a page
// 3. a link to another page fetches that page's code along with the app
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const SRC = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..')), D = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-first-'));
// the site as it is published; its data stays in the nightly's own files, which day_kit.js can move to another day
for (const x of ['assets', 'data', 'config']) if (fs.existsSync(path.join(SRC, x))) fs.cpSync(path.join(SRC, x), path.join(D, x), { recursive: true });
fs.writeFileSync(D + '/index.html', fs.readFileSync(SRC + '/index.html', 'utf8').replace(/<!-- data:/, '<!-- data '));
const b = cp.spawnSync('python3', [path.join(__dirname, '..', 'bundle_site.py'), D, '--plain'], { encoding: 'utf8' }); console.log((b.stdout + b.stderr).trim());
process.env.DP_ROOT = D; if (process.env.PORT) process.env.DAY_PORT = process.env.PORT;
const K = require('./day_kit.js'), H = 36e5, noon = (d) => Date.parse(d + 'T17:00:00Z'), M = K.loadData().DP.meta, W = M.weeks, Y1 = +M.season.slice(0, 4) + 1, built = Date.parse(M.built + ':00Z'), L = (w) => Date.parse(w.lock);
const reg = W.filter((w) => !w.po), po = W.filter((w) => w.po), next = W.find((w) => L(w) > built), dl = Date.parse(M.rules.tradeDeadline), end = noon(K.addDays(W[W.length - 1].end, 1));
const DAYS = { now: built + H, lock: next && L(next) - H, deadline: dl - 5 * H, between: L(po[0]) - 5 * H, playoffs: noon(K.addDays(po[0].start, 3)), final: noon(K.addDays(po[po.length - 1].start, 2)), after: end, summer: noon(Y1 + '-07-20'), newseason: noon(Y1 + '-09-10') };
let n = 0, bad = 0; const ok = (c, m, more) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 1500))); };
const ONLY = process.argv.slice(2).filter((a) => !/^-/.test(a)), REST = /\/assets\/rest\.min\.js/;
// (which way a team on the edge leans, on the deadline's line, comes with the later code: page A of the first test doesn't have it yet)
const text = (p) => p.evaluate(() => [...document.querySelectorAll('#main [data-lean]')].reduce((s, n) => s.replace(n.innerText, ''), document.querySelector('#main').innerText).replace(/\s+/g, ' ').replace(/\b\d+ (sec|min)\w* ago/g, 'ago').trim());
// (not while the odds are still being worked out: on a busy machine a second goes by without a change)
const settle = async (p) => { let a = '', k = 0; for (let i = 0; i < 60 && k < 5; i++) { await p.waitForTimeout(350); const t = await text(p); k = t === a && !/odds …/.test(t) ? k + 1 : 0; a = t; } return a; };
(async () => {
  const t0 = Date.now(), browser = await K.chromium.launch(); let same = 0; const waits = [];
  ok(b.status === 0 && fs.existsSync(D + '/assets/rest.min.js') && !/rest\.min\.js"><\/script>/.test(fs.readFileSync(D + '/index.html', 'utf8')), 'the later code is a file of its own that the page doesn\'t load itself', b.stdout + b.stderr);
  // every opening of the page gives the later code an address nobody has fetched yet: K.open's own first visit already has the
  // file, and Safari's engine answers the next one out of its memory, past the route below (nothing held, nothing counted)
  let nth = 0; const serve = (files) => K.serve(Object.assign({}, files, { 'index.html': (x) => x.split('rest.min.js?v=').join('rest.min.js?n=' + (++nth) + '&v=') }));
  const page = async (S, at, o) => {   // hold: the later code never answers until let go
    const P = await K.open({ url: S.url, at: new Date(at).toISOString(), team: o.team, phone: o.phone, browser, first: 'nothing', wait: 1 }), p = P.page, held = [], asked = []; P.errs.length = 0;
    await P.ctx.addInitScript((k) => { Object.keys(k).forEach((x) => localStorage.setItem(x, k[x])); }, Object.assign({ dp_newlook: '{"done":1}' }, o.kept));
    await p.route(REST, (r) => { asked.push(1); if (o.gone) r.fulfill({ status: 404, body: '' }); else if (o.hold) held.push(() => r.continue()); else r.continue(); });
    await p.goto(S.url + '?2#/' + (o.at || 'home'), { waitUntil: 'commit' });
    const up = await p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: o.hold && o.short ? 4000 : 20000 }).then(() => true, () => false);
    return { p, up, asked, errs: P.errs, let: () => { o.hold = 0; held.splice(0).forEach((f) => f()); }, close: () => P.ctx.close() };
  };
  const late = ['after', 'summer'];
  const list = Object.keys(DAYS).filter((d) => DAYS[d] && DAYS[d] > built && (!ONLY.length || ONLY.includes(d))), jobs = [];
  for (const d of list) for (const o of [{ team: 'ROO', phone: true }, { team: 'BHHC', phone: false }].concat(d === 'now' || d === 'playoffs' || d === 'newseason' ? [{ team: null, phone: true }] : [])) jobs.push([d, o]);
  const files = {}; list.forEach((d) => { files[d] = (d === 'newseason' ? K.newSeason : K.movedFiles)(new Date(DAYS[d]).toISOString()).files; });
  await Promise.all([0, 1, 2].map(async () => {
    while (jobs.length) {
      const [d, o] = jobs.shift(), S = await serve(files[d]), who = d + (o.team ? ', ' + o.team : ', no team') + (o.phone ? ', phone' : ', wide');
      const A = await page(S, DAYS[d], Object.assign({ hold: 1, short: late.includes(d) }, o)), B = await page(S, DAYS[d], Object.assign({}, o));
      if (late.includes(d)) { const t = await text(A.p); if (A.up) ok(false, who + ': the Dashboard waits for the code it needs', t.slice(0, 200)); A.let(); A.up = await A.p.waitForFunction(() => window.DP && !!DP.summerStep && document.querySelector('#main .foot'), null, { timeout: 20000 }).then(() => true, () => false); waits.push(who); }
      let [x, y] = await Promise.all([settle(A.p), settle(B.p)]); let i = 0; while (i < x.length && x[i] === y[i]) i++;
      if (A.up && B.up && x === y && x.length > 300 && !A.errs.length && !B.errs.length) same++; else ok(false, who + ': the Dashboard without the later code', [A.up, B.up, x.length, y.length, x.slice(Math.max(0, i - 60), i + 90), y.slice(Math.max(0, i - 60), i + 90), A.errs, B.errs]);
      await A.close(); await B.close(); await S.close();
    }
  }));
  ok(same > 0, same + ' Dashboards are the whole site\'s, word for word' + (waits.length ? '; ' + waits.length + ' of them, with the season over, waited for the later code' : ''));
  if (!ONLY.length || ONLY.includes('now')) {
    const S = await serve({}), at = built + H;
    // "What needs me today" of all fourteen teams, as they are and over the cap, and in the weeks before the trade deadline (a team out of the
    // race is asked whom it will sell): the same with and without the later code. It isn't there at all when something in it is missing
    { const list = (p) => p.evaluate(() => { const E = DP.E, cap = E.teamCap, me = DP.state.team, dl = E.RULES.tradeDeadline, out = []; E.baseSim();
        for (const d of [dl, new Date(+E.now() + 30 * 864e5).toISOString(), new Date(+E.now() + 10 * 864e5).toISOString()]) for (const over of [0, 1]) { E.RULES.tradeDeadline = d;
          E.teamCap = over ? (t) => { const c = cap(t).map((x) => Object.assign({}, x)); c[0].space = -1.25; return c; } : cap;
          E.teams.forEach((t) => { DP.state.team = t; const b = document.createElement('div'); b.innerHTML = DP.needsCard(t); b.querySelectorAll('[data-lean]').forEach((x) => x.remove()); out.push(t + (over ? ' over the cap' : '') + ': ' + b.innerHTML); }); }
        E.teamCap = cap; E.RULES.tradeDeadline = dl; DP.state.team = me; return out; });
      const A = await page(S, at, { hold: 1, team: 'ROO', phone: true }), B = await page(S, at, { team: 'ROO', phone: true }); await B.p.waitForFunction(() => !!DP.summerStep, null, { timeout: 8000 }).catch(() => 0); const x = await list(A.p), y = await list(B.p), odd = x.filter((l, i) => l !== y[i] || !/<section/.test(l));
      ok(x.length === 6 * M.gms.length && !odd.length && y.some((l) => /who to sell/.test(l)) && y.some((l) => /over the cap: .*view=room/.test(l)) && !A.errs.length, 'what needs each of the ' + M.gms.length + ' teams today is there before the later code', odd.map((l) => l.slice(0, 60)).concat(A.errs)); await A.close(); await B.close(); }
    let A = await page(S, at, { hold: 1, team: 'ROO', phone: true }); for (let i = 0; i < 40 && !A.asked.length; i++) await A.p.waitForTimeout(200); await A.p.waitForTimeout(300); ok(A.up && A.asked.length === 1, 'it is asked for right after the Dashboard', A.asked.length);
    const tapOn = (p) => p.evaluate(() => { const a = [...document.querySelectorAll('#main [data-pid]')].find((x) => x.offsetWidth); a.click(); return a.textContent.trim(); }), card = async (p) => { await p.waitForSelector('#modal-bg.open', { timeout: 8000 }).catch(() => 0); await p.waitForTimeout(1500); return p.evaluate(() => document.querySelector('#modal-body').innerText.replace(/\s+/g, ' ').trim()); };
    const tap = await tapOn(A.p); await A.p.waitForTimeout(500); const before = await A.p.evaluate(() => document.querySelector('#modal-bg').classList.contains('open')); A.let();
    const B = await page(S, at, { team: 'ROO', phone: true }); await B.p.waitForTimeout(1500); await tapOn(B.p); const [m, m2] = await Promise.all([card(A.p), card(B.p)]); await B.close();
    ok(await A.p.waitForFunction(() => { const n = document.querySelector('#main [data-lean]'); return !n || !DP.leanText || !DP.leanText('ROO') === !n.textContent; }, null, { timeout: 8000 }).then(() => 1, () => 0), 'the deadline\'s line says which way the team leans once the later code is there');
    ok(!before && m === m2 && m.includes(tap.split(' ').pop()) && m.length > 300, 'a tap on a player before it has come: his quick view opens once it is there, complete', [before, tap, m.slice(0, 300), m2.slice(0, 300)]); ok(!A.errs.length, 'no errors', A.errs); await A.close();
    A = await page(S, at, { hold: 1, team: 'ROO', phone: true }); await tapOn(A.p); await A.p.waitForTimeout(700); const toast = () => A.p.evaluate(() => { const t = document.querySelector('#toast'); return t.style.display === 'block' ? t.textContent : ''; }), told = await toast();
    await A.p.evaluate(() => { location.hash = '#/standings'; }); A.let(); await A.p.waitForFunction(() => /Standings/.test((document.querySelector('#main h1') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => 0); await A.p.waitForTimeout(500);
    ok(/still loading/.test(told) && !(await toast()) && await A.p.evaluate(() => /Standings/.test(document.querySelector('#main h1').textContent) && !document.querySelector('#modal-bg').classList.contains('open')), 'a tap that has to wait says so, and opens nothing over the page somebody has gone on to', [told, await toast()]); await A.close();
    { const who = K.loadData().DP.players.find((x) => x.gm === 'SPG').id, o = { gone: 1, team: 'ROO', phone: true, kept: { dp_visitAt: String(at - 9 * 864e5), dp_deals: JSON.stringify([{ a: 'p:' + who + '>ROO', t: 'ROO,SPG', o: 'SPG', d: K.addDays(M.built.slice(0, 10), -5) }]) } }; A = await page(S, at, o);
      ok(A.up && /Since your last visit/i.test(await text(A.p)) && !A.errs.length, 'it can\'t be fetched, and a deal is kept: the Dashboard opens all the same', [A.up, (await text(A.p)).slice(0, 120), A.errs]); await tapOn(A.p); await A.p.waitForTimeout(500); const some = await A.p.evaluate(() => document.querySelector('#modal-bg').classList.contains('open') && !DP.formLine);
      o.gone = 0; await A.p.waitForTimeout(1700); await A.p.evaluate(() => DP.ui.closeModal()); await A.p.waitForTimeout(300); await tapOn(A.p); ok(some && await A.p.waitForFunction(() => !!DP.formLine, null, { timeout: 4000 }).then(() => 1, () => 0) && !A.errs.length, 'a name opens without it too, and the next tap asks for it again', [some, A.asked.length, A.errs]); await A.close();
      // the code that never answers: not half a minute for a line or two
      const t1 = Date.now(), H1 = await page(S, at, { hold: 1, team: 'ROO', phone: true, kept: o.kept }), took = Date.now() - t1; ok(H1.up && took < 11000 && !H1.errs.length, 'it never comes, and a deal is kept: the Dashboard opens after six seconds', [H1.up, took, H1.errs]);
      H1.let(); await H1.p.waitForFunction(() => !DP.partDue('rest') && !!DP.tradeCode, null, { timeout: 8000 }).catch(() => 0); await H1.p.evaluate(() => { location.hash = '#/standings'; }); ok(await H1.p.waitForFunction(() => /Standings/.test((document.querySelector('#main h1') || {}).textContent || ''), null, { timeout: 8000 }).then(() => 1, () => 0) && !H1.errs.length, 'and the other pages open once it is there', H1.errs); await H1.close(); }
    // the season over, and the code comes only after those six seconds: what the Dashboard said without it isn't left standing
    { const S2 = await serve(K.movedFiles(new Date(DAYS.summer).toISOString()).files), H2 = await page(S2, DAYS.summer, { hold: 1, team: 'BHHC', phone: false }), said = await text(H2.p); await H2.p.evaluate(() => window.scrollTo(0, 300)); H2.let();
      const right = await H2.p.waitForFunction(() => /Decide on your \d+ contract calls/.test(document.querySelector('#main').innerText), null, { timeout: 8000 }).then(() => 1, () => 0), y = await H2.p.evaluate(() => Math.round(scrollY));
      ok(H2.up && /Your list for the summer .* hasn't loaded yet/.test(said) && !/Nothing needs you today/.test(said) && right && y > 200 && !H2.errs.length, 'it comes after those six seconds, with the season over: the Dashboard says its list isn\'t there yet, then has the contract calls to be made, and stays where it was', [H2.up, right, y, said.slice(0, 500), H2.errs]); await H2.close(); await S2.close(); }
    A = await page(S, at, { hold: 1, team: 'ROO', phone: true }); await A.p.evaluate(() => { location.hash = '#/players'; }); await A.p.waitForFunction(() => /^\s*Loading the page/.test(document.querySelector('#main').innerText), null, { timeout: 8000 }).catch(() => 0); const w = await text(A.p); A.let();
    ok(/^Loading the page/.test(w) && await A.p.waitForFunction(() => /Players/.test((document.querySelector('#main h1') || {}).textContent || '') && document.querySelector('#main table'), null, { timeout: 8000 }).then(() => true, () => false), 'another page says that it is loading, and opens', w.slice(0, 80)); await A.close();
    // (once = it runs once. How often it is asked for is the browser's business: this server says no-store, so Safari's engine
    // doesn't keep what the preload brought and asks a second time; the real site's files may be kept)
    { const S3 = await serve({ 'assets/rest.min.js': (x) => 'window.restRan = (window.restRan || 0) + 1;\n' + x }), most = browser.browserType().name() === 'chromium' ? 1 : 2; A = await page(S3, at, { team: 'ROO', phone: true, at: 'standings' }); await A.p.waitForTimeout(500);
      const ran = await A.p.evaluate(() => [window.restRan, !!document.querySelector('link[rel=preload][as=script][href*="rest.min.js"]')]); ok(A.up && ran[0] === 1 && ran[1] && A.asked.length >= 1 && A.asked.length <= most, 'a link to another page: its code comes along with the app, once', [ran, A.asked.length]); await A.close(); await S3.close(); }
    // somebody who keeps a deal, or was last here before the week ended: those lines need the later code, so the Dashboard waits for it
    for (const [k, v, m] of [['dp_visitAt', String(at - 9 * 864e5), 'a visit after a week has ended']]) { const kept = { [k]: v }; A = await page(S, at, { hold: 1, short: 1, team: 'ROO', phone: true, kept }); const early = A.up; A.let(); await A.p.waitForSelector('#main .foot', { state: 'attached', timeout: 20000 }).catch(() => 0); const B = await page(S, at, { team: 'ROO', phone: true, kept }), [x, y] = await Promise.all([settle(A.p), settle(B.p)]); ok(!early && x === y && /Since your last visit/i.test(x) && /Power Rankings after week/.test(x), m + ': "Since your last visit" is complete', [early, x.length, y.length, x.slice(0, 200)]); await A.close(); await B.close(); }
    await S.close();
  }
  await browser.close(); fs.rmSync(D, { recursive: true, force: true });
  console.log((bad ? '❌ ' : '✅ ') + (n - bad) + '/' + n + ' checks of the Dashboard ahead of the other pages passed (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
