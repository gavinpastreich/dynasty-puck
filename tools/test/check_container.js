// Drill for the league server's container image (tools/app-server/Dockerfile; docs/APP_GOING_LIVE.md, "Run it on a host").
// Needs Docker and the image, built from the repository's top folder:
//   docker build -f tools/app-server/Dockerfile -t dynasty-puck-league .
//   node tools/test/check_container.js [image]        (PORT_CONTAINER=8906 by default; uses host networking)
// Sets a league up in a fresh container, then: a data fetch a minute later that changes nothing, the health check, a
// restart (the league, its devices and backups kept), --restore on the same volume, and what the server will serve.
// Takes about two minutes (it waits for the second data fetch). An HTTPS_PROXY in the environment is passed on.
const path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const PORT = +(process.env.PORT_CONTAINER || 8906), B = 'http://127.0.0.1:' + PORT, NAME = 'dp-league-check', VOL = 'dp-league-check';
const IMG = process.argv[2] || 'dynasty-puck-league';
let fails = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dk = (...a) => { try { return execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } };
const logs = () => dk('logs', NAME);
const req = (method, route, body, tok) => fetch(B + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
const up = async (what) => { for (let i = 0; i < 150; i++) { try { const r = await req('GET', 'status'); if (r.s === 200) return r.b; } catch (e) { /* not yet */ } await sleep(200); } throw new Error(what + ': no answer'); };
const PX = process.env.HTTPS_PROXY || process.env.https_proxy;
const ENV = ['-e', 'PORT=' + PORT, '-e', 'DP_DATA_EVERY_MIN=1'].concat(PX ? ['-e', 'HTTPS_PROXY=' + PX, '-e', 'https_proxy=' + PX] : []);

(async () => {
  dk('rm', '-f', NAME); dk('volume', 'rm', VOL);
  dk('run', '-d', '--name', NAME, '--network', 'host', ...ENV, '-v', VOL + ':/league', IMG);
  let st = await up('first start');
  ok(st.setup === false && st.clock === 'server' && st.rules === 'server', 'starts, not set up, the clock and rule check run on the server');
  const KEY = (logs().match(/setup key: (\S+)/) || [])[1];
  ok(!!KEY, 'the setup key is in the container log');
  ok(dk('exec', NAME, 'id', '-u').trim() === '1000', 'runs as the node user, not root');

  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  let r = await req('POST', 'setup', { key: KEY, doc, teams: boot.E.teams.slice(), commish: 'ROO', name: 'Container drill' });
  ok(r.s === 200 && r.b.codes, 'the commissioner sets the league up (' + r.s + ')');
  const tok = (await req('POST', 'join', { code: r.b.codes.SPG, device: 'drill' })).b.token;
  ok(!!tok, 'SPG joins with its code');
  const sb = C.make(ROOT, { team: 'SPG' }), DP = sb.app(), FX = DP.FX, SY = DP.FXSYNC;
  let d = await req('GET', 'doc', null, tok); FX._set(SY.clone(d.b.doc));
  const before = sb.strip(SY.clone(FX.st()));
  const X = DP.E.P.find((x) => x.gm === 'SPG' && !x.G && FX.slot(x) !== 'MIN' && FX.slot(x) !== 'IR');
  FX.drop(X);
  r = await req('POST', 'commit', { base: d.b.v, ops: SY.diff(before, sb.strip(FX.st())), label: 'drop' }, tok);
  ok(r.s === 200, 'SPG drops ' + X.n + ' (' + r.s + ')');
  const v1 = (await req('GET', 'status')).b.v;

  // a refresh a minute later: nothing new on main, nothing rewritten
  for (let i = 0; i < 90 && (logs().match(/^data:/mg) || []).length < 2; i++) await sleep(1000);
  const dl = logs().split('\n').filter((l) => /^data:/.test(l));
  ok(dl.length >= 2 && /: \d+ file\(s\) updated/.test(dl[0]) && / 0 file\(s\) updated/.test(dl[1]), 'data fetched at start, and the next fetch changes nothing (' + dl.join(' | ') + ')');
  const health = dk('inspect', '-f', '{{.State.Health.Status}}', NAME).trim();
  ok(health === 'healthy' || health === 'starting', 'health check: ' + health);

  // a restart keeps the league; the setup key isn't shown again
  const t0 = Date.now(); dk('restart', '-t', '20', NAME); const took = Date.now() - t0;
  ok(took < 10000, 'stops and starts quickly (' + took + ' ms: SIGTERM reaches the server through tini)');
  st = await up('restart');
  ok(st.setup === true && st.v === v1 && st.name === 'Container drill', 'after a restart the league is there at version ' + st.v + ' (was ' + v1 + ')');
  ok(!/setup key: /.test(logs().split('Dynasty Puck league server on').pop()), 'the setup key is not printed again once the league is set up');
  d = await req('GET', 'doc', null, tok);
  ok(d.s === 200, 'SPG\'s device key still works after the restart');
  ok(dk('exec', NAME, 'sh', '-c', 'ls /league/backups | head -1').trim().startsWith('league-v'), 'backups on the volume');

  // --restore with the server stopped, from the same volume
  dk('stop', '-t', '20', NAME);
  const out = dk('run', '--rm', '-v', VOL + ':/league', IMG, '--restore', 'latest');
  ok(/^Restored league-v\d+/m.test(out), 'docker run ... --restore latest restores (' + out.split('\n')[0].slice(0, 90) + ')');
  dk('start', NAME); st = await up('after restore');
  ok(st.setup === true && st.v > v1, 'started again after the restore at version ' + st.v);

  // the app pages and the files they need are served; the league's own files and dot files are not
  const code = async (p) => (await fetch(B + p)).status;
  ok(await code('/') === 200 && await code('/assets/js/fx-net.js') === 200 && await code('/data/league.js') === 200 && await code('/data/gl/TOR.js') === 200, 'serves the app, its code and data');
  ok(await code('/league.json') === 404 && await code('/data/../../league/league.json') !== 200 && await code('/.git/config') === 404, 'not the league\'s files');
  dk('rm', '-f', NAME); dk('volume', 'rm', VOL);
  console.log(fails ? fails + ' of ' + n + ' FAILED' : 'all ' + n + ' passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); dk('rm', '-f', NAME); process.exit(1); });
