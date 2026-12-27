// What the checks of the two auction tours share (auction_tour_browser_check.js: a manager's, auction_tour_admin_browser_check.js: the commissioner's):
// one step looked at, the practice auction's clocks, a press on what is ringed, and a real auction on a server of its own.
//   const TK = require('./tour_kit.js')('what is checked');   TK.ok(...), TK.see(page), TK.good('phone: ', seen), ... TK.end(browser) prints the line and stops
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), onAsk = require('./ask_kit'), REPO = path.resolve(__dirname, '../..'), T0 = Date.now(), errs = [];
let n = 0, bad = 0, proc = null; const ok = (c, m, x) => { n++; if (!c) { bad++; console.log('✗ ' + m + (x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 700))); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), step = (p) => p.evaluate(() => (window.DP && DP.showStep ? DP.showStep() : null));
const until = (p, f, a, ms) => p.waitForFunction(f, a, { timeout: ms || 12000 }).then(() => true, () => false);
const on = (p, k) => until(p, (k) => window.DP && DP.showStep && (k ? DP.showStep() === k : DP.showStep()) && document.querySelector('#shm-h'), k || '');
// the box, the rings (once they are there and stand still), and what it says. (On a slow machine the ring came 0.8 s after the box, and the bid box had
// the keyboard for a tenth of a second before the tour's box took it back: a look in between said they were missing. What never comes is still missed.)
const see = (p) => p.evaluate(async () => {
  const there = () => [...document.querySelectorAll('#showme .shm-r')].some((x) => !x.hidden) && document.activeElement && document.activeElement.closest('#showme section') || document.querySelector('.modal-bg.open'); for (let i = 0; i < 50 && !there(); i++) await new Promise((r) => setTimeout(r, 50));
  const now = () => [...document.querySelectorAll('.shm-r, #showme section, .modal')].map((x) => Object.values(x.getBoundingClientRect().toJSON()).join()).join('|'); let a = now(), same = 0;
  for (let i = 0; i < 40 && same < 3; i++) { await new Promise((r) => setTimeout(r, 60)); const b = now(); same = a === b ? same + 1 : 0; a = b; }
  const s = document.querySelector('#showme section'), b = s.getBoundingClientRect(), R = [...document.querySelectorAll('#showme .shm-r')].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect()), W = document.documentElement.clientWidth;
  const f = document.activeElement, t = document.querySelector('#toast'), tr = t && getComputedStyle(t).display !== 'none' && t.classList.contains('show') ? t.getBoundingClientRect() : null;
  return { k: DP.showStep(), whole: b.left >= 0 && b.top >= 0 && b.right <= W + 0.5 && b.bottom <= innerHeight + 0.5, rings: R.length, hit: R.some((r) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top), small: R.some((r) => r.width < 20 || r.height < 20), focus: !!(f && f.closest('#showme section')) || !!(f && f.closest('.modal')),
    toast: tr && tr.left < b.right && tr.right > b.left && tr.top < b.bottom && tr.bottom > b.top, box: [b.left, b.top, b.right, b.bottom].map(Math.round), ring: R.map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round)), h: document.querySelector('#shm-h').textContent, t: document.querySelector('#shm-t').innerText, next: (document.querySelector('.shm-f [data-a=next], .shm-f [data-a=done]') || {}).textContent, mini: s.classList.contains('mini') ? document.querySelector('.shm-m').textContent : '', side: document.documentElement.scrollWidth - W };
});
const BAN = /project(ed|ion)|estimat|\bworth\b|likely|HQ expects|suggest|bargain|overpa|undefined|NaN|\bnull\b|!|—/i;
const good = (w, s, noRing) => {
  ok(s.whole && !s.hit && !s.small && s.side <= 0 && !s.toast, w + s.k + ': the box is whole and beside what is ringed', s); ok(s.focus, w + s.k + ': the keyboard is in the box', s);
  ok(noRing || s.rings > 0, w + s.k + ': something is ringed', s); ok(!BAN.test(s.h + ' ' + s.t + ' ' + s.mini), w + s.k + ': its words', s.h + ' / ' + s.t); ok(s.t.length < 380, w + s.k + ': short', s.t.length);
};
const clocks = (p) => p.evaluate(() => { const v = DP.AU.v; return { now: DP.AU.now(), left: v ? Math.min(...v.lots.map((l) => l.ends)) - DP.AU.now() : 0, n: v ? v.lots.length : 0, paused: !!(v && v.paused) }; });
const runs = async (p) => { const a = await clocks(p); await sleep(700); const b = await clocks(p); return b.now - a.now > 400 && !b.paused; };
const clean = (p) => p.evaluate(() => [!document.querySelector('#showme'), !document.body.classList.contains('showing'), !document.querySelector('[inert]'), !document.querySelector('.modal-bg.open')].every(Boolean));
const ringed = (sel) => { const z = [...document.querySelectorAll('#showme .shm-r')].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect()); return [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return r.width && z.some((q) => x > q.left && x < q.right && y > q.top && y < q.bottom); })[0]; };
// (the room doesn't take a press for a moment after a card has moved: .aur-wait)
const free = (p) => until(p, () => ![...document.querySelectorAll('.aur-wait')].some((e) => e.getClientRects().length), null, 4000);
const press = async (p, sel) => { await free(p); const h = await p.evaluateHandle(ringed, sel), e = h.asElement(); if (!e) return false; await e.click(); return true; };

