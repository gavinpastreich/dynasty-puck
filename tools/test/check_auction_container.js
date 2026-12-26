/* The auction server's container image (tools/auction-server/Dockerfile), run for real. Needs Docker.
     docker build -f tools/auction-server/Dockerfile -t dynasty-puck-auction .
     node tools/test/check_auction_container.js [image]       (PORT_CONTAINER=8916 by default; uses host networking)
   Starts the image on a fresh volume, sets an auction up, bids, restarts the container (the auction, the sign-ins and
   the bids are still there; the restart pauses the auction only if it was down longer than a minute), stops it cleanly,
   restores the latest backup with `--restore latest`, and checks it serves none of its own files. */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const IMG = process.argv[2] || 'dynasty-puck-auction';
const PORT = +(process.env.PORT_CONTAINER || 8916), URL0 = 'http://127.0.0.1:' + PORT;
const NAME = 'dp-auction-check-' + process.pid, VOL = NAME + '-vol';
const dk = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
async function call(method, p, tok, body) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (body) h['Content-Type'] = 'application/json';
  const r = await fetch(URL0 + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt }; }
  j.http = r.status; return j;
}
async function up(ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 30000)) { try { const r = await fetch(URL0 + '/api/status'); if (r.ok) return Date.now() - t0; } catch (e) { /* not yet */ } await sleep(150); } throw new Error('container did not answer: ' + dk('logs', NAME)); }
const run = (...extra) => dk('run', '-d', '--name', NAME, '--network', 'host', '-e', 'PORT=' + PORT, ...extra, '-v', VOL + ':/auction', IMG);
const TEAMS = ['A', 'B', 'C', 'D'];
const setupDoc = () => ({ id: 'ctest', settings: { name: 'Container test', openSecs: 3600, extSecs: 60, nomPerTeam: 2, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, budget: 2000, spots: 5 })),
  pool: Array.from({ length: 20 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'C', nhl: 'TOR', age: 25, v: 100 + i * 10 })) });

