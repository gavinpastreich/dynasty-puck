// A dress rehearsal of the prospect draft in the draft room: 14 managers and the commissioner in 15 real browsers (Chromium), all 3 rounds.
//   node tools/test/draft_drill.js        about 3 minutes; needs Playwright; PORT=n (and the two after it), SHOTS=folder for pictures
// Everybody presses the page's own buttons: a manager on the clock waits a moment and takes one of the first players on the list; three let
// their queue pick; five are on phones, and two of those lose their connection again and again (one is cut off, the other's line just goes
// dead: once right after "Pick", so the room has the pick and the phone never hears it). Meanwhile the commissioner takes changes back,
// trades picks and takes an early pick off again, while others are picking; and teams try to pick out of turn.
// At the end every browser has to show the same board, the server's records have to give the same draft again, nobody was taken twice, and
// no page had an error. It prints how long a change took to reach the other screens (15 browsers share
// one machine here; draftroom_check.js measures it with three).
const net = require('net'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const PORT = +process.env.PORT || 8910, HERE = 'http://127.0.0.1:' + PORT, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-drill-')), SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), T0 = Date.now();
let n = 0, fails = 0, out = '', over = false, srv = null; const errs = [], count = { picks: 0, again: 0, early: 0, late: 0, undone: 0, traded: 0, off: 0 };
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 700)); } else console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a), say = (x) => { if (process.env.LOUD) console.log(((Date.now() - T0) / 1000).toFixed(1), x); };
const until = async (f, ms) => { for (const t = Date.now() + (ms || 5000); Date.now() < t;) { if (await Promise.resolve().then(f).catch(() => false)) return true; await sleep(60); } return false; };
const st = (p) => p.evaluate(() => { const r = DP.draftRoom.now(), v = r && r.v; return v ? { on: r.on, status: v.status, me: r.me.t, i: v.turn ? v.turn.i : -1, t: v.turn && v.turn.t, made: v.order.filter((x) => x.p).length, late: v.order.findIndex((x) => x.t === r.me.t && !x.p && x.x === 1), v: v.v } : {}; });

// a phone's line to the server: 'on', 'cut' (closed, and nothing new gets through), 'dead' (open, and nothing comes or goes), 'deaf' (what the phone sends arrives, no answer does)
function line(port) {
  const L = { mode: 'on', all: new Set() };
  L.srv = net.createServer((a) => {
    if (L.mode === 'cut') { a.destroy(); return; } const b = net.connect(PORT, '127.0.0.1'); L.all.add(a); let gone = 0; const end = () => { if (gone) return; gone = 1; L.all.delete(a); a.destroy(); b.destroy(); };
    a.on('data', (d) => { if (L.mode === 'on' || L.mode === 'deaf') b.write(d); else a.spoilt = 1; }); b.on('data', (d) => { if (L.mode === 'on' && !a.spoilt) a.write(d); else a.spoilt = 1; }); a.on('close', end); b.on('close', () => { if (L.mode === 'on') end(); }); a.on('error', end); b.on('error', end);
  }).listen(port, '127.0.0.1');
  L.set = (m) => { L.mode = m; if (m === 'cut' || m === 'on') L.all.forEach((a) => { if (m === 'cut' || a.spoilt) a.destroy(); }); }; L.close = () => { L.all.forEach((a) => a.destroy()); L.srv.close(); }; return L;
}

