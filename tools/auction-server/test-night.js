#!/usr/bin/env node
/* A test auction with real people, without renting anything: runs the auction server on this computer and gives it a public
   https address for as long as this window stays open.

     node tools/auction-server/test-night.js

   It needs Node 22 and Cloudflare's free `cloudflared` program (no account): it says how to get it if it's missing. The address
   changes every time this starts, and the computer has to stay on and awake: right for an evening, not for the real auction
   (docs/AUCTION_ROOM.md, "Hosting"). Everything is kept in auction-test/ next to the site, so a stopped test goes on where it was.

   Options: --port 8810, --dir auction-test, --cloudflared <path>, --site-url <the room's site>, --no-tunnel (this computer only) */
'use strict';
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const PORT = +arg('--port', 8810), DIR = path.resolve(arg('--dir', path.join(__dirname, '..', '..', 'auction-test')));
const SITE = arg('--site-url', 'https://gavinpastreich.github.io/dynasty-puck/staging/').replace(/#.*$/, '').replace(/\/?$/, '/');
const TUNNEL = argv.indexOf('--no-tunnel') < 0, CF = arg('--cloudflared', process.env.CLOUDFLARED || 'cloudflared');
const say = (x) => console.log(x), kids = [];
let stopping = false, url = '';
function stop(code) { if (stopping) return; stopping = true; kids.forEach((k) => { try { k.kill('SIGTERM'); } catch (e) { /* gone */ } }); setTimeout(() => process.exit(code || 0), 600); }
process.on('SIGINT', () => { say('\nStopping. The test is kept: start this again to go on (the address will be a new one).'); stop(0); });
process.on('SIGTERM', () => stop(0)); process.on('SIGHUP', () => stop(0));   // (the window closed)

if (+process.versions.node.split('.')[0] < 22) { say('This needs Node 22 or newer (you have ' + process.versions.node + '): https://nodejs.org'); process.exit(1); }
if (TUNNEL && spawnSync(CF, ['--version'], { stdio: 'ignore' }).error) {
  say('One thing is missing: Cloudflare\'s free "cloudflared" program, which gives this computer a public address (no account needed).\n\n' +
    '  Windows:  winget install --id Cloudflare.cloudflared      (then open a new window)\n' +
    '  Mac:      brew install cloudflared\n' +
    '  Linux:    https://github.com/cloudflare/cloudflared/releases/latest\n\nThen run this again. (To look around on this computer only: add --no-tunnel.)');
  process.exit(1);
}
const status = async (u) => { try { const r = await fetch(u + '/api/hello', { signal: AbortSignal.timeout(8000) }); const j = await r.json(); return j && j.server === 'dynasty-puck-auction' ? j : null; } catch (e) { return null; } };
const until = async (f, ms, every) => { for (const t0 = Date.now(); Date.now() - t0 < ms && !stopping;) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, every || 500)); } return null; };
const keyOf = () => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'access.json'), 'utf8')).setupKey || ''; } catch (e) { return ''; } };

(async () => {
  const local = 'http://localhost:' + PORT;
  if (await status(local)) { say('Something is already running on port ' + PORT + ' (this test in another window?). Close it, or add --port 8811.'); process.exit(1); }
  const args = [path.join(__dirname, 'server.js'), '--port', String(PORT), '--host', '127.0.0.1', '--dir', DIR, '--site-url', SITE];   // (nobody on the same Wi-Fi gets past the tunnel)
  // the visitor's own address comes from Cloudflare; without the tunnel the site is served from here too
  if (TUNNEL) args.push('--origin', new URL(SITE).origin, '--trust-proxy', '--ip-header', 'CF-Connecting-IP'); else args.push('--site');
  let log = '';
  const srv = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(srv);
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; process.stderr.write(d); });
  srv.on('exit', (c) => { if (!stopping) { say('The auction server stopped (' + c + '):\n' + log.split('\n').slice(-12).join('\n')); stop(1); } });
  let hello = await until(() => status(local), 20000);
  if (!hello) { say('The auction server didn\'t start:\n' + log.split('\n').slice(-12).join('\n')); return stop(1); }
  url = local;
  if (TUNNEL) {
    say('The auction server is running. Getting a public address…');
    const cf = spawn(CF, ['tunnel', '--url', 'http://127.0.0.1:' + PORT, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(cf);
    let out = '', got = '';
    const read = (d) => { out = (out + d).slice(-20000); const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(out); if (m && !got) got = m[0]; };
    cf.stdout.on('data', read); cf.stderr.on('data', read);
    cf.on('exit', (c) => { if (!stopping) { say('The public address stopped working (' + c + '):\n' + out.split('\n').slice(-8).join('\n') + '\nStart this again for a new one; the test is kept.'); stop(1); } });
    if (!await until(() => got, 45000, 200)) { say('No public address came back. What cloudflared said:\n' + out.split('\n').slice(-12).join('\n')); return stop(1); }
    url = got;
    if (!await until(() => status(url), 90000, 2000)) say('The address isn\'t answering yet. Give it a minute, then try the link below.');
    hello = (await status(local)) || hello;
  }
  const held = hello.status === 'live' && await fetch(local + '/api/status').then((r) => r.json()).then((j) => j.paused, () => false);   // (away for more than a minute: it comes back paused)
  const base = TUNNEL ? SITE : local + '/', q = '#/auction-setup?server=' + encodeURIComponent(url), line = '─'.repeat(72);
  say('\n' + line);
  if (!hello.setup) say('1. Open this link (only you: it holds the setup key), check the settings, press "Create the auction":\n\n   ' + base + q + '&key=' + encodeURIComponent(keyOf()) + '&test=1\n\n2. Press "Copy a message for the group chat" and send it. Then "Save them all to a file": it has your own password too.\n3. When people are in: Commissioner, "Start the auction now".');
  else say('Your test "' + hello.name + '" is still here (' + ({ setup: 'not started', live: held ? 'paused: when everyone knows, press Resume on the Commissioner page' : 'running', done: 'over' }[hello.status] || hello.status) + '). ' + (TUNNEL ? 'The address is new, so send' : 'Send') + ' everyone this link; the passwords are the same:\n\n   ' + base + q);
  say('\nKeep this window open and the computer awake: closing it ends the test for everyone. Ctrl+C stops it.\n' + line);
  // a line every five minutes: someone watching sees it's alive (and a GitHub Codespace, which stops when its terminal goes quiet, stays on).
  // Nobody in the room for four hours (forgotten): not a line more, so the Codespace stops by itself and leaves the free hours alone
  const ALONE = +arg('--alone', 48); let bad = 0, alone = 0;
  setInterval(async () => {
    const j = await status(url), s = await fetch(local + '/api/status').then((r) => r.json()).catch(() => null);
    bad = j ? 0 : bad + 1; alone = s && !s.rooms ? alone + 1 : 0;
    if (alone > ALONE) { if (alone === ALONE + 1) say('Nobody has had the room open for a long time, so nothing more is written here until somebody does. A GitHub Codespace now stops by itself in about half an hour; the test is kept.'); return; }
    say(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '  ' + (j ? 'running' : 'the public address isn\'t answering' + (bad > 1 ? ' (' + bad + ' checks in a row: stop this and start it again for a new one)' : '')) + (s ? ', ' + s.lots + ' up, ' + s.sold + ' sold, ' + s.rooms + ' rooms open' : ''));
  }, +arg('--every-ms', 300000)).unref();
})();
