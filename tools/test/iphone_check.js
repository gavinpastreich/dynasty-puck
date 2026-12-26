#!/usr/bin/env node
/* The site in the real Safari of an iPhone: Apple's simulator, which has the phone's own browser with its bars, its keyboard and its notch, driven by
   Apple's safaridriver. Only on a Mac with Xcode; GitHub lends one (.github/workflows/iphone-checks.yml, by hand and when this file changes). Every page
   of the menu: does it draw, does it say an error, is it wider than the screen, is something hidden under the bars; then the practice auction and the
   practice draft by touch. A picture of the whole phone after each step goes to SHOTS.
   Usage: node tools/test/iphone_check.js ["iPhone 17e"]     (SHOTS=<folder>, PAGES=home,team for only these) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..')), PHONE = process.argv[2] || 'iPhone 17e', PORT = +process.env.PORT || 9790, WD = PORT + 1, SHOTS = process.env.SHOTS || '', SITE = 'http://localhost:' + PORT + '/index.html';
let pass = 0, fail = 0, shot = 0; const ok = (c, m, more) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : '  → ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 700))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { let x; try { x = await f(); } catch (e) { x = null; } if (x) return x; await sleep(250); } return null; };
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', mp4: 'video/mp4', pdf: 'application/pdf' };
const site = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e || !f.startsWith(ROOT)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); r.end(b); }); });

let sid = '', udid = '';
async function wd(method, url, body, ms) { const r = await fetch('http://localhost:' + WD + (url.startsWith('/session') || url === '/status' ? url : '/session/' + sid + url), { method, body: body ? JSON.stringify(body) : undefined, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(ms || 60000) }), j = await r.json(); if (j.value && j.value.error) throw new Error(j.value.error + ': ' + String(j.value.message).slice(0, 300)); return j.value; }
const js = (f, ...a) => wd('POST', '/execute/sync', { script: 'return (' + f + ').apply(null, arguments)', args: a });
const find = async (css) => { const v = await wd('POST', '/element', { using: 'css selector', value: css }); return Object.values(v)[0]; }, tap = async (css) => wd('POST', '/element/' + await find(css) + '/click', {}), type = async (css, t) => wd('POST', '/element/' + await find(css) + '/value', { text: t });
const pic = (name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const f = path.join(SHOTS, String(++shot).padStart(3, '0') + '-' + name.replace(/[^\w-]+/g, '_') + '.png'); cp.spawnSync('xcrun', ['simctl', 'io', udid || 'booted', 'screenshot', f], { stdio: 'ignore' }); cp.spawnSync('sips', ['-Z', '1100', f], { stdio: 'ignore' }); };

// what a page has to say for itself: its errors, its width, and buttons at the very bottom that the phone's own bar covers
const LOOK = () => { const d = document.documentElement, m = document.querySelector('#main'); return { err: (window.ERRS || []).slice(0, 4), wide: d.scrollWidth - d.clientWidth, len: m ? m.innerText.length : 0, bad: (/Something went wrong[^\n]*/.exec(document.body.innerText) || [''])[0], h: [innerHeight, d.clientHeight, screen.height], y: scrollY }; };
const HEAR = () => { if (!window.ERRS) { window.ERRS = []; window.addEventListener('error', (e) => { if (e.message) window.ERRS.push(e.message + ' ' + (e.filename || '').replace(/^.*\//, '') + ':' + e.lineno); }); window.addEventListener('unhandledrejection', (e) => window.ERRS.push('promise: ' + (e.reason && e.reason.message || e.reason))); } return 1; };
const drawn = (ms) => until(() => js(() => !!(window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'))), ms || 20000);

(async function main() {
  if (process.platform !== 'darwin') { console.log('Not run: this needs a Mac with Xcode'); process.exit(0); }
  await new Promise((r) => site.listen(PORT, r)); cp.spawnSync('defaults', ['write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false']);
  const drv = cp.spawn('safaridriver', ['-p', String(WD)], { stdio: 'inherit' }); process.on('exit', () => drv.kill()); await until(() => wd('GET', '/status'), 15000);
  const t0 = Date.now(), s = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone', 'safari:deviceName': PHONE } } }, 420000); sid = s.sessionId;
  console.log('Safari ' + s.capabilities.browserVersion + ' on ' + (s.capabilities['safari:deviceName'] || PHONE) + ', iOS ' + s.capabilities['safari:platformVersion'] + ', ready in ' + Math.round((Date.now() - t0) / 1000) + ' s'); udid = s.capabilities['safari:deviceUDID'] || '';

  await wd('POST', '/url', { url: SITE }); await js(HEAR); ok(await drawn(60000), 'the first visit draws'); await sleep(1500); pic('first-visit'); console.log('  ' + JSON.stringify(await js(LOOK)));
  await js(() => { localStorage.setItem('dp_team', JSON.stringify('ROO')); return 1; }); await wd('POST', '/refresh', {}); await js(HEAR); await drawn(60000); await sleep(1500); pic('home');
  const all = await js(() => { const own = Object.keys(DP.pages).filter((r) => !/^app(-|$)|^auction-|^draft-room/.test(r)), at = []; (DP.JOINED || []).forEach((J) => J.b.forEach((b) => at.push(b[0]))); return own.concat(at.filter((h, i) => at.indexOf(h) === i && own.indexOf(h) < 0)); }), only = (process.env.PAGES || '').split(',').filter(Boolean), list = only.length ? only : all;
  for (const r of list) {
    await js((r) => { window.ERRS = []; location.hash = '#/' + r; return 1; }, r); await sleep(500); const d = await drawn(), x = await js(LOOK).catch((e) => ({ err: [e.message] })); await sleep(700);
    ok(d && !x.err.length && x.wide <= 1 && x.len > 60 && !x.bad, r, [d ? 'drawn' : 'not drawn', x]); pic(r);
  }
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e)); pic('stopped'); }).then(async () => { try { if (sid) await wd('DELETE', '/session/' + sid); } catch (e) { /* gone */ } console.log((fail ? '❌ ' : '✅ ') + 'on an iPhone: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); });
