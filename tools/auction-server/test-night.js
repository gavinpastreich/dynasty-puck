#!/usr/bin/env node
/* A test auction with real people, without renting anything: runs the auction server on this computer and gives it a public
   https address for as long as this window stays open.

     node tools/auction-server/test-night.js

   It needs Node 22 and Cloudflare's free `cloudflared` program (no account): it says how to get it if it's missing. The address
   changes every time this starts, and the computer has to stay on and awake: right for an evening, not for the real auction
   (home.js, docs/AUCTION_AT_HOME.md). Everything is kept in auction-test/ next to the site, so a stopped test goes on where it was.

   Options: --port 8810, --dir auction-test, --cloudflared <path>, --site-url <the room's site>, --no-tunnel (this computer only) */
'use strict';
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const PORT = +arg('--port', 8810), DIR = path.resolve(arg('--dir', path.join(__dirname, '..', '..', 'auction-test')));
const SITE = arg('--site-url', 'https://gavinpastreich.github.io/dynasty-puck/staging/').replace(/#.*$/, '').replace(/\/?$/, '/');
// cloudflared: the one named, one lying in the site's folder (a Mac without Homebrew: that's where the line below puts it), or the one installed
const OWN = path.join(__dirname, '..', '..', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const TUNNEL = argv.indexOf('--no-tunnel') < 0, CF = arg('--cloudflared', process.env.CLOUDFLARED || (fs.existsSync(OWN) ? OWN : 'cloudflared'));
const say = (x) => console.log(x), kids = [];
// in a GitHub Codespace the terminal closes with this program: opening the page again is what starts it (.devcontainer, postAttachCommand)
const SPACE = process.env.CODESPACES === 'true', AGAIN = SPACE ? 'reload this browser page' : 'run the same line again';
const HERE = path.join(DIR, 'running.json');   // where the running test is, for a second start: { port, url, base }
let stopping = false, url = '';
function stop(code) { if (stopping) return; stopping = true; try { fs.unlinkSync(HERE); } catch (e) { /* not there yet */ } kids.forEach((k) => { try { k.kill('SIGTERM'); } catch (e) { /* gone */ } }); setTimeout(() => process.exit(code || 0), 600); }
process.on('SIGINT', () => { say('\nStopping. The test is kept: to go on, ' + AGAIN + (TUNNEL ? ' (the address will be a new one).' : '.')); stop(0); });
process.on('SIGTERM', () => stop(0)); process.on('SIGHUP', () => stop(0));   // (the window closed)

if (+process.versions.node.split('.')[0] < 22) { say('This needs Node 22 or newer (you have ' + process.versions.node + '): https://nodejs.org'); process.exit(1); }
if (TUNNEL && spawnSync(CF, ['--version'], { stdio: 'ignore' }).error) {
  // (only what works on this computer: a list of three systems left people guessing which line was theirs)
  const GET = { win32: 'Type this line and press Enter (say yes with Y if it asks). Then close this window and open a new one in the same folder:\n\n  winget install --id Cloudflare.cloudflared',
    darwin: 'Paste this line and press Enter; it puts the program into this folder:\n\n  curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-' + (process.arch === 'arm64' ? 'arm64' : 'amd64') + '.tgz | tar xz -C "' + path.dirname(OWN) + '"\n\n(With Homebrew:  brew install cloudflared)' }[process.platform] || 'Install it from https://github.com/cloudflare/cloudflared/releases/latest';
  say(SPACE ? 'One thing is missing: the download of Cloudflare\'s "cloudflared" program didn\'t work. Go to https://github.com/codespaces, delete this codespace ("…", Delete) and create it again.' : 'One thing is missing: Cloudflare\'s free "cloudflared" program, which gives this computer a public address (no account needed).\n\n' + GET +
    '\n\nThen run the same line as before again. (Only a look around on this computer? Add  --no-tunnel  to it.)');
  process.exit(1);
}
const status = async (u) => { try { const r = await fetch(u + '/api/hello', { signal: AbortSignal.timeout(8000) }); const j = await r.json(); return j && j.server === 'dynasty-puck-auction' ? j : null; } catch (e) { return null; } };
const until = async (f, ms, every) => { for (const t0 = Date.now(); Date.now() - t0 < ms && !stopping;) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, every || 500)); } return null; };
// what to do next, with the link: printed at the start, and again by a second start while the first one runs
function next(hello, base, at, held) {
  const q = '#/auction-setup?server=' + encodeURIComponent(at);
  if (!hello.setup) say('1. Open this link: hold Ctrl (on a Mac: Cmd) and click it, or copy it into your browser. It\'s only for you: it holds the setup key.\n\n   ' + base + q + '&key=' + encodeURIComponent(keyOf()) + '&test=1\n\n   Look at the settings and press "Create the auction".\n2. Press "Copy a message for the group chat" and send it. Then "Save them all to a file": it has your own password too.\n3. When people are in: Commissioner, "Start the auction now".');
  else if (!hello.test) say('"' + hello.name + '" is set up as THE REAL AUCTION, and this program is for tests: at every start the address is a new one, and everybody has to sign in again. A real auction at home has its own program and an address that stays (docs/AUCTION_AT_HOME.md). To take this one there, press Ctrl+C here, make the address (step 2 there), and type, with yours:\n\n   node tools/auction-server/home.js --address https://dynasty-auction.tail1234.ts.net --from "' + DIR + '"\n\nUntil then the link for everybody is\n\n   ' + base + q);
  else say('Your test "' + hello.name + '" is still here (' + ({ setup: 'not started', live: held ? 'paused' : 'running', done: 'over' }[hello.status] || hello.status) + ').\nEverybody needs this link, you too: send it to the group chat. ' + (base === SITE ? 'Older links don\'t work any more; the' : 'The') + ' passwords are the same.\n\n   ' + base + q + (held ? '\n\nWhen people are back: Commissioner, "Resume".' : ''));
}
const pausedAt = (u) => fetch(u + '/api/status').then((r) => r.json()).then((j) => j.paused, () => false);
const keyOf = () => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'access.json'), 'utf8')).setupKey || ''; } catch (e) { return ''; } };