// a real auction on a server of this check's own, open, and its commissioner signed in on a page. yes(true/false): what a question is answered with from now on
async function server(B, PORT) {
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-tour-')), URL0 = 'http://localhost:' + PORT; let out = '';
  proc = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] }); proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1]; if (!key) throw new Error('the auction server did not start: ' + out.slice(-400));
  const sent = [], asked = []; let yes = false;
  const mk = async (size, phone) => { const c = await B.newContext({ viewport: size, isMobile: !!phone, hasTouch: !!phone, serviceWorkers: 'block' }), p = await c.newPage(), E = []; errs.push(['server', E]); p.setDefaultTimeout(15000); p.on('pageerror', (e) => E.push(e.message)); p.on('request', (r) => { if (r.method() === 'POST' && /\/api\//.test(r.url())) sent.push(r.url().replace(URL0, '')); }); onAsk(p, (d) => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); }); return p; };
  const cm = await mk({ width: 1280, height: 900 }); yes = true; await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value); await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done'); const act = (a) => cm.evaluate((x) => DP.AU.act(x).then((r) => (r.ok ? '' : r.err)), a);
  await act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } }); ok((await act({ type: 'cm.start', force: true })) === '', 'the real auction is open'); const T = await cm.evaluate(() => DP.AU.v.teams.filter((x) => x.money > 1500).map((x) => [x.t, x.name]));
  const who = (p) => p.evaluate(() => { const c = DP.AU.conn; return [c.mode, c.token || '', c.me && c.me.t, DP.AU.live].join(); });
  // somebody else, signed in as a team
  const manager = async (phone, t) => { const p = await mk(phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, phone); yes = false; await p.goto(URL0 + '/#/auction-setup'); await p.waitForSelector('#aur-lt'); await p.selectOption('#aur-lt', t[0]); await p.fill('#aur-lp', pws.find((x) => x[0] === t[1])[1]); await p.click('#aur-lf2 button'); await p.waitForFunction(() => DP.AU.live === 'live'); return p; };
  return { cm, act, teams: T, sent, asked, who, manager, yes: (x) => { yes = x; }, stop: async () => { await new Promise((r) => { proc.once('exit', r); proc.kill(); }); proc = null; fs.rmSync(DIR, { recursive: true, force: true }); } };   // (it saves once more as it goes)
}

module.exports = (what) => {
  const end = async (B) => { const E = errs.filter((x) => x[1].length); ok(!E.length, 'no errors in the console', E); if (B) await B.close(); console.log((bad ? '❌ ' : '✅ ') + (n - bad) + '/' + n + ' checks: ' + what + ' (' + Math.round((Date.now() - T0) / 1000) + ' s)'); process.exit(bad ? 1 : 0); };
  const stopped = (e) => { if (proc) proc.kill(); console.log('✗ it stopped: ' + (e.stack || e)); process.exit(1); };
  return { ok, errs, sleep, step, until, on, see, BAN, good, clocks, runs, clean, ringed, free, press, server, end, stopped };
};