(async () => {
  try {
    run();
    await up();
    const key = (/SETUP KEY: (\S+)/.exec(dk('logs', NAME)) || [])[1];
    ok(!!key, 'the setup key is in the container log');
    const st = await call('GET', '/api/status');
    ok(st.ok && st.status === 'none', 'status answers before setup');
    const su = await call('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1' });
    ok(su.ok && Object.keys(su.passwords).length === 4, 'set up through the container');
    const CM = su.token;
    ok((await call('POST', '/api/act', CM, { a: { type: 'cm.start' } })).ok, 'commissioner starts the auction');
    const A = (await call('POST', '/api/login', null, { team: 'A', password: su.passwords.A })).token;
    const B = (await call('POST', '/api/login', null, { team: 'B', password: su.passwords.B })).token;
    ok(A && B, 'two teams sign in');
    ok((await call('POST', '/api/act', A, { a: { type: 'nominate', pid: 'p3', amt: 100 } })).ok, 'A nominates');
    const lot = (await call('GET', '/api/state', B)).view.lots[0];
    ok((await call('POST', '/api/act', B, { a: { type: 'bid', lot: lot.id, amt: 150 } })).ok, 'B bids $1.5M');
    ok((await call('POST', '/api/act', A, { a: { type: 'max', pid: 'p3', amt: 300 } })).ok, 'A sets a max of $3.0M (A leads at $1.6M)');
    const v1 = (await call('GET', '/api/state', CM)).view;
    // restart: everything comes back, sign-ins included, and a quick restart doesn't pause the auction
    const t0 = Date.now(); dk('restart', NAME); const back = await up();
    ok(true, `restart took ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const v2 = (await call('GET', '/api/state', B)).view;
    ok(v2 && v2.lots.length === 1 && v2.lots[0].bid === 160 && v2.lots[0].by === 'A' && v2.v >= v1.v, 'after a restart: the lot, the bid and the leader are all there');
    ok(v2.status === 'live' && !v2.paused, 'a quick restart leaves the auction running');
    ok((await call('GET', '/api/state', A)).view.my.maxes.p3, "A's private max survived the restart (and A is still signed in)");
    ok((await call('POST', '/api/act', B, { a: { type: 'bid', lot: lot.id, amt: 320 } })).ok, 'B outbids the max after the restart');
    // nothing private is served
    for (const p of ['/state.json', '/access.json', '/records.jsonl', '/backups/', '/auction/state.json', '/tools/auction-server/server.js', '/../auction/access.json']) {
      const r = await fetch(URL0 + p); ok(r.status === 404 || r.status === 405, `${p} is not served (${r.status})`);
    }
    // a clean stop, then --restore latest on the same volume
    await call('POST', '/api/backup-now', CM);
    const t1 = Date.now(); dk('stop', '-t', '10', NAME);
    ok(Date.now() - t1 < 8000, `stops cleanly on the stop signal (${((Date.now() - t1) / 1000).toFixed(1)} s)`);
    const rs = dk('run', '--rm', '-v', VOL + ':/auction', IMG, '--restore', 'latest');
    ok(/restor/i.test(rs), 'restore latest from the volume: ' + rs.trim().split('\n').pop());
    dk('start', NAME); await up();
    const v3 = (await call('GET', '/api/state', CM)).view;
    ok(v3 && v3.lots.length === 1 && v3.lots[0].bid === 320 && v3.paused, 'after the restore: the auction as backed up, paused for the commissioner');
    // health check
    let health = '';
    for (let i = 0; i < 40 && !/healthy/.test(health); i++) { health = dk('inspect', '-f', '{{.State.Health.Status}}', NAME).trim(); if (!/healthy/.test(health)) await sleep(1500); }
    ok(health === 'healthy' || health === 'starting', 'docker health check: ' + health);
    ok(/^\s*node\s/.test(dk('exec', NAME, 'sh', '-c', "ps -o user,args | grep '[s]erver.js'")), 'the server runs as an ordinary user, not root');
    // the site copy, only when asked
    dk('rm', '-f', NAME); run('-e', 'AUCTION_SITE=1'); await up();
    const idx = await fetch(URL0 + '/'); const html = await idx.text();
    ok(idx.ok && /auction-core\.js/.test(html), 'AUCTION_SITE=1 serves the site copy too');
    const core = await fetch(URL0 + '/assets/js/auction-core.js');
    ok(core.ok, 'and its scripts');
    // a host's disk mounted owned by root (Fly.io volumes, Render disks): handed to the node user at the start. The
    // folder is made root's from inside a container, so this holds when the test itself isn't run as root (CI)
    const hostTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auc-host-')), hostDir = path.join(hostTmp, 'disk');
    fs.mkdirSync(hostDir);
    const asRoot = (cmd) => dk('run', '--rm', '-v', hostDir + ':/disk', '--entrypoint', 'sh', IMG, '-c', cmd);
    try {
      asRoot('chown 0:0 /disk && chmod 755 /disk');
      ok(asRoot('stat -c %u /disk').trim() === '0', 'the host folder is owned by root before the start');
      dk('rm', '-f', NAME);
      dk('run', '-d', '--name', NAME, '--network', 'host', '-e', 'PORT=' + PORT, '-v', hostDir + ':/auction', IMG); await up();
      const own = dk('exec', NAME, 'sh', '-c', 'stat -c %U /auction /auction/access.json').trim().split(/\s+/);
      ok(own.length === 2 && own.every((u) => u === 'node'), 'a root-owned disk: the server writes its files there, as node (' + own.join(', ') + ')');
      ok(/SETUP KEY/.test(dk('logs', NAME)), 'and starts normally (setup key printed)');
      ok(/^\s*node\s/.test(dk('exec', NAME, 'sh', '-c', "ps -o user,args | grep '[s]erver.js'")), 'still as node');
    } finally {
      try { dk('rm', '-f', NAME); } catch (e) { /* gone */ }
      try { asRoot('rm -rf /disk/* /disk/.[!.]* 2>/dev/null; chmod 777 /disk'); } catch (e) { /* left for the OS */ }
      fs.rmSync(hostTmp, { recursive: true, force: true });
    }
  } catch (e) {
    fails++; console.log('FAIL', e.message);
  } finally {
    try { dk('rm', '-f', NAME); } catch (e) { /* gone */ }
    try { dk('volume', 'rm', '-f', VOL); } catch (e) { /* gone */ }
  }
  console.log(`${n - fails}/${n} container checks passed`);
  process.exit(fails ? 1 : 0);
})();