(async () => {
  const local = 'http://localhost:' + PORT;
  // started twice (a Codespace does it each time its page is opened): the first one goes on, and this one says where it is
  let on = null; try { on = JSON.parse(fs.readFileSync(HERE, 'utf8')); } catch (e) { /* none */ }
  const there = on && on.port && await status('http://localhost:' + on.port);
  if (there) {
    say('\nThe test is running already, in another window. Leave that one open; this one can be closed.\n');
    next(there, on.base, on.url, there.status === 'live' && await pausedAt('http://localhost:' + on.port)); process.exit(0);
  }
  if (await status(local)) { say('An auction is running on port ' + PORT + ' already: look in the other window. (For a second one beside it, add --port 8812 --dir auction-test-2 to the line.)'); process.exit(1); }
  try { fs.unlinkSync(HERE); } catch (e) { /* none: a run that crashed leaves its own */ }
  const args = [path.join(__dirname, 'server.js'), '--port', String(PORT), '--host', '127.0.0.1', '--dir', DIR, '--site-url', SITE];   // (nobody on the same Wi-Fi gets past the tunnel)
  // the visitor's own address comes from Cloudflare; without the tunnel the site is served from here too
  // (a new address: nobody can bid before they have the new link, so a running auction comes back paused)
  if (TUNNEL) args.push('--origin', new URL(SITE).origin, '--trust-proxy', '--ip-header', 'CF-Connecting-IP', '--pause-at-start'); else args.push('--site');
  let log = '';
  const srv = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(srv);
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; process.stderr.write(d); });
  srv.on('exit', (c) => { if (!stopping) { say(/EADDRINUSE/.test(log) ? 'Another program on this computer uses port ' + PORT + ': add --port 8812 to the line.' : 'The auction server stopped (' + c + '). The test is kept: to go on, ' + AGAIN + '. If it stops again, give Claude these lines:\n' + log.split('\n').slice(-12).join('\n')); stop(1); } });
  let hello = await until(() => status(local), 20000);
  if (!hello) { say('The auction server didn\'t start. Restart the computer and ' + AGAIN + '; if that doesn\'t help, give Claude these lines:\n' + log.split('\n').slice(-12).join('\n')); return stop(1); }
  url = local;
  if (TUNNEL) {
    say('The auction server is running. Getting a public address…');
    const cf = spawn(CF, ['tunnel', '--url', 'http://127.0.0.1:' + PORT, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(cf);
    let out = '', got = '';
    const read = (d) => { out = (out + d).slice(-20000); const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(out); if (m && !got) got = m[0]; };
    cf.stdout.on('data', read); cf.stderr.on('data', read);
    cf.on('exit', (c) => { if (!stopping) { say('The public address stopped working (' + c + '):\n' + out.split('\n').slice(-8).join('\n') + '\nFor a new one, ' + AGAIN + '; the test is kept.'); stop(1); } });
    if (!await until(() => got, 45000, 200)) { say('No public address came back. Wait a few minutes, then ' + AGAIN + '. What cloudflared said:\n' + out.split('\n').slice(-12).join('\n')); return stop(1); }
    url = got;
    if (!await until(() => status(url), 90000, 2000)) say('The address isn\'t answering yet. Give it a minute, then try the link below.');
    hello = (await status(local)) || hello;
  }
  const line = '─'.repeat(72), base = TUNNEL ? SITE : local + '/';
  try { fs.writeFileSync(HERE, JSON.stringify({ port: PORT, url, base })); } catch (e) { /* a second start then only sees the port */ }
  say('\n' + line);
  next(hello, base, url, hello.status === 'live' && await pausedAt(local));   // (away for more than a minute: it comes back paused)
  say('\n' + (SPACE ? 'Keep this browser page open until you\'re done. Closed by accident? The room goes on without it for about half an hour: open it again from https://github.com/codespaces'
    : 'Keep this window open and the computer awake: without them the room stops for everyone. Ctrl+C stops it.') + '\n' + line);
  // a line every five minutes: someone watching sees it's alive (and a GitHub Codespace, which stops when its terminal goes quiet, stays on).
  // Nobody in the room for four hours (forgotten): not a line more, so the Codespace stops by itself and leaves the free hours alone
  const ALONE = +arg('--alone', 48); let bad = 0, alone = 0;
  setInterval(async () => {
    const j = await status(url), s = await fetch(local + '/api/status').then((r) => r.json()).catch(() => null);
    bad = j ? 0 : bad + 1; alone = s && !s.rooms ? alone + 1 : 0;
    if (alone > ALONE) { if (alone === ALONE + 1) say('Nobody has had the room open for a long time, so nothing more is written here until somebody does. A GitHub Codespace now stops by itself in about half an hour; the test is kept.'); return; }
    say(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '  ' + (j ? 'running' : 'the public address isn\'t answering' + (bad > 1 ? ' (' + bad + ' checks in a row: for a new one, press Ctrl+C here, then ' + AGAIN + ')' : '')) + (s ? ', ' + s.lots + ' up, ' + s.sold + ' sold, ' + s.rooms + ' rooms open' : ''));
  }, +arg('--every-ms', 300000)).unref();
})();