process.on('exit', () => { if (srv) srv.kill('SIGKILL'); }); ['SIGINT', 'SIGTERM'].forEach((x) => process.on(x, () => process.exit(1)));
(async () => {
  const { chromium } = require(process.env.PW_PATH || 'playwright'); srv = cp.spawn(process.execPath, [SERVER, '--room', 'draft', '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200', '--no-alerts'], { stdio: ['ignore', 'pipe', 'pipe'] }); srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  await until(async () => (await fetch(HERE + '/api/status')).ok, 10000); const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1], br = await chromium.launch(), lines = [line(PORT + 1), line(PORT + 2)];
  const open = async (team, phone, port) => {
    const at = 'http://127.0.0.1:' + (port || PORT), c = await br.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 768 } }); await c.route(/^https?:/, (r) => r.request().url().indexOf(at) === 0 ? r.continue() : r.abort());
    await c.addInitScript((t) => {
      if (t && !localStorage.getItem('dp_team')) localStorage.setItem('dp_team', JSON.stringify(t)); window._lag = []; let was = -1;
      setInterval(() => { const r = window.DP && DP.draftRoom && DP.draftRoom.now(); if (!r || !r.v || !r.log.length) return; const e = r.log[r.log.length - 1]; if (was >= 0 && e.s > was && r.on) window._lag.push(Date.now() - e.at); was = e.s; }, 25);
    }, team);
    const p = await c.newPage(); p._phone = phone; p._name = team; p.setDefaultTimeout(8000); p.on('pageerror', (e) => errs.push(team + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(team + ': ' + m.text()); });
    await p.goto(at + '/#/draft-room'); await p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#dr-go, #dr-top'), null, { timeout: 40000 }); return p;
  };
  const press = (p, sel) => p._phone ? p.tap(sel) : p.click(sel);
  // the commissioner sets it up, everybody signs in
  const cm = await open('ROO', false); await cm.waitForSelector('#dr-key', { state: 'visible' }); await cm.fill('#dr-key', key); await cm.click('#dr-sf .btn.primary'); await cm.waitForSelector('.drr-pw');
  const pw = {}; (await cm.innerText('.drr-pw')).split('\n').forEach((l) => { const m = /^(.+): (\S+)$/.exec(l); if (m) pw[m[1]] = m[2]; }); await cm.click('#dr-cp'); await cm.click('#dr-in2'); await cm.waitForSelector('[data-dr="start"]');
  const order = await cm.evaluate(() => DP.draftRoom.now().v.order.map((x) => x.t)), teams = await cm.evaluate(() => DP.draftRoom.now().v.teams.map((x) => [x.t, x.name])); ok(teams.length === 14 && order.length === 42, 'a draft for 14 teams, 42 picks');
  const M = []; for (let i = 0; i < teams.length; i++) {   // (0, 1: the phones whose line is bad; 2 to 4: phones; 5 to 7: a queue that picks)
    const [t, name] = teams[i], p = await open(t, i < 5, i < 2 ? PORT + 1 + i : 0); await p.waitForSelector('#dr-lt'); await p.selectOption('#dr-lt', t); await p.fill('#dr-lp', pw[name]); await press(p, '#dr-in .btn'); await p.waitForSelector('#dr-top .drr-big'); M.push({ p, t, i, line: i < 2 ? lines[i] : null, say: [] }); say(t + ' is in');
  }
  ok(await until(async () => (await Promise.all(M.map((m) => st(m.p)))).every((s, i) => s.on === 1 && s.me === M[i].t), 10000), 'all 14 are signed in, each to its own team');
  for (const m of M.slice(5, 8)) { for (const x of [3, 9, 15, 22, 28]) await m.p.click('#dr-mid tr:nth-child(' + (x + m.i) + ') .drr-star'); await m.p.check('#dr-side [data-dr="auto"], [data-dr="auto"]'); }
  ok(await until(async () => (await Promise.all(M.slice(5, 8).map((m) => m.p.evaluate(() => { const y = DP.draftRoom.now().v.my; return y.l.length === 5 && y.on === 1; })))).every(Boolean), 5000), 'three have a queue of five that picks for them');
  await cm.click('[data-dr="start"]'); await cm.waitForSelector('dialog.ask'); await sleep(450); await cm.click('dialog.ask .btn.primary'); const t1 = Date.now();

  // a manager: when it's my turn, a moment's thought, then one of the first players on the list
  const manager = async (m) => {
    const p = m.p; let lost = 0;
    while (!over) {
      try {
        const s = await st(p); if (s.status !== 'live') { await sleep(200); continue; } if (!(s.t === m.t && s.on) && !(s.late >= 0 && s.on)) {
          if (s.on && Math.random() < 0.02) { count.early++; await p.evaluate(() => { const r = DP.draftRoom.now(), v = r.v, i = v.order.findIndex((x, k) => k > v.turn.i && x.t === r.me.t && !x.p); if (i > 0 && v.turn.t !== r.me.t) return r.call('POST', '/api/act', { a: { type: 'pick', i: i, pid: DPD.left(v)[0].id } }); }); }
          await sleep(120); continue;
        }
        await sleep(rnd(400, 1400)); const L = await p.$$('#dr-mid .drr-go'); if (!L.length) { await sleep(100); continue; } const b = L[Math.floor(Math.random() * Math.min(6, L.length))]; await (p._phone ? b.tap() : b.click()); await p.waitForSelector('#dr-yes', { timeout: 2000 });
        if (m.line && !lost && m.i === 1) { lost = 1; m.line.set('deaf'); count.off++; say(m.t + ' picks, and never hears the answer'); await press(p, '#dr-yes'); await sleep(5000); m.line.set('dead'); await sleep(1500); m.line.set('on'); await until(async () => (await st(p)).on === 1, 40000); continue; }
        await press(p, '#dr-yes'); count.picks++; await until(async () => { const y = await st(p); return y.i !== s.i || y.v !== s.v; }, 3000);
      } catch (e) { count.again++; m.say.push(String(e.message).split('\n')[0]); await p.evaluate(() => DP.ui.closeModal()).catch(() => {}); await sleep(100); }
    }
  };
  // a phone that keeps losing its line
  const shaky = async (m) => { for (let k = 0; k < 3 && !over; k++) { await sleep(rnd(4000, 9000)); if (over || m.line.mode !== 'on') continue; m.line.set(m.i ? 'dead' : 'cut'); count.off++; say(m.t + ' is ' + m.line.mode); await sleep(rnd(3000, 8000)); m.line.set('on'); } };
  // the commissioner, in between
  const ask = async () => { await cm.waitForSelector('dialog.ask'); await sleep(450); await cm.click('dialog.ask .btn.primary'); }, menu = async (k) => { await cm.click('#dr-menu summary'); await cm.click('#dr-menu [data-dr="' + k + '"]'); }, made = async (x) => { await until(async () => (await st(cm)).made >= x || over, 120000); };
  const taken = () => cm.evaluate(() => DP.draftRoom.now().log.filter((l) => l.k === 'undo').length), undo = async () => { const was = await taken(); for (let k = 0; k < 6; k++) { await menu('undo'); await ask(); if (await until(async () => (await taken()) > was, 2500)) { count.undone++; say('the commissioner takes a change back'); return; } count.late++; } }, trade = async () => {
    await menu('trade'); await cm.waitForSelector('#dr-z'); const [a, z, i] = await cm.evaluate(() => { const v = DP.draftRoom.now().v, L = v.order.map((x, k) => [x, k]).filter((x) => !x[0].p && x[1] > v.turn.i + 1), y = L[Math.floor(L.length / 2)], o = v.teams.map((x) => x.t).filter((t) => t !== y[0].t); return [y[0].t, o[Math.floor(Math.random() * o.length)], y[1]]; });
    await cm.selectOption('#dr-a', a); await cm.selectOption('#dr-z', z); await cm.click('#dr-tr label:has(input[value="' + i + '"])'); await cm.click('#dr-do'); ok(await until(async () => await cm.evaluate((q) => DP.draftRoom.now().v.order[q[1]].t === q[0], [z, i]), 3000), 'a pick changes hands while others pick: number ' + (i + 1) + ', ' + a + ' to ' + z); count.traded++;
  };
  const commish = async () => {
    await made(4); await undo(); await made(9); await trade(); await made(14); await undo(); await made(19); await trade(); await made(24); await undo(); await made(30);
    const e = await cm.evaluate(() => DP.draftRoom.now().v.order.findIndex((x, i) => i > 6 && x.p)); await cm.click('#dr-view [data-dr="mid:board"]'); await cm.click('[data-dr="cell:' + e + '"]'); await cm.click('#modal-body [data-a="clear"]'); await cm.waitForTimeout(100); if (await cm.$('dialog.ask')) await ask(); count.undone++; say('the commissioner takes an early pick off: ' + e); ok(await until(async () => (await cm.evaluate((x) => DP.draftRoom.now().log.filter((l) => l.k === 'clear' && l.i === x).length, e)) > 0, 3000), 'an early pick is taken off the board while others pick');
  };
  let told = false; const all = [...M.map(manager), ...M.slice(0, 2).map(shaky), commish().then(() => { told = true; }).catch((e) => ok(false, 'the commissioner\'s part went through', e.message.slice(0, 400)))], done = await until(async () => told && (await st(cm)).status === 'done' && (await sleep(1500), await st(cm)).status === 'done', 260000); over = true; if (!done) console.log('    where it stopped:', JSON.stringify(await st(cm)), M.map((m) => m.t + ': ' + m.say.slice(-1)).join(' | ')); const secs = Math.round((Date.now() - t1) / 1000);
  lines.forEach((l) => l.set('on')); await Promise.race([Promise.all(all), sleep(30000)]); over = true; ok(done, 'the draft ends: every pick made, in ' + secs + ' s');
  await until(async () => (await Promise.all(M.map((m) => st(m.p)))).every((s) => s.status === 'done' && s.on === 1), 30000);

  // the same board everywhere
  const seen = async (p) => p.evaluate(() => { const v = DP.draftRoom.now().v, t = document.querySelector('.drr-b'); return { o: JSON.stringify(v.order), v: v.v, log: DP.draftRoom.now().log.map((e) => e.s + (e.u ? '-' : '')).join(), t: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')).join('\n') : '' }; });
  const S = await Promise.all([cm, ...M.map((m) => m.p)].map(seen)), a = S[0]; ok(S.every((x) => x.o === a.o && x.v === a.v), 'all 15 browsers have the same draft', S.map((x) => x.v)); ok(a.t.split('\n').length === 14 && S.every((x) => x.t === a.t), 'and show the same board, word for word', S.map((x) => x.t.length)); ok(S.every((x) => x.log === a.log), 'and the same history, line by line', S.map((x) => x.log.length));
  const o = JSON.parse(a.o), ids = o.map((x) => x.p); ok(ids.every(Boolean) && new Set(ids).size === 42, 'every pick is made and nobody was taken twice', o.map((x, i) => x.p && ids.indexOf(x.p) === i ? 0 : [i, x]).filter(Boolean)); ok(count.undone === 4 && count.traded === 2 && count.off >= 4, 'on the way: ' + count.off + ' lost connections, ' + count.undone + ' changes taken back, ' + count.traded + ' trades, ' + count.early + ' tries out of turn, ' + count.again + ' presses that had to be repeated, ' + count.late + ' times the commissioner was a moment too late to take something back', count);
  const ref = await cm.evaluate(() => DP.draftRoom.now().call('GET', '/api/refused')); ok(ref.ok && ref.refused.length > 0 && ref.refused.every((x) => x.type === 'pick' || /Something else has happened/.test(x.err)), 'the list of refused moves has ' + ref.refused.length + ', all of them picks out of turn or a moment too late', ref.refused.filter((x) => x.type !== 'pick').slice(0, 3)); ok(!errs.length, 'no page had an error', errs.slice(0, 5));
  const lag = (await Promise.all([cm, ...M.slice(2).map((m) => m.p)].map((p) => p.evaluate(() => window._lag)))).flat().sort((x, y) => x - y), q = (x) => lag[Math.min(lag.length - 1, Math.floor(lag.length * x))]; ok(lag.length > 400 && q(0.5) < 5000, 'a change is on the other 13 screens after ' + q(0.5) + ' ms (half of them), ' + q(0.95) + ' ms (95%), ' + q(1) + ' ms (the slowest of ' + lag.length + '), with all 15 browsers drawing on this one machine');
  if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await cm.screenshot({ path: process.env.SHOTS + '/drill-commish.png' }); await M[0].p.screenshot({ path: process.env.SHOTS + '/drill-phone.png' }); await M[9].p.screenshot({ path: process.env.SHOTS + '/drill-manager.png' }); }
  await br.close(); lines.forEach((l) => l.close()); await new Promise((r) => { srv.once('exit', r); srv.kill('SIGTERM'); }); let ver = ''; try { ver = cp.execFileSync(process.execPath, [SERVER, '--room', 'draft', '--dir', DIR, '--verify'], { encoding: 'utf8' }); } catch (e) { ver = 'FAILED ' + e.stdout + e.stderr; }
  ok(!/FAILED/.test(ver) && JSON.stringify(JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8')).order) === a.o, 'the server\'s records give the same draft again', ver.slice(-300));
})().catch((e) => { fails++; console.log('FAIL the drill itself:', e.stack.slice(0, 900)); }).then(() => { over = true; if (srv) srv.kill('SIGKILL'); fs.rmSync(DIR, { recursive: true, force: true }); console.log(fails ? '❌ ' + fails + ' of ' + n + ' failed' : '✅ draft drill: ' + n + ' checks passed, in ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(fails ? 1 : 0); });
