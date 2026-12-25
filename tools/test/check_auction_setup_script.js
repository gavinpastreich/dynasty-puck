/* tools/auction-server/deploy/setup-vps.sh run for real on this machine (Ubuntu or Debian with Docker), twice.
     node tools/test/check_auction_setup_script.js

   The script clones this repository's current branch (committed work only) into a temporary folder, writes .env,
   starts the compose stack (server + Caddy on ports 80 and 443), waits for HTTPS and prints the setup key; the second
   run updates in place. Two things are stood in for, because a test machine isn't a fresh server: apt-get (the
   packages are there already) and the image build (the image must exist: docker build -f tools/auction-server/Dockerfile
   -t dynasty-puck-auction .). The domain is auction.localhost, which Caddy certifies from its own local authority;
   curl is pointed at that authority (a real host gets Let's Encrypt). Ports 80 and 443 must be free. */
'use strict';
const { spawn, spawnSync, execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const branch = execFileSync('git', ['-C', ROOT, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-vps-')), OPT = path.join(TMP, 'opt'), BIN = path.join(TMP, 'bin');
const CA = path.join(TMP, 'caddy-root.crt');
fs.mkdirSync(BIN);
const realDocker = execFileSync('sh', ['-c', 'command -v docker'], { encoding: 'utf8' }).trim();
// apt-get: the packages are on this machine already
fs.writeFileSync(path.join(BIN, 'apt-get'), '#!/bin/sh\necho "(apt-get $* skipped in the test)"\n', { mode: 0o755 });
// docker: `compose up -d --build` uses the image built beforehand; after compose up, Caddy's local authority is
// copied out for curl
fs.writeFileSync(path.join(BIN, 'docker'), [
  '#!/bin/bash',
  'args=()',
  'build=0',
  'for a in "$@"; do if [ "$a" = "--build" ]; then build=1; else args+=("$a"); fi; done',
  '"' + realDocker + '" "${args[@]}"; rc=$?',
  'if [ "$1" = compose ] && [ "$build" = 1 ]; then',
  '  for i in $(seq 1 60); do "' + realDocker + '" compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > "' + CA + '" 2>/dev/null && [ -s "' + CA + '" ] && break; sleep 0.5; done',
  'fi',
  'exit $rc', ''].join('\n'), { mode: 0o755 });

let n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const env = Object.assign({}, process.env, { PATH: BIN + ':' + process.env.PATH, CURL_CA_BUNDLE: CA });
['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'].forEach((k) => delete env[k]);
const run = () => spawnSync('bash', [path.join(ROOT, 'tools', 'auction-server', 'deploy', 'setup-vps.sh'), 'auction.localhost', '--repo', ROOT, '--branch', branch, '--dir', OPT, '--no-firewall'],
  { env, encoding: 'utf8', timeout: 240000 });
const D = path.join(OPT, 'tools', 'auction-server', 'deploy');
const compose = (...a) => execFileSync(realDocker, ['compose', ...a], { cwd: D, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// who listens on a port, as `ss` tells it ('' when it's free)
const noSs = spawnSync('ss', ['-V']).error;   // a machine without ss: the script asks the port itself, and can't name the program
const holder = (port) => {
  if (noSs) return spawnSync('bash', ['-c', '(exec 3<>/dev/tcp/127.0.0.1/' + port + ') 2>/dev/null']).status === 0 ? 'something answers on ' + port : '';
  const r = spawnSync('ss', ['-Hltnp', 'sport = :' + port], { encoding: 'utf8' }); return (r.stdout || '').trim();
};
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let blocker = null, notHere = '';
const theirs = () => { const h = holder(80) + holder(443); return !!h && !!process.env.GITHUB_ACTIONS && !/docker|caddy|node/.test(h); };

try {
  // a test machine can still be letting go of a port: give it up to 90 s, and name the holder if it doesn't
  for (let i = 0; i < (theirs() ? 5 : 90) && (holder(80) || holder(443)); i++) { if (!i) console.log('waiting for ports 80 and 443: ' + (holder(80) || holder(443))); nap(1000); }
  // GitHub's machines sometimes run a program of their own there. Not ours to stop, and the script is right to refuse: check that
  // it does, and say that the rest wasn't run here (77: tools/test/all.js counts it as not run, never as passed)
  if (theirs()) {
    const who = holder(443) || holder(80), rg = run(), og = (rg.stdout || '') + (rg.stderr || '');
    ok(rg.status !== 0 && /STOPPED: port (80|443) is already in use on this machine/.test(og) && !compose('ps', '-aq').trim(), 'the script refuses the port that is taken, and starts nothing');
    if (!fails) { notHere = 'not run: this machine has its own program on the port (' + (/\("([^"]+)"/.exec(who) || [who, who])[1] + ')'; throw new Error(notHere); }
  }
  ok(!holder(80) && !holder(443), 'ports 80 and 443 are free to test with' + (holder(80) || holder(443) ? ': held by ' + (holder(80) || holder(443)) : ''));
  // another web server on the machine: the script stops before starting anything, and names it
  blocker = spawn(process.execPath, ['-e', "require('net').createServer().listen(443, '0.0.0.0')"], { stdio: 'ignore' });
  for (let i = 0; i < 50 && !holder(443); i++) nap(100);
  const r0 = run(), out0 = (r0.stdout || '') + (r0.stderr || '');
  ok(r0.status !== 0 && (noSs ? /STOPPED: port 443 is already in use on this machine \(program unknown\)/ : /STOPPED: port 443 is already in use on this machine \([^)]*process \d+\)/).test(out0), 'a port in use stops it, naming the program where it can: ' + (/STOPPED: .*/.exec(out0) || [out0.slice(-300)])[0]);
  ok(!compose('ps', '-aq').trim(), 'and nothing was started');
  blocker.kill(); blocker = null;
  for (let i = 0; i < 50 && holder(443); i++) nap(100);

  const r1 = run(), out1 = (r1.stdout || '') + (r1.stderr || '');
  if (r1.status !== 0) console.log(out1.slice(-3000));
  ok(r1.status === 0, 'first run finishes (exit ' + r1.status + ')');
  ok(fs.existsSync(path.join(OPT, '.git')) && fs.existsSync(path.join(D, 'docker-compose.yml')), 'the code is cloned (branch ' + branch + ')');
  const envf = path.join(D, '.env'), envTxt = fs.existsSync(envf) ? fs.readFileSync(envf, 'utf8') : '';
  ok(/^AUCTION_DOMAIN=auction\.localhost$/m.test(envTxt) && /^AUCTION_ORIGIN=https:\/\/gavinpastreich\.github\.io$/m.test(envTxt), '.env has the domain and the site');
  ok(fs.existsSync(envf) && (fs.statSync(envf).mode & 0o777) === 0o600, '.env is readable by root only');
  ok(/HTTPS is up: \{"ok":true/.test(out1), 'the script saw the server answer over HTTPS');
  const key = (/SETUP KEY: (\S+)/.exec(out1) || [])[1];
  ok(!!key && key.length >= 20, 'and printed the setup key');
  const room = /^AUCTION_SITE_URL=(\S+)$/m.exec(fs.readFileSync(path.join(ROOT, 'tools', 'auction-server', 'deploy', 'env.example'), 'utf8'))[1];   // (the preview's address until the new version is live)
  ok(out1.indexOf(room + '#/auction-setup?server=https%3A%2F%2Fauction.localhost&key=' + key) > 0, 'and the link that opens the setup form with the address and the key filled in');
  ok(/Update:\s+sudo bash .*setup-vps\.sh auction\.localhost/.test(out1), 'and how to update');
  const ps = compose('ps', '--format', '{{.Service}} {{.State}}');
  ok(/auction running/.test(ps) && /caddy running/.test(ps), 'both containers run: ' + ps.trim().replace(/\n/g, ', '));
  // second run: updates in place, keeps .env, same setup key (nothing set up yet), the server is restarted only if needed
  fs.appendFileSync(envf, '# kept\n');
  const r2 = run(), out2 = (r2.stdout || '') + (r2.stderr || '');
  if (r2.status !== 0) console.log(out2.slice(-3000));
  ok(r2.status === 0, 'second run (an update) finishes');
  ok(/# kept/.test(fs.readFileSync(envf, 'utf8')), 'the second run keeps the .env that was there');
  ok(!!key && (/SETUP KEY: (\S+)/.exec(out2) || [])[1] === key, 'same setup key: the data volume was kept');
  ok(/HTTPS is up/.test(out2), 'HTTPS still up after the update');
  // bad input stops early, before touching anything
  const bad = spawnSync('bash', [path.join(ROOT, 'tools', 'auction-server', 'deploy', 'setup-vps.sh'), 'not a domain!', '--dir', OPT], { env, encoding: 'utf8' });
  ok(bad.status !== 0 && /isn't a host name|run it as root/.test(bad.stderr), 'a bad domain stops it: ' + (bad.stderr || '').trim().split('\n').pop());
} catch (e) {
  if (!notHere) { fails++; console.log('FAIL', e.stack || e.message); }
} finally {
  if (blocker) blocker.kill();
  try { compose('down', '-v'); } catch (e) { console.log('cleanup:', e.message); }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* container-owned files */ }
}
if (notHere) { console.log(notHere); process.exit(77); }
console.log(`${n - fails}/${n} setup-script checks passed`);
process.exit(fails ? 1 : 0);
