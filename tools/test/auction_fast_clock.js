/* For tests only: runs the auction server on a clock the test moves (check_auction_days.js), so three days pass in under a minute.
   Loaded in front of the server, which knows nothing about it:

     DP_TEST_CLOCK=<ms> node -r tools/test/auction_fast_clock.js tools/auction-server/server.js --dir <a folder in the temp folder> ...

   Time stands still until the test sends { to: ms }; then every setInterval of the server runs at its own moments, in order,
   and the clock stops again at `to` ({ at } comes back). While a notification or an email is on its way the clock waits for it.
   { settle: 1 } only waits for those. Timeouts (a push service or mail server that doesn't answer) stay on real time.

   It can't be switched on by accident on a real server: nothing there loads this file (it isn't in the Docker image either), and it
   stops the program unless DP_TEST_CLOCK is set and the auction's folder is inside the temp folder and is empty or was started
   by this file. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net');
const stop = (why) => { console.error('auction_fast_clock.js: ' + why + '. This is only for the tests: start the server without it'); process.exit(78); };
const t0 = Number(process.env.DP_TEST_CLOCK), i = process.argv.indexOf('--dir'), dir = i > 0 ? path.resolve(process.argv[i + 1] || '') : '';
if (!Number.isSafeInteger(t0) || t0 <= 0) stop('DP_TEST_CLOCK isn\'t set to a time');
if (!dir) stop('no --dir');
const real = (p) => { try { return fs.realpathSync(p); } catch (e) { return p; } }, MARK = path.join(dir, 'TEST-CLOCK');
if (!(real(dir) + path.sep).startsWith(real(os.tmpdir()) + path.sep) || real(dir) === real(os.tmpdir())) stop(dir + ' isn\'t in the temp folder');
if (fs.existsSync(dir) && fs.readdirSync(dir).length && !fs.existsSync(MARK)) stop(dir + ' holds an auction this file didn\'t start');
fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(MARK, 'An auction run by a test, on a made-up clock (tools/test/auction_fast_clock.js)\n');

// ------------------------------------------------------------------ the clock
let now = t0;
const D0 = Date;
class TestDate extends D0 { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
globalThis.Date = TestDate;
const every = new Set();
globalThis.setInterval = (fn, ms, ...a) => { const x = { fn: () => fn(...a), ms: Math.max(1, Math.round(ms) || 1), at: 0, unref() { return x; }, ref() { return x; }, hasRef: () => false }; x.at = now + x.ms; every.add(x); return x; };
const ci = globalThis.clearInterval; globalThis.clearInterval = (x) => { if (!every.delete(x)) ci(x); };

// ------------------------------------------------------------------ what is on its way out: notifications (fetch) and emails (a socket)
let out = 0;
const f0 = globalThis.fetch; globalThis.fetch = (...a) => { out++; const p = f0(...a), d = () => { out--; }; p.then(d, d); return p; };
const smtp = (() => { try { return +new URL(process.env.AUCTION_SMTP).port; } catch (e) { return -1; } })();   // (fetch opens sockets too, and keeps them open)
const c0 = net.connect; net.connect = (...a) => { const s = c0(...a); if (a[0] && +a[0].port === smtp) { out++; s.once('close', () => { out--; }); } return s; };
const beat = () => new Promise((r) => setImmediate(r));
async function settled() { await beat(); do { while (out) await new Promise((r) => setTimeout(r, 1)); await beat(); await beat(); } while (out); }

let busy = Promise.resolve();
async function run(to) {
  await settled();
  for (;;) {
    let x = null; every.forEach((y) => { if (y.at <= to && (!x || y.at < x.at)) x = y; });
    if (!x) break;
    now = Math.max(now, x.at); x.at += x.ms; x.fn();
    if (out) await settled(); else if (!(++n % 50)) await beat();
  }
  now = Math.max(now, to); await settled();
}
let n = 0;
process.on('message', (m) => { busy = busy.then(async () => { if (m.to) await run(m.to); else await settled(); process.send({ at: now }); }).catch((e) => { console.error(e); process.exit(1); }); });
process.on('disconnect', () => process.exit(0));   // the test has gone
